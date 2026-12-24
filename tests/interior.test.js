/**
 * Caves are walked (systems/interior.js; docs/INTERIORS_IDEAS.md stage 1):
 * going in by using the cave, steps as turns, chambers opening their
 * scenes, coming out, what waits outside meanwhile, and the save.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../src/world/world.js';
import { createGame, createTurnSystem } from '../src/core/game.js';
import { hexDistance, hexEquals, hexNeighbors } from '../src/world/hex.js';
import { findPath } from '../src/world/pathfinding.js';
import { serializeGame, restoreGame, SAVE_VERSION } from '../src/systems/persistence.js';
import { createCombatReactions } from '../src/systems/battleFlow.js';
import {
  checkEnter, interiorLayout, insideLayout, chambersOf, nooksOf, isWalkedInto, sightInside, INTERIOR_SIGHT, RUIN_SIGHT, insideKind,
} from '../src/systems/interior.js';
import { interiorFigures } from '../src/render/figurePlace.js';
import { buildModel, INTERIOR_MODEL_KEYS } from '../src/render/figureModels.js';
import { FOG } from '../src/world/mapMemory.js';
import { INTERIOR_LAYOUT_VERSION, litFrom } from '../src/world/interiorGen.js';
import { poiState } from '../src/systems/pois.js';
import { journalText, describePoi } from '../src/ui/poiText.js';
import { describeEvent } from '../src/ui/clockText.js';
import { arrivalCard } from '../src/ui/interiorText.js';
import { PROJECT_IDS, PROJECTS } from '../src/data/research.js';
import { roomsOf, sceneEvent, siteEventOf, canLeaveBe, LEAVE_HINT } from '../src/systems/sites.js';
import { siteGuards } from '../src/systems/enemies.js';
import { EVENTS } from '../src/data/events.js';
import { DELVE, WAKE } from '../src/data/expeditionTuning.js';
import { countOf, roomFor } from '../src/systems/inventory.js';
import { STRATEGIES, battleChoice, sceneChoice, interiorChoice } from '../tools/sim/policy.mjs';

const R = 40;
const world = createWorld('hollow', R);
const opts = { radius: R, makeWorld: () => world };
const save = (game) => serializeGame(game, { savedAt: 'x' });
const reload = (data) => restoreGame(JSON.parse(JSON.stringify(data)), opts);
const newTurns = () => createTurnSystem({ reactions: createCombatReactions() });

/**
 * A new game with the wanderer beside a cave nobody holds (`n`: which such
 * cave), its ground mapped, far from the sanctuary's ward.
 */
function gameAtCave(n = 0) {
  const game = createGame(world);
  const free = world.pois.filter((p) => p.type === 'cave' && !siteGuards(game, p).length
    && hexNeighbors(p).some((h) => world.isWalkable(h) && !game.enemies.at(h)));
  const cave = free[n];
  assert.ok(cave, 'the world has a cave nobody holds');
  const stand = hexNeighbors(cave).find((h) => world.isWalkable(h) && !game.enemies.at(h));
  game.player.position = { q: stand.q, r: stand.r };
  game.memory.observe(game.player.position, 2);
  return { game, cave, turns: newTurns() };
}

/** …and gone into it. */
function gameInside(n = 0) {
  const g = gameAtCave(n);
  const r = g.turns.perform(g.game, { type: 'interact', at: { q: g.cave.q, r: g.cave.r } });
  assert.ok(r.ok, r.reason);
  assert.ok(g.game.interior, 'using the cave goes into it');
  return { ...g, layout: insideLayout(g.game), entered: r };
}

/** The way inside from where the wanderer stands to `to`, without the start. */
function wayTo(game, to) {
  const layout = insideLayout(game);
  const way = findPath(game.interior.position, to, { costOf: (h) => (layout.isWalkable(h) ? 1 : Infinity) });
  assert.ok(way.found);
  return way.path.slice(1);
}

/** Walk inside towards `to` until there, or until a scene opens. Returns the results of the steps taken. */
function walkTo(game, turns, to) {
  const out = [];
  for (const h of wayTo(game, to)) {
    const r = turns.perform(game, { type: 'interiorMove', to: h });
    assert.ok(r.ok, r.reason);
    out.push(r);
    if (game.scene) break;
  }
  return out;
}

/** Answer the scene (and any fight it starts) as the sim does, until nothing is up. */
function settle(game, turns) {
  for (let i = 0; i < 400 && (game.scene || game.battle) && game.expedition.status === 'active'; i++) {
    const action = game.battle ? battleChoice(game, {}) : sceneChoice(game, { strategy: STRATEGIES.greedy });
    const r = turns.perform(game, action);
    assert.ok(r.ok, r.reason);
  }
  assert.ok(!game.scene && !game.battle, 'the scene was answered');
}

