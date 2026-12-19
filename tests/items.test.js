import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hex } from '../src/world/hex.js';
import { ITEMS, ITEM_IDS, CONSUMABLE_IDS, SLOTS, slotOf, itemDef, validateItem, pickWeighted, validateLootTable } from '../src/data/items.js';
import { ENEMY_TYPES, ENEMY_TYPE_IDS } from '../src/data/enemies.js';
import { POI_TYPES, POI_TYPE_IDS } from '../src/data/pois.js';
import { PLAYER_BASE, STARTING_KIT } from '../src/entities/player.js';
import { SIGHT_RADIUS } from '../src/world/mapMemory.js';
import { rollLoot, rollLootEntry } from '../src/world/enemyPlacement.js';
import { createTurnSystem } from '../src/core/game.js';
import {
  createInventory, addItem, addItems, countOf, removeItem, equip, unequip, equippedIn, equipmentBonus,
} from '../src/systems/inventory.js';
import { playerStats } from '../src/systems/combat.js';
import { createCombatReactions } from '../src/systems/battleFlow.js';
import { inventoryView, useOptions, checkUnequip } from '../src/systems/items.js';
import { createWorld } from '../src/world/world.js';
import { createGame } from '../src/core/game.js';
import { restoreGame, serializeGame } from '../src/systems/persistence.js';
import * as itemText from '../src/ui/itemText.js';
import { describeEvent } from '../src/ui/clockText.js';
import { contextOptions } from '../src/ui/contextActions.js';
import { asciiGame } from './helpers/asciiMap.js';
import { winBattle } from './helpers/battle.js';

const FIELD = [
  '. . . . . . . . . . . .',
  '. . . . . . . . . . . .',
  'S . . . . . . . . . . .',
  '. . . . . . . . . . . .',
];

function setup() {
  const { game, world, marks } = asciiGame(FIELD);
  const turns = createTurnSystem({ reactions: createCombatReactions() });
  return { game, world, marks, turns };
}
function place(game, h) {
  game.player.position = { q: h.q, r: h.r };
  game.memory.observe(h, SIGHT_RADIUS);
}
function foe(game, type, h) {
  const e = game.enemies.add(type, h);
  e.mode = 'hunting';
  return e;
}
const snapshot = (game) => JSON.stringify({
  turn: game.clock.turn, player: game.player, log: game.log.length,
  enemies: game.enemies.list.map((e) => [e.position, e.health, e.mode]),
});
const inv = (game) => game.player.inventory;

// ---------------------------------------------------------------- data

