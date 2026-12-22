/**
 * The generated world: a seed, a bounded hexagonal region of generated
 * tiles, and the sanctuary location.
 *
 * This is the immutable *world definition* (seed-driven), including the
 * generated resource nodes (resourceNodes.js) and points of interest
 * (poiPlacement.js) and enemy spawns (enemyPlacement.js). Mutable world changes (gathered nodes, searched or
 * opened POIs) live in worldChanges.js.
 *
 * Expanding to chunks later: `createTerrainGenerator(seed).tileAt(q, r)` is
 * already a pure function of seed and coordinate, so a chunk is just the
 * tiles of an axial block evaluated on demand. Only the sanctuary search is
 * global here (it flood-fills the bounded map); an unbounded world would run
 * the same search over a fixed spawn region around (0,0) instead.
 */
import { TERRAIN } from '../data/terrain.js';
import { hex, hexDistance, hexLine, hexNeighbors, hexesInRange } from './hex.js';
import { createHexGrid } from './hexGrid.js';
import { createTerrainGenerator, GENERATOR_VERSION } from './worldGen.js';
import { createNoise2D, fbm } from './noise.js';
import { hashInts } from '../core/rng.js';
import { WORLD } from '../data/expeditionTuning.js';
import { seedToNumber } from './seed.js';
import { placeResourceNodes, RESOURCE_LAYOUT_VERSION } from './resourceNodes.js';
import { placePois, POI_LAYOUT_VERSION } from './poiPlacement.js';
import { placeEnemies, keeperSites, ENEMY_LAYOUT_VERSION } from './enemyPlacement.js';
import { planMoats, growMoats, countReach, moatLookup, nearestFit, withPockets } from './keepMoats.js';
import { placeAnomalies, ANOMALY_LAYOUT_VERSION } from './anomalyPlacement.js';
import { layCountries } from './countries.js';
import { placeWonders } from './wonders.js';

const ORIGIN = hex(0, 0);

/**
 * @param {string} seed normalised seed text (see seed.js)
 * @param {number} radius map radius in hexes
 */
