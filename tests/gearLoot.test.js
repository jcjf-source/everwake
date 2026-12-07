/**
 * The gear loot generator (data/gearLoot.js): what a tier rolls, and the
 * loot paths that roll it (reward picks, finds, enemies, elites).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GEAR_LOOT, GEAR_TIERS, rollGear, resolveGear, holdsGear, validateGearLoot } from '../src/data/gearLoot.js';
import { GEAR_AFFIXES, GEAR_AFFIX_IDS, MAX_PREFIXES, MAX_SUFFIXES } from '../src/data/gearAffixes.js';
import { ITEMS, itemDef, rarityOf, validateLootTable } from '../src/data/items.js';
import { REWARD_POOLS } from '../src/data/rewards.js';
import { POI_TYPES } from '../src/data/pois.js';
import { ENEMY_TYPES } from '../src/data/enemies.js';
import { ELITE, CHAMPION, AFFIX_IDS as ELITE_AFFIX_IDS } from '../src/data/elites.js';
import { rollLoot, rollLootEntry, rollEliteGear } from '../src/world/enemyPlacement.js';
import { rollFindEntry } from '../src/world/poiPlacement.js';
import { hashInts } from '../src/core/rng.js';
import { createWorld } from '../src/world/world.js';
import { createGame } from '../src/core/game.js';
import { drawPick, takeChoice, pickContextOf } from '../src/systems/rewards.js';
import { countOf } from '../src/systems/inventory.js';
import * as eventText from '../src/ui/eventText.js';

const ROLLS = 600;
const rolls = (tier, opts) => Array.from({ length: ROLLS }, (_, i) => itemDef(rollGear(hashInts(9, i, 1), tier, opts)));
const levelsOf = (d) => (d.affixes ?? []).reduce((n, a) => n + a.level, 0);
const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;

// ---------------------------------------------------------------- the tables

test('every tier has gear tables, and they are checked', () => {
  assert.deepEqual(GEAR_TIERS, ['inner', 'mid', 'deep']);
  assert.deepEqual(validateGearLoot(GEAR_LOOT), []);
  assert.ok(Object.isFrozen(GEAR_LOOT.inner.bases));
  const good = GEAR_LOOT.inner;
  const with_ = (t) => ({ ...GEAR_LOOT, inner: { ...good, ...t } });
  assert.ok(validateGearLoot(with_({ bases: [[1, 'herbs']] })).some((p) => p.includes('not gear')));
  assert.ok(validateGearLoot(with_({ bases: [] })).length > 0);
  assert.ok(validateGearLoot(with_({ affixes: [[1, 4]] })).some((p) => p.includes('0 to 3')));
  assert.ok(validateGearLoot(with_({ affixes: [[0, 1]] })).length > 0);
  assert.ok(validateGearLoot(with_({ levels: [] })).length > 0);
  assert.ok(validateGearLoot({ ...GEAR_LOOT, far: good }).some((p) => p.includes('unknown tier')));
});

// ---------------------------------------------------------------- a roll

test('a roll is a real piece, the same for the same hash, and keeps to its places', () => {
  for (const tier of GEAR_TIERS) {
    assert.equal(rollGear(123, tier), rollGear(123, tier), 'the same hash rolls the same piece');
    for (const d of rolls(tier)) {
      assert.ok(d, tier);
      const places = (p) => (d.affixes ?? []).filter((a) => GEAR_AFFIXES[a.id].place === p).length;
      assert.ok(places('prefix') <= MAX_PREFIXES && places('suffix') <= MAX_SUFFIXES, d.id);
      assert.ok(GEAR_LOOT[tier].bases.some(([, id]) => id === (d.base ?? d.id)), `${d.id} has a base of the ${tier} tier`);
      for (const a of d.affixes ?? []) assert.ok(a.level <= GEAR_LOOT[tier].levels.length, `${d.id}: no level above the tier's`);
    }
  }
  assert.throws(() => rollGear(1, 'far'), /no gear loot/);
});

test('farther out, gear is richer: more affixes, higher levels, rarer', () => {
  const inner = rolls('inner');
  const mid = rolls('mid');
  const deep = rolls('deep');
  assert.ok(mean(inner.map(levelsOf)) < mean(mid.map(levelsOf)) && mean(mid.map(levelsOf)) < mean(deep.map(levelsOf)));
  assert.ok(inner.every((d) => (d.affixes ?? []).every((a) => a.level === 1)), 'the Inner Wilds roll level 1 only');
  assert.ok(inner.some((d) => !d.affixes), 'and plain pieces now and then');
  assert.ok(deep.every((d) => d.affixes?.length >= 1), 'the Deep Frontier never rolls a plain piece');
  assert.ok(deep.some((d) => d.affixes.length === 3) && deep.some((d) => d.affixes.some((a) => a.level === 3)));
  // Every base of a tier and every affix turns up.
  for (const tier of GEAR_TIERS) {
    const seen = new Set(rolls(tier).map((d) => d.base ?? d.id));
    for (const [, id] of GEAR_LOOT[tier].bases) assert.ok(seen.has(id), `${tier}: ${id}`);
  }
  const affixes = new Set(deep.flatMap((d) => d.affixes.map((a) => a.id)));
  assert.deepEqual([...affixes].sort(), [...GEAR_AFFIX_IDS].sort());
  // Rarity follows: the Inner Wilds are mostly common and uncommon; the Deep Frontier is rare and up.
  const share = (list, r) => list.filter((d) => rarityOf(d.id) === r).length / list.length;
  assert.ok(share(inner, 'common') + share(inner, 'uncommon') > 0.85);
  assert.equal(share(deep, 'common'), 0);
  assert.ok(share(deep, 'rare') + share(deep, 'epic') + share(deep, 'legendary') > 0.6);
});

test('a roll can be held to a slot, and to a fewest number of affixes', () => {
  for (const d of rolls('mid', { slot: 'armor' })) assert.equal(d.kind, 'armor');
  for (const d of rolls('inner', { atLeast: 2 })) assert.ok(d.affixes?.length >= 2, d.id);
  // A charm takes prefixes too (Cruel, Stalwart, Barbed), so a champion's charm can carry two affixes.
  for (const d of rolls('deep', { slot: 'charm', atLeast: 2 })) assert.ok(d.kind === 'charm' && d.affixes.length >= 2, d.id);
  assert.throws(() => rollGear(1, 'deep', { slot: 'boots' }), /no boots gear/);
});

test('a loot entry `{ gear: tier }` is rolled into one piece; anything else is left as it is', () => {
  const plain = { healingPotion: 1 };
  assert.equal(resolveGear(plain, 5), plain);
  assert.ok(!holdsGear(plain) && holdsGear({ gear: 'mid' }));
  const out = resolveGear({ gear: 'deep', healingPotion: 1 }, 5);
  const [piece] = Object.keys(out).filter((k) => k !== 'healingPotion');
  assert.deepEqual(out, { healingPotion: 1, [piece]: 1 });
  assert.equal(piece, rollGear(5, 'deep'));
  // In a table: a tier it knows, no higher than the table's own.
  assert.deepEqual(validateLootTable([[1, { gear: 'inner' }]], 't'), []);
  assert.deepEqual(validateLootTable([[1, { gear: 'deep', healingPotion: 1 }]], 't', { maxCardTier: 3 }), []);
  assert.ok(validateLootTable([[1, { gear: 'deep' }]], 't').some((p) => p.includes('above this table')));
  assert.ok(validateLootTable([[1, { gear: 'far' }]], 't').some((p) => p.includes('must name a tier')));
});

// ---------------------------------------------------------------- where it is found

test('the cache’s gear choice, chests, ruins, camps and caves roll gear; no table gives a plain piece by name', () => {
  for (const tier of GEAR_TIERS) assert.ok(REWARD_POOLS.cache[tier].slots[2].every(([, e]) => holdsGear(e)), `cache ${tier}`);
  for (const id of ['ruins', 'chest', 'cave']) for (const tier of GEAR_TIERS) assert.ok(POI_TYPES[id].finds[tier].some(([, e]) => holdsGear(e)), `${id} ${tier}`);
  const named = (table) => table.some(([, e]) => Object.keys(e).some((k) => ITEMS[k] && rarityOf(k)));
  for (const p of Object.values(REWARD_POOLS)) for (const t of Object.values(p)) for (const table of [...t.slots, t.extra, t.fallback]) assert.ok(!named(table));
  for (const d of Object.values(POI_TYPES)) for (const table of Object.values(d.finds ?? {})) assert.ok(!named(table), d.id);
  for (const d of Object.values(ENEMY_TYPES)) assert.ok(!named(d.loot), d.id);
  // A chest's find is part of the world: the same seed, hex and use roll the same piece.
  const chest = { q: 4, r: 1, type: 'chest' };
  for (let q = 0; q < 40; q++) {
    const at = { ...chest, q };
    assert.deepEqual(rollFindEntry(3, at, 0, 'deep'), rollFindEntry(3, at, 0, 'deep'));
  }
});

test('a cache pick offers a rolled piece, shown as gear in its rarity, and taking it puts it in the pack', () => {
  const world = createWorld('everwake', 40);
  let shown = 0;
  for (let s = 0; s < 30; s++) {
    const game = createGame(world);
    const choices = drawPick(game, 'cache', 'deep', (n) => hashInts(s, n, 3));
    const gear = choices.find((c) => c.items && Object.keys(c.items).some((k) => rarityOf(k)));
    assert.ok(gear, 'the gear choice');
    const piece = Object.keys(gear.items).find((k) => rarityOf(k));
    const face = eventText.choiceFace(gear, pickContextOf(game));
    assert.equal(face.kind, 'gear');
    assert.equal(face.rarity, rarityOf(piece));
    assert.equal(face.tag, face.rarity === 'common' ? 'Gear' : `${face.rarity[0].toUpperCase()}${face.rarity.slice(1)} gear`);
    const text = eventText.choiceText(gear, pickContextOf(game));
    assert.ok(text.text.toLowerCase().includes(itemDef(piece).name.toLowerCase()), text.text);
    if (itemDef(piece).affixes) shown += 1;
    takeChoice(game, gear);
    assert.equal(countOf(game.player.inventory, piece), 1);
  }
  assert.ok(shown >= 25, 'deep gear is almost never plain');
  assert.equal(eventText.bundleRarity({ healingPotion: 1 }), null);
  assert.equal(eventText.bundleRarity({ 'shortSword+keen:2+quickening': 1, shortSword: 1 }), 'uncommon');
  assert.equal(eventText.bundleRarity({ 'shortSword+rending': 1, shortSword: 1 }), 'rare');
});

// ---------------------------------------------------------------- enemies and elites

test('skeletons and husks can leave gear; elites and champions always leave a piece of their own', () => {
  const homes = Array.from({ length: 120 }, (_, i) => ({ q: i, r: -i }));
  const gearFrom = (enemy) => Object.keys(rollLoot(11, enemy)).filter((k) => rarityOf(k));
  assert.ok(homes.some((home) => gearFrom({ type: 'skeleton', home }).length), 'a skeleton');
  assert.ok(homes.some((home) => gearFrom({ type: 'husk', home }).length), 'a husk');
  assert.ok(homes.every((home) => gearFrom({ type: 'wolf', home }).length === 0), 'a plain wolf: none');
  const [a, b] = ELITE_AFFIX_IDS;
  for (const home of homes.slice(0, 40)) {
    // Elite: on the map (`elite`) and in a battle (`affixes`), the same piece.
    const elite = rollEliteGear(11, { type: 'wolf', home, elite: [a] });
    assert.equal(elite, rollEliteGear(11, { type: 'wolf', home, affixes: [a] }));
    assert.ok(itemDef(elite).affixes.length >= ELITE.gear.atLeast);
    assert.ok(['rare', 'epic'].includes(rarityOf(elite)), 'an elite’s piece carries a rider at least');
    assert.ok(gearFrom({ type: 'wolf', home, elite: [a] }).includes(elite), 'it is in the loot');
    const champion = rollEliteGear(11, { type: 'wolf', home, elite: [a, b] });
    // A champion's: a legendary, or a rider and a link at least.
    assert.ok(rarityOf(champion) === 'legendary' || (itemDef(champion).affixes.length >= CHAMPION.gear.atLeast && rarityOf(champion) === 'epic'), champion);
    assert.equal(rollEliteGear(11, { type: 'wolf', home, elite: [] }), null);
    // The entry roll is unchanged by being an elite: an elite's loot is its kind's, and the piece.
    assert.deepEqual(rollLootEntry(11, { type: 'wolf', home, elite: [a] }), rollLootEntry(11, { type: 'wolf', home }));
  }
});