test('item definitions are valid; every loot table names real items', () => {
  for (const id of ITEM_IDS) assert.deepEqual(validateItem(ITEMS[id]), [], id);
  assert.ok(validateItem({ id: 'x', name: 'X', about: 'x', kind: 'weapon' }).some((p) => p.includes('attack')));
  assert.ok(validateItem({ id: 'x', name: 'X', about: 'x', kind: 'gem' }).some((p) => p.includes('unknown kind')));
  for (const id of ['wood', 'stone', 'herbs', 'food']) assert.ok(itemDef(id), `gathered ${id} is an item`);
  assert.deepEqual(CONSUMABLE_IDS, ['food', 'rations', 'healingPotion']);
  assert.equal(ITEMS.herbs.kind, 'material', 'herbs are worked at the sanctuary, not eaten');
  assert.deepEqual(CONSUMABLE_IDS.map((id) => [ITEMS[id].carry, !!ITEMS[id].fieldOnly]), [[6, true], [4, true], [3, false]], 'what the pack holds; only a potion heals in a fight');
  assert.ok(validateItem({ id: 'x', name: 'X', about: 'x', kind: 'consumable', verb: 'Eat', heal: 1, carry: 0 }).some((p) => p.includes('carry')));
  assert.ok(validateItem({ id: 'x', name: 'X', about: 'x', kind: 'consumable', verb: 'Eat', heal: 1, fieldOnly: 'yes' }).some((p) => p.includes('fieldOnly')));
  assert.deepEqual(SLOTS, ['weapon', 'offhand', 'armor', 'charm']);
  assert.equal(slotOf('shortSword'), 'weapon');
  assert.equal(slotOf('ringMail'), 'armor');
  assert.equal(slotOf('herbs'), null);
  assert.equal(slotOf('toString'), null);
  assert.equal(itemDef('constructor'), null);
  for (const t of ENEMY_TYPE_IDS) assert.deepEqual(validateLootTable(ENEMY_TYPES[t].loot, t, { maxGearTier: 2 }), [], t);
  const tables = POI_TYPE_IDS.flatMap((t) => (POI_TYPES[t].finds ? Object.values(POI_TYPES[t].finds) : []));
  for (const t of POI_TYPE_IDS) {
    Object.values(POI_TYPES[t].finds ?? {}).forEach((table, i) => assert.deepEqual(validateLootTable(table, 'finds', { maxCardTier: i + 1, blueprints: true }), []));
  }
  assert.ok(validateLootTable([[1, { gold: 1 }]], 't').some((p) => p.includes('unknown item gold')));
  assert.ok(validateLootTable([], 't').length > 0);
  const found = new Set(tables.flatMap((table) => table.flatMap(([, b]) => Object.keys(b))));
  // Gear is rolled when found (`gear`: data/gearLoot.js).
  for (const id of ['healingPotion', 'gear', 'rations']) assert.ok(found.has(id), `${id} can be found`);
});

test('pickWeighted follows the weights and always returns a copy', () => {
  const table = [[1, { wood: 1 }], [3, { stone: 2 }]];
  assert.deepEqual(pickWeighted(table, 0), { wood: 1 });
  assert.deepEqual(pickWeighted(table, 1), { stone: 2 });
  assert.deepEqual(pickWeighted(table, 3), { stone: 2 });
  assert.deepEqual(pickWeighted(table, 4), { wood: 1 }, 'wraps by the total weight');
  const a = pickWeighted(table, 1);
  a.stone = 99;
  assert.deepEqual(table[1][1], { stone: 2 });
});

// ---------------------------------------------------------------- inventory and starting kit

test('the inventory holds carried counts and worn equipment', () => {
  const i = createInventory();
  assert.deepEqual(i, { items: {}, equipped: { weapon: null, offhand: null, armor: null, charm: null } });
  assert.throws(() => addItem(i, 'gold', 1), RangeError, 'unknown items are refused');
  assert.throws(() => addItem(i, 'wood', 0), RangeError);
  addItems(i, { wood: 2, shortSword: 1 });
  assert.equal(equip(i, 'shortSword'), null, 'nothing was replaced');
  assert.equal(countOf(i, 'shortSword'), 0, 'a worn item is not counted as carried');
  assert.equal(equippedIn(i, 'weapon'), 'shortSword');
  assert.deepEqual(equipmentBonus(i), { attack: 3, defense: 0 });
  addItem(i, 'huntingKnife', 1);
  assert.equal(equip(i, 'huntingKnife'), 'shortSword', 'the sword goes back into the pack');
  assert.equal(countOf(i, 'shortSword'), 1);
  assert.equal(unequip(i, 'weapon'), 'huntingKnife');
  assert.deepEqual(i.equipped, { weapon: null, offhand: null, armor: null, charm: null });
  assert.equal(countOf(i, 'huntingKnife'), 1);
  assert.throws(() => unequip(i, 'weapon'), RangeError);
  assert.throws(() => equip(i, 'wood'), RangeError);
  assert.throws(() => equip(i, 'ringMail'), RangeError, 'not carried');
  assert.throws(() => createInventory({ equipped: { armor: 'shortSword' } }), RangeError);
  removeItem(i, 'wood', 2);
  assert.equal(countOf(i, 'wood'), 0);
});

