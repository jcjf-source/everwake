import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createGame, createTurnSystem, createZoneState } from '../src/core/game.js';
import { hashString } from '../src/core/rng.js';
import { DROWNED_REACH, FIRST_LAND } from '../src/data/zones.js';
import { normalizeSeed } from '../src/world/seed.js';
import { createZoneWorld, zoneSeed } from '../src/world/zones.js';
import { gameSummary, parseSave, restoreGame, serializeGame, SAVE_VERSION } from '../src/systems/persistence.js';
import { CARRIED_KEY, exportText, readSave, SAVE_KEY, writeSave } from '../src/systems/saveSlot.js';
import { isPassOpen } from '../src/systems/relics.js';
import { singleWorldSave } from './helpers/saves.js';

// Captured with format 52 before changing the generator or the save code.
const raw = readFileSync(new URL('./fixtures/save-v52.json', import.meta.url), 'utf8');
const old = JSON.parse(raw);
const world = createZoneWorld(old.world.seed);
const opts = { makeWorld: () => world };

test('the first land reproduces the pre-zone map and uses the original seed', () => {
  assert.equal(world.zoneId, FIRST_LAND.id);
  assert.equal(world.seed, old.world.seed);
  assert.equal(world.radius, 85);
  assert.equal(world.cells.length, 21931);
  assert.deepEqual(world.sanctuary, old.world.sanctuary);
  assert.deepEqual(world.pass.foot, old.player.position);
  const layout = [world.cells.map(h => world.tileAt(h)), world.sanctuary, world.pass, world.resourceNodes,
    world.pois, world.enemySpawns, world.anomalies, world.wonders];
  assert.equal(hashString(JSON.stringify(layout)), 837984119, 'layout of everwake at 4d0ccfa');
});

test('the Reach has a distinct deterministic seed but no playable map yet', () => {
  const seed = 'a'.repeat(32);
  assert.equal(zoneSeed(seed, FIRST_LAND.id), seed);
  const reach = zoneSeed(seed, DROWNED_REACH.id);
  assert.equal(normalizeSeed(reach).seed, reach);
  assert.equal(zoneSeed(seed, DROWNED_REACH.id), reach);
  assert.notEqual(reach, seed);
  assert.notEqual(reach, zoneSeed('another', DROWNED_REACH.id));
  for (const id of [DROWNED_REACH.id, 'unknown', '__proto__']) {
    assert.throws(() => createZoneWorld(seed, id, opts), /unavailable zone/);
  }
});

test('two maps with the same coordinates share no discoveries or mutable state', () => {
  const game = createGame(world);
  const other = createZoneState(world);
  game.progress.insight = 77;
  game.zoneProgress.attuned.push(old.progress.attuned[0]);
  game.changes.recordPoiUse(world.pass.at, 1);
  game.enemies.kill(game.enemies.list[0]);
  assert.ok(isPassOpen(game));
  assert.equal(isPassOpen(other), false);
  assert.deepEqual(other.zoneProgress.attuned, []);
  assert.equal(other.memory.knownCount, 0);
  assert.equal(other.memory.walkedCount(), 0);
  assert.equal(other.journal.entries.length, 0);
  assert.ok(other.enemies.list[0].health > 0);
  assert.ok(!('progress' in other));
  const save = serializeGame(game);
  assert.deepEqual(Object.keys(save.zones), [FIRST_LAND.id]);
  assert.equal(save.activeZone, FIRST_LAND.id);
  assert.equal(save.progress.insight, 77);
  assert.ok(!('attuned' in save.progress));
  assert.ok(!('position' in save.player));
  assert.ok(!('insight' in save.zones.firstLand.progress));
  assert.deepEqual(save.zones.firstLand.position, game.player.position);
});

test('an actual 52 save resumes halfway down the open stair, migrates on write and exports intact', () => {
  const items = new Map([[SAVE_KEY, raw]]);
  const storage = { getItem: key => items.get(key), setItem: (key, value) => items.set(key, value) };
  const result = readSave(storage);
  assert.equal(result.status, 'ok', result.error);
  assert.equal(result.carried, undefined);
  assert.equal(items.has(CARRIED_KEY), false);
  assert.equal(items.get(SAVE_KEY), raw);
  const { game, savedAt } = result;
  assert.equal(savedAt, old.savedAt);
  assert.equal(gameSummary(game).seed, old.world.seed);
  assert.equal(game.scene.landing, 2);
  assert.ok(isPassOpen(game));
  assert.deepEqual(singleWorldSave(serializeGame(game, { savedAt })), old);
  assert.ok(createTurnSystem().perform(game, { type: 'stairStep' }).ok);
  assert.ok(writeSave(storage, game).ok);
  assert.equal(JSON.parse(items.get(SAVE_KEY)).version, SAVE_VERSION);
  const loaded = readSave(storage, opts);
  assert.equal(loaded.status, 'ok', loaded.error);
  assert.equal(loaded.game.scene.landing, 3);
  const imported = parseSave(exportText(loaded.game, { now: () => savedAt }), opts);
  assert.ok(imported.ok, imported.error);
  assert.deepEqual(serializeGame(imported.game, { savedAt }), serializeGame(game, { savedAt }));
});

test('a damaged format 52 save never falls back to starting over on a fresh map', () => {
  for (const mutate of [
    d => { d.world.versions.pois++; },
    d => { d.memory.walked = 'broken'; },
    d => { d.progress.attuned = [world.sanctuary]; },
    d => { d.scene.landing = 99; },
  ]) {
    const data = structuredClone(old);
    mutate(data);
    const before = structuredClone(data);
    assert.equal(restoreGame(data, opts).ok, false);
    assert.deepEqual(data, before);
  }
});

test('a mismatched zone, baseline or progress scope cannot silently lose data', () => {
  const data = serializeGame(createGame(world));
  for (const mutate of [
    d => { delete d.activeZone; },
    d => { delete d.zones.firstLand; },
    d => { d.zones.extra = d.zones.firstLand; },
    d => { d.activeZone = DROWNED_REACH.id; d.zones = { [d.activeZone]: d.zones.firstLand }; },
    d => { d.activeZone = 'constructor'; d.zones = { constructor: d.zones.firstLand }; },
    d => { d.seed = 'another'; },
    d => { d.zones.firstLand.world.radius = DROWNED_REACH.radius; },
    d => { d.zones.firstLand.progress.insight = 7; },
    d => { d.progress.attuned = []; },
  ]) {
    const bad = structuredClone(data);
    mutate(bad);
    assert.equal(restoreGame(bad, opts).ok, false, String(mutate));
  }
  const wrong = { ...world, zoneId: DROWNED_REACH.id };
  assert.equal(restoreGame(data, { makeWorld: () => wrong }).ok, false);
});
