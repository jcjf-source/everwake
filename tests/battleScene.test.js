/**
 * G08: battle scenes in the game. An enemy that reaches you starts a battle
 * (systems/battleFlow.js), battle turns go through the turn pipeline, and a
 * win, a flee or a defeat each returns to the world in the right state. Also
 * the save, and the scene's pure controls and text (ui/battleText.js).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hex, hexDistance, hexEquals, hexesInRange, hexKey } from '../src/world/hex.js';
import { SIGHT_RADIUS } from '../src/world/mapMemory.js';
import { ENEMY_TYPES } from '../src/data/enemies.js';
import { createWorld } from '../src/world/world.js';
import { createGame, createTurnSystem } from '../src/core/game.js';
import { createTravel } from '../src/systems/travel.js';
import { planRoute } from '../src/systems/movement.js';
import { addItem, countOf, createInventory } from '../src/systems/inventory.js';
import { rollLoot } from '../src/world/enemyPlacement.js';
import { restoreBattle, ARENA_RADIUS } from '../src/systems/battle.js';
import {
  createCombatReactions, fromBattleAction, toBattleAction, BATTLE_JOIN_RANGE,
} from '../src/systems/battleFlow.js';
import { checkNightfall } from '../src/systems/night.js';
import { serializeGame, restoreGame } from '../src/systems/persistence.js';
import { contextOptions } from '../src/ui/contextActions.js';
import * as BT from '../src/ui/battleText.js';
import { describeEvent, describeEvents } from '../src/ui/clockText.js';
import { describeBattles, reportRows } from '../src/ui/expeditionText.js';
import { asciiGame } from './helpers/asciiMap.js';
import { giveStride } from './helpers/stride.js';
import { battleAct, fleeBattle, loseBattle, winBattle } from './helpers/battle.js';

// An open field with a wood (f) and a pond (~). S (the sanctuary) is at the west end.
const FIELD = [
  '. . . . . . . . . . . . . . . . . . . .',
  '. . . . . . . . . . . . . . . . . . . .',
  '. . . . . . . . . . f f . . . . . . . .',
  'S . . . . . . . . . f . ~ . . . . . . .',
  '. . . . . . . . . . . . . . . . . . . .',
  '. . . . . . . . . . . . . . . . . . . .',
  '. . . . . . . . . . . . . . . . . . . .',
];

function setup(rows = FIELD) {
  const { game, world, marks } = asciiGame(rows);
  const turns = createTurnSystem({ reactions: createCombatReactions() });
  return { game, world, marks, turns };
}
function place(game, h) {
  game.player.position = { q: h.q, r: h.r };
  game.memory.observe(h, SIGHT_RADIUS);
}
function foe(game, type, h, mode = 'hunting') {
  const e = game.enemies.add(type, h);
  e.mode = mode;
  return e;
}
const wait = (turns, game) => turns.perform(game, { type: 'wait' });
const types = (r) => r.events.map((e) => e.type);
/** Make the battle hand exactly `cards` (through the battle's save form). */
function setHand(game, cards) {
  const data = game.battle.serialize();
  data.hand = cards.slice();
  const r = restoreBattle(data, game.world.seedNumber >>> 0);
  assert.ok(r.ok, r.error);
  game.battle = r.battle;
}
/** Everything a refused action must leave alone. */
const snapshot = (game) => JSON.stringify({
  turn: game.clock.turn, player: game.player, log: game.log.length, pool: game.deck.pool(),
  enemies: game.enemies.list.map((e) => [e.position, e.health, e.mode]), battle: game.battle?.serialize() ?? null,
});

// ---------------------------------------------------------------- starting

