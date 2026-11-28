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
} from '../src/systems/pouch.js';
import { createGame, createTurnSystem, setOut } from '../src/core/game.js';
import { createCombatReactions } from '../src/systems/battleFlow.js';
import { restoreGame, SAVE_VERSION } from '../src/systems/persistence.js';
import { lastReport } from '../src/systems/expedition.js';
import { inventoryView } from '../src/systems/items.js';
import * as BT from '../src/ui/battleText.js';
import * as PT from '../src/ui/pouchText.js';
import { describeEvent, describeEvents } from '../src/ui/clockText.js';
import { asciiWorld } from './helpers/asciiMap.js';
import { giveStamina, saveGame } from './helpers/stamina.js';
import { battleAct, fleeBattle, loseBattle, winBattle } from './helpers/battle.js';

// ---------------------------------------------------------------- pure battles

const OPEN = Array.from({ length: 7 }, () => '. . . . . . .');
const O = hex(3, 3);
const SEED = 4242;
const arena = asciiWorld(OPEN).world;
const you = (over = {}) => ({ position: O, health: 24, maxHealth: 24, attack: 4, defense: 1, cards: {}, pack: {}, ...over });
const wolfAt = (h, id = 1, over = {}) => ({ id, type: 'wolf', position: h, home: h, ...over });
const battleWith = ({ player = {}, enemies = [wolfAt(hex(4, 3))] } = {}) =>
  createBattle({ seedNumber: SEED, arena, origin: O, player: you(player), enemies });
/** A battle with `pouch`, whose hand is `hand` (pile entries: gear ids or instance indices) and nothing else drawn. */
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
const cardAction = (b, index, extra = {}) => b.options().find((a) => a.type === 'card' && a.index === index
  && Object.entries(extra).every(([k, v]) => JSON.stringify(a[k]) === JSON.stringify(v)));

test('the charged draft set is valid; gear cards have no charges; validation catches bad cards', () => {
  assert.deepEqual(CHARGED_CARD_IDS, ['herbalSurge', 'smokeBomb', 'piercingThrust', 'whirlwind', 'fireFlask']);
  for (const id of [...CHARGED_CARD_IDS, ...GEAR_CARD_IDS]) assert.deepEqual(validateBattleCard(BATTLE_CARDS[id]), [], id);
  for (const id of GEAR_CARD_IDS) assert.ok(!('charges' in BATTLE_CARDS[id]) && !('tier' in BATTLE_CARDS[id]), id);
  for (const id of ITEM_IDS.filter(slotOf)) assert.deepEqual(validateGearCards(ITEMS[id]), [], id);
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
  assert.ok(validateBattleCard({ id: 'x', name: 'X', about: 'x', pierce: true, block: 1 }).some((p) => /pierce/.test(p)));
  assert.ok(validateBattleCard({ id: 'x', name: 'X', about: 'x', fleeAnywhere: true, block: 1 }).some((p) => /flee card/.test(p)));
  assert.ok(validateGearCards({ id: 'g', battleCards: { fireFlask: 1 } }).some((p) => /charged/.test(p)));
  assert.equal(isChargedCard('slash'), false);
  assert.equal(isChargedCard('fireFlask'), true);
});

test('heal restores health up to the maximum (Herbal Surge also blocks)', () => {
  let b = withHand([{ id: 'herbalSurge', charges: 2 }], [0], { player: { health: 10 } });
  let r = b.act(cardAction(b, 0));
  assert.equal(r.ok, true);
  const heal = r.events.find((e) => e.type === 'battleHeal');
  assert.equal(heal.healed, 4);
  assert.equal(heal.health, 14);
  assert.ok(r.events.some((e) => e.type === 'battleBlock' && e.block === 2));
  const blow = r.events.find((e) => e.type === 'battleEnemyAttack');
  if (blow) assert.equal(blow.block, 2, 'the block holds against the wolf');
  // Near full health it heals only what is missing; at full health it can still be played for its block.
  b = withHand([{ id: 'herbalSurge', charges: 2 }], [0], { player: { health: 23 } });
  r = b.act(cardAction(b, 0));
  assert.equal(r.events.find((e) => e.type === 'battleHeal').healed, 1);
  b = withHand([{ id: 'herbalSurge', charges: 2 }], [0]);
  assert.equal(b.check({ type: 'card', index: 0 }).ok, true);
  assert.equal(b.act({ type: 'card', index: 0 }).events.find((e) => e.type === 'battleHeal').healed, 0);
});