export function createWorld(seed, radius) {
  const grid = createHexGrid(radius);
  const seedNumber = seedToNumber(seed);
  const gen = createTerrainGenerator(seedNumber);

  // Dense storage for the bounded region: index = (r+R)*(2R+1) + (q+R).
  const span = 2 * radius + 1;
  const indexOf = (h) => (grid.has(h) ? (h.r + radius) * span + (h.q + radius) : -1);
  const tiles = new Array(span * span).fill(null);
  const rim = createRim(seedNumber, radius);
  for (const h of grid.cells) tiles[indexOf(h)] = rim(gen.tileAt(h.q, h.r));
  // The rim's sea keeps a shallow margin wherever it meets land, as lakes do (worldGen layer 5).
  const margin = [];
  for (const h of grid.cells) {
    const t = tiles[indexOf(h)];
    if (t.terrain !== 'deepWater' || radius - hexDistance(h, ORIGIN) > WORLD.rimMax) continue;
    if (hexNeighbors(h).some((n) => grid.has(n) && !isWaterId(tiles[indexOf(n)].terrain) && tiles[indexOf(n)].terrain !== 'mountains')) margin.push(h);
  }
  for (const h of margin) tiles[indexOf(h)] = Object.freeze({ ...tiles[indexOf(h)], terrain: 'shallowWater', river: false });
  /** @returns {import('./worldGen.js').Tile | null} */
  function tileAt(h) {
    const i = indexOf(h);
    return i < 0 ? null : tiles[i];
  }

  const isWalkable = (h) => {
    const t = tileAt(h);
    return !!t && TERRAIN[t.terrain].walkable;
  };

  // The sanctuary stands by the south-west wall, as far from the pass as the land allows: the whole map lies
  // between them. (A map too small for a pass keeps its sanctuary in the middle.)
  const sanctuary = placeSanctuary(grid, tileAt, isWalkable, radius, radius >= PASS_MIN_RADIUS ? sanctuaryAnchor(radius) : ORIGIN);
  // The pass out of the land: a stair cut through the rim to the middle of its north-east edge.
  const pass = radius >= PASS_MIN_RADIUS
    ? carvePass(radius, sanctuary.hex, isWalkable, tileAt, (h, terrain) => { tiles[indexOf(h)] = Object.freeze({ ...tiles[indexOf(h)], terrain, river: false }); })
    : null;
  const stairMarks = new Uint8Array(span * span);
  for (const h of pass?.stair ?? []) stairMarks[indexOf(h)] = 1;
  const onStair = (h) => { const i = indexOf(h); return i >= 0 && stairMarks[i] === 1; };
  const steps = [];
  const reachable = pass ? floodWalkable(sanctuary.hex, isWalkable, steps) : [];
  if (pass) sanctuary.reachable = reachable.length;

  // The countries (data/countries.js): each tile says which it lies in, and its ground is that country's.
  const beside = new Set((pass?.stair ?? []).flatMap((h) => [h, ...hexNeighbors(h)]).map((h) => `${h.q},${h.r}`));
  const laid = layCountries(seedNumber, {
    cells: grid.cells, tileAt, sanctuary: sanctuary.hex,
    keep: (h) => radius - hexDistance(h, ORIGIN) <= WORLD.rimMax + 1 || beside.has(`${h.q},${h.r}`),
  });
  for (const [h, { country, terrain }] of laid) tiles[indexOf(h)] = Object.freeze({ ...tiles[indexOf(h)], terrain, country });

  // The rim's wall: its deep water and mountains, which no tool opens (systems/tools.js groundOf).
  const rimWall = new Uint8Array(span * span);
  for (const h of grid.cells) {
    const t = tiles[indexOf(h)].terrain;
    if (radius - hexDistance(h, ORIGIN) <= WORLD.rimMax && (t === 'deepWater' || t === 'mountains')) rimWall[indexOf(h)] = 1;
  }
  const isRim = (h) => { const i = indexOf(h); return i >= 0 && rimWall[i] === 1; };

  // No resource nodes on the rim wall (nothing could ever reach them), nor on the stair to the pass.
  const resources = placeResourceNodes(seedNumber, grid.cells.filter((h) => !isRim(h) && !onStair(h)), tileAt, indexOf, sanctuary.hex);
  const pois = placePois(seedNumber, {
    radius, has: grid.has, isRim, tileAt, isWalkable, resourceAt: resources.nodeAt, indexOf, sanctuary: sanctuary.hex,
    pass: pass?.at ?? null, stair: pass?.stair ?? [], onStair,
  });
  const placing = { radius, has: grid.has, tileAt, isWalkable, poiAt: pois.poiAt, pois: pois.pois, sanctuary: sanctuary.hex, pass: pass?.at ?? null };
  const placedSpawns = placeEnemies(seedNumber, placing);
  // W11: anomaly fields, placed last and clear of everything else; their hearts are places too.
  const anomalies = placeAnomalies(seedNumber, {
    radius, has: grid.has, tileAt, isWalkable, sanctuary: sanctuary.hex, pois: pois.pois, resourceAt: resources.nodeAt, enemySpawns: placedSpawns,
  });
  // (Numeric keys: these are read for every hex on screen on every repaint.)
  const numKey = (h) => h.q * 65536 + h.r;
  const heartAt = new Map(anomalies.hearts.map((h) => [numKey(h), Object.freeze(h)]));
  const fieldAt = new Map();
  for (const f of anomalies.fields) {
    Object.freeze(f.heart);
    for (const h of f.hexes) { Object.freeze(h); fieldAt.set(numKey(h), f); }
    Object.freeze(f.hexes);
    Object.freeze(f);
  }
  const allPois = Object.freeze([...pois.pois, ...heartAt.values()].sort((a, b) => a.r - b.r || a.q - b.q));
  const poiAt = (h) => pois.poiAt(h) ?? heartAt.get(numKey(h)) ?? null;
  // The lake and the mountains two of the keeps stand behind (keepMoats.js), laid once all else has its place.
  const cores = planMoats(keeperSites(seedNumber, placing), { tileAt, isWalkable, isRim, onStair, indexOf, size: span * span, sanctuary: sanctuary.hex });
  const inCore = moatLookup(cores);
  const wonders = placeWonders(seedNumber, {
    reachable, steps, sanctuary: sanctuary.hex, tileAt, indexOf, onStair, resourceAt: resources.nodeAt,
    pois: allPois, enemies: placedSpawns, fields: anomalies.fields, closed: (h) => !!inCore(h),
  });
  const resourceAt = (h) => (inCore(h) ? null : resources.nodeAt(h));
  // A beast that lived where a core lies lives beside it instead. (Its id and its place in the list are kept.)
  const homes = new Set(placedSpawns.map((e) => numKey(e)));
  const enemySpawns = Object.freeze(placedSpawns.map((e) => {
    if (!inCore(e) || e.site) return e;
    const to = nearestFit(e, (h) => isWalkable(h) && !isWaterId(tileAt(h).terrain) && !inCore(h) && !poiAt(h) && !homes.has(numKey(h))
      && !resourceAt(h) && !fieldAt.has(numKey(h)) && !wonders.some((w) => hexDistance(w.at, h) <= 2));
    if (!to) return e;
    homes.add(numKey(to));
    return Object.freeze({ ...e, q: to.q, r: to.r });
  }));
  const grown = growMoats(seedNumber, cores, {
    tileAt, isWalkable,
    free: (h) => !isRim(h) && !beside.has(`${h.q},${h.r}`) && !poiAt(h) && !pois.ruinRingAt(h) && !hexNeighbors(h).some(poiAt) && !resourceAt(h)
      && !homes.has(numKey(h)) && !fieldAt.has(numKey(h)) && !wonders.some((w) => hexDistance(w.at, h) <= 2),
  });
  for (const [h, change] of grown.tiles) tiles[indexOf(h)] = Object.freeze({ ...tiles[indexOf(h)], ...change, river: false });
  const moats = grown.moats.length ? withPockets(grown.moats, reachable, { sanctuary: sanctuary.hex, isWalkable, indexOf, size: span * span }) : grown.moats;
  const moatAt = moatLookup(moats);
  if (moats.length) sanctuary.reachable = countReach(sanctuary.hex, isWalkable, indexOf, span * span);

  return Object.freeze({
    seed,
    /** Numeric form of the seed (hash input for per-coordinate features). */
    seedNumber,
    generatorVersion: GENERATOR_VERSION,
    radius,
    cells: grid.cells,
    has: grid.has,
    tileAt,
    isWalkable,
    /** The world's rim wall (createRim): deep water and mountains at the edge that no tool opens. */
    isRim,
    sanctuary: sanctuary.hex,
    /** The id of the country hex `h` lies in (data/countries.js), or null off the map. */
    countryAt: (h) => tileAt(h)?.country ?? null,
    /** The lairs of the countries' lords (world/poiPlacement.js `placeLairs`): `[{ q, r, country, … }]`, the world's own sites. */
    lairs: Object.freeze(pois.pois.filter((p) => p.type === 'lair')),
    /** Size of the walkable region reachable from the sanctuary. */
    reachableFromSanctuary: sanctuary.reachable,
    /**
     * The pass out of the land (docs/THE_CENTRE.md §4), or null on a map too small for one:
     * `{ at, foot, stair }`. `at` is the pass itself, a site in the rim wall at the middle of the
     * north-east edge; `stair` the hexes cut through the rim up to it, from the top down; `foot`
     * the highest of them, where the pass is reached from.
     */
    pass: pass && Object.freeze({ at: Object.freeze(pass.at), foot: Object.freeze(pass.stair[0]), stair: Object.freeze(pass.stair.map((h) => Object.freeze(h))) }),
    resourceLayoutVersion: RESOURCE_LAYOUT_VERSION,
    /** The generated resource node at a hex (baseline: never depleted), or null. */
    resourceAt,
    /** Every generated resource node, in map row order. */
    resourceNodes: moats.length ? Object.freeze(resources.nodes.filter((n) => !inCore(n))) : resources.nodes,
    poiLayoutVersion: POI_LAYOUT_VERSION,
    /** The generated point of interest at a hex (baseline: never used), or null. W11: anomaly hearts too. */
    poiAt,
    /** The ruin whose walls stand on hex `h`, one of its `ring` (world/poiPlacement.js `ruinRing`), or null. */
    ruinRingAt: pois.ruinRingAt,
    /** Every generated point of interest, in map row order. */
    pois: allPois,
    /** Open-air Wildsong grounds, separate from the sites that draw scenes. */
    wonders,
    /** The lake and the mountains round the keeps that take a tool to reach (keepMoats.js): `[{ keep, terrain, tool, hexes, pocket }]`. */
    moats,
    /** The one of them a hex is part of or shut in by, or null. */
    moatAt,
    anomalyLayoutVersion: ANOMALY_LAYOUT_VERSION,
    /** W11: the anomaly fields `{ id, kind, heart, hexes, dir }`, by tier then placement order. */
    anomalies: Object.freeze(anomalies.fields),
    /** W11: the anomaly field a hex belongs to (as placed; systems/anomalies.js adds Surging's growth), or null. */
    anomalyFieldAt: (h) => fieldAt.get(numKey(h)) ?? null,
    enemyLayoutVersion: ENEMY_LAYOUT_VERSION,
    /** Where each enemy lives (baseline: live positions are game state, systems/enemies.js), row order. */
    enemySpawns,
  });
}

