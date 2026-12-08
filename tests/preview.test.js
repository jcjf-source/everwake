/**
 * Honest numbers (docs/COMBAT_OVERHAUL.md §4): `battle.preview` does the real
 * action on a copy, so what it shows is what `act` deals; the terms of a
 * blow (`sum`) add up to its damage; a weapon names its plain attack.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hex } from '../src/world/hex.js';
import { createRng } from '../src/core/rng.js';
import { ITEMS, ITEM_IDS, UNARMED_VERB, attackVerbOf, gearKey, validateItem } from '../src/data/items.js';
import { ENEMY_TYPES } from '../src/data/enemies.js';
import { BATTLE_CARDS, BAR, GLOW_START } from '../src/data/battleCards.js';
import { createBattle, restoreBattle, EXPOSED_BONUS, NO_RULES } from '../src/systems/battle.js';
import { weaponVerb } from '../src/systems/inventory.js';

const O = hex(3, 3);
const SEED = 4242;
const you = (over = {}) => ({ health: 40, maxHealth: 40, attack: 4, defense: 1, cards: {}, pack: {}, ...over });
const enemy = (type, id = 1, over = {}) => ({ id, type, home: hex(4 + id, 3), ...over });
const rulesWith = (over) => ({ ...NO_RULES, halfHeal: [], ...over });
/** A copy of `b` (its save form, restored), changed by `change(data)` first. */
function copyOf(b, change = () => {}) {
  const data = b.serialize();
  change(data);
  const r = restoreBattle(data, SEED);
  assert.ok(r.ok, r.error);
  return r.battle;
}
/** A battle whose hand is exactly `cards`, with nothing left to draw. */
function withHand(cards, { player = {}, enemies = [enemy('wolf')], change = () => {}, ...rest } = {}) {
  const counts = {};
  for (const c of cards) counts[c] = (counts[c] ?? 0) + 1;
  const b = createBattle({ seedNumber: SEED, origin: O, player: you({ ...player, cards: counts }), enemies, ...rest });
  return copyOf(b, (data) => { data.hand = cards.slice(); data.draw = []; data.discard = []; change(data); });
}
const healthOf = (b) => Object.fromEntries(b.enemies().map((e) => [e.id, e.health]));
/** The enemies' blows in `events` that reached your health: `{ total, by }`. */
function blowsIn(events) {
  const by = {};
  for (const ev of events) if (ev.type === 'battleEnemyAttack' && !ev.counter) by[ev.id] = (by[ev.id] ?? 0) + ev.damage;
  return { total: Object.values(by).reduce((n, d) => n + d, 0), by };
}

/** `b.preview(action)` must say what `act` then does on a copy of `b`. */
function assertShownIsDealt(b, action, label) {
  const p = b.preview(action);
  assert.equal(p.ok, true, `${label}: ${p.reason}`);
  const twin = copyOf(b);
  const before = healthOf(twin);
  const r = twin.act(action);
  assert.ok(r.ok, `${label}: ${r.reason}`);
  const after = healthOf(twin);
  for (const [id, foe] of Object.entries(p.foes)) {
    assert.equal(foe.damage, before[id] - after[id], `${label}: damage on ${id}`);
    assert.equal(foe.after, after[id], `${label}: health of ${id}`);
    assert.equal(foe.lethal, after[id] === 0, `${label}: lethal on ${id}`);
  }
  assert.deepEqual(Object.keys(p.foes).map(Number).sort(), Object.keys(before).map(Number).filter((id) => before[id] > 0).sort(), `${label}: every enemy standing`);
  const struck = r.events.filter((e) => e.type === 'battleStrike');
  for (const id of Object.keys(p.foes)) assert.deepEqual(p.foes[id].sum, struck.find((e) => String(e.id) === id)?.sum ?? null, `${label}: sum on ${id}`);
  const count = (type, key, ok = () => true) => r.events.reduce((n, e) => n + (e.type === type && ok(e) ? e[key] : 0), 0);
  assert.equal(p.you.gained.block, count('battleBlock', 'block'), `${label}: block`);
  assert.equal(p.you.gained.ward, count('battleBuff', 'amount', (e) => e.buff === 'ward'), `${label}: ward`);
  assert.equal(p.you.recoil, count('battleEnemyAttack', 'damage', (e) => e.counter), `${label}: recoil`);
  assert.equal(p.you.health, twin.player().health, `${label}: your health`);
  assert.equal(p.you.glow, twin.player().glow, `${label}: your Glow`);
  assert.equal(p.outcome, r.outcome, `${label}: outcome`);
  // What is coming: the enemies' blows of the turn's end (the action itself, if it ends the turn).
  const ending = action.type === 'endTurn' || action.type === 'flee';
  const end = ending ? r : twin.outcome() ? null : twin.act({ type: 'endTurn' });
  assert.deepEqual({ total: p.coming.total, by: p.coming.by }, end ? blowsIn(end.events) : { total: 0, by: {} }, `${label}: coming`);
  assert.equal(p.coming.lethal, !!end && end.outcome === 'defeated', `${label}: a last turn`);
  return p;
}

