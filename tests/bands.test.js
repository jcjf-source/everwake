/**
 * What the Wake's bands do to the wild (W06, systems/bands.js; built on
 * G09's threat table), and the transient enemies they bring.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hex, hexDistance, hexEquals, hexNeighbors } from '../src/world/hex.js';
import { createWorld } from '../src/world/world.js';
import { createGame, createTurnSystem, setOut } from '../src/core/game.js';
import { createCombatReactions } from '../src/systems/battleFlow.js';
import { ENEMY_TYPES } from '../src/data/enemies.js';
import { BAND_EFFECTS } from '../src/data/expeditionTuning.js';
import { SIGHT_RADIUS } from '../src/world/mapMemory.js';
import { inSanctuaryWard } from '../src/systems/enemies.js';
import {
  chargeOf, detectRangeOf, enemyAttackOf, enemyMaxHealth, postOf, bandSpawns,
} from '../src/systems/bands.js';
import { wakeOf } from '../src/systems/wake.js';
import { startBattle } from '../src/systems/battleFlow.js';
import { tierDefOf } from '../src/world/tiers.js';
import { restoreGame, serializeGame } from '../src/systems/persistence.js';

const RADIUS = 40;
const SEED = 'everwake';
const world = createWorld(SEED, RADIUS);
const opts = { radius: RADIUS, makeWorld: (s, r) => (s === SEED && r === RADIUS ? world : createWorld(s, r)) };

/** The Wake at the start of each band. */
const QUIET = 0;
const STIRRING = 25;
const RESTLESS = 50;
const SURGING = 75;
/** Set the Wake (and its peak, as a real expedition would have it). */
function setWake(game, wake) {
  game.expedition.wake = wake;
  game.expedition.tally.peakWake = Math.max(game.expedition.tally.peakWake, wake);
}

/** A fresh game in the shared world, standing on `at` (mapped and walked). */
function setup(at = null) {
  const game = createGame(world);
  if (at) moveTo(game, at);
  return { game, turns: createTurnSystem({ reactions: createCombatReactions() }) };
}
function moveTo(game, at) {
  game.player.position = { q: at.q, r: at.r };
  game.memory.observe(at, SIGHT_RADIUS);
  game.memory.markWalked(at);
}
const enemyOf = (game, type) => game.enemies.list.find((e) => e.type === type && !e.transient);

/** A quiet hex just outside the ward: walkable, no POI, nobody within 6 hexes. */
function quietSpot(game) {
  const s = world.sanctuary;
  for (let d = 2; d <= 8; d++) {
    for (const h of world.enemySpawns.length ? hexRingOf(s, d) : []) {
      if (!world.has(h) || !world.isWalkable(h) || world.poiAt(h) || inSanctuaryWard(world, h)) continue;
      const t = world.tileAt(h).terrain;
      if (t === 'shallowWater' || t === 'deepWater') continue;
      if (game.enemies.list.some((e) => e.health > 0 && hexDistance(e.position, h) <= 6)) continue;
      if (!hexNeighbors(h).some((n) => world.isWalkable(n) && !inSanctuaryWard(world, n) && !world.poiAt(n))) continue;
      return h;
    }
  }
  throw new Error('no quiet spot');
}
function hexRingOf(c, d) {
  const out = [];
  for (let q = -d; q <= d; q++) for (let r = Math.max(-d, -q - d); r <= Math.min(d, -q + d); r++) {
    const h = hex(c.q + q, c.r + r);
    if (hexDistance(h, c) === d) out.push(h);
  }
  return out;
}

// ---------------------------------------------------------------- threat 0 and each level

test('Quiet is the world as it was: the same detection, charge, damage and home', () => {
  const { game } = setup();
  assert.equal(wakeOf(game), 0);
  setWake(game, STIRRING - 1);
  for (const e of game.enemies.list.slice(0, 30)) {
    const def = ENEMY_TYPES[e.type];
    assert.equal(detectRangeOf(game, e), def.detectRange);
    assert.equal(chargeOf(game, e), def.charge ?? 0);
    assert.ok(hexEquals(postOf(game, e), e.home));
  }
  const near = { type: 'wolf', home: world.sanctuary };
  assert.equal(enemyAttackOf(game, near), ENEMY_TYPES.wolf.attack, 'an Inner Wilds wolf while Quiet');
  game.expedition.status = 'ended';
  game.expedition.wake = SURGING;
  assert.equal(wakeOf(game), 0, 'between expeditions there is no Wake');
  assert.equal(detectRangeOf(game, near), ENEMY_TYPES.wolf.detectRange, 'and no band');
});