test('an expedition starts with basic gear worn and modest supplies: attack 6, defense 1', () => {
  const { game } = setup();
  assert.deepEqual(inv(game).equipped, { offhand: null, charm: null, ...STARTING_KIT.equipped });
  assert.deepEqual(inv(game).items, STARTING_KIT.items);
  assert.deepEqual(playerStats(game.player), { attack: 6, defense: 1, focus: 3, maxHealth: 28 }); // 28: a Hardy wanderer
  assert.deepEqual([PLAYER_BASE.attack, PLAYER_BASE.defense, PLAYER_BASE.focus], [4, 0, 3], 'bare-handed');
});

// ---------------------------------------------------------------- equip / unequip

test('equipping costs a turn, swaps gear and updates the stats', () => {
  const { game, turns } = setup();
  place(game, hex(5, 2));
  addItem(inv(game), 'shortSword', 1);
  addItem(inv(game), 'ringMail', 1);
  foe(game, 'wolf', hex(9, 2)); // in sight, hunting, not in reach
  const before = playerStats(game.player).attack;

  let r = turns.perform(game, { type: 'equip', item: 'shortSword' });
  assert.ok(r.ok);
  assert.equal(r.cost, 1);
  assert.equal(game.clock.turn, 1);
  assert.deepEqual(r.events[0], { type: 'equipped', item: 'shortSword', slot: 'weapon', replaced: 'huntingKnife', attack: 7, defense: 1 });
  assert.equal(countOf(inv(game), 'huntingKnife'), 1, 'the knife is carried again');
  assert.equal(countOf(inv(game), 'shortSword'), 0);
  assert.equal(playerStats(game.player).attack, before + 1);

  r = turns.perform(game, { type: 'equip', item: 'ringMail' });
  assert.ok(r.ok);
  assert.deepEqual(r.events[0], { type: 'equipped', item: 'ringMail', slot: 'armor', replaced: 'paddedJerkin', attack: 7, defense: 2 });
  assert.equal(playerStats(game.player).defense, 2);

  r = turns.perform(game, { type: 'unequip', slot: 'armor' });
  assert.ok(r.ok);
  assert.deepEqual(r.events[0], { type: 'unequipped', item: 'ringMail', slot: 'armor', attack: 7, defense: 0 });
  assert.equal(countOf(inv(game), 'ringMail'), 1);
  assert.equal(game.clock.turn, 3);
  assert.deepEqual(game.log.filter((e) => e.type === 'equipped' || e.type === 'unequipped').length, 3, 'logged');
});

test('invalid item actions are refused and cost nothing', () => {
  const { game, turns } = setup();
  place(game, hex(5, 2));
  addItem(inv(game), 'huntingKnife', 1); // a spare of what is worn
  addItem(inv(game), 'wood', 1);
  const cases = [
    [{ type: 'equip', item: 'wood' }, 'notEquipment'],
    [{ type: 'equip', item: 'herbs' }, 'notEquipment'],
    [{ type: 'equip', item: 'gold' }, 'notEquipment'],
    [{ type: 'equip', item: 'toString' }, 'notEquipment'],
    [{ type: 'equip' }, 'notEquipment'],
    [{ type: 'equip', item: 'shortSword' }, 'noItem'],
    [{ type: 'equip', item: 'huntingKnife' }, 'alreadyEquipped'],
    [{ type: 'unequip', slot: 'ring' }, 'badSlot'],
    [{ type: 'unequip', slot: 'toString' }, 'badSlot'],
    [{ type: 'unequip' }, 'badSlot'],
    [{ type: 'use', item: 'healingPotion' }, 'fullHealth'],
    [{ type: 'use', item: 'shortSword' }, 'notUsable'],
    [{ type: 'use', item: 'stone' }, 'notUsable'],
    [{ type: 'use', item: 'food' }, 'noItem'],
  ];
  for (const [action, reason] of cases) {
    const before = snapshot(game);
    const r = turns.perform(game, action);
    assert.deepEqual([r.ok, r.reason], [false, reason], JSON.stringify(action));
    assert.equal(snapshot(game), before, `${JSON.stringify(action)} changes nothing`);
  }
  // An empty slot cannot be emptied again.
  assert.ok(turns.perform(game, { type: 'unequip', slot: 'armor' }).ok);
  const before = snapshot(game);
  assert.equal(turns.perform(game, { type: 'unequip', slot: 'armor' }).reason, 'emptySlot');
  assert.equal(snapshot(game), before);
});