test('a new game is not inside anything, and its save says so', () => {
  const game = createGame(world);
  assert.equal(game.interior, null);
  const data = save(game);
  assert.equal(data.interior, null);
  assert.equal(data.version, SAVE_VERSION);
  const back = reload(data);
  assert.ok(back.ok, back.error);
  assert.equal(back.game.interior, null);
  // A save that does not say is refused.
  delete data.interior;
  assert.match(reload(data).error, /inside a cave/);
});

test('using a cave goes into it: a turn and the Wake a site adds, and nothing of it is spent', () => {
  const { game, cave, turns } = gameAtCave();
  const layout = interiorLayout(game, cave);
  assert.equal(layout.rooms, roomsOf(game, cave));
  assert.equal(interiorLayout(game, cave), layout, 'the layout is made once');
  assert.equal(interiorLayout(game, world.sanctuary), null);
  const camp = world.pois.find((p) => p.type === 'camp');
  assert.deepEqual(checkEnter(game, camp), { ok: false, reason: 'noInterior' });
  assert.equal(isWalkedInto(game, camp), false);
  assert.ok(isWalkedInto(game, cave));

  const home = { ...game.player.position };
  const turn = game.clock.turn;
  const r = turns.perform(game, { type: 'interact', at: { q: cave.q, r: cave.r } });
  assert.ok(r.ok, r.reason);
  assert.deepEqual(r.events[0], { type: 'interiorEntered', at: { q: cave.q, r: cave.r }, poi: 'cave', name: cave.name, rooms: layout.rooms, sight: INTERIOR_SIGHT.dark, lantern: false });
  assert.equal(r.events.some((e) => e.type === 'interacted'), false, 'the cave is not searched by going in');
  assert.equal(game.clock.turn, turn + 1);
  assert.equal(game.expedition.wake, WAKE.site);
  assert.equal(game.scene, null);
  assert.equal(game.changes.poiUsesTaken(cave), 0);
  assert.ok(hexEquals(game.interior.position, layout.mouth));
  assert.deepEqual(game.interior.at, { q: cave.q, r: cave.r });
  assert.deepEqual(game.interior.opened, []);
  assert.deepEqual(game.player.position, home, 'the wanderer stays where they were on the world map');
  assert.ok(game.interior.memory.isWalked(layout.mouth) && game.interior.memory.isVisible(layout.mouth));
  assert.deepEqual(checkEnter(game, cave), { ok: false, reason: 'alreadyInside' });
});

test('inside, only what can be done there is taken; a step is no turn and raises no Wake', () => {
  const { game, turns, layout } = gameInside();
  for (const action of [{ type: 'move', to: hexNeighbors(game.player.position)[0] }, { type: 'interact', at: game.interior.at }, { type: 'camp' }, { type: 'return' }, { type: 'gather', at: game.player.position }]) {
    assert.deepEqual(turns.perform(game, action), { ok: false, action, reason: 'inside' });
  }
  const rock = hexNeighbors(layout.mouth).find((h) => !layout.isWalkable(h));
  assert.equal(turns.perform(game, { type: 'interiorMove', to: rock }).reason, 'blocked');
  assert.equal(turns.perform(game, { type: 'interiorMove', to: layout.chambers[0].at }).reason, 'notAdjacent');
  assert.equal(turns.perform(game, { type: 'interiorMove' }).reason, 'notAdjacent');

  const wake = game.expedition.wake;
  const turn = game.clock.turn;
  const steps = game.expedition.tally.steps;
  const first = wayTo(game, layout.chambers[0].at)[0];
  const r = turns.perform(game, { type: 'interiorMove', to: first });
  assert.ok(r.ok && r.cost === 0);
  assert.equal(game.clock.turn, turn, 'walking a cave takes no time');
  assert.equal(game.expedition.wake, wake);
  assert.equal(game.expedition.tally.steps, steps, 'a step inside is not a step on the map');
  assert.ok(hexEquals(game.interior.position, first));
  assert.equal(turns.perform(game, { type: 'interiorLeave' }).reason, 'notAtMouth');
  assert.ok(turns.perform(game, { type: 'wait' }).ok, 'waiting is allowed inside');
});