test('Stirring: enemies notice you from 1 hex further, never beyond your sight', () => {
  const { game } = setup();
  const boar = enemyOf(game, 'boar');
  const wolf = enemyOf(game, 'wolf');
  setWake(game, STIRRING);
  assert.equal(detectRangeOf(game, boar), ENEMY_TYPES.boar.detectRange + BAND_EFFECTS.detectBonus);
  assert.equal(detectRangeOf(game, wolf), SIGHT_RADIUS, 'a wolf already sees as far as you: capped');
  game.progress.upgrades.cartographer = 1;
  assert.equal(detectRangeOf(game, wolf), ENEMY_TYPES.wolf.detectRange + 1, 'wider sight lifts the cap');
  delete game.progress.upgrades.cartographer;
  game.progress.upgrades.pathfinder = 1;
  assert.equal(detectRangeOf(game, boar), ENEMY_TYPES.boar.detectRange + BAND_EFFECTS.detectBonus - 1, 'stealth still counts');
});

test('Stirring in play: a boar 4 hexes away notices you only once the land has stirred', () => {
  for (const wake of [QUIET, STIRRING]) {
    const { game, turns } = setup();
    const boar = enemyOf(game, 'boar');
    const spot = hexRingOf(boar.home, 4)
      .find((h) => world.has(h) && world.isWalkable(h) && !game.enemies.at(h) && !inSanctuaryWard(world, h)
        && !game.enemies.list.some((e) => e !== boar && e.health > 0 && hexDistance(e.position, h) <= 5));
    assert.ok(spot, 'a quiet hex 4 from a boar');
    moveTo(game, spot);
    setWake(game, wake);
    const r = turns.perform(game, { type: 'wait' });
    assert.equal(r.ok, true);
    assert.equal(boar.mode, wake === QUIET ? 'idle' : 'hunting', `Wake ${wake}`);
  }
});

test('Restless: an extra beast after each site, beyond your sight, on seeded suitable hexes, and transient', () => {
  const { game } = setup();
  const at = quietSpot(game);
  moveTo(game, at);
  setWake(game, RESTLESS - 1);
  assert.deepEqual(bandSpawns(game), [], 'none below Restless');
  setWake(game, RESTLESS);
  game.expedition.tally.explored = 3;
  const before = game.enemies.list.length;
  const twin = setup(at).game;
  setWake(twin, RESTLESS);
  twin.expedition.tally.explored = 3;
  const events = bandSpawns(game);
  assert.ok(events.length >= BAND_EFFECTS.spawnsPerSite);
  assert.deepEqual(bandSpawns(twin), events, 'seeded: the same seed, expedition and site count give the same spawns');
  for (const e of events.filter((x) => !x.pair)) {
    assert.equal(e.type, 'enemySpawned');
    assert.equal(e.transient, true);
    const d = hexDistance(e.at, at);
    assert.ok(d > SIGHT_RADIUS && d <= SIGHT_RADIUS + BAND_EFFECTS.spawnBeyondSight + 1, `beyond sight: ${d}`);
    const tile = world.tileAt(e.at).terrain;
    assert.ok(ENEMY_TYPES[e.enemy].habitat[tile] > 0, `${e.enemy} suits ${tile}`);
    assert.ok(!world.poiAt(e.at) && world.isWalkable(e.at) && !inSanctuaryWard(world, e.at));
    const enemy = game.enemies.at(e.at);
    assert.equal(enemy.transient, true);
    assert.equal(enemy.mode, 'idle');
  }
  assert.equal(game.enemies.list.length, before + events.length);
  twin.expedition.tally.explored = 4;
  assert.notDeepEqual(bandSpawns(twin).map((e) => e.at), [], 'the next site spawns again');
});

test('Restless: wolves come in pairs and boars charge from 1 hex further', () => {
  const { game } = setup();
  const boar = enemyOf(game, 'boar');
  setWake(game, STIRRING);
  assert.equal(chargeOf(game, boar), ENEMY_TYPES.boar.charge);
  setWake(game, RESTLESS);
  assert.equal(chargeOf(game, boar), ENEMY_TYPES.boar.charge + BAND_EFFECTS.boarChargeBonus);
  assert.equal(chargeOf(game, enemyOf(game, 'wolf')), 0, 'wolves do not charge');
  // Find a site whose spawn is a wolf: it brings a second.
  const at = quietSpot(game);
  moveTo(game, at);
  let pair = null;
  for (let n = 1; n < 60 && !pair; n++) {
    const g = setup(at).game;
    setWake(g, RESTLESS);
    g.expedition.tally.explored = n;
    const ev = bandSpawns(g);
    if (ev[0]?.enemy === 'wolf') pair = { ev, g, n };
  }
  assert.ok(pair, 'some site spawns a wolf');
  assert.equal(pair.ev.length, 2);
  assert.deepEqual([pair.ev[1].enemy, pair.ev[1].pair, hexDistance(pair.ev[0].at, pair.ev[1].at)], ['wolf', true, 1]);
});