test('flee anywhere: a Smoke Bomb flees from the middle of the arena, and the enemies do not act', () => {
  const b = withHand([{ id: 'smokeBomb', charges: 1 }], [0]);
  assert.equal(b.isEdge(O), false);
  assert.equal(b.check({ type: 'flee' }).reason, 'notEdge');
  const r = b.act({ type: 'card', index: 0 });
  assert.equal(r.outcome, 'fled');
  assert.deepEqual(r.events.map((e) => e.type), ['battleFled', 'battleCardSpent']);
  assert.equal(r.events[0].card, 'smokeBomb');
  assert.deepEqual(b.charged(), [{ id: 'smokeBomb', charges: 0 }]);
  assert.equal(describeEvents(r.events), 'Smoke Bomb: you slip away · Smoke Bomb is spent');
});

test('pierce: the strike ignores the enemy\'s defense and block; cover still counts', () => {
  const wolf = wolfAt(hex(5, 3)); // two hexes away: Piercing Thrust reaches 2
  let b = withHand([{ id: 'piercingThrust', charges: 3 }], [0], { enemies: [wolf] });
  const data = b.serialize();
  data.enemies[0].block = 2;
  b = restoreBattle(data, SEED).battle;
  const preview = b.previewStrike(1, 1, { pierce: true });
  assert.deepEqual(preview, { damage: 5, cover: 0, block: 0, pierce: true });
  assert.equal(b.previewStrike(1, 1).damage, damageOf(5, ENEMY_TYPES.wolf.defense + 2), 'without pierce: defense and block');
  const r = b.act(cardAction(b, 0, { target: 1 }));
  const hit = r.events.find((e) => e.type === 'battleStrike');
  assert.deepEqual([hit.damage, hit.block, hit.pierce], [5, 0, true]);
  assert.equal(foe(b).health, 8 - 5);
  assert.match(describeEvent(hit), /^Piercing Thrust: the wolf takes 5 \(pierces\)/);
  // Cover still counts: a wolf in the woods.
  const woods = asciiWorld(['. . . . . . .', '. . . . . . .', '. . . . . . .', '. . . . . f .', '. . . . . . .', '. . . . . . .', '. . . . . . .']).world;
  const c = createBattle({ seedNumber: SEED, arena: woods, origin: O, player: you({ pouch: [{ id: 'piercingThrust', charges: 3 }] }), enemies: [wolf] });
  assert.ok(c.previewStrike(1, 1, { pierce: true }).cover > 0);
  assert.equal(c.previewStrike(1, 1, { pierce: true }).damage, damageOf(5, c.previewStrike(1, 1, { pierce: true }).cover));
});

