/**
 * The Shattered Coast. Grow one connected body of land per island, then
 * measure the distance out to sea from the actual coast. All lookups use
 * the same grid as the first land, including fog and saved positions.
 */
import { hashInts, createRng } from '../core/rng.js';
import { DROWNED_REACH } from '../data/zones.js';
import { SHATTERED_COAST, ISLANDS, SEA, COAST_SIGHTS } from '../data/reach.js';
import { TERRAIN } from '../data/terrain.js';
import { NODE_KINDS } from '../data/resources.js';
import { hex, hexDistance, hexEquals, hexNeighbors } from './hex.js';
import { createHexGrid } from './hexGrid.js';
import { createNoise2D, fbm } from './noise.js';
import { nodeForTile } from './resourceNodes.js';
import { seedToNumber } from './seed.js';
import { floodWalkable } from './world.js';

const empty = Object.freeze([]);
const none = () => null;
const origin = hex(0, 0);
const { harbour, abyssRadius } = SHATTERED_COAST;
const fromQuay = (q, r) => hex(harbour.q + q, harbour.r + r);
const bay = fromQuay(3, 0);
const timber = Object.freeze(fromQuay(-1, 0));

// Keep every hex of the original harbour island and its walkable fringe.
// The headland grows westward, leaving the channel east of the pier open.
function firstIsland(seed, h, d) {
  return (d <= 5 || (d === 6 && hashInts(seed, h.q, h.r, 1) % 2 === 0)) && hexDistance(h, bay) > 2;
}

/** Check a version 1 save against the original island before expanding it. */
export function originalHarbour(seed) {
  const hill = fromQuay(-3, 0), number = seedToNumber(seed);
  const land = h => firstIsland(number, h, hexDistance(h, hill));
  return { timber, isWalkable: h => land(h) || hexNeighbors(h).some(land) };
}

function growIsland(spec, seed, noise) {
  const rng = createRng(hashInts(seed, spec.q, spec.r, 17));
  const first = spec.id === 'harbour';
  const centre = first ? hex(spec.q, spec.r) : hex(spec.q + rng.int(-2, 2), spec.r + rng.int(-2, 2));
  const axis = rng.int(0, 2);
  const width = rng.next() * 0.22 + 0.62;
  const land = floodWalkable(centre, h => {
    const d = hexDistance(centre, h);
    if (d > spec.extent) return false;
    if (first) {
      if (firstIsland(seed, h, d)) return true;
      if (h.q >= centre.q) return false;
    }
    const q = h.q - centre.q, r = h.r - centre.r;
    const across = Math.abs(axis === 0 ? q : axis === 1 ? r : q + r);
    const coast = fbm(noise, h.q / 5 + 0.3, h.r / 5, 3);
    return d <= 2 || d + across * 0.25 < spec.extent * (width + 0.38 * coast);
  });
  return { id: spec.id, name: spec.name, line: spec.line, major: !!spec.major, centre: Object.freeze(centre), land };
}

/** Rings of seawater around the islands, from the tideline to the drop-off. */
function offshore(islands, indexOf, size) {
  const distance = new Uint8Array(size).fill(255);
  const queue = [];
  for (const { land } of islands) for (const h of land) {
    distance[indexOf(h)] = 0;
    queue.push(h);
  }
  for (let i = 0; i < queue.length; i++) {
    const here = queue[i];
    const d = distance[indexOf(here)];
    if (d === 16) continue;
    for (const n of hexNeighbors(here)) {
      const k = indexOf(n);
      if (distance[k] !== 255) continue;
      distance[k] = d + 1;
      queue.push(n);
    }
  }
  return distance;
}

// Moorings are the easternmost beach on the centre row. The first is
// always the old quay. Keep a clear lane through each reef at that row.
function landingFor(island) {
  const beach = island.id === 'harbour' ? harbour : island.land
    .filter(h => h.r === island.centre.r)
    .reduce((a, b) => a.q > b.q ? a : b);
  return Object.freeze({ land: Object.freeze(beach), water: Object.freeze(hex(beach.q + 1, beach.r)) });
}

