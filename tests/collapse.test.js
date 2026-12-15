/**
 * The place comes down behind you (systems/collapse.js, systems/interior.js):
 * which places fall, the fall beginning when the heart's scene is done, a
 * ring for each step, being caught, getting out ahead of it, what it buries,
 * and the save mid-fall.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../src/world/world.js';
import { createGame, createTurnSystem } from '../src/core/game.js';
import { hexEquals, hexNeighbors } from '../src/world/hex.js';
import { findPath } from '../src/world/pathfinding.js';
import { serializeGame, restoreGame } from '../src/systems/persistence.js';
import { createCombatReactions } from '../src/systems/battleFlow.js';
import { insideLayout, interiorLayout, collapseOf, fallsWhenOpened, nooksOf, chambersOf, isWalkedInto } from '../src/systems/interior.js';
import { COLLAPSE, fallsAt, ringsOf, routeDeficit } from '../src/systems/collapse.js';
import { caveInterior, ruinInterior } from '../src/world/interiorGen.js';
import { siteGuards } from '../src/systems/enemies.js';
import { describeEvent } from '../src/ui/clockText.js';
import { collapseStatus, collapseMoment } from '../src/ui/collapseText.js';
import { STRATEGIES, battleChoice, sceneChoice, interiorChoice } from '../tools/sim/policy.mjs';
import { openNextChamber } from './helpers/interior.js';

const R = 40;
const world = createWorld('shore-42', R);
const opts = { radius: R, makeWorld: () => world };
const save = (game) => serializeGame(game, { savedAt: 'x' });
const reload = (data) => restoreGame(JSON.parse(JSON.stringify(data)), opts);
const newTurns = () => createTurnSystem({ reactions: createCombatReactions() });

/** Answer the scene (and any fight) as the sim does. Returns every result taken. */
function settle(game, turns) {
  const out = [];
  for (let i = 0; i < 400 && (game.scene || game.battle) && game.expedition.status === 'active'; i++) {
    const r = turns.perform(game, game.battle ? battleChoice(game, {}) : sceneChoice(game, { strategy: STRATEGIES.greedy }));
    assert.ok(r.ok, r.reason);
    out.push(r);
  }
  return out;
}

/**
 * A game inside a place that falls, the moment its fall begins (its heart's
 * scene just answered): `{ game, turns, begun }` (`begun` the collapseBegins event).
 * `type`: 'cave' or 'ruins'. Tries each such place until one gets there.
 */
function fallingPlace(type, skip = 0) {
  let skipped = 0;
  for (const poi of world.pois.filter((p) => p.type === type)) {
    const game = createGame(world);
    if (siteGuards(game, poi).length || !isWalkedInto(game, poi) || !fallsWhenOpened(game, poi)) continue;
    const stand = hexNeighbors(poi).find((h) => world.isWalkable(h) && !game.enemies.at(h));
    if (!stand) continue;
    game.player.position = { q: stand.q, r: stand.r };
    game.player.maxHealth = game.player.health = 500; // (no fight on the way ends it)
    game.memory.observe(game.player.position, 2);
    const turns = newTurns();
    if (!turns.perform(game, { type: 'interact', at: { q: poi.q, r: poi.r } }).ok || !game.interior) continue;
    let begun = null;
    for (let n = 0; n < 6 && game.interior && !begun && game.expedition.status === 'active'; n++) {
      const r = openNextChamber(turns, game);
      if (!r) break;
      const all = [r, ...settle(game, turns)];
      begun = all.flatMap((x) => x.events).find((e) => e.type === 'collapseBegins') ?? null;
    }
    if (!begun || !game.interior) continue;
    if (skipped++ < skip) continue;
    return { game, turns, begun, poi };
  }
  throw new Error(`no ${type} in the test world comes down`);
}

/** The next step out towards the mouth, over what stands. */
const stepOut = (game) => {
  const layout = insideLayout(game);
  return findPath(game.interior.position, layout.mouth, { costOf: (h) => (layout.isWalkable(h) ? 1 : Infinity) }).path[1];
};

test('which places come down is fixed by the seed: never one of one room, some of two, most of three or more', () => {
  const rate = (rooms, make) => {
    let n = 0;
    for (let i = 0; i < 400; i++) {
      const site = { q: i % 37 - 18, r: Math.floor(i / 37) - 6 };
      if (fallsAt(1234, make(site, rooms), site)) n++;
    }
    return n / 400;
  };
  const cave = (site, rooms) => caveInterior(1234, site, rooms);
  assert.equal(rate(1, cave), 0);
  assert.ok(Math.abs(rate(2, cave) - COLLAPSE.chance[2]) < 0.1, `two rooms: ${rate(2, cave)}`);
  assert.ok(Math.abs(rate(3, cave) - COLLAPSE.chance[3]) < 0.1, `three rooms: ${rate(3, cave)}`);
  const ruin = (site, rooms) => ruinInterior(1234, site, rooms, { ring: [0, 1] });
  assert.ok(Math.abs(rate(4, ruin) - COLLAPSE.chance[4]) < 0.1);
  // The same place, the same answer.
  const site = { q: 3, r: -2 };
  assert.equal(fallsAt(99, cave(site, 3), site), fallsAt(99, cave(site, 3), site));
});

