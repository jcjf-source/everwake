/**
 * Packs (data/encounters.js PACKS): beasts that roam the far country
 * together. Where the world puts them, how they notice, follow and give up
 * as one, who comes to the fight, how they read beforehand, and a save.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hexDistance, hexNeighbors, hexesInRange } from '../src/world/hex.js';
import { createWorld } from '../src/world/world.js';
import { createGame, createTurnSystem } from '../src/core/game.js';
import { COUNTRIES } from '../src/data/countries.js';
import { ENEMY_TYPES } from '../src/data/enemies.js';
import { PACK, PACKS, validatePacks } from '../src/data/encounters.js';
import { CELL_CHANCE } from '../src/world/enemyPlacement.js';
import { createCombatReactions } from '../src/systems/battleFlow.js';
import { eliteOf, enemyAttackOf, enemyMaxHealth } from '../src/systems/bands.js';
import { sealedFoe } from '../src/systems/keepers.js';
import { SEALED } from '../src/data/expeditionTuning.js';
import { attackOptions, packOf, shiesFrom, withPack } from '../src/systems/enemies.js';
import { spoilsKindOf } from '../src/systems/sites.js';
import { packScore, threatScore, threatOf, THREATS } from '../src/systems/threat.js';
import { tierDefOf, tierIndexOf } from '../src/world/tiers.js';
import { restoreGame, serializeGame } from '../src/systems/persistence.js';
import * as enemyText from '../src/ui/enemyText.js';

const R = 40;
const world = createWorld('everwake', R);
/** `game` saved and loaded (as a first expedition: these games have no reports of an earlier one). */
const roundTrip = (game) => {
  game.expedition.number = 1;
  return restoreGame(JSON.parse(JSON.stringify(serializeGame(game, { savedAt: 'x' }))), { radius: R, makeWorld: () => world });
};
/** The packs of world `w`, as lists of its spawns. */
const packsOf = (w) => Object.values(w.enemySpawns.filter((e) => e.pack !== undefined).reduce((by, e) => { (by[e.pack] ??= []).push(e); return by; }, {}));

/** A game with a pack and nothing else that roams, the player `far` hexes from one of it on open ground. */
function nearPack(far, pick = () => true) {
  const game = createGame(world);
  for (const group of packsOf(world).filter(pick)) {
    const ids = group.map((s) => s.id);
    for (const at of hexesInRange(group[0], far + 2)) {
      const near = Math.min(...group.map((e) => hexDistance(e, at)));
      if (near !== far || !world.has(at) || !world.isWalkable(at) || world.poiAt(at) || world.tileAt(at).terrain.endsWith('Water') || hexDistance(at, world.sanctuary) < 6) continue;
      for (const e of game.enemies.list) if (!ids.includes(e.id)) e.health = 0;
      game.player.position = { q: at.q, r: at.r };
      game.player.health = game.player.maxHealth = 400;
      game.memory.observe(at, 4);
      game.expedition.number = 2; // (On the first a pack keeps its distance.)
      return { game, turns: createTurnSystem({ reactions: createCombatReactions() }), pack: game.enemies.list.filter((e) => ids.includes(e.id)) };
    }
  }
  throw new Error('no pack with open ground round it');
}

