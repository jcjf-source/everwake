/**
 * G11: the battle pouch and charged cards. The draft set and its validation,
 * each new effect (heal, flee anywhere, pierce, splash), charges spent per
 * play, the pouch module, the pouch after a win, a flee and a defeat, the
 * expedition's endings, dropping a card (a cost-0 pipeline action), saves
 * mid-battle and between fights (and corrupted pouches refused), and the text.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hex, hexDistance, hexEquals, hexesInRange } from '../src/world/hex.js';
import { SIGHT_RADIUS } from '../src/world/mapMemory.js';
import { createWorld } from '../src/world/world.js';
import { ENEMY_TYPES } from '../src/data/enemies.js';
import { ITEMS, ITEM_IDS, slotOf } from '../src/data/items.js';
import {
  BATTLE_CARDS, CHARGED_CARD_IDS, GEAR_CARD_IDS, isChargedCard, validateBattleCard, validateGearCards,
} from '../src/data/battleCards.js';
import { POUCH } from '../src/data/expeditionTuning.js';
import { createBattle, restoreBattle, battlePlayerFrom } from '../src/systems/battle.js';
import { damageOf } from '../src/systems/combat.js';
import { rollLoot } from '../src/world/enemyPlacement.js';
import {
  addCard, applyBattleCharges, checkAddCard, fillDebugPouch, pouchCapacityOf, pouchList, pouchProblem,
 refillPouch } from '../src/systems/pouch.js';
import { createGame, createTurnSystem, setOut } from '../src/core/game.js';
import { createCombatReactions } from '../src/systems/battleFlow.js';
import { restoreGame, SAVE_VERSION, serializeGame } from '../src/systems/persistence.js';
import { lastReport } from '../src/systems/expedition.js';
import { inventoryView } from '../src/systems/items.js';
import * as BT from '../src/ui/battleText.js';
import * as PT from '../src/ui/pouchText.js';
import { describeEvent, describeEvents } from '../src/ui/clockText.js';
import { asciiWorld } from './helpers/asciiMap.js';
import { battleAct, fleeBattle, loseBattle, winBattle, patchHealth } from './helpers/battle.js';

// ---------------------------------------------------------------- pure battles

const OPEN = Array.from({ length: 7 }, () => '. . . . . . .');
const O = hex(3, 3);
const SEED = 4242;
const you = (over = {}) => ({ health: 24, maxHealth: 24, attack: 4, defense: 1, cards: {}, pack: {}, ...over });
/** A wolf whose home is `h` (a battle has no positions: the hex only seeds its loot). */
const wolfAt = (h, id = 1, over = {}) => ({ id, type: 'wolf', home: h, ...over });
const battleWith = ({ player = {}, enemies = [wolfAt(hex(4, 3))] } = {}) =>
  createBattle({ seedNumber: SEED, origin: O, player: you(player), enemies });
/** A battle with `pouch` on the belt, whose hand is `hand` (gear card ids) and nothing else drawn. */
function withHand(pouch, hand, opts = {}) {
  const b = battleWith({ ...opts, player: { ...opts.player, pouch } });
  const data = b.serialize();
  data.hand = hand.slice();
  data.draw = [];
  data.discard = [];
  const r = restoreBattle(data, SEED);
  assert.ok(r.ok, r.error);
  return r.battle;
}
const foe = (b, id = 1) => b.enemies().find((e) => e.id === id);
/** The option that plays pouch card `index` from the belt (on `target`, if it needs one). */
const pouchAction = (b, index, target) => b.options().find((a) => a.type === 'pouch' && a.index === index && a.target === target);