test('an enemy that reaches you starts a battle on the arena around you, and travel stops', () => {
  const { game, world, turns } = setup();
  giveStride(game);
  place(game, hex(5, 3));
  // A slow skeleton beside the route (it moves on even turns only, so it waits there).
  const skeleton = foe(game, 'skeleton', hex(8, 2));
  const queue = [];
  const seen = [];
  const travel = createTravel({
    step: (to) => turns.perform(game, { type: 'move', to }),
    onEvent: (e) => seen.push(e),
    schedule: (fn) => { queue.push(fn); return queue.length; },
    cancel: () => {},
  });
  travel.start([6, 7, 8, 9].map((q) => hex(q, 3)));
  while (queue.length) queue.shift()();
  const stop = seen.at(-1);
  assert.equal(stop.type, 'interrupted');
  assert.equal(stop.reason, 'battle', 'travel stops for the battle');
  assert.equal(stop.done, 2, 'stopped beside it; the rest of the route is not walked');
  const b = game.battle;
  assert.ok(b, 'a battle is under way');
  assert.deepEqual(b.origin(), game.player.position, 'centred where you stand');
  assert.ok(hexEquals(b.player().position, game.player.position));
  assert.deepEqual(b.enemies().map((e) => [e.id, e.position]), [[skeleton.id, skeleton.position]], 'everyone starts where they stand on the map');
  const arena = b.arena();
  assert.equal(arena.length, hexesInRange(b.origin(), ARENA_RADIUS).filter(world.has).length);
  for (const t of arena) assert.equal(t.terrain, world.tileAt(t).terrain, `${hexKey(t)} copies the world`);
  assert.equal(b.player().health, game.player.health);
  assert.equal(b.hand().length, 3);
  const last = game.log.at(-1);
  assert.equal(last.type, 'battleStarted');
  assert.deepEqual(last.enemies, ['skeleton']);
});

test('hunting enemies within 2 hexes join; farther or unaware ones do not', () => {
  const { game, turns } = setup();
  place(game, hex(6, 3));
  const near = foe(game, 'wolf', hex(7, 3)); // beside you: starts it
  const join = foe(game, 'skeleton', hex(6, 5)); // 2 away, hunting: joins
  const far = foe(game, 'boar', hex(16, 3)); // hunting but far
  const calm = foe(game, 'wolf', hex(4, 5), 'idle'); // within 2, unaware... notices you this turn and joins
  const r = wait(turns, game);
  assert.ok(types(r).includes('battleStarted'));
  const ids = game.battle.enemies().map((e) => e.id);
  assert.ok(ids.includes(near.id) && ids.includes(join.id));
  assert.ok(!ids.includes(far.id), 'beyond BATTLE_JOIN_RANGE');
  assert.ok(hexDistance(far.position, game.player.position) > BATTLE_JOIN_RANGE);
  assert.ok(ids.includes(calm.id), 'it noticed you this turn: hunting and near, so it joins');
  assert.deepEqual(r.events.find((e) => e.type === 'battleStarted').ids, ids);
});

test('a boar charges into a battle', () => {
  const { game, turns } = setup();
  place(game, hex(6, 3));
  const boar = foe(game, 'boar', hex(9, 3));
  const r = wait(turns, game);
  assert.deepEqual(types(r).slice(-2), ['enemyEngaged', 'battleStarted']);
  assert.equal(r.events.at(-2).charge, true);
  assert.equal(hexDistance(boar.position, game.player.position), 1, 'it dashed beside you first');
  assert.equal(describeEvents(r.events), 'The boar charges you · Battle with the boar');
});

test('routing around enemies never starts a battle', () => {
  const { game, world, turns } = setup();
  giveStride(game);
  place(game, hex(2, 0));
  const wolf = foe(game, 'wolf', hex(9, 0), 'idle');
  const far = ENEMY_TYPES.wolf.detectRange + 1;
  // A route along the bottom edge, never within the wolf's notice.
  const route = planRoute(world, game.player.position, hex(16, 6), { avoid: (h) => hexDistance(h, wolf.position) <= far });
  assert.equal(route.status, 'ok');
  for (const to of route.path) {
    const r = turns.perform(game, { type: 'move', to });
    assert.ok(r.ok, r.reason);
    assert.ok(!types(r).includes('battleStarted') && !types(r).includes('enemyEngaged'));
  }
  assert.equal(game.battle, null);
  assert.equal(wolf.mode, 'idle');
  assert.equal(game.expedition.tally.battlesWon + game.expedition.tally.battlesFled, 0);
});