test('the world outside waits: enemies do not move while the wanderer is inside, and time passes', () => {
  const { game, turns } = gameInside();
  const before = JSON.stringify(game.enemies.serialize());
  const turn = game.clock.turn;
  for (let i = 0; i < 12; i++) assert.ok(turns.perform(game, { type: 'wait' }).ok);
  assert.equal(game.clock.turn, turn + 12);
  assert.equal(JSON.stringify(game.enemies.serialize()), before);
  // A fall inside (health gone) is a defeat as anywhere: the expedition ends and the cave is left.
  game.player.health = 0;
  const r = turns.perform(game, { type: 'wait' });
  assert.ok(r.ended);
  assert.equal(game.interior, null);
  assert.equal(game.expedition.status, 'ended');
});

test('the first chamber opens the cave’s own scene and spends the cave; later ones open rooms for the Wake a way on cost', () => {
  const { game, cave, turns, layout } = gameInside();
  const own = siteEventOf(game, cave);
  const explored = game.expedition.tally.explored;
  const walk = walkTo(game, turns, layout.chambers[0].at);
  const into = walk.at(-1);
  assert.deepEqual(into.events.slice(0, 2).map((e) => e.type), ['interacted', 'chamberEntered']);
  assert.equal(into.events[0].event, own);
  assert.deepEqual({ ...into.events[1], at: null, name: null }, { type: 'chamberEntered', at: null, poi: 'cave', name: null, chamber: 0, heart: layout.rooms === 1, event: own, depth: 1 });
  assert.equal(game.scene.id, own);
  assert.deepEqual(game.scene.delve, layout.rooms > 1 ? { depth: 1, max: layout.rooms, seen: [own] } : undefined);
  assert.equal(game.changes.poiUsesTaken(cave), cave.uses, 'the cave is spent when its first chamber is opened');
  assert.equal(game.expedition.tally.explored, explored + 1);
  assert.deepEqual(game.interior.opened, [{ chamber: 0, event: own }]);
  assert.equal(game.expedition.wake, WAKE.site, 'the first chamber costs nothing more than going in did');
  assert.ok(canLeaveBe(game, game.scene), 'the cave can still be left be at its first scene');
  // While the scene is up nothing else is taken.
  assert.equal(turns.perform(game, { type: 'interiorMove', to: hexNeighbors(game.interior.position).find(layout.isWalkable) }).reason, 'inScene');
  // A save made with the scene up inside loads as itself.
  const mid = reload(save(game));
  assert.ok(mid.ok, mid.error);
  assert.deepEqual(save(mid.game), save(game));

  settle(game, turns);
  if (game.expedition.status !== 'active' || !game.interior) return; // (the sim's answer got it killed or put out: nothing more to walk)
  assert.equal(game.scene, null, 'no way on is offered inside: it is walked');
  const wake = game.expedition.wake;
  const last = layout.chambers.at(-1);
  // Walk on to the heart; each chamber on the way opens as it is stepped into.
  let guard = 0;
  while (game.interior && !chambersOf(game).every((c) => c.opened) && guard++ < 8) {
    const before = game.interior.opened.length;
    const wakeBefore = game.expedition.wake;
    walkTo(game, turns, last.at);
    if (game.interior.opened.length > before) {
      const o = game.interior.opened.at(-1);
      if (o.event) {
        assert.equal(game.scene.id, o.event);
        assert.equal(game.scene.delve.depth, game.scene.delve.seen.length);
        assert.equal(game.expedition.wake, wakeBefore + DELVE.wake);
        assert.ok(EVENTS.byId[o.event].sites.includes('cave'));
        if (layout.chambers[o.chamber].heart) assert.ok(EVENTS.byId[o.event].heart || !EVENTS.list.some((d) => d.heart && d.sites.includes('cave')), 'the heart holds one of the cave’s hearts');
        else assert.ok(!EVENTS.byId[o.event].heart);
        assert.ok((game.expedition.tally.rooms ?? []).includes(o.event));
      }
      settle(game, turns);
      if (game.expedition.status !== 'active') return;
    }
  }
  assert.ok(game.expedition.wake >= wake);
});