test('the charged draft set is valid; gear cards have no charges; validation catches bad cards', () => {
  assert.deepEqual(CHARGED_CARD_IDS.slice(0, 5), ['herbalSurge', 'smokeBomb', 'piercingThrust', 'whirlwind', 'fireFlask']);
  assert.ok(CHARGED_CARD_IDS.length >= 12);
  for (const id of [...CHARGED_CARD_IDS, ...GEAR_CARD_IDS]) assert.deepEqual(validateBattleCard(BATTLE_CARDS[id]), [], id);
  for (const id of GEAR_CARD_IDS) assert.ok(!('charges' in BATTLE_CARDS[id]) && !('tier' in BATTLE_CARDS[id]), id);
  for (const id of ITEM_IDS.filter((id) => slotOf(id) && ITEMS[id].kind !== 'charm')) assert.deepEqual(validateGearCards(ITEMS[id]), [], id); // a charm gives no cards
  const want = {
    herbalSurge: [1, 2, { herbs: 4 }], smokeBomb: [1, 1, { wood: 1, herbs: 2 }], piercingThrust: [2, 3, { wood: 3, stone: 3 }],
    whirlwind: [2, 2, { wood: 1, stone: 3 }], fireFlask: [3, 1, { wood: 2, stone: 1, herbs: 2 }],
  };
  for (const [id, [tier, charges, craft]] of Object.entries(want)) {
    const c = BATTLE_CARDS[id];
    assert.deepEqual([c.tier, c.charges, c.craft], [tier, charges, craft], id);
  }
  const base = BATTLE_CARDS.whirlwind;
  const bad = (over, re) => assert.ok(validateBattleCard({ ...base, ...over }).some((p) => re.test(p)), JSON.stringify(over));
  bad({ charges: 4 }, /charges/);
  bad({ charges: 0 }, /charges/);
  bad({ tier: 4 }, /tier/);
  bad({ craft: {} }, /craft/);
  bad({ craft: { gold: 1 } }, /unknown material/);
  bad({ craft: { wood: 0 } }, /craft cost of wood/);
  bad({ splash: 1 }, /splash/); // Whirlwind strikes all: no splash
  bad({ heal: 0 }, /heal/);
  assert.ok(validateBattleCard({ id: 'x', name: 'X', about: 'x', cost: 1, pierce: true, block: 1 }).some((p) => /pierce/.test(p)));
  assert.ok(validateBattleCard({ id: 'x', name: 'X', about: 'x', cost: 0, fleeAnywhere: true, block: 1 }).some((p) => /flee card/.test(p)));
  assert.ok(validateBattleCard({ ...base, plus: { about: 'More.', attack: { bonus: 3, all: true } } }).some((p) => /honed/.test(p)), 'a charged card has no better form');
  assert.ok(validateGearCards({ id: 'g', battleCards: { fireFlask: 1 } }).some((p) => /cannot give/.test(p)));
  assert.equal(isChargedCard('slash'), false);
  assert.equal(isChargedCard('fireFlask'), true);
});

test('heal restores health up to the maximum (Herbal Surge also blocks)', () => {
  let b = withHand([{ id: 'herbalSurge', charges: 2 }], [], { player: { health: 10 } });
  let r = b.act(pouchAction(b, 0));
  assert.equal(r.ok, true);
  const heal = r.events.find((e) => e.type === 'battleHeal');
  assert.deepEqual([heal.healed, heal.health], [4, 14]);
  assert.ok(r.events.some((e) => e.type === 'battleBlock' && e.block === 4));
  assert.deepEqual([b.player().block, b.player().energy], [4, 2], 'it costs 1 energy, and the turn goes on');
  const blow = b.act({ type: 'endTurn' }).events.find((e) => e.type === 'battleEnemyAttack');
  assert.equal(blow.blocked, 4, 'the block holds against the wolf');
  // Near full health it heals only what is missing; at full health it can still be played for its block.
  b = withHand([{ id: 'herbalSurge', charges: 2 }], [], { player: { health: 23 } });
  r = b.act(pouchAction(b, 0));
  assert.equal(r.events.find((e) => e.type === 'battleHeal').healed, 1);
  b = withHand([{ id: 'herbalSurge', charges: 2 }], []);
  assert.equal(b.check({ type: 'pouch', index: 0 }).ok, true);
  assert.equal(b.act({ type: 'pouch', index: 0 }).events.find((e) => e.type === 'battleHeal').healed, 0);
});

