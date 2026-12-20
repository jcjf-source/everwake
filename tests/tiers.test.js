/**
 * Distance tiers (G10): tierOf at the thresholds, enemy stats per tier on
 * the map and in battle, find tables by tier, older saves, the tier event,
 * the report row and the Map dialog's rings.
 */
import { findsOnly } from './helpers/findsOnly.js';
import { test } from 'node:test';
import { GUARD } from '../src/data/guards.js';
import assert from 'node:assert/strict';
import { hex, hexDistance, hexKey, hexNeighbors, hexRing } from '../src/world/hex.js';
import { createWorld } from '../src/world/world.js';
import { SEALED, TIERS, WORLD } from '../src/data/expeditionTuning.js';
import { sealedFoe } from '../src/systems/keepers.js';
import { ENEMY_TYPES, ownNumbers } from '../src/data/enemies.js';
import { PACK } from '../src/data/encounters.js';
import { rankedHealth } from '../src/data/elites.js';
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
import { rarityOf } from '../src/data/items.js';

/** The row of `rows` the find `f` came from, a `{ gear: tier }` in it rolled into one piece; -1 if none. */
const rowOf = (rows, f) => rows.findIndex(([, e]) => {
  if (!('gear' in e)) return JSON.stringify(e) === JSON.stringify(f);
  const { gear, ...rest } = e;
  const piece = Object.keys(f).filter((k) => !(k in rest));
  return piece.length === 1 && rarityOf(piece[0]) !== null && Object.entries(rest).every(([k, n]) => f[k] === n);
});
import * as K from '../src/ui/clockText.js';

const RADIUS = WORLD.radius;
const MID = TIERS[1].from;
const DEEP = TIERS[2].from;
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
  assert.deepEqual([0, MID - 1, MID, DEEP - 1, DEEP, RADIUS, 999].map(tierIndexAt), [0, 0, 1, 1, 2, 2, 2]);
  assert.equal(tierOf(world, S), 'inner');
  assert.equal(tierOf(world, at(MID - 1)), 'inner');
  assert.equal(tierOf(world, at(MID)), 'mid');
  assert.equal(tierOf(world, hex(S.q, S.r - (DEEP - 1))), 'mid');
  assert.equal(tierOf(world, hex(S.q - DEEP, S.r + DEEP)), 'deep');
  assert.equal(tierDefOf(world, at(MID)).name, 'Mid Wilds');
  assert.deepEqual(TIERS.map((t) => t.from), [0, 35, 80]);
});

test('enemies have their home tier\'s health and damage, on the map', () => {
  const { game } = setup();
  const seen = new Set();
  for (const e of game.enemies.list) {
    const t = tierDefOf(world, e.home);
    seen.add(t.id);
    // (A keeper of the stair's seals, or a country's lord, keeps its own numbers: tests/keepers.test.js.)
    if (ownNumbers(e.type)) continue;
    // (A site's guard is stronger than a roaming one of its kind: data/guards.js GUARD.)
    assert.equal(e.maxHealth, rankedHealth(Math.round((ENEMY_TYPES[e.type].health + t.health) * (e.site ? GUARD.health : e.pack !== undefined ? PACK.health : 1)), e.elite));
    assert.equal(e.health, e.maxHealth);
    // (And at home in sealed ground, SEALED.damage more: tests/sealedGround.test.js.)
    assert.equal(enemyAttackOf(game, e), ENEMY_TYPES[e.type].attack + (e.pack !== undefined ? -PACK.attack : t.damage + (e.site ? GUARD.attack : 0)) + (sealedFoe(game, e) ? SEALED.damage : 0));
  }
  assert.ok(seen.has('inner') && seen.has('mid') && seen.has('deep'), `this world has enemies in every tier: ${[...seen]}`);
  const mid = game.enemies.list.find((e) => tierOf(world, e.home) === 'mid' && !e.elite);
  mid.health = 1;
  game.expedition.status = 'ended';
  setOut(game);
  assert.equal(mid.health, mid.maxHealth, 'healed between expeditions to its tier\'s health');
});