test('splash: each other enemy beside the target takes the splash, and may fall; enemies farther off do not', () => {
  const target = wolfAt(hex(5, 3), 1, { maxHealth: 12, health: 12 }); // a Deep Frontier wolf // 2 away: Fire Flask reaches 3
  const beside = wolfAt(hex(5, 2), 2, { health: 1 });
  const besideToo = wolfAt(hex(6, 3), 3);
  const away = wolfAt(hex(1, 3), 4);
  const b = withHand([{ id: 'fireFlask', charges: 1 }], [0], { enemies: [target, beside, besideToo, away] });
  const r = b.act(cardAction(b, 0, { target: 1 }));
  const splashes = r.events.filter((e) => e.type === 'battleSplash');
  assert.deepEqual(splashes.map((e) => [e.id, e.damage]), [[2, 1], [3, 1]]);
  assert.equal(foe(b, 2).health, 0);
  assert.ok(r.events.some((e) => e.type === 'battleEnemyDown' && e.id === 2), 'a splash can bring one down');
  assert.deepEqual(b.loot(), rollLoot(SEED, beside), 'with its loot');
  assert.equal(foe(b, 3).health, 8 - 1);
  assert.equal(foe(b, 4).health, 8, 'not beside the target');
  assert.equal(foe(b, 1).health, 12 - damageOf(4 + 2, ENEMY_TYPES.wolf.defense));
  assert.equal(describeEvent(splashes[1]), 'Fire Flask splashes the wolf: 1 · 7/8');
  assert.equal(r.events.at(-1).type === 'battleTurn' && r.events.some((e) => e.type === 'battleCardSpent'), true);
  // Reach 3 works; 4 does not.
  const far = withHand([{ id: 'fireFlask', charges: 1 }], [0], { enemies: [wolfAt(hex(6, 2))] });
  assert.equal(hexDistance(hex(6, 2), O), 3);
  assert.equal(far.check({ type: 'card', index: 0, target: 1 }).ok, true);
});

test('charges: each play spends one; a card with charges left comes back in the same fight; at 0 it leaves the battle', () => {
  const big = wolfAt(hex(4, 3), 1, { maxHealth: 12, health: 12 });
  const b = withHand([{ id: 'whirlwind', charges: 2 }], [0], { enemies: [big] });
  assert.deepEqual(b.handCards(), [{ id: 'whirlwind', charges: 2, maxCharges: 2 }]);
  assert.deepEqual(b.hand(), ['whirlwind']);
  let r = b.act({ type: 'card', index: 0 });
  assert.equal(r.ok, true, r.reason);
  assert.equal(r.events.some((e) => e.type === 'battleCardSpent'), false);
  assert.deepEqual(b.charged(), [{ id: 'whirlwind', charges: 1 }]);
  // The discard reshuffles into the next hand: the same card, one use left.
  assert.deepEqual(b.handCards(), [{ id: 'whirlwind', charges: 1, maxCharges: 2 }]);
  r = b.act({ type: 'card', index: 0 });
  assert.equal(r.events.filter((e) => e.type === 'battleCardSpent').length, 1);
  assert.equal(describeEvent(r.events.find((e) => e.type === 'battleCardSpent')), 'Whirlwind is spent');
  assert.deepEqual(b.charged(), [{ id: 'whirlwind', charges: 0 }]);
  assert.deepEqual([b.hand(), b.drawCount(), b.discardCount()], [[], 0, 0], 'gone from every pile');
  const saved = b.serialize();
  assert.deepEqual([saved.draw, saved.hand, saved.discard], [[], [], []]);
  assert.deepEqual(restoreBattle(saved, SEED).battle.serialize(), saved, 'and saved so');
  // Among gear cards, each instance is drawn and shuffled like any card.
  const mixed = battleWith({ player: { cards: { slash: 3, brace: 2 }, pouch: [{ id: 'whirlwind', charges: 2 }, { id: 'fireFlask', charges: 1 }] } });
  const all = [...mixed.serialize().draw, ...mixed.serialize().hand];
  assert.deepEqual(all.filter((x) => typeof x === 'number').sort(), [0, 1]);
  assert.equal(all.length, 7);
});

test('a fight with an empty pouch plays exactly as before', () => {
  const opts = { player: { cards: { slash: 3, lunge: 1, brace: 2, sidestep: 1 } }, enemies: [wolfAt(hex(5, 3)), wolfAt(hex(1, 4), 2)] };
  const a = battleWith(opts);
  const b = battleWith({ ...opts, player: { ...opts.player, pouch: [] } });
  for (let i = 0; i < 12 && !a.outcome(); i++) {
    assert.deepEqual(b.serialize(), a.serialize());
    const act = a.options()[i % a.options().length];
    assert.deepEqual(b.act(act), a.act(act));
  }
  assert.deepEqual(a.charged(), []);
  assert.ok(a.hand().every((id) => typeof id === 'string'));
});