test('Restless in play: a boar charges from 4 hexes in a clear line', () => {
  const { game } = setup();
  const boar = game.enemies.list.find((e) => e.type === 'boar' && [0, 1, 2, 3, 4, 5].some((d) => lineClear(e.home, d, 4)));
  const d = [0, 1, 2, 3, 4, 5].find((i) => lineClear(boar.home, i, 4));
  const target = stepFrom(boar.home, d, 4);
  moveTo(game, target);
  boar.mode = 'hunting';
  setWake(game, STIRRING);
  const { chargePath } = enemiesApi;
  assert.equal(chargePath(game, boar), null, 'while Stirring a boar charges from 3');
  setWake(game, RESTLESS);
  assert.equal(chargePath(game, boar).length, 3, 'once Restless it dashes 3 hexes to end beside you');
});
const enemiesApi = await import('../src/systems/enemies.js');
function stepFrom(h, d, n) { let x = h; for (let i = 0; i < n; i++) x = hexNeighbors(x)[d]; return x; }
function lineClear(h, d, n) {
  for (let i = 1; i <= n; i++) {
    const x = stepFrom(h, d, i);
    if (!world.has(x) || !world.isWalkable(x) || inSanctuaryWard(world, x) || world.enemySpawns.some((s) => hexEquals(s, x))) return false;
  }
  return true;
}

test('Restless: skeletons leave their ruins for posts beside other ruins, moving on after each site', () => {
  const { game, turns } = setup();
  const skeletons = game.enemies.list.filter((e) => e.type === 'skeleton');
  setWake(game, STIRRING);
  for (const s of skeletons) assert.ok(hexEquals(postOf(game, s), s.home));
  setWake(game, RESTLESS);
  const posts = new Set();
  for (let n = 0; n < 12; n++) {
    game.expedition.tally.explored = n;
    for (const s of skeletons) {
      const p = postOf(game, s);
      assert.ok(hexDistance(p, s.home) <= BAND_EFFECTS.skeletonRoamRange);
      const besideRuin = hexNeighbors(p).some((h) => world.poiAt(h)?.type === 'ruins');
      assert.ok(hexEquals(p, s.home) || besideRuin, 'a post is beside a ruin');
      posts.add(`${s.id}:${p.q},${p.r}`);
    }
  }
  assert.ok(posts.size > skeletons.length, 'skeletons move between posts from site to site');
  // In play: an idle skeleton walks toward its post.
  game.expedition.tally.explored = [...Array(12).keys()].find((n) => { game.expedition.tally.explored = n; return skeletons.some((s) => !hexEquals(postOf(game, s), s.home)); });
  const walker = skeletons.find((s) => !hexEquals(postOf(game, s), s.home));
  const post = postOf(game, walker);
  const d0 = hexDistance(walker.position, post);
  for (let i = 0; i < 4; i++) turns.perform(game, { type: 'wait' });
  assert.equal(walker.mode, 'idle');
  assert.ok(hexDistance(walker.position, post) < d0, 'it heads for its post');
});

test('Surging: enemies deal +1 damage, on the map and in battle', () => {
  const { game } = setup();
  const wolf = { type: 'wolf', home: world.sanctuary };
  for (const [wake, extra] of [[RESTLESS, 0], [SURGING - 1, 0], [SURGING, BAND_EFFECTS.damage], [140, BAND_EFFECTS.damage]]) {
    setWake(game, wake);
    assert.equal(enemyAttackOf(game, wolf), ENEMY_TYPES.wolf.attack + extra, `Wake ${wake}`);
  }
  // In battle: a foe met while Surging hits 1 harder.
  const fresh = setup();
  const at = quietSpot(fresh.game);
  moveTo(fresh.game, at);
  setWake(fresh.game, SURGING);
  const spot = hexNeighbors(at).find((h) => world.isWalkable(h) && !world.poiAt(h) && !fresh.game.enemies.at(h) && !inSanctuaryWard(world, h));
  const e = fresh.game.enemies.add('wolf', spot, fresh.game.enemies.nextId, { transient: true, mode: 'hunting' });
  startBattle(fresh.game, [e]);
  const foe = fresh.game.battle.enemies().find((x) => x.id === e.id);
  assert.equal(foe.attack, enemyAttackOf(fresh.game, e));
  assert.equal(foe.attack, ENEMY_TYPES.wolf.attack + tierDefOf(world, e.home).damage + BAND_EFFECTS.damage);
  assert.equal(foe.maxHealth, enemyMaxHealth(world, foe), 'health is not raised by the Wake');
});