test('enemies have their home tier\'s health and damage, in battle', () => {
  for (const id of TIER_IDS) {
    const { game } = setup();
    const foe = game.enemies.list.find((e) => !e.site && !e.elite && e.pack === undefined && tierOf(world, e.home) === id && hexNeighbors(e.position).some((h) => world.isWalkable(h) && !game.enemies.at(h)));
    const spot = hexNeighbors(foe.position).find((h) => world.isWalkable(h) && !game.enemies.at(h));
    moveTo(game, spot);
    foe.mode = 'hunting';
    startBattle(game, [foe]);
    const b = game.battle.enemies().find((e) => e.id === foe.id);
    const t = tierDefOf(world, foe.home);
    const sealed = sealedFoe(game, foe) ? SEALED.damage : 0;
    assert.deepEqual([b.maxHealth, b.health, b.attack], [ENEMY_TYPES[foe.type].health + t.health, foe.health, ENEMY_TYPES[foe.type].attack + t.damage + sealed], id);
    // Its blows carry the bonus.
    const r = game.battle.serialize();
    assert.equal(r.enemies.find((e) => e.id === foe.id).attack, ENEMY_TYPES[foe.type].attack + t.damage + sealed);
    // The saved battle fits only with the same strength.
    const saved = serializeGame(game, { savedAt: 'x' });
    assert.equal(restoreGame(JSON.parse(JSON.stringify(saved)), opts).ok, true);
    const off = JSON.parse(JSON.stringify(saved));
    off.battle.enemies[0].attack += 1;
    assert.match(restoreGame(off, opts).error, /wrong strength/);
  }
});

test('find tables are chosen by the POI\'s tier, seeded and repeatable; cards no higher than the tier', () => {
  assert.equal(FIND_TABLE_VERSION, 5);
  for (const d of Object.values(POI_TYPES)) assert.deepEqual(validatePoiType(d), [], d.id);
  const poi = { q: 3, r: -2, type: 'chest' };
  for (let use = 0; use < 2; use++) {
    assert.deepEqual(rollFind(77, poi, use), rollFind(77, poi, use, 'inner'), 'inner is the default');
    for (const tier of TIER_IDS) {
      const f = rollFindEntry(77, poi, use, tier);
      assert.deepEqual(f, rollFindEntry(77, poi, use, tier));
      assert.ok(rowOf(POI_TYPES.chest.finds[tier], f) >= 0, tier);
    }
  }
  // Richer farther out: more items per find on average, and potions or gear more often (a piece of gear counts as one).
  const total = (tier) => POI_TYPES.ruins.finds[tier].reduce((n, [w, b]) => n + w * Object.entries(lootItems(b)).reduce((a, [k, x]) => a + (k === 'gear' ? 1 : x), 0), 0)
    / POI_TYPES.ruins.finds[tier].reduce((n, [w]) => n + w, 0);
  assert.ok(total('inner') < total('mid') && total('mid') < total('deep'));
});

test('searching a place uses its own tier\'s table', () => {
  const { game, turns } = setup();
  findsOnly(game); // W03/W08: sites open scenes; this is about the find tables they fall back on
  const poi = world.pois.find((p) => p.type !== 'shrine' && tierOf(world, p) === 'mid');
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
  const inside = hexRing(S, MID - 1).find((h) => world.isWalkable(h) && hexNeighbors(h).some((n) => hexDistance(n, S) === MID && world.isWalkable(n)));
  const outside = hexNeighbors(inside).find((n) => hexDistance(n, S) === MID && world.isWalkable(n));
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
});

test('hexRing and the tier boundaries for the Map dialog\'s rings', () => {
  assert.deepEqual(hexRing(S, 0), [S]);
  for (const r of [1, 2, MID]) {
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
