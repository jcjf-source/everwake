/**
 * The battle rules (pure, seeded, saveable): energy and multi-card turns,
 * block, statuses, pattern intents, relic rules, saves.
 * systems/battleFlow.js connects them to the game: tests/battleScene.test.js.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hex } from '../src/world/hex.js';
import { createRng } from '../src/core/rng.js';
import { ITEMS, ITEM_IDS, slotOf } from '../src/data/items.js';
import { ENEMY_TYPES, ENEMY_TYPE_IDS, validateEnemyType } from '../src/data/enemies.js';
import * as battleText from '../src/ui/battleText.js';
import {
  BATTLE_CARDS, BATTLE_CARD_IDS, TECHNIQUE_IDS, TECHNIQUES_START, RARITIES, RARITY_WEIGHT, RARITY_TIERS, rarityWeight, cardAs, canHone, validateBattleCard, validateGearCards,
} from '../src/data/battleCards.js';
import {
  createBattle, restoreBattle, battleDeckFor, battlePlayerFrom, runCardsFor, chargeBonusOf,
  BATTLE_HAND, BATTLE_ENERGY, EXPOSED_BONUS, STAGGER_PENALTY, NO_RULES,
} from '../src/systems/battle.js';
import { CHARGE_BONUS, damageOf, playerStats } from '../src/systems/combat.js';
import { rollLoot } from '../src/world/enemyPlacement.js';
import { createPlayer } from '../src/entities/player.js';
import { createInventory } from '../src/systems/inventory.js';

const O = hex(3, 3);
const SEED = 4242;
const you = (over = {}) => ({ health: 24, maxHealth: 24, attack: 4, defense: 1, cards: {}, pack: {}, ...over });
const enemy = (type, id = 1, over = {}) => ({ id, type, home: hex(4 + id, 3), ...over });
const wolf = (id = 1, over = {}) => enemy('wolf', id, over);
const rulesWith = (over) => ({ ...NO_RULES, halfHeal: [], ...over });
const battleWith = ({ player = {}, enemies = [wolf()], seedNumber = SEED, ...rest } = {}) =>
  createBattle({ seedNumber, origin: O, player: you(player), enemies, ...rest });
/** A battle whose hand is exactly `cards` (in that order), with nothing left to draw. */
function withHand(cards, opts = {}) {
  const counts = {};
  for (const c of cards) counts[c] = (counts[c] ?? 0) + 1;
  const b = battleWith({ ...opts, player: { ...opts.player, cards: counts } });
  const data = b.serialize();
  data.hand = cards.slice();
  data.draw = [];
  data.discard = [];
  const r = restoreBattle(data, opts.seedNumber ?? SEED);
  assert.ok(r.ok, r.error);
  return r.battle;
}
/** The battle with its save form changed by `change(data)`. */
function patched(b, change, seedNumber = SEED) {
  const data = b.serialize();
  change(data);
  const r = restoreBattle(data, seedNumber);
  assert.ok(r.ok, r.error);
  return r.battle;
}
const foe = (b, id = 1) => b.enemies().find((e) => e.id === id);
const types = (r) => r.events.map((e) => e.type);
const WOLF = ENEMY_TYPES.wolf;
/** What a wolf's blow deals a player with defense 1. */
const BITE = damageOf(WOLF.attack, 1);
/** What a Brace and a Hold Fast block. */
const BR = BATTLE_CARDS.brace.block;
const HF = BATTLE_CARDS.holdFast.block;
/** The most health an enemy of a type can have (its own, and the deepest tier's bonus). */
const big = (type) => { const h = ENEMY_TYPES[type].health + 12; return { maxHealth: h, health: h }; };
/** What a Slash deals a wolf from attack 4. */
const SLASH = damageOf(4 + 1, WOLF.defense);

// ---------------------------------------------------------------- data

test('battle cards and the gear that gives them are valid', () => {
  for (const id of BATTLE_CARD_IDS) assert.deepEqual(validateBattleCard(BATTLE_CARDS[id]), [], id);
  for (const id of ITEM_IDS.filter((id) => slotOf(id) && ITEMS[id].kind !== 'charm')) assert.deepEqual(validateGearCards(ITEMS[id]), [], id); // a charm gives no cards
  assert.deepEqual(ITEMS.huntingKnife.battleCards, { slash: 4, lunge: 1 });
  assert.deepEqual(ITEMS.paddedJerkin.battleCards, { brace: 4, sidestep: 1 });
  const bad = (more) => validateBattleCard({ id: 'x', name: 'X', about: 'x.', cost: 1, rarity: 'common', ...more }).length > 0;
  assert.ok(bad({}), 'a card must do something');
  assert.ok(bad({ attack: { bonus: 0, reach: 2 } }), 'no reach: battles have no positions');
  assert.ok(bad({ step: 1, block: 1 }), 'no steps');
  assert.ok(bad({ block: 2, cost: 9 }), 'cost 0 to 3');
  assert.ok(bad({ bleed: 2 }), 'a status needs a target');
  assert.ok(bad({ block: 2, plus: { about: 'More.' } }), 'a plus must change something');
  assert.ok(validateGearCards({ id: 'x', battleCards: { nope: 1 } }).length > 0);
  assert.ok(validateGearCards({ id: 'x', battleCards: { rend: 1 } }).length > 0, 'gear gives gear cards only');
  // Techniques: a tier each, and the first tier is known from the start.
  assert.ok(TECHNIQUE_IDS.length >= 12);
  assert.ok(TECHNIQUES_START.length >= 15 && TECHNIQUES_START.every((id) => BATTLE_CARDS[id].tier === 1 && BATTLE_CARDS[id].rarity === 'common'), 'a new game knows common first-tier techniques only');
  // Rarity: every card has one, it goes with the tier, and each is rarer than the last wherever you are.
  assert.deepEqual(RARITIES, ['common', 'uncommon', 'rare', 'epic', 'legendary']);
  for (const id of BATTLE_CARD_IDS) assert.ok(RARITIES.includes(BATTLE_CARDS[id].rarity), id);
  for (const r of RARITIES) assert.ok(TECHNIQUE_IDS.some((id) => BATTLE_CARDS[id].rarity === r), `a ${r} technique`);
  for (const id of TECHNIQUE_IDS) assert.ok(RARITY_TIERS[BATTLE_CARDS[id].tier - 1].includes(BATTLE_CARDS[id].rarity), id);
  for (let tier = 0; tier < 3; tier++) {
    const w = RARITIES.map((r) => RARITY_WEIGHT[r][tier]);
    assert.ok(w.every((x, i) => x > 0 && (i === 0 || x <= w[i - 1])), `weights fall with rarity in tier ${tier}`);
  }
  assert.ok(RARITY_WEIGHT.legendary[2] > RARITY_WEIGHT.legendary[0] && RARITY_WEIGHT.common[2] < RARITY_WEIGHT.common[0], 'further out, the rare turn up more');
  assert.deepEqual([rarityWeight('rend', 0), rarityWeight('thousandCuts', 2), rarityWeight('nope', 0)], [RARITY_WEIGHT.common[0], RARITY_WEIGHT.legendary[2], 0]);
  assert.ok(bad({ block: 2, rarity: 'mythic' }) && bad({ block: 2, rarity: undefined }), 'a card needs a rarity');
  assert.ok(validateBattleCard({ id: 'x', name: 'X', about: 'x', cost: 1, block: 2, kind: 'technique', tier: 1, rarity: 'legendary', plus: { about: 'y', block: 3 } }).length > 0, 'a first-tier card is no legendary');
  assert.deepEqual(TECHNIQUES_START.filter((id) => BATTLE_CARDS[id].school === 'magic'), ['cinder', 'stoneSign', 'pullTheThread'], 'and three spells');
  assert.ok(TECHNIQUE_IDS.some((id) => BATTLE_CARDS[id].tier === 3));
  // Honing: gear cards and techniques have a better form; charged cards don't.
  for (const id of BATTLE_CARD_IDS) assert.equal(canHone(id), BATTLE_CARDS[id].charges === undefined, id);
  assert.deepEqual([cardAs('slash', true).name, cardAs('slash', true).attack.bonus, cardAs('slash').attack.bonus], ['Slash+', 3, 1]);
  assert.equal(cardAs('fireFlask', true), BATTLE_CARDS.fireFlask, 'a card with no better form plays as itself');

  const p = createPlayer(O);
  assert.deepEqual(battleDeckFor(p.inventory), { slash: 4, lunge: 1, brace: 4, sidestep: 1 }, 'the starting kit: 10 cards');
  assert.deepEqual(battleDeckFor(createInventory()), {}, 'bare hands: basic actions only');
  const bp = battlePlayerFrom(p);
  assert.deepEqual([bp.attack, bp.defense, bp.health, bp.pack], [playerStats(p).attack, playerStats(p).defense, 24, { healingPotion: 1 }]);
  assert.equal(bp.pack.rations, undefined, 'rations are eaten on the road, not in a fight');
  assert.deepEqual(bp.honed, []);
  // The run deck: techniques added, gear cards cut, honed cards named.
  p.deck = { techniques: ['rend', 'rend', 'flick'], honed: ['slash'], cut: { brace: 1, cleave: 2 } };
  assert.deepEqual(runCardsFor(p), { slash: 4, lunge: 1, brace: 3, sidestep: 1, rend: 2, flick: 1 }, 'a cut of gear not worn cuts nothing');
  assert.deepEqual(battlePlayerFrom(p).honed, ['slash']);
});