/** A map smaller than this has no pass: its rim is most of it. */
export const PASS_MIN_RADIUS = 24;

/** How far in from the map's edge the sanctuary is looked for: past the rim, with room for its ward and a first walk. */
export const SANCTUARY_INSET = WORLD.rimMax + 6;

/**
 * Where the sanctuary is looked for on a map of `radius`: the middle of the
 * south-west edge, SANCTUARY_INSET rings in. It is the point straight
 * across the map from the pass (`passHexOf`), so the road from one to the
 * other runs the whole breadth of the land.
 */
export function sanctuaryAnchor(radius) {
  const d = radius - SANCTUARY_INSET;
  return hex(-d, Math.round(d / 2));
}

/** Where the pass stands on a map of `radius`: the middle of the north-east edge, one ring in from the last. */
export function passHexOf(radius) {
  const q = radius - 1;
  return hex(q, -Math.round(q / 2));
}

/**
 * Cut the pass (docs/THE_CENTRE.md §4: the first land's is a cliff stair).
 * The pass itself is a mountain hex in the rim wall; a stair of rocky
 * ground runs from beside it straight in towards the middle of the map,
 * through the rim and on over whatever lies in the way, until it meets
 * ground that can be walked to from the sanctuary. Where the stair crosses
 * the rim, open sea beside it becomes cliff, so the pass reads as a notch
 * in a wall whether the rim there was a range or a coast; where it crosses
 * a lake further in, it is a causeway with shallows on either side. Changes tiles
 * through `set(h, terrain)`.
 * @returns {{ at: {q:number,r:number}, stair: {q:number,r:number}[] }} `stair` from the top down
 */