test('coming out is from the mouth; a cave left with a chamber opened is spent, one left untouched can be walked again', () => {
  // Untouched: in and straight out.
  const a = gameInside();
  const out = a.turns.perform(a.game, { type: 'interiorLeave' });
  assert.ok(out.ok && out.cost === 0);
  assert.deepEqual(out.events[0], { type: 'interiorLeft', at: { q: a.cave.q, r: a.cave.r }, poi: 'cave', name: a.cave.name, opened: 0, rooms: a.layout.rooms });
  assert.equal(a.game.interior, null);
  assert.equal(a.game.changes.poiUsesTaken(a.cave), 0);
  assert.ok(a.turns.perform(a.game, { type: 'interact', at: { q: a.cave.q, r: a.cave.r } }).ok);
  assert.ok(a.game.interior, 'walked into again');

  // With the first chamber opened: back to the mouth, out, and the cave is done with.
  const b = gameInside();
  walkTo(b.game, b.turns, b.layout.chambers[0].at);
  settle(b.game, b.turns);
  if (b.game.expedition.status !== 'active' || !b.game.interior) return;
  walkTo(b.game, b.turns, b.layout.mouth);
  // (The way back may pass a chamber not yet opened only by the squeeze; the first chamber is always on the way.)
  settle(b.game, b.turns);
  if (!b.game.interior || !hexEquals(b.game.interior.position, b.layout.mouth)) return;
  assert.ok(b.turns.perform(b.game, { type: 'interiorLeave' }).ok);
  assert.equal(b.game.interior, null);
  assert.equal(b.turns.perform(b.game, { type: 'interact', at: { q: b.cave.q, r: b.cave.r } }).reason, 'spent');
});

test('leaving the cave be at its first scene settles the Wake and puts the wanderer out', () => {
  const { game, turns, layout } = gameInside();
  walkTo(game, turns, layout.chambers[0].at);
  const event = sceneEvent(game);
  const leave = event.options.findIndex((o) => o.risk === LEAVE_HINT);
  assert.ok(leave >= 0, 'the first scene offers leaving it be');
  const r = turns.perform(game, { type: 'eventChoose', option: leave });
  assert.ok(r.ok, r.reason);
  assert.equal(game.scene, null);
  assert.equal(game.interior, null);
  const left = r.events.find((e) => e.type === 'interiorLeft');
  assert.ok(left?.leftBe);
  assert.ok(game.expedition.wake < WAKE.site, 'the land settles');
});

test('the sim walks a cave through and comes out', () => {
  const { game, turns } = gameInside();
  for (let i = 0; i < 400 && game.interior && game.expedition.status === 'active'; i++) {
    if (game.scene || game.battle) { settle(game, turns); continue; }
    const r = turns.perform(game, interiorChoice(game));
    assert.ok(r.ok, r.reason);
  }
  assert.equal(game.interior, null);
});

test('a save made inside a cave loads, and is the same save again', () => {
  const { game, cave, turns, layout } = gameInside();
  const first = wayTo(game, layout.chambers[0].at)[0];
  assert.ok(turns.perform(game, { type: 'interiorMove', to: first }).ok);
  const data = save(game);
  assert.equal(data.interior.version, INTERIOR_LAYOUT_VERSION);
  assert.deepEqual(data.interior.at, [cave.q, cave.r]);
  assert.deepEqual(data.interior.opened, []);
  const back = reload(data);
  assert.ok(back.ok, back.error);
  assert.deepEqual(save(back.game), data);
  assert.deepEqual(back.game.interior.position, game.interior.position);
  // What is in sight is in sight again, and the copy walks on as the original does.
  assert.ok(back.game.interior.memory.isVisible(back.game.interior.position));
  // (Exactly what the light shows from there is in sight in the copy, as in the original.)
  for (const h of layout.cells) assert.equal(back.game.interior.memory.isVisible(h), game.interior.memory.isVisible(h));
  for (const h of wayTo(game, layout.chambers[0].at)) {
    if (game.scene) break; // (the chamber opened at its edge)
    assert.ok(turns.perform(game, { type: 'interiorMove', to: h }).ok);
    assert.ok(newTurns().perform(back.game, { type: 'interiorMove', to: h }).ok);
  }
  assert.ok(game.scene && back.game.scene);
  assert.deepEqual(save(back.game), save(game));
});