test('every enemy has a valid pattern, and the new ones each ask something different', () => {
  for (const id of ENEMY_TYPE_IDS) {
    const b = battleWith({ enemies: [enemy(id)] });
    assert.ok(foe(b).intent, id);
  }
  const kinds = (id) => ENEMY_TYPES[id].pattern.map((s) => s.name ?? s.kind);
  assert.deepEqual(kinds('wolf'), ['attack', 'lunge', 'circle']);
  assert.deepEqual(kinds('boar'), ['windUp', 'charge', 'attack']);
  assert.deepEqual(kinds('adder'), ['bite', 'bite', 'coil']);
  assert.deepEqual(kinds('crows'), ['mob', 'mob', 'wheel']);
  assert.deepEqual(kinds('wisp'), ['channel', 'channel', 'blast']);
  assert.deepEqual(kinds('husk'), ['ward', 'attack', 'attack']);
  assert.deepEqual(kinds('bear'), ['roar', 'attack', 'attack']);
});

// ---------------------------------------------------------------- a turn

test('a turn: energy pays for several cards, then the enemies act and a new hand is drawn', () => {
  const b = battleWith({ player: { cards: { slash: 4, lunge: 1, brace: 4, sidestep: 1 } } });
  assert.deepEqual([b.hand().length, b.player().energy, b.turn()], [BATTLE_HAND, BATTLE_ENERGY, 1]);
  assert.equal(b.drawCount(), 5);
  // Playing a card costs its energy and the enemies don't act.
  const first = b.options().find((a) => a.type === 'card');
  const r = b.act(first);
  assert.equal(r.ok, true);
  assert.ok(!types(r).includes('battleEnemyAttack') && !types(r).includes('battleTurn'));
  assert.deepEqual([b.player().energy, b.hand().length, b.turn(), b.player().health], [BATTLE_ENERGY - 1, 4, 1, 24]);
  // Out of energy: cards and Strike are refused; End turn never is.
  b.act(b.options().find((a) => a.type === 'card'));
  b.act(b.options().find((a) => a.type === 'card'));
  assert.equal(b.player().energy, 0);
  assert.ok(!b.options().some((a) => a.type === 'card' || a.type === 'strike'));
  assert.equal(b.check({ type: 'card', index: 0, target: 1 }).reason, 'noEnergy');
  assert.equal(b.check({ type: 'strike', target: 1 }).reason, 'noEnergy');
  const end = b.act({ type: 'endTurn' });
  assert.ok(types(end).includes('battleEnemyAttack') || types(end).includes('battleEnemyDefend'));
  assert.equal(end.events.at(-1).type, 'battleTurn');
  assert.deepEqual([b.turn(), b.player().energy, b.hand().length, b.player().block], [2, BATTLE_ENERGY, BATTLE_HAND, 0]);
  // The deck is 10: two hands empty the draw pile, and the third reshuffles the discard.
  b.act({ type: 'endTurn' });
  assert.equal(b.hand().length, BATTLE_HAND, 'a reshuffle keeps the hand full');
  assert.equal(b.check({ type: 'step', to: hex(3, 4) }).reason, 'unknownAction', 'there is no stepping');
});

test('a battle is deterministic from its seed', () => {
  const make = () => battleWith({ player: { cards: { slash: 4, lunge: 1, brace: 4, sidestep: 1, rend: 1 } }, enemies: [wolf(1), enemy('boar', 2)] });
  const a = make();
  const b = make();
  assert.deepEqual(a.hand(), b.hand());
  for (let i = 0; i < 30 && !a.outcome(); i++) {
    const opts = a.options().filter((x) => x.type !== 'flee');
    const act = opts[i % opts.length];
    assert.deepEqual(a.act(act), b.act(act));
  }
  assert.deepEqual(a.serialize(), b.serialize());
  assert.throws(() => battleWith({ enemies: [] }), /at least one enemy/);
  assert.throws(() => battleWith({ enemies: [wolf(1), wolf(1)] }), /distinct/);
  assert.throws(() => battleWith({ enemies: [{ id: 1, type: 'dragon', home: O }] }), /unknown enemy/);
  assert.throws(() => battleWith({ player: { cards: { whirlwind: 1 } } }), /unknown deck card/);
});

// ---------------------------------------------------------------- cards

test('strikes: armor counts against each blow, and block soaks the rest', () => {
  // Slash on a wolf (defense 1): 4 + 1 − 1.
  let b = withHand(['slash', 'slash', 'slash'], { enemies: [wolf(1), wolf(2)] });
  let r = b.act({ type: 'card', index: 0, target: 2 });
  assert.deepEqual([r.events[0].damage, r.events[0].blocked], [SLASH, 0]);
  assert.equal(foe(b, 2).health, WOLF.health - SLASH, 'no enemy is out of reach');
  assert.equal(foe(b, 1).health, WOLF.health);

  // Against a husk behind its ward: its block soaks the first blows.
  b = withHand(['slash', 'slash', 'slash'], { enemies: [enemy('husk')] });
  b.act({ type: 'endTurn' }); // it wards
  const block = ENEMY_TYPES.husk.pattern[0].block;
  assert.equal(foe(b).block, block);
  const each = damageOf(5, ENEMY_TYPES.husk.defense);
  b = patched(b, (d) => { d.hand = ['slash', 'slash', 'slash']; });
  r = b.act({ type: 'card', index: 0, target: 1 });
  assert.deepEqual([r.events[0].damage, r.events[0].blocked, foe(b).block], [Math.max(0, each - block), Math.min(each, block), Math.max(0, block - each)]);
  assert.deepEqual(b.previewOn({ type: 'card', index: 0 }, 1).blocked, Math.min(each, foe(b).block), 'previews count its block');

  // Cleave: every enemy, with no target.
  b = withHand(['cleave'], { enemies: [wolf(1), wolf(2), wolf(3)] });
  assert.equal(b.check({ type: 'card', index: 0, target: 1 }).reason, 'badAction');
  r = b.act({ type: 'card', index: 0 });
  assert.equal(r.events.filter((e) => e.type === 'battleStrike').length, 3);

  // Flurry: three blows, each cut by armor.
  b = withHand(['flurry']);
  r = b.act({ type: 'card', index: 0, target: 1 });
  assert.deepEqual([r.events[0].hits, r.events[0].damage], [3, 3 * damageOf(4 - 2, WOLF.defense)]);

  // A card that strikes one enemy needs a living target.
  b = withHand(['slash', 'brace']);
  assert.equal(b.check({ type: 'card', index: 0 }).reason, 'noTarget');
  assert.equal(b.check({ type: 'card', index: 0, target: 99 }).reason, 'noTarget');
  assert.equal(b.check({ type: 'card', index: 1, target: 1 }).reason, 'badAction');
  assert.equal(b.check({ type: 'card', index: 7 }).reason, 'noCard');
});