test('the fall begins when the heart’s scene is done: the heart cracks first, and the wanderer has a lead', () => {
  for (const type of ['cave', 'ruins']) {
    const { game, begun } = fallingPlace(type);
    const base = interiorLayout(game, game.interior.at);
    assert.equal(begun.lead, COLLAPSE.lead);
    const view = collapseOf(game);
    assert.equal(view.kind, type === 'cave' ? 'cave' : 'ruin');
    assert.deepEqual(view.fallen, []);
    assert.ok(view.next.length >= 1 && view.next.every((h) => ringsOf(base).of(h) === 0), 'the heart’s middle cracks first');
    // The first ring waits so that the shortest way out, any of them, keeps the lead.
    assert.equal(view.wait, Math.max(0, COLLAPSE.lead - ringsOf(base).of(game.interior.position) + routeDeficit(base, game.interior.position)));
    assert.ok(view.spare >= COLLAPSE.lead, `spare ${view.spare}`);
    assert.match(describeEvent(begun), type === 'cave' ? /^Run for the mouth: \d+ steps?/ : /^Run for the door: \d+ steps?/);
    assert.equal(collapseMoment([begun]).tone, 'danger');
    assert.match(collapseStatus(view), /to spare/);
  }
});

test('it spreads a ring a step, rubble is rock to every reader, and walking straight out stays ahead; out first is a reward', () => {
  const { game, turns } = fallingPlace('cave');
  const base = interiorLayout(game, game.interior.at);
  const explored = game.expedition.tally.explored;
  let last = 0;
  let wait = collapseOf(game).wait;
  while (!hexEquals(game.interior.position, base.mouth)) {
    const r = turns.perform(game, { type: 'interiorMove', to: stepOut(game) });
    assert.ok(r.ok, r.reason);
    const view = collapseOf(game);
    if (wait > 0) { assert.equal(view.wait, wait - 1); assert.equal(view.fallen.length, 0); wait -= 1; continue; }
    // Rings 0 … n-1 are down.
    const rings = ringsOf(base);
    assert.ok(view.fallen.every((h) => rings.of(h) < view.fallen.length + 99));
    const down = Math.max(...view.fallen.map((h) => rings.of(h)));
    assert.equal(down, last, 'one more ring each step');
    last += 1;
    assert.ok(!r.events.some((e) => e.type === 'collapseCaught'));
    if (!hexEquals(game.interior.position, base.mouth)) assert.ok(view.spare >= COLLAPSE.lead, `walking straight out keeps the lead (${view.spare})`);
    const layout = insideLayout(game);
    for (const h of view.fallen) {
      assert.equal(layout.isWalkable(h), false);
      assert.equal(layout.tileAt(h).terrain, 'caveWall');
      assert.ok(!layout.floor.some((f) => hexEquals(f, h)));
    }
    assert.equal(turns.perform(game, { type: 'interiorMove', to: view.fallen[0] }).ok, false, 'rubble is not walked on');
  }
  const out = turns.perform(game, { type: 'interiorLeave' });
  assert.ok(out.ok);
  const escaped = out.events.find((e) => e.type === 'collapseEscaped');
  assert.ok(escaped, 'out ahead of the fall');
  assert.equal(game.expedition.tally.explored, explored + 1, 'which counts as one more place explored');
  assert.ok(out.events.some((e) => e.type === 'insightEarned'));
  assert.match(describeEvent(escaped), /no one will walk it again/);
  assert.equal(game.interior, null);
});