test('flee anywhere: a Smoke Bomb flees at once, and the enemies do not act', () => {
  const b = withHand([{ id: 'smokeBomb', charges: 1 }], []);
  assert.equal(b.enemies()[0].intent.kind, 'attack', 'a plain Flee would take this blow');
  const r = b.act({ type: 'pouch', index: 0 });
  assert.equal(r.outcome, 'fled');
  assert.deepEqual(r.events.map((e) => e.type), ['battleFled', 'battleCardSpent']);
  assert.equal(r.events[0].card, 'smokeBomb');
  assert.deepEqual(b.charged(), [{ id: 'smokeBomb', charges: 0 }]);
  assert.equal(describeEvents(r.events), 'Smoke Bomb: you slip away · Smoke Bomb is spent');
});

test('pierce: the strike ignores the enemy\'s defense and block', () => {
  const HP = ENEMY_TYPES.wolf.health;
  let b = withHand([{ id: 'piercingThrust', charges: 3 }], ['slash'], { enemies: [wolfAt(hex(5, 3))] });
  const data = b.serialize();
  data.enemies[0].block = 4;
  b = restoreBattle(data, SEED).battle;
  const pierced = 4 + BATTLE_CARDS.piercingThrust.attack.bonus;
  assert.deepEqual(b.previewOn({ type: 'pouch', index: 0 }, 1), { damage: pierced, blocked: 0, hits: 1, pierce: true, sum: { power: pierced, armour: 0, each: pierced, hits: 1, blocked: 0 } });
  assert.deepEqual(b.previewOn({ type: 'card', index: 0 }, 1), { damage: 0, blocked: 4, hits: 1, sum: { power: 4 + BATTLE_CARDS.slash.attack.bonus, armour: ENEMY_TYPES.wolf.defense, each: 4 + BATTLE_CARDS.slash.attack.bonus - ENEMY_TYPES.wolf.defense, hits: 1, blocked: 4 } }, 'without pierce: defense, then block');
  const r = b.act(pouchAction(b, 0, 1));
  const hit = r.events.find((e) => e.type === 'battleStrike');
  assert.deepEqual([hit.damage, hit.blocked, hit.pierce], [pierced, 0, true]);
  assert.deepEqual([foe(b).health, foe(b).block], [HP - pierced, 4], 'its block is untouched');
  assert.match(describeEvent(hit), /^Piercing Thrust: the wolf takes 6 \(pierces\)/);
});

test('splash: every other enemy takes the splash, and may fall', () => {
  const HP = ENEMY_TYPES.wolf.health;
  const target = wolfAt(hex(5, 3), 1, { maxHealth: HP + 6, health: HP + 6 }); // a Mid Wilds wolf
  const weak = wolfAt(hex(5, 2), 2, { health: 1 });
  const other = wolfAt(hex(6, 3), 3);
  const b = withHand([{ id: 'fireFlask', charges: 1 }], [], { enemies: [target, weak, other] });
  const r = b.act(pouchAction(b, 0, 1));
  const splashes = r.events.filter((e) => e.type === 'battleSplash');
  assert.deepEqual(splashes.map((e) => [e.id, e.damage]), [[2, 3], [3, 3]]);
  assert.equal(foe(b, 2).health, 0);
  assert.ok(r.events.some((e) => e.type === 'battleEnemyDown' && e.id === 2), 'a splash can bring one down');
  assert.deepEqual(b.loot(), rollLoot(SEED, weak), 'with its loot');
  assert.equal(foe(b, 3).health, HP - 3);
  assert.equal(foe(b, 1).health, HP + 6 - damageOf(4 + 5, ENEMY_TYPES.wolf.defense));
  assert.equal(describeEvent(splashes[1]), `Fire Flask splashes the wolf: 3 · ${HP - 3}/${HP}`);
  assert.ok(r.events.some((e) => e.type === 'battleCardSpent'));
});

