/**
 * What stands beside the rooms of a cave or a ruin (systems/mechanisms.js,
 * world/interiorGen.js, data/events/inside.js): a ruin's gates, its winch
 * and its strongbox; a cave's sleeping beast. Where they may stand, that no
 * place ever needs them, what they do to a fall, how each choice goes, and
 * the save.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../src/world/world.js';
import { createGame, createTurnSystem } from '../src/core/game.js';
import { hashString } from '../src/core/rng.js';
import { hexDistance, hexEquals, hexKey, hexNeighbors } from '../src/world/hex.js';
import { findPath } from '../src/world/pathfinding.js';
import { floodWalkable } from '../src/world/world.js';
import { caveInterior, ruinInterior, raisedLayout, litFrom, CAVE_ROOMS, RUIN_ROOMS } from '../src/world/interiorGen.js';
import { serializeGame, restoreGame } from '../src/systems/persistence.js';
import { createCombatReactions, fightTermsOf } from '../src/systems/battleFlow.js';
import { insideLayout, interiorLayout, isWalkedInto, collapseOf, nooksOf, fallsWhenOpened, INTERIOR_SIGHT, RUIN_SIGHT } from '../src/systems/interior.js';
import { checkWinch, mechanismsOf, sleeperOf, WINCH } from '../src/systems/mechanisms.js';
import { COLLAPSE, startCollapse, advanceCollapse, isFallen, isFalling, collapsedLayout, ringsOf } from '../src/systems/collapse.js';
import { sceneEvent, scenePick } from '../src/systems/sites.js';
import { siteGuards } from '../src/systems/enemies.js';
import { EVENTS } from '../src/data/events.js';
import { SLEEPERS, SLEEPERS_BY_TIER, INSIDE_EVENTS } from '../src/data/events/inside.js';
import { tierOf } from '../src/world/tiers.js';
import { describeEvent } from '../src/ui/clockText.js';
import { contextOptions, buttonFor, actionFor } from '../src/ui/contextActions.js';
import { describeMechanismHex, describeMechanismEvent, describeWinchRefused } from '../src/ui/mechanismText.js';
import { worldSounds } from '../src/ui/worldFx.js';
import { mechanismFigures } from '../src/render/interiorMechanisms.js';
import { interiorFigures } from '../src/render/figurePlace.js';
import { FOG } from '../src/world/mapMemory.js';
import { STRATEGIES, battleChoice, sceneChoice, interiorChoice } from '../tools/sim/policy.mjs';

const R = 40;
/** The test worlds: caves are few in one, so there are several (made as they are needed). */
const SEEDS = ['everwake', 'a', 'sim-2', 'b', 'e', 'f', 'g', 'h', 'k', 'm'];
const made = new Map();
const worldOf = (seed) => { if (!made.has(seed)) made.set(seed, createWorld(seed, R)); return made.get(seed); };
const world = worldOf('everwake');
const opts = { radius: R, makeWorld: worldOf };
const save = (game) => serializeGame(game, { savedAt: 'x' });
const reload = (data) => restoreGame(JSON.parse(JSON.stringify(data)), opts);
const newTurns = () => createTurnSystem({ reactions: createCombatReactions() });
const wayIn = (layout, from, to) => findPath(from, to, { costOf: (h) => (layout.isWalkable(h) ? 1 : Infinity) });
const steps = (layout, from, to) => { const w = wayIn(layout, from, to); return w.found ? w.path.length - 1 : Infinity; };

// ---------------------------------------------------------------- the layouts

function* ruins(count = 600) {
  for (let i = 0; i < count; i++) {
    const great = i % 5 === 0;
    const rooms = great ? 3 + (i % 2) : RUIN_ROOMS.min + (i % 3);
    const ring = great ? [0, 1, 2, 3, 4, 5] : Array.from({ length: i % 6 }, (_, k) => (i + k) % 6);
    yield ruinInterior(hashString(`seed-${i % 31}`), { q: (i * 7) % 61 - 30, r: (i * 13) % 53 - 26 }, rooms, { ring, great });
  }
}
function* caves(count = 600) {
  for (let i = 0; i < count; i++) {
    yield caveInterior(hashString(`seed-${i % 31}`), { q: (i * 7) % 61 - 30, r: (i * 13) % 53 - 26 }, CAVE_ROOMS.min + (i % (CAVE_ROOMS.max - CAVE_ROOMS.min + 1)));
  }
}