const FIGHTS = [
  { name: 'a pack', weapon: 'shortSword', enemies: () => [enemy('wolf', 1), enemy('boar', 2), enemy('crows', 3)], rules: NO_RULES },
  { name: 'Twin Fang and thorns against a parry', weapon: 'huntingKnife', enemies: () => [enemy('skeleton', 1), enemy('adder', 2, { affixes: ['vengeful'] })], rules: rulesWith({ twinStrike: true, thorns: 2 }) },
  { name: 'a spear against a bear and a wolf', weapon: 'spear', enemies: () => [enemy('bear', 1), enemy('wolf', 2)], rules: NO_RULES },
  { name: 'a staff against a husk and a skeleton', weapon: 'ashStaff', enemies: () => [enemy('husk', 1), enemy('skeleton', 2)], rules: NO_RULES },
  // Step 4: every rider and link at once, and the Kindled cards.
  {
    name: 'riders and links, with Kindled cards', weapon: 'hatchet', enemies: () => [enemy('skeleton', 1), enemy('boar', 2), enemy('wolf', 3)],
    rules: rulesWith({
      attackBleed: 2, attackBurn: 2, attackExpose: 1, attackStagger: 2, guardFirst: 2, guardWard: 1, guardGlow: 1, glowStart: 1, skillKillGlow: 1,
      guardFree: 1, attackEdge: 2, secondGlow: 1, skillBrace: 3, bleedPlus: 1,
    }),
    deck: { kindledRend: 2, kindledBulwark: 2, kindledCinder: 2, hamstring: 2, brace: 2, holdFast: 1, slash: 2, overhead: 1, stab: 1 },
  },
  // Step 4: the legendaries' rules, on the Emberblade.
  {
    name: 'the legendaries, on the Emberblade', weapon: 'emberblade', enemies: () => [enemy('skeleton', 1), enemy('husk', 2)],
    rules: rulesWith({ bothHands: 1, steadyGlow: 1, cardsMore: 1, drawLess: 1, keepMore: 1, spellAttack: 3, attackReach: 1 }),
  },
];
const DECK = { slash: 3, lunge: 1, cleave: 1, hack: 2, fell: 1, thrust: 1, brace: 2, spark: 1, veil: 1, flurry: 1, twistBlade: 1, holdFast: 1 };