test('charges: each play spends one; a card with charges left stays on the belt; at 0 it is spent', () => {
  const HP = ENEMY_TYPES.wolf.health;
  const big = wolfAt(hex(4, 3), 1, { maxHealth: HP + 12, health: HP + 12 });
  const b = withHand([{ id: 'whirlwind', charges: 2 }], [], { enemies: [big], player: { health: 99, maxHealth: 99 } });
  assert.deepEqual(b.pouchCards().map((c) => [c.id, c.charges, c.maxCharges, c.cost]), [['whirlwind', 2, 2, 1]]);
  assert.deepEqual(b.hand(), [], 'on the belt, never in the hand');
  let r = b.act({ type: 'pouch', index: 0 });
  assert.equal(r.ok, true, r.reason);
  assert.equal(r.events.some((e) => e.type === 'battleCardSpent'), false);
  assert.deepEqual(b.charged(), [{ id: 'whirlwind', charges: 1 }]);
  assert.deepEqual([b.hand(), b.discardCount(), b.player().played], [[], 0, 0], 'it goes to no pile, and is not one of the turn’s two cards');
  // It is still on the belt, one use left: the next turn, or this one.
  b.act({ type: 'endTurn' });
  assert.deepEqual(b.pouchCards().map((c) => [c.id, c.charges]), [['whirlwind', 1]]);
  r = b.act({ type: 'pouch', index: 0 });
  assert.equal(r.events.filter((e) => e.type === 'battleCardSpent').length, 1);
  assert.equal(describeEvent(r.events.find((e) => e.type === 'battleCardSpent')), 'Whirlwind is spent');
  assert.deepEqual(b.charged(), [{ id: 'whirlwind', charges: 0 }]);
  assert.deepEqual([b.pouchCards(), b.check({ type: 'pouch', index: 0 }).reason], [[], 'noCard'], 'gone from the belt');
  assert.deepEqual([b.hand(), b.drawCount(), b.discardCount()], [[], 0, 0]);
  const saved = b.serialize();
  assert.deepEqual([saved.draw, saved.hand, saved.discard, saved.exhausted], [[], [], [], []]);
  assert.deepEqual(restoreBattle(saved, SEED).battle.serialize(), saved, 'and saved so');
  // Among deck cards, pouch instances sit on the side-belt rather than diluting draw/hand.
  const mixed = battleWith({ player: { cards: { slash: 3, brace: 2 }, pouch: [{ id: 'whirlwind', charges: 2 }, { id: 'fireFlask', charges: 1 }] } });
  const all = [...mixed.serialize().draw, ...mixed.serialize().hand];
  assert.deepEqual(all.filter((x) => typeof x === 'number'), []);
  assert.equal(all.length, 5);
  assert.deepEqual(mixed.pouchCards().map((c) => [c.index, c.id, c.charges]), [[0, 'whirlwind', 2], [1, 'fireFlask', 1]]);
});

test('a fight with an empty pouch plays exactly as before', () => {
  const opts = { player: { cards: { slash: 3, lunge: 1, brace: 2, dodge: 1 } }, enemies: [wolfAt(hex(5, 3)), wolfAt(hex(1, 4), 2)] };
  const a = battleWith(opts);
  const b = battleWith({ ...opts, player: { ...opts.player, pouch: [] } });
  for (let i = 0; i < 30 && !a.outcome(); i++) {
    assert.deepEqual(b.serialize(), a.serialize());
    const choices = a.options().filter((x) => x.type !== 'flee');
    const act = choices[i % choices.length];
    assert.deepEqual(b.act(act), a.act(act));
  }
  assert.deepEqual(a.charged(), []);
  assert.ok(a.hand().every((id) => typeof id === 'string'));
});