test('block is a pool that lasts until your next turn; a dodge makes a whole attack miss', () => {
  // Two Braces stack, and two wolves bite into the same pool (the second is a step on: its lunge, 1 harder).
  let b = withHand(['brace', 'brace', 'slash'], { enemies: [wolf(1), wolf(2)] });
  b.act({ type: 'card', index: 0 });
  b.act({ type: 'card', index: 0 });
  assert.equal(b.player().block, 2 * BR);
  const r = b.act({ type: 'endTurn' });
  const blows = r.events.filter((e) => e.type === 'battleEnemyAttack');
  assert.deepEqual(blows.map((e) => [e.blocked, e.damage]), [[BITE, 0], [2 * BR - BITE, 2 * BITE + 1 - 2 * BR]]);
  assert.equal(b.player().health, 24 - (2 * BITE + 1 - 2 * BR));
  assert.equal(b.player().block, 0, 'gone at the start of your turn');

  // Sidestep: the first attack misses altogether; the second lands.
  b = withHand(['sidestep'], { enemies: [wolf(1), wolf(2)] });
  b.act({ type: 'card', index: 0 });
  const s = b.act({ type: 'endTurn' });
  assert.deepEqual(types(s).slice(0, 2), ['battleEnemyMissed', 'battleEnemyAttack']);
  assert.equal(b.player().health, 24 - BITE - 1);

  // Crows strike three times: a dodge avoids the lot, and block is spent hit by hit.
  b = withHand(['brace'], { enemies: [enemy('crows')] });
  b.act({ type: 'card', index: 0 });
  const each = damageOf(ENEMY_TYPES.crows.attack, 1);
  const c = b.act({ type: 'endTurn' }).events.find((e) => e.type === 'battleEnemyAttack');
  assert.deepEqual([c.hits, c.blocked, c.damage], [3, Math.min(BR, 3 * each), Math.max(0, 3 * each - BR)]);
  assert.deepEqual(b.previewIntent(1) && Object.keys(b.previewIntent(1)), ['total', 'each', 'hits']);
});

test('statuses: Bleed ticks down, Exposed makes blows land harder, Staggered weakens the enemy', () => {
  // Rend: a strike and Bleed 3. The wolf bleeds at the start of its turn, then 1 less each turn.
  let b = withHand(['rend'], { player: { health: 99, maxHealth: 99 } });
  let r = b.act({ type: 'card', index: 0, target: 1 });
  assert.deepEqual(r.events.find((e) => e.type === 'battleStatus'), { type: 'battleStatus', card: 'rend', id: 1, enemy: 'wolf', status: 'bleed', amount: 3, total: 3 });
  const after = foe(b).health;
  r = b.act({ type: 'endTurn' });
  assert.deepEqual(r.events[0], { type: 'battleBleed', id: 1, enemy: 'wolf', damage: 3, health: after - 3, maxHealth: WOLF.health });
  assert.equal(foe(b).bleed, 2);
  b.act({ type: 'endTurn' });
  assert.deepEqual([foe(b).health, foe(b).bleed], [after - 5, 1]);

  // Bleed can finish an enemy at the start of its turn: it never acts, and the fight is won.
  b = patched(withHand([]), (d) => { d.enemies[0].health = 2; d.enemies[0].bleed = 4; });
  r = b.act({ type: 'endTurn' });
  assert.deepEqual(types(r), ['battleBleed', 'battleEnemyDown', 'battleWon']);

  // Twist the Blade hits harder for each point of Bleed: stacking it pays.
  for (const bleed of [1, 3, 6]) {
    b = patched(withHand(['twistBlade']), (d) => { Object.assign(d.enemies[0], big('wolf'), { bleed }); });
    assert.equal(b.previewOn({ type: 'card', index: 0 }, 1).damage, damageOf(4 + BATTLE_CARDS.twistBlade.ifBleeding * bleed, WOLF.defense));
  }
  b = withHand(['twistBlade']);
  assert.equal(b.previewOn({ type: 'card', index: 0 }, 1).damage, damageOf(4, WOLF.defense), 'and nothing more on an enemy that isn’t bleeding');

  // Exposed: +2 a blow, this turn and the next of yours.
  b = withHand(['findGap', 'slash', 'slash'], { player: { health: 99, maxHealth: 99 } });
  r = b.act({ type: 'card', index: 0, target: 1 });
  assert.equal(r.events[0].damage, damageOf(4, WOLF.defense), 'the card that exposes strikes first');
  assert.equal(foe(b).exposed, 2);
  r = b.act({ type: 'card', index: 0, target: 1 });
  assert.deepEqual([r.events[0].damage, r.events[0].exposed], [SLASH + EXPOSED_BONUS, true]);
  b.act({ type: 'endTurn' });
  assert.equal(foe(b).exposed, 1);
  b.act({ type: 'endTurn' });
  assert.equal(foe(b).exposed, 0);

  // Staggered: its blows deal 2 less, for its next turn. Feint costs nothing and draws.
  b = withHand(['feint'], { player: { cards: { feint: 1, slash: 1 } } });
  b = patched(b, (d) => { d.hand = ['feint']; d.draw = ['slash']; });
  r = b.act({ type: 'card', index: 0, target: 1 });
  assert.deepEqual([b.player().energy, b.hand(), foe(b).staggered], [BATTLE_ENERGY, ['slash'], 1]);
  assert.equal(b.previewIntent(1).total, damageOf(WOLF.attack - STAGGER_PENALTY, 1));
  const hit = b.act({ type: 'endTurn' }).events.find((e) => e.type === 'battleEnemyAttack');
  assert.equal(hit.damage, damageOf(WOLF.attack - STAGGER_PENALTY, 1));
  assert.equal(foe(b).staggered, 0);
});

test('keywords: Exhaust is gone for the battle, Retain stays in hand, Surge gives energy, honed cards play better', () => {
  let b = withHand(['surge', 'finisher', 'riposte', 'slash'], { player: { health: 99, maxHealth: 99 }, enemies: [wolf(1, big('wolf'))] });
  b.act({ type: 'card', index: 0 });
  assert.equal(b.player().energy, BATTLE_ENERGY + 2);
  const r = b.act({ type: 'card', index: 0, target: 1 });
  assert.equal(r.events[0].damage, damageOf(4 + 8, WOLF.defense));
  assert.deepEqual([b.exhaustedCount(), b.discardCount()], [2, 0]);
  b.act({ type: 'endTurn' });
  assert.deepEqual(b.hand(), ['riposte', 'slash'], 'Riposte was retained; Slash was discarded and drawn again; the exhausted two are gone');
  const data = b.serialize();
  assert.deepEqual(data.exhausted.sort(), ['finisher', 'surge']);

  // Honed: every copy plays as its better form.
  b = withHand(['slash', 'brace'], { player: { honed: ['slash'] } });
  assert.deepEqual(b.handCards().map((c) => [c.name, c.honed, c.cost]), [['Slash+', true, 1], ['Brace', false, 1]]);
  assert.equal(b.act({ type: 'card', index: 0, target: 1 }).events[0].damage, damageOf(4 + 3, WOLF.defense));
  assert.throws(() => battleWith({ player: { honed: ['fireFlask'] } }), /honed/);
});

test('the basic actions: Strike and Use item cost 1 energy; End turn and Flee end the turn', () => {
  const b = battleWith({ player: { health: 10, pack: { healingPotion: 1 } }, enemies: [wolf(1), wolf(2)] });
  assert.deepEqual(b.hand(), [], 'no cards at all');
  assert.deepEqual([...new Set(b.options().map((a) => a.type))].sort(), ['endTurn', 'flee', 'strike', 'use']);
  const r = b.act({ type: 'strike', target: 2 });
  assert.equal(r.events[0].damage, damageOf(4 - 1, WOLF.defense), 'a weak blow');
  const u = b.act({ type: 'use', item: 'healingPotion' });
  assert.equal(u.events[0].healed, ITEMS.healingPotion.heal);
  assert.equal(b.player().energy, BATTLE_ENERGY - 2);
  assert.equal(b.check({ type: 'use', item: 'healingPotion' }).reason, 'noItem');
  assert.deepEqual(b.used(), { healingPotion: 1 });
  // Food and herbs never come into a fight.
  assert.throws(() => battleWith({ player: { pack: { food: 1 } } }), /heals in a fight/);
  assert.throws(() => battleWith({ player: { pack: { herbs: 1 } } }), /heals in a fight/);
});

test('fleeing: the enemies act first, then you are away; a Weeping Stone forbids it', () => {
  const b = battleWith();
  const r = b.act({ type: 'flee' });
  assert.deepEqual([r.outcome, types(r)], ['fled', ['battleEnemyAttack', 'battleFled']]);
  assert.equal(b.player().health, 24 - BITE, 'a blow on the way out');
  assert.equal(b.act({ type: 'flee' }).reason, 'over');

  // A blow that takes your last health as you go is a defeat.
  assert.equal(battleWith({ player: { health: 1 } }).act({ type: 'flee' }).outcome, 'defeated');

  // Against an enemy that isn't about to strike, you get away clean.
  const s = battleWith({ enemies: [enemy('skeleton')] });
  assert.equal(foe(s).intent.kind, 'counter');
  assert.equal(s.act({ type: 'flee' }).outcome, 'fled');
  assert.equal(s.player().health, 24);

  const held = battleWith({ rules: rulesWith({ noFlee: true }) });
  assert.equal(held.check({ type: 'flee' }).reason, 'noFlee');
  assert.ok(!held.options().some((a) => a.type === 'flee'));
});