test('gates down, everything in a ruin but its barred cell can be walked to: the winch, every room, the way out', () => {
  let gated = 0;
  let nave = 0;
  let all = 0;
  for (const c of ruins()) {
    all += 1;
    if (!c.gates.length) { assert.equal(c.winch, null); assert.ok(!c.nooks.some((n) => n.kind === 'strongbox')); continue; }
    gated += 1;
    if (c.gates.some((g) => g.kind === 'nave')) nave += 1;
    const reached = new Set(floodWalkable(c.mouth, c.isWalkable).map(hexKey));
    const box = c.nooks.filter((n) => n.kind === 'strongbox');
    assert.equal(box.length, 1);
    assert.ok(c.gates.every((g) => !c.isWalkable(g.at)), 'a gate that is down is not walked through');
    assert.ok(reached.has(hexKey(c.winch.at)), 'the winch is never behind its own gate');
    assert.ok(c.chambers.every((r) => r.hexes.every((h) => reached.has(hexKey(h)))), 'nor is any room');
    assert.ok(c.nooks.every((n) => reached.has(hexKey(n.at)) === (n.kind !== 'strongbox')), 'only the strongbox is');
    assert.equal(c.chamberAt(c.winch.at), c.winch.room);
    assert.equal(c.chambers[c.winch.room].heart, false, 'the winch is in a wing: found before the heart need be opened');
    // Gates up: all of one piece.
    const up = raisedLayout(c);
    assert.equal(up, raisedLayout(c), 'made once');
    assert.equal(floodWalkable(up.mouth, up.isWalkable).length, up.floor.length);
  }
  assert.ok(gated / all > 0.5 && gated / all < 0.8, `${gated} of ${all} gated`);
  assert.ok(nave > gated / 3, `${nave} bar the heart's own doorway`);
});

test('the winch can be come to with no heart opened on the way, and the barred cell is seen from the court', () => {
  for (const c of ruins()) {
    if (!c.gates.length) continue;
    const noHeart = { isWalkable: (h) => c.isWalkable(h) && !c.chambers[c.chamberAt(h)]?.heart };
    assert.ok(steps(noHeart, c.mouth, c.winch.at) <= 8, 'a short walk, and never through the heart');
    const lit = new Set(litFrom(c, c.court, RUIN_SIGHT.dark).map(hexKey));
    for (const g of c.gates) assert.ok(lit.has(hexKey(g.at)), 'each gate is seen from the middle of the court');
    assert.ok(lit.has(hexKey(c.nooks.find((n) => n.kind === 'strongbox').at)), '…and the strongbox, through its bars');
  }
});

test('raised, a gate on the heart’s doorway is the short way out: two steps fewer', () => {
  let n = 0;
  for (const c of ruins()) {
    const heart = c.chambers.at(-1).at;
    const up = raisedLayout(c);
    if (!c.gates.some((g) => g.kind === 'nave')) { assert.equal(steps(up, heart, c.mouth), steps(c, heart, c.mouth)); continue; }
    n += 1;
    assert.equal(steps(c, heart, c.mouth) - steps(up, heart, c.mouth), 2);
  }
  assert.ok(n > 100);
});

/** Walk a shortest way out of `base` from `from`, a fall begun there: the least room kept ahead of it, and what is kept at the last hex before the mouth. */
function outrun(base, from) {
  const c = startCollapse(base, from);
  const rings = ringsOf(base);
  let at = from;
  let least = Infinity;
  let last = Infinity;
  while (!hexEquals(at, base.mouth)) {
    at = wayIn(collapsedLayout(base, c), at, base.mouth).path[1];
    advanceCollapse(base, c);
    assert.ok(!isFallen(base, c, at), 'never caught');
    if (hexEquals(at, base.mouth)) break;
    last = rings.of(at) - c.fallen + c.wait;
    least = Math.min(least, last);
  }
  return { least, last };
}

test('the fall’s promise holds with the gates down and up, from anywhere in the heart; raised, the heart’s gate gains on it', () => {
  let walks = 0;
  let gained = 0;
  for (const c of ruins(200)) {
    if (!c.gates.length) continue;
    const up = raisedLayout(c);
    for (const from of c.chambers.at(-1).hexes) {
      const shut = outrun(c, from);
      const open = outrun(up, from);
      assert.ok(shut.least >= COLLAPSE.lead && open.least >= COLLAPSE.lead, `the lead is kept (${shut.least}, ${open.least})`);
      assert.ok(open.last >= shut.last, 'raising a gate never makes the run harder');
      if (c.gates.some((g) => g.kind === 'nave') && hexEquals(from, c.chambers.at(-1).at)) { assert.ok(open.last >= shut.last + 2); gained += 1; }
      walks += 2;
    }
  }
  assert.ok(walks > 800 && gained > 20);
});

test('a gate still down comes down with the ruin round it, as it would raised', () => {
  let fell = 0;
  for (let n = 0; n < 60; n++) {
    const layout = ruinInterior(4000 + n, { q: n, r: 3 }, 2 + (n % 3));
    const up = raisedLayout(layout);
    for (let fallen = 1; fallen <= ringsOf(layout).last + 1; fallen++) {
      const down = collapsedLayout(layout, { fallen });
      const raised = collapsedLayout(up, { fallen });
      for (const h of layout.cells) assert.equal(!!down.tileAt(h).rubble, !!raised.tileAt(h).rubble, `${hexKey(h)} after ${fallen} rings`);
      fell += layout.gates.filter((g) => down.tileAt(g.at).rubble).length;
    }
  }
  assert.ok(fell > 0);
});