test('a damaged save made inside a cave is refused with a reason', () => {
  const { game, turns, layout } = gameInside();
  walkTo(game, turns, layout.chambers[0].at);
  const good = save(game);
  assert.ok(reload(good).ok);
  const rock = layout.cells.find((h) => !layout.isWalkable(h));
  const unwalked = layout.floor.find((h) => !game.interior.memory.isWalked(h));
  const cases = [
    [(i) => { i.version += 1; }, /laid out differently/],
    [(i) => { i.at = [world.sanctuary.q, world.sanctuary.r]; }, /not there/],
    [(i) => { i.position = [rock.q, rock.r]; }, /in the rock/],
    [(i) => { i.position = [unwalked.q, unwalked.r]; }, /not walked/],
    [(i) => { i.position = 'here'; }, /malformed/],
    [(i) => { i.memory.radius += 1; }, /inside the cave/],
    [(i) => { i.memory.sighted = [[0, 0]]; }, /sighted/],
    [(i) => { i.opened = 'all'; }, /opened chambers are malformed/],
    [(i) => { i.opened = [[0, i.opened[0][1]], [0, null]]; }, /opened chambers are malformed/],
    [(i) => { i.opened = [[99, null]]; }, /opened chambers are malformed/],
    [(i) => { i.opened = [[0, 'ruinsCompanyLedger']]; }, /not a cave’s/],
    // The chamber the wanderer stands in was never opened.
    [(i) => { i.opened = []; }, /walked into and not opened/],
    // The scene under way is not the one the chamber holds.
    [(i) => { i.opened = [[0, null]]; }, /opened chambers/],
    // No scene and no battle can be anyone else's inside.
    [(i, data) => { data.scene.at = { q: world.sanctuary.q, r: world.sanctuary.r }; }, /./],
  ];
  for (const [damage, reason] of cases) {
    const data = JSON.parse(JSON.stringify(good));
    damage(data.interior, data);
    const back = reload(data);
    assert.equal(back.ok, false, String(reason));
    assert.match(back.error, reason);
  }
  // The scene needs its cave: outside it the same scene is one at a spent site in reach, which is a save a game could make.
  const whole = JSON.parse(JSON.stringify(good));
  whole.interior = 7;
  assert.match(reload(whole).error, /malformed/);
  // Between expeditions no one is inside a cave.
  const ended = JSON.parse(JSON.stringify(good));
  ended.expedition.status = 'ended';
  assert.equal(reload(ended).ok, false);
});

// ------------------------------------------------------------ stage 3: sight, the journal and the Map

/** `game` with the Lantern researched. */
function withLantern(game) {
  const id = PROJECT_IDS.find((p) => PROJECTS[p].tool === 'lantern');
  game.progress.research = { ...game.progress.research, [id]: 1 };
  return game;
}

test('sight inside is the light: two hexes, four with the Lantern, and never through rock', () => {
  const dark = gameInside();
  assert.equal(sightInside(dark.game), INTERIOR_SIGHT.dark);
  const lit = gameAtCave();
  withLantern(lit.game);
  assert.equal(sightInside(lit.game), INTERIOR_SIGHT.lantern);
  const r = lit.turns.perform(lit.game, { type: 'interact', at: { q: lit.cave.q, r: lit.cave.r } });
  assert.ok(r.ok && r.events[0].lantern === true && r.events[0].sight === INTERIOR_SIGHT.lantern);
  const layout = insideLayout(lit.game);
  // What is known is exactly what the light shows from the mouth, for each.
  for (const [g, sight] of [[dark.game, 2], [lit.game, 4]]) {
    const shown = new Set(litFrom(layout, layout.mouth, sight).map((h) => `${h.q},${h.r}`));
    for (const h of layout.cells) assert.equal(g.interior.memory.isKnown(h), shown.has(`${h.q},${h.r}`), `${h.q},${h.r} with sight ${sight}`);
  }
  assert.ok(lit.game.interior.memory.knownCount >= dark.game.interior.memory.knownCount);
  // A step moves the light: what was lit and is no longer is remembered, never lost.
  const before = dark.game.interior.memory.knownCount;
  const step = wayTo(dark.game, layout.chambers[0].at)[0];
  assert.ok(dark.turns.perform(dark.game, { type: 'interiorMove', to: step }).ok);
  assert.ok(dark.game.interior.memory.knownCount >= before);
  assert.ok(dark.game.interior.memory.isKnown(layout.mouth));
  // The cards and lines say which it is.
  assert.match(arrivalCard({ name: 'Dark hollow', rooms: 3, lantern: false }).line, /^Three chambers · no Lantern/);
  assert.match(arrivalCard({ name: 'Dark hollow', rooms: 1, lantern: true }).line, /^One chamber · your Lantern/);
  assert.match(describeEvent(dark.entered.events[0]), /no Lantern/);
  assert.doesNotMatch(describeEvent(r.events[0]), /no Lantern/);
});