test('restoring a battle refuses charged instances that do not fit', () => {
  const b = battleWith({ player: { cards: { slash: 2 }, pouch: [{ id: 'whirlwind', charges: 2 }] } });
  const good = b.serialize();
  const cases = [
    [{ ...good, charged: [{ id: 'slash', charges: 1 }] }, /unknown charged card/],
    [{ ...good, charged: [{ id: 'whirlwind', charges: 4 }] }, /impossible charges/],
    [{ ...good, charged: undefined }, /must be a list/],
    // A pouch card is played from the belt: an instance in any pile is refused.
    [{ ...good, hand: [...good.hand, 0] }, /hand holds a pouch card/],
    [{ ...good, charged: [{ id: 'whirlwind', charges: 0 }], discard: [0] }, /discard holds a pouch card/],
    [{ ...good, draw: [...good.draw, 1] }, /draw holds a pouch card/],
    [{ ...good, exhausted: [0] }, /exhausted holds a pouch card/],
    [{ ...good, draw: [...good.draw, 'fireFlask'] }, /battle cards/],
  ];
  for (const [data, re] of cases) {
    const r = restoreBattle(data, SEED);
    assert.equal(r.ok, false, String(re));
    assert.match(r.error, re);
  }
  assert.throws(() => battleWith({ player: { pouch: [{ id: 'slash', charges: 1 }] } }), /pouch/);
  assert.throws(() => battleWith({ player: { cards: { fireFlask: 1 } } }), /deck card/);
});

// ---------------------------------------------------------------- the pouch

const R = 40;
const realWorld = createWorld('everwake', R);
const opts = { radius: R, makeWorld: () => realWorld };
const roundTrip = (game) => {
  const r = restoreGame(JSON.parse(JSON.stringify(serializeGame(game, { savedAt: 'x' }))), opts);
  assert.ok(r.ok, r.error);
  return r.game;
};
const newTurns = () => createTurnSystem({ reactions: createCombatReactions() });
/** A real-world game with `pouch` and a battle under way beside the nearest wolf. */
function battleGame(pouch) {
  const game = createGame(realWorld);
  game.player.pouch = pouch.map((c) => ({ ...c }));
  const turns = newTurns();
  const wolf = game.enemies.list.find((e) => e.type === 'wolf' && !e.site);
  const spot = [...hexesInRange(wolf.position, 1)].find((h) => !hexEquals(h, wolf.position) && realWorld.isWalkable(h) && hexDistance(h, realWorld.sanctuary) >= 3);
  game.player.position = spot;
  game.memory.observe(spot, SIGHT_RADIUS);
  wolf.mode = 'hunting';
  turns.perform(game, { type: 'wait' });
  assert.ok(game.battle);
  return { game, turns, wolf };
}

