/**
 * The battle rules (pure, seeded, saveable; no arena or positions since the
 * combat rework). systems/battleFlow.js connects them to the game:
 * tests/battleScene.test.js.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hex } from '../src/world/hex.js';
import { createRng } from '../src/core/rng.js';
import { ITEMS, ITEM_IDS, slotOf } from '../src/data/items.js';
import { ENEMY_TYPES } from '../src/data/enemies.js';
import {
  BATTLE_CARDS, BATTLE_CARD_IDS, validateBattleCard, validateGearCards,
} from '../src/data/battleCards.js';
import {
  createBattle, restoreBattle, battleDeckFor, battlePlayerFrom, chargeBonusOf, BATTLE_HAND, ENEMY_DEFEND_BLOCK,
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
const battleWith = ({ player = {}, enemies = [wolf()], seedNumber = SEED, ...rest } = {}) =>
  createBattle({ seedNumber, origin: O, player: you(player), enemies, ...rest });
/** A battle whose hand is exactly `cards` (in that order). */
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
const foe = (b, id = 1) => b.enemies().find((e) => e.id === id);
const types = (r) => r.events.map((e) => e.type);

// ---------------------------------------------------------------- data

test('battle cards and the gear that gives them are valid', () => {
  for (const id of BATTLE_CARD_IDS) assert.deepEqual(validateBattleCard(BATTLE_CARDS[id]), [], id);
  for (const id of ITEM_IDS.filter(slotOf)) assert.deepEqual(validateGearCards(ITEMS[id]), [], id);
  assert.deepEqual(ITEMS.huntingKnife.battleCards, { slash: 3, lunge: 1 });
  assert.deepEqual(ITEMS.paddedJerkin.battleCards, { brace: 2, sidestep: 1 });
  assert.ok(validateBattleCard({ id: 'x', name: 'X', about: 'x.' }).length > 0, 'a card must do something');
  assert.ok(validateBattleCard({ id: 'x', name: 'X', about: 'x.', attack: { bonus: 0, reach: 2 } }).length > 0, 'no reach: battles have no positions');
  assert.ok(validateBattleCard({ id: 'x', name: 'X', about: 'x.', step: 1, block: 1 }).length > 0, 'no steps');
  assert.ok(validateGearCards({ id: 'x', battleCards: { nope: 1 } }).length > 0);
  const p = createPlayer(O);
  assert.deepEqual(battleDeckFor(p.inventory), { slash: 3, lunge: 1, brace: 2, sidestep: 1 }, 'the starting kit');
  assert.deepEqual(battleDeckFor(createInventory()), {}, 'bare hands: basic actions only');
  const bp = battlePlayerFrom(p);
  assert.deepEqual([bp.attack, bp.defense, bp.health, bp.pack], [playerStats(p).attack, playerStats(p).defense, 24, { rations: 2, healingPotion: 1 }]);
  assert.equal(bp.position, undefined, 'nobody has a place in a battle');
});

// ---------------------------------------------------------------- setup

test('a battle has no positions, and is deterministic from its seed', () => {
  const make = () => battleWith({ player: { cards: { slash: 3, lunge: 1, brace: 2, sidestep: 1 } }, enemies: [wolf(1), enemy('boar', 2)] });
  const a = make();
  const b = make();
  assert.equal(a.hand().length, BATTLE_HAND);
  assert.deepEqual(a.hand(), b.hand());
  assert.equal(a.player().position, undefined);
  assert.ok(a.enemies().every((e) => e.position === undefined && e.intent));
  for (let i = 0; i < 12 && !a.outcome(); i++) {
    const act = a.options()[i % a.options().length];
    assert.deepEqual(a.act(act), b.act(act));
  }
  assert.deepEqual(a.serialize(), b.serialize());
  assert.throws(() => battleWith({ enemies: [] }), /at least one enemy/);
  assert.throws(() => battleWith({ enemies: [wolf(1), wolf(1)] }), /distinct/);
  assert.throws(() => battleWith({ enemies: [{ id: 1, type: 'dragon', home: O }] }), /unknown enemy/);
});

// ---------------------------------------------------------------- cards and actions

