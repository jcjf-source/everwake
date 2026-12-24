/** A campaign has one player-chosen seed. Each map has its own generation baseline. */
import { FIRST_LAND, DROWNED_REACH, REACH_OPEN } from '../data/zones.js';
import { hashString } from '../core/rng.js';
import { createWorld } from './world.js';

const zones = new Map([
  [FIRST_LAND.id, Object.freeze({ ...FIRST_LAND, generate: createWorld })],
]);

// The shipped game stops at the overlook. Only the playtest and
// the simulation tools supply the second map's generator.
export function registerReach({ createReachWorld, originalHarbour, shipName, settleOnLoad, showAll = false }, preview = null, voyage = null, shore = null, storage = null, open = REACH_OPEN || !!preview) {
  zones.set(DROWNED_REACH.id, Object.freeze({
    ...DROWNED_REACH, generate: createReachWorld, originalHarbour, shipName, settleOnLoad, preview, voyage, shore, storage, open, showAll,
  }));
}

export const reachAccess = () => zones.get(DROWNED_REACH.id);
/** May the stair be taken down now? Being able to read the second map (reachAccess) is a separate question. */
export const harbourOpen = () => !!reachAccess()?.open;
/** Whether a playtest's progress outlasts its tab (it has a storage of its own on this device). */
export const playtestKept = () => !!reachAccess()?.storage;

/** Unknown zones must never silently load the first land. */
export function playableZone(id) {
  const zone = zones.get(id);
  if (!zone?.generate) throw new Error('unknown or unavailable zone');
  return zone;
}

/** Keep the first land byte-for-byte compatible, including maximum-length seeds. */
export function zoneSeed(seed, id) {
  if (id !== FIRST_LAND.id && id !== DROWNED_REACH.id) throw new Error('unknown zone');
  if (id === FIRST_LAND.id) return seed;
  return `${id}-${hashString(`${id}:${seed}`).toString(16)}`;
}

/** The optional radius and generator let simulations use small maps and reuse a checked world. */
export function createZoneWorld(seed, id = FIRST_LAND.id, { radius, makeWorld, terrainVersion } = {}) {
  const zone = playableZone(id);
  const localSeed = zoneSeed(seed, id);
  const size = radius ?? zone.radius;
  // Only the full voyage has a second coastline. Keep the independent
  // seven-island generator and the first land on their original signatures.
  const world = zone.voyage && !makeWorld ? zone.generate(localSeed, size, terrainVersion)
    : (makeWorld ?? zone.generate)(localSeed, size);
  if (world.zoneId !== id || world.seed !== localSeed || world.radius !== size) {
    throw new Error('the generated world does not match the zone, seed or map size');
  }
  return world;
}