test('equipping beside an enemy gives it a turn: it starts a battle, with the new gear and its cards', () => {
  const { game, turns } = setup();
  place(game, hex(5, 2));
  addItem(inv(game), 'ringMail', 1);
  foe(game, 'wolf', hex(6, 2));
  const r = turns.perform(game, { type: 'equip', item: 'ringMail' });
  assert.ok(r.ok);
  assert.ok(r.events.some((e) => e.type === 'battleStarted'), 'the wolf engages');
  assert.equal(game.battle.player().defense, 2, 'the new armor already counts');
  const deck = [...game.battle.hand(), ...game.battle.serialize().draw];
  assert.ok(deck.includes('holdFast'), 'ring mail gives Hold Fast');
  // Gear cannot be changed mid-battle.
  assert.equal(turns.perform(game, { type: 'unequip', slot: 'armor' }).reason, 'inBattle');
});

// ---------------------------------------------------------------- consumables

test('a healing potion heals (capped) and is used up; the starting rations are food', () => {
  const { game, turns } = setup();
  game.player.health = 6;
  let r = turns.perform(game, { type: 'use', item: 'healingPotion' });
  assert.ok(r.ok);
  assert.deepEqual(r.events[0], { type: 'used', item: 'healingPotion', healed: 12, health: 18, maxHealth: 28, left: 0 });
  assert.equal(countOf(inv(game), 'healingPotion'), 0);
  assert.equal(turns.perform(game, { type: 'use', item: 'healingPotion' }).reason, 'noItem');
  r = turns.perform(game, { type: 'use', item: 'rations' });
  assert.deepEqual([r.events[0].healed, r.events[0].left], [4, 1]);
  game.player.health = 27;
  r = turns.perform(game, { type: 'use', item: 'rations' });
  assert.equal(r.events[0].healed, 1, 'capped at full health');
  assert.equal(countOf(inv(game), 'rations'), 0);
  assert.equal(game.clock.turn, 3);
});

// ---------------------------------------------------------------- rewards

test('a fallen enemy leaves its seeded loot in the same inventory', () => {
  const { game, world, turns } = setup();
  place(game, hex(5, 2));
  const skeleton = foe(game, 'skeleton', hex(6, 2));
  skeleton.health = 1;
  const loot = rollLoot(world.seedNumber, skeleton);
  assert.deepEqual(loot, rollLoot(world.seedNumber, skeleton), 'deterministic');
  const entry = rollLootEntry(world.seedNumber, skeleton);
  assert.ok(ENEMY_TYPES.skeleton.loot.some(([, b]) => JSON.stringify(b) === JSON.stringify(entry)));
  const had = { ...inv(game).items };
  turns.perform(game, { type: 'wait' }); // it engages: a battle
  const r = winBattle(turns, game);
  const fell = r.events.find((e) => e.type === 'enemyDefeated');
  assert.deepEqual(fell.loot, loot);
  assert.deepEqual(r.events.find((e) => e.type === 'battleEnded').loot, loot);
  for (const [id, n] of Object.entries(loot)) assert.equal(countOf(inv(game), id), (had[id] ?? 0) + n);
  // Different homes give different rolls across many enemies.
  const seen = new Set();
  for (let q = 0; q < 40; q++) seen.add(JSON.stringify(rollLoot(9, { type: 'skeleton', home: { q, r: 0 } })));
  assert.ok(seen.size > 1);
  for (let q = 0; q < 20; q++) assert.ok(rollLoot(9, { type: 'wolf', home: { q, r: 3 } }).food >= 1, 'wolves give food');
});