// ---------------------------------------------------------------- transient enemies

test('transient enemies are removed on return, the Wake goes back to 0, the others are reset as before', () => {
  const { game, turns } = setup();
  const at = quietSpot(game);
  moveTo(game, at);
  setWake(game, RESTLESS);
  game.expedition.tally.explored = 2;
  const spawned = bandSpawns(game);
  assert.ok(spawned.length >= 1);
  const ids = spawned.map((e) => e.id);
  const original = game.enemies.list.filter((e) => !e.transient).length;
  moveTo(game, hex(world.sanctuary.q + 1, world.sanctuary.r));
  assert.equal(turns.perform(game, { type: 'wait' }).ok, true);
  const r = turns.perform(game, { type: 'return' });
  assert.equal(r.ok, true, r.reason);
  assert.equal(game.expedition.wake, 0);
  assert.equal(game.enemies.list.some((e) => ids.includes(e.id)), false);
  for (const id of ids) assert.equal(game.enemies.list.find((e) => e.id === id), undefined);
  assert.equal(game.enemies.list.length, original);
  setOut(game);
  assert.equal(game.enemies.list.length, original);
  assert.equal(game.enemies.nextId, world.enemySpawns.length, 'ids start again after the spawns');
});

test('the save round trip keeps transient enemies; bad transient enemies are refused', () => {
  const { game } = setup();
  const at = quietSpot(game);
  moveTo(game, at);
  setWake(game, RESTLESS);
  game.expedition.tally.explored = 5;
  bandSpawns(game);
  const extra = game.enemies.list.filter((e) => e.transient);
  assert.ok(extra.length >= 1);
  extra[0].health -= 1;
  const saved = serializeGame(game, { savedAt: 'x' });
  assert.equal(saved.enemies.version, 2);
  assert.equal(saved.enemies.transient.length, extra.length);
  assert.equal(saved.enemies.list.length, world.enemySpawns.length);
  const back = restoreGame(JSON.parse(JSON.stringify(saved)), opts);
  assert.equal(back.ok, true, back.error);
  assert.deepEqual(serializeGame(back.game, { savedAt: 'x' }), saved);
  const t = back.game.enemies.list.find((e) => e.id === extra[0].id);
  assert.deepEqual([t.transient, t.type, t.health], [true, extra[0].type, extra[0].health]);
  assert.equal(back.game.enemies.at(t.position), t);

  const variants = [
    [(d) => { d.enemies.transient[0][0] = 0; }, /already used/],
    [(d) => { d.enemies.transient[0][1] = 'dragon'; }, /unknown type/],
    [(d) => { d.enemies.transient[0][6] = 99; }, /impossible health/],
    [(d) => { d.enemies.transient[0][2] = world.sanctuary.q; d.enemies.transient[0][3] = world.sanctuary.r; }, /impossible home/],
    [(d) => { d.enemies.transient[0][4] = d.player.position.q; d.enemies.transient[0][5] = d.player.position.r; }, /enemy stands on the player/],
    [(d) => { d.enemies.transient = 'x'; }, /must be a list/],
    [(d) => { d.enemies.transient[0] = [1, 2]; }, /each transient enemy/],
  ];
  for (const [change, re] of variants) {
    const d = JSON.parse(JSON.stringify(saved));
    change(d);
    const out = restoreGame(d, opts);
    assert.equal(out.ok, false);
    assert.match(out.error, re);
  }
  // Version 1 of the roster (before G09) still loads, with no transient enemies.
  const old = JSON.parse(JSON.stringify(saved));
  old.enemies = { version: 1, list: old.enemies.list };
  const v1 = restoreGame(old, opts);
  assert.equal(v1.ok, true, v1.error);
  assert.equal(v1.game.enemies.list.some((e) => e.transient), false);
});

test('a transient enemy saved between expeditions is refused', () => {
  const { game, turns } = setup();
  moveTo(game, hex(world.sanctuary.q + 1, world.sanctuary.r));
  turns.perform(game, { type: 'wait' });
  assert.equal(turns.perform(game, { type: 'return' }).ok, true);
  const saved = serializeGame(game, { savedAt: 'x' });
  const far = world.enemySpawns.at(-1);
  const spot = hexNeighbors(far).find((h) => world.isWalkable(h) && !world.poiAt(h) && !world.enemySpawns.some((s) => hexEquals(s, h)));
  saved.enemies.transient = [[world.enemySpawns.length, 'wolf', spot.q, spot.r, spot.q, spot.r, 8, 'idle']];
  assert.match(restoreGame(saved, opts).error, /transient enemies are saved between expeditions/);
});