// ---------------------------------------------------------------- enemies

test('a counter answers each card that strikes it, against your block as it stands', () => {
  const skeleton = ENEMY_TYPES.skeleton;
  const back = damageOf(skeleton.attack - skeleton.pattern[0].less, 1);
  // A parrying skeleton: every Slash is answered, at once, on your own turn.
  let b = withHand(['slash', 'slash', 'brace'], { enemies: [enemy('skeleton')] });
  assert.equal(foe(b).intent.kind, 'counter');
  assert.deepEqual(b.previewCounter(1), { each: back, taken: back });
  assert.equal(b.previewIntent(1), null, 'a counter is not an attack on its way');
  let r = b.act({ type: 'card', index: 0, target: 1 });
  assert.deepEqual(types(r), ['battleStrike', 'battleEnemyAttack']);
  assert.deepEqual([r.events[1].counter, r.events[1].name, r.events[1].damage], [true, 'parry', back]);
  assert.equal(b.player().health, 24 - back);
  // Block first, and the answer lands on it: the order of play matters.
  b.act({ type: 'card', index: 1 });
  r = b.act({ type: 'card', index: 0, target: 1 });
  assert.deepEqual([r.events[1].damage, r.events[1].blocked], [0, back]);
  assert.equal(b.player().health, 24 - back);
  // The basic Strike is answered too; at the enemies' turn the stance just ends.
  r = b.act({ type: 'strike', target: 1 });
  assert.equal(r.ok, false, 'no energy left');
  r = b.act({ type: 'endTurn' });
  assert.ok(!r.events.some((e) => e.type === 'battleEnemyAttack'), 'it does nothing more at the end of the turn');
  assert.equal(foe(b).intent.kind, 'attack');

  // A blow that fells it is not answered; nor is Bleed; a dodge makes the answer miss.
  b = withHand(['slash'], { enemies: [enemy('skeleton', 1, { health: 2 })] });
  assert.deepEqual(types(b.act({ type: 'card', index: 0, target: 1 })), ['battleStrike', 'battleEnemyDown', 'battleWon']);
  b = withHand(['sidestep', 'slash'], { enemies: [enemy('skeleton')] });
  b.act({ type: 'card', index: 0 });
  r = b.act({ type: 'card', index: 0, target: 1 });
  assert.equal(r.events[1].type, 'battleEnemyMissed');
  // Cleave is answered by each countering enemy it leaves standing, once.
  b = withHand(['cleave'], { enemies: [enemy('skeleton', 1), wolf(2)] });
  r = b.act({ type: 'card', index: 0 });
  assert.equal(r.events.filter((e) => e.type === 'battleEnemyAttack').length, 1);

  // A counter can be the blow that ends it, on your own turn.
  b = withHand(['slash'], { player: { health: 1 }, enemies: [enemy('skeleton')] });
  r = b.act({ type: 'card', index: 0, target: 1 });
  assert.deepEqual([r.outcome, types(r).at(-1)], ['defeated', 'battleDefeated']);

  // Saved and restored mid-stance, it is the same battle.
  b = withHand(['slash'], { enemies: [enemy('skeleton')] });
  const again = restoreBattle(JSON.parse(JSON.stringify(b.serialize())), SEED);
  assert.equal(again.ok, true, again.error);
  assert.deepEqual(again.battle.previewCounter(1), b.previewCounter(1));
});

test('previewTurn adds up what is coming, past the block and dodge you hold', () => {
  // Two wolves: the first bites now, the second is a step on (its lunge, 1 harder).
  let b = withHand(['brace', 'sidestep', 'brace'], { enemies: [wolf(1), wolf(2)] });
  assert.deepEqual(b.previewTurn(), { raw: 2 * BITE + 1, taken: 2 * BITE + 1, lethal: false });
  b.act({ type: 'card', index: 0 });
  const block = BATTLE_CARDS.brace.block;
  assert.deepEqual(b.previewTurn(), { raw: 2 * BITE + 1, taken: 2 * BITE + 1 - block, lethal: false });
  // A dodge takes the first attack whole; the block is left for the second.
  b.act({ type: 'card', index: 0 });
  assert.deepEqual(b.previewTurn(), { raw: 2 * BITE + 1, taken: Math.max(0, BITE + 1 - block), lethal: false });
  // It is what ending the turn does.
  const before = b.player().health;
  const coming = b.previewTurn().taken;
  b.act({ type: 'endTurn' });
  assert.equal(before - b.player().health, coming);
  // A blow that would be your last says so; an enemy that is not attacking adds nothing.
  assert.equal(battleWith({ player: { health: BITE } }).previewTurn().lethal, true);
  assert.deepEqual(battleWith({ enemies: [enemy('skeleton')] }).previewTurn(), { raw: 0, taken: 0, lethal: false });
});

test('an enemy off balance takes more from every blow while it shows it', () => {
  const open = ENEMY_TYPES.boar.pattern[0].open;
  assert.ok(open > 0);
  let b = withHand(['slash', 'slash'], { enemies: [enemy('boar')] });
  assert.equal(foe(b).intent.open, open);
  // (A boar's thick hide takes its block out of the first card to strike it each turn: data/enemies.js `trait`.)
  const hide = ENEMY_TYPES.boar.trait.block;
  assert.equal(b.previewOn({ type: 'card', index: 0 }, 1).damage, SLASH + open - hide);
  let r = b.act({ type: 'card', index: 0, target: 1 });
  assert.deepEqual([r.events[0].damage, r.events[0].open, r.events[0].hide], [SLASH + open - hide, true, hide]);
  // The second card that turn meets no hide.
  r = b.act({ type: 'card', index: 0, target: 1 });
  assert.deepEqual([r.events[0].damage, r.events[0].hide], [SLASH + open, undefined]);
  // The turn after, it charges, and blows are their usual size again.
  b.act({ type: 'endTurn' });
  b = patched(b, (d) => { d.hand = ['slash']; d.player.energy = 3; });
  assert.equal(foe(b).intent.name, 'charge');
  r = b.act({ type: 'card', index: 0, target: 1 });
  assert.deepEqual([r.events[0].damage, r.events[0].open], [SLASH - hide, undefined]);
});

test('spells: their own power and your Focus, past armor, and no counter answers them', () => {
  const power = BATTLE_CARDS.spark.attack.bonus;
  // A skeleton (defense 2) standing ready to parry: the spell lands whole and is not answered.
  let b = withHand(['spark', 'attune', 'spark', 'thrust', 'slash'], { enemies: [enemy('skeleton')], player: { cards: {} } });
  b = patched(b, (d) => { d.player.energy = 9; });
  assert.equal(foe(b).intent.kind, 'counter');
  let r = b.act({ type: 'card', index: 0, target: 1 });
  assert.deepEqual(types(r), ['battleStrike', 'battleNoise']);
  assert.equal(r.events[0].damage, power, 'armor does not turn it');
  // Focus adds to every spell after it, and to nothing else.
  r = b.act({ type: 'card', index: 0 });
  assert.deepEqual([r.events[0].type, r.events[0].buff, b.player().focus], ['battleBuff', 'focus', 1]);
  assert.equal(b.previewOn({ type: 'card', index: 0 }, 1).damage, power + 1);
  const slash = b.previewOn({ type: 'card', index: 2 }, 1).damage;
  assert.equal(slash, damageOf(5, ENEMY_TYPES.skeleton.defense));
  b.act({ type: 'card', index: 0, target: 1 });
  // A blow with reach is not answered either; a plain Slash is.
  r = b.act({ type: 'card', index: 0, target: 1 });
  assert.ok(!r.events.some((e) => e.type === 'battleEnemyAttack'), 'reach');
  r = b.act({ type: 'card', index: 0, target: 1 });
  assert.ok(r.events.some((e) => e.type === 'battleEnemyAttack' && e.counter));
  // The fight is as loud as its loud cards.
  assert.equal(b.noise(), 2 * BATTLE_CARDS.spark.loud);
  const again = restoreBattle(JSON.parse(JSON.stringify(b.serialize())), SEED);
  assert.equal(again.ok, true, again.error);
  assert.deepEqual([again.battle.noise(), again.battle.player().focus], [b.noise(), 1]);
});