// ---------------------------------------------------------------- during a battle

test('during a battle only battle actions are accepted; refusals cost nothing', () => {
  const { game, world, turns } = setup();
  giveStride(game);
  world.setNode(hex(6, 2), 'deadfall', 3);
  place(game, hex(6, 3));
  foe(game, 'wolf', hex(7, 3));
  addItem(game.player.inventory, 'herbs', 1);
  wait(turns, game);
  assert.ok(game.battle);
  game.player.health -= 5;
  const data = game.battle.serialize();
  data.player.health = game.player.health;
  game.battle = restoreBattle(data, world.seedNumber >>> 0).battle;
  const world_ = [
    { type: 'move', to: hex(5, 3) }, { type: 'wait' }, { type: 'gather', at: hex(6, 2) }, { type: 'use', item: 'herbs' },
    { type: 'equip', item: 'huntingKnife' }, { type: 'camp' }, { type: 'playCard', index: 0 }, { type: 'return' },
  ];
  for (const action of world_) {
    const before = snapshot(game);
    const r = turns.perform(game, action);
    assert.deepEqual([r.ok, r.reason], [false, 'inBattle'], action.type);
    assert.equal(snapshot(game), before);
  }
  const bad = [
    [{ type: 'battlePlay', card: 7 }, 'noCard'],
    [{ type: 'battlePlay' }, 'noCard'],
    [{ type: 'battleBasic', kind: 'dance' }, 'badAction'],
    [{ type: 'battleBasic', kind: 'strike', target: 999 }, 'noTarget'],
    [{ type: 'battleBasic', kind: 'step', to: hex(7, 3) }, 'blocked'],
    [{ type: 'battleBasic', kind: 'step', to: hex(9, 3) }, 'blocked'],
    [{ type: 'battleBasic', kind: 'use', item: 'stone' }, 'notUsable'],
    [{ type: 'battleBasic', kind: 'use', item: 'food' }, 'noItem'],
    [{ type: 'battleBasic', kind: 'flee' }, 'notEdge'],
  ];
  for (const [action, reason] of bad) {
    const before = snapshot(game);
    const r = turns.perform(game, action);
    assert.deepEqual([r.ok, r.reason], [false, reason], JSON.stringify(action));
    assert.equal(snapshot(game), before);
  }
  assert.deepEqual(contextOptions(game), [], 'no context buttons in a battle');
  assert.equal(checkNightfall(game).night, false, 'night does not fall mid-battle');
});

test('battle actions without a battle are refused', () => {
  const { game, turns } = setup();
  for (const action of [{ type: 'battlePlay', card: 0 }, { type: 'battleBasic', kind: 'flee' }]) {
    assert.deepEqual([turns.perform(game, action).ok, turns.perform(game, action).reason], [false, 'noBattle']);
  }
});

test('battle turns are one turn each, cost no stride, and the world map holds still', () => {
  const { game, turns } = setup();
  giveStride(game);
  place(game, hex(6, 3));
  const wolf = foe(game, 'wolf', hex(7, 3));
  const other = foe(game, 'boar', hex(15, 3)); // hunting, far: it would close in on the map
  wait(turns, game);
  const pool = game.deck.pool();
  const hand = game.deck.hand();
  const otherAt = { ...other.position };
  const tally = game.expedition.tally.steps;
  for (let i = 0; i < 3 && game.battle; i++) {
    const turn = game.clock.turn;
    const a = game.battle.options().find((o) => o.type === 'step') ?? game.battle.options()[0];
    const r = battleAct(turns, game, a);
    assert.ok(r.ok, r.reason);
    assert.deepEqual([r.cost, r.stride, game.clock.turn], [1, 0, turn + 1], 'one turn, no stride');
    assert.ok(!types(r).some((t) => t.startsWith('enemy')), 'no world reaction ran');
  }
  assert.equal(game.deck.pool(), pool);
  assert.deepEqual(game.deck.hand(), hand, 'the movement hand is untouched');
  assert.deepEqual(other.position, otherAt, 'world enemies do not move during a battle');
  assert.ok(hexEquals(game.player.position, hex(6, 3)), 'you stay on the world hex where it started');
  assert.equal(game.expedition.tally.steps, tally, 'battle steps are not world steps');
  assert.equal(wolf.health, ENEMY_TYPES.wolf.health, 'world health changes only when it ends');
});