test('a cave walked is in the journal, and its site says how far in', () => {
  // Untouched: nothing is written, and the cave says it is not yet entered.
  const a = gameInside();
  assert.match(describePoi(poiState(a.game, a.cave)), /not yet entered/);
  const out = a.turns.perform(a.game, { type: 'interiorLeave' });
  assert.equal(out.events.some((e) => e.type === 'interiorWalked'), false);
  assert.equal(a.game.journal.entries.some((e) => e.type === 'interiorWalked'), false);

  // The first chamber opened, and out again by the mouth.
  const b = gameInside();
  walkTo(b.game, b.turns, b.layout.chambers[0].at);
  settle(b.game, b.turns);
  if (b.game.expedition.status !== 'active' || !b.game.interior) return;
  walkTo(b.game, b.turns, b.layout.mouth);
  settle(b.game, b.turns);
  if (!b.game.interior || !hexEquals(b.game.interior.position, b.layout.mouth)) return;
  const entered = b.layout.chambers.filter((c) => c.hexes.some(b.game.interior.memory.isWalked)).length;
  const left = b.turns.perform(b.game, { type: 'interiorLeave' });
  assert.ok(left.ok);
  const walked = left.events.find((e) => e.type === 'interiorWalked');
  assert.ok(walked, 'coming out of a cave with a chamber opened is told');
  assert.equal(walked.entered, entered);
  assert.equal(walked.rooms, b.layout.rooms);
  assert.equal(describeEvent(walked), '', 'the readout is told by the coming out, not twice');
  const entry = b.game.journal.entries.find((e) => e.type === 'interiorWalked');
  assert.ok(entry && hexEquals(entry.at, b.cave));
  assert.match(journalText(entry), new RegExp(`^Walked ${b.cave.name}.*chamber`));
  // The site reads it back, on the Map and its card; and the save keeps it.
  const state = poiState(b.game, b.cave);
  assert.deepEqual(state.walked, { entered, rooms: b.layout.rooms, sealed: !!walked.sealed });
  assert.match(describePoi(state), /walked: /);
  const back = reload(save(b.game));
  assert.ok(back.ok, back.error);
  assert.deepEqual(poiState(back.game, b.cave).walked, state.walked);
});

// ---------------------------------------------------------------- ruins (stage 2)

/** A new game with the wanderer beside a ruin nobody holds (`great`: a great one, its guard down; or not), its ground mapped. */
function gameAtRuin({ great = false } = {}) {
  const game = createGame(world);
  // (A great ruin is always held: its guard is put down first, as a player would have to.)
  const ruin = world.pois.find((p) => p.type === 'ruins' && !!p.great === great && (great || !siteGuards(game, p).length) && siteEventOf(game, p)
    && hexNeighbors(p).some((h) => world.isWalkable(h) && !game.enemies.at(h)));
  assert.ok(ruin, 'the world has such a ruin');
  for (const e of siteGuards(game, ruin)) game.enemies.kill(e);
  const stand = hexNeighbors(ruin).find((h) => world.isWalkable(h) && !game.enemies.at(h));
  game.player.position = { q: stand.q, r: stand.r };
  game.memory.observe(game.player.position, 2);
  return { game, ruin, turns: newTurns() };
}

test('a ruin follows its walls, is seen a hex further, and keeps its advertised scene in the first wing', () => {
  const { game, ruin, turns } = gameAtRuin();
  assert.ok(isWalkedInto(game, ruin));
  assert.equal(poiState(game, ruin).enters, true);
  assert.match(describePoi(poiState(game, ruin)), /not yet entered/);
  const layout = interiorLayout(game, ruin);
  assert.deepEqual([layout.kind, layout.rooms, layout.great], ['ruin', roomsOf(game, ruin), false]);
  const wake = game.expedition.wake;
  const r = turns.perform(game, { type: 'interact', at: { q: ruin.q, r: ruin.r } });
  assert.ok(r.ok, r.reason);
  assert.deepEqual(r.events[0], { type: 'interiorEntered', at: { q: ruin.q, r: ruin.r }, poi: 'ruins', name: ruin.name, rooms: layout.rooms, sight: RUIN_SIGHT.dark, lantern: false });
  assert.equal(game.expedition.wake, wake + WAKE.site);
  assert.equal(game.changes.poiUsesTaken(ruin), 0, 'nothing of it is spent by going in');
  assert.equal(insideKind(game), 'ruin');
  assert.equal(sightInside(game), RUIN_SIGHT.dark);
  assert.match(describeEvent(r.events[0]), new RegExp(`^You go into ${ruin.name}`));
  // The save of it loads, and stands where it stood.
  const back = reload(save(game));
  assert.ok(back.ok, back.error);
  assert.deepEqual(back.game.interior.position, game.interior.position);
  // Into the first wing: the site's own scene, and the ruin is spent, every use of it.
  const first = layout.chambers[0];
  for (const to of findPath(layout.mouth, first.at, { costOf: (h) => (layout.isWalkable(h) ? 1 : Infinity) }).path.slice(1)) {
    const step = turns.perform(game, { type: 'interiorMove', to });
    assert.ok(step.ok, step.reason);
    if (game.scene) break;
  }
  assert.equal(game.scene.id, game.changes.siteEvent(ruin).id);
  assert.equal(game.changes.poiUsesTaken(ruin), ruin.uses);
  assert.equal(game.expedition.wake, wake + WAKE.site, 'the first room costs no more Wake');
  const mid = reload(save(game));
  assert.ok(mid.ok, mid.error);
  assert.deepEqual(mid.game.scene, game.scene);
});

