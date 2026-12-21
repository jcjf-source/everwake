/** Exercise both sides of each landing without unlocking sailing in play. */
import assert from 'node:assert/strict';
import '../enableReach.js';
import { pathToFileURL } from 'node:url';
import { DROWNED_REACH } from '../../src/data/zones.js';
import { SEA } from '../../src/data/reach.js';
import { NODE_KINDS } from '../../src/data/resources.js';
import { hexKey, hexDistance } from '../../src/world/hex.js';
import { createZoneWorld } from '../../src/world/zones.js';
import { floodWalkable } from '../../src/world/world.js';
import { groundOf } from '../../src/systems/tools.js';

export function checkCoast(world) {
  const { islands, harbour } = world;
  assert.equal(islands.filter(i => i.major).length, 2);
  assert.equal(islands.filter(i => !i.major).length, 5);
  assert.equal(new Set(islands.map(i => i.id)).size, 7);
  const { water } = islands.find(i => i.id === 'harbour').landing;
  const ocean = new Set(floodWalkable(water, world.isSailable).map(hexKey));
  const foot = new Set(floodWalkable(harbour, world.isWalkable).map(hexKey));
  assert.equal(foot.size, world.reachableFromSanctuary);
  for (const island of islands) {
    const { land, water } = island.landing;
    assert.equal(hexDistance(land, water), 1);
    assert.equal(world.tileAt(land).terrain, 'sand');
    assert.ok(world.isWalkable(land) && world.isSailable(water));
    assert.ok(ocean.has(hexKey(water)), 'cut off by reefs: ' + island.name);
    assert.equal(foot.has(hexKey(land)), island.id === 'harbour');
    const inland = floodWalkable(land, h => world.tileAt(h)?.island === island.id && world.isWalkable(h));
    assert.equal(inland.length, island.size, 'disconnected land on ' + island.name);
  }
  const ground = groundOf({ world, progress: { research: { raft: 1 } } });
  const kinds = new Set();
  let land = 0;
  for (const h of world.cells) {
    const tile = world.tileAt(h);
    if (tile.island) {
      assert.ok(!world.isSailable(h));
      land++;
    }
    if (!tile.sea) continue;
    kinds.add(tile.sea);
    assert.equal(ground.isWalkable(h), tile.sea === 'tidal');
    if (tile.sea === 'reef' || tile.sea === 'abyss' || world.isRim(h)) assert.ok(!world.isSailable(h));
  }
  assert.equal(land, islands.reduce((n, i) => n + i.size, 0));
  assert.deepEqual(kinds, new Set(Object.keys(SEA)));
  const supplies = world.resourceNodes.filter(n => foot.has(hexKey(n)));
  for (const item of ['wood', 'stone', 'herbs', 'food']) assert.ok(supplies.some(n => n.resource === item));
  const wood = supplies.filter(n => n.resource === 'wood');
  assert.ok(wood.some(n => hexDistance(harbour, n) === 1), 'no timber beside the harbour');
  assert.ok(wood.reduce((sum, n) => sum + n.uses * NODE_KINDS[n.kind].yield, 0) >= 8, 'too little timber');
  for (const id of ['lighthouse', 'cottages']) {
    const site = world.landmarks.find(l => l.id === id);
    assert.ok(foot.has(hexKey(site.at)));
  }
  const skiff = world.landmarks.find(l => l.id === 'skiff').at;
  assert.ok(ocean.has(hexKey(skiff)) && !foot.has(hexKey(skiff)));
  assert.equal(hexDistance(water, skiff), 1);
  assert.equal(world.tileAt(world.landmarks.find(l => l.id === 'arch').at).terrain, 'sand');
  return { land, sea: ocean.size };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const n = Number(process.argv[2] ?? 128);
  assert.ok(Number.isSafeInteger(n) && n > 0, 'expected a positive seed count');
  const times = [], sizes = [];
  for (let i = 0; i < n; i++) {
    const seed = 'coast-' + i;
    try {
      const start = performance.now();
      const world = createZoneWorld(seed, DROWNED_REACH.id);
      times.push(performance.now() - start);
      sizes.push(checkCoast(world).land);
    } catch (err) {
      console.error('Failed on', seed);
      throw err;
    }
  }
  times.sort((a, b) => a - b);
  const percentile = p => times[Math.ceil(n * p) - 1].toFixed(1);
  console.log(`${n} seeds · ${7 * n} reachable landings · ${Math.min(...sizes)}–${Math.max(...sizes)} land hexes`);
  console.log(`Generation median ${percentile(0.5)} ms · p95 ${percentile(0.95)} ms`);
}