// ---------------------------------------------------------------- the inventory view and the context row

test('inventoryView shows stats, slots and each carried item with its button state', () => {
  const { game } = setup();
  addItem(inv(game), 'wood', 2);
  addItem(inv(game), 'huntingKnife', 1);
  addItem(inv(game), 'ringMail', 1);
  const before = snapshot(game);
  let v = inventoryView(game);
  assert.equal(snapshot(game), before, 'looking changes nothing');
  assert.deepEqual(v.stats, { attack: 6, defense: 1, focus: 3, health: 28, maxHealth: 28 });
  assert.deepEqual(v.slots.map((s) => [s.slot, s.item, s.unequip.ok]), [['weapon', 'huntingKnife', true], ['offhand', null, false], ['armor', 'paddedJerkin', true], ['charm', null, false]]);
  assert.deepEqual(v.items.map((e) => [e.item, e.count, e.action && e.action.type, e.action && (e.action.check.ok || e.action.check.reason)]), [
    ['wood', 2, null, null],
    ['rations', 2, 'use', 'fullHealth'],
    ['healingPotion', 1, 'use', 'fullHealth'],
    ['huntingKnife', 1, 'equip', 'alreadyEquipped'],
    ['ringMail', 1, 'equip', true],
  ]);
  game.player.health = 20;
  v = inventoryView(game);
  assert.equal(v.items.find((e) => e.item === 'rations').action.check.ok, true);
});

test('the context row offers every carried consumable while hurt', () => {
  const { game } = setup();
  assert.deepEqual(contextOptions(game).filter((o) => o.kind === 'use'), []);
  game.player.health = 10;
  assert.deepEqual(useOptions(game).map((o) => o.item), ['rations', 'healingPotion']);
  assert.deepEqual(contextOptions(game).filter((o) => o.kind === 'use').map((o) => o.o.item), ['rations', 'healingPotion']);
});

// ---------------------------------------------------------------- text


// ---------------------------------------------------------------- the off-hand and charm slots

test('the off-hand and charm slots start empty', () => {
  assert.deepEqual(Object.keys(itemText.SLOT_NAMES), SLOTS, 'every slot has a name');
  const { game } = setup();
  for (const slot of ['offhand', 'charm']) {
    assert.equal(equippedIn(inv(game), slot), null);
    assert.deepEqual(checkUnequip(game, slot), { ok: false, reason: 'emptySlot' });
  }
  assert.deepEqual(checkUnequip(game, 'boots'), { ok: false, reason: 'badSlot' });
  assert.equal(itemText.describeSlot('offhand', null), 'Off-hand: none');
  assert.equal(itemText.describeSlot('charm', null), 'Charm: none');
  assert.equal(itemText.describeSlot('weapon', 'huntingKnife'), 'Weapon: Hunting knife (+2 attack)');
  // Empty slots change neither the stats nor the deck.
  assert.deepEqual(equipmentBonus(inv(game)), { attack: 2, defense: 1 });
});