test('Burn starts hard and loses a third each turn; a sleeping enemy does nothing and its pattern waits', () => {
  let b = withHand(['kindle', 'firstVerse'], { player: { health: 24 } });
  b = patched(b, (d) => { d.player.energy = 9; });
  const burn = BATTLE_CARDS.kindle.burn;
  b.act({ type: 'card', index: 0, target: 1 });
  assert.equal(foe(b).burn, burn);
  assert.equal(foe(b).intent.kind, 'attack');
  // Lulled: what it showed is off at once.
  let r = b.act({ type: 'card', index: 0, target: 1 });
  assert.deepEqual([foe(b).lulled, foe(b).intent.name], [1, 'asleep']);
  assert.deepEqual(b.previewTurn(), { raw: 0, taken: 0, lethal: false });
  r = b.act({ type: 'endTurn' });
  assert.equal(b.player().health, 24, 'it slept through its bite');
  assert.equal(r.events.find((e) => e.type === 'battleBurn').damage, burn);
  assert.deepEqual([foe(b).burn, foe(b).lulled, foe(b).turns], [burn - Math.ceil(burn / 3), 0, 0]);
  assert.equal(foe(b).intent.kind, 'attack', 'awake, and at the step it was on');
  // The Hound can't be lulled.
  b = withHand(['firstVerse'], { enemies: [enemy('hound')] });
  r = b.act({ type: 'card', index: 0, target: 1 });
  assert.deepEqual([r.events[0].type, foe(b).lulled], ['battleResisted', 0]);
});

test('Ward lasts, Might adds to strikes, and what is set by comes next turn', () => {
  let b = withHand(['stoneSign', 'warCry', 'catchBreath', 'plantFeet'], { player: { cards: { slash: 6 } } });
  b = patched(b, (d) => { d.player.energy = 9; d.hand = ['stoneSign', 'warCry', 'catchBreath', 'plantFeet']; d.draw = ['slash', 'slash', 'slash', 'slash', 'slash', 'slash']; });
  const ward = BATTLE_CARDS.stoneSign.ward;
  for (let i = 0; i < 4; i++) assert.equal(b.act({ type: 'card', index: 0 }).ok, true);
  assert.deepEqual([b.player().ward, b.player().might, b.player().next], [ward, 1, { energy: BATTLE_CARDS.catchBreath.later.energy, draw: 0, block: BATTLE_CARDS.plantFeet.later.block }]);
  // The bite lands on the block, then the ward; the ward is still there next turn, with the block set by.
  const block = BATTLE_CARDS.plantFeet.block;
  const r = b.act({ type: 'endTurn' });
  assert.equal(b.player().health, 24);
  assert.equal(b.player().ward, ward - Math.max(0, BITE - block));
  assert.equal(b.player().block, BATTLE_CARDS.plantFeet.later.block);
  assert.equal(b.player().energy, BATTLE_ENERGY + BATTLE_CARDS.catchBreath.later.energy);
  assert.ok(r.events.some((e) => e.type === 'battleKept'));
  assert.deepEqual(b.player().next, { energy: 0, draw: 0, block: 0 });
  assert.equal(b.previewOn({ type: 'card', index: 0 }, 1).damage, SLASH + 1, 'Might adds to a strike');
});

test('breaking block, setting off a status, drinking a blow and paying in health', () => {
  // Guard Break: the husk's ward is gone before the blow lands.
  let b = withHand(['guardBreak'], { enemies: [enemy('husk')] });
  b.act({ type: 'endTurn' });
  b = patched(b, (d) => { d.hand = ['guardBreak']; d.player.energy = 3; });
  assert.ok(foe(b).block > 0);
  let r = b.act({ type: 'card', index: 0, target: 1 });
  assert.deepEqual([r.events[0].blocked, foe(b).block], [0, 0]);
  // Rupture: its Bleed, at once, and the Bleed stays.
  b = withHand(['openVein', 'rupture']);
  b.act({ type: 'card', index: 0, target: 1 });
  r = b.act({ type: 'card', index: 0, target: 1 });
  const bleed = BATTLE_CARDS.openVein.bleed;
  assert.deepEqual([r.events[0].type, r.events[0].damage, foe(b).bleed, foe(b).health], ['battleBurst', bleed, bleed, WOLF.health - bleed]);
  // Siphon heals what it takes; Blood Price takes health first, but never the last of it.
  b = withHand(['siphon'], { player: { health: 10 } });
  r = b.act({ type: 'card', index: 0, target: 1 });
  assert.equal(b.player().health, 10 + BATTLE_CARDS.siphon.attack.bonus);
  b = withHand(['bloodPrice'], { player: { health: 2 } });
  r = b.act({ type: 'card', index: 0, target: 1 });
  assert.deepEqual([r.events[0].type, r.events[0].damage, b.player().health], ['battlePain', 1, 1]);
  // Entrench doubles the block held; Bind Your Wounds stops a bleed.
  b = withHand(['brace', 'entrench']);
  b.act({ type: 'card', index: 0 });
  b.act({ type: 'card', index: 0 });
  assert.equal(b.player().block, 2 * BATTLE_CARDS.brace.block);
  b = patched(withHand(['bindWounds']), (d) => { d.player.bleed = 3; });
  b.act({ type: 'card', index: 0 });
  assert.equal(b.player().bleed, 0);
});

test('Shield Bash strikes with the block you hold', () => {
  const b = withHand(['brace', 'shieldBash']);
  const bare = b.previewOn({ type: 'card', index: 1 }, 1).damage;
  assert.equal(bare, damageOf(4, 1));
  b.act({ type: 'card', index: 0 });
  const block = BATTLE_CARDS.brace.block;
  assert.equal(b.previewOn({ type: 'card', index: 0 }, 1).damage, bare + block, 'the preview counts it');
  const r = b.act({ type: 'card', index: 0, target: 1 });
  assert.equal(r.events[0].damage, bare + block);
  assert.equal(b.player().block, block, 'the block is not spent');
});

test('patterns are carried out as shown, round and round', () => {
  const run = (type, turns, over = {}) => {
    const b = battleWith({ player: { health: 999, maxHealth: 999 }, enemies: [enemy(type, 1, over)] });
    const seen = [];
    for (let i = 0; i < turns; i++) {
      const before = b.player().health;
      const shown = foe(b).intent;
      const preview = b.previewIntent(1);
      b.act({ type: 'endTurn' });
      seen.push({ name: shown.name ?? shown.kind, dealt: before - b.player().health, preview: preview?.total ?? null });
    }
    return { b, seen };
  };
  // A boar gathers itself, charges (harder), then attacks, and round again.
  const boar = ENEMY_TYPES.boar;
  let { seen } = run('boar', 4);
  assert.deepEqual(seen.map((s) => s.name), ['windUp', 'charge', 'attack', 'windUp']);
  assert.deepEqual(seen.map((s) => s.dealt), [0, damageOf(boar.attack + CHARGE_BONUS + boar.pattern[1].more, 1), damageOf(boar.attack, 1), 0]);
  assert.ok(seen.every((s) => s.preview === null ? s.dealt === 0 : s.preview === s.dealt), 'what is shown is what is done');
  assert.equal(chargeBonusOf({ type: 'boar', charge: boar.charge + 1 }), CHARGE_BONUS + 1, 'a longer charge (the Wake) hits harder');

  // A skeleton parries and attacks turn about; a wisp draws in light twice, then looses it.
  assert.deepEqual(run('skeleton', 3).seen.map((s) => s.name), ['parry', 'attack', 'parry']);
  ({ seen } = run('wisp', 3));
  assert.deepEqual(seen.map((s) => [s.name, s.dealt]), [['channel', 0], ['channel', 0], ['blast', damageOf(ENEMY_TYPES.wisp.attack, 1)]]);

  // A bear's roar makes every later blow harder.
  ({ seen } = run('bear', 5));
  const bear = ENEMY_TYPES.bear;
  assert.deepEqual(seen.map((s) => s.dealt), [0, damageOf(bear.attack + bear.pattern[0].rage, 1), damageOf(bear.attack + bear.pattern[0].rage, 1), 0, damageOf(bear.attack + 2 * bear.pattern[0].rage, 1)]);

  // An adder's bite leaves you bleeding only if it gets through your block.
  let b = withHand(['brace', 'brace'], { enemies: [enemy('adder')] });
  b.act({ type: 'card', index: 0 });
  b.act({ type: 'card', index: 0 });
  let r = b.act({ type: 'endTurn' });
  assert.deepEqual([r.events[0].damage, r.events[0].bleed, b.player().bleed], [0, undefined, 0], 'blocked: no bleed');
  r = b.act({ type: 'endTurn' });
  assert.equal(r.events[0].bleed, 2);
  // You bled as your next turn began: 2 damage, and 1 left.
  const tick = r.events.find((e) => e.type === 'battleBleed');
  assert.deepEqual([tick.player, tick.damage, b.player().bleed], [true, 2, 1]);

  // In a pack, each enemy after the first starts a step further along its pattern.
  b = battleWith({ enemies: [enemy('boar', 1), enemy('boar', 2), enemy('boar', 3)] });
  assert.deepEqual(b.enemies().map((e) => e.intent.name ?? e.intent.kind), ['windUp', 'charge', 'attack']);

  // A warden husk's ward gives every enemy block, and it lasts through your turn.
  b = battleWith({ player: { health: 999, maxHealth: 999 }, enemies: [enemy('husk', 1), wolf(2)] });
  b.act({ type: 'endTurn' });
  assert.deepEqual([foe(b, 1).block, foe(b, 2).block], [5, 5]);
  assert.equal(b.previewOn({ type: 'strike', target: 2 }, 2).blocked, damageOf(3, WOLF.defense) + WOLF.pattern[2].open, 'the wolf is circling: the ward soaks the harder blow');
  b.act({ type: 'endTurn' });
  assert.deepEqual([foe(b, 1).block, foe(b, 2).block], [0, 0], 'gone when the enemies next act');
});