test('the packs are valid, and the land fills further out: none near home, more of everything beyond', () => {
  assert.deepEqual(validatePacks(), []);
  assert.ok(validatePacks({ ...PACKS, nowhere: [] }).length > 0);
  assert.ok(validatePacks({ ...PACKS, emberwood: [[1, ['wolf', 'gloamcap']]] }).some((p) => p.includes('does not roam there')));
  assert.equal(PACK.share[0], 0);
  assert.ok(CELL_CHANCE[0] < CELL_CHANCE[1] && CELL_CHANCE[1] < CELL_CHANCE[2]);
  const groups = packsOf(world);
  assert.ok(groups.length >= 3, `${groups.length} packs`);
  for (const g of groups) {
    const lead = g[0];
    const { country } = world.tileAt(lead);
    assert.equal(lead.pack, lead.id, 'a pack goes by the first of it');
    const kinds = g.map((e) => e.type).sort();
    const rows = Object.values(PACKS).flat().map(([, types]) => types);
    assert.ok(g.length >= 2 && g.length <= 3 && rows.some((types) => kinds.every((k) => types.includes(k))), `${country}: ${kinds}`);
    for (const e of g) {
      assert.ok(g.every((x) => hexDistance(x, e) <= 2), 'close together');
      assert.ok(tierIndexOf(world, e) > 0 || hexDistance(e, world.sanctuary) >= 33, 'none in the Inner Wilds');
      assert.ok((ENEMY_TYPES[e.type].habitat[world.tileAt(e).terrain] ?? 0) > 0, 'each on ground of its own');
      assert.equal(e.site, undefined);
    }
  }
  // Every country past the green one has some.
  assert.deepEqual(Object.keys(PACKS).sort(), COUNTRIES.filter((c) => c.tier !== 'inner').map((c) => c.id).sort());
});

test('one of a pack is a lesser beast than one alone, and never an elite', () => {
  const game = createGame(world);
  for (const e of game.enemies.list.filter((x) => x.pack !== undefined)) {
    const def = ENEMY_TYPES[e.type];
    assert.equal(eliteOf(world, e), null);
    assert.equal(e.maxHealth, Math.round((def.health + tierDefOf(world, e.home).health) * PACK.health));
    assert.equal(e.maxHealth, enemyMaxHealth(world, e));
    assert.equal(enemyAttackOf(game, e), def.attack - PACK.attack + (sealedFoe(game, e) ? SEALED.damage : 0));
    // It holds back on the first expedition, as an elite does, and never after it.
    game.expedition.number = 1;
    assert.ok(shiesFrom(game, e));
    game.expedition.number = 2;
    assert.ok(!shiesFrom(game, e));
  }
});

test('a pack notices as one, keeps together, and all of it comes to the fight', () => {
  const { game, turns, pack } = nearPack(3);
  let seen = null;
  const before = pack.map((e) => e.mode);
  assert.ok(before.every((m) => m === 'idle'));
  for (let i = 0; i < 12 && !game.battle; i++) {
    const r = turns.perform(game, { type: 'wait' });
    assert.ok(r.ok, r.reason);
    const found = r.events.filter((e) => e.type === 'enemyDetected');
    if (found.length) {
      assert.equal(seen, null, 'told once for the lot of them');
      assert.equal(found.length, 1);
      [seen] = found;
      assert.equal(seen.pack, pack.length);
      assert.match(enemyText.describeEnemyEvent(seen), new RegExp(`^A pack of ${pack.length} has noticed you`));
      if (!game.battle) assert.ok(pack.every((e) => e.mode === 'hunting'), 'all of them hunt');
    }
  }
  assert.ok(seen, 'it noticed');
  assert.ok(game.battle, 'and came');
  assert.deepEqual(game.battle.enemies().map((e) => e.id).sort((a, b) => a - b), pack.map((e) => e.id), 'every one of it');
  // The fight saves, at a pack's strength.
  const back = roundTrip(game);
  assert.ok(back.ok, back.error);
  assert.deepEqual(back.game.battle.serialize(), game.battle.serialize());
});