test('each card does what it says, on any enemy', () => {
  // Slash: +1 attack. The wolf (defense 1) takes 4 + 1 − 1.
  let b = withHand(['slash', 'slash', 'slash'], { enemies: [wolf(1), wolf(2)] });
  let r = b.act({ type: 'card', index: 0, target: 2 });
  assert.equal(r.events[0].damage, damageOf(4 + 1, 1));
  assert.equal(foe(b, 2).health, ENEMY_TYPES.wolf.health - 4, 'no enemy is out of reach');
  assert.equal(foe(b, 1).health, ENEMY_TYPES.wolf.health);

  // Lunge: a plain strike, and +1 defense against what comes back.
  b = withHand(['lunge', 'slash', 'slash']);
  r = b.act({ type: 'card', index: 0, target: 1 });
  assert.deepEqual(types(r).slice(0, 3), ['battleBlock', 'battleStrike', 'battleEnemyAttack']);
  assert.equal(r.events[1].damage, damageOf(4, 1));
  assert.equal(r.events[2].damage, damageOf(ENEMY_TYPES.wolf.attack, 1 + 1));

  // Cleave: every enemy, −1 attack. It needs no target.
  b = withHand(['cleave', 'slash', 'slash'], { enemies: [wolf(1), wolf(2), wolf(3)] });
  assert.equal(b.check({ type: 'card', index: 0 }).ok, true);
  r = b.act({ type: 'card', index: 0 });
  assert.equal(r.events.filter((e) => e.type === 'battleStrike').length, 3);
  assert.ok([1, 2, 3].every((id) => foe(b, id).health === ENEMY_TYPES.wolf.health - damageOf(4 - 1, 1)));

  // Brace: +3 defense against every blow this turn, gone the next.
  b = withHand(['brace', 'slash', 'slash'], { enemies: [wolf(1), wolf(2)] });
  r = b.act({ type: 'card', index: 0 });
  const blows = r.events.filter((e) => e.type === 'battleEnemyAttack');
  assert.deepEqual(blows.map((e) => e.damage), [1, 1].map(() => damageOf(ENEMY_TYPES.wolf.attack, 1 + 3)));
  assert.equal(b.player().block, 3, 'until your next turn');
  b.act({ type: 'strike', target: 1 });
  assert.equal(b.player().block, 0);

  // Sidestep: the next blow misses altogether; the one after it lands.
  b = withHand(['sidestep', 'slash', 'slash'], { enemies: [wolf(1), wolf(2)] });
  r = b.act({ type: 'card', index: 0 });
  assert.deepEqual(types(r).slice(0, 3), ['battleDodge', 'battleEnemyMissed', 'battleEnemyAttack']);
  assert.equal(b.player().health, 24 - damageOf(ENEMY_TYPES.wolf.attack, 1));

  // A card that strikes one enemy needs a living target; one that doesn't takes none.
  b = withHand(['slash', 'brace', 'slash']);
  assert.equal(b.check({ type: 'card', index: 0 }).reason, 'noTarget');
  assert.equal(b.check({ type: 'card', index: 0, target: 99 }).reason, 'noTarget');
  assert.equal(b.check({ type: 'card', index: 1, target: 1 }).reason, 'badAction');
  assert.equal(b.check({ type: 'card', index: 7 }).reason, 'noCard');
  assert.equal(b.check({ type: 'step', to: hex(3, 4) }).reason, 'unknownAction', 'there is no stepping');
});

test('the basic actions are always there: Strike, Use item, Flee', () => {
  const b = battleWith({ player: { health: 10, pack: { herbs: 1 } }, enemies: [wolf(1), wolf(2)] });
  assert.deepEqual(b.hand(), [], 'no cards at all');
  const kinds = new Set(b.options().map((a) => a.type));
  assert.deepEqual([...kinds].sort(), ['flee', 'strike', 'use']);
  assert.equal(b.options().filter((a) => a.type === 'strike').length, 2, 'either enemy');
  const r = b.act({ type: 'strike', target: 2 });
  assert.equal(r.events[0].damage, damageOf(4 - 1, 1), 'a weak blow');
  const before = b.player().health;
  const u = b.act({ type: 'use', item: 'herbs' });
  assert.equal(u.events[0].healed, Math.min(ITEMS.herbs.heal, 24 - before));
  assert.equal(b.check({ type: 'use', item: 'herbs' }).reason, 'noItem');
  assert.deepEqual(b.used(), { herbs: 1 });
});

