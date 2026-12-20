/**
 * Sealed ground (data/expeditionTuning.js SEALED, systems/keepers.js
 * sealedCountries): while the keepers stand, the land beyond the first keep
 * is held by their seals. Its beasts hit harder and keep raising their
 * block, until enough seals are broken. Nothing is shut.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hex, hexNeighbors } from '../src/world/hex.js';
import { createWorld } from '../src/world/world.js';
import { keeperSites } from '../src/world/enemyPlacement.js';
import { COUNTRIES } from '../src/data/countries.js';
import { ENEMY_TYPES } from '../src/data/enemies.js';
import { KEEPERS, SEALED } from '../src/data/expeditionTuning.js';
import { createGame } from '../src/core/game.js';
import { createBattle, NO_RULES } from '../src/systems/battle.js';
import { startBattle } from '../src/systems/battleFlow.js';
import { enemyAttackOf } from '../src/systems/bands.js';
import { keepersOf, sealedCountries, sealedFoe, isSealedAt } from '../src/systems/keepers.js';
import { threatScore } from '../src/systems/threat.js';
import { restoreGame, serializeGame } from '../src/systems/persistence.js';

const R = 85;
const world = createWorld('everwake', R);
const opts = { radius: R, makeWorld: () => world };
const MIDS = COUNTRIES.filter((c) => c.tier === 'mid').map((c) => c.id);
const DEEPS = COUNTRIES.filter((c) => c.tier === 'deep').map((c) => c.id);
/** The keepers in keeperSites' order: the first keep's first. */
const inOrder = (game) => keeperSites(world.seedNumber, world).map((p) => keepersOf(game).find((k) => k.site.q === p.q && k.site.r === p.r));

test('the numbers: sealed ground is harder, and opens no later than the stair does', () => {
  assert.ok(SEALED.damage > 0 && SEALED.block > 0);
  assert.ok(SEALED.mid >= 1 && SEALED.mid <= SEALED.deep && SEALED.deep <= KEEPERS.needed);
});

test('at first only the Greenwood and the first keep\'s country are open; one seal opens the Mid Wilds, two the deep', () => {
  const game = createGame(world);
  const [first, second, third] = inOrder(game);
  const home = world.countryAt(first.site);
  assert.ok(MIDS.includes(home));
  let sealed = sealedCountries(game);
  assert.ok(!sealed.has('greenwood') && !sealed.has(home));
  for (const id of [...MIDS.filter((c) => c !== home), ...DEEPS]) assert.ok(sealed.has(id), id);
  // Any keeper counts, not only the first: here the third falls first.
  third.health = 0;
  sealed = sealedCountries(game);
  for (const id of MIDS) assert.ok(!sealed.has(id), id);
  // The deep stays sealed, save a country that holds a keep.
  const kept = new Set(keepersOf(game).map((k) => world.countryAt(k.site)));
  for (const id of DEEPS) assert.equal(sealed.has(id), !kept.has(id), id);
  second.health = 0;
  assert.equal(sealedCountries(game).size, 0);
});

test('a beast at home in sealed ground hits harder; a keeper, a lord and the Hound do not change', () => {
  const game = createGame(world);
  const beast = game.enemies.list.find((e) => !e.site && e.pack === undefined && sealedFoe(game, e));
  assert.ok(beast && isSealedAt(game, beast.home));
  const before = enemyAttackOf(game, beast);
  for (const k of keepersOf(game)) k.health = 0;
  assert.ok(!sealedFoe(game, beast));
  assert.equal(enemyAttackOf(game, beast), before - SEALED.damage);
  const fresh = createGame(world);
  for (const k of keepersOf(fresh)) assert.ok(!sealedFoe(fresh, k), 'a keeper is its own');
  const lord = fresh.enemies.list.find((e) => ENEMY_TYPES[e.type].lord && isSealedAt(fresh, e.home));
  assert.ok(lord && !sealedFoe(fresh, lord), 'a lord is its own');
  assert.ok(!sealedFoe(fresh, { type: 'hound', home: beast.home }), 'the Hound hunts as ever');
});

test('in a fight a sealed beast starts with its block and takes it up again after each of its turns', () => {
  const b = createBattle({
    seedNumber: 77, origin: hex(3, 3), rules: NO_RULES,
    player: { health: 300, maxHealth: 300, attack: 6, defense: 1, focus: 3, cards: {}, pack: {} },
    enemies: [{ id: 1, type: 'wolf', home: hex(5, 3), sealed: true }, { id: 2, type: 'wolf', home: hex(5, 4) }],
  });
  const [sealed, plain] = b.enemies();
  assert.deepEqual([sealed.sealed, sealed.block, plain.sealed, plain.block], [true, SEALED.block, false, 0]);
  const r = b.act({ type: 'endTurn' });
  assert.ok(r.events.some((e) => e.type === 'battleEnemyDefend' && e.id === 1 && e.affix === 'sealed' && e.block === SEALED.block));
  assert.ok(!r.events.some((e) => e.type === 'battleEnemyDefend' && e.id === 2 && e.affix === 'sealed'));
  assert.ok(b.enemies()[0].block >= SEALED.block);
  assert.throws(() => createBattle({
    seedNumber: 77, origin: hex(3, 3), rules: NO_RULES,
    player: { health: 30, maxHealth: 30, attack: 6, defense: 1, cards: {}, pack: {} },
    enemies: [{ id: 1, type: 'wolf', home: hex(5, 3), sealed: 'yes' }],
  }), /sealed/);
});

test('a fight on the map carries the seal, a save keeps it, and a save that lies about it is refused', () => {
  const game = createGame(world);
  const beast = game.enemies.list.find((e) => !e.site && e.pack === undefined && !e.elite && sealedFoe(game, e)
    && hexNeighbors(e.position).some((h) => world.isWalkable(h) && !game.enemies.at(h)));
  game.player.position = { ...hexNeighbors(beast.position).find((h) => world.isWalkable(h) && !game.enemies.at(h)) };
  beast.mode = 'hunting';
  startBattle(game, [beast]);
  const b = game.battle.enemies().find((e) => e.id === beast.id);
  assert.equal(b.sealed, true);
  assert.equal(b.attack, enemyAttackOf(game, beast));
  const saved = JSON.parse(JSON.stringify(serializeGame(game, { savedAt: 'x' })));
  const back = restoreGame(JSON.parse(JSON.stringify(saved)), opts);
  assert.ok(back.ok, back.error);
  assert.equal(back.game.battle.enemies().find((e) => e.id === beast.id).sealed, true);
  delete saved.battle.enemies.find((e) => e.id === beast.id).sealed;
  assert.match(restoreGame(saved, opts).error, /wrong strength/);
});

test('a keeper that falls in a fight breaks its seal when the fight is over, not under the foes beside it', () => {
  const game = createGame(world);
  const [first] = inOrder(game);
  const before = [...sealedCountries(game)];
  first.health = 0;
  game.battle = { enemies: () => [{ id: first.id }], reserve: () => [] };
  assert.deepEqual([...sealedCountries(game)], before);
  game.battle = null;
  assert.ok(sealedCountries(game).size < before.length);
});

test('the threat word counts the block a sealed beast keeps raising', () => {
  // (A build that needs more than a turn or two for it, or the block is never met.)
  const you = { health: 30, attack: 2, defense: 0, techniques: 0 };
  const foe = { type: 'boar', health: 60, maxHealth: 60, attack: 8 };
  assert.ok(threatScore(you, { ...foe, sealed: true }) > threatScore(you, foe));
});