test('the pouch: capacity counts cards, charges stay in range, unknown cards are refused', () => {
  const game = createGame(realWorld);
  assert.deepEqual(game.player.pouch, [], 'a new game starts with an empty pouch');
  assert.equal(pouchCapacityOf(game), POUCH.capacity);
  assert.equal(pouchCapacityOf(game), 2);
  assert.equal(checkAddCard(game, 'slash').reason, 'notCharged');
  assert.equal(checkAddCard(game, 'dragonFire').reason, 'notCharged');
  assert.equal(checkAddCard(game, 'whirlwind', 4).reason, 'badCharges');
  assert.equal(checkAddCard(game, 'whirlwind', 0).reason, 'badCharges');
  assert.deepEqual(addCard(game, 'whirlwind'), { ok: true, card: { id: 'whirlwind', charges: 2 } });
  addCard(game, 'fireFlask');
  assert.equal(addCard(game, 'smokeBomb').reason, 'full');
  assert.equal(addCard(game, 'whirlwind', 1).reason, 'full');
  assert.deepEqual(pouchList(game), [{ id: 'whirlwind', charges: 2 }, { id: 'fireFlask', charges: 1 }]);
  // After a battle: charges written back, clamped; spent cards leave.
  assert.deepEqual(applyBattleCharges(game, [5, 0]), ['fireFlask']);
  assert.deepEqual(pouchList(game), [{ id: 'whirlwind', charges: 3 }], 'never above its cap (one more than new, for an Ember Tooth)');
  assert.throws(() => applyBattleCharges(game, [1, 1]), /does not match/);
  // The debug pouch: the debug cards, full, up to capacity.
  const g = createGame(realWorld);
  assert.deepEqual(fillDebugPouch(g), [{ id: 'fireFlask', charges: 1 }, { id: 'whirlwind', charges: 2 }]);
  // Save checks.
  assert.equal(pouchProblem([]), null);
  assert.match(pouchProblem({}), /list/);
  assert.match(pouchProblem([{ id: 'slash', charges: 1 }]), /unknown card/);
  assert.match(pouchProblem([{ id: 'whirlwind', charges: 4 }]), /impossible charges/);
  assert.match(pouchProblem([{ id: 'whirlwind', charges: 1, extra: 1 }]), /\{ id, charges \}/);
  assert.match(pouchProblem(Array(4).fill({ id: 'whirlwind', charges: 1 }), 3), /more than 3/);
  assert.equal(pouchProblem(Array(5).fill({ id: 'whirlwind', charges: 1 })), null, 'by default: the most any save may hold, every Bandolier level and the King’s Ring');
  assert.match(pouchProblem(Array(6).fill({ id: 'whirlwind', charges: 1 })), /more than 5/);
  // The battle's player side takes a copy of the pouch.
  assert.deepEqual(battlePlayerFrom(game.player).pouch, pouchList(game));
});

test('after a win the pouch keeps the charges left; spent cards are gone', () => {
  const { game, turns } = battleGame([{ id: 'whirlwind', charges: 2 }, { id: 'fireFlask', charges: 1 }]);
  const b = game.battle;
  const r1 = battleAct(turns, game, b.options().find((a) => a.type === 'pouch' && a.index === 1));
  assert.ok(r1.events.some((e) => e.type === 'battleCardSpent' && e.card === 'fireFlask'));
  assert.match(describeEvents(r1.events), /Fire Flask is spent/);
  assert.deepEqual(game.player.pouch, [{ id: 'whirlwind', charges: 2 }, { id: 'fireFlask', charges: 1 }], 'the pouch is written back only when the battle ends');
  let last = game.battle;
  // (Made sturdy first, which rebuilds the battle: `last` must be the one that is then won.)
  if (game.battle) { game.player.maxHealth = 999; game.player.health = 999; patchHealth(game); last = game.battle; winBattle(turns, game, { sturdy: false }); }
  assert.equal(game.battle, null);
  const left = last.charged().filter((c) => c.charges > 0);
  assert.deepEqual(game.player.pouch, left);
  assert.ok(!game.player.pouch.some((c) => c.id === 'fireFlask'));
});

test('a flee keeps the charges left; a Smoke Bomb flees and is spent', () => {
  let { game, turns } = battleGame([{ id: 'whirlwind', charges: 2 }]);
  const b = game.battle;
  fleeBattle(turns, game);
  assert.deepEqual(game.player.pouch, b.charged().filter((c) => c.charges > 0));
  ({ game, turns } = battleGame([{ id: 'smokeBomb', charges: 1 }, { id: 'herbalSurge', charges: 1 }]));
  const r = battleAct(turns, game, { type: 'pouch', index: 0 });
  assert.equal(r.ok, true, r.reason);
  assert.equal(game.battle, null);
  assert.equal(r.events.find((e) => e.type === 'battleEnded').outcome, 'fled');
  assert.deepEqual(game.player.pouch, [{ id: 'herbalSurge', charges: 1 }]);
  assert.equal(game.expedition.tally.battlesFled, 1);
});