test('dawdling is caught: a hit that never kills, thrown clear towards the mouth, and the fall stops', () => {
  const { game, turns } = fallingPlace('ruins');
  const base = interiorLayout(game, game.interior.at);
  game.player.maxHealth = 40;
  game.player.health = 40;
  // Step to and fro on the spot (two hexes) until it comes.
  const here = { ...game.interior.position };
  const there = hexNeighbors(here).find((h) => insideLayout(game).isWalkable(h));
  let caught = null;
  for (let i = 0; i < 40 && !caught; i++) {
    const r = turns.perform(game, { type: 'interiorMove', to: i % 2 ? here : there });
    assert.ok(r.ok, r.reason);
    caught = r.events.find((e) => e.type === 'collapseCaught') ?? null;
    if (caught) assert.equal(r.interrupt?.reason, 'collapse', 'being caught stops a walk');
  }
  assert.ok(caught, 'the fall catches a wanderer who stays');
  assert.equal(caught.damage, Math.ceil(40 * COLLAPSE.harm));
  assert.equal(game.player.health, 40 - caught.damage);
  assert.match(describeEvent(caught), /throws you clear · −8 health/);
  const view = collapseOf(game);
  assert.ok(view.ended && !view.falling && view.next.length === 0);
  const layout = insideLayout(game);
  assert.ok(layout.isWalkable(game.interior.position), 'thrown onto standing floor');
  assert.ok(findPath(game.interior.position, base.mouth, { costOf: (h) => (layout.isWalkable(h) ? 1 : Infinity) }).found, 'from which the mouth can be walked to');
  const fallen = view.fallen.length;
  for (let i = 0; i < 4 && !hexEquals(game.interior.position, base.mouth); i++) turns.perform(game, { type: 'interiorMove', to: stepOut(game) });
  assert.equal(collapseOf(game).fallen.length, fallen, 'nothing more comes down');
  // Never the last point of health.
  game.interior.collapse = { fallen: 0, wait: 0, ended: false };
  game.player.health = 1;
  game.interior.position = { ...base.mouth };
  const deep = base.floor.find((h) => ringsOf(base).of(h) === 1 && !hexEquals(h, base.mouth));
  game.interior.position = { ...deep };
  game.interior.memory.markWalked(deep);
  const away = hexNeighbors(deep).find((h) => base.isWalkable(h) && ringsOf(base).of(h) === 0);
  const r = turns.perform(game, { type: 'interiorMove', to: away });
  const hit = r.events.find((e) => e.type === 'collapseCaught');
  assert.ok(hit);
  assert.equal(hit.damage, 0);
  assert.equal(game.player.health, 1);
  assert.equal(game.expedition.status, 'active');
  // Out after being caught: no reward for it.
  while (!hexEquals(game.interior.position, base.mouth)) turns.perform(game, { type: 'interiorMove', to: stepOut(game) });
  assert.ok(!turns.perform(game, { type: 'interiorLeave' }).events.some((e) => e.type === 'collapseEscaped'));
});

test('a wanderer defeated in the heart’s fight is told nothing more of the place: the expedition is over', () => {
  let deaths = 0;
  for (const poi of world.pois.filter((p) => p.type === 'cave' || p.type === 'ruins')) {
    const game = createGame(world);
    if (siteGuards(game, poi).length || !isWalkedInto(game, poi) || !fallsWhenOpened(game, poi)) continue;
    const stand = hexNeighbors(poi).find((h) => world.isWalkable(h) && !game.enemies.at(h));
    if (!stand) continue;
    game.player.position = { q: stand.q, r: stand.r };
    game.player.maxHealth = game.player.health = 500;
    game.memory.observe(game.player.position, 2);
    const turns = newTurns();
    if (!turns.perform(game, { type: 'interact', at: { q: poi.q, r: poi.r } }).ok || !game.interior) continue;
    const heart = interiorLayout(game, poi).chambers.find((c) => c.heart);
    for (let n = 0; n < 6 && game.interior && !game.interior.collapse; n++) {
      if (!openNextChamber(turns, game)) break;
      // In the heart, a wanderer with nothing left meets what is there head on.
      const last = game.interior && heart.hexes.some((h) => hexEquals(h, game.interior.position));
      for (let i = 0; i < 400 && (game.scene || game.battle) && game.expedition.status === 'active'; i++) {
        if (last && !game.battle) game.player.health = 1; // (a battle takes its health from here as it starts)
        const action = !game.battle ? sceneChoice(game, { strategy: STRATEGIES.greedy }) : last ? { type: 'battleBasic', kind: 'endTurn' } : battleChoice(game, {});
        const r = turns.perform(game, action);
        assert.ok(r.ok, r.reason);
        if (!r.events.some((e) => e.type === 'defeated')) continue;
        deaths += 1;
        assert.ok(!r.events.some((e) => e.type === 'collapseBegins' || e.type === 'sleeperFled'), `${poi.type} at ${poi.q},${poi.r}`);
      }
      if (game.expedition.status !== 'active') break;
    }
    if (deaths >= 3) break;
  }
  assert.ok(deaths >= 1, 'somebody was defeated in a heart');
});