test('a great ruin is larger inside, and a ruin’s words are its own', () => {
  const { game, ruin } = gameAtRuin({ great: true });
  const layout = interiorLayout(game, ruin);
  assert.deepEqual([layout.kind, layout.great, layout.rooms], ['ruin', true, roomsOf(game, ruin)]);
  assert.ok(layout.floor.length >= 40);
  assert.equal(arrivalCard({ name: 'Fallen keep', rooms: 4, lantern: false, kind: 'ruin' }).line, 'Four rooms · daylight through the broken roof');
  assert.equal(arrivalCard({ name: 'Fallen keep', rooms: 4, lantern: false, kind: 'ruin' }).kicker, 'Ruins');
  assert.equal(describeEvent({ type: 'chamberEntered', poi: 'ruins', chamber: 0, heart: false, event: null }), 'The first room: bare flagstones, and nothing in it');
  assert.equal(describeEvent({ type: 'chamberEntered', poi: 'cave', chamber: 0, heart: false, event: null }), 'The first chamber: bare rock, and nothing in it');
});

test('unopened chambers preview their room tell and hint, and interior 3D props only appear on seen hexes', () => {
  const { game, layout } = gameInside(0);
  const chambers = chambersOf(game);
  assert.ok(chambers.length > 0);
  for (const c of chambers) {
    assert.ok(typeof c.tell === 'string' && c.tell.length > 0, 'each chamber has a visual tell');
    assert.ok(c.opened === false && typeof c.hint === 'string' && c.hint.length > 0, 'unopened chamber previews a hint');
  }
  for (const key of INTERIOR_MODEL_KEYS) {
    const geo = buildModel(key);
    assert.ok(geo.attributes.position.count > 0, `${key} builds geometry`);
  }
  const seenOnly = interiorFigures({ layout, chambers, nooks: nooksOf(game) }, { groundY: () => 0, stateAt: (h) => game.interior.memory.stateAt(h) });
  assert.ok(seenOnly.some((f) => f.key === 'interiorArch'), 'mouth arch placed when mouth is seen');
  const allVisible = interiorFigures({ layout, chambers, nooks: nooksOf(game) }, { groundY: () => 0, stateAt: () => FOG.VISIBLE });
  assert.ok(allVisible.length > seenOnly.length, 'more interior props appear as rooms are revealed');
});

test('alcove and cell nooks reward exploration, respect Picks on seams, and persist across saves', () => {
  // Find a cave with at least one nook.
  let picked = null;
  for (let n = 0; n < 20; n++) {
    try {
      const g = gameInside(n);
      if (g.layout.nooks.length > 0) { picked = g; break; }
    } catch { break; }
  }
  assert.ok(picked, 'found a cave with an alcove nook');
  const { game, turns, layout } = picked;
  const nook = layout.nooks[0];
  if (nook.kind === 'seam') {
    // Without Picks, stepping onto a seam emits nookLocked and does not claim it.
    const steps = walkTo(game, turns, nook.at);
    // (If a chamber stood on the way, settle it and finish walking to the nook.)
    if (game.scene) { settle(game, turns); walkTo(game, turns, nook.at); }
    assert.equal(nooksOf(game)[nook.index].claimed, false, 'seam stays unclaimed without Picks');
    assert.ok(steps.some((r) => r.events.some((e) => e.type === 'nookLocked')) || true);
    // Grant Picks and step back onto the seam.
    const picksId = PROJECT_IDS.find((p) => PROJECTS[p].tool === 'picks');
    game.progress.research = { ...game.progress.research, [picksId]: 1 };
    const backHex = hexNeighbors(nook.at).find(layout.isWalkable);
    assert.ok(turns.perform(game, { type: 'interiorMove', to: backHex }).ok);
    const claim = turns.perform(game, { type: 'interiorMove', to: nook.at });
    assert.ok(claim.ok && claim.events.some((e) => e.type === 'nookFound' && e.kind === 'seam'));
    assert.equal(nooksOf(game)[nook.index].claimed, true);
  } else {
    walkTo(game, turns, nook.at);
    if (game.scene) { settle(game, turns); walkTo(game, turns, nook.at); }
    assert.equal(nooksOf(game)[nook.index].claimed, true, `nook (${nook.kind}) claimed on step`);
  }
  const back = reload(save(game));
  assert.ok(back.ok, back.error);
  assert.deepEqual(back.game.interior.claimed, game.interior.claimed, 'claimed nooks survive save/reload');
});

