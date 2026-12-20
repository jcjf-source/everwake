/**
 * The battle rules (pure, seeded, saveable): the bar and the turn's two
 * cards, energy, block, statuses, pattern intents, relic rules, saves.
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
  BATTLE_CARDS, BATTLE_CARD_IDS, BAR, GLOW_START, GLOW_MAX, SKILL_GLOW_MIN, validateSkill, TECHNIQUE_IDS, TECHNIQUES_START, RARITIES, RARITY_WEIGHT, RARITY_TIERS, rarityWeight, cardAs, canHone, validateBattleCard, validateGearCards,
} from '../src/data/battleCards.js';
import {
  createBattle, restoreBattle, cloneBattle, battleDeckFor, battlePlayerFrom, runCardsFor, chargeBonusOf,
  BATTLE_HAND, BATTLE_ENERGY, BATTLE_SAVE_VERSION, CARD_LIMIT, KEEP, EXPOSED_BONUS, STAGGER_PENALTY, NO_RULES,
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
/** Rules for a test of something else that wants a long turn: the fight's first nine cards don't count towards the two. */
const LONG = rulesWith({ firstQuick: 9 });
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
/** A result without its Glow events: for the tests of something else. */
const plain = (r) => (r.ok ? { ...r, events: r.events.filter((e) => e.type !== 'battleGlow') } : r);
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
  assert.deepEqual(ITEMS.huntingKnife.battleCards, { slash: 3, lunge: 1 });
  assert.deepEqual(ITEMS.paddedJerkin.battleCards, { brace: 3, dodge: 1 });
  for (const id of ITEM_IDS) for (const n of Object.values(ITEMS[id].battleCards ?? {})) assert.ok(n <= 3, `${id}: the bar covers plain strikes and blocks, so no card comes four times`);
  const bad = (more) => validateBattleCard({ id: 'x', name: 'X', about: 'x.', cost: 1, rarity: 'common', ...more }).length > 0;
  assert.ok(bad({}), 'a card must do something');
  assert.ok(bad({ attack: { bonus: 0, reach: 2 } }), 'no reach: battles have no positions');
  assert.ok(bad({ step: 1, block: 1 }), 'no steps');
  assert.ok(bad({ block: 2, cost: 9 }), 'cost 0 to 3');
  assert.ok(bad({ bleed: 2 }), 'a status needs a target');
  assert.ok(bad({ block: 2, plus: { about: 'More.' } }), 'a plus must change something');
  // Quick: said on the card, and on its honed form; never a charged card.
  const quick = BATTLE_CARD_IDS.filter((id) => BATTLE_CARDS[id].quick);
  assert.deepEqual(quick.sort(), ['catchBreath', 'feint', 'flick', 'foresee', 'grit', 'momentum', 'readTheBeast', 'secondWind', 'stab', 'surge']);
  for (const id of quick) assert.ok(cardAs(id, true).quick && /Quick\.$/.test(cardAs(id, true).about), `${id}: honed, it is still quick`);
  assert.ok(bad({ block: 2, quick: true }), 'a quick card says so');
  assert.ok(bad({ block: 2, about: 'Block. Quick.' }), 'and no other does');
  assert.ok(!bad({ block: 2, about: 'Block. Quick.', quick: true }));
  assert.ok(bad({ block: 2, about: 'Block. Quick.', quick: true, charges: 1, tier: 1, craft: { wood: 1 } }), 'a charged card never counts');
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
  assert.deepEqual(battleDeckFor(p.inventory), { slash: 3, lunge: 1, brace: 3, dodge: 1 }, 'the starting kit: 8 cards');
  assert.deepEqual(battleDeckFor(createInventory()), {}, 'bare hands: basic actions only');
  const bp = battlePlayerFrom(p);
  assert.deepEqual([bp.attack, bp.defense, bp.health, bp.pack], [playerStats(p).attack, playerStats(p).defense, 24, { healingPotion: 1 }]);
  assert.equal(bp.pack.rations, undefined, 'rations are eaten on the road, not in a fight');
  assert.deepEqual(bp.honed, []);
  assert.equal(bp.weapon, 'huntingKnife', 'the weapon in hand names the Attack');
  assert.equal(battlePlayerFrom({ ...p, inventory: createInventory() }).weapon, null, 'bare hands');
  // The run deck: techniques added, gear cards cut, honed cards named.
  p.deck = { techniques: ['rend', 'rend', 'flick'], honed: ['slash'], cut: { brace: 1, cleave: 2 } };
  assert.deepEqual(runCardsFor(p), { slash: 3, lunge: 1, brace: 2, dodge: 1, rend: 2, flick: 1 }, 'a cut of gear not worn cuts nothing');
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
  assert.deepEqual(kinds('husk'), ['ward', 'attack', 'hammer']);
  assert.deepEqual(kinds('bear'), ['roar', 'attack', 'attack']);
});

// ---------------------------------------------------------------- a turn

test('a turn: energy pays for two cards, then the enemies act and a new hand is drawn', () => {
  const b = battleWith({ player: { cards: { slash: 4, lunge: 1, brace: 4, dodge: 1 } } });
  assert.deepEqual([b.hand().length, b.player().energy, b.turn()], [BATTLE_HAND, BATTLE_ENERGY, 1]);
  assert.equal(BATTLE_HAND, 4);
  assert.equal(b.drawCount(), 10 - BATTLE_HAND);
  // Playing a card costs its energy and the enemies don't act.
  const first = b.options().find((a) => a.type === 'card');
  const r = b.act(first);
  assert.equal(r.ok, true);
  assert.ok(!types(r).includes('battleEnemyAttack') && !types(r).includes('battleTurn'));
  assert.deepEqual([b.player().energy, b.hand().length, b.turn(), b.player().health], [BATTLE_ENERGY - 1, BATTLE_HAND - 1, 1, 24]);
  // Two cards played: a third is refused, with energy to spare; the bar is still there, and End turn always is.
  b.act(b.options().find((a) => a.type === 'card'));
  assert.equal(b.player().energy, BATTLE_ENERGY - 2);
  assert.ok(!b.options().some((a) => a.type === 'card'));
  assert.equal(b.check({ type: 'card', index: 0, target: 1 }).reason, 'cardLimit');
  assert.ok(b.options().some((a) => a.type === 'attack') && b.options().some((a) => a.type === 'guard'));
  // Out of energy: a card is refused for that.
  const dear = withHand(['holdFast', 'holdFast']);
  dear.act({ type: 'card', index: 0 });
  assert.equal(dear.check({ type: 'card', index: 0 }).reason, 'noEnergy');
  const end = b.act({ type: 'endTurn' });
  assert.ok(types(end).includes('battleEnemyAttack') || types(end).includes('battleEnemyDefend'));
  assert.equal(end.events.at(-1).type, 'battleTurn');
  assert.deepEqual([b.turn(), b.player().energy, b.hand().length, b.player().block], [2, BATTLE_ENERGY, BATTLE_HAND, 0]);
  // The deck is 10: two hands leave two cards to draw, and the third reshuffles the discard.
  b.act({ type: 'endTurn' });
  assert.equal(b.hand().length, BATTLE_HAND, 'a reshuffle keeps the hand full');
  assert.equal(b.check({ type: 'step', to: hex(3, 4) }).reason, 'unknownAction', 'there is no stepping');
});