function carvePass(radius, sanctuary, isWalkable, tileAt, set) {
  const at = passHexOf(radius);
  const key = (h) => `${h.q},${h.r}`;
  const home = new Set(floodWalkable(sanctuary, isWalkable).map(key));
  const inRim = (h) => radius - hexDistance(h, ORIGIN) <= WORLD.rimMax;
  const stair = [];
  for (const h of hexLine(at, ORIGIN).slice(1)) {
    if (!inRim(h) && home.has(key(h))) break;
    stair.push(h);
  }
  const cut = new Set([key(at), ...stair.map(key)]);
  // Beside the stair, open water becomes cliff where it crosses the rim (and a hex beyond, so the rim's sea
  // never laps the stair), and shallows further in, as every shore has.
  const byRim = (h) => radius - hexDistance(h, ORIGIN) <= WORLD.rimMax + 1;
  for (const h of [at, ...stair]) {
    for (const n of hexNeighbors(h)) {
      if (!cut.has(key(n)) && tileAt(n)?.terrain === 'deepWater') set(n, byRim(h) ? 'mountains' : 'shallowWater');
    }
  }
  set(at, 'mountains');
  for (const h of stair) set(h, 'rocky');
  return { at, stair };
}

const RIM_SALT = 0x51a7e0d9;
const isWaterId = (t) => t === 'deepWater' || t === 'shallowWater';
/** Elevation from which the rim is a wall of mountains rather than open sea. */
const RIM_CLIFF = 0.6;

/**
 * The world's natural edge (larger-world pass): the outermost rings of the
 * bounded map become open sea, or a wall of mountains where the land runs
 * high, so the end of the map reads as a coast or a range rather than a
 * void. The band is WORLD.rimMin–rimMax hexes deep, varying smoothly round
 * the map, with a shallow margin on its inner edge where it is sea. Pure:
 * a function of the seed, the radius and the tile. Rim tiles keep their
 * elevation and moisture, so nothing downstream (resources, sites) treats
 * them as anything but water or mountains.
 */