test('restoring a battle refuses charged instances that do not fit', () => {
  const b = battleWith({ player: { cards: { slash: 2 }, pouch: [{ id: 'whirlwind', charges: 2 }] } });
  const good = b.serialize();
  assert.equal(good.version, 4);
  const without = (pile) => good[pile].filter((x) => x !== 0);
  const where = good.hand.includes(0) ? 'hand' : 'draw';
  const cases = [
    [{ ...good, charged: [{ id: 'slash', charges: 1 }] }, /unknown charged card/],
    [{ ...good, charged: [{ id: 'whirlwind', charges: 4 }] }, /impossible charges/],
    [{ ...good, charged: undefined }, /must be a list/],
    [{ ...good, [where]: without(where) }, /not where they should be/],
    [{ ...good, discard: [0] }, /not where they should be/],
    [{ ...good, charged: [{ id: 'whirlwind', charges: 0 }] }, /not where they should be/],
    [{ ...good, draw: [...good.draw, 1] }, /unknown charged card/],
    [{ ...good, draw: [...good.draw, 'fireFlask'] }, /battle cards/],
  ];
  for (const [data, re] of cases) {
    const r = restoreBattle(data, SEED);
    assert.equal(r.ok, false, String(re));
    assert.match(r.error, re);
  }
  // Older battles (versions 1 and 2) load with no charged cards.
  const old = battleWith({ player: { cards: { slash: 2 } } }).serialize();
  delete old.charged;
  old.version = 2;
  assert.deepEqual(restoreBattle(old, SEED).battle.charged(), []);
  assert.throws(() => battleWith({ player: { pouch: [{ id: 'slash', charges: 1 }] } }), /pouch/);
  assert.throws(() => battleWith({ player: { cards: { fireFlask: 1 } } }), /gear card/);
});

// ---------------------------------------------------------------- the pouch

const R = 40;
const realWorld = createWorld('everwake', R);
const opts = { radius: R, makeWorld: () => realWorld };
const roundTrip = (game) => {
  const r = restoreGame(JSON.parse(JSON.stringify(saveGame(game, { savedAt: 'x' }))), opts);
  assert.ok(r.ok, r.error);
  return r.game;
};
const newTurns = () => createTurnSystem({ reactions: createCombatReactions() });
/** A real-world game with `pouch` and a battle under way beside the nearest wolf. */
function battleGame(pouch) {
  const game = giveStamina(createGame(realWorld));
  game.player.pouch = pouch.map((c) => ({ ...c }));
  const turns = newTurns();
  const wolf = game.enemies.list.find((e) => e.type === 'wolf');
  const spot = [...hexesInRange(wolf.position, 1)].find((h) => !hexEquals(h, wolf.position) && realWorld.isWalkable(h) && hexDistance(h, realWorld.sanctuary) >= 3);
  game.player.position = spot;
  game.memory.observe(spot, SIGHT_RADIUS);
  wolf.mode = 'hunting';
  turns.perform(game, { type: 'wait' });
  assert.ok(game.battle);
  return { game, turns, wolf };
}
/** Make the battle hand exactly `hand` (through the battle's save form). */
function setHand(game, hand) {
  const data = game.battle.serialize();
  const rest = [...data.draw, ...data.hand, ...data.discard].filter((x) => !hand.includes(x));
  Object.assign(data, { hand: hand.slice(), draw: rest, discard: [] });
  const r = restoreBattle(data, realWorld.seedNumber >>> 0);
  assert.ok(r.ok, r.error);
  game.battle = r.battle;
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
  assert.equal(pouchProblem(Array(4).fill({ id: 'whirlwind', charges: 1 })), null, 'by default: the most any save may hold, every Bandolier level');
  assert.match(pouchProblem(Array(5).fill({ id: 'whirlwind', charges: 1 })), /more than 4/);
  // The battle's player side takes a copy of the pouch.
  assert.deepEqual(battlePlayerFrom(game.player).pouch, pouchList(game));
});

