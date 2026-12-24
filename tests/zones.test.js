import { test } from 'node:test';
import '../tools/enableReach.js';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createGame, createTurnSystem, createZoneState, setOut } from '../src/core/game.js';
import { hashString } from '../src/core/rng.js';
import { DROWNED_REACH, FIRST_LAND } from '../src/data/zones.js';
import { normalizeSeed } from '../src/world/seed.js';
import { createZoneWorld, zoneSeed } from '../src/world/zones.js';
import { gameSummary, parseSave, restoreGame, serializeGame, SAVE_VERSION } from '../src/systems/persistence.js';
import { CARRIED_KEY, exportText, readSave, SAVE_KEY, writeSave } from '../src/systems/saveSlot.js';
import { isPassOpen } from '../src/systems/relics.js';
import { createCombatReactions } from '../src/systems/battleFlow.js';
import { summarize } from '../src/systems/expedition.js';
import { openBearings } from '../src/systems/fieldBearings.js';
import { groundOf } from '../src/systems/tools.js';
import { WILDSONGS } from '../src/data/wildsongs.js';
import { hexNeighbors } from '../src/world/hex.js';
import { atlasPlaces, atlasBrief } from '../src/ui/atlas.js';
import { describeWorldLine } from '../src/ui/saveText.js';
import { singleWorldSave } from './helpers/saves.js';

// Captured with format 52 before changing the generator or the save code.
const raw = readFileSync(new URL('./fixtures/save-v52.json', import.meta.url), 'utf8');
const old = JSON.parse(raw);
const world = createZoneWorld(old.world.seed);
const opts = { makeWorld: () => world };
const turns = createTurnSystem({ reactions: createCombatReactions() });
const save = game => serializeGame(game, { savedAt: old.savedAt });
function act(game, type, params = {}) {
  const r = turns.perform(game, { type, ...params });
  assert.ok(r.ok, r.error ?? r.reason);
  return r;
}
function overlook() {
  const { game } = parseSave(raw, opts);
  act(game, 'stairStep');
  act(game, 'stairStep');
  return game;
}

test('the first land matches the terrain 6 layout and uses the original seed', () => {
  assert.equal(world.zoneId, FIRST_LAND.id);
  assert.equal(world.seed, old.world.seed);
  assert.equal(world.radius, 85);
  assert.equal(world.cells.length, 21931);
  assert.deepEqual(world.sanctuary, old.world.sanctuary);
  assert.deepEqual(world.pass.foot, old.player.position);
  const layout = [world.cells.map(h => world.tileAt(h)), world.sanctuary, world.pass, world.resourceNodes,
    world.pois, world.enemySpawns, world.anomalies, world.wonders];
  // Math.pow differs in its last digit between JavaScript engines, so heights are compared to nine decimals.
  const rounded = JSON.stringify(layout, (_, v) => typeof v === 'number' ? Number(v.toFixed(9)) : v);
  assert.equal(hashString(rounded), 1118074130, 'terrain 6 layout of everwake on main');
});