for (const fight of FIGHTS) {
  test(`preview equals act for every option of a seeded fight, and leaves the fight alone: ${fight.name}`, () => {
    const start = () => createBattle({
      seedNumber: SEED, origin: O, enemies: fight.enemies(), rules: fight.rules,
      player: you({ health: 60, maxHealth: 60, cards: fight.deck ?? DECK, pack: { healingPotion: 2 }, pouch: [{ id: 'fireFlask', charges: 2 }], weapon: fight.weapon }),
    });
    const b = start();
    // The same fight, never previewed: it must go the same way, shuffles and all.
    const plain = start();
    const rng = createRng(77);
    let seen = 0;
    let skills = 0;
    for (let i = 0; i < 60 && !b.outcome(); i++) {
      const saved = JSON.stringify(b.serialize());
      const options = b.options();
      for (const a of options) { assertShownIsDealt(b, a, `turn ${b.turn()} ${JSON.stringify(a)}`); seen++; }
      // A card that would kindle, played as written.
      const hand = b.handCards();
      for (const a of options) if (a.type === 'card' && hand[a.index].kindle) assertShownIsDealt(b, { ...a, kindle: false }, `turn ${b.turn()} unkindled ${JSON.stringify(a)}`);
      assert.equal(JSON.stringify(b.serialize()), saved, 'previewing changes nothing');
      // Mostly play on, so that hands empty and energy runs out; sometimes end the turn early.
      const plays = options.filter((a) => a.type !== 'endTurn' && a.type !== 'flee');
      const a = plays.length && rng.int(0, 4) > 0 ? plays[rng.int(0, plays.length - 1)] : { type: 'endTurn' };
      if (a.type === 'skill') skills++;
      assert.deepEqual(b.act(a), plain.act(a), 'and uses up nothing random');
    }
    assert.ok(seen > 100, `a real fight was previewed (${seen} options)`);
    assert.ok(skills > 0, 'the skill was pressed');
    assert.deepEqual(b.serialize(), plain.serialize());
  });
}

test('a price not met is lifted on the copy and told as blocked; other refusals are refusals', () => {
  // Two cards played and the bar used: the turn's cards and the bar are prices too, like energy.
  const b = withHand(['slash', 'slash', 'slash', 'brace'], { enemies: [enemy('wolf', 1), enemy('wolf', 2, { health: 1 })] });
  for (let i = 0; i < 2; i++) assert.ok(b.act({ type: 'card', index: 0, target: 1 }).ok);
  assert.ok(b.act({ type: 'guard' }).ok);
  const broke = copyOf(b, (data) => { data.player.energy = 0; data.player.played = 0; });
  const saved = JSON.stringify(b.serialize());
  const cases = [
    [b, { type: 'card', index: 0, target: 1 }, 'cardLimit'],
    [b, { type: 'card', index: 1 }, 'cardLimit'],
    [b, { type: 'attack', target: 2 }, 'barUsed'],
    [b, { type: 'guard' }, 'barUsed'],
    [broke, { type: 'card', index: 0, target: 1 }, 'noEnergy'],
  ];
  for (const [x, a, reason] of cases) {
    assert.deepEqual(x.check(a), { ok: false, reason });
    const p = x.preview(a);
    assert.equal(p.blocked, reason);
    // What it shows is what the action would do with every price met.
    const paid = copyOf(x, (data) => { data.player.energy = 3; data.player.played = 0; data.player.guarded = false; });
    const { blocked, ...shown } = p;
    assert.deepEqual(shown, paid.preview(a), reason);
    assert.equal(paid.preview(a).blocked, undefined);
  }
  assert.equal(b.preview({ type: 'card', index: 0, target: 1 }).foes[1].damage, 4 + BATTLE_CARDS.slash.attack.bonus - ENEMY_TYPES.wolf.defense);
  assert.equal(b.preview({ type: 'card', index: 1 }).you.gained.block, BATTLE_CARDS.brace.block);
  assert.equal(b.preview({ type: 'attack', target: 2 }).foes[2].lethal, true);
  assert.equal(b.preview({ type: 'guard' }).you.gained.block, BAR.guard.block);
  assert.equal(JSON.stringify(b.serialize()), saved);
  assert.deepEqual(b.act({ type: 'attack', target: 2 }), { ok: false, reason: 'barUsed' }, 'the fight itself still refuses it');
  assert.deepEqual(b.act({ type: 'card', index: 0, target: 1 }), { ok: false, reason: 'cardLimit' });
  // Two prices unmet: the first that refuses it is the one told.
  assert.equal(copyOf(b, (data) => { data.player.energy = 0; }).preview({ type: 'card', index: 0, target: 1 }).blocked, 'cardLimit');

  assert.deepEqual(b.preview({ type: 'card', index: 9 }), { ok: false, reason: 'noCard' });
  assert.deepEqual(b.preview({ type: 'card', index: 0, target: 7 }), { ok: false, reason: 'noTarget' }, 'no such enemy, with others standing');
  assert.deepEqual(b.preview({ type: 'use', item: 'healingPotion' }), { ok: false, reason: 'noItem' });
  assert.deepEqual(b.preview(null), { ok: false, reason: 'badAction' });
  const over = withHand(['slash'], { enemies: [enemy('wolf', 1, { health: 1 })] });
  assert.equal(over.act({ type: 'card', index: 0, target: 1 }).outcome, 'won');
  assert.deepEqual(over.preview({ type: 'endTurn' }), { ok: false, reason: 'over' });
});

