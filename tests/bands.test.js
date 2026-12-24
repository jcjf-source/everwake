/**
 * What the Wake's bands do to the wild (W06, systems/bands.js; built on
 * G09's threat table), and the transient enemies they bring.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hex, hexDistance, hexEquals, hexNeighbors, hexesInRange } from '../src/world/hex.js';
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
import { tierDefOf, tierOf as tierOfHex } from '../src/world/tiers.js';
import { LINEUPS, LINEUP_COUNT, lineupFor, validateLineups } from '../src/data/encounters.js';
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
  assert.equal(detectRangeOf(game, wolf), SIGHT_RADIUS, 'Cartographer does not make you easier to notice');
  delete game.progress.upgrades.cartographer;
  game.progress.upgrades.pathfinder = 1;
  assert.equal(detectRangeOf(game, boar), ENEMY_TYPES.boar.detectRange + BAND_EFFECTS.detectBonus - 1, 'stealth still counts');
});

test('Stirring in play: a boar 4 hexes away notices you only once the land has stirred', () => {
  for (const wake of [QUIET, STIRRING]) {
    const { game, turns } = setup();
    // A roaming boar (a guard notices nothing) with open ground all the way round it, so nothing but the land decides.
    const quiet = (b) => hexRingOf(b.home, 4)
      .find((h) => world.has(h) && world.isWalkable(h) && !game.enemies.at(h) && !inSanctuaryWard(world, h)
        && !game.enemies.list.some((e) => e !== b && e.health > 0 && hexDistance(e.position, h) <= 5));
    const open = (b) => hexesInRange(b.home, 2).every((h) => world.isWalkable(h));
    const boar = game.enemies.list.find((e) => e.type === 'boar' && !e.site && !e.elite && open(e) && quiet(e));
    assert.ok(boar, 'a boar with a quiet hex 4 from it');
    const spot = quiet(boar);
    game.player.health = 3; // hurt, so no boar reads you as beneath it and shies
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
});

test('the Wake brings line-ups: pairs at Restless, three at Surging, never the same twice running', () => {
  assert.deepEqual(validateLineups(), []);
  // A warden husk comes only in the Mid Wilds and beyond, and with one other at most.
  for (const band of Object.values(LINEUPS)) {
    assert.ok(band.inner.every((row) => !row.includes('husk')), 'no husk in the Inner Wilds');
    for (const tier of ['mid', 'deep']) {
      assert.ok(band[tier].some((row) => row.includes('husk')), `a husk comes in the ${tier}`);
      assert.ok(band[tier].every((row) => !row.includes('husk') || row.length === 2), 'a husk is never one of three');
    }
  }
  const { game } = setup();
  const at = quietSpot(game);
  moveTo(game, at);
  const at_ = (wake, n) => {
    const g = setup(at).game;
    setWake(g, wake);
    g.expedition.tally.explored = n;
    return bandSpawns(g);
  };
  const names = (ev) => ev.map((e) => e.enemy);
  const seen = [];
  for (let n = 1; n <= LINEUP_COUNT; n++) {
    const ev = at_(RESTLESS, n);
    if (!ev.length) continue; // no room on any sampled hex
    assert.ok(ev.length <= 2);
    assert.equal(ev[0].pair, false);
    if (ev[1]) assert.deepEqual([ev[1].pair, hexDistance(ev[0].at, ev[1].at)], [true, 1]);
    const tier = tierOfHex(world, ev[0].at);
    const row = LINEUPS.restless[tier].find((r) => r[0] === ev[0].enemy && (!ev[1] || r[1] === ev[1].enemy));
    assert.ok(row, `${names(ev)} is a ${tier} line-up`);
    seen.push(names(ev).join('+'));
  }
  assert.ok(seen.length >= 3);
  for (let i = 1; i < seen.length; i++) assert.notEqual(seen[i], seen[i - 1], 'never the same twice running');
  // The walk itself: any LINEUP_COUNT visits in a row meet every line-up of the table once.
  for (const stride of [0, 1, 2, 3, 7]) {
    const run = Array.from({ length: LINEUP_COUNT }, (_, n) => lineupFor('restless', 'inner', n + 4, 2, stride));
    assert.equal(new Set(run).size, LINEUP_COUNT);
  }
  // Surging: three come.
  const three = [1, 2, 3, 4, 5].map((n) => at_(SURGING, n)).find((ev) => ev.length === 3);
  assert.ok(three, 'some site brings all three');
  assert.ok(LINEUPS.surging[tierOfHex(world, three[0].at)].some((r) => r.join() === names(three).join()));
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
  // A site's guard never leaves it (data/guards.js): the rule is for a skeleton that holds nothing.
  setWake(game, RESTLESS);
  for (const s of skeletons.filter((x) => x.site)) assert.ok(hexEquals(postOf(game, s), s.home), 'a guard keeps its post');
  for (const s of skeletons) delete s.site;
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

test('Restless and Surging: enemies deal more damage, on the map and in battle', () => {
  const { game } = setup();
  const wolf = { type: 'wolf', home: world.sanctuary };
  for (const [wake, extra] of [[RESTLESS - 1, 0], [RESTLESS, 1], [SURGING - 1, 1], [SURGING, 3], [140, 3]]) {
    setWake(game, wake);
    assert.equal(enemyAttackOf(game, wolf), ENEMY_TYPES.wolf.attack + extra, `Wake ${wake}`);
  }
  // In battle: a foe met while Surging hits harder.
  const fresh = setup();
  const at = quietSpot(fresh.game);
  moveTo(fresh.game, at);
  setWake(fresh.game, SURGING);
  const spot = hexNeighbors(at).find((h) => world.isWalkable(h) && !world.poiAt(h) && !fresh.game.enemies.at(h) && !inSanctuaryWard(world, h));
  const e = fresh.game.enemies.add('wolf', spot, fresh.game.enemies.nextId, { transient: true, mode: 'hunting' });
  startBattle(fresh.game, [e]);
  const foe = fresh.game.battle.enemies().find((x) => x.id === e.id);
  assert.equal(foe.attack, enemyAttackOf(fresh.game, e));
  assert.equal(foe.attack, ENEMY_TYPES.wolf.attack + tierDefOf(world, e.home).damage + BAND_EFFECTS.damage.surging);
  assert.equal(foe.maxHealth, enemyMaxHealth(world, foe), 'health is not raised by the Wake');
});

test('a fight saved under the older band damage loads at the strength the bands give now', () => {
  for (const [wake, before] of [[RESTLESS, 0], [SURGING, 1]]) {
    const { game } = setup();
    const foe = game.enemies.list.find((e) => !e.site && e.type === 'wolf' && hexNeighbors(e.position).some((h) => world.isWalkable(h) && !game.enemies.at(h)));
    moveTo(game, hexNeighbors(foe.position).find((h) => world.isWalkable(h) && !game.enemies.at(h)));
    foe.mode = 'hunting';
    setWake(game, wake);
    startBattle(game, [foe]);
    const saved = JSON.parse(JSON.stringify(serializeGame(game, { savedAt: 'x' })));
    const now = enemyAttackOf(game, foe);
    const old = now - (wake === SURGING ? BAND_EFFECTS.damage.surging : BAND_EFFECTS.damage.restless) + before;
    const row = saved.battle.enemies.find((e) => e.id === foe.id);
    assert.equal(row.attack, now);
    row.attack = old;
    const r = restoreGame(JSON.parse(JSON.stringify(saved)), opts);
    assert.ok(r.ok, r.error);
    assert.equal(r.game.battle.enemies().find((e) => e.id === foe.id).attack, now, `Wake ${wake}`);
    row.attack = now + 1;
    assert.match(restoreGame(saved, opts).error, /wrong strength/, 'any other strength is still refused');
  }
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

test('the save round trip keeps transient enemies', () => {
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
  assert.equal(saved.zones.firstLand.enemies.version, 2);
  assert.equal(saved.zones.firstLand.enemies.transient.length, extra.length);
  assert.equal(saved.zones.firstLand.enemies.list.length, world.enemySpawns.length);
  const back = restoreGame(JSON.parse(JSON.stringify(saved)), opts);
  assert.equal(back.ok, true, back.error);
  assert.deepEqual(serializeGame(back.game, { savedAt: 'x' }), saved);
  const t = back.game.enemies.list.find((e) => e.id === extra[0].id);
  assert.deepEqual([t.transient, t.type, t.health], [true, extra[0].type, extra[0].health]);
  assert.equal(back.game.enemies.at(t.position), t);
});


test('what the Wake sends after a site is told once, in words; a scene’s own beast is left to the scene', async () => {
  const { describeEvent, describeEvents } = await import('../src/ui/clockText.js');
  const came = { type: 'enemySpawned', id: 900, enemy: 'wolf', at: { q: 1, r: 1 }, transient: true, pair: false };
  assert.equal(describeEvents([{ ...came, unseen: true }, { ...came, id: 901, pair: true, unseen: true }]), 'Something stirs, out beyond your sight');
  assert.equal(describeEvent(came), '');
  assert.equal(describeEvent({ ...came, relic: 'hollowCoin' }), 'Another wolf joins the fight');
  assert.equal(describeEvent({ ...came, rally: 3 }), 'Another wolf comes at its call');
});