test('a hurt wolf sometimes guards instead (seeded 1 in 3)', () => {
  let guards = 0;
  for (let seed = 0; seed < 60; seed++) {
    const b = battleWith({ seedNumber: seed, enemies: [wolf(1, { health: 5 })] });
    if (foe(b).intent.kind === 'guard') guards++;
  }
  assert.ok(guards > 8 && guards < 32, `${guards} of 60`);
  assert.equal(foe(battleWith({ enemies: [wolf(1, { health: 9 })] })).intent.kind, 'attack', 'not below half: it attacks');
});

// ---------------------------------------------------------------- relic rules

test('relic rules change the turn: energy, cards, a twin strike, block that stays, and their catches', () => {
  const cards = { slash: 4, lunge: 1, brace: 4, sidestep: 1 };
  let b = battleWith({ player: { cards }, rules: rulesWith({ energy: 1, draw: 1 }) });
  assert.deepEqual([b.player().energy, b.hand().length], [BATTLE_ENERGY + 1, BATTLE_HAND + 1]);
  b = battleWith({ player: { cards }, rules: rulesWith({ drawLess: 1, slowStart: 1, startBleed: 3 }) });
  assert.deepEqual([b.player().energy, b.hand().length, b.player().bleed], [BATTLE_ENERGY - 1, BATTLE_HAND - 1, 3]);
  b.act({ type: 'endTurn' });
  assert.equal(b.player().energy, BATTLE_ENERGY, 'a slow start is the first turn only');

  // Twin Fang: the first card that strikes each turn strikes twice.
  b = withHand(['slash', 'slash'], { rules: rulesWith({ twinStrike: true }), enemies: [wolf(1, big('wolf'))] });
  let r = b.act({ type: 'card', index: 0, target: 1 });
  assert.equal(r.events.filter((e) => e.type === 'battleStrike').length, 2);
  r = b.act({ type: 'card', index: 0, target: 1 });
  assert.equal(r.events.filter((e) => e.type === 'battleStrike').length, 1, 'only the first');

  // Standing Stone: block carries over. Coal Heart's catch: every enemy blow deals 1 more.
  b = withHand(['holdFast', 'brace'], { rules: rulesWith({ keepBlock: true, enemyDamage: 1 }) });
  b.act({ type: 'card', index: 0 });
  b.act({ type: 'card', index: 0 });
  b.act({ type: 'endTurn' });
  assert.equal(b.player().block, HF + BR - (BITE + 1));

  // Red Thread: more Bleed. Whetted Shard: Exposed bites deeper, and block cards give less.
  b = withHand(['rend', 'brace'], { rules: rulesWith({ bleedPlus: 2, blockLess: 1, exposePlus: 2 }) });
  b.act({ type: 'card', index: 0, target: 1 });
  assert.equal(foe(b).bleed, 5);
  b.act({ type: 'card', index: 0 });
  assert.equal(b.player().block, BR - 1);
  b = patched(withHand(['slash'], { rules: rulesWith({ exposePlus: 2 }) }), (d) => { d.enemies[0].exposed = 1; });
  assert.equal(b.previewOn({ type: 'card', index: 0 }, 1).damage, SLASH + EXPOSED_BONUS + 2);
  assert.throws(() => battleWith({ rules: { noFlee: false, nope: 1 } }), /battle rules must be/);
});

// ---------------------------------------------------------------- outcomes

test('win, with loot rolled for each enemy by its home; and defeat', () => {
  const b = withHand(['slash', 'slash', 'slash'], { enemies: [wolf(7, { health: 1, home: hex(20, 5) })] });
  const r = b.act({ type: 'card', index: 0, target: 7 });
  assert.equal(r.outcome, 'won');
  assert.deepEqual(b.loot(), rollLoot(SEED, { type: 'wolf', home: hex(20, 5) }));
  assert.deepEqual(types(r), ['battleStrike', 'battleEnemyDown', 'battleWon']);
  assert.equal(b.options().length, 0);

  const d = battleWith({ player: { health: 1 } });
  const end = d.act({ type: 'endTurn' });
  assert.deepEqual([end.ok, end.outcome, end.events.at(-1).type], [true, 'defeated', 'battleDefeated']);
  assert.equal(d.player().health, 0);
  assert.equal(d.act({ type: 'endTurn' }).reason, 'over');
});

// ---------------------------------------------------------------- saves

test('save round trip: a restored battle plays on identically', () => {
  const b = battleWith({ player: { cards: { slash: 4, lunge: 1, brace: 4, sidestep: 1, rend: 1, riposte: 1, surge: 1 }, honed: ['brace'], pack: { healingPotion: 2 } }, enemies: [wolf(1), enemy('boar', 2)] });
  b.act(b.options()[0]);
  const r = restoreBattle(JSON.parse(JSON.stringify(b.serialize())), SEED);
  assert.ok(r.ok, r.error);
  const c = r.battle;
  for (let i = 0; i < 40 && !b.outcome(); i++) {
    const opts = b.options().filter((x) => x.type !== 'flee');
    const a = opts[(i * 7) % opts.length];
    assert.deepEqual(c.act(a), b.act(a));
  }
  assert.deepEqual(c.serialize(), b.serialize());
});

test('restore refuses bad saves', () => {
  const good = battleWith({ player: { cards: { slash: 4, brace: 4 } } }).serialize();
  const e0 = good.enemies[0];
  const cases = [
    [null, /not an object/],
    [{ ...good, version: 99 }, /version/],
    [{ ...good, version: 6 }, /version/],
    [{ ...good, rules: { ...good.rules, noFlee: 'yes' } }, /noFlee/],
    [{ ...good, rules: { ...good.rules, nope: 1 } }, /battle rules must be/],
    [{ ...good, rules: { ...good.rules, energy: 99 } }, /energy/],
    [{ ...good, enemies: [{ ...e0, maxHealth: 1 }] }, /maximum health/],
    [{ ...good, enemies: [{ ...e0, maxHealth: 99 }] }, /maximum health/],
    [{ ...good, enemies: [{ ...e0, attack: 0 }] }, /attack/],
    [{ ...good, enemies: [{ ...e0, charge: 2 }] }, /charge/],
    [{ ...good, enemies: [{ ...e0, turns: -1 }] }, /turns/],
    [{ ...good, enemies: [{ ...e0, bleed: -1 }] }, /bleed/],
    [{ ...good, enemies: [{ ...e0, home: null }] }, /home/],
    [{ ...good, origin: null }, /origin/],
    [{ ...good, turn: 0 }, /turn/],
    [{ ...good, outcome: 'draw' }, /outcome/],
    [{ ...good, player: { ...good.player, health: 99 } }, /health is impossible/],
    [{ ...good, player: { ...good.player, health: 0 } }, /does not fit the outcome/],
    [{ ...good, player: { ...good.player, energy: -1 } }, /energy/],
    [{ ...good, player: { ...good.player, pack: { wood: 1 } } }, /pack/],
    [{ ...good, enemies: [] }, /needs enemies/],
    [{ ...good, enemies: [{ ...e0, type: 'dragon' }] }, /unknown/],
    [{ ...good, enemies: [e0, e0] }, /distinct/],
    [{ ...good, enemies: [{ ...e0, intent: null }] }, /intent/],
    [{ ...good, enemies: [{ ...e0, intent: { kind: 'move' } }] }, /intent/],
    [{ ...good, enemies: [{ ...e0, intent: { kind: 'attack', hits: 99 } }] }, /intent/],
    [{ ...good, enemies: [{ ...e0, health: 0 }] }, /outcome/],
    [{ ...good, hand: new Array(11).fill('slash') }, /too big/],
    [{ ...good, draw: ['walk'] }, /battle cards/],
    [{ ...good, exhausted: null }, /exhausted/],
    [{ ...good, honed: ['fireFlask'] }, /honed/],
    [{ ...good, loot: { gold: 1 } }, /loot/],
  ];
  for (const [data, re] of cases) {
    const r = restoreBattle(data, SEED);
    assert.equal(r.ok, false, JSON.stringify(data)?.slice(0, 80));
    assert.match(r.error, re);
  }
  assert.match(restoreBattle(good, -1).error, /seed/);
  const hostile = { ...good };
  Object.defineProperty(hostile, 'enemies', { get() { throw new Error('boom'); }, enumerable: true });
  assert.match(restoreBattle(hostile, SEED).error, /boom/);
});

