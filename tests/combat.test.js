import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hex } from '../src/world/hex.js';
import { TERRAIN, TERRAIN_IDS, validateTerrainDef } from '../src/data/terrain.js';
import { ITEMS } from '../src/data/items.js';
import { SIGHT_RADIUS } from '../src/world/mapMemory.js';
import { createTurnSystem } from '../src/core/game.js';
import { addItem, countOf, removeItem } from '../src/systems/inventory.js';
import { coverAt, damageOf, SANCTUARY_RECOVERY } from '../src/systems/combat.js';
import { createCombatReactions } from '../src/systems/battleFlow.js';
import { useOptions } from '../src/systems/items.js';
import * as combatText from '../src/ui/combatText.js';
import { describeEvent } from '../src/ui/clockText.js';
import { asciiGame } from './helpers/asciiMap.js';

// Combat on the world map since G08: the shared numbers, consumables, the
// player's condition and their text. Fights are battle scenes
// (tests/battle.test.js for the rules, tests/battleScene.test.js for the game).

// A wide open field with a wood (f) and a thicket (d). S (the sanctuary and start) is at the west end.
const FIELD = [
  '. . . . . . . . . . . . . . . . . . . .',
  '. . . . . . . . . . . . . . . . . . . .',
  'S . . . . . . . . . . . . f f d d . . .',
  '. . . . . . . . . . . . . . . . . . . .',
  '. . . . . . . . . . . . . . . . . . . .',
];

function setup(rows = FIELD) {
  const { game, world, marks } = asciiGame(rows);
  const turns = createTurnSystem({ reactions: createCombatReactions() });
  return { game, world, marks, turns };
}
/** Put the player on `h` (test setup only, outside the pipeline). */
function place(game, h) {
  game.player.position = { q: h.q, r: h.r };
  game.memory.observe(h, SIGHT_RADIUS);
}
const act = (turns, game, action) => turns.perform(game, action);
const types = (r) => r.events.map((e) => e.type);
/** Everything a refused action must leave alone. */
const snapshot = (game) => JSON.stringify({
  turn: game.clock.turn, player: game.player, log: game.log.length,
  enemies: game.enemies.list.map((e) => [e.position, e.health, e.mode]),
});

// ---------------------------------------------------------------- data and blows

test('terrain cover is valid data: woods give cover, open ground none', () => {
  for (const id of TERRAIN_IDS) assert.deepEqual(validateTerrainDef(TERRAIN[id]), [], id);
  assert.equal(TERRAIN.grassland.cover, 0);
  assert.equal(TERRAIN.forest.cover, 1);
  assert.equal(TERRAIN.denseForest.cover, 2);
  assert.ok(validateTerrainDef({ ...TERRAIN.forest, cover: -1 }).some((p) => p.includes('cover')));
});

test('blows: attack − defense, at least 1; cover comes from the ground', () => {
  const { game } = setup();
  assert.equal(damageOf(3, 1), 2);
  assert.equal(damageOf(2, 5), 1, 'every blow lands for at least 1');
  assert.deepEqual([hex(6, 2), hex(13, 2), hex(15, 2)].map((h) => coverAt(game.world, h)), [0, 1, 2]);
});

test('Task 10 on-map combat is gone: no Attack, Defend or world Flee action', () => {
  const { game, turns } = setup();
  place(game, hex(6, 2));
  game.enemies.add('wolf', hex(7, 2)).mode = 'hunting';
  for (const action of [{ type: 'attack', at: hex(7, 2) }, { type: 'defend' }, { type: 'flee' }]) {
    const before = snapshot(game);
    const r = act(turns, game, action);
    assert.deepEqual([r.ok, r.reason], [false, 'unknownAction'], action.type);
    assert.equal(snapshot(game), before);
  }
});

// ---------------------------------------------------------------- consumables