test('a battle is deterministic from its seed', () => {
  const make = () => battleWith({ player: { cards: { slash: 4, lunge: 1, brace: 4, dodge: 1, rend: 1 } }, enemies: [wolf(1), enemy('boar', 2)] });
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

  // Cleave: the enemy aimed at, +2, then every other, −1.
  b = withHand(['cleave'], { enemies: [wolf(1), wolf(2), wolf(3)] });
  assert.equal(b.check({ type: 'card', index: 0 }).reason, 'noTarget');
  r = b.act({ type: 'card', index: 0, target: 2 });
  assert.deepEqual(r.events.filter((e) => e.type === 'battleStrike').map((e) => [e.id, e.sum.power]), [[2, 4 + 2], [1, 4 - 1], [3, 4 - 1]]);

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

  // Dodge: the first attack misses altogether; the second lands.
  b = withHand(['dodge'], { enemies: [wolf(1), wolf(2)] });
  b.act({ type: 'card', index: 0 });
  const s = plain(b.act({ type: 'endTurn' }));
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
  r = plain(b.act({ type: 'endTurn' }));
  assert.deepEqual(r.events[0], { type: 'battleBleed', id: 1, enemy: 'wolf', damage: 3, health: after - 3, maxHealth: WOLF.health });
  assert.equal(foe(b).bleed, 2);
  b.act({ type: 'endTurn' });
  assert.deepEqual([foe(b).health, foe(b).bleed], [after - 5, 1]);

  // Bleed can finish an enemy at the start of its turn: it never acts, and the fight is won.
  b = patched(withHand([]), (d) => { d.enemies[0].health = 2; d.enemies[0].bleed = 4; });
  r = plain(b.act({ type: 'endTurn' }));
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

test('the bar: Attack or Guard, one of them a turn, free; Use item costs 1 energy', () => {
  const b = battleWith({ player: { health: 10, pack: { healingPotion: 1 } }, enemies: [wolf(1), wolf(2)] });
  assert.deepEqual(b.hand(), [], 'no cards at all');
  assert.deepEqual([...new Set(b.options().map((a) => a.type))].sort(), ['attack', 'endTurn', 'flee', 'guard', 'use']);
  assert.deepEqual(b.options().filter((a) => a.type === 'attack' || a.type === 'guard' || a.type === 'endTurn'),
    [{ type: 'attack', target: 1 }, { type: 'attack', target: 2 }, { type: 'guard' }, { type: 'endTurn' }], 'the bar, and one plain End turn');
  assert.equal(b.check({ type: 'attack', target: 99 }).reason, 'noTarget');
  assert.equal(b.check({ type: 'attack' }).reason, 'noTarget');
  assert.equal(b.check({ type: 'guard', target: 1 }).reason, 'badAction');
  assert.equal(b.check({ type: 'strike', target: 1 }).reason, 'unknownAction', 'the basic Strike is gone');
  const r = b.act({ type: 'attack', target: 2 });
  assert.equal(r.events[0].damage, damageOf(4 + BAR.attack.bonus, WOLF.defense), 'a plain strike');
  assert.deepEqual([r.events[0].type, r.events[0].card, r.events[0].bar, r.events[0].verb], ['battleStrike', null, 'attack', 'Punch']);
  assert.deepEqual([b.player().energy, b.player().attacked, b.player().guarded, b.player().played], [BATTLE_ENERGY, true, false, 0], 'free, and not a card');
  // Once a turn, between the two.
  assert.equal(b.check({ type: 'attack', target: 1 }).reason, 'barUsed');
  assert.equal(b.check({ type: 'guard' }).reason, 'barUsed');
  assert.equal(b.act({ type: 'guard' }).ok, false);
  assert.ok(!b.options().some((a) => a.type === 'attack' || a.type === 'guard'));
  assert.equal(b.turnState().bar, 'attack');
  const u = b.act({ type: 'use', item: 'healingPotion' });
  assert.equal(u.events[0].healed, ITEMS.healingPotion.heal);
  assert.equal(b.player().energy, BATTLE_ENERGY - 1);
  // A new turn, the bar again: Guard this time, and then no Attack.
  b.act({ type: 'endTurn' });
  assert.deepEqual([b.player().attacked, b.turnState().bar], [false, null]);
  const g = plain(b.act({ type: 'guard' }));
  assert.deepEqual(g.events, [{ type: 'battleBlock', card: null, bar: 'guard', verb: 'Guard', block: BAR.guard.block, total: BAR.guard.block }]);
  assert.equal(b.check({ type: 'attack', target: 1 }).reason, 'barUsed');
  // The Attack is named by the weapon in hand, and told by that name.
  const armed = battleWith({ player: { weapon: 'hatchet' } });
  assert.equal(armed.turnState().verb, 'Chop');
  const chop = armed.act({ type: 'attack', target: 1 }).events[0];
  assert.equal(chop.verb, 'Chop');
  assert.match(battleText.describeBattleEvent(chop), /^Chop: the wolf takes /);
  assert.equal(battleText.describeBattleEvent(g.events[0]), `Guard: ${BAR.guard.block} block (${BAR.guard.block} now)`);
  assert.throws(() => battleWith({ player: { weapon: 'buckler' } }), /weapon/);
  assert.equal(b.check({ type: 'use', item: 'healingPotion' }).reason, 'noItem');
  assert.deepEqual(b.used(), { healingPotion: 1 });
  // Food and herbs never come into a fight.
  assert.throws(() => battleWith({ player: { pack: { food: 1 } } }), /heals in a fight/);
  assert.throws(() => battleWith({ player: { pack: { herbs: 1 } } }), /heals in a fight/);
});

test('fleeing: the enemies act first, then you are away; a Weeping Stone forbids it', () => {
  const b = battleWith();
  const r = plain(b.act({ type: 'flee' }));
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
  let b = withHand(['slash', 'slash', 'brace'], { enemies: [enemy('skeleton')], rules: LONG });
  assert.equal(foe(b).intent.kind, 'counter');
  assert.deepEqual(b.previewCounter(1), { each: back, taken: back });
  assert.equal(b.previewIntent(1), null, 'a counter is not an attack on its way');
  let r = plain(b.act({ type: 'card', index: 0, target: 1 }));
  assert.deepEqual(types(r), ['battleStrike', 'battleEnemyAttack']);
  assert.deepEqual([r.events[1].counter, r.events[1].name, r.events[1].damage], [true, 'parry', back]);
  assert.equal(b.player().health, 24 - back);
  // Block first, and the answer lands on it: the order of play matters.
  b.act({ type: 'card', index: 1 });
  r = b.act({ type: 'card', index: 0, target: 1 });
  assert.deepEqual([r.events[1].damage, r.events[1].blocked], [0, back]);
  assert.equal(b.player().health, 24 - back);
  // The bar's Attack is answered too; at the enemies' turn the stance just ends.
  r = plain(b.act({ type: 'attack', target: 1 }));
  assert.deepEqual([types(r), r.events[0].bar, r.events[1].counter], [['battleStrike', 'battleEnemyAttack'], 'attack', true]);
  r = b.act({ type: 'endTurn' });
  assert.ok(!r.events.some((e) => e.type === 'battleEnemyAttack'), 'it does nothing more at the end of the turn');
  assert.equal(foe(b).intent.kind, 'attack');

  // A blow that fells it is not answered; nor is Bleed; a dodge makes the answer miss.
  b = withHand(['slash'], { enemies: [enemy('skeleton', 1, { health: 2 })] });
  assert.deepEqual(types(b.act({ type: 'card', index: 0, target: 1 })), ['battleStrike', 'battleEnemyDown', 'battleWon']);
  b = withHand(['dodge', 'slash'], { enemies: [enemy('skeleton')] });
  b.act({ type: 'card', index: 0 });
  r = b.act({ type: 'card', index: 0, target: 1 });
  assert.equal(r.events[1].type, 'battleEnemyMissed');
  // Cleave is answered by each countering enemy it leaves standing, once: one of the others it strikes, too.
  b = withHand(['cleave'], { enemies: [enemy('skeleton', 1), wolf(2)] });
  r = b.act({ type: 'card', index: 0, target: 2 });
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

test('cloneBattle: a copy that saves as the battle does, plays on as it would, and leaves it alone', () => {
  const b = battleWith({ player: { cards: { slash: 3, brace: 2, rend: 1 }, weapon: 'shortSword', pack: { healingPotion: 1 } }, enemies: [wolf(1), enemy('skeleton', 2)], rules: rulesWith({ firstQuick: 1, guardPlus: 1 }) });
  b.act({ type: 'attack', target: 1 });
  const before = JSON.stringify(b.serialize());
  const twin = cloneBattle(b);
  // The same battle as restoreBattle would build, in a fraction of the time.
  assert.equal(JSON.stringify(twin.serialize()), before);
  assert.equal(JSON.stringify(restoreBattle(b.serialize(), SEED).battle.serialize()), before);
  assert.equal(twin.seedNumber, b.seedNumber);
  // Played on, it goes as the battle would, and the battle doesn't move.
  const line = (x) => { const out = []; for (let i = 0; i < 40 && !x.outcome(); i++) { const a = x.options().find((o) => o.type === 'card') ?? { type: 'endTurn' }; out.push(x.act(a).events.map((e) => e.type).join()); } return out; };
  const played = line(twin);
  assert.equal(JSON.stringify(b.serialize()), before, 'the original is untouched');
  assert.deepEqual(line(cloneBattle(b)), played, 'a second copy plays the same');
  assert.deepEqual(line(b), played, 'and so does the battle itself');
});

test('previewTurn adds up what is coming, past the block and dodge you hold', () => {
  // Two wolves: the first bites now, the second is a step on (its lunge, 1 harder).
  let b = withHand(['brace', 'dodge', 'brace'], { enemies: [wolf(1), wolf(2)] });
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
  let b = withHand(['spark', 'attune', 'spark', 'thrust', 'slash'], { enemies: [enemy('skeleton')], player: { cards: {} }, rules: LONG });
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
  let b = withHand(['stoneSign', 'warCry', 'catchBreath', 'plantFeet'], { player: { cards: { slash: 6 } }, rules: LONG });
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
  assert.deepEqual(seen.map((s) => s.dealt), [0, damageOf(boar.attack + CHARGE_BONUS, 1), damageOf(boar.attack, 1), 0]);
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
  let r = plain(b.act({ type: 'endTurn' }));
  assert.deepEqual([r.events[0].damage, r.events[0].bleed, b.player().bleed], [0, undefined, 0], 'blocked: no bleed');
  r = plain(b.act({ type: 'endTurn' }));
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
  const ward = ENEMY_TYPES.husk.pattern[0].block;
  assert.deepEqual([foe(b, 1).block, foe(b, 2).block], [ward, ward]);
  assert.equal(b.previewOn({ type: 'attack', target: 2 }, 2).blocked, Math.min(ward, damageOf(4, WOLF.defense) + WOLF.pattern[2].open), 'the wolf is circling: the ward soaks the harder blow');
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
  const cards = { slash: 4, lunge: 1, brace: 4, dodge: 1 };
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
  // A spell is not a strike: the fang passes it by, and still waits for the first card that strikes.
  b = withHand(['spark', 'slash'], { rules: rulesWith({ twinStrike: true }), enemies: [wolf(1, big('wolf'))] });
  r = b.act({ type: 'card', index: 0, target: 1 });
  assert.equal(r.events.filter((e) => e.type === 'battleStrike').length, 1, 'a spell lands once');
  assert.equal(b.player().twinUsed, false, 'and leaves the fang');
  r = b.act({ type: 'card', index: 0, target: 1 });
  assert.equal(r.events.filter((e) => e.type === 'battleStrike').length, 2, 'for the first strike');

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
  const b = battleWith({ player: { cards: { slash: 4, lunge: 1, brace: 4, dodge: 1, rend: 1, riposte: 1, surge: 1 }, honed: ['brace'], pack: { healingPotion: 2 } }, enemies: [wolf(1), enemy('boar', 2)] });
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
    // The bar and the turn's cards.
    [{ ...good, player: { ...good.player, attacked: 1 } }, /attacked/],
    [{ ...good, player: { ...good.player, guarded: undefined } }, /guarded/],
    [{ ...good, player: { ...good.player, played: -1 } }, /played/],
    [{ ...good, player: { ...good.player, firstUsed: 1 } }, /firstUsed/],
    [{ ...good, player: { ...good.player, weapon: 'buckler' } }, /weapon/],
    [{ ...good, player: { ...good.player, weapon: undefined } }, /weapon/],
    [{ ...good, version: BATTLE_SAVE_VERSION - 1 }, /version/],
    // The lantern.
    [{ ...good, player: { ...good.player, glow: GLOW_MAX + 1 } }, /glow/],
    [{ ...good, player: { ...good.player, glow: undefined } }, /glow/],
    [{ ...good, player: { ...good.player, dimmed: 0 } }, /dimmed/],
    [{ ...good, player: { ...good.player, skilled: undefined } }, /skilled/],
    [{ ...good, player: { ...good.player, skilled: true } }, /no weapon/],
    // A pouch card is played from the belt: never in a pile.
    [{ ...good, charged: [{ id: 'whirlwind', charges: 2 }], hand: [0] }, /pouch card/],
    [{ ...good, charged: [{ id: 'whirlwind', charges: 2 }], discard: [0] }, /pouch card/],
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
  const all = Object.fromEntries([...TECHNIQUE_IDS, 'slash', 'brace', 'lunge', 'cleave', 'holdFast', 'dodge'].map((id) => [id, 1]));
  for (let n = 0; n < 40; n++) {
    const enemies = Array.from({ length: rng.int(1, 3) }, (_, i) => enemy(kinds[rng.int(0, kinds.length - 1)], i + 1));
    const b = createBattle({
      seedNumber: n, origin: O, enemies,
      player: you({
        health: 60, maxHealth: 60, cards: all, honed: n % 2 ? ['slash', 'rend', 'flurry'] : [], pack: { healingPotion: 1 }, pouch: [{ id: 'whirlwind', charges: 2 }],
        weapon: [null, 'huntingKnife', 'shortSword', 'hatchet', 'spear', 'ashStaff'][n % 6],
      }),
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
      assert.ok(p.glow >= 0 && p.glow <= GLOW_MAX);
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
  const tough = (d) => { Object.assign(d.enemies[0], big('wolf')); d.player.health = 99; d.player.maxHealth = 99; d.player.energy = 9; d.rules.firstQuick = 9; };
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

  // The bar's Attack starts a chain too, for nothing; Momentum's follow-up gives energy.
  b = withHand(['momentum']);
  assert.equal(b.previewOn({ type: 'card', index: 0 }, 1).damage, damageOf(4 + BATTLE_CARDS.momentum.attack.bonus, WOLF.defense));
  b.act({ type: 'attack', target: 1 });
  assert.equal(b.player().struck, 1);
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
  // A free Attack sets a Follow-up up, so the bonuses are smaller than they were.
  assert.deepEqual(['pressOn', 'echo', 'killingRhythm'].map((id) => [BATTLE_CARDS[id].followUp.bonus, cardAs(id, true).followUp.bonus]), [[2, 3], [3, 4], [3, 4]]);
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

// ---------------------------------------------------------------- the bar, two cards, keeping

test('two cards a turn: a third is refused; quick cards, the first of firstQuick and pouch cards are not counted', () => {
  let b = withHand(['slash', 'brace', 'slash', 'flick', 'surge'], { player: { pouch: [{ id: 'throwingAxe', charges: 2 }] }, enemies: [wolf(1, big('wolf'))] });
  assert.deepEqual(b.turnState(), {
    bar: null, verb: 'Punch', guard: BAR.guard.block, both: false, attacked: false, guarded: false, skilled: false,
    attackOpen: true, guardOpen: true, skillOpen: true, links: { free: false, edge: false, brace: false, wick: false, parry: false, spare: false },
    skill: null, glow: GLOW_START, glowMax: GLOW_MAX, dimmed: false, played: 0, limit: CARD_LIMIT, free: 0, keep: KEEP,
  });
  assert.deepEqual([CARD_LIMIT, KEEP], [2, 1]);
  assert.deepEqual(b.handCards().map((c) => [c.quick, c.counts]), [[false, true], [false, true], [false, true], [true, false], [true, false]]);
  b.act({ type: 'card', index: 0, target: 1 });
  b.act({ type: 'card', index: 0 });
  assert.equal(b.player().played, 2);
  assert.deepEqual(b.check({ type: 'card', index: 0, target: 1 }), { ok: false, reason: 'cardLimit' });
  assert.equal(b.act({ type: 'card', index: 0, target: 1 }).ok, false);
  assert.ok(!b.options().some((a) => a.type === 'card' && a.index === 0));
  // Quick cards still play, and count for nothing; so does a pouch card, and the bar.
  assert.ok(b.act({ type: 'card', index: 1, target: 1 }).ok, 'Flick');
  assert.ok(b.act({ type: 'card', index: 1 }).ok, 'Surge');
  assert.ok(b.act({ type: 'pouch', index: 0, target: 1 }).ok, 'a Throwing Axe from the belt');
  assert.ok(b.act({ type: 'attack', target: 1 }).ok);
  assert.deepEqual([b.player().played, b.hand()], [2, ['slash']]);
  b.act({ type: 'endTurn' });
  assert.equal(b.player().played, 0, 'a new turn, two more');

  // firstQuick: the fight's first card that would have counted doesn't. Once, not once a turn.
  b = withHand(['slash', 'slash', 'slash', 'slash'], { rules: rulesWith({ firstQuick: 1 }), enemies: [wolf(1, big('wolf'))] });
  assert.equal(b.turnState().free, 1);
  for (let i = 0; i < 3; i++) assert.ok(b.act({ type: 'card', index: 0, target: 1 }).ok);
  assert.deepEqual([b.player().played, b.player().firstUsed, b.turnState().free], [2, 1, 0]);
  assert.equal(b.check({ type: 'card', index: 0, target: 1 }).reason, 'cardLimit', 'the limit is said before the energy');
  b.act({ type: 'endTurn' });
  b.act({ type: 'card', index: 0, target: 1 });
  b.act({ type: 'card', index: 0, target: 1 });
  assert.equal(b.check({ type: 'card', index: 0, target: 1 }).reason, 'cardLimit');
  // A quick card doesn't use it up.
  b = withHand(['flick', 'slash', 'slash', 'slash'], { rules: rulesWith({ firstQuick: 1 }), enemies: [wolf(1, big('wolf'))] });
  for (let i = 0; i < 4; i++) assert.ok(b.act({ type: 'card', index: 0, target: 1 }).ok);
  assert.deepEqual([b.player().played, b.player().firstUsed], [2, 1]);

  // A Twin Fang passes the bar by: the first card still strikes twice.
  b = withHand(['slash'], { rules: rulesWith({ twinStrike: true }), enemies: [wolf(1, big('wolf'))] });
  assert.equal(b.act({ type: 'attack', target: 1 }).events.filter((e) => e.type === 'battleStrike').length, 1);
  assert.equal(b.act({ type: 'card', index: 0, target: 1 }).events.filter((e) => e.type === 'battleStrike').length, 2);
});

test('End turn keeps one unplayed card in place of a draw; a Retain card stays besides', () => {
  const start = () => patched(withHand(['slash', 'brace', 'riposte', 'lunge']), (d) => { d.draw = new Array(8).fill('dodge'); });
  let b = start();
  assert.equal(b.check({ type: 'endTurn', keep: [2] }).reason, 'noCard', 'a Retain card stays anyway');
  assert.equal(b.check({ type: 'endTurn', keep: [9] }).reason, 'noCard');
  assert.equal(b.check({ type: 'endTurn', keep: ['1'] }).reason, 'noCard');
  assert.equal(b.check({ type: 'endTurn', keep: [0, 1] }).reason, 'keepLimit');
  assert.equal(b.check({ type: 'endTurn', keep: [0, 0] }).reason, 'badAction');
  assert.equal(b.check({ type: 'endTurn', keep: 0 }).reason, 'badAction');
  assert.equal(b.check({ type: 'flee', keep: [0] }).reason, 'badAction', 'only End turn keeps');
  assert.ok(b.check({ type: 'endTurn', keep: [] }).ok);
  assert.deepEqual(b.options().filter((a) => a.type === 'endTurn'), [{ type: 'endTurn' }], 'what to keep is the caller’s to add');
  const shown = b.preview({ type: 'endTurn', keep: [1] });
  const r = b.act({ type: 'endTurn', keep: [1] });
  assert.deepEqual(r.events.filter((e) => e.type === 'battleKeptCard'), [{ type: 'battleKeptCard', card: 'brace' }]);
  assert.deepEqual(b.hand(), ['brace', 'riposte', 'dodge', 'dodge', 'dodge'], 'the kept card is one of the four; Riposte is extra');
  assert.deepEqual([b.discardCount(), b.drawCount()], [2, 5]);
  assert.equal(shown.coming.total, 24 - b.player().health, 'and the preview of it is the turn’s end');
  // With nothing kept: the Retain card, and a full hand drawn.
  b = start();
  assert.ok(!types(b.act({ type: 'endTurn' })).includes('battleKeptCard'));
  assert.deepEqual(b.hand(), ['riposte', 'dodge', 'dodge', 'dodge', 'dodge']);
  // A card played is not there to keep: the index is of the hand as it stands.
  b = start();
  b.act({ type: 'card', index: 1 });
  assert.equal(b.act({ type: 'endTurn', keep: [0] }).events.find((e) => e.type === 'battleKeptCard').card, 'slash');
});

test('Guard: 4 block and what the rules add, at least 1; it provokes like a block card', () => {
  assert.equal(BAR.guard.block, 4);
  let b = battleWith({ rules: rulesWith({ guardPlus: 2, blockPlus: 1 }) });
  assert.equal(b.turnState().guard, BAR.guard.block + 3);
  assert.equal(b.preview({ type: 'guard' }).you.gained.block, BAR.guard.block + 3, 'shown as given');
  assert.equal(b.act({ type: 'guard' }).events[0].block, BAR.guard.block + 3);
  assert.equal(b.player().block, BAR.guard.block + 3);
  b = battleWith({ rules: rulesWith({ blockLess: 9 }) });
  assert.equal(b.act({ type: 'guard' }).events[0].block, 1);
  // guardPlus is Guard's alone: a block card gets none of it.
  b = withHand(['brace'], { rules: rulesWith({ guardPlus: 2 }) });
  assert.equal(b.act({ type: 'card', index: 0 }).events[0].block, BR);
  assert.deepEqual([ITEMS.buckler.rules.guardPlus, ITEMS.ringMail.rules.guardPlus], [2, 1]);
  // A bear showing an attack is provoked by it.
  b = battleWith({ player: { health: 99, maxHealth: 99 }, enemies: [enemy('bear')] });
  assert.ok(!types(b.act({ type: 'guard' })).includes('battleEnemyRoar'), 'not while it only roars');
  b.act({ type: 'endTurn' });
  assert.equal(foe(b).intent.kind, 'attack');
  const roar = b.act({ type: 'guard' }).events.find((e) => e.type === 'battleEnemyRoar');
  assert.deepEqual([roar.trait, roar.card, roar.bar, roar.rage], ['provoked', null, 'guard', ENEMY_TYPES.bear.trait.rage]);
});

test('a save in the middle of a turn keeps the bar used, the cards counted and the weapon in hand', () => {
  const b = withHand(['slash', 'brace', 'slash'], { player: { weapon: 'hatchet' }, rules: rulesWith({ firstQuick: 1 }), enemies: [wolf(1, big('wolf'))] });
  b.act({ type: 'attack', target: 1 });
  b.act({ type: 'card', index: 0, target: 1 });
  b.act({ type: 'card', index: 0 });
  const saved = JSON.parse(JSON.stringify(b.serialize()));
  assert.equal(saved.version, BATTLE_SAVE_VERSION);
  const { attacked, guarded, played, firstUsed, weapon } = saved.player;
  assert.deepEqual({ attacked, guarded, played, firstUsed, weapon }, { attacked: true, guarded: false, played: 1, firstUsed: 1, weapon: 'hatchet' });
  const back = restoreBattle(saved, SEED);
  assert.ok(back.ok, back.error);
  const c = back.battle;
  assert.deepEqual(c.serialize(), saved);
  assert.equal(c.check({ type: 'guard' }).reason, 'barUsed');
  assert.deepEqual(c.turnState(), b.turnState());
  assert.deepEqual(c.act({ type: 'card', index: 0, target: 1 }), b.act({ type: 'card', index: 0, target: 1 }));
  assert.equal(c.player().played, 2);
  assert.deepEqual(c.act({ type: 'endTurn' }), b.act({ type: 'endTurn' }));
  assert.equal(c.act({ type: 'attack', target: 1 }).events[0].verb, 'Chop', 'the weapon came back with it');
});

// ---------------------------------------------------------------- Glow and the weapons' skills

/** The Glow events of a result: `[change, total, why]` each. */
const glowOf = (r) => r.events.filter((e) => e.type === 'battleGlow').map((e) => [e.change, e.total, e.why]);
/** The rolled weapons (the Emberblade, a legendary, has its own test). */
const WEAPONS = ITEM_IDS.filter((id) => ITEMS[id].kind === 'weapon' && !ITEMS[id].legendary);

test('Glow: 1 for Attack, for Guard and for energy left at End turn, 5 at most', () => {
  assert.deepEqual([GLOW_START, GLOW_MAX, SKILL_GLOW_MIN], [2, 5, 2]);
  // A boar gathers itself on the first turn, so nothing lands yet.
  const b = battleWith({ player: { health: 99, maxHealth: 99 }, enemies: [enemy('boar', 1, big('boar'))] });
  assert.deepEqual([b.player().glow, b.turnState().glow, b.turnState().glowMax], [GLOW_START, GLOW_START, GLOW_MAX]);
  assert.deepEqual(glowOf(b.act({ type: 'attack', target: 1 })), [[1, 3, 'attack']]);
  const end = b.act({ type: 'endTurn' });
  assert.deepEqual(glowOf(end), [[1, 4, 'energy']], 'energy was left');
  assert.equal(battleText.describeBattleEvent(end.events[0]), 'Energy left over: Glow +1 (4 of 5)');
  assert.deepEqual(glowOf(b.act({ type: 'guard' })), [[1, 5, 'guard']]);
  // Full: the turn's end adds nothing, and the charge that gets past the guard takes 1.
  assert.deepEqual(glowOf(b.act({ type: 'endTurn' })), [[-1, 4, 'hit']]);
  assert.equal(b.player().glow, 4, 'it carries over turns');
  // With no energy left, End turn gives none; a card is no bar action and gives none.
  const spent = patched(withHand(['brace'], { enemies: [enemy('boar', 1)] }), (d) => { d.player.energy = 1; });
  assert.deepEqual(glowOf(spent.act({ type: 'card', index: 0 })), []);
  assert.deepEqual(glowOf(spent.act({ type: 'endTurn' })), []);
  assert.equal(spent.player().glow, GLOW_START);
});

test('Glow: the first blow of a round to reach your health takes 1, a counter included, and dims the lantern even at 0', () => {
  // The turn's end gives its Glow before the enemies act: 2, then 3, then the bite.
  let b = battleWith({ enemies: [wolf(1), wolf(2)] });
  let r = b.act({ type: 'endTurn' });
  assert.deepEqual(glowOf(r), [[1, 3, 'energy'], [-1, 2, 'hit']], 'two wolves bite, and one of them takes Glow');
  assert.ok(types(r).indexOf('battleGlow') < types(r).indexOf('battleEnemyAttack'), 'the gain lands before the hit');
  assert.equal(b.player().dimmed, false, 'a new turn, a new round');

  // A blow that block soaks whole takes nothing.
  b = withHand(['brace']);
  b.act({ type: 'guard' });
  b.act({ type: 'card', index: 0 });
  r = b.act({ type: 'endTurn' });
  assert.deepEqual([r.events.find((e) => e.type === 'battleEnemyAttack').damage, glowOf(r)], [0, [[1, 4, 'energy']]]);

  // A parry's answer on your own turn is that round's blow: the wolf's bite later takes no more.
  b = battleWith({ player: { health: 99, maxHealth: 99 }, enemies: [enemy('skeleton', 1), wolf(2)] });
  assert.deepEqual(glowOf(b.act({ type: 'attack', target: 1 })), [[1, 3, 'attack'], [-1, 2, 'hit']]);
  assert.deepEqual([b.player().dimmed, b.turnState().dimmed], [true, true]);
  r = b.act({ type: 'endTurn' });
  assert.ok(r.events.some((e) => e.type === 'battleEnemyAttack' && e.damage > 0), 'the wolf bit');
  assert.deepEqual(glowOf(r), [[1, 3, 'energy']]);

  // At 0 Glow the answer still dims it: Glow gained afterwards is safe for the round.
  b = patched(withHand(['slash'], { player: { health: 99, maxHealth: 99 }, enemies: [enemy('skeleton', 1), wolf(2)] }), (d) => { d.player.glow = 0; });
  r = b.act({ type: 'card', index: 0, target: 1 });
  assert.deepEqual([r.events.some((e) => e.type === 'battleEnemyAttack' && e.counter && e.damage > 0), glowOf(r), b.player().dimmed], [true, [], true]);
  assert.deepEqual(glowOf(b.act({ type: 'endTurn' })), [[1, 1, 'energy']]);
  assert.equal(b.player().glow, 1);

  // Your own bleeding, and a card's price in health, are no blow.
  b = withHand(['grit'], { enemies: [enemy('boar', 1)], rules: rulesWith({ startBleed: 3 }) });
  assert.deepEqual(glowOf(b.act({ type: 'card', index: 0 })), []);
  r = b.act({ type: 'endTurn' });
  assert.ok(r.events.some((e) => e.type === 'battleBleed' && e.player));
  assert.deepEqual([glowOf(r), b.player().dimmed], [[[1, 3, 'energy']], false]);
});

test('every weapon has a skill: a gear card outside its deck that doesn’t exhaust, for 2 Glow or more', () => {
  for (const id of WEAPONS) assert.deepEqual(validateSkill(ITEMS[id]), [], id);
  assert.deepEqual(Object.fromEntries(WEAPONS.map((id) => [id, [ITEMS[id].skill.card, ITEMS[id].skill.glow]])),
    {
      huntingKnife: ['doubleCut', 2], shortSword: ['cleave', 2], hatchet: ['fell', 3], spear: ['setSpear', 2], ashStaff: ['ashbolt', 2],
      maul: ['ringBell', 4], pitchHook: ['douse', 4], duellingBlade: ['throughGap', 2], quarterstaff: ['turningStaff', 2],
      sickle: ['harvest', 3], bloodletter: ['drinkDeep', 4], wardensRod: ['stillWord', 3], javelins: ['volley', 2],
    });
  assert.deepEqual(WEAPONS.map((id) => ITEMS[id].battleCards),
    [{ slash: 3, lunge: 1 }, { slash: 3, lunge: 1 }, { hack: 3 }, { thrust: 3 }, { spark: 3, lunge: 2, attune: 1 },
      { bash: 2 }, { brand: 1, hack: 2 }, { slash: 2, probe: 2 }, { lunge: 3, bash: 1 },
      { hack: 2, slash: 1 }, { stab: 2, letBlood: 1 }, { veil: 2, stillingSign: 1, attune: 1 }, { stab: 3 }], 'the cards left in each deck');
  // Six of the fourteen weapons are the wardens' craft: their skill or their deck holds magic.
  const magic = (id) => [ITEMS[id].skill.card, ...Object.keys(ITEMS[id].battleCards)].some((c) => BATTLE_CARDS[c].school === 'magic' || BATTLE_CARDS[c].attack?.spell);
  assert.deepEqual(ITEM_IDS.filter((id) => ITEMS[id].kind === 'weapon' && (magic(id) || ITEMS[id].rules?.spellAttack)),
    ['ashStaff', 'duellingBlade', 'sickle', 'bloodletter', 'wardensRod', 'emberblade']);
  assert.equal(BATTLE_CARDS.chop, undefined, 'Chop is the hatchet’s Attack now; its card is Fell');
  assert.deepEqual([ITEMS.emberblade.verb, ITEMS.emberblade.attack, ITEMS.emberblade.skill, ITEMS.emberblade.battleCards],
    ['Sear', 3, { card: 'fell', glow: 3 }, { slash: 1, spark: 2, brand: 1 }], 'the Emberblade');
  assert.deepEqual(validateSkill(ITEMS.emberblade), []);
  assert.deepEqual([BATTLE_CARDS.cleave.attack, BATTLE_CARDS.doubleCut.attack, BATTLE_CARDS.ashbolt.attack], [{ bonus: 2, others: -1 }, { bonus: 0, hits: 2 }, { bonus: 6, spell: true }]);
  const bad = (skill, battleCards = { slash: 3 }) => validateSkill({ id: 'x', battleCards, skill }).length > 0;
  assert.ok(!bad({ card: 'fell', glow: 3 }));
  assert.ok(bad(undefined), 'a weapon needs one');
  assert.ok(bad({ card: 'nope', glow: 2 }));
  assert.ok(bad({ card: 'slash', glow: 2 }), 'not one of its own cards');
  assert.ok(bad({ card: 'attune', glow: 2 }), 'not a card that exhausts');
  assert.ok(bad({ card: 'rend', glow: 2 }) && bad({ card: 'fireFlask', glow: 2 }), 'a gear card');
  assert.ok(bad({ card: 'fell', glow: SKILL_GLOW_MIN - 1 }) && bad({ card: 'fell', glow: GLOW_MAX + 1 }), 'never under 2 Glow');
  assert.ok(validateBattleCard({ ...BATTLE_CARDS.cleave, plus: undefined, attack: { bonus: 2, others: -1, all: true } }).some((p) => p.includes('others')));
});

test('the skill: refused bare-handed, with the bar used, short of Glow, or with nobody to aim at', () => {
  const two = [wolf(1), wolf(2)];
  const bare = battleWith({ enemies: two });
  assert.deepEqual(bare.check({ type: 'skill', target: 1 }), { ok: false, reason: 'noSkill' });
  assert.equal(bare.turnState().skill, null);
  const knife = battleWith({ player: { weapon: 'huntingKnife' }, enemies: two });
  assert.deepEqual(knife.turnState().skill, { card: 'doubleCut', name: 'Double Cut', about: 'Strike twice.', glow: 2, target: true });
  assert.equal(knife.check({ type: 'skill' }).reason, 'noTarget');
  assert.equal(knife.check({ type: 'skill', target: 99 }).reason, 'noTarget');
  assert.deepEqual(knife.options().filter((a) => a.type === 'skill'), [{ type: 'skill', target: 1 }, { type: 'skill', target: 2 }], 'listed for each enemy');
  // A skill that aims at nobody takes no target.
  const spear = battleWith({ player: { weapon: 'spear' }, enemies: two });
  assert.equal(spear.check({ type: 'skill', target: 1 }).reason, 'badAction');
  assert.deepEqual(spear.options().filter((a) => a.type === 'skill'), [{ type: 'skill' }]);
  // Fell costs 3: a fresh fight's 2 Glow is short of it, until an Attack and a turn's spare energy.
  const hatchet = battleWith({ player: { health: 99, maxHealth: 99, weapon: 'hatchet' }, enemies: [enemy('boar', 1)] });
  assert.deepEqual(hatchet.check({ type: 'skill', target: 1 }), { ok: false, reason: 'noGlow' });
  assert.ok(!hatchet.options().some((a) => a.type === 'skill'));
  assert.deepEqual(hatchet.act({ type: 'skill', target: 1 }), { ok: false, reason: 'noGlow' });
  hatchet.act({ type: 'attack', target: 1 });
  assert.deepEqual(hatchet.check({ type: 'skill', target: 1 }), { ok: false, reason: 'barUsed' }, 'one bar action a turn (asked before the Glow)');
  hatchet.act({ type: 'endTurn' });
  assert.ok(hatchet.check({ type: 'skill', target: 1 }).ok);
  // The skill is the turn's bar action: no Attack or Guard after it, and none of it before them.
  assert.ok(knife.act({ type: 'skill', target: 1 }).ok);
  assert.deepEqual([knife.turnState().bar, knife.player().skilled, knife.player().attacked], ['skill', true, false]);
  for (const a of [{ type: 'attack', target: 1 }, { type: 'guard' }, { type: 'skill', target: 2 }]) assert.equal(knife.check(a).reason, 'barUsed');
  assert.equal(battleText.describeBattleStatus(knife).includes('Double Cut used'), true);
  knife.act({ type: 'endTurn' });
  assert.deepEqual([knife.turnState().bar, knife.player().skilled], [null, false]);
});

test('each skill resolves as its card, for Glow and no energy; it isn’t counted, and a Twin Fang passes it by', () => {
  const armed = (weapon, opts = {}) => patched(withHand(opts.hand ?? [], { ...opts, player: { health: 99, maxHealth: 99, weapon, ...opts.player } }), (d) => { d.player.glow = opts.glow ?? d.player.glow; });
  const strikes = (r) => r.events.filter((e) => e.type === 'battleStrike');

  // Double Cut: two hits on one enemy.
  let b = armed('huntingKnife', { enemies: [wolf(1, big('wolf'))] });
  let r = b.act({ type: 'skill', target: 1 });
  assert.deepEqual(r.events[0], { type: 'battleGlow', change: -2, total: 0, why: 'skill', card: 'doubleCut' });
  assert.deepEqual(strikes(r).map((e) => [e.card, e.bar, e.verb, e.hits, e.damage]), [['doubleCut', 'skill', undefined, 2, 2 * damageOf(4, WOLF.defense)]]);
  assert.deepEqual([b.player().energy, b.player().played, b.player().glow, b.player().struck], [BATTLE_ENERGY, 0, 0, 1], 'no energy, not a card, no Glow back; it has struck');
  assert.deepEqual([b.discardCount(), b.exhaustedCount()], [0, 0], 'the card is in no pile');
  assert.match(battleText.describeBattleEvent(strikes(r)[0]), /^Double Cut: the wolf takes /);

  // Cleave: the enemy aimed at, +2, and every other, −1.
  b = armed('shortSword', { enemies: [wolf(1), wolf(2), wolf(3)] });
  r = b.act({ type: 'skill', target: 2 });
  assert.deepEqual(strikes(r).map((e) => [e.id, e.sum.power]), [[2, 4 + 2], [1, 4 - 1], [3, 4 - 1]]);

  // Fell: +5, for 3 Glow.
  b = armed('hatchet', { glow: 4, enemies: [wolf(1)] });
  r = b.act({ type: 'skill', target: 1 });
  assert.deepEqual([strikes(r)[0].card, strikes(r)[0].damage, b.player().glow], ['fell', damageOf(4 + 5, WOLF.defense), 1]);

  // Set the Spear: block now and block next turn, aimed at nobody.
  b = armed('spear', { enemies: [wolf(1)] });
  r = b.act({ type: 'skill' });
  assert.deepEqual(r.events.slice(1), [{ type: 'battleBlock', card: 'setSpear', bar: 'skill', block: 6, total: 6 }, { type: 'battleLater', card: 'setSpear', block: 6 }]);
  assert.equal(b.player().next.block, 6);

  // Ashbolt: a spell (its own power, past armor), and loud.
  b = armed('ashStaff', { enemies: [enemy('skeleton', 1)] });
  r = b.act({ type: 'skill', target: 1 });
  assert.deepEqual([strikes(r)[0].damage, strikes(r)[0].sum.spell, b.noise()], [6, true, 1]);
  assert.ok(!r.events.some((e) => e.type === 'battleEnemyAttack'), 'a parry does not answer a spell');

  // It strikes like a card: a parry answers it, and a Follow-up card after it gets its bonus.
  b = armed('huntingKnife', { hand: ['pressOn'], enemies: [enemy('skeleton', 1)] });
  r = b.act({ type: 'skill', target: 1 });
  assert.ok(r.events.some((e) => e.type === 'battleEnemyAttack' && e.counter));
  assert.equal(b.act({ type: 'card', index: 0, target: 1 }).events[0].type, 'battleFollowUp');

  // Twin Fang: the skill strikes once and leaves the fang for the first card.
  b = armed('huntingKnife', { hand: ['slash'], enemies: [wolf(1, big('wolf'))], rules: rulesWith({ twinStrike: true }) });
  assert.equal(strikes(b.act({ type: 'skill', target: 1 })).length, 1);
  assert.equal(b.player().twinUsed, false);
  assert.equal(strikes(b.act({ type: 'card', index: 0, target: 1 })).length, 2);

  // A weapon with affixes has its base's skill. Saved mid-turn, the lantern comes back as it was.
  b = battleWith({ player: { weapon: 'hatchet+keen' }, enemies: [wolf(1, big('wolf'))] });
  assert.equal(b.turnState().skill.card, 'fell');
  b = armed('shortSword', { hand: ['slash'], enemies: [enemy('skeleton', 1), wolf(2)] });
  b.act({ type: 'skill', target: 1 });
  const saved = JSON.parse(JSON.stringify(b.serialize()));
  assert.deepEqual([saved.version, saved.player.glow, saved.player.dimmed, saved.player.skilled], [BATTLE_SAVE_VERSION, 0, true, true]);
  const back = restoreBattle(saved, SEED);
  assert.ok(back.ok, back.error);
  assert.deepEqual(back.battle.serialize(), saved);
  assert.equal(back.battle.check({ type: 'guard' }).reason, 'barUsed');
  assert.deepEqual(back.battle.act({ type: 'endTurn' }), b.act({ type: 'endTurn' }));
});

// ---------------------------------------------------------------- traits

test('every trait is well formed, and each beast that has one asks for a different plan', () => {
  const having = ENEMY_TYPE_IDS.filter((id) => ENEMY_TYPES[id].trait);
  // (The keepers of the stair's seals have traits of their own: tests/keepers.test.js. A lord or hunter may share a beast's trait.)
  assert.deepEqual(having.filter((id) => !ENEMY_TYPES[id].keeper && !ENEMY_TYPES[id].lord && !ENEMY_TYPES[id].hunter).map((id) => ENEMY_TYPES[id].trait.id).sort(), ['brittle', 'drinksLight', 'embers', 'provoked', 'scatter', 'thickHide', 'unrested']);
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