test('fuzz: random battles stay consistent and round-trip at every action; scrambled saves never throw', () => {
  const rng = createRng(99);
  const kinds = ENEMY_TYPE_IDS;
  const all = Object.fromEntries([...TECHNIQUE_IDS, 'slash', 'brace', 'lunge', 'cleave', 'holdFast', 'sidestep'].map((id) => [id, 1]));
  for (let n = 0; n < 40; n++) {
    const enemies = Array.from({ length: rng.int(1, 3) }, (_, i) => enemy(kinds[rng.int(0, kinds.length - 1)], i + 1));
    const b = createBattle({
      seedNumber: n, origin: O, enemies,
      player: you({ health: 60, maxHealth: 60, cards: all, honed: n % 2 ? ['slash', 'rend', 'flurry'] : [], pack: { healingPotion: 1 }, pouch: [{ id: 'whirlwind', charges: 2 }] }),
      rules: n % 3 ? rulesWith({}) : rulesWith({ twinStrike: true, keepBlock: true, energy: 1, startBleed: 2, thorns: 1 }),
    });
    for (let t = 0; t < 60 && !b.outcome(); t++) {
      const opts = b.options();
      assert.ok(opts.some((a) => a.type === 'endTurn'), 'you can always end the turn');
      for (const a of opts) assert.ok(b.check(a).ok);
      const r = b.act(opts[rng.int(0, opts.length - 1)]);
      assert.ok(r.ok);
      const p = b.player();
      assert.ok(p.health >= 0 && p.health <= p.maxHealth && p.energy >= 0 && b.hand().length <= 10);
      for (const e of b.enemies()) assert.ok(e.health >= 0 && e.block >= 0 && e.bleed >= 0);
      const saved = JSON.parse(JSON.stringify(b.serialize()));
      const back = restoreBattle(saved, n);
      assert.ok(back.ok, back.error);
      assert.deepEqual(back.battle.serialize(), saved);
      // Scramble one field: refused or valid, never a throw.
      const keys = Object.keys(saved);
      const k = keys[rng.int(0, keys.length - 1)];
      const junk = [null, -1, 'x', [], {}, 1.5][rng.int(0, 5)];
      const s = restoreBattle({ ...saved, [k]: junk }, n);
      assert.equal(typeof s.ok, 'boolean');
    }
  }
});

test('payoffs scale with stacks: Exposed turns left and Burn', () => {
  const tough = big('wolf');
  for (const exposed of [1, 3]) {
    const b = patched(withHand(['pressTheGap']), (d) => { Object.assign(d.enemies[0], tough, { exposed }); });
    assert.equal(b.previewOn({ type: 'card', index: 0 }, 1).damage, damageOf(4 + BATTLE_CARDS.pressTheGap.ifExposed * exposed, WOLF.defense) + EXPOSED_BONUS);
  }
  for (const burn of [2, 5]) {
    const b = patched(withHand(['searingBrand']), (d) => { Object.assign(d.enemies[0], tough, { burn }); });
    assert.equal(b.previewOn({ type: 'card', index: 0 }, 1).damage, BATTLE_CARDS.searingBrand.attack.bonus + BATTLE_CARDS.searingBrand.ifBurning * burn);
  }
});

test('Follow-up: a card is better once you have struck this turn, and the chain starts again each turn', () => {
  const tough = (d) => { Object.assign(d.enemies[0], big('wolf')); d.player.health = 99; d.player.maxHealth = 99; d.player.energy = 9; };
  let b = patched(withHand(['pressOn', 'slash', 'pressOn']), tough);
  const plain = damageOf(4, WOLF.defense);
  const chained = damageOf(4 + BATTLE_CARDS.pressOn.followUp.bonus, WOLF.defense);
  assert.equal(b.previewOn({ type: 'card', index: 0 }, 1).damage, plain, 'nothing struck yet: no follow-up');
  let r = b.act({ type: 'card', index: 0, target: 1 });
  assert.ok(!types(r).includes('battleFollowUp'));
  assert.equal(r.events.find((e) => e.type === 'battleStrike').damage, plain);
  assert.equal(b.player().struck, 1);
  assert.equal(b.previewOn({ type: 'card', index: 1 }, 1).damage, chained, 'the preview shows the follow-up');
  b.act({ type: 'card', index: 0, target: 1 });
  r = b.act({ type: 'card', index: 0, target: 1 });
  assert.equal(types(r)[0], 'battleFollowUp');
  assert.equal(r.events.find((e) => e.type === 'battleStrike').damage, chained);
  b.act({ type: 'endTurn' });
  assert.equal(b.player().struck, 0, 'a new turn, a new chain');

  // The basic Strike starts a chain too; Momentum's follow-up gives the energy back.
  b = withHand(['momentum']);
  b.act({ type: 'strike', target: 1 });
  const before = b.player().energy;
  r = b.act({ type: 'card', index: 0, target: 1 });
  assert.equal(b.player().energy, before + 1);
  assert.ok(types(r).includes('battleEnergy'));

  // Block and cards on a follow-up; a spell's follow-up adds to its power, and a spell starts a chain.
  b = patched(withHand(['slash', 'stepBack', 'flowingCut', 'echo', 'slash']), tough);
  b.act({ type: 'card', index: 0, target: 1 });
  r = b.act({ type: 'card', index: 0, target: 1 });
  assert.equal(b.player().block, BATTLE_CARDS.stepBack.followUp.block);
  r = b.act({ type: 'card', index: 0, target: 1 });
  assert.ok(r.events.some((e) => e.type === 'battleDraw' && e.drawn >= 1), 'Flowing Cut draws on a follow-up');
  const echo = b.handCards().findIndex((c) => c.id === 'echo');
  r = b.act({ type: 'card', index: echo, target: 1 });
  assert.equal(r.events.find((e) => e.type === 'battleStrike').damage, BATTLE_CARDS.echo.attack.bonus + BATTLE_CARDS.echo.followUp.bonus);

  b = withHand(['cinder', 'echo']);
  b.act({ type: 'card', index: 0, target: 1 });
  assert.equal(b.player().struck, 1, 'a spell strikes');

  // A save from before Follow-up (no `struck`) restores with nothing struck.
  const data = withHand(['pressOn']).serialize();
  delete data.player.struck;
  const back = restoreBattle(data, SEED);
  assert.ok(back.ok, back.error);
  assert.equal(back.battle.player().struck, 0);
  data.player.struck = -1;
  assert.equal(restoreBattle(data, SEED).ok, false);
});

test('every Follow-up card is valid, and Follow-up is checked', () => {
  const follow = BATTLE_CARD_IDS.filter((id) => BATTLE_CARDS[id].followUp);
  assert.ok(follow.length >= 5);
  for (const id of follow) assert.deepEqual(validateBattleCard(BATTLE_CARDS[id]), [], id);
  const base = { id: 'x', name: 'X', about: 'x', cost: 1, rarity: 'common', block: 2 };
  assert.ok(validateBattleCard({ ...base, followUp: { bonus: 2 } }).some((p) => p.includes('goes with an attack')));
  assert.ok(validateBattleCard({ ...base, followUp: { heal: 2 } }).some((p) => p.includes('followUp must be')));
  assert.deepEqual(validateBattleCard({ ...base, followUp: { draw: 1 } }), []);
});