test('the Reach has a distinct deterministic seed and its own generation baseline', () => {
  const seed = 'a'.repeat(32);
  assert.equal(zoneSeed(seed, FIRST_LAND.id), seed);
  const reach = zoneSeed(seed, DROWNED_REACH.id);
  assert.equal(normalizeSeed(reach).seed, reach);
  assert.equal(zoneSeed(seed, DROWNED_REACH.id), reach);
  assert.notEqual(reach, seed);
  assert.notEqual(reach, zoneSeed('another', DROWNED_REACH.id));
  const coast = createZoneWorld(seed, DROWNED_REACH.id);
  assert.equal(coast.seed, reach);
  assert.equal(coast.radius, DROWNED_REACH.radius);
  assert.equal(coast.cells.length, 30301);
  assert.throws(() => createZoneWorld(seed, DROWNED_REACH.id, opts), /does not match/);
  for (const id of ['unknown', '__proto__']) {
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
  const expected = structuredClone(old);
  expected.world.versions.terrain = 6;
  assert.deepEqual(singleWorldSave(serializeGame(game, { savedAt })), expected);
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
    d => { d.battle = { version: -1 }; },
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

test('the crossing requires an open pass, its final landing and the right direction', () => {
  const middle = parseSave(raw, opts).game;
  const top = overlook();
  const closed = overlook();
  closed.changes = createZoneState(world).changes;
  const away = overlook();
  away.player.position = { ...world.sanctuary };
  for (const game of [createGame(world), middle, closed, away]) {
    const before = save(game);
    assert.equal(turns.perform(game, { type: 'enterHarbour' }).ok, false);
    assert.deepEqual(save(game), before);
  }
  assert.equal(turns.perform(top, { type: 'backToPass' }).ok, false);
  const player = top.player, expedition = top.expedition, progress = top.progress;
  const turn = top.clock.turn;
  assert.equal(act(top, 'enterHarbour').cost, 0);
  assert.equal(top.scene, null);
  assert.equal(top.world.zoneId, DROWNED_REACH.id);
  assert.deepEqual(top.player.position, top.world.harbour);
  assert.equal(top.player, player);
  assert.equal(top.expedition, expedition);
  assert.equal(top.progress, progress);
  assert.match(describeWorldLine(gameSummary(top)), /The Drowned Reach/);
  assert.ok(atlasPlaces(top).some(p => p.label === 'Harbour'));
  assert.match(atlasBrief(top), /Back to the pass/);
  for (const type of ['enterHarbour', 'return', 'camp']) assert.equal(turns.perform(top, { type }).ok, false);
  assert.equal(act(top, 'backToPass').cost, 0);
  assert.equal(top.clock.turn, turn);
  assert.equal(top.world.zoneId, FIRST_LAND.id);
  assert.deepEqual(player.position, world.pass.foot);
  assert.ok(isPassOpen(top));
  assert.equal(turns.perform(top, { type: 'backToPass' }).ok, false);
});

test('slot and export round trips on both shores retain their own position, changes and discoveries', () => {
  let game = overlook();
  let rawSlot;
  const storage = { getItem: () => rawSlot, setItem: (_, text) => { rawSlot = text; } };
  function reload() {
    const written = writeSave(storage, game);
    assert.ok(written.ok, written.error);
    const slot = readSave(storage);
    assert.equal(slot.status, 'ok', slot.error);
    assert.deepEqual(save(slot.game), save(game));
    const imported = parseSave(exportText(slot.game));
    assert.ok(imported.ok, imported.error);
    assert.deepEqual(save(imported.game), save(game));
    game = imported.game;
  }
  const land = save(game).zones.firstLand;
  const mapped = summarize(game).mapped;
  act(game, 'enterHarbour');
  assert.equal(game.memory.isKnown(world.pass.at), false);
  assert.equal(game.memory.isWalked(game.world.harbour), true);
  assert.equal(game.changes.gatheredCount, 0);
  const node = hexNeighbors(game.world.harbour).map(game.world.resourceAt).find(n => n?.resource === 'wood');
  act(game, 'gather', { at: node });
  const timber = game.player.inventory.items.wood;
  assert.ok(timber > 0);
  const to = hexNeighbors(game.player.position).find(game.world.isWalkable);
  act(game, 'move', { to });
  const shore = save(game).zones.drownedReach;
  const total = mapped + game.memory.knownCount;
  assert.equal(summarize(game).mapped, total);
  reload();
  act(game, 'backToPass');
  assert.deepEqual(save(game).zones.firstLand, land);
  assert.equal(game.player.inventory.items.wood, timber);
  assert.equal(summarize(game).mapped, total);
  assert.ok(Object.isFrozen(game.inactiveZone));
  assert.equal(game.inactiveZone.world, undefined);
  reload();
  act(game, 'interact', { at: world.pass.at });
  for (let i = 0; i < 4; i++) act(game, 'stairStep');
  act(game, 'enterHarbour');
  assert.deepEqual(save(game).zones.drownedReach, shore);
  assert.deepEqual(game.player.position, to);
  assert.equal(game.changes.gathersTaken(node), 1);
  act(game, 'backToPass');
  act(game, 'interact', { at: world.pass.at });
  const result = act(game, 'eventChoose', { option: 1 });
  assert.equal(result.ended.outcome, 'returned');
  assert.equal(game.progress.history.at(-1).mapped, total);
  assert.ok(setOut(game).ok);
  assert.equal(summarize(game).mapped, 0);
  assert.deepEqual(save(game).zones.drownedReach, shore);
});

test('even past Breaking the island is safe and land effects resume intact after a reload', () => {
  const game = overlook();
  const field = world.anomalies[0];
  game.zoneProgress.wonders = [world.wonders.find(w => w.country === 'palereach').id];
  game.progress.research.raft = 1;
  const effects = {
    hound: { id: 51, slain: false }, wakestorm: { left: 1, struck: false },
    heart: { kind: field.kind, field: field.id, rank: 1, rings: 0, clear: false },
    songs: { spent: 1, print: { at: world.pass.foot, range: WILDSONGS.palereach.distance[0] } },
  };
  Object.assign(game.expedition, structuredClone(effects), { wake: 10000 });
  game.player.health = 1;
  act(game, 'enterHarbour');
  const ground = groundOf(game);
  assert.ok(ground.tools.includes('raft'));
  assert.equal(ground.isWalkable({ q: 0, r: 0 }), false);
  for (const k of Object.keys(effects)) assert.equal(game.expedition[k], undefined);
  act(game, 'wait');
  act(game, 'move', { to: hexNeighbors(game.player.position).find(game.world.isWalkable) });
  assert.equal(game.expedition.wake, 10000);
  assert.equal(game.player.health, 1);
  assert.equal(game.enemies.list.length, 0);
  const loaded = restoreGame(save(game));
  assert.ok(loaded.ok, loaded.error);
  act(loaded.game, 'backToPass');
  for (const [k, v] of Object.entries(effects)) assert.deepEqual(loaded.game.expedition[k], v);
});

test('field bearings stay with the first land while the Reach is active, even through terrain migration', () => {
  const game = overlook();
  const field = world.anomalies.find(f => !game.changes.poiUsesTaken(f.heart));
  game.zoneProgress.bearings = [{ field: field.id, kind: field.kind, centre: { ...field.heart }, found: false }];
  const onLand = openBearings(game);
  assert.equal(onLand.length, 1);
  act(game, 'enterHarbour');
  assert.deepEqual(openBearings(game), []);
  const data = save(game);
  data.zones.firstLand.world.versions.terrain = 5;
  const oldLand = data.zones.firstLand;
  const water = world.moats[0].hexes[0];
  oldLand.changes.gathered.push([water.q, water.r, 1]);
  const original = structuredClone(data);
  const r = restoreGame(data);
  assert.ok(r.ok, r.error);
  assert.deepEqual(data, original);
  const back = save(r.game);
  assert.deepEqual(back.zones.drownedReach, data.zones.drownedReach);
  assert.equal(back.zones.firstLand.world.versions.terrain, 6);
  assert.equal(back.zones.firstLand.changes.gathered.length, oldLand.changes.gathered.length - 1);
  assert.deepEqual(openBearings(r.game), []);
  act(r.game, 'backToPass');
  assert.deepEqual(openBearings(r.game), onLand);
  oldLand.progress.bearings[0].field = -1;
  assert.match(restoreGame(data).error, /bearing is not on a field/);
});

test('invalid return routes and damaged inactive maps fail closed without overwriting a good slot', () => {
  const game = overlook();
  act(game, 'enterHarbour');
  const data = save(game);
  for (const mutate of [
    d => { delete d.zones.firstLand; },
    d => { d.zones.firstLand.world.versions.enemies++; },
    d => { d.zones.firstLand.memory.walked = 'broken'; },
    d => { d.zones.firstLand.position = world.sanctuary; },
    d => { d.zones.firstLand.changes.pois = []; },
    d => { d.zones.firstLand.paused.status = 'ended'; },
    d => { d.zones.firstLand.paused.songs = { spent: 1000 }; },
    d => { d.zones.drownedReach.position = { q: 0, r: 0 }; },
    d => { d.expedition.heart = {}; },
    d => { d.scene = old.scene; },
  ]) {
    const bad = structuredClone(data);
    mutate(bad);
    const before = structuredClone(bad);
    assert.equal(restoreGame(bad, { inactiveZone: game.inactiveZone }).ok, false, String(mutate));
    assert.deepEqual(bad, before);
  }
  act(game, 'backToPass');
  const broken = save(game).zones.drownedReach;
  broken.changes.gathered = [[0, 0, 1000]];
  game.inactiveZone = { ...game.inactiveZone, json: JSON.stringify(broken) };
  const slot = { setItem: () => assert.fail('overwrote the good save') };
  assert.equal(writeSave(slot, game).unloadable, true);
  const before = save(game);
  assert.equal(restoreGame(before, opts).ok, false);
});
