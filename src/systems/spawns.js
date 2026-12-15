/**
 * Placing enemies that were not in the generated world (G09; W06 moved
 * them here from the night's dawn): the Wake's extra spawns
 * (systems/bands.js), the enemies a site's scene brings (systems/sites.js)
 * and the Hollow Coin's extra foe (systems/battleFlow.js).
 *
 * Placement follows the world's spawn rules: walkable dry land, not on a
 * point of interest, outside the sanctuary ward, on no one's hex. Enemies
 * added here are *transient*: removed when the expedition ends.
 *
 * Simulation only (no DOM).
 */
import { ENEMY_TYPES, ENEMY_TYPE_IDS } from '../data/enemies.js';
import { DIRECTIONS, hexDistance, hexEquals, hexNeighbor } from '../world/hex.js';
import { hashInts, toUnit } from '../core/rng.js';
import { inSanctuaryWard } from './enemies.js';
import { countryDef } from '../data/countries.js';

const isWater = (t) => t === 'deepWater' || t === 'shallowWater';

/** May a new enemy appear on `h` now? (walkable dry land, no POI, outside the ward, nobody there) */
export function canSpawnAt(game, h) {
  const w = game.world;
  if (!w.has(h) || !w.isWalkable(h) || isWater(w.tileAt(h).terrain) || w.poiAt?.(h)) return false;
  if (inSanctuaryWard(w, h) || hexEquals(h, game.player.position)) return false;
  return !game.enemies.at(h);
}

/**
 * The roaming type that suits `h` best (by habitat, and far enough out for it, with a
 * seeded jitter as in world/enemyPlacement.js), or null if none lives there.
 */
export function beastFor(game, h, salt) {
  const terrain = game.world.tileAt(h)?.terrain;
  let best = null;
  const far = hexDistance(h, game.world.sanctuary);
  const fauna = countryDef(game.world.tileAt(h)?.country)?.fauna;
  ENEMY_TYPE_IDS.forEach((id, i) => {
    const suit = (ENEMY_TYPES[id].habitat[terrain] ?? 0) * (fauna ? fauna[id] ?? 0 : 1);
    if (suit <= 0 || far < (ENEMY_TYPES[id].from ?? 0)) return;
    const score = suit * (0.6 + 0.8 * toUnit(hashInts(salt, h.q, h.r, 20 + i)));
    if (!best || score > best.score) best = { id, score };
  });
  return best ? best.id : null;
}

/** The first neighbour of `h` (in a seeded rotation) a new enemy may appear on, or null. */
export function freeNeighbour(game, h, salt) {
  const start = hashInts(salt, h.q, h.r, 5) % DIRECTIONS.length;
  for (let i = 0; i < DIRECTIONS.length; i++) {
    const n = hexNeighbor(h, (start + i) % DIRECTIONS.length);
    if (canSpawnAt(game, n)) return n;
  }
  return null;
}

/** Add a transient enemy of `type` at `at` (G09). Returns it. */
export function addTransient(game, type, at, mode = 'idle') {
  return game.enemies.add(type, at, game.enemies.nextId, { transient: true, mode });
}
