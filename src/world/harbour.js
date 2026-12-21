/**
 * The first landing in the Drowned Reach. One sheltered island on the
 * future ocean grid. The open sea is impassable even with a river raft.
 */
import { hashInts } from '../core/rng.js';
import { DROWNED_REACH } from '../data/zones.js';
import { hexDistance, hexEquals, hexNeighbors } from './hex.js';
import { createHexGrid } from './hexGrid.js';
import { seedToNumber } from './seed.js';

const empty = Object.freeze([]);
const none = () => null;

export function createHarbourWorld(seed, radius = DROWNED_REACH.radius) {
  const grid = createHexGrid(radius);
  const seedNumber = seedToNumber(seed);
  const west = Math.floor(radius / 3);
  const harbour = Object.freeze({ q: -2 * west, r: west });
  const hill = { q: harbour.q - 3, r: harbour.r };
  const bay = { q: harbour.q + 3, r: harbour.r };
  const wood = Object.freeze({ q: harbour.q - 1, r: harbour.r, kind: 'deadfall', resource: 'wood', uses: 2 });

  // The outermost strand varies by seed. A continuous shelf of shallows
  // lets the wanderer walk around the headlands on either side of the bay.
  function land(h) {
    const d = hexDistance(h, hill);
    return (d <= 5 || (d === 6 && hashInts(seedNumber, h.q, h.r, 1) % 2 === 0)) && hexDistance(h, bay) > 2;
  }
  function terrainAt(h) {
    if (hexDistance(h, hill) > 7) return 'deepWater';
    if (!land(h)) return hexNeighbors(h).some(land) ? 'shallowWater' : 'deepWater';
    if (hexNeighbors(h).some(n => !land(n))) return 'sand';
    if (hexEquals(h, hill)) return 'hills';
    return ['grassland', 'grassland', 'forest', 'forest', 'rocky'][hashInts(seedNumber, h.q, h.r, 2) % 5];
  }

  const tiles = [];
  const indexOf = h => (h.r + radius) * (2 * radius + 1) + h.q + radius;
  let reachable = 0;
  for (const h of grid.cells) {
    const terrain = terrainAt(h);
    if (terrain !== 'deepWater') reachable++;
    const elevation = terrain === 'deepWater' ? 0.1 : terrain === 'shallowWater' ? 0.25 : terrain === 'sand' ? 0.32 : 0.48;
    tiles[indexOf(h)] = Object.freeze({ ...h, terrain, elevation, moisture: 0.6, river: false, country: null });
  }
  const tileAt = h => grid.has(h) ? tiles[indexOf(h)] : null;
  const isRim = h => tileAt(h)?.terrain === 'deepWater';
  return Object.freeze({
    zoneId: DROWNED_REACH.id, seed, seedNumber, radius,
    generatorVersion: 1, resourceLayoutVersion: 1, poiLayoutVersion: 1, enemyLayoutVersion: 1, anomalyLayoutVersion: 1,
    cells: grid.cells, has: grid.has, tileAt, isRim, isWalkable: h => grid.has(h) && !isRim(h),
    harbour, sanctuary: harbour, reachableFromSanctuary: reachable, pass: null, countryAt: none,
    resourceNodes: Object.freeze([wood]), resourceAt: h => hexEquals(h, wood) ? wood : null,
    pois: empty, poiAt: none, ruinRingAt: none, lairs: empty, wonders: empty,
    enemySpawns: empty, anomalies: empty, anomalyFieldAt: none,
  });
}