test('a preview tells the Glow an action leaves you, and shows a skill short of Glow as blocked', () => {
  const b = withHand(['slash', 'brace'], { player: { weapon: 'shortSword' }, enemies: [enemy('skeleton', 1), enemy('wolf', 2), enemy('wolf', 3)] });
  const saved = JSON.stringify(b.serialize());
  // Cleave on each: the one aimed at, the others, and the parry's answer (which takes Glow, too).
  for (const target of [1, 2, 3]) {
    const p = assertShownIsDealt(b, { type: 'skill', target }, `cleave on ${target}`);
    assert.deepEqual(Object.keys(p.foes).filter((id) => p.foes[id].damage > 0), ['1', '2', '3']);
    assert.equal(p.foes[target].sum.power, 4 + BATTLE_CARDS.cleave.attack.bonus);
    assert.ok(p.you.recoil > 0);
    assert.equal(p.you.glow, 0, 'the skill takes 2, and the answer would take 1 more if there were any');
  }
  assert.equal(b.preview({ type: 'attack', target: 2 }).you.glow, GLOW_START + 1);
  assert.equal(b.preview({ type: 'attack', target: 1 }).you.glow, GLOW_START, 'the Attack gives 1 and the parry’s answer takes it');
  assert.equal(b.preview({ type: 'guard' }).you.glow, GLOW_START + 1);
  assert.equal(b.preview({ type: 'card', index: 1 }).you.glow, GLOW_START, 'a card changes none');
  // End turn: 1 for the energy left, then the first bite takes 1.
  assert.equal(assertShownIsDealt(b, { type: 'endTurn' }, 'end turn').you.glow, GLOW_START);
  assert.equal(assertShownIsDealt(copyOf(b, (d) => { d.player.energy = 0; }), { type: 'endTurn' }, 'end turn, no energy').you.glow, GLOW_START - 1);

  // Short of Glow: shown all the same, as blocked, and the Glow there is would go.
  const dim = copyOf(b, (d) => { d.player.glow = 1; });
  assert.deepEqual(dim.check({ type: 'skill', target: 1 }), { ok: false, reason: 'noGlow' });
  const p = dim.preview({ type: 'skill', target: 1 });
  assert.deepEqual([p.blocked, p.you.glow], ['noGlow', 0]);
  const { blocked, ...shown } = p;
  assert.deepEqual(shown, b.preview({ type: 'skill', target: 1 }), 'the same as with the Glow to pay for it');
  // The bar used: that is the price told, before the Glow.
  assert.ok(dim.act({ type: 'guard' }).ok);
  assert.equal(dim.preview({ type: 'skill', target: 1 }).blocked, 'barUsed');
  assert.deepEqual(dim.act({ type: 'skill', target: 1 }), { ok: false, reason: 'barUsed' });
  // Bare hands have no skill to show; with nobody standing, a skill gives its card's numbers.
  assert.deepEqual(copyOf(b, (d) => { d.player.weapon = null; }).preview({ type: 'skill', target: 1 }), { ok: false, reason: 'noSkill' });
  const empty = withHand([], { player: { weapon: 'hatchet' }, enemies: [enemy('wolf', 1, { health: 1 })], hold: { turns: 6, reserve: [enemy('wolf', 2, { arrive: 3 })] } });
  assert.equal(empty.act({ type: 'attack', target: 1 }).outcome, null);
  const fell = empty.preview({ type: 'skill', target: 1 });
  assert.deepEqual([fell.bare, fell.blocked, fell.numbers], [true, 'barUsed', { damage: 4 + BATTLE_CARDS.fell.attack.bonus, hits: 1 }]);
  assert.equal(JSON.stringify(b.serialize()), saved);
});