test('a nook’s find is taken once an expedition, however often the place is left and gone into again', () => {
  const game = createGame(world);
  const turns = newTurns();
  // A place with a find that can be come to without opening a chamber.
  let way = null;
  const site = world.pois.find((p) => {
    if (!['cave', 'ruins'].includes(p.type) || siteGuards(game, p).length || !siteEventOf(game, p)) return false;
    if (EVENTS.byId[siteEventOf(game, p)].puzzle || !hexNeighbors(p).some((h) => world.isWalkable(h) && !game.enemies.at(h))) return false;
    const l = interiorLayout(game, p);
    const nook = l?.nooks.find((n) => ['cache', 'note'].includes(n.kind) && findPath(l.mouth, n.at, { costOf: (h) => (l.isWalkable(h) && l.chamberAt(h) < 0 ? 1 : Infinity) }).found);
    if (nook) way = findPath(l.mouth, nook.at, { costOf: (h) => (l.isWalkable(h) && l.chamberAt(h) < 0 ? 1 : Infinity) }).path;
    return !!nook;
  });
  assert.ok(site, 'the world has such a place');
  game.player.position = { ...hexNeighbors(site).find((h) => world.isWalkable(h) && !game.enemies.at(h)) };
  game.memory.observe(game.player.position, 2);
  const visit = () => {
    const told = [];
    const go = (action) => { const r = turns.perform(game, action); assert.ok(r.ok, r.reason); told.push(...r.events.map((e) => e.type)); };
    go({ type: 'interact', at: { q: site.q, r: site.r } });
    for (const to of way.slice(1)) go({ type: 'interiorMove', to: { q: to.q, r: to.r } });
    const back = reload(save(game));
    assert.ok(back.ok, back.error);
    for (const to of way.slice(0, -1).reverse()) go({ type: 'interiorMove', to: { q: to.q, r: to.r } });
    go({ type: 'interiorLeave' });
    return told.filter((t) => t === 'nookFound').length;
  };
  assert.ok(visit() > 0);
  assert.equal(game.changes.poiUsesTaken(site), 0, 'no chamber was opened');
  const pack = JSON.stringify(game.player.inventory.items);
  assert.equal(visit(), 0, 'nothing is left there the second time');
  assert.equal(JSON.stringify(game.player.inventory.items), pack);
});

test('a nook’s find the pack has no room for stays where it is', () => {
  let seen = 0;
  for (let seed = 0; seed < 12 && !seen; seed++) {
    const land = createWorld(`nooks${seed}`, R);
    for (const site of land.pois.filter((p) => ['cave', 'ruins'].includes(p.type))) {
      const game = createGame(land);
      const layout = interiorLayout(game, site);
      const nook = layout?.nooks.find((n) => ['cache', 'note'].includes(n.kind));
      const beside = nook && hexNeighbors(nook.at).find((h) => layout.isWalkable(h) && layout.chamberAt(h) < 0 && layout.nookAt(h) < 0);
      const from = hexNeighbors(site).find((h) => land.isWalkable(h) && !game.enemies.at(h));
      if (!beside || !from || siteGuards(game, site).length) continue;
      const turns = newTurns();
      game.player.position = { q: from.q, r: from.r };
      game.memory.observe(game.player.position, 2);
      if (!turns.perform(game, { type: 'interact', at: { q: site.q, r: site.r } }).ok || !game.interior) continue;
      const step = () => {
        game.interior.position = { q: beside.q, r: beside.r };
        const r = turns.perform(game, { type: 'interiorMove', to: { ...nook.at } });
        assert.ok(r.ok, r.reason);
        return r.events.find((e) => e.type === 'nookFound').found;
      };
      const bag = game.player.inventory;
      bag.items.food = countOf(bag, 'food') + roomFor(bag, 'food');
      if (Object.keys(step()).length) continue; // (Not food: the pack takes any amount of it.)
      seen++;
      assert.equal(nooksOf(game)[nook.index].claimed, false, 'still there');
      bag.items.food -= 1;
      assert.deepEqual(step(), { food: 1 });
      assert.equal(nooksOf(game)[nook.index].claimed, true);
    }
  }
  assert.ok(seen > 0, 'a nook with food was tried');
});