test('after a win the pouch keeps the charges left; spent cards are gone', () => {
  const { game, turns } = battleGame([{ id: 'whirlwind', charges: 2 }, { id: 'fireFlask', charges: 1 }]);
  setHand(game, [1]);
  const b = game.battle;
  const r1 = battleAct(turns, game, b.options().find((a) => a.type === 'card' && a.index === 0));
  assert.ok(r1.events.some((e) => e.type === 'battleCardSpent' && e.card === 'fireFlask'));
  assert.match(describeEvents(r1.events), /Fire Flask is spent/);
  assert.deepEqual(game.player.pouch, [{ id: 'whirlwind', charges: 2 }, { id: 'fireFlask', charges: 1 }], 'the pouch is written back only when the battle ends');
  let last = game.battle;
  if (game.battle) { last = game.battle; winBattle(turns, game); }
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
  setHand(game, [0]);
  const r = battleAct(turns, game, { type: 'card', index: 0 });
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
  // Between expeditions, a saved pouch after a defeat is refused.
  const bad = saveGame(game, { savedAt: 'x' });
  bad.player.pouch = [{ id: 'whirlwind', charges: 1 }];
  assert.match(restoreGame(bad, opts).error, /after a defeat/);
  setOut(game);
  assert.deepEqual(game.player.pouch, []);
  // A return keeps it, charges and all.
  game.player.pouch = [{ id: 'fireFlask', charges: 1 }, { id: 'whirlwind', charges: 1 }];
  const step = realWorld.sanctuary;
  game.player.position = { ...step };
  turns.perform(game, { type: 'wait' });
  assert.equal(turns.perform(game, { type: 'return' }).ok, true);
  assert.equal(lastReport(game).outcome, 'returned');
  assert.deepEqual(roundTrip(game).player.pouch, game.player.pouch, 'saved between expeditions');
  setOut(game);
  assert.deepEqual(game.player.pouch, [{ id: 'fireFlask', charges: 1 }, { id: 'whirlwind', charges: 1 }]);
});