test('herbs and food heal (capped), use one item and one turn; refusals cost nothing', () => {
  const { game, turns } = setup();
  place(game, hex(6, 2));
  addItem(game.player.inventory, 'herbs', 2);
  let before = snapshot(game);
  let r = act(turns, game, { type: 'use', item: 'herbs' });
  assert.deepEqual([r.ok, r.reason], [false, 'fullHealth']);
  assert.equal(snapshot(game), before);
  assert.deepEqual(useOptions(game), [], 'no Use button at full health');

  game.player.health = 17;
  assert.deepEqual(useOptions(game).map((o) => [o.item, o.heal, o.count]), [['herbs', ITEMS.herbs.heal, 2], ['rations', 4, 2], ['healingPotion', 7, 1]],
    'every carried consumable, in item order; the heal shown is capped');
  r = act(turns, game, { type: 'use', item: 'herbs' });
  assert.ok(r.ok);
  assert.equal(game.clock.turn, 1);
  assert.deepEqual(r.events, [{ type: 'used', item: 'herbs', healed: 5, health: 22, maxHealth: 24, left: 1 }]);
  assert.equal(countOf(game.player.inventory, 'herbs'), 1);
  r = act(turns, game, { type: 'use', item: 'herbs' });
  assert.equal(r.events[0].healed, 2, 'capped at full health');
  assert.equal(countOf(game.player.inventory, 'herbs'), 0);

  game.player.health = 10;
  for (const [item, reason] of [['herbs', 'noItem'], ['food', 'noItem'], ['wood', 'notUsable'], ['toString', 'notUsable'], [undefined, 'notUsable']]) {
    before = snapshot(game);
    r = act(turns, game, { type: 'use', item });
    assert.deepEqual([r.ok, r.reason], [false, reason], String(item));
    assert.equal(snapshot(game), before);
  }
  addItem(game.player.inventory, 'food', 1);
  r = act(turns, game, { type: 'use', item: 'food' });
  assert.equal(r.events[0].healed, ITEMS.food.heal);
});

test('removeItem refuses to go below zero', () => {
  const inv = { items: { wood: 2 } };
  assert.equal(removeItem(inv, 'wood', 1), 1);
  assert.throws(() => removeItem(inv, 'wood', 2), RangeError);
  assert.equal(removeItem(inv, 'wood', 1), 0);
  assert.deepEqual(inv.items, {});
});

// ---------------------------------------------------------------- recovery

test('ending turns on sanctuary ground restores health; nowhere else does', () => {
  const { game, turns, marks } = setup();
  place(game, hex(6, 2));
  game.player.health = 19;
  let r = act(turns, game, { type: 'wait' });
  assert.deepEqual(types(r), []);
  assert.equal(game.player.health, 19);
  place(game, marks.S);
  r = act(turns, game, { type: 'wait' });
  assert.deepEqual(r.events, [{ type: 'recovered', amount: SANCTUARY_RECOVERY, health: 21, maxHealth: 24 }]);
  act(turns, game, { type: 'move', to: hex(1, 2) }); // still warded
  assert.equal(game.player.health, 23);
  r = act(turns, game, { type: 'wait' });
  assert.equal(r.events[0].amount, 1, 'capped');
  r = act(turns, game, { type: 'wait' });
  assert.deepEqual(types(r), [], 'nothing to report at full health');
});

// ---------------------------------------------------------------- text

test('combat text', () => {
  assert.equal(combatText.describeHealth(18, 24), 'Health 18/24');
  assert.equal(describeEvent({ type: 'used', item: 'herbs', healed: 5, health: 22, maxHealth: 24 }), 'You use herbs: +5 health · 22/24');
  assert.equal(describeEvent({ type: 'used', item: 'food', healed: 3, health: 20, maxHealth: 24 }), 'You eat food: +3 health · 20/24');
  assert.equal(describeEvent({ type: 'recovered', amount: 2, health: 24, maxHealth: 24 }), "The sanctuary's calm restores 2 health · 24/24");
  assert.equal(describeEvent({ type: 'defeated', enemy: 'boar' }), 'You fall to the boar · you wake at the sanctuary, wounds tended, your pack lost');
  assert.equal(describeEvent({ type: 'defeated', enemy: null, wake: true }), 'The Wake takes the last of your strength · you wake at the sanctuary, wounds tended, your pack lost');
  assert.equal(combatText.describeCombatRefused('use', 'fullHealth'), 'You are already at full health');
  assert.equal(combatText.describeCombatRefused('gather', 'inBattle'), 'You are in a battle: fight it out or flee from the arena edge');
  assert.deepEqual(combatText.combatButton('use', { item: 'food', def: ITEMS.food, heal: 3, count: 2 }), {
    text: 'Eat food', where: '+3', label: 'Eat food: +3 health (2 carried)',
  });
});