test('with nobody standing to strike, a preview gives the card’s numbers before armor', () => {
  const b = withHand(['slash', 'flurry', 'brace', 'veil'], {
    player: { attack: 5 }, enemies: [enemy('wolf', 1, { health: 1 })],
    hold: { turns: 6, reserve: [enemy('wolf', 2, { arrive: 3 })] },
  });
  assert.equal(b.act({ type: 'attack', target: 1 }).outcome, null, 'the hold goes on with the field empty');
  const saved = JSON.stringify(b.serialize());
  const slash = b.preview({ type: 'card', index: 0, target: 1 });
  assert.deepEqual(slash, {
    ok: true, bare: true, numbers: { damage: 5 + BATTLE_CARDS.slash.attack.bonus, hits: 1 }, foes: {},
    you: { gained: { block: 0, ward: 0 }, recoil: 0, health: b.player().health, glow: b.player().glow }, coming: { total: 0, by: {}, full: 0, lethal: false }, outcome: null,
  });
  assert.deepEqual(b.preview({ type: 'card', index: 0 }).numbers, slash.numbers, 'with or without a target named');
  assert.deepEqual(b.preview({ type: 'card', index: 1, target: 1 }).numbers, { damage: 5 + BATTLE_CARDS.flurry.attack.bonus, hits: BATTLE_CARDS.flurry.attack.hits });
  const again = b.preview({ type: 'attack', target: 1 });
  assert.deepEqual([again.numbers, again.bare, again.blocked], [{ damage: 5 + BAR.attack.bonus, hits: 1 }, true, 'barUsed'], 'the Attack, used this turn: its number all the same');
  // What needs nobody is still done on the copy.
  assertShownIsDealt(b, { type: 'card', index: 2 }, 'brace');
  assert.equal(b.preview({ type: 'card', index: 3 }).you.gained.ward, BATTLE_CARDS.veil.ward);
  assertShownIsDealt(b, { type: 'endTurn' }, 'end turn');
  // Out of energy as well: both are told.
  const spent = copyOf(b, (data) => { data.player.energy = 0; });
  const p = spent.preview({ type: 'card', index: 0, target: 1 });
  assert.equal(p.bare, true);
  assert.equal(p.blocked, 'noEnergy');
  assert.equal(JSON.stringify(b.serialize()), saved);
});