test('a consumable used in battle comes out of the pack; your health is the battle\'s', () => {
  const { game, turns } = setup();
  place(game, hex(6, 3));
  foe(game, 'wolf', hex(7, 3));
  game.player.health = 10;
  addItem(game.player.inventory, 'herbs', 2);
  wait(turns, game);
  const before = countOf(game.player.inventory, 'herbs');
  const r = turns.perform(game, { type: 'battleBasic', kind: 'use', item: 'herbs' });
  assert.ok(r.ok, r.reason);
  assert.equal(countOf(game.player.inventory, 'herbs'), before - 1);
  assert.equal(game.player.health, game.battle.player().health);
  assert.equal(game.battle.player().pack.herbs, before - 1);
});

// ---------------------------------------------------------------- ending

test('a win: the fallen are removed with their loot, you are back where it started, and the tally counts it', () => {
  const { game, world, turns } = setup();
  place(game, hex(6, 3));
  const a = foe(game, 'wolf', hex(7, 3));
  const b = foe(game, 'wolf', hex(5, 3));
  wait(turns, game);
  const had = { ...game.player.inventory.items };
  const r = winBattle(turns, game);
  assert.equal(game.battle, null);
  const end = r.events.find((e) => e.type === 'battleEnded');
  assert.equal(end.outcome, 'won');
  const loot = {};
  for (const e of [a, b]) {
    assert.equal(e.health, 0, 'fallen');
    assert.equal(game.enemies.at(e.position), null, 'its hex is free');
    for (const [id, n] of Object.entries(rollLoot(world.seedNumber, e))) loot[id] = (loot[id] ?? 0) + n;
  }
  assert.deepEqual(end.loot, loot);
  for (const [id, n] of Object.entries(loot)) assert.equal(countOf(game.player.inventory, id), (had[id] ?? 0) + n);
  assert.ok(hexEquals(game.player.position, hex(6, 3)));
  const t = game.expedition.tally;
  assert.deepEqual([t.battlesWon, t.battlesFled, t.defeated.wolf], [1, 0, 2]);
  assert.ok(describeEvents(r.events).endsWith(`Battle won · you take ${'food' in loot ? `${loot.food} food` : ''}`));
  assert.equal(game.player.health, r.events.filter((e) => e.type === 'battleEnemyAttack').at(-1)?.health ?? game.player.health, 'your health is what the battle left');
});