test('raising the gates mid-fall buries nothing that stood, and starts no fall again that had run its length', () => {
  for (const c of ruins(150)) {
    if (!c.gates.length) continue;
    const up = raisedLayout(c);
    assert.equal(ringsOf(up).last, ringsOf(c).last);
    for (let fallen = 0; fallen <= ringsOf(c).last + 1; fallen++) {
      const fall = { fallen, wait: 0, ended: false };
      assert.equal(isFalling(up, fall), isFalling(c, fall));
      for (const h of c.floor) if (c.nookAt(h) < 0 || c.nooks[c.nookAt(h)].kind !== 'strongbox') assert.equal(isFallen(up, fall, h), isFallen(c, fall, h));
    }
  }
});

test('a sleeper lies at the end of a den, past the first chamber, in sight before it is stood beside', () => {
  let deep = 0;
  let found = 0;
  for (const c of caves()) {
    const dens = c.nooks.filter((n) => n.kind === 'sleeper');
    assert.ok(dens.length <= 1);
    if (c.rooms === 1) { assert.equal(dens.length, 0, 'none in a cave of one room'); continue; }
    deep += 1;
    if (!dens.length) continue;
    found += 1;
    const den = dens[0];
    assert.equal(c.chamberAt(den.at), -1);
    assert.equal(hexDistance(den.at, den.from), 1);
    assert.equal(hexNeighbors(den.at).filter(c.isWalkable).length, 1, 'a dead end: no one walks over a sleeper on the way to somewhere');
    // No way to it but through a chamber: the site is spent before it is come to.
    const bare = { isWalkable: (h) => c.isWalkable(h) && c.chamberAt(h) < 0 };
    assert.equal(wayIn(bare, c.mouth, den.at).found, false);
    // And nothing else of the place needs it.
    const round = { isWalkable: (h) => c.isWalkable(h) && !hexEquals(h, den.at) };
    assert.equal(floodWalkable(c.mouth, round.isWalkable).length, c.floor.length - 1);
    // Seen from two hexes off with the light everyone carries.
    const way = wayIn(c, c.mouth, den.at).path;
    const seenFrom = way.findIndex((h) => litFrom(c, h, INTERIOR_SIGHT.dark).some((x) => hexEquals(x, den.at)));
    assert.ok(seenFrom >= 0 && seenFrom <= way.length - 3, 'in sight at least two steps before its own hex');
  }
  assert.ok(found / deep > 0.4 && found / deep < 0.7, `${found} of ${deep}`);
});

// ---------------------------------------------------------------- the scenes

test('what an option says of the odds is what they are, and letting it sleep costs nothing', () => {
  const said = { 2: 'one time in two', 3: 'one time in three', 4: 'one time in four' };
  for (const [beast, s] of Object.entries(SLEEPERS)) {
    const e = EVENTS.byId[s.scene];
    const [lift, strike, away] = e.options;
    assert.ok(lift.risk.includes(said[s.wakes]), `${beast}: ${lift.risk}`);
    const total = lift.outcomes.reduce((n, o) => n + o.weight, 0);
    const wakes = lift.outcomes.filter((o) => o.effects.some((x) => 'battle' in x)).reduce((n, o) => n + o.weight, 0);
    assert.equal(wakes / total, 1 / s.wakes);
    for (const o of [...lift.outcomes, ...strike.outcomes]) assert.deepEqual(o.effects.at(-1), { reward: s.pool }, 'what it lies on is the same however it is come by');
    assert.deepEqual(strike.outcomes[0].effects[0].battle, { enemies: [beast], modifiers: ['asleep'] });
    assert.deepEqual(away.outcomes[0].effects, []);
    assert.deepEqual(EVENTS.byId[s.left].options[0].outcomes[0].effects, [{ reward: s.pool }]);
    if (s.clash) assert.ok(EVENTS.byId[s.clash]);
  }
  for (const list of Object.values(SLEEPERS_BY_TIER)) assert.ok(list.length >= 2 && list.filter((b) => SLEEPERS[b].clash).length <= 2 && list.some((b) => list.some((x) => x !== b)));
  for (const e of INSIDE_EVENTS) assert.equal(e.manual, true, 'never drawn for a room');
});

// ---------------------------------------------------------------- in play