test('what is coming is the next end of turn: block is spent in the order they act', () => {
  // Two wolves bite; the block from a Brace goes to the first of them.
  const b = withHand(['brace', 'slash'], { enemies: [enemy('wolf', 1), enemy('wolf', 2)], change: (d) => { for (const e of d.enemies) { e.turns = 0; e.intent = { ...ENEMY_TYPES.wolf.pattern[0] }; } } });
  const bite = ENEMY_TYPES.wolf.attack - 1;
  assert.deepEqual(b.preview({ type: 'endTurn' }).coming, { total: 2 * bite, by: { 1: bite, 2: bite }, full: 2 * bite, lethal: false });
  const braced = b.preview({ type: 'card', index: 0 });
  const block = BATTLE_CARDS.brace.block;
  assert.deepEqual(braced.coming, { total: 2 * bite - block, by: { 1: Math.max(0, bite - block), 2: bite - Math.max(0, block - bite) }, full: 2 * bite - block, lethal: false });
  assert.ok(b.act({ type: 'card', index: 0 }).ok);
  assert.deepEqual(blowsIn(b.act({ type: 'endTurn' }).events), { total: braced.coming.total, by: braced.coming.by });
  // A turn's end that would be the last says so.
  const weak = withHand(['brace'], { player: { health: 3 } });
  assert.equal(weak.preview({ type: 'endTurn' }).coming.lethal, weak.previewTurn().lethal);
});

/** The terms of `sum` add up to `damage`, and to each hit. */
function assertAddsUp(foe, label) {
  const s = foe.sum;
  assert.ok(s, `${label}: a sum`);
  assert.equal(s.each, s.floor ? 1 : s.power - s.armour - (s.scattered ?? 0), `${label}: each hit`);
  assert.equal(s.each * s.hits + (s.exposed ?? 0) + (s.open ?? 0) + (s.shattered ?? 0) - s.blocked - (s.over ?? 0), foe.damage, `${label}: the terms add up`);
  return s;
}

test('the terms behind a blow add up to its damage: block, thick hide, scatter, brittle, exposed, open, the floor', () => {
  const slash = { type: 'card', index: 0, target: 1 };
  const SLASH = 4 + BATTLE_CARDS.slash.attack.bonus;
  const on = (b, a = slash) => b.preview(a).foes[a.target];
  const still = (d) => { d.enemies[0].intent = { kind: 'attack' }; };

  let s = assertAddsUp(on(withHand(['slash'], { change: still })), 'plain');
  assert.deepEqual(s, { power: SLASH, armour: ENEMY_TYPES.wolf.defense, each: SLASH - ENEMY_TYPES.wolf.defense, hits: 1, blocked: 0 });

  s = assertAddsUp(on(withHand(['slash'], { change: (d) => { still(d); d.enemies[0].block = 3; } })), 'block');
  assert.equal(s.blocked, 3);
  assert.equal(s.hide, undefined);

  const boar = withHand(['slash'], { enemies: [enemy('boar')], change: still });
  s = assertAddsUp(on(boar), 'thick hide');
  assert.equal(s.hide, ENEMY_TYPES.boar.trait.block);
  assert.equal(s.blocked, ENEMY_TYPES.boar.trait.block);

  const crows = withHand(['slash', 'slash'], { enemies: [enemy('crows')] });
  assert.equal(assertAddsUp(on(crows), 'a flock, first card').scattered, undefined);
  assert.ok(crows.act(slash).ok);
  s = assertAddsUp(on(crows), 'scatter');
  assert.equal(s.scattered, ENEMY_TYPES.crows.trait.less);
  assert.equal(s.each, SLASH - ENEMY_TYPES.crows.defense - s.scattered);

  const heavy = 14 + BATTLE_CARDS.slash.attack.bonus - ENEMY_TYPES.skeleton.defense;
  s = assertAddsUp(on(withHand(['slash'], { player: { attack: 14 }, enemies: [enemy('skeleton')], change: still })), 'brittle');
  assert.ok(heavy >= ENEMY_TYPES.skeleton.trait.from);
  assert.equal(s.shattered, Math.floor(heavy / 2));

  s = assertAddsUp(on(withHand(['flurry'], { change: (d) => { still(d); d.enemies[0].exposed = 2; } })), 'exposed, on the first of several hits');
  assert.equal(s.exposed, EXPOSED_BONUS);
  assert.equal(s.hits, BATTLE_CARDS.flurry.attack.hits);

  s = assertAddsUp(on(withHand(['slash'], { change: (d) => { d.enemies[0].intent = { ...ENEMY_TYPES.wolf.pattern[2] }; d.enemies[0].exposed = 1; } })), 'open and exposed');
  assert.equal(s.open, ENEMY_TYPES.wolf.pattern[2].open);
  assert.equal(s.exposed, EXPOSED_BONUS);

  // A hit is at least 1, whatever the armour: the Attack of a bare hand on a skeleton.
  const feeble = withHand(['slash'], { player: { attack: 0 }, enemies: [enemy('skeleton')], change: still });
  s = assertAddsUp(on(feeble, { type: 'attack', target: 1 }), 'the floor');
  assert.equal(s.floor, true);
  assert.equal(s.each, 1);
  assert.ok(s.power - s.armour < 1);

  s = assertAddsUp(on(withHand(['spark'], { player: { focus: 3 }, change: still })), 'a spell');
  assert.deepEqual([s.spell, s.armour, s.power], [true, 0, BATTLE_CARDS.spark.attack.bonus + 3]);

  const last = on(withHand(['slash'], { enemies: [enemy('wolf', 1, { health: 2 }), enemy('wolf', 2)], change: still }));
  s = assertAddsUp(last, 'a blow past its last health');
  assert.equal(last.lethal, true);
  assert.equal(s.over, SLASH - ENEMY_TYPES.wolf.defense - 2);

  // The same terms are on the strike that is then dealt.
  const dealt = boar.act(slash).events.find((e) => e.type === 'battleStrike');
  assertAddsUp(dealt, 'the strike itself');
});