test('a turn spent inside while it falls brings a ring down as a step does', () => {
  const { game, turns } = fallingPlace('ruins');
  const before = collapseOf(game);
  turns.perform(game, { type: 'wait' });
  const after = collapseOf(game);
  assert.ok(after.wait === before.wait - 1 || after.fallen.length > before.fallen.length);
  assert.ok(interiorChoice(game).type === 'interiorMove', 'the bot runs for the mouth');
});

test('what the fall buries is lost: a nook not claimed, a chamber not opened', () => {
  // A cave with a nook of its own left (a barred cell: tests/mechanisms.test.js).
  const open = (g) => nooksOf(g).find((n) => !n.claimed && n.kind !== 'strongbox');
  let place = fallingPlace('cave');
  for (let skip = 1; !open(place.game); skip++) place = fallingPlace('cave', skip);
  const { game, turns } = place;
  const base = interiorLayout(game, game.interior.at);
  const nook = open(game);
  assert.ok(nook, 'the cave has a nook left');
  // Bring the fall past the nook's ring (as steps would).
  game.interior.collapse = { fallen: ringsOf(base).of(nook.at) + 1, wait: 0, ended: false };
  if (!insideLayout(game).isWalkable(game.interior.position)) game.interior.position = { ...base.mouth };
  const lost = nooksOf(game).find((n) => n.index === nook.index);
  assert.equal(lost.lost, true);
  assert.equal(lost.claimed, false);
  assert.equal(insideLayout(game).isWalkable(nook.at), false);
  // Everything fallen: every chamber not opened is lost, and the mouth still stands.
  game.interior.collapse = { fallen: ringsOf(base).last + 1, wait: 0, ended: false };
  game.interior.position = { ...base.mouth };
  assert.ok(chambersOf(game).filter((c) => !c.opened).every((c) => c.lost));
  assert.ok(insideLayout(game).isWalkable(base.mouth));
  assert.equal(collapseOf(game).falling, false);
  assert.ok(turns.perform(game, { type: 'interiorLeave' }).ok);
});

test('a save made mid-fall loads as itself and plays on the same; a fall that cannot be is refused', () => {
  const { game, turns } = fallingPlace('cave');
  for (let i = 0; i < 3; i++) turns.perform(game, { type: 'interiorMove', to: stepOut(game) });
  const data = save(game);
  assert.ok(Array.isArray(data.interior.collapse));
  const back = reload(data);
  assert.ok(back.ok, back.error);
  assert.deepEqual(save(back.game), data);
  assert.deepEqual(collapseOf(back.game), collapseOf(game));
  const step = stepOut(game);
  turns.perform(game, { type: 'interiorMove', to: step });
  newTurns().perform(back.game, { type: 'interiorMove', to: step });
  assert.deepEqual(save(back.game), save(game));

  const tamper = (f) => { const d = JSON.parse(JSON.stringify(save(game))); f(d.interior); return reload(d); };
  assert.match(tamper((i) => { i.collapse = [1, 1, 0]; }).error, /fall in the cave is malformed/);
  assert.match(tamper((i) => { i.collapse = 'x'; }).error, /malformed/);
  const base = interiorLayout(game, game.interior.at);
  const fallenHex = collapseOf(game).fallen.find((h) => !hexEquals(h, base.mouth));
  if (fallenHex) {
    assert.match(tamper((i) => { i.position = [fallenHex.q, fallenHex.r]; }).error, /rubble|walked/);
  }
});

test('in every layout, from anywhere in the heart, the shortest way out outruns the fall with the lead to spare', async () => {
  const { startCollapse, advanceCollapse, isFallen, collapsedLayout } = await import('../src/systems/collapse.js');
  let walks = 0;
  for (let i = 0; i < 120; i++) {
    const site = { q: i % 23 - 11, r: Math.floor(i / 23) - 3 };
    const layouts = [caveInterior(77, site, 2 + (i % 3)), ruinInterior(77, site, 2 + (i % 3), { ring: [i % 6, (i + 2) % 6], great: i % 5 === 0 })];
    for (const base of layouts) {
      const rings = ringsOf(base);
      for (const from of base.chambers.find((c) => c.heart).hexes) {
        const c = startCollapse(base, from);
        let at = from;
        while (!hexEquals(at, base.mouth)) {
          const layout = collapsedLayout(base, c);
          at = findPath(at, base.mouth, { costOf: (h) => (layout.isWalkable(h) ? 1 : Infinity) }).path[1];
          advanceCollapse(base, c);
          assert.ok(!isFallen(base, c, at), 'never caught');
          if (!hexEquals(at, base.mouth)) assert.ok(rings.of(at) - c.fallen + c.wait >= COLLAPSE.lead, 'the lead is kept');
        }
        walks++;
      }
    }
  }
  assert.ok(walks > 500);
});