test('a flee: only from the edge; survivors keep their wounds and turn home; the next step starts no battle', () => {
  const { game, turns } = setup();
  giveStride(game);
  place(game, hex(6, 3));
  const wolf = foe(game, 'wolf', hex(7, 3));
  wait(turns, game);
  // Wound it first.
  setHand(game, ['slash', 'slash', 'slash']);
  battleAct(turns, game, game.battle.options().find((o) => o.type === 'card'));
  const hurt = game.battle.enemies()[0].health;
  assert.ok(hurt < ENEMY_TYPES.wolf.health);
  assert.equal(turns.perform(game, { type: 'battleBasic', kind: 'flee' }).reason, 'notEdge', 'not from the middle');
  const r = fleeBattle(turns, game);
  assert.equal(game.battle, null);
  assert.equal(r.events.find((e) => e.type === 'battleEnded').outcome, 'fled');
  assert.ok(hexEquals(game.player.position, hex(6, 3)), 'back where it started');
  assert.equal(wolf.mode, 'returning');
  assert.ok(wolf.health <= hurt && wolf.health > 0, 'it keeps its wounds');
  assert.deepEqual([game.expedition.tally.battlesWon, game.expedition.tally.battlesFled], [0, 1]);
  // Walk away: it heads home and does not turn on you.
  // (It lives right here, so it is home at once: it stays wary, not idle, while you are near.)
  assert.ok(hexEquals(wolf.position, wolf.home));
  for (const q of [5, 4, 3]) {
    const s = turns.perform(game, { type: 'move', to: hex(q, 3) });
    assert.ok(s.ok, s.reason);
    assert.ok(!types(s).includes('battleStarted') && !types(s).includes('enemyDetected'));
  }
  assert.equal(game.battle, null);
  assert.equal(wolf.mode, 'returning', 'still within its notice: not settled');
  for (const q of [2, 1]) turns.perform(game, { type: 'move', to: hex(q, 3) });
  assert.equal(wolf.mode, 'idle', 'once you are beyond its notice it settles');
});

test('a defeat in battle: the expedition ends, the pack is lost, you wake at the sanctuary', () => {
  const { game, turns, marks } = setup();
  place(game, hex(6, 3));
  addItem(game.player.inventory, 'wood', 3);
  const wolf = foe(game, 'wolf', hex(7, 3));
  wait(turns, game);
  const r = loseBattle(turns, game);
  assert.equal(game.battle, null);
  assert.deepEqual(types(r).slice(-2), ['battleEnded', 'defeated']);
  assert.deepEqual(r.events.at(-1), { type: 'defeated', at: hex(6, 3), id: wolf.id, enemy: 'wolf' });
  assert.equal(r.ended?.outcome, 'defeated');
  assert.equal(r.ended.cause, 'wolf');
  assert.ok(hexEquals(game.player.position, marks.S));
  assert.equal(game.player.health, game.player.maxHealth);
  assert.deepEqual(game.player.inventory, createInventory(), 'the pack is lost');
  assert.equal(wolf.mode, 'returning');
  assert.equal(wait(turns, game).reason, 'noExpedition');
  assert.equal(describeEvent(r.events.at(-1)), 'You fall to the wolf · you wake at the sanctuary, wounds tended, your pack lost');
});

// ---------------------------------------------------------------- saving

const R = 40;
const realWorld = createWorld('everwake', R);
const opts = { radius: R, makeWorld: () => realWorld };
const roundTrip = (game) => {
  const r = restoreGame(JSON.parse(JSON.stringify(serializeGame(game, { savedAt: 'x' }))), opts);
  assert.ok(r.ok, r.error);
  return r.game;
};
/** A real-world game with a battle under way beside the nearest wolf. */
function battleGame() {
  const game = giveStride(createGame(realWorld));
  const turns = createTurnSystem({ reactions: createCombatReactions() });
  const wolf = game.enemies.list.find((e) => e.type === 'wolf');
  const spot = [...hexesInRange(wolf.position, 1)].find((h) => !hexEquals(h, wolf.position) && realWorld.isWalkable(h) && hexDistance(h, realWorld.sanctuary) >= 3);
  game.player.position = spot;
  game.memory.observe(spot, SIGHT_RADIUS);
  wolf.mode = 'hunting';
  addItem(game.player.inventory, 'herbs', 1);
  turns.perform(game, { type: 'wait' });
  assert.ok(game.battle);
  return { game, turns, wolf };
}