/** A game gone into the `skip`-th site of `type` that `fits(layout, poi)`, full of health, nothing opened. */
function goneInto(type, fits, skip = 0) {
  for (const { w: world, p: poi } of SEEDS.map(worldOf).flatMap((w) => w.pois.filter((p) => p.type === type).map((p) => ({ w, p })))) {
    const game = createGame(world);
    if (siteGuards(game, poi).length || !isWalkedInto(game, poi) || !fits(interiorLayout(game, poi), poi, game)) continue;
    const stand = hexNeighbors(poi).find((h) => world.isWalkable(h) && !game.enemies.at(h));
    if (!stand || skip-- > 0) continue;
    game.player.position = { q: stand.q, r: stand.r };
    game.player.maxHealth = game.player.health = 500; // (no fight on the way ends it)
    game.memory.observe(game.player.position, 2);
    const turns = newTurns();
    assert.ok(turns.perform(game, { type: 'interact', at: { q: poi.q, r: poi.r } }).ok);
    return { game, turns, poi };
  }
  return null;
}

/** Answer the scene and any fight under way as the sim does. */
function settle(game, turns) {
  const events = [];
  for (let i = 0; i < 400 && (game.scene || game.battle) && game.expedition.status === 'active'; i++) {
    const r = turns.perform(game, game.battle ? battleChoice(game, {}) : sceneChoice(game, { strategy: STRATEGIES.greedy }));
    assert.ok(r.ok, r.reason);
    events.push(...r.events);
  }
  return events;
}

/** Walk to `to`, answering what opens on the way. Returns the events (the last step's scene is left up). */
function walkTo(game, turns, to) {
  const events = [];
  while (game.interior && !hexEquals(game.interior.position, to)) {
    events.push(...settle(game, turns));
    if (!game.interior || hexEquals(game.interior.position, to)) break;
    const way = wayIn(insideLayout(game), game.interior.position, to);
    assert.ok(way.found, 'there is a way');
    const r = turns.perform(game, { type: 'interiorMove', to: way.path[1] });
    assert.ok(r.ok, r.reason);
    events.push(...r.events);
  }
  return events;
}

const isNave = (l) => l.gates.some((g) => g.kind === 'nave');
/** A game standing by the winch of a ruin, its room done with and its gates down. */
function atWinch(fits = () => true, skip = 0) {
  for (let n = skip; ; n++) {
    const g = goneInto('ruins', (l, poi, game) => l.gates.length > 0 && fits(l, poi, game), n);
    assert.ok(g, 'the test world has such a ruin');
    const { winch } = insideLayout(g.game);
    const events = walkTo(g.game, g.turns, winch.at);
    events.push(...settle(g.game, g.turns));
    if (g.game.interior && !g.game.interior.collapse) return { ...g, events };
  }
}

test('the winch: from beside it, a turn and its Wake, every gate up for good, and the strongbox behind them', () => {
  const { game, turns, events } = atWinch(isNave);
  assert.equal(events.filter((e) => e.type === 'gateSeen').length, 1, 'the gate is told of once');
  const seen = events.find((e) => e.type === 'gateSeen');
  assert.match(describeEvent(seen), /gate/);
  assert.equal(events.filter((e) => e.type === 'winchSeen').length, 1);
  const layout = insideLayout(game);
  const gate = layout.gates[0].at;
  const box = layout.nooks.find((n) => n.kind === 'strongbox').at;
  assert.match(describeMechanismHex(mechanismsOf(game), gate), /barred gate/i);
  assert.match(describeMechanismHex(mechanismsOf(game), box), /behind the bars/);
  assert.equal(wayIn(layout, game.interior.position, box).found, false);

  // The button says what it opens and what it costs.
  const option = contextOptions(game).find((o) => o.kind === 'winch');
  const button = buttonFor(option);
  assert.match(button.card.lines.map((l) => l.text).join(' '), /shorter way.*One turn · Wake \+2/);
  const { wake } = game.expedition;
  const { turn } = game.clock;
  const r = turns.perform(game, actionFor(option));
  assert.ok(r.ok, r.reason);
  assert.equal(game.expedition.wake, wake + WINCH.wake);
  assert.equal(game.clock.turn, turn + 1);
  const raised = r.events.find((e) => e.type === 'gateRaised');
  assert.deepEqual([raised.gates, raised.nave], [2, true]);
  assert.match(describeEvent(raised), /short way/);
  assert.ok(worldSounds({ type: 'turnWinch' }, r.events).some((s) => s.name === 'sealRattle'));
  assert.deepEqual(checkWinch(game), { ok: false, reason: 'raised' });
  assert.equal(contextOptions(game).some((o) => o.kind === 'winch'), false);
  assert.match(describeMechanismHex(mechanismsOf(game), gate), /raised gate/i);

  // The strongbox: a small scene, its site not spent again and nothing to leave be.
  walkTo(game, turns, box);
  assert.equal(game.scene.id, 'ruinsStrongbox');
  assert.equal(sceneEvent(game).options.length, 2);
  assert.ok(!nooksOf(game).find((n) => n.kind === 'strongbox').claimed);
  const back = reload(save(game));
  assert.ok(back.ok, back.error);
  assert.deepEqual(save(back.game), save(game));
  assert.ok(turns.perform(game, { type: 'eventChoose', option: 0 }).ok);
  assert.equal(scenePick(game).pool, 'cache');
  assert.ok(reload(save(game)).ok);
  assert.ok(turns.perform(game, { type: 'eventPick', choice: 0 }).ok);
  assert.equal(game.scene, null);
  assert.ok(game.interior, 'still inside');
  assert.ok(nooksOf(game).find((n) => n.kind === 'strongbox').claimed);
  // Out of the cell and in again: nothing more.
  const step = wayIn(insideLayout(game), box, game.world && insideLayout(game).mouth).path[1];
  turns.perform(game, { type: 'interiorMove', to: step });
  turns.perform(game, { type: 'interiorMove', to: box });
  assert.equal(game.scene, null);
});