test('fleeing: the enemies act first, then you are away; a Weeping Stone forbids it', () => {
  const b = battleWith();
  const r = b.act({ type: 'flee' });
  assert.deepEqual([r.outcome, types(r)], ['fled', ['battleEnemyAttack', 'battleFled']]);
  assert.equal(b.player().health, 24 - damageOf(ENEMY_TYPES.wolf.attack, 1), 'a blow on the way out');
  assert.equal(b.act({ type: 'flee' }).reason, 'over');

  // A blow that takes your last health as you go is a defeat.
  const d = battleWith({ player: { health: 1 } });
  assert.equal(d.act({ type: 'flee' }).outcome, 'defeated');

  // Against an enemy that isn't about to strike, you get away clean.
  const s = battleWith({ enemies: [enemy('skeleton')] });
  assert.equal(foe(s).intent.kind, 'defend');
  assert.equal(s.act({ type: 'flee' }).outcome, 'fled');
  assert.equal(s.player().health, 24);

  const held = battleWith({ rules: { noFlee: true, thorns: 0, halfHeal: [] } });
  assert.equal(held.check({ type: 'flee' }).reason, 'noFlee');
  assert.ok(!held.options().some((a) => a.type === 'flee'));
});

// ---------------------------------------------------------------- enemies

test('enemies show their intent and carry it out as shown', () => {
  // A wolf attacks every turn.
  const w = battleWith();
  assert.deepEqual(foe(w).intent, { kind: 'attack' });
  assert.equal(w.previewIntent(1), damageOf(ENEMY_TYPES.wolf.attack, 1));
  assert.equal(w.act({ type: 'strike', target: 1 }).events.find((e) => e.type === 'battleEnemyAttack').damage, w.previewIntent(1));

  // A boar gathers itself, charges (harder), then attacks, and round again.
  const b = battleWith({ player: { health: 99, maxHealth: 99 }, enemies: [enemy('boar')] });
  const seen = [];
  const dealt = [];
  for (let i = 0; i < 4; i++) {
    seen.push(foe(b).intent.kind);
    const before = b.player().health;
    assert.equal(b.previewIntent(1) === null, foe(b).intent.kind === 'windUp');
    b.act({ type: 'strike', target: 1 });
    dealt.push(before - b.player().health);
  }
  assert.deepEqual(seen.slice(0, 4), ['windUp', 'charge', 'attack', 'windUp']);
  const boar = ENEMY_TYPES.boar;
  assert.deepEqual(dealt.slice(0, 3), [0, damageOf(boar.attack + CHARGE_BONUS, 1), damageOf(boar.attack, 1)]);
  assert.equal(chargeBonusOf({ type: 'boar', charge: boar.charge + 1 }), CHARGE_BONUS + 1, 'a longer charge (the Wake) hits harder');

  // A skeleton is slow: it guards, then attacks, in turn.
  const s = battleWith({ enemies: [enemy('skeleton')] });
  assert.deepEqual(foe(s).intent, { kind: 'defend', block: ENEMY_DEFEND_BLOCK });
  const r1 = s.act({ type: 'strike', target: 1 });
  assert.equal(r1.events[0].damage, damageOf(4 - 1, ENEMY_TYPES.skeleton.defense), 'its guard goes up after your blow');
  assert.equal(foe(s).block, ENEMY_DEFEND_BLOCK);
  assert.equal(foe(s).intent.kind, 'attack');
  assert.equal(s.previewStrike(1, 1).damage, damageOf(4 + 1, ENEMY_TYPES.skeleton.defense + ENEMY_DEFEND_BLOCK), 'guarded until it acts again');
  const r2 = s.act({ type: 'strike', target: 1 });
  assert.ok(r2.events.some((e) => e.type === 'battleEnemyAttack'));
  assert.equal(foe(s).block, 0);
  assert.equal(foe(s).intent.kind, 'defend');
});

test('a hurt wolf sometimes guards instead (seeded 1 in 3)', () => {
  let guards = 0;
  for (let seed = 0; seed < 60; seed++) {
    const b = battleWith({ seedNumber: seed, enemies: [wolf(1, { health: 3 })] });
    if (foe(b).intent.kind === 'defend') guards++;
  }
  assert.ok(guards > 8 && guards < 32, `${guards} of 60`);
  assert.equal(foe(battleWith({ enemies: [wolf(1, { health: 4 })] })).intent.kind, 'attack', 'not below half: it attacks');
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
  const end = d.act({ type: 'strike', target: 1 });
  assert.deepEqual([end.ok, end.outcome, end.events.at(-1).type], [true, 'defeated', 'battleDefeated']);
  assert.equal(d.player().health, 0);
  assert.equal(d.act({ type: 'strike', target: 1 }).reason, 'over');
});