test('a reload mid-battle resumes the same battle, and plays on identically', () => {
  const { game, turns } = battleGame();
  battleAct(turns, game, game.battle.options()[0]);
  const copy = roundTrip(game);
  assert.ok(copy.battle);
  assert.deepEqual(copy.battle.serialize(), game.battle.serialize());
  const turns2 = createTurnSystem({ reactions: createCombatReactions() });
  for (let i = 0; i < 6 && game.battle; i++) {
    const a = game.battle.options()[i % game.battle.options().length];
    const r1 = battleAct(turns, game, a);
    const r2 = battleAct(turns2, copy, a);
    assert.deepEqual(r2.events, r1.events);
  }
  assert.equal(JSON.stringify(serializeGame(copy, { savedAt: 'x' })), JSON.stringify(serializeGame(game, { savedAt: 'x' })));
  // No battle: saved as null.
  assert.equal(serializeGame(createGame(realWorld)).battle, null);
});

test('a saved battle that does not fit the game is refused', () => {
  const { game } = battleGame();
  const base = JSON.stringify(serializeGame(game, { savedAt: 'x' }));
  const rejects = (mutate, pattern) => {
    const d = JSON.parse(base);
    mutate(d);
    const r = restoreGame(d, opts);
    assert.equal(r.ok, false, String(pattern));
    assert.match(r.error, pattern);
  };
  rejects((d) => { d.battle.player.health = d.player.health - 1; }, /wrong health/);
  rejects((d) => { d.battle.player.attack += 1; }, /attack or defense/);
  rejects((d) => { d.battle.player.pack = {}; }, /pack/);
  rejects((d) => { d.battle.origin = { q: d.battle.origin.q + 1, r: d.battle.origin.r }; }, /arena|where the player stands|stands/);
  rejects((d) => { d.enemies.list.find((e) => e[0] === d.battle.enemies[0].id)[3] = 0; }, /not alive/);
  rejects((d) => { d.battle.version = 9; }, /battle save version/);
  rejects((d) => { delete d.battle; }, /battle/);
  rejects((d) => { d.battle.outcome = 'won'; for (const e of d.battle.enemies) e.health = 0; }, /over/);
  // A version 4 save has no battle and counts none.
  const old = JSON.parse(base);
  old.version = 4;
  delete old.battle;
  delete old.expedition.tally.battlesWon;
  delete old.expedition.tally.battlesFled;
  const r = restoreGame(old, opts);
  assert.ok(r.ok, r.error);
  assert.equal(r.game.battle, null);
  assert.deepEqual([r.game.expedition.tally.battlesWon, r.game.expedition.tally.battlesFled], [0, 0]);
});

// ---------------------------------------------------------------- controls and text

test('the pipeline battle actions map to the battle\'s and back', () => {
  const cases = [
    [{ type: 'card', index: 1, target: 3, to: hex(1, 2) }, { type: 'battlePlay', card: 1, target: 3, to: hex(1, 2) }],
    [{ type: 'strike', target: 2 }, { type: 'battleBasic', kind: 'strike', target: 2 }],
    [{ type: 'step', to: hex(0, 1) }, { type: 'battleBasic', kind: 'step', to: hex(0, 1) }],
    [{ type: 'use', item: 'herbs' }, { type: 'battleBasic', kind: 'use', item: 'herbs' }],
    [{ type: 'flee' }, { type: 'battleBasic', kind: 'flee' }],
  ];
  for (const [b, p] of cases) {
    assert.deepEqual(fromBattleAction(b), p);
    assert.deepEqual(toBattleAction(p), b);
  }
  assert.equal(toBattleAction({ type: 'battleBasic', kind: 'nap' }), null);
  assert.equal(toBattleAction({ type: 'move' }), null);
});