test('a defeat loses the pouch with the pack; a return keeps it; each new expedition sets out with what it should', () => {
  const { game, turns } = battleGame([{ id: 'whirlwind', charges: 2 }]);
  loseBattle(turns, game);
  assert.equal(lastReport(game).outcome, 'defeated');
  assert.deepEqual(game.player.pouch, []);
  setOut(game);
  assert.deepEqual(game.player.pouch, []);
  // A return keeps it, and makes each card up to its full charges (one with more than that keeps them).
  game.player.pouch = [{ id: 'fireFlask', charges: 1 }, { id: 'whirlwind', charges: 1 }];
  const step = realWorld.sanctuary;
  game.player.position = { ...step };
  turns.perform(game, { type: 'wait' });
  assert.equal(turns.perform(game, { type: 'return' }).ok, true);
  assert.equal(lastReport(game).outcome, 'returned');
  assert.deepEqual(roundTrip(game).player.pouch, game.player.pouch, 'saved between expeditions');
  assert.deepEqual(game.player.pouch, [{ id: 'fireFlask', charges: 1 }, { id: 'whirlwind', charges: 2 }]);
  setOut(game);
  assert.deepEqual(game.player.pouch, [{ id: 'fireFlask', charges: 1 }, { id: 'whirlwind', charges: 2 }]);
  // (One with more charges than a new one has, from an Ember Tooth, keeps them; a full pouch is left alone.)
  const held = { player: { pouch: [{ id: 'herbalSurge', charges: 3 }, { id: 'whirlwind', charges: 0 }] } };
  assert.equal(refillPouch(held), 1);
  assert.deepEqual(held.player.pouch, [{ id: 'herbalSurge', charges: 3 }, { id: 'whirlwind', charges: 2 }]);
  assert.equal(refillPouch(held), 0);
});

test('dropping a card: a pipeline action that is not a turn, logged and saved; refused in a battle or for a stale card', () => {
  const game = createGame(realWorld);
  fillDebugPouch(game);
  let saved = 0;
  const turns = createTurnSystem({ reactions: createCombatReactions(), onSave: () => { saved++; } });
  const before = { turn: game.clock.turn, wake: game.expedition.wake, pos: { ...game.player.position } };
  assert.equal(turns.perform(game, { type: 'dropCard', index: 1, card: 'fireFlask' }).reason, 'noCard', 'a stale button');
  assert.equal(turns.perform(game, { type: 'dropCard', index: 2 }).reason, 'noCard');
  assert.equal(saved, 0);
  const r = turns.perform(game, { type: 'dropCard', index: 1, card: 'whirlwind' });
  assert.equal(r.ok, true, r.reason);
  assert.deepEqual([r.cost, game.clock.turn, game.expedition.wake], [0, before.turn, before.wake]);
  assert.deepEqual(r.events, [{ type: 'cardDropped', card: 'whirlwind', charges: 2, index: 1 }]);
  assert.equal(describeEvents(r.events), 'You drop Whirlwind · 2 uses');
  assert.deepEqual(game.log.at(-1), r.events[0]);
  assert.equal(saved, 1);
  assert.deepEqual(game.player.pouch.map((c) => c.id), ['fireFlask']);
  assert.deepEqual(inventoryView(game).pouch, game.player.pouch);
  assert.deepEqual(inventoryView(game).drop, { ok: true });
  // In a battle: refused.
  const { game: g2, turns: t2 } = battleGame([{ id: 'whirlwind', charges: 2 }]);
  assert.equal(t2.perform(g2, { type: 'dropCard', index: 0, card: 'whirlwind' }).reason, 'inBattle');
  assert.equal(inventoryView(g2).drop.reason, 'inBattle');
  assert.equal(PT.describePouchRefused('noCard'), 'That card is not in your pouch');
});