test('the winch is refused out of reach, on the map, in a scene, and where there is none', () => {
  const g = createGame(world);
  assert.equal(checkWinch(g).reason, 'notInside');
  const { game, turns } = goneInto('ruins', (l) => l.gates.length > 0);
  assert.equal(turns.perform(game, { type: 'turnWinch' }).reason, 'tooFar');
  assert.match(describeWinchRefused('tooFar'), /walk up/);
  const bare = goneInto('ruins', (l) => !l.gates.length);
  assert.equal(checkWinch(bare.game).reason, 'noWinch');
  const { winch } = insideLayout(game);
  walkTo(game, turns, insideLayout(game).chambers[winch.room].hexes.find((h) => hexDistance(h, winch.at) <= WINCH.reach) ?? winch.at);
  if (game.scene) assert.equal(checkWinch(game).reason, 'busy');
});

test('a ruin with gates is walked to its end, out again, and done with, its winch never touched', () => {
  let n = 0;
  for (let skip = 0; skip < 6; skip++) {
    const g = goneInto('ruins', (l) => l.gates.length > 0, skip);
    if (!g) break;
    const { game, turns } = g;
    for (const c of insideLayout(game).chambers) {
      if (!game.interior) break;
      // (The heart last: a fall may begin with it.)
      walkTo(game, turns, c.hexes.find((h) => hexEquals(h, c.at)) ?? c.hexes[0]);
      settle(game, turns);
    }
    if (!game.interior || game.expedition.status !== 'active') continue;
    assert.ok(game.interior.opened.length === insideLayout(game).rooms, 'every room opened');
    assert.equal(game.interior.raised, false);
    while (game.interior && !hexEquals(game.interior.position, insideLayout(game).mouth)) {
      const way = wayIn(insideLayout(game), game.interior.position, insideLayout(game).mouth);
      assert.ok(way.found, 'the way out stands');
      assert.ok(turns.perform(game, { type: 'interiorMove', to: way.path[1] }).ok);
      settle(game, turns);
    }
    assert.ok(turns.perform(game, { type: 'interiorLeave' }).ok);
    n += 1;
  }
  assert.ok(n >= 3, `${n} walked`);
});

test('while the place comes down the winch costs a ring, and is lost once it is buried', () => {
  const { game, turns } = atWinch();
  const base = interiorLayout(game, game.interior.at);
  game.interior.collapse = { fallen: 0, wait: 3, ended: false };
  const option = contextOptions(game).find((o) => o.kind === 'winch');
  assert.match(buttonFor(option).card.lines.map((l) => l.text).join(' '), /the fall does not wait/);
  assert.ok(turns.perform(game, { type: 'turnWinch' }).ok);
  assert.equal(collapseOf(game).wait, 2);
  // Buried.
  game.interior.raised = false;
  game.interior.position = { ...base.mouth };
  game.interior.collapse = { fallen: ringsOf(base).last + 1, wait: 0, ended: false };
  assert.equal(checkWinch(game).reason, 'buried');
});

/** A game standing on `from`, beside a sleeper still asleep (`beast`, if given). */
function besideSleeper({ beast = null, skip = 0 } = {}) {
  for (let n = 0; ; n++) {
    const g = goneInto('cave', (l) => l.nooks.some((x) => x.kind === 'sleeper'), n);
    assert.ok(g, `the test world has ${beast ?? 'a sleeper'}`);
    const { game, turns } = g;
    const s = sleeperOf(game);
    if (beast && s.beast !== beast) continue;
    const events = walkTo(game, turns, s.from);
    events.push(...settle(game, turns));
    if (!game.interior || game.interior.collapse || sleeperOf(game).state !== 'asleep') continue;
    if (skip-- > 0) continue;
    return { ...g, events, from: s.from, at: s.at, beast: s.beast };
  }
}