test('off-hand pieces and charms: worn in their slots, they add to the stats, the deck and the rules', () => {
  // (The legendaries have their own test: tests/loot.test.js; the pieces the land made, tests/wonderGifts.test.js.)
  const offhands = ITEM_IDS.filter((id) => ITEMS[id].kind === 'offhand' && !ITEMS[id].legendary && !ITEMS[id].wonder);
  const charms = ITEM_IDS.filter((id) => ITEMS[id].kind === 'charm' && !ITEMS[id].legendary && !ITEMS[id].wonder);
  assert.deepEqual(offhands, ['buckler', 'parryingDagger', 'torch', 'emberStone', 'kiteShield', 'weightedNet', 'smokePot', 'bookOfMarks']);
  assert.deepEqual(charms, ['haresFoot', 'bronzeToken', 'ironRing', 'boneTalisman', 'redThread', 'cinderLocket', 'watchersBead', 'mothWing']);
  for (const id of offhands) assert.ok(Object.keys(ITEMS[id].battleCards ?? {}).length > 0, `${id} gives a card`);
  for (const id of charms) assert.ok(!ITEMS[id].battleCards && Object.keys(ITEMS[id].rules).length === 1, `${id}: one passive, no cards`);
  for (const id of [...offhands, ...charms]) assert.deepEqual(validateItem(ITEMS[id]), [], id);
  assert.equal(itemText.describeSlot('offhand', 'buckler'), 'Off-hand: Buckler (+1 defence, +2 block from Guard)');
  assert.match(itemText.describeSlot('charm', 'haresFoot'), /^Charm: Hare’s foot/);
});

test('what an off-hand piece or a charm may be: any bonus is a whole number, and a charm gives no cards', () => {
  const base = { id: 'x', name: 'X', about: 'x' };
  assert.deepEqual(validateItem({ ...base, kind: 'offhand' }), []);
  assert.deepEqual(validateItem({ ...base, kind: 'offhand', defense: 1, battleCards: { brace: 2 } }), []);
  assert.deepEqual(validateItem({ ...base, kind: 'charm' }), []);
  assert.deepEqual(validateItem({ ...base, kind: 'charm', attack: 1 }), []);
  assert.ok(validateItem({ ...base, kind: 'offhand', defense: 0 }).some((p) => p.includes('defense')));
  assert.ok(validateItem({ ...base, kind: 'charm', attack: 1.5 }).some((p) => p.includes('attack')));
  assert.ok(validateItem({ ...base, kind: 'charm', battleCards: { brace: 1 } }).some((p) => p.includes('no battle cards')));
});

test('a save from before the new slots loads with them empty', () => {
  const world = createWorld('everwake', 40);
  const game = createGame(world);
  const data = JSON.parse(JSON.stringify(serializeGame(game, { savedAt: 'x' })));
  assert.deepEqual(data.player.inventory.equipped, { weapon: 'huntingKnife', offhand: null, armor: 'paddedJerkin', charm: null });
  delete data.player.inventory.equipped.offhand;
  delete data.player.inventory.equipped.charm;
  const back = restoreGame(data, { radius: 40, makeWorld: () => world });
  assert.ok(back.ok, back.error);
  assert.deepEqual(back.game.player.inventory.equipped, { weapon: 'huntingKnife', offhand: null, armor: 'paddedJerkin', charm: null });
  data.player.inventory.equipped.boots = null;
  assert.match(restoreGame(data, { radius: 40, makeWorld: () => world }).error, /unknown slot boots/);
});

test('a weapon says its Attack and its skill, with the Glow that costs, wherever it is listed', () => {
  assert.deepEqual(itemText.weaponBar('huntingKnife'), { verb: 'Cut', skill: 'Double Cut', glow: 2, about: 'Strike twice.', text: 'Attack: Cut · Skill: Double Cut (2 Glow): Strike twice.' });
  assert.equal(itemText.weaponBar('hatchet').text, 'Attack: Chop · Skill: Fell (3 Glow): Strike, +5 attack.');
  for (const id of ['paddedJerkin', 'buckler', 'herbs', 'nothing', null]) assert.equal(itemText.weaponBar(id), null, String(id));
  for (const d of Object.values(ITEMS).filter((x) => x.kind === 'weapon')) assert.match(itemText.weaponBar(d.id).text, /^Attack: \w+ · Skill: .+ \(\d Glow\): .+\.$/, d.id);
});