test('saves: mid-battle with charged instances; a pouch that does not fit is refused', () => {
  const { game, turns } = battleGame([{ id: 'whirlwind', charges: 2 }, { id: 'piercingThrust', charges: 3 }]);
  const play = game.battle.options().find((a) => a.type === 'pouch');
  battleAct(turns, game, play);
  assert.ok(game.battle, 'still fighting');
  const copy = roundTrip(game);
  assert.deepEqual(copy.battle.serialize(), game.battle.serialize());
  assert.deepEqual(copy.battle.charged(), game.battle.charged());
  const t2 = newTurns();
  for (let i = 0; i < 8 && game.battle; i++) {
    const a = game.battle.options()[i % game.battle.options().length];
    assert.deepEqual(battleAct(t2, copy, a).events, battleAct(turns, game, a).events);
  }
  assert.deepEqual(copy.player.pouch, game.player.pouch);

  const { game: g } = battleGame([{ id: 'whirlwind', charges: 2 }]);
  const base = JSON.stringify(serializeGame(g, { savedAt: 'x' }));
  assert.equal(JSON.parse(base).version, SAVE_VERSION);
  const rejects = (mutate, re) => {
    const d = JSON.parse(base);
    mutate(d);
    const r = restoreGame(d, opts);
    assert.equal(r.ok, false, String(re));
    assert.match(r.error, re);
  };
  rejects((d) => { d.player.pouch = [{ id: 'slash', charges: 1 }]; }, /unknown card/);
  rejects((d) => { d.player.pouch = []; }, /do not match the pouch/);
});

test('the battle panel shows uses on the card and in its name; the Pack dialog lists the pouch', () => {
  const b = withHand([{ id: 'whirlwind', charges: 2 }], ['slash']);
  const [ww] = BT.battlePouchButtons(b, null);
  const [slash] = BT.battleHandButtons(b, null);
  assert.deepEqual([ww.name, ww.charges], ['Whirlwind · 2 uses', 2]);
  // (What it would deal to the enemy it is on is read out too: the number on its face is not.)
  assert.equal(ww.label, `Pouch: Whirlwind · 2 uses, 1 energy: Strike every enemy, +2 attack. ${ww.numbers.damage} damage to Wolf.`);
  assert.deepEqual([slash.name, slash.charges, slash.cost], ['Slash', null, 1]);
  assert.equal(PT.describeUses(1), '1 use');
  assert.equal(PT.chargedName('fireFlask', 1), 'Fire Flask · 1 use');
  assert.equal(PT.describePouchHeading(2, 3), 'Pouch · 2/3 cards');
  assert.deepEqual(PT.pouchRows([{ id: 'whirlwind', charges: 1 }]), [{
    index: 0, card: 'whirlwind', name: 'Whirlwind · 1 use', detail: 'Strike every enemy, +2 attack. (of 2 uses when new)',
    drop: { text: 'Drop', label: 'Drop Whirlwind · 1 use: it is gone for good' },
  }]);
  // A piercing card's face shows the pierced damage, whichever enemy is selected.
  const p = withHand([{ id: 'piercingThrust', charges: 3 }], [], { enemies: [wolfAt(hex(5, 3)), wolfAt(hex(1, 3), 2)] });
  const faces = p.enemies().map((e) => BT.battlePouchButtons(p, e.id)[0].numbers);
  assert.ok(faces.every((n) => n.damage === 6), JSON.stringify(faces));
  // The Pack dialog lists the run deck: gear cards, then techniques, honed ones by their better name.
  assert.equal(PT.describeDeckHeading(11), 'Deck · 11 cards');
  assert.deepEqual(PT.deckRows([{ id: 'slash', count: 4, honed: true, kind: 'gear' }, { id: 'rend', count: 1, honed: false, kind: 'technique' }]), [
    { card: 'slash', name: 'Slash+ ×4', detail: '1 energy · Strike, +3 attack. Its hone is this expedition’s only.' },
    { card: 'rend', name: 'Rend', detail: '1 energy · Strike, and Bleed 3. (return safely to bring up to 2 techniques next trip)' },
  ]);
  assert.equal(describeEvent({ type: 'battleHeal', card: 'herbalSurge', healed: 4, health: 14, maxHealth: 24 }), 'Herbal Surge: +4 health · 14/24');
});