test('a sleeper is told of as it comes into sight; stepping up to it asks, and letting it sleep steps back', () => {
  const { game, turns, events, at, from, beast, poi } = besideSleeper();
  assert.ok(SLEEPERS_BY_TIER[tierOf(game.world, poi)].includes(beast));
  assert.notEqual(SLEEPERS[beast].clash, game.changes.siteEvent(poi).id);
  assert.equal(events.filter((e) => e.type === 'sleeperSeen').length, 1);
  assert.match(describeEvent(events.find((e) => e.type === 'sleeperSeen')), /lies asleep ahead/);
  assert.match(describeMechanismHex(mechanismsOf(game), at), /asleep/);

  const r = turns.perform(game, { type: 'interiorMove', to: at });
  assert.ok(r.events.some((e) => e.type === 'nookOpened'));
  assert.equal(game.scene.id, SLEEPERS[beast].scene);
  assert.equal(game.battle, null, 'nothing has woken yet');
  assert.deepEqual(sceneEvent(game).options.map((o) => o.label).at(-1), 'Let it sleep');
  assert.equal(sceneEvent(game).options.length, 3, 'no second way of leaving it');
  const { wake } = game.expedition;
  assert.ok(turns.perform(game, { type: 'eventChoose', option: 2 }).ok);
  assert.equal(game.scene, null);
  assert.deepEqual(game.interior.position, { q: from.q, r: from.r }, 'a step back');
  assert.equal(game.expedition.wake, wake);
  assert.equal(sleeperOf(game).state, 'asleep');
  assert.ok(reload(save(game)).ok);
  // It can be thought better of.
  turns.perform(game, { type: 'interiorMove', to: at });
  assert.equal(game.scene.id, SLEEPERS[beast].scene);
});

test('the first sight of a sleeper stops a walk', () => {
  for (let n = 0; n < 8; n++) {
    const g = goneInto('cave', (l) => l.nooks.some((x) => x.kind === 'sleeper'), n);
    if (!g) break;
    const { game, turns } = g;
    const s = sleeperOf(game);
    while (game.interior && !hexEquals(game.interior.position, s.from)) {
      settle(game, turns);
      const r = turns.perform(game, { type: 'interiorMove', to: wayIn(insideLayout(game), game.interior.position, s.from).path[1] });
      if (r.events.some((e) => e.type === 'sleeperSeen')) { assert.ok(r.interrupt || game.scene); return; }
    }
  }
  assert.fail('no sleeper came into sight');
});

test('how taking it goes is settled before it is asked: no reload, wait or second thought changes it, and it comes out near the odds', () => {
  const { game, turns, at, beast } = besideSleeper();
  const choose = (g, t) => { const r = t.perform(g, { type: 'eventChoose', option: 0 }); assert.ok(r.ok, r.reason); return r.events.find((e) => e.type === 'eventResolved').outcome; };
  turns.perform(game, { type: 'interiorMove', to: at });
  const before = save(game);
  const results = new Set();
  for (let i = 0; i < 4; i++) {
    const back = reload(before);
    assert.ok(back.ok, back.error);
    const t = newTurns();
    if (i >= 2) {
      // Let it lie, wait some turns, and come back to it.
      t.perform(back.game, { type: 'eventChoose', option: 2 });
      for (let k = 0; k < i; k++) assert.ok(t.perform(back.game, { type: 'wait' }).ok);
      t.perform(back.game, { type: 'interiorMove', to: at });
    }
    results.add(choose(back.game, t));
  }
  assert.equal(results.size, 1);
  // Over many expeditions it wakes about as often as is said.
  let woke = 0;
  const tries = 300;
  for (let i = 0; i < tries; i++) {
    const back = reload(before);
    back.game.expedition.number = i + 1;
    woke += choose(back.game, newTurns());
  }
  const share = 1 / SLEEPERS[beast].wakes;
  assert.ok(Math.abs(woke / tries - share) < 0.1, `${beast} woke ${woke} of ${tries}`);
});

/** Step up to a sleeper and take what it lies on, at the first one where that comes to `outcome` (0 still, 1 wakes). */
function lifted(outcome) {
  for (let skip = 0; ; skip++) {
    const g = besideSleeper({ skip });
    g.turns.perform(g.game, { type: 'interiorMove', to: g.at });
    const r = g.turns.perform(g.game, { type: 'eventChoose', option: 0 });
    if (r.events[0].outcome === outcome) return { ...g, events: r.events };
  }
}

test('taken in quiet: the find is yours, it sleeps on, and there is nothing more to take', () => {
  const { game, turns, at, from, beast } = lifted(0);
  assert.equal(scenePick(game).pool, SLEEPERS[beast].pool);
  assert.ok(reload(save(game)).ok);
  assert.ok(turns.perform(game, { type: 'eventPick', choice: 0 }).ok);
  assert.equal(game.scene, null);
  assert.deepEqual([sleeperOf(game).state, sleeperOf(game).find], ['asleep', false]);
  assert.match(describeMechanismHex(mechanismsOf(game), at), /still asleep/);
  assert.ok(turns.perform(game, { type: 'interiorMove', to: from }).ok);
  assert.ok(turns.perform(game, { type: 'interiorMove', to: at }).ok);
  assert.equal(game.scene, null, 'nothing is asked again');
});