// ---------------------------------------------------------------- saves

test('save round trip: a restored battle plays on identically', () => {
  const b = battleWith({ player: { cards: { slash: 3, lunge: 1, brace: 2, sidestep: 1 }, pack: { herbs: 2 } }, enemies: [wolf(1), enemy('boar', 2)] });
  b.act(b.options()[0]);
  const r = restoreBattle(JSON.parse(JSON.stringify(b.serialize())), SEED);
  assert.ok(r.ok, r.error);
  const c = r.battle;
  for (let i = 0; i < 20 && !b.outcome(); i++) {
    const a = b.options().filter((x) => x.type !== 'flee').at(-1);
    assert.deepEqual(c.act(a), b.act(a));
  }
  assert.deepEqual(c.serialize(), b.serialize());
});

test('restore refuses bad saves', () => {
  const good = battleWith().serialize();
  const cases = [
    [null, /not an object/],
    [{ ...good, version: 99 }, /version/],
    [{ ...good, version: 5 }, /version/],
    [{ ...good, rules: { noFlee: 'yes', thorns: 0, halfHeal: [] } }, /noFlee/],
    [{ ...good, enemies: [{ ...good.enemies[0], maxHealth: 1 }] }, /maximum health/],
    [{ ...good, enemies: [{ ...good.enemies[0], maxHealth: 99 }] }, /maximum health/],
    [{ ...good, enemies: [{ ...good.enemies[0], attack: 0 }] }, /attack/],
    [{ ...good, enemies: [{ ...good.enemies[0], charge: 2 }] }, /charge/],
    [{ ...good, enemies: [{ ...good.enemies[0], turns: -1 }] }, /turns/],
    [{ ...good, enemies: [{ ...good.enemies[0], home: null }] }, /home/],
    [{ ...good, origin: null }, /origin/],
    [{ ...good, turn: 0 }, /turn/],
    [{ ...good, outcome: 'draw' }, /outcome/],
    [{ ...good, player: { ...good.player, health: 99 } }, /health is impossible/],
    [{ ...good, player: { ...good.player, health: 0 } }, /does not fit the outcome/],
    [{ ...good, player: { ...good.player, dodge: -1 } }, /dodge/],
    [{ ...good, player: { ...good.player, pack: { wood: 1 } } }, /pack/],
    [{ ...good, enemies: [] }, /needs enemies/],
    [{ ...good, enemies: [{ ...good.enemies[0], type: 'dragon' }] }, /unknown/],
    [{ ...good, enemies: [good.enemies[0], good.enemies[0]] }, /distinct/],
    [{ ...good, enemies: [{ ...good.enemies[0], intent: null }] }, /intent/],
    [{ ...good, enemies: [{ ...good.enemies[0], intent: { kind: 'move' } }] }, /intent/],
    [{ ...good, enemies: [{ ...good.enemies[0], health: 0 }] }, /outcome/],
    [{ ...good, hand: ['slash', 'slash', 'slash', 'slash'] }, /too big/],
    [{ ...good, draw: ['walk'] }, /battle cards/],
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

test('fuzz: random battles stay consistent and round-trip at every turn; scrambled saves never throw', () => {
  const rng = createRng(99);
  const kinds = ['wolf', 'boar', 'skeleton'];
  for (let n = 0; n < 40; n++) {
    const enemies = Array.from({ length: rng.int(1, 3) }, (_, i) => enemy(kinds[rng.int(0, 2)], i + 1));
    const b = createBattle({ seedNumber: n, origin: O, player: you({ cards: { slash: 3, lunge: 1, cleave: 1, brace: 2, holdFast: 1, sidestep: 1 }, pack: { herbs: 1 } }), enemies });
    for (let t = 0; t < 40 && !b.outcome(); t++) {
      const opts = b.options();
      assert.ok(opts.length > 0, 'there is always something to do');
      for (const a of opts) assert.ok(b.check(a).ok);
      const r = b.act(opts[rng.int(0, opts.length - 1)]);
      assert.ok(r.ok);
      const p = b.player();
      assert.ok(p.health >= 0 && p.health <= p.maxHealth);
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