test('a preview tells the statuses a card gives, and what a counter costs you', () => {
  const b = withHand(['hack', 'slash'], { enemies: [enemy('skeleton')] });
  assert.equal(b.enemies()[0].intent.kind, 'counter');
  const p = assertShownIsDealt(b, { type: 'card', index: 0, target: 1 }, 'hack');
  assert.deepEqual(p.foes[1].status, { bleed: BATTLE_CARDS.hack.bleed });
  assert.equal(p.you.recoil, b.previewCounter(1).taken);
  assert.ok(p.you.recoil > 0);
});

test('every weapon names its plain attack; a bare hand punches', () => {
  assert.deepEqual(
    Object.fromEntries(ITEM_IDS.filter((id) => ITEMS[id].kind === 'weapon').map((id) => [id, ITEMS[id].verb])),
    { huntingKnife: 'Cut', shortSword: 'Swing', hatchet: 'Chop', spear: 'Jab', ashStaff: 'Rap',
      maul: 'Crush', pitchHook: 'Hook', duellingBlade: 'Touch', quarterstaff: 'Thump', sickle: 'Reap', bloodletter: 'Nick', wardensRod: 'Tap', javelins: 'Throw', emberblade: 'Sear' },
  );
  assert.equal(UNARMED_VERB, 'Punch');
  assert.equal(attackVerbOf('hatchet'), 'Chop');
  assert.equal(attackVerbOf(gearKey('shortSword', [{ id: 'keen', level: 2 }])), 'Swing', 'a piece with affixes, as its base');
  for (const id of [null, undefined, 'paddedJerkin', 'nothing']) assert.equal(attackVerbOf(id), 'Punch');
  assert.equal(weaponVerb({ items: {}, equipped: { weapon: 'spear', offhand: null, armor: null, charm: null } }), 'Jab');
  assert.equal(weaponVerb({ items: {}, equipped: { weapon: null, offhand: null, armor: null, charm: null } }), 'Punch');
  const { verb, ...verbless } = ITEMS.spear;
  assert.ok(validateItem(verbless).some((p) => p.includes('missing verb')));
});