test('woken: a fight on the terms of the dark, then the find; fled from, nothing, and it is gone from its den', () => {
  const a = lifted(1);
  assert.ok(a.game.battle);
  assert.equal(a.game.interior.woken, true);
  assert.equal(sleeperOf(a.game).state, 'woken');
  assert.ok(fightTermsOf(a.game).includes('dark'));
  const data = save(a.game);
  const back = reload(data);
  assert.ok(back.ok, back.error);
  assert.deepEqual(save(back.game), data);
  // Won: the pick comes after it.
  const events = settle(a.game, a.turns);
  assert.ok(events.some((e) => e.type === 'rewardPicked' && e.pool === SLEEPERS[a.beast].pool));
  assert.equal(a.game.scene, null);
  assert.ok(a.game.interior);
  assert.match(describeMechanismHex(mechanismsOf(a.game), a.at), /empty den/i);
  assert.ok(reload(save(a.game)).ok);

  // Fled.
  const b = back.game;
  const t = newTurns();
  for (let i = 0; i < 60 && b.battle; i++) t.perform(b, { type: 'battleBasic', kind: 'flee' }).ok || t.perform(b, { type: 'battleBasic', kind: 'endTurn' });
  if (!b.battle && b.interior) {
    settle(b, t);
    assert.equal(sleeperOf(b).find, false, 'no second try at it');
    assert.ok(reload(save(b)).ok);
  }
});

test('set on as it sleeps: the fight opens with it asleep', () => {
  const { game, turns, at } = besideSleeper();
  turns.perform(game, { type: 'interiorMove', to: at });
  assert.ok(turns.perform(game, { type: 'eventChoose', option: 1 }).ok);
  assert.ok(game.battle);
  const terms = fightTermsOf(game);
  assert.ok(terms.includes('asleep') && new Set(terms).size === terms.length);
  assert.ok(reload(save(game)).ok);
});

test('the place comes down: a sleeper is up and gone, and what it lay on is there for whoever has the steps', () => {
  let shown = false;
  for (let skip = 0; skip < 12 && !shown; skip++) {
    const g = goneInto('cave', (l, poi, game) => l.nooks.some((x) => x.kind === 'sleeper') && fallsWhenOpened(game, poi), skip);
    if (!g) break;
    const { game, turns } = g;
    const s = sleeperOf(game);
    walkTo(game, turns, s.from);
    settle(game, turns);
    if (!game.interior || !sleeperOf(game)) continue;
    const heart = insideLayout(game).chambers.at(-1).at;
    const events = game.interior.collapse ? [] : [...walkTo(game, turns, heart), ...settle(game, turns)];
    const fled = events.find((e) => e.type === 'sleeperFled');
    if (!fled) continue;
    shown = true;
    assert.match(describeEvent(fled), /up and gone/);
    assert.deepEqual([sleeperOf(game).state, sleeperOf(game).find], ['fled', true]);
    assert.ok(reload(save(game)).ok);
    // Beside it, with the fall far off: its find for a step.
    game.interior.position = { q: s.from.q, r: s.from.r };
    game.interior.collapse = { fallen: 0, wait: 9, ended: false };
    const r = turns.perform(game, { type: 'interiorMove', to: s.at });
    assert.ok(r.ok, r.reason);
    assert.equal(game.scene.id, SLEEPERS[s.beast].left);
    const back = reload(save(game));
    assert.ok(back.ok, back.error);
    assert.ok(turns.perform(game, { type: 'eventChoose', option: 0 }).ok);
    assert.equal(scenePick(game).pool, SLEEPERS[s.beast].pool);
    assert.ok(reload(save(game)).ok);
    assert.ok(turns.perform(game, { type: 'eventPick', choice: 0 }).ok);
    assert.equal(collapseOf(game).wait, 8, 'choosing is not a step');
    assert.equal(sleeperOf(game).find, false);
  }
  assert.ok(shown, 'a fall was seen to begin past a sleeper');
});

// ---------------------------------------------------------------- the save