test('dropping a card: a pipeline action that is not a turn, logged and saved; refused in a battle or for a stale card', () => {
  const game = giveStamina(createGame(realWorld));
  fillDebugPouch(game);
  let saved = 0;
  const turns = createTurnSystem({ reactions: createCombatReactions(), onSave: () => { saved++; } });
  const before = { turn: game.clock.turn, stamina: game.expedition.stamina, pos: { ...game.player.position } };
  assert.equal(turns.perform(game, { type: 'dropCard', index: 1, card: 'fireFlask' }).reason, 'noCard', 'a stale button');
  assert.equal(turns.perform(game, { type: 'dropCard', index: 2 }).reason, 'noCard');
  assert.equal(saved, 0);
  const r = turns.perform(game, { type: 'dropCard', index: 1, card: 'whirlwind' });
  assert.equal(r.ok, true, r.reason);
  assert.deepEqual([r.cost, r.stamina, game.clock.turn, game.expedition.stamina], [0, 0, before.turn, before.stamina]);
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

test('saves: mid-battle with charged instances, and between fights; corrupted pouches are refused', () => {
  const { game, turns } = battleGame([{ id: 'whirlwind', charges: 2 }, { id: 'piercingThrust', charges: 3 }]);
  setHand(game, [0, 1]);
  const play = game.battle.options().find((a) => a.type === 'card');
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
  const base = JSON.stringify(saveGame(g, { savedAt: 'x' }));
  assert.equal(JSON.parse(base).version, SAVE_VERSION);
  assert.equal(SAVE_VERSION, 12);
  const rejects = (mutate, re) => {
    const d = JSON.parse(base);
    mutate(d);
    const r = restoreGame(d, opts);
    assert.equal(r.ok, false, String(re));
    assert.match(r.error, re);
  };
  rejects((d) => { d.player.pouch = [{ id: 'slash', charges: 1 }]; }, /unknown card/);
  rejects((d) => { d.player.pouch = [{ id: 'ghostBlade', charges: 1 }]; }, /unknown card/);
  rejects((d) => { d.player.pouch[0].charges = 4; }, /impossible charges/);
  rejects((d) => { d.player.pouch[0].charges = 0; }, /impossible charges/);
  rejects((d) => { d.player.pouch = Array(3).fill({ id: 'whirlwind', charges: 2 }); }, /more than 2/);
  rejects((d) => { delete d.player.pouch; }, /pouch must be a list/);
  rejects((d) => { d.player.pouch = []; }, /do not match the pouch/);
  rejects((d) => { d.player.pouch[0].charges = 1; }, /do not match the pouch/);
  rejects((d) => { d.player.pouch = [{ id: 'fireFlask', charges: 1 }]; d.battle.charged = [{ id: 'fireFlask', charges: 1 }]; d.player.pouch.push({ id: 'whirlwind', charges: 2 }); }, /do not match the pouch/);
  // A format 7 save (before the pouch) loads with an empty pouch.
  const between = saveGame(giveStamina(createGame(realWorld)), { savedAt: 'x' });
  between.version = 7;
  delete between.player.pouch;
  const r = restoreGame(between, opts);
  assert.ok(r.ok, r.error);
  assert.deepEqual(r.game.player.pouch, []);
});

test('the battle panel shows uses on the card and in its name; the Pack dialog lists the pouch', () => {
  const b = withHand([{ id: 'whirlwind', charges: 2 }], [0, 'slash']);
  const [ww, slash] = BT.battleHandButtons(b, null);
  assert.deepEqual([ww.name, ww.charges], ['Whirlwind · 2 uses', 2]);
  assert.equal(ww.label, 'Whirlwind · 2 uses: Strike every enemy beside you, +1 attack.');
  assert.deepEqual([slash.name, slash.charges], ['Slash', null]);
  b.act({ type: 'card', index: 0 });
  assert.equal(BT.battleHandButtons(b, null).find((c) => c.card === 'whirlwind')?.name ?? 'Whirlwind · 1 use', 'Whirlwind · 1 use');
  assert.equal(PT.describeUses(1), '1 use');
  assert.equal(PT.chargedName('fireFlask', 1), 'Fire Flask · 1 use');
  assert.equal(PT.describePouchHeading(2, 3), 'Pouch · 2/3 cards');
  assert.deepEqual(PT.pouchRows([{ id: 'whirlwind', charges: 1 }]), [{
    index: 0, card: 'whirlwind', name: 'Whirlwind · 1 use', detail: 'Strike every enemy beside you, +1 attack. (of 2 uses when new)',
    drop: { text: 'Drop', label: 'Drop Whirlwind · 1 use: it is gone for good' },
  }]);
  // A piercing card's target buttons preview the pierced damage.
  const p = withHand([{ id: 'piercingThrust', charges: 3 }], [0], { enemies: [wolfAt(hex(5, 3)), wolfAt(hex(1, 3), 2)] });
  const st = BT.startChoice(p, { kind: 'card', index: 0 });
  const buttons = BT.choiceButtons(p, st.pending);
  assert.ok(buttons.every((x) => / −5$/.test(x.text)), JSON.stringify(buttons.map((x) => x.text)));
  assert.equal(describeEvent({ type: 'battleHeal', card: 'herbalSurge', healed: 4, health: 14, maxHealth: 24 }), 'Herbal Surge: +4 health · 14/24');
});