export function createReachWorld(seed, radius = DROWNED_REACH.radius, specs = ISLANDS, expand = null) {
  const grid = createHexGrid(radius);
  const seedNumber = seedToNumber(seed);
  const noise = createNoise2D(seedNumber);
  const roll = (h, salt) => hashInts(seedNumber, h.q, h.r, salt);
  const span = 2 * radius + 1;
  const indexOf = h => grid.has(h) ? (h.r + radius) * span + h.q + radius : -1;
  const islands = specs.map(spec => growIsland(spec, seedNumber, noise));
  for (const island of islands) island.landing = landingFor(island);
  expand?.(islands, noise, radius);
  const islandByHex = new Map();
  for (const island of islands) {
    for (const h of island.land) {
      const k = indexOf(h);
      if (k < 0 || islandByHex.has(k)) throw new Error('island does not fit the Reach');
      islandByHex.set(k, island);
    }
  }
  const depth = offshore(islands, indexOf, span * span);
  const tiles = new Array(span * span);
  const nodeMap = new Map();
  const resources = [];
  const landmarks = new Map();
  const crown = islands.find(i => i.id === 'crown');
  const headland = crown.land.reduce((a, b) => a.q < b.q ? a : b);
  const features = new Map([
    [indexOf(harbour), 'quay'], [indexOf(fromQuay(1, 0)), 'pier'],
    [indexOf(fromQuay(2, 0)), 'skiff'], [indexOf(fromQuay(2, -3)), 'lighthouse'],
    [indexOf(fromQuay(-1, -1)), 'cottages'], [indexOf(fromQuay(-1, 1)), 'palms'],
    [indexOf(headland), 'arch'],
  ]);
  const stores = new Map([
    [indexOf(timber), 'deadfall'], // Original timber, with its original two gathers.
    [indexOf(fromQuay(-4, -1)), 'deadfall'],
    [indexOf(fromQuay(-3, 3)), 'looseStone'],
    [indexOf(fromQuay(-5, 2)), 'herbPatch'],
    [indexOf(fromQuay(-2, -2)), 'berryBushes'],
  ]);

  function seaAt(h, d) {
    const centre = hexDistance(h, origin);
    if (centre <= abyssRadius) return 'abyss';
    if (d > 16) return 'deep';
    if (d === 1) return hexNeighbors(h).some(n => islandByHex.get(indexOf(n))?.id === 'harbour') ? 'tidal' : 'coastal';
    const shelf = noise(h.q * 0.23 + 9.2, h.r * 0.23 + 3.7);
    if (d <= 4) {
      if (hexEquals(h, fromQuay(3, -1)) || hexEquals(h, fromQuay(2, 1))) return 'reef';
      const lane = islands.some(i => Math.abs(i.landing.land.r - h.r) <= 1);
      if (!lane && shelf > 0.34) return 'reef';
      if (shelf < -0.37 && !lane) return 'kelp';
      return 'coastal';
    }
    return d + shelf * 5 <= 12 ? 'open' : 'deep';
  }

  function ground(h, island) {
    if (hexEquals(h, island.centre)) return 'hills';
    if (hexNeighbors(h).some(n => depth[indexOf(n)] !== 0)) return 'sand';
    const height = noise(h.q * 0.24, h.r * 0.24);
    if (height > 0.45) return 'hills';
    if (height < -0.52) return 'rocky';
    return height + (roll(h, 5) % 5) * 0.07 > 0.16 ? 'forest' : 'grassland';
  }

  let reachable = 0;
  for (const h of grid.cells) {
    const k = indexOf(h);
    const island = islandByHex.get(k);
    const sea = island ? null : seaAt(h, depth[k]);
    let feature = features.get(k) ?? null;
    let terrain = island ? ground(h, island) : SEA[sea].id;
    if (feature === 'lighthouse') terrain = 'rocky';
    else if (feature === 'cottages' || feature === 'palms' || stores.has(k)) terrain = 'grassland';
    const elevation = sea ? (sea === 'tidal' ? 0.25 : 0.1) : terrain === 'sand' ? 0.32 : 0.51 + noise(h.q * 0.2, h.r * 0.2) * 0.15;
    if (island?.id === 'harbour' || sea === 'tidal') reachable++;
    let node;
    if (stores.has(k)) {
      const kind = stores.get(k);
      node = Object.freeze({ ...h, kind, resource: NODE_KINDS[kind].resource, uses: 2 });
    } else if (!feature && (island || sea === 'tidal') && hexDistance(h, harbour) > 1 && !hexEquals(h, island?.landing.land ?? harbour)) {
      node = nodeForTile(seedNumber, { ...h, terrain });
    }
    if (node) {
      nodeMap.set(k, node);
      resources.push(node);
    } else if (!feature) {
      if (sea === 'reef') feature = 'coral';
      else if (sea === 'kelp' && roll(h, 3) % 2 === 0) feature = 'kelp';
      else if (terrain === 'sand' && roll(h, 4) % 6 === 0) feature = 'palms';
    }
    if (COAST_SIGHTS[feature]) landmarks.set(k, Object.freeze({ at: h, id: feature, ...COAST_SIGHTS[feature] }));
    const sight = feature === 'lighthouse' ? SHATTERED_COAST.lighthouseSight
      : feature === 'quay' || feature === 'pier' ? 2 : TERRAIN[terrain].sightModifier;
    tiles[k] = Object.freeze({
      ...h, terrain, elevation, moisture: 0.7, river: false, country: null,
      island: island?.id ?? null, sea, feature, sight,
    });
  }
  const tileAt = h => tiles[indexOf(h)] ?? null;
  const terrainAt = h => {
    const tile = tileAt(h);
    return tile?.sea ? SEA[tile.sea] : tile ? TERRAIN[tile.terrain] : null;
  };
  const isWalkable = h => !!terrainAt(h)?.walkable;
  const isRim = h => grid.has(h) && hexDistance(h, origin) === radius;
  const isSailable = h => {
    const sea = tileAt(h)?.sea;
    return !!sea && sea !== 'reef' && sea !== 'abyss' && !isRim(h);
  };
  const chart = Object.freeze(islands.map(({ land, ...info }) => Object.freeze({ ...info, size: land.length })));
  const islandAt = h => {
    const tile = tileAt(h);
    if (tile?.sea === 'tidal') return chart[0]; // Still on Lantern Isle, wading around its headlands.
    return tile?.island ? chart.find(i => i.id === tile.island) : null;
  };
  return Object.freeze({
    zoneId: DROWNED_REACH.id, seed, seedNumber, radius,
    generatorVersion: expand ? 3 : 2, resourceLayoutVersion: 2, poiLayoutVersion: 1, enemyLayoutVersion: 1, anomalyLayoutVersion: 1,
    cells: grid.cells, has: grid.has, tileAt, terrainAt, isRim, isWalkable, isSailable,
    harbour, sanctuary: harbour, reachableFromSanctuary: reachable, pass: null, countryAt: none,
    maxVantage: SHATTERED_COAST.lighthouseSight,
    islands: chart, islandAt,
    distanceFromShore: h => Math.min(17,depth[indexOf(h)]??255),
    landmarks: Object.freeze([...landmarks.values()]), landmarkAt: h => landmarks.get(indexOf(h)) ?? null,
    resourceNodes: Object.freeze(resources), resourceAt: h => nodeMap.get(indexOf(h)) ?? null,
    pois: empty, poiAt: none, ruinRingAt: none, lairs: empty, wonders: empty,
    enemySpawns: empty, anomalies: empty, anomalyFieldAt: none,
  });
}