export function createRim(seedNumber, radius) {
  const noise = createNoise2D(hashInts(seedNumber, RIM_SALT));
  const { rimMin, rimMax } = WORLD;
  const span = rimMax - rimMin;
  return (tile) => {
    const inward = radius - hexDistance(tile, ORIGIN);
    if (inward >= rimMax + 1) return tile;
    const x = Math.sqrt(3) * (tile.q + tile.r / 2);
    const y = 1.5 * tile.r;
    const depth = rimMin + span * (fbm(noise, x / 14, y / 14, 2) * 0.5 + 0.5);
    if (inward >= depth + 1) return tile;
    const cliff = tile.elevation >= RIM_CLIFF;
    let terrain;
    if (inward >= depth) terrain = cliff ? tile.terrain : 'shallowWater';
    else terrain = cliff ? 'mountains' : 'deepWater';
    if (terrain === tile.terrain) return tile;
    return Object.freeze({ ...tile, terrain, river: false });
  };
}

/** Walkable hexes connected to `start`. When asked, also record the
 * shortest walk to each in the same breadth-first pass, in result order. */
export function floodWalkable(start, isWalkable, steps = null) {
  const seen = new Set([`${start.q},${start.r}`]);
  const out = [start];
  if (steps) steps[0] = 0;
  for (let i = 0; i < out.length; i++) {
    for (const n of hexNeighbors(out[i])) {
      const k = `${n.q},${n.r}`;
      if (seen.has(k) || !isWalkable(n)) continue;
      seen.add(k);
      if (steps) steps[out.length] = steps[i] + 1;
      out.push(n);
    }
  }
  return out;
}

/** How far from where it is looked for the sanctuary may be placed before any ground of the main land will do. */
const SANCTUARY_REACH = 14;

/**
 * Pick a safe, accessible start: a grassland hex (falling back to any
 * easy walkable terrain) in the largest walkable region, with all six
 * neighbours walkable, as close to `anchor` as possible (within
 * SANCTUARY_REACH of it and on the map; else the nearest hex of that
 * region). Deterministic: candidates are scanned in hexesInRange order,
 * sorted by distance from the anchor with a stable sort.
 */
function placeSanctuary(grid, tileAt, isWalkable, radius, anchor = ORIGIN) {
  // Largest connected walkable region.
  const regionOf = new Map();
  let best = [];
  for (const h of grid.cells) {
    const k = `${h.q},${h.r}`;
    if (regionOf.has(k) || !isWalkable(h)) continue;
    const region = floodWalkable(h, isWalkable);
    for (const c of region) regionOf.set(`${c.q},${c.r}`, region);
    if (region.length > best.length) best = region;
  }
  if (best.length === 0) {
    // Degenerate world with no walkable land at all; keep the centre.
    return { hex: ORIGIN, reachable: 0 };
  }

  const inBest = (h) => regionOf.get(`${h.q},${h.r}`) === best;
  const safe = (h) => hexNeighbors(h).every(isWalkable);
  // (From the middle of the map the search is as wide as it always was: three quarters of the radius.)
  const reach = hexDistance(anchor, ORIGIN) === 0 ? Math.min(radius, Math.floor(radius * 0.75)) : SANCTUARY_REACH;
  // (By the wall, never in the rim's own band: the sanctuary has open ground on every side.)
  const inland = (h) => hexDistance(anchor, ORIGIN) === 0 || radius - hexDistance(h, ORIGIN) > WORLD.rimMax + 1;
  const byCentre = hexesInRange(anchor, reach).filter((h) => grid.has(h) && inland(h))
    .sort((a, b) => hexDistance(a, anchor) - hexDistance(b, anchor));

  const preferences = [
    (t) => t.terrain === 'grassland',
    (t) => TERRAIN[t.terrain].moveCost <= 2 && t.terrain !== 'shallowWater',
  ];
  for (const prefer of preferences) {
    const found = byCentre.find((h) => inBest(h) && prefer(tileAt(h)) && safe(h));
    if (found) return { hex: found, reachable: best.length };
  }
  // Last resort: nearest hex of the largest region to where it was looked for.
  const nearest = [...best].sort((a, b) => (inland(b) - inland(a)) || hexDistance(a, anchor) - hexDistance(b, anchor))[0];
  return { hex: nearest, reachable: best.length };
}