test('a save that says what cannot be of gates and sleepers is refused, and one tampered with never half loads', () => {
  const tamper = (game, f) => { const d = JSON.parse(JSON.stringify(save(game))); f(d); return reload(d); };
  const w = atWinch();
  assert.match(tamper(w.game, (d) => { delete d.interior.raised; }).error, /gates/);
  assert.match(tamper(w.game, (d) => { d.interior.woken = 1; }).error, /sleeper/);
  assert.match(tamper(w.game, (d) => { d.interior.woken = true; }).error, /woken that is not there/);
  const box = insideLayout(w.game).nooks.find((n) => n.kind === 'strongbox');
  assert.equal(tamper(w.game, (d) => { d.interior.claimed.push(box.index); }).ok, false, 'a strongbox opened with its gate down');
  assert.ok(tamper(w.game, (d) => { d.interior.raised = true; }).ok, '(beside the winch, the gates may be up)');
  const fresh = goneInto('ruins', (l) => l.gates.length > 0).game;
  assert.match(tamper(fresh, (d) => { d.interior.raised = true; }).error, /winch was never come to/);
  const bare = goneInto('ruins', (l) => !l.gates.length).game;
  assert.match(tamper(bare, (d) => { d.interior.raised = true; }).error, /where there is none/);

  const s = besideSleeper();
  s.turns.perform(s.game, { type: 'interiorMove', to: s.at });
  assert.ok(reload(save(s.game)).ok);
  const other = Object.values(SLEEPERS).find((x) => x.scene !== s.game.scene.id).scene;
  for (const f of [
    (d) => { d.scene.nook = 99; },
    (d) => { d.scene.nook = 'x'; },
    (d) => { d.scene.nook = null; },
    (d) => { delete d.scene.nook; },
    (d) => { d.scene.id = other; },
    (d) => { d.scene.id = SLEEPERS[s.beast].left; },
    (d) => { d.interior.claimed.push(d.scene.nook); },
    (d) => { d.interior.position = [s.from.q, s.from.r]; },
    (d) => { d.interior = null; },
    (d) => { d.scene.delve = { depth: 1, max: 2, seen: [d.scene.id] }; },
  ]) {
    const was = JSON.stringify(save(s.game));
    const back = tamper(s.game, f);
    assert.equal(back.ok, false, `refused: ${f}`);
    assert.equal(JSON.stringify(save(s.game)), was);
  }
});

// ---------------------------------------------------------------- drawn, and walked by the sim

test('gates, winch, strongbox and sleeper are drawn as they stand, only where they have been seen', () => {
  const draw = (game, all = true) => {
    const layout = insideLayout(game);
    return interiorFigures({ layout, chambers: [], nooks: nooksOf(game), works: mechanismsOf(game) }, { groundY: () => 0, stateAt: (h) => (all ? FOG.VISIBLE : game.interior.memory.stateAt(h)) }).map((f) => f.key);
  };
  const fresh = goneInto('ruins', (l) => l.gates.length > 0).game;
  assert.ok(!draw(fresh, false).includes('winch'), 'a winch not seen is not drawn');
  const w = atWinch(isNave);
  assert.equal(draw(w.game).filter((k) => k === 'gateShut').length, 2);
  assert.ok(draw(w.game).includes('winch') && draw(w.game).includes('chest'));
  w.turns.perform(w.game, { type: 'turnWinch' });
  assert.equal(draw(w.game).filter((k) => k === 'gateRaised').length, 2);
  assert.ok(draw(w.game).includes('winchWound') && !draw(w.game).includes('gateShut'));

  const s = besideSleeper();
  const seen = draw(s.game, false);
  assert.ok(seen.includes(s.beast) && seen.includes('sleepMark'));
  s.game.interior.woken = true;
  assert.ok(!draw(s.game).includes(s.beast));
  assert.deepEqual(mechanismFigures({ layout: insideLayout(s.game), works: null }, {}), []);
});

test('the sim turns the winch, opens the strongbox, and answers a sleeper by its own lights', () => {
  const { game, turns } = goneInto('ruins', (l) => l.gates.length > 0);
  const did = new Set();
  for (let i = 0; i < 400 && game.interior; i++) {
    const a = game.battle ? battleChoice(game, {}) : game.scene ? sceneChoice(game, { strategy: STRATEGIES.greedy }) : interiorChoice(game);
    const r = turns.perform(game, a);
    assert.ok(r.ok, r.reason);
    for (const e of r.events) did.add(e.type === 'nookOpened' ? e.event : e.type);
  }
  assert.ok(did.has('gateRaised') && did.has('ruinsStrongbox') && did.has('interiorLeft'));

  const s = besideSleeper();
  s.turns.perform(s.game, { type: 'interiorMove', to: s.at });
  const answer = (strategy, health = 500) => { s.game.player.health = health; return sceneChoice(s.game, { strategy }).option; };
  assert.equal(answer(STRATEGIES.greedy), 0);
  assert.equal(answer(STRATEGIES.cautious), s.beast === 'boar' ? 0 : 2);
  assert.equal(answer(STRATEGIES.rusher), s.beast === 'bear' ? 0 : 1);
  assert.equal(answer(STRATEGIES.greedy, 100), 2, 'hurt, it lets it lie');
});

test('every event of these is told, and the words fit what they tell', () => {
  const at = { q: 0, r: 0 };
  assert.match(describeMechanismEvent({ type: 'gateSeen', at, nave: false, winch: true }), /winch/);
  assert.match(describeMechanismEvent({ type: 'gateRaised', at, nave: false }), /cell is open/);
  assert.equal(describeMechanismEvent({ type: 'sleeperFled', at, beast: 'bear', find: true }), 'The bear is up and gone past you · what it slept on lies where it left it');
  assert.equal(describeMechanismEvent({ type: 'nookOpened' }), '');
  assert.equal(describeMechanismEvent({ type: 'moved' }), null);
  assert.equal(describeMechanismHex(null, at), '');
});
