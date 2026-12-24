import { test } from 'node:test';
import '../tools/enableReach.js';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createTurnSystem } from '../src/core/game.js';
import { hashString } from '../src/core/rng.js';
import { DROWNED_REACH } from '../src/data/zones.js';
import { SEA } from '../src/data/reach.js';
import { maxLevel } from '../src/data/upgrades.js';
import { createZoneWorld } from '../src/world/zones.js';
import { parseSave, restoreGame, serializeGame } from '../src/systems/persistence.js';
import { groundOf } from '../src/systems/tools.js';
import { planRoute } from '../src/systems/movement.js';
import { atlasLands, atlasPlaces } from '../src/ui/atlas.js';
import { mapFigures } from '../src/render/figurePlace.js';
import { tileFill } from '../src/render/terrainStyle.js';
import { tileColour } from '../src/render/tiltRenderer.js';
import { checkCoast } from '../tools/sim/coast.mjs';

const coast = seed => createZoneWorld(seed, DROWNED_REACH.id);
const fixture = name => readFileSync(new URL('./fixtures/' + name, import.meta.url), 'utf8');
const stair = fixture('save-v52.json');
// Captured from the original harbour after gathering once and stepping into the shallows.
const old = JSON.parse(fixture('harbour-v1.json'));
const turns = createTurnSystem();
function act(game, type, args = {}) {
  const result = turns.perform(game, { type, ...args });
  assert.ok(result.ok, result.error ?? result.reason);
}
function arrive() {
  const { game } = parseSave(stair);
  for (const type of ['stairStep', 'stairStep', 'enterHarbour']) act(game, type);
  return game;
}
function load(data) {
  const result = restoreGame(data);
  assert.ok(result.ok, result.error);
  return result.game;
}

test('the coast baseline reproduces islands, depths, landmarks and stores across reloads', () => {
  // (Where the landmarks stand, not the words about them: those may change.)
  const layout = w => hashString(JSON.stringify([w.cells.map(w.tileAt), w.islands, w.landmarks.map(({ at, id }) => [at, id]), w.resourceNodes]));
  const w = coast('everwake');
  assert.equal(w.generatorVersion, 2);
  assert.equal(w.cells.length, 30301);
  assert.equal(layout(w), 530421336);
  assert.equal(layout(coast('everwake')), layout(w));
  const other = coast('misty-tarn-417');
  assert.notDeepEqual(w.islands.map(i => i.size), other.islands.map(i => i.size));
  assert.notDeepEqual(w.islands.map(i => i.landing), other.islands.map(i => i.landing));
  assert.notDeepEqual(w.cells.filter(h => w.tileAt(h).sea === 'reef'), other.cells.filter(h => other.tileAt(h).sea === 'reef'));
});

test('all seven islands have a connected beach and a free approach beyond the reefs', () => {
  for (const seed of ['everwake', 'a'.repeat(32), 'Île du Vent', '0', 'belltower', 'coast-0', 'coast-13', 'coast-2026']) {
    const w = coast(seed);
    checkCoast(w);
    assert.equal(w.tileAt({ q: 0, r: 0 }).sea, 'abyss');
    for (const q of [100, 101]) {
      assert.equal(w.isWalkable({ q, r: 0 }), false);
      assert.equal(w.isSailable({ q, r: 0 }), false);
    }
  }
});

test('a Wayfinder can save at full lighthouse sight without raising the Wake', () => {
  const game = arrive();
  const { world, memory } = game;
  game.progress.upgrades.cartographer = maxLevel('cartographer');
  game.progress.wanderer.background = game.player.background = 'wayfinder';
  act(game, 'wait'); // Observe the harbour with both bonuses.
  const tower = world.landmarks.find(l => l.id === 'lighthouse').at;
  const skiff = world.landmarks.find(l => l.id === 'skiff').at;
  const known = memory.knownCount, sight = memory.sight, wake = game.expedition.wake;
  const route = h => planRoute(groundOf(game), game.player.position, h, { knows: memory.isKnown });
  assert.equal(route(skiff).status, 'impassable');
  const walk = route(tower);
  assert.equal(walk.status, 'ok');
  for (const to of walk.path) act(game, 'move', { to });
  assert.ok(memory.knownCount > known);
  assert.equal(memory.sight, sight + 2);
  assert.equal(memory.sight, 16);
  assert.equal(game.expedition.wake, wake);
  const save = serializeGame(game);
  assert.deepEqual(serializeGame(load(save)).zones.drownedReach, save.zones.drownedReach);
  save.zones.drownedReach.sight++;
  assert.equal(restoreGame(save).ok, false);
});

