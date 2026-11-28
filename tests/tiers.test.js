/**
 * Distance tiers (G10): tierOf at the thresholds, enemy stats per tier on
 * the map and in battle, find tables by tier, older saves, the tier event,
 * the report row and the Map dialog's rings.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hex, hexDistance, hexKey, hexNeighbors, hexRing } from '../src/world/hex.js';
import { createWorld } from '../src/world/world.js';
import { TIERS } from '../src/data/expeditionTuning.js';
import { ENEMY_TYPES } from '../src/data/enemies.js';
import { POI_TYPES, validatePoiType } from '../src/data/pois.js';
import { tierOf, tierIndexAt, tierDefOf, tierBoundaries, TIER_IDS } from '../src/world/tiers.js';
import { rollFind, rollFindEntry, FIND_TABLE_VERSION } from '../src/world/poiPlacement.js';
import { lootItems } from '../src/data/items.js';
import { createGame, createTurnSystem, setOut } from '../src/core/game.js';
import { createCombatReactions, startBattle } from '../src/systems/battleFlow.js';
import { enemyAttackOf, enemyMaxHealth } from '../src/systems/bands.js';
import { inSanctuaryWard } from '../src/systems/enemies.js';
import { restoreGame, serializeGame } from '../src/systems/persistence.js';
import { lastReport } from '../src/systems/expedition.js';
import { SIGHT_RADIUS } from '../src/world/mapMemory.js';
import { reportRows } from '../src/ui/expeditionText.js';
import * as K from '../src/ui/clockText.js';

const RADIUS = 40;
const SEED = 'everwake';
const world = createWorld(SEED, RADIUS);
const opts = { radius: RADIUS, makeWorld: (s, r) => (s === SEED && r === RADIUS ? world : createWorld(s, r)) };
const S = world.sanctuary;
const at = (d) => hex(S.q + d, S.r);

function setup() {
  return { game: createGame(world), turns: createTurnSystem({ reactions: createCombatReactions() }) };
}
function moveTo(game, h) {
  game.player.position = { q: h.q, r: h.r };
  game.memory.observe(h, SIGHT_RADIUS);
  game.memory.markWalked(h);
}

test('tierOf at the thresholds; derived from the distance to the sanctuary', () => {
  assert.deepEqual(TIER_IDS, ['inner', 'mid', 'deep']);
  assert.deepEqual([0, 14, 15, 28, 29, 40, 99].map(tierIndexAt), [0, 0, 1, 1, 2, 2, 2]);
  assert.equal(tierOf(world, S), 'inner');
  assert.equal(tierOf(world, at(14)), 'inner');
  assert.equal(tierOf(world, at(15)), 'mid');
  assert.equal(tierOf(world, hex(S.q, S.r - 28)), 'mid');
  assert.equal(tierOf(world, hex(S.q - 29, S.r + 29)), 'deep');
  assert.equal(tierDefOf(world, at(15)).name, 'Mid Wilds');
  assert.deepEqual(TIERS.map((t) => t.from), [0, 15, 29]);
});

test('enemies have their home tier\'s health and damage, on the map', () => {
  const { game } = setup();
  const seen = new Set();
  for (const e of game.enemies.list) {
    const t = tierDefOf(world, e.home);
    seen.add(t.id);
    assert.equal(e.maxHealth, ENEMY_TYPES[e.type].health + t.health);
    assert.equal(e.health, e.maxHealth);
    assert.equal(enemyAttackOf(game, e), ENEMY_TYPES[e.type].attack + t.damage);
  }
  assert.ok(seen.has('inner') && seen.has('mid') && seen.has('deep'), `this world has enemies in every tier: ${[...seen]}`);
  const mid = game.enemies.list.find((e) => tierOf(world, e.home) === 'mid');
  mid.health = 1;
  game.expedition.status = 'ended';
  setOut(game);
  assert.equal(mid.health, mid.maxHealth, 'healed between expeditions to its tier\'s health');
});

test('enemies have their home tier\'s health and damage, in battle', () => {
  for (const id of TIER_IDS) {
    const { game } = setup();
    const foe = game.enemies.list.find((e) => e.type === 'wolf' && tierOf(world, e.home) === id);
    const spot = hexNeighbors(foe.position).find((h) => world.isWalkable(h) && !game.enemies.at(h));
    moveTo(game, spot);
    foe.mode = 'hunting';
    startBattle(game, [foe]);
    const b = game.battle.enemies().find((e) => e.id === foe.id);
    const t = tierDefOf(world, foe.home);
    assert.deepEqual([b.maxHealth, b.health, b.attack], [ENEMY_TYPES.wolf.health + t.health, foe.health, ENEMY_TYPES.wolf.attack + t.damage], id);
    // Its blows carry the bonus.
    const r = game.battle.serialize();
    assert.equal(r.enemies.find((e) => e.id === foe.id).attack, ENEMY_TYPES.wolf.attack + t.damage);
    // The saved battle fits only with the same strength.
    const saved = serializeGame(game, { savedAt: 'x' });
    assert.equal(restoreGame(JSON.parse(JSON.stringify(saved)), opts).ok, true);
    const off = JSON.parse(JSON.stringify(saved));
    off.battle.enemies[0].attack += 1;
    assert.match(restoreGame(off, opts).error, /wrong strength/);
  }
});

test('find tables are chosen by the POI\'s tier, seeded and repeatable; cards no higher than the tier', () => {
  assert.equal(FIND_TABLE_VERSION, 3);
  for (const d of Object.values(POI_TYPES)) assert.deepEqual(validatePoiType(d), [], d.id);
  const poi = { q: 3, r: -2, type: 'chest' };
  for (let use = 0; use < 2; use++) {
    assert.deepEqual(rollFind(77, poi, use), rollFind(77, poi, use, 'inner'), 'inner is the default');
    for (const tier of TIER_IDS) {
      const f = rollFindEntry(77, poi, use, tier);
      assert.deepEqual(f, rollFindEntry(77, poi, use, tier));
      assert.ok(POI_TYPES.chest.finds[tier].some(([, items]) => JSON.stringify(items) === JSON.stringify(f)), tier);
    }
  }
  // Richer farther out: more items per find on average, and potions or gear more often.
  const total = (tier) => POI_TYPES.ruins.finds[tier].reduce((n, [w, b]) => n + w * Object.values(lootItems(b)).reduce((a, x) => a + x, 0), 0)
    / POI_TYPES.ruins.finds[tier].reduce((n, [w]) => n + w, 0);
  assert.ok(total('inner') < total('mid') && total('mid') < total('deep'));
});

test('searching a place uses its own tier\'s table', () => {
  const { game, turns } = setup();
  const poi = world.pois.find((p) => p.type !== 'shrine' && p.type !== 'ruins' && tierOf(world, p) === 'mid'); // W03: ruins open a scene
  assert.ok(poi, 'a place in the Mid Wilds');
  moveTo(game, poi);
  game.memory.observe(poi, SIGHT_RADIUS);
  for (const e of game.enemies.list) if (hexDistance(e.position, poi) <= 6) game.enemies.kill(e);
  const r = turns.perform(game, { type: 'interact', at: { q: poi.q, r: poi.r } });
  assert.equal(r.ok, true, r.reason);
  assert.deepEqual(r.events[0].found, rollFind(world.seedNumber, poi, 0, 'mid'));
});

test('the first step into a farther tier is announced once per expedition, and the report shows the deepest', () => {
  const { game, turns } = setup();
  const inside = hexRing(S, 14).find((h) => world.isWalkable(h) && hexNeighbors(h).some((n) => hexDistance(n, S) === 15 && world.isWalkable(n)));
  const outside = hexNeighbors(inside).find((n) => hexDistance(n, S) === 15 && world.isWalkable(n));
  for (const e of game.enemies.list) if (hexDistance(e.position, inside) <= 8) game.enemies.kill(e);
  moveTo(game, inside);
  let r = turns.perform(game, { type: 'move', to: outside });
  assert.equal(r.ok, true, r.reason);
  assert.deepEqual(r.events[0], { type: 'tierEntered', tier: 'mid', name: 'Mid Wilds', index: 1 });
  assert.equal(K.describeEvents(r.events.slice(0, 1)), 'You enter the Mid Wilds');
  assert.equal(game.expedition.tally.deepest, 1);
  r = turns.perform(game, { type: 'move', to: inside });
  r = turns.perform(game, { type: 'move', to: outside });
  assert.equal(r.events.some((e) => e.type === 'tierEntered'), false, 'once per expedition');
  // Home again: the report records the deepest tier.
  moveTo(game, at(1));
  turns.perform(game, { type: 'wait' });
  turns.perform(game, { type: 'return' });
  const report = lastReport(game);
  assert.equal(report.deepest, 1);
  assert.equal(reportRows(report).find((x) => x.key === 'deepest').value, 'the Mid Wilds');
  setOut(game);
  assert.equal(game.expedition.tally.deepest, 0);
  moveTo(game, inside);
  r = turns.perform(game, { type: 'move', to: outside });
  assert.equal(r.events[0].type, 'tierEntered', 'a new expedition announces it again');
  // Reports from before G10 have no row.
  const { deepest, ...old } = report;
  assert.equal(reportRows(old).some((x) => x.key === 'deepest'), false);
});

test('saves from before G09/G10 still load with the same enemies; the deepest tier comes from farthest', () => {
  const { game, turns } = setup();
  const mid = game.enemies.list.find((e) => tierOf(world, e.home) === 'mid');
  mid.health = ENEMY_TYPES[mid.type].health; // an old save's full health is its type's
  game.expedition.tally.farthest = 20;
  turns.perform(game, { type: 'wait' });
  const now = serializeGame(game, { savedAt: 'x' });
  const old = JSON.parse(JSON.stringify(now));
  old.version = 6;
  old.expedition = { ...old.expedition, nights: 0, threat: 0, hungry: false, fatigue: 0, stamina: 28, dayStamina: 28, dawnPending: null };
  delete old.expedition.wake;
  delete old.expedition.wakeCarry;
  delete old.expedition.hurtCarry;
  delete old.expedition.tally.peakWake;
  old.expedition.tally.stamina = 0;
  old.expedition.tally.ambushes = 0;
  delete old.expedition.tally.deepest;
  old.enemies = { version: 1, list: old.enemies.list };
  const back = restoreGame(old, opts);
  assert.equal(back.ok, true, back.error);
  assert.deepEqual(back.game.enemies.serialize().list, now.enemies.list, 'the same enemies, where they were');
  // W06: the expedition under way is ended on load as a return, and its report keeps the deepest tier.
  assert.equal(back.game.expedition.status, 'ended');
  assert.equal(back.game.progress.history.at(-1).deepest, 1, 'farthest 20 is the Mid Wilds');
  const m = back.game.enemies.list.find((e) => e.id === mid.id);
  assert.deepEqual([m.health, m.maxHealth], [ENEMY_TYPES[m.type].health, ENEMY_TYPES[m.type].health + tierDefOf(world, m.home).health]);
  // Saved health above its tier's maximum is refused.
  const bad = JSON.parse(JSON.stringify(now));
  bad.enemies.list.find((e) => e[0] === mid.id)[3] = m.maxHealth + 1;
  assert.match(restoreGame(bad, opts).error, /impossible health/);
  const tally = JSON.parse(JSON.stringify(now));
  tally.expedition.tally.deepest = 3;
  assert.match(restoreGame(tally, opts).error, /deepest/);
});

test('a battle saved before W06 is dropped on load: the expedition it was in ends as a return', () => {
  const { game } = setup();
  const foe = game.enemies.list.find((e) => e.type === 'wolf' && tierOf(world, e.home) === 'mid');
  moveTo(game, hexNeighbors(foe.position).find((h) => world.isWalkable(h) && !game.enemies.at(h)));
  foe.mode = 'hunting';
  foe.health = ENEMY_TYPES.wolf.health;
  startBattle(game, [foe]);
  const saved = serializeGame(game, { savedAt: 'x' });
  saved.version = 6;
  saved.battle.version = 1;
  for (const e of saved.battle.enemies) { delete e.maxHealth; delete e.attack; delete e.charge; }
  Object.assign(saved.expedition, { nights: 0, threat: 0, hungry: false, fatigue: 0, stamina: 28, dayStamina: 28, dawnPending: null });
  const back = restoreGame(saved, opts);
  assert.equal(back.ok, true, back.error);
  assert.equal(back.game.battle, null);
  assert.equal(back.game.expedition.status, 'ended');
  assert.equal(back.game.progress.history.at(-1).outcome, 'returned');
});

test('hexRing and the tier boundaries for the Map dialog\'s rings', () => {
  assert.deepEqual(hexRing(S, 0), [S]);
  for (const r of [1, 2, 15]) {
    const ring = hexRing(S, r);
    assert.equal(ring.length, 6 * r);
    assert.equal(new Set(ring.map(hexKey)).size, ring.length);
    assert.ok(ring.every((h) => hexDistance(h, S) === r));
  }
  const rings = tierBoundaries(world);
  assert.deepEqual(rings.map((r) => r.tier), ['mid', 'deep']);
  rings.forEach((ring, i) => {
    const from = TIERS[i + 1].from;
    assert.ok(ring.edges.length > 0 && ring.edges.length <= 12 * from - 6);
    for (const [inside, outside] of ring.edges) {
      assert.equal(hexDistance(inside, outside), 1);
      assert.deepEqual([hexDistance(inside, S), hexDistance(outside, S)], [from - 1, from]);
      assert.ok(world.has(outside));
    }
  });
  assert.equal(inSanctuaryWard(world, S), true);
});