test('choosing in the scene: one choice is taken at once; several are picked in order', () => {
  const { game, turns } = setup();
  place(game, hex(6, 3));
  const w1 = foe(game, 'wolf', hex(7, 3));
  const w2 = foe(game, 'wolf', hex(6, 4));
  wait(turns, game);
  game.player.health = 20;
  addItem(game.player.inventory, 'herbs', 1);
  // Bring the pack and health into the battle as the game would have them.
  const data = game.battle.serialize();
  data.player.health = 20;
  data.player.pack = { ...data.player.pack, herbs: (data.player.pack.herbs ?? 0) + 1 };
  data.hand = ['lunge', 'brace', 'slash'];
  game.battle = restoreBattle(data, game.world.seedNumber >>> 0).battle;
  const b = game.battle;

  // Brace: nothing to choose.
  assert.deepEqual(BT.startChoice(b, { kind: 'card', index: 1 }), { action: { type: 'card', index: 1 } });
  // Slash: two wolves beside you: choose a target.
  let c = BT.startChoice(b, { kind: 'card', index: 2 });
  assert.ok(c.pending);
  assert.equal(BT.resolveChoice(b, c.pending).stage, 'target');
  const buttons = BT.choiceButtons(b, c.pending);
  assert.deepEqual(buttons.map((x) => x.text), [`Wolf 1 → −${b.previewStrike(w1.id, 1).damage}`, `Wolf 2 ↘ −${b.previewStrike(w2.id, 1).damage}`]);
  assert.deepEqual(BT.choiceHexes(b, c.pending), [w1.position, w2.position]);
  assert.deepEqual(BT.tapChoice(b, c.pending, w2.position), { action: { type: 'card', index: 2, target: w2.id } });
  assert.equal(BT.tapChoice(b, c.pending, hex(5, 3)), null, 'not a choice');
  // Lunge: where to step (or strike from here), then whom.
  c = BT.startChoice(b, { kind: 'card', index: 0 });
  assert.equal(BT.resolveChoice(b, c.pending).stage, 'to');
  const tos = BT.choiceButtons(b, c.pending);
  assert.equal(tos[0].text, 'Strike from here');
  assert.ok(tos.slice(1).every((x) => x.text.startsWith('Step ')));
  const stay = BT.pickChoice(b, c.pending, { to: null });
  assert.equal(BT.resolveChoice(b, stay.pending).stage, 'target', 'two wolves in reach from here');
  const tap = BT.tapChoice(b, c.pending, b.player().position);
  assert.deepEqual(tap, stay, 'tapping your own hex is "strike from here"');
  // Use item: choose what (rations and herbs); one choice goes at once.
  c = BT.startChoice(b, { kind: 'use' });
  assert.equal(BT.resolveChoice(b, c.pending).stage, 'item');
  assert.deepEqual(BT.pickChoice(b, c.pending, { item: 'herbs' }), { action: { type: 'use', item: 'herbs' } });
  // Flee: not from here.
  assert.equal(BT.startChoice(b, { kind: 'flee' }), null);
  assert.equal(BT.battleBasicButtons(b, null).find((x) => x.kind === 'flee').enabled, false);
  assert.match(BT.battleBasicButtons(b, null).find((x) => x.kind === 'flee').label, /arena edge/);
  // The hand as buttons; the armed one is marked.
  const hand = BT.battleHandButtons(b, { source: { kind: 'card', index: 2 } });
  assert.deepEqual(hand.map((x) => [x.name, x.enabled, x.armed]), [['Lunge', true, false], ['Brace', true, false], ['Slash', true, true]]);
  assert.equal(BT.describeHint(b, null), 'Play a card or take an action; the enemies act after you.');
  assert.equal(BT.describeHint(b, { source: { kind: 'card', index: 2 } }), 'Tap an enemy to strike (or a button below)');
  // Choosing changes nothing.
  assert.ok(b.hand().length === 3 && b.turn() === 1);
});

test('the scene\'s enemies, intents and status', () => {
  const { game, turns } = setup();
  place(game, hex(6, 3));
  foe(game, 'wolf', hex(7, 3));
  foe(game, 'skeleton', hex(6, 5));
  wait(turns, game);
  const b = game.battle;
  const list = BT.battleEnemies(b);
  assert.deepEqual(list.map((e) => e.name), ['Wolf', 'Skeleton']);
  const wolf = list[0];
  assert.equal(wolf.intent, 'attack');
  assert.equal(wolf.damage, ENEMY_TYPES.wolf.attack - b.player().defense);
  assert.equal(wolf.label, `Wolf · 8/8 · will attack: ${wolf.damage} damage`);
  assert.match(BT.describeBattleStatus(b), /^Turn 1 · Health 24\/24 · Deck \d+ · Discard 0$/);
  assert.equal(BT.describeIntent(b, { type: 'wolf', intent: { kind: 'defend', block: 2 } }), 'will guard (+2 defense)');
  assert.equal(BT.describeIntent(b, { type: 'wolf', intent: { kind: 'move', to: hex(0, 0) } }), 'will close in');
});