test('the atlas and map show discovered landmarks and keep other islands hidden', () => {
  const game = arrive();
  const { world, memory, player } = game;
  const models = () => mapFigures({
    view: { size: 40, heightAt: () => 0 }, tileAt: world.tileAt, harbour: true, fog: memory,
    cells: world.cells, sanctuary: world.sanctuary, player: player.position,
  }).figures.map(f => f.key);
  assert.deepEqual(atlasLands(game).map(i => i.name), ['Lantern Isle']);
  const names = atlasPlaces(game).map(p => p.label);
  for (const n of ['Harbour', 'Ruined lighthouse', 'Damaged skiff', 'Abandoned cottages']) assert.ok(names.includes(n));
  const visible = models();
  for (const key of ['quay', 'pier', 'skiff', 'lighthouse', 'cottages', 'coral']) assert.ok(visible.includes('coast:' + key));
  assert.ok(!visible.includes('sanctuary') && !visible.includes('coast:arch'));
  assert.ok(!names.includes('Sea arch'));
  const arch = world.landmarks.find(l => l.id === 'arch').at;
  assert.equal(world.tileAt(arch).terrain, 'sand');
  memory.reveal(arch, 1);
  assert.ok(models().includes('coast:arch'));
  assert.ok(atlasPlaces(game).some(p => p.label === 'Sea arch'));
  assert.deepEqual(atlasLands(game).map(i => [i.name, i.here]), [['Lantern Isle', true], ['The Sunken Crown', false]]);
});

test('the chart distinguishes all sea types and the relief renderer colours each island terrain', () => {
  const w = coast('everwake');
  const colours = new Set();
  for (const h of w.cells) {
    const t = w.tileAt(h);
    if (t.sea) colours.add(tileFill(t));
    else assert.ok(tileColour(t).every(Number.isFinite));
  }
  assert.equal(colours.size, Object.keys(SEA).length);
});

test('the original harbour upgrades in place on either side of the stair', () => {
  const game = arrive();
  const next = structuredClone(old);
  next.world.versions.terrain = next.world.versions.resources = 2;
  for (const atPass of [false, true]) {
    if (atPass) act(game, 'backToPass');
    const data = serializeGame(game);
    data.zones.drownedReach = structuredClone(old);
    const restored = load(data);
    assert.deepEqual(data.zones.drownedReach, old);
    assert.deepEqual(serializeGame(restored).zones.drownedReach, next);
    if (atPass) {
      act(restored, 'interact', { at: restored.world.pass.at });
      for (let i = 0; i < 4; i++) act(restored, 'stairStep');
      act(restored, 'enterHarbour');
    }
    assert.deepEqual(restored.player.position, old.position);
    assert.ok(restored.memory.isWalked(old.position));
    assert.ok(atlasLands(restored)[0].here);
    const wood = restored.world.resourceAt({ q: -67, r: 33 });
    assert.equal(wood.uses, 2);
    assert.equal(restored.changes.gathersTaken(wood), 1);
  }
});

test('the original harbour migration still checks the baseline, position and recorded gathers', () => {
  const data = serializeGame(arrive());
  for (const mutate of [
    z => { z.world.versions.resources = 2; },
    z => { z.world.versions.pois = 9; },
    z => { z.world.sanctuary.q++; },
    z => { z.position = { q: 0, r: 0 }; },
    z => { z.position = coast('everwake').islands[1].landing.land; },
    z => { z.changes.gathered = [[-70, 32, 1]]; }, // A deadfall introduced in version 2.
    z => { z.changes.gathered[0][2] = 3; },
  ]) {
    const zone = structuredClone(old);
    mutate(zone);
    data.zones.drownedReach = zone;
    assert.equal(restoreGame(data).ok, false, String(mutate));
  }
});