test('Exposed and off balance count once a card, on its first hit; Might counts on every hit', () => {
  const cut = BATTLE_CARDS.crossCut.attack;
  const each = damageOf(4 + cut.bonus, WOLF.defense);
  // A card that strikes twice on an Exposed wolf: the bonus once, not twice.
  let b = patched(withHand(['crossCut'], { player: { health: 99, maxHealth: 99 } }), (d) => { Object.assign(d.enemies[0], big('wolf'), { exposed: 1 }); });
  assert.equal(b.previewOn({ type: 'card', index: 0 }, 1).damage, cut.hits * each + EXPOSED_BONUS);
  let r = b.act({ type: 'card', index: 0, target: 1 });
  assert.deepEqual([r.events[0].damage, r.events[0].hits, r.events[0].exposed], [cut.hits * each + EXPOSED_BONUS, cut.hits, true]);
  // The same on a boar off balance.
  const open = ENEMY_TYPES.boar.pattern[0].open;
  b = withHand(['crossCut'], { enemies: [enemy('boar', 1, big('boar'))] });
  assert.equal(foe(b).intent.open, open);
  r = b.act({ type: 'card', index: 0, target: 1 });
  assert.equal(r.events[0].damage, cut.hits * damageOf(4 + cut.bonus, ENEMY_TYPES.boar.defense) + open - ENEMY_TYPES.boar.trait.block, 'less what its hide takes');
  // Might is your own strength: every hit.
  b = patched(withHand(['crossCut']), (d) => { Object.assign(d.enemies[0], big('wolf')); d.player.might = 2; });
  assert.equal(b.previewOn({ type: 'card', index: 0 }, 1).damage, cut.hits * damageOf(4 + 2 + cut.bonus, WOLF.defense));
});

test('a wisp draws in light behind a veil of block: it takes up its block as it channels', () => {
  const channel = ENEMY_TYPES.wisp.pattern[0];
  assert.deepEqual([channel.name, channel.block > 0], ['channel', true]);
  const b = battleWith({ player: { health: 99, maxHealth: 99 }, enemies: [enemy('wisp')] });
  assert.equal(foe(b).block, 0, 'nothing before it has channelled');
  let r = b.act({ type: 'endTurn' });
  assert.ok(r.events.some((e) => e.type === 'battleEnemyWait' && e.name === 'channel' && e.block === channel.block));
  assert.equal(foe(b).block, channel.block, 'through your next turn');
  r = b.act({ type: 'endTurn' });
  assert.equal(foe(b).block, ENEMY_TYPES.wisp.pattern[1].block, 'it does not stack: the old veil falls as it acts');
  assert.equal(foe(b).intent.name, 'blast');
  b.act({ type: 'endTurn' });
  assert.equal(foe(b).block, 0, 'and none as it blasts');
});

// ---------------------------------------------------------------- traits

test('every trait is well formed, and each beast that has one asks for a different plan', () => {
  const having = ENEMY_TYPE_IDS.filter((id) => ENEMY_TYPES[id].trait);
  assert.deepEqual(having.map((id) => ENEMY_TYPES[id].trait.id).sort(), ['brittle', 'provoked', 'scatter', 'thickHide']);
  for (const id of ENEMY_TYPE_IDS) assert.deepEqual(validateEnemyType(ENEMY_TYPES[id]), [], id);
  assert.ok(validateEnemyType({ ...ENEMY_TYPES.boar, trait: { id: 'nope', name: 'x', about: 'y' } }).some((p) => p.includes('trait')));
  // Its name is a chip on its plate, with what it does behind it.
  for (const id of having) {
    const t = ENEMY_TYPES[id].trait;
    assert.equal(battleText.enemyTags({ type: id })[0], t.name);
    assert.equal(battleText.tagNote(t.name), `${t.name}: ${t.about}`);
  }
});

test('Scatter: each card after the first that strikes a flock in a turn deals less', () => {
  const less = ENEMY_TYPES.crows.trait.less;
  let b = withHand(['slash', 'slash', 'slash'], { enemies: [enemy('crows', 1, big('crows'))] });
  const first = b.previewOn({ type: 'card', index: 0 }, 1).damage;
  let r = b.act({ type: 'card', index: 0, target: 1 });
  assert.deepEqual([r.events[0].damage, r.events[0].scattered], [first, undefined]);
  assert.equal(b.previewOn({ type: 'card', index: 0 }, 1).damage, first - less, 'the preview says so');
  r = b.act({ type: 'card', index: 0, target: 1 });
  assert.deepEqual([r.events[0].damage, r.events[0].scattered], [first - less, less]);
  assert.match(battleText.describeBattleEvent(r.events[0]), /scattered: 2 less a hit/);
  // A new turn: the flock has gathered again.
  b.act({ type: 'endTurn' });
  b = patched(b, (d) => { d.hand = ['slash']; d.player.energy = 3; d.enemies[0].block = 0; });
  assert.equal(b.act({ type: 'card', index: 0, target: 1 }).events[0].damage, first);
});

test('Thick hide: a spell, Bleed and a piercing blow go round it; it is saved with the fight', () => {
  const hide = ENEMY_TYPES.boar.trait.block;
  let b = patched(withHand(['spark', 'slash'], { enemies: [enemy('boar', 1, big('boar'))], player: { cards: {} } }), (d) => { d.player.energy = 9; });
  let r = b.act({ type: 'card', index: 0, target: 1 });
  assert.equal(r.events[0].hide, undefined, 'a spell goes round');
  // The spell was the first card to strike it this turn, so the blade after it meets no hide either.
  const saved = restoreBattle(JSON.parse(JSON.stringify(b.serialize())), b.seedNumber);
  assert.equal(saved.ok, true, saved.error);
  assert.equal(saved.battle.enemies()[0].struck, 1);
  r = saved.battle.act({ type: 'card', index: 0, target: 1 });
  assert.equal(r.events[0].hide, undefined);
  // What the blow doesn't use of the hide stays as block until its turn.
  b = patched(withHand(['slash'], { enemies: [enemy('boar', 1, big('boar'))] }), (d) => { d.player.attack = 0; });
  r = b.act({ type: 'card', index: 0, target: 1 });
  assert.equal(r.events[0].blocked + foe(b).block, hide);
  // A battle saved before traits (no `struck`) still loads.
  const old = JSON.parse(JSON.stringify(b.serialize()));
  for (const e of old.enemies) delete e.struck;
  assert.equal(restoreBattle(old, b.seedNumber).ok, true);
});

test('Provoked: block taken up while a bear shows an attack makes it hit harder; Brittle: a heavy hit breaks a skeleton', () => {
  let b = withHand(['brace', 'brace'], { enemies: [enemy('bear')] });
  // It roars first: blocking then provokes nothing.
  assert.equal(foe(b).intent.kind, 'roar');
  let r = b.act({ type: 'card', index: 0 });
  assert.ok(!r.events.some((e) => e.type === 'battleEnemyRoar'));
  b.act({ type: 'endTurn' });
  b = patched(b, (d) => { d.hand = ['brace', 'brace']; d.player.energy = 3; });
  assert.equal(foe(b).intent.kind, 'attack');
  const before = b.previewIntent(1).total;
  r = b.act({ type: 'card', index: 0 });
  const roar = r.events.find((e) => e.type === 'battleEnemyRoar');
  assert.deepEqual([roar.trait, roar.rage], ['provoked', ENEMY_TYPES.bear.trait.rage]);
  assert.equal(battleText.describeBattleEvent(roar), 'The bear is provoked: +1 attack');
  assert.equal(b.previewIntent(1).total, before + ENEMY_TYPES.bear.trait.rage, 'what it shows says so at once');

  // Brittle: under 10 a hit is as it is; at 10 or more, half as much again.
  const from = ENEMY_TYPES.skeleton.trait.from;
  const hit = (attack) => {
    const s = patched(withHand(['slash'], { enemies: [enemy('skeleton', 1, big('skeleton'))], player: { health: 99, maxHealth: 99 } }), (d) => { d.player.attack = attack; d.enemies[0].intent = { kind: 'wait' }; });
    return s.act({ type: 'card', index: 0, target: 1 }).events[0];
  };
  const light = hit(4);
  assert.ok(light.damage < from && !light.shattered);
  const heavy = hit(from + ENEMY_TYPES.skeleton.defense); // a Slash lands for `from` + its bonus
  const plain = damageOf(from + ENEMY_TYPES.skeleton.defense + BATTLE_CARDS.slash.attack.bonus, ENEMY_TYPES.skeleton.defense);
  assert.deepEqual([heavy.damage, heavy.shattered], [plain + Math.floor(plain / 2), true]);
});