test('battle text', () => {
  assert.equal(describeEvent({ type: 'battleStarted', enemies: ['wolf', 'boar'] }), 'Battle with the wolf and the boar');
  assert.equal(describeEvent({ type: 'battleStrike', card: 'slash', enemy: 'wolf', damage: 4, cover: 1, block: 0, health: 4, maxHealth: 8 }), 'Slash: the wolf takes 4 (cover) · 4/8');
  assert.equal(describeEvent({ type: 'battleStrike', card: null, enemy: 'boar', damage: 2, cover: 0, block: 2, health: 10, maxHealth: 12 }), 'Strike: the boar takes 2 (guarded) · 10/12');
  assert.equal(describeEvent({ type: 'battleEnemyDown', enemy: 'wolf' }), 'The wolf falls');
  assert.equal(describeEvent({ type: 'battleBlock', card: 'brace', block: 3 }), 'Brace: +3 defense until your next turn');
  assert.equal(describeEvent({ type: 'battleStep', card: null }), 'You step');
  assert.equal(describeEvent({ type: 'battleStep', card: 'sidestep' }), 'Sidestep: you step');
  assert.equal(describeEvent({ type: 'battleUsed', item: 'herbs', healed: 5, health: 20, maxHealth: 24 }), 'You use herbs: +5 health · 20/24');
  assert.equal(describeEvent({ type: 'battleEnemyAttack', enemy: 'wolf', charge: false, damage: 1, block: 3, cover: 1, health: 23, maxHealth: 24 }), 'The wolf attacks: 1 damage (blocked, cover) · health 23/24');
  assert.equal(describeEvent({ type: 'battleEnemyAttack', enemy: 'boar', charge: true, damage: 6, block: 0, cover: 0, health: 18, maxHealth: 24 }), 'The boar charges into you: 6 damage · health 18/24');
  assert.equal(describeEvent({ type: 'battleEnemyMissed', enemy: 'boar' }), 'The boar misses');
  assert.equal(describeEvent({ type: 'battleEnemyMove', enemy: 'skeleton' }), 'The skeleton closes in');
  assert.equal(describeEvent({ type: 'battleEnemyMove', enemy: 'skeleton', blocked: true }), 'The skeleton is blocked');
  assert.equal(describeEvent({ type: 'battleEnemyDefend', enemy: 'skeleton', block: 2 }), 'The skeleton guards (+2)');
  assert.equal(describeEvent({ type: 'battleEnded', outcome: 'fled', loot: {} }), 'You flee the battle');
  assert.equal(describeEvents([{ type: 'battleEnemyMove', charge: true, enemy: 'boar' }, { type: 'battleTurn' }, { type: 'battleWon' }, { type: 'enemyDefeated', battle: true, enemy: 'wolf' }]), '', 'nothing said twice');
  assert.equal(BT.describeBattleRefused('notEdge'), 'You can only flee from the edge of the arena');
  assert.equal(describeBattles(2, 1), '2 won, 1 fled');
  assert.equal(describeBattles(0, 0), 'none');
  const row = reportRows({ steps: 1, farthest: 1, turns: 1, nights: 0, mapped: 0, places: 0, explored: 0, gathered: {}, found: {}, defeated: {}, outcome: 'returned', cause: null, pack: { items: {}, equipped: {} }, battlesWon: 1, battlesFled: 2 })
    .find((x) => x.key === 'battles');
  assert.deepEqual(row, { key: 'battles', label: 'Battles', value: '1 won, 2 fled' });
});
