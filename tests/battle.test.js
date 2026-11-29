/**
 * G07: the battle rules (pure, seeded, saveable). G08 connects them to the game: tests/battleScene.test.js.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hex, hexDistance, hexEquals } from '../src/world/hex.js';
import { createRng } from '../src/core/rng.js';
import { ITEMS, ITEM_IDS, slotOf } from '../src/data/items.js';
import { ENEMY_TYPES } from '../src/data/enemies.js';
import {
  BATTLE_CARDS, BATTLE_CARD_IDS, validateBattleCard, validateGearCards,
} from '../src/data/battleCards.js';
import {
  createBattle, restoreBattle, battleDeckFor, battlePlayerFrom, ARENA_RADIUS, BATTLE_HAND, ENEMY_DEFEND_BLOCK,
} from '../src/systems/battle.js';
import { CHARGE_BONUS, damageOf, playerStats } from '../src/systems/combat.js';
import { rollLoot } from '../src/world/enemyPlacement.js';
import { createPlayer } from '../src/entities/player.js';
import { createInventory } from '../src/systems/inventory.js';
import { asciiWorld } from './helpers/asciiMap.js';

// A 7×7 parallelogram holds the whole radius-3 arena around (3,3).
const OPEN = [
  '. . . . . . .',
  '. . . . . . .',
  '. . . . . . .',
  '. . . . . . .',
  '. . . . . . .',
  '. . . . . . .',
  '. . . . . . .',
];
const O = hex(3, 3);
const SEED = 4242;
const arenaOf = (rows = OPEN) => asciiWorld(rows).world;
const you = (over = {}) => ({ position: O, health: 24, maxHealth: 24, attack: 4, defense: 1, cards: {}, pack: {}, ...over });
const wolfAt = (h, id = 1, over = {}) => ({ id, type: 'wolf', position: h, home: h, ...over });
const battleWith = ({ rows = OPEN, player = {}, enemies = [wolfAt(hex(4, 3))], seedNumber = SEED } = {}) =>
  createBattle({ seedNumber, arena: arenaOf(rows), origin: O, player: you(player), enemies });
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

// ---------------------------------------------------------------- data

test('battle cards and the gear that gives them are valid', () => {
  for (const id of BATTLE_CARD_IDS) assert.deepEqual(validateBattleCard(BATTLE_CARDS[id]), [], id);
  for (const id of ITEM_IDS.filter(slotOf)) assert.deepEqual(validateGearCards(ITEMS[id]), [], id);
  assert.deepEqual(ITEMS.huntingKnife.battleCards, { slash: 3, lunge: 1 });
  assert.deepEqual(ITEMS.paddedJerkin.battleCards, { brace: 2, sidestep: 1 });
  assert.ok(validateBattleCard({ id: 'x', name: 'X', about: 'x.' }).length > 0, 'a card must do something');
  assert.ok(validateGearCards({ id: 'x', battleCards: { nope: 1 } }).length > 0);
  const p = createPlayer(O);
  assert.deepEqual(battleDeckFor(p.inventory), { slash: 3, lunge: 1, brace: 2, sidestep: 1 }, 'the starting kit');
  assert.deepEqual(battleDeckFor(createInventory()), {}, 'bare hands: basic actions only');
  const bp = battlePlayerFrom(p);
  assert.deepEqual([bp.attack, bp.defense, bp.health, bp.pack], [playerStats(p).attack, playerStats(p).defense, 24, { rations: 2, healingPotion: 1 }]);
});

// ---------------------------------------------------------------- the arena and setup

test('the arena: radius 3 around the start, terrain copied, water and mountains block, starts clamped', () => {
  const rows = OPEN.slice();
  rows[3] = '. . . . M . .'; // mountains at (4,3)
  rows[2] = '. . . f ~ . .'; // forest (3,2), shallow water (4,2)
  const b = battleWith({ rows, enemies: [wolfAt(hex(4, 3)), wolfAt(hex(9, 9), 2)] });
  const arena = b.arena();
  assert.equal(arena.length, 37);
  assert.ok(arena.every((h) => hexDistance(h, O) <= ARENA_RADIUS));
  assert.equal(arena.find((h) => h.q === 3 && h.r === 2).cover, 1);
  assert.equal(arena.find((h) => h.q === 4 && h.r === 3).open, false);
  assert.equal(arena.find((h) => h.q === 4 && h.r === 2).open, false, 'shallow water blocks');
  const [w1, w2] = b.enemies();
  assert.equal(hexDistance(w1.position, hex(4, 3)), 1, 'off the mountain, onto the nearest open hex');
  assert.ok(b.inArena(w2.position) && hexDistance(w2.position, O) === ARENA_RADIUS, 'from outside, clamped to the rim');
  assert.ok(!hexEquals(w1.position, b.player().position) && !hexEquals(w1.position, w2.position));
  // An arena at the map's edge is smaller, and the edge is an edge.
  const corner = createBattle({ seedNumber: SEED, arena: arenaOf(), origin: hex(0, 0), player: you({ position: hex(0, 0) }), enemies: [wolfAt(hex(1, 0))] });
  assert.ok(corner.arena().length < 37);
  assert.equal(corner.isEdge(hex(0, 0)), true);
  assert.throws(() => battleWith({ enemies: [] }), RangeError);
  assert.throws(() => battleWith({ enemies: [{ id: 1, type: 'dragon', position: O }] }), RangeError);
});

test('a battle is deterministic from its seed', () => {
  const play = (seedNumber) => {
    const b = battleWith({ seedNumber, player: { cards: { slash: 3, lunge: 1, brace: 2, sidestep: 1 } }, enemies: [wolfAt(hex(5, 3)), { id: 2, type: 'boar', position: hex(3, 0), home: hex(3, 0) }] });
    const log = [b.hand()];
    for (let i = 0; i < 30 && !b.outcome(); i++) {
      const o = b.options();
      const r = b.act(o.find((a) => a.type === 'card') ?? o[0]);
      log.push(r.events);
    }
    return JSON.stringify(log);
  };
  assert.equal(play(SEED), play(SEED));
  assert.notEqual(play(SEED), play(SEED + 1), 'another seed, another shuffle');
});

// ---------------------------------------------------------------- cards and basic actions

test('each card does what it says', () => {
  const wolf = ENEMY_TYPES.wolf;
  // Slash: +1 attack on an enemy beside you.
  let b = withHand(['slash', 'brace', 'brace']);
  let r = b.act({ type: 'card', index: 0, target: 1 });
  assert.equal(r.events[0].damage, damageOf(4 + 1, wolf.defense));
  assert.equal(foe(b).health, wolf.health - (4 + 1 - wolf.defense));
  // Lunge: step, then strike; or strike from where you stand.
  b = withHand(['lunge', 'brace', 'brace'], { enemies: [wolfAt(hex(5, 3))] });
  assert.equal(b.check({ type: 'card', index: 0, target: 1 }).reason, 'tooFar');
  r = b.act({ type: 'card', index: 0, to: hex(4, 3), target: 1 });
  assert.deepEqual(r.events.slice(0, 2).map((e) => e.type), ['battleStep', 'battleStrike']);
  assert.deepEqual(b.player().position, hex(4, 3));
  // Cleave: every enemy beside you, −1 attack.
  b = withHand(['cleave', 'brace', 'brace'], { enemies: [wolfAt(hex(4, 3)), wolfAt(hex(2, 3), 2), wolfAt(hex(6, 0), 3)] });
  r = b.act({ type: 'card', index: 0 });
  assert.deepEqual(r.events.filter((e) => e.type === 'battleStrike').map((e) => e.id), [1, 2]);
  // Brace and Hold Fast: block until your next turn.
  b = withHand(['brace', 'slash', 'slash']);
  r = b.act({ type: 'card', index: 0 });
  const hit = r.events.find((e) => e.type === 'battleEnemyAttack');
  assert.deepEqual([hit.block, hit.damage], [3, damageOf(wolf.attack, 1 + 3)]);
  assert.equal(b.player().block, 3);
  b.act({ type: 'step', to: hex(3, 4) });
  assert.equal(b.player().block, 0, 'gone on your next turn');
  b = withHand(['holdFast', 'slash', 'slash']);
  r = b.act({ type: 'card', index: 0 });
  assert.equal(r.events.find((e) => e.type === 'battleEnemyAttack').block, 5);
  // Sidestep: step, then block 1; it must step.
  b = withHand(['sidestep', 'slash', 'slash']);
  assert.equal(b.check({ type: 'card', index: 0 }).reason, 'blocked');
  assert.equal(b.check({ type: 'card', index: 0, to: hex(4, 3) }).reason, 'blocked', 'onto the wolf');
  r = b.act({ type: 'card', index: 0, to: hex(3, 2) });
  assert.deepEqual(r.events.slice(0, 2).map((e) => [e.type, e.block ?? null]), [['battleStep', null], ['battleBlock', 1]]);
  // The played card and the rest of the hand go to the discard; three new ones are drawn.
  b = battleWith({ player: { cards: { slash: 5, brace: 5 } } });
  assert.equal(b.hand().length, BATTLE_HAND);
  b.act({ type: 'step', to: hex(2, 3) });
  assert.deepEqual([b.hand().length, b.discardCount(), b.drawCount()], [3, 3, 4]);
});

test('the basic actions are always there: Strike, Step, Use item, Flee', () => {
  const b = withHand(['brace', 'brace', 'brace'], { player: { health: 10, pack: { herbs: 1 } } });
  const o = b.options();
  for (const type of ['strike', 'step', 'use']) assert.ok(o.some((a) => a.type === type), type);
  assert.ok(!o.some((a) => a.type === 'flee'), 'not from the middle');
  let r = b.act({ type: 'strike', target: 1 });
  assert.equal(r.events[0].damage, damageOf(4 - 1, ENEMY_TYPES.wolf.defense), 'a weak attack');
  r = b.act({ type: 'use', item: 'herbs' });
  assert.equal(r.events[0].healed, 5);
  assert.deepEqual(b.used(), { herbs: 1 });
  assert.equal(b.check({ type: 'use', item: 'herbs' }).reason, 'noItem');
  assert.equal(b.check({ type: 'use', item: 'stone' }).reason, 'notUsable');
  assert.equal(b.check({ type: 'step', to: hex(5, 3) }).reason, 'blocked', 'one hex only');
  // Bare hands: no deck, still a sensible play.
  assert.throws(() => battleWith({ player: { pack: { wood: 1 } } }), RangeError);
  const bare = battleWith({ player: { cards: {} } });
  assert.deepEqual(bare.hand(), []);
  assert.ok(bare.options().some((a) => a.type === 'strike'));
});

test('fleeing is free from an arena edge only, and ends the battle at once', () => {
  const b = battleWith({ player: { position: hex(3, 0) }, enemies: [wolfAt(hex(3, 1))] });
  assert.equal(b.isEdge(b.player().position), true);
  const health = b.player().health;
  const r = b.act({ type: 'flee' });
  assert.deepEqual([r.outcome, r.events.map((e) => e.type), b.player().health], ['fled', ['battleFled'], health]);
  assert.equal(b.act({ type: 'step', to: hex(4, 0) }).reason, 'over');
  const mid = battleWith();
  assert.equal(mid.check({ type: 'flee' }).reason, 'notEdge');
});

// ---------------------------------------------------------------- intents

test('enemies show their intent and carry it out as shown', () => {
  // Attack beside you; a miss if you step away.
  let b = battleWith();
  assert.equal(foe(b).intent.kind, 'attack');
  let r = b.act({ type: 'step', to: hex(2, 3) });
  assert.equal(r.events.find((e) => e.id === 1).type, 'battleEnemyMissed');
  // Move: wolves close in, one hex at a time.
  b = battleWith({ enemies: [wolfAt(hex(6, 3))] });
  const it = foe(b).intent;
  assert.equal(it.kind, 'move');
  r = b.act({ type: 'step', to: hex(2, 3) });
  assert.deepEqual(foe(b).position, it.to);
  assert.equal(hexDistance(foe(b).position, hex(6, 3)), 1);
  // Charge: a boar in a clear line dashes in and strikes with the charge bonus.
  b = battleWith({ enemies: [{ id: 1, type: 'boar', position: hex(6, 3), home: hex(6, 3) }] });
  assert.equal(foe(b).intent.kind, 'charge');
  // Stepping out of line: the charge runs its shown line and misses.
  r = b.act({ type: 'step', to: hex(3, 2) });
  assert.equal(r.events.find((e) => e.type === 'battleEnemyMove').charge, true);
  assert.equal(r.events.find((e) => e.id === 1 && e.type !== 'battleEnemyMove').type, 'battleEnemyMissed');
  assert.deepEqual(foe(b).position, hex(4, 3));
  // Standing your ground: it ends beside you and strikes with the charge bonus.
  b = battleWith({ player: { cards: { brace: 3 } }, enemies: [{ id: 1, type: 'boar', position: hex(6, 3), home: hex(6, 3) }] });
  r = b.act({ type: 'card', index: 0 });
  const blow = r.events.find((e) => e.type === 'battleEnemyAttack');
  assert.deepEqual([blow.charge, blow.damage], [true, damageOf(ENEMY_TYPES.boar.attack + CHARGE_BONUS, 1 + 3)]);
  assert.equal(hexDistance(foe(b).position, O), 1);
  // Skeletons are slow: they hold on odd turns and move on even ones.
  b = battleWith({ enemies: [{ id: 1, type: 'skeleton', position: hex(6, 3), home: hex(6, 3) }] });
  assert.deepEqual(foe(b).intent, { kind: 'defend', block: ENEMY_DEFEND_BLOCK });
  r = b.act({ type: 'step', to: hex(2, 3) });
  assert.equal(r.events.find((e) => e.id === 1).type, 'battleEnemyDefend');
  assert.equal(foe(b).intent.kind, 'move');
  // Defend: an enemy's block counts against your blows until it acts again.
  b = withHand(['slash', 'slash', 'slash'], { enemies: [{ id: 1, type: 'skeleton', position: hex(6, 3), home: hex(6, 3) }] });
  b.act({ type: 'step', to: hex(4, 3) });
  assert.equal(foe(b).block, ENEMY_DEFEND_BLOCK);
});

test('a hurt enemy beside you sometimes defends instead (seeded 1 in 3)', () => {
  let defends = 0;
  for (let s = 0; s < 60; s++) {
    const b = battleWith({ seedNumber: s, enemies: [wolfAt(hex(4, 3), 1, { health: 3 })] });
    const kind = foe(b).intent.kind;
    assert.ok(kind === 'attack' || kind === 'defend');
    if (kind === 'defend') defends++;
  }
  assert.ok(defends > 8 && defends < 35, `${defends} of 60`);
  const fit = battleWith({ enemies: [wolfAt(hex(4, 3))] });
  assert.equal(foe(fit).intent.kind, 'attack', 'never at full health');
});

test('cover on the defender\'s hex softens blows both ways', () => {
  const rows = OPEN.slice();
  rows[3] = '. . . d d . .'; // dense forest under you (3,3) and the wolf (4,3)
  const b = withHand(['slash', 'slash', 'slash'], { rows });
  const r = b.act({ type: 'card', index: 0, target: 1 });
  const mine = r.events.find((e) => e.type === 'battleStrike');
  const theirs = r.events.find((e) => e.type === 'battleEnemyAttack');
  assert.deepEqual([mine.cover, mine.damage], [2, damageOf(5, ENEMY_TYPES.wolf.defense + 2)]);
  assert.deepEqual([theirs.cover, theirs.damage], [2, damageOf(ENEMY_TYPES.wolf.attack, 1 + 2)]);
});

// ---------------------------------------------------------------- outcomes

test('win, with loot rolled for each enemy by its home; and defeat', () => {
  const b = withHand(['slash', 'slash', 'slash'], { enemies: [wolfAt(hex(4, 3), 7, { health: 1, home: hex(20, 5) })] });
  const r = b.act({ type: 'card', index: 0, target: 7 });
  assert.equal(r.outcome, 'won');
  assert.deepEqual(b.loot(), rollLoot(SEED, { type: 'wolf', home: hex(20, 5) }));
  assert.deepEqual(r.events.map((e) => e.type), ['battleStrike', 'battleEnemyDown', 'battleWon']);
  assert.equal(b.options().length, 0);

  const d = battleWith({ player: { health: 1 } });
  // (3,4) is still beside the wolf at (4,3): its attack lands.
  const end = d.act({ type: 'step', to: hex(3, 4) });
  assert.deepEqual([end.ok, end.outcome, end.events.at(-1).type], [true, 'defeated', 'battleDefeated']);
  assert.equal(d.player().health, 0);
  assert.equal(d.act({ type: 'step', to: hex(3, 5) }).reason, 'over');
});

// ---------------------------------------------------------------- saves

test('save round trip: a restored battle plays on identically', () => {
  const b = battleWith({ player: { cards: { slash: 3, lunge: 1, brace: 2, sidestep: 1 }, pack: { herbs: 2 } }, enemies: [wolfAt(hex(5, 2)), { id: 2, type: 'boar', position: hex(0, 3), home: hex(0, 3) }] });
  b.act(b.options()[0]);
  const r = restoreBattle(JSON.parse(JSON.stringify(b.serialize())), SEED);
  assert.ok(r.ok, r.error);
  const c = r.battle;
  for (let i = 0; i < 20 && !b.outcome(); i++) {
    const a = b.options().at(-1);
    assert.deepEqual(c.act(a), b.act(a));
  }
  assert.deepEqual(c.serialize(), b.serialize());
});

test('restore refuses bad saves', () => {
  const good = battleWith().serialize();
  const cases = [
    [null, /not an object/],
    [{ ...good, version: 99 }, /version/],
    [{ ...good, rules: { noFlee: 'yes', thorns: 0, halfHeal: [] } }, /noFlee/],
    [{ ...good, enemies: [{ ...good.enemies[0], maxHealth: 1 }] }, /maximum health/],
    [{ ...good, enemies: [{ ...good.enemies[0], maxHealth: 99 }] }, /maximum health/],
    [{ ...good, enemies: [{ ...good.enemies[0], attack: 0 }] }, /attack/],
    [{ ...good, enemies: [{ ...good.enemies[0], charge: 2 }] }, /charge/],
    [{ ...good, tiles: [] }, /arena/],
    [{ ...good, tiles: [...good.tiles, [99, 99, 'grassland']] }, /too far/],
    [{ ...good, tiles: [...good.tiles, good.tiles[0]] }, /twice/],
    [{ ...good, tiles: [[3, 3, 'lava']] }, /malformed/],
    [{ ...good, turn: 0 }, /turn/],
    [{ ...good, outcome: 'draw' }, /outcome/],
    [{ ...good, player: { ...good.player, health: 99 } }, /health is impossible/],
    [{ ...good, player: { ...good.player, health: 0 } }, /does not fit the outcome/],
    [{ ...good, player: { ...good.player, position: hex(40, 40) } }, /cannot/],
    [{ ...good, player: { ...good.player, pack: { wood: 1 } } }, /pack/],
    [{ ...good, enemies: [] }, /needs enemies/],
    [{ ...good, enemies: [{ ...good.enemies[0], type: 'dragon' }] }, /unknown/],
    [{ ...good, enemies: [good.enemies[0], good.enemies[0]] }, /distinct/],
    [{ ...good, enemies: [{ ...good.enemies[0], position: good.player.position }] }, /one hex/],
    [{ ...good, enemies: [{ ...good.enemies[0], intent: null }] }, /intent/],
    [{ ...good, enemies: [{ ...good.enemies[0], intent: { kind: 'dance' } }] }, /intent/],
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
  Object.defineProperty(hostile, 'tiles', { get() { throw new Error('boom'); }, enumerable: true });
  assert.match(restoreBattle(hostile, SEED).error, /boom/);
});

test('fuzz: random battles stay consistent and round-trip at every turn; scrambled saves never throw', () => {
  const rng = createRng(99);
  const types = ['wolf', 'boar', 'skeleton'];
  for (let n = 0; n < 40; n++) {
    const rows = OPEN.map((row) => row.split(' ').map(() => ['.', '.', '.', 'f', 'd', '~', 'M'][rng.int(0, 6)]).join(' '));
    const enemies = Array.from({ length: rng.int(1, 3) }, (_, i) => {
      const h = hex(rng.int(0, 6), rng.int(0, 6));
      return { id: i + 1, type: types[rng.int(0, 2)], position: h, home: h };
    });
    const b = createBattle({ seedNumber: n, arena: arenaOf(rows), origin: O, player: you({ cards: { slash: 3, lunge: 1, cleave: 1, brace: 2, holdFast: 1, sidestep: 1 }, pack: { herbs: 1 } }), enemies });
    for (let t = 0; t < 40 && !b.outcome(); t++) {
      const opts = b.options();
      assert.ok(opts.length > 0, 'there is always something to do');
      for (const a of opts) assert.ok(b.check(a).ok);
      const r = b.act(opts[rng.int(0, opts.length - 1)]);
      assert.ok(r.ok);
      const p = b.player();
      assert.ok(p.health >= 0 && p.health <= p.maxHealth);
      const spots = [p.position, ...b.enemies().filter((e) => e.health > 0).map((e) => e.position)].map((h) => `${h.q},${h.r}`);
      assert.equal(new Set(spots).size, spots.length, 'one per hex');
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

test('a cramped arena (G15): with no free open hex left, fighters keep their shallow-water hexes, and the save restores', () => {
  // Shallow water everywhere but one grass hex, which the player takes: the wolf stays on its own (shallow) hex.
  const rows = OPEN.map((line) => line.replace(/./g, '~'));
  rows[3] = '~ ~ ~ . ~ ~ ~';
  const b = battleWith({ rows, enemies: [wolfAt(hex(4, 3)), wolfAt(hex(2, 3), 2)] });
  assert.deepEqual(b.player().position, O);
  assert.deepEqual(foe(b, 1).position, hex(4, 3));
  assert.deepEqual(foe(b, 2).position, hex(2, 3));
  const back = restoreBattle(JSON.parse(JSON.stringify(b.serialize())), SEED);
  assert.ok(back.ok, back.error);
  // The player on shallow water too (the battle began where they waded).
  const wading = battleWith({ rows: OPEN.map((line) => line.replace(/./g, '~')), enemies: [wolfAt(hex(4, 3))] });
  assert.deepEqual(wading.player().position, O);
  assert.deepEqual(foe(wading, 1).position, hex(4, 3));
  assert.ok(restoreBattle(JSON.parse(JSON.stringify(wading.serialize())), SEED).ok);
  // Mountains and deep water still are no place to stand.
  const rock = OPEN.map((line) => line.replace(/./g, 'M'));
  assert.throws(() => battleWith({ rows: rock }), /no room/);
});

test('W08: boxed in, with nowhere to step and no enemy beside you, the player can always walk away', async () => {
  const { createBattle } = await import('../src/systems/battle.js');
  // A ring of mountains round the player's hex, with the wolf outside it: nobody can reach anybody.
  const terrainAt = (h) => {
    const d = (Math.abs(h.q) + Math.abs(h.r) + Math.abs(h.q + h.r)) / 2;
    return d === 1 ? 'mountains' : 'grassland';
  };
  const b = createBattle({
    seedNumber: 7,
    origin: { q: 0, r: 0 },
    arena: { tileAt: (h) => ({ terrain: terrainAt(h) }) },
    player: { position: { q: 0, r: 0 }, health: 20, maxHealth: 20, attack: 3, defense: 0, cards: {}, pack: {} },
    enemies: [{ id: 1, type: 'wolf', position: { q: 3, r: 0 } }],
    rules: { noFlee: true, thorns: 0, halfHeal: [] },
  });
  assert.deepEqual(b.player().position, { q: 0, r: 0 });
  assert.equal(b.check({ type: 'flee' }).ok, true, 'even with a relic that forbids fleeing');
  assert.ok(b.options().some((a) => a.type === 'flee'));
});