test('set on one of a pack and the rest are in it; one too far off is not', () => {
  const { game, turns, pack } = nearPack(1);
  const options = attackOptions(game);
  assert.ok(options.length > 0);
  assert.equal(spoilsKindOf(game, options[0].enemy), 'pack');
  assert.match(enemyText.describeEnemyHex('Here', options[0].enemy, 'idle', null, 'pack'), /runs with a pack/);
  assert.deepEqual(withPack(game, [options[0].enemy]).map((e) => e.id).sort((a, b) => a - b), pack.map((e) => e.id));
  const r = turns.perform(game, { type: 'attack', at: options[0].at });
  assert.ok(r.ok, r.reason);
  assert.equal(game.battle.enemies().length, pack.length);

  const away = nearPack(1);
  const [first] = attackOptions(away.game).map((o) => o.enemy);
  const other = away.pack.find((e) => e !== first);
  const far = hexesInRange(away.game.player.position, 9).find((h) => hexDistance(h, away.game.player.position) > PACK.reach && world.has(h) && world.isWalkable(h) && !away.game.enemies.at(h));
  away.game.enemies.moveTo(other, far);
  assert.ok(!withPack(away.game, [first]).includes(other));
  // With the rest of it dead, it is a beast alone.
  for (const e of away.pack) if (e !== first) e.health = 0;
  assert.deepEqual(packOf(away.game, first), [first]);
  assert.notEqual(spoilsKindOf(away.game, first), 'pack');
});

test('on the first expedition a pack keeps its distance, told once, and the fight is yours to start', () => {
  const { game, turns, pack } = nearPack(2);
  game.expedition.number = 1;
  const r = turns.perform(game, { type: 'wait' });
  const shied = r.events.filter((e) => e.type === 'enemyShied');
  assert.equal(shied.length, 1);
  assert.match(enemyText.describeEnemyEvent(shied[0]), /^A pack of \d sees you and keeps its distance/);
  for (let i = 0; i < 4; i++) turns.perform(game, { type: 'wait' });
  assert.equal(game.battle, null);
  assert.ok(pack.every((e) => e.mode !== 'hunting'));
});

test('a pack gives up as one', () => {
  const { game, turns, pack } = nearPack(2);
  for (const e of pack) e.mode = 'hunting';
  // Far away, all at once.
  game.player.position = hexNeighbors(world.sanctuary).find((h) => world.isWalkable(h) && !world.poiAt(h)) ?? world.sanctuary;
  const r = turns.perform(game, { type: 'wait' });
  assert.ok(r.ok, r.reason);
  const gone = r.events.filter((e) => e.type === 'enemyDisengaged');
  assert.equal(gone.length, 1);
  assert.equal(gone[0].pack, pack.length);
  assert.match(enemyText.describeEnemyEvent(gone[0]), /^The pack /);
  assert.ok(pack.every((e) => e.mode !== 'hunting'));
});

test('a pack reads as the fight it is, whichever of it you look at, and worse than any one of it alone', () => {
  const { game, pack } = nearPack(3);
  game.player.health = game.player.maxHealth = 28;
  const words = new Set(pack.map((e) => threatOf(game, e)));
  assert.equal(words.size, 1);
  const you = { health: 28, attack: 6, defense: 1, techniques: 3 };
  const wolf = { type: 'wolf', health: 22, attack: 4 };
  assert.ok(packScore(you, [wolf, wolf]) > threatScore(you, wolf) * 2);
  assert.ok(packScore(you, [wolf, wolf, wolf]) > packScore(you, [wolf, wolf]));
  assert.equal(packScore(you, [wolf]), threatScore(you, wolf));
  for (const e of pack.slice(1)) e.health = 0;
  assert.ok(THREATS.indexOf(threatOf(game, pack[0])) <= THREATS.indexOf([...words][0]));
});

test('a pack under way is kept by a save: the same beasts, hurt and hunting', () => {
  const { game, pack } = nearPack(3);
  pack[0].health -= 3;
  for (const e of pack) e.mode = 'hunting';
  const back = roundTrip(game);
  assert.ok(back.ok, back.error);
  assert.deepEqual(back.game.enemies.list.filter((e) => e.pack !== undefined && e.health > 0).map((e) => [e.id, e.pack, e.health, e.maxHealth, e.mode]), pack.map((e) => [e.id, e.pack, e.health, e.maxHealth, e.mode]));
});
