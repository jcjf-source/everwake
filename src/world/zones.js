/** A campaign has one player-chosen seed. Each map has its own generation baseline. */
import { FIRST_LAND, DROWNED_REACH } from '../data/zones.js';
import { hashString } from '../core/rng.js';
import { createWorld } from './world.js';
import { createHarbourWorld } from './harbour.js';

const zones = new Map([
  [FIRST_LAND.id, Object.freeze({ ...FIRST_LAND, generate: createWorld })],
  [DROWNED_REACH.id, Object.freeze({ ...DROWNED_REACH, generate: createHarbourWorld })],
]);

/** Unknown zones must never silently load the first land. */
export function playableZone(id) {
  const zone = zones.get(id);
  if (!zone?.generate) throw new Error('unknown or unavailable zone');
  return zone;
}

/** Keep the first land byte-for-byte compatible, including maximum-length seeds. */
export function zoneSeed(seed, id) {
  if (!zones.has(id)) throw new Error('unknown zone');
  if (id === FIRST_LAND.id) return seed;
  return `${id}-${hashString(`${id}:${seed}`).toString(16)}`;
}

/** The optional radius and generator let simulations use small maps and reuse a checked world. */
export function createZoneWorld(seed, id = FIRST_LAND.id, { radius, makeWorld } = {}) {
  const zone = playableZone(id);
  const localSeed = zoneSeed(seed, id);
  const size = radius ?? zone.radius;
  const world = (makeWorld ?? zone.generate)(localSeed, size);
  if (world.zoneId !== id || world.seed !== localSeed || world.radius !== size) {
    throw new Error('the generated world does not match the zone, seed or map size');
  }
  return world;
}
