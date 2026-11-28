/**
 * Distance tiers (G10; design: docs/EXPEDITION_REWORK.md §6): the Inner
 * Wilds, the Mid Wilds and the Deep Frontier, by hex distance from the
 * sanctuary (thresholds in data/expeditionTuning.js TIERS). A place's tier is
 * derived from where it is, never stored (README decision 21), so the
 * world's layout and every save baseline stay as they were.
 *
 * Pure.
 */
import { TIERS } from '../data/expeditionTuning.js';
import { DIRECTIONS, hexDistance, hexNeighbor, hexRing } from './hex.js';

/** Tier ids, innermost first. */
export const TIER_IDS = Object.freeze(TIERS.map((t) => t.id));

/** The tier index (0 inner, 1 mid, 2 deep) of a hex `distance` from the sanctuary. */
export function tierIndexAt(distance) {
  let i = 0;
  while (i + 1 < TIERS.length && distance >= TIERS[i + 1].from) i++;
  return i;
}

/** The tier index of hex `h` in `world` (0 if the world has no sanctuary). */
export const tierIndexOf = (world, h) => (world?.sanctuary ? tierIndexAt(hexDistance(h, world.sanctuary)) : 0);

/** The tier id of hex `h`: `'inner'`, `'mid'` or `'deep'`. */
export const tierOf = (world, h) => TIERS[tierIndexOf(world, h)].id;

/** The tier definition `{ id, name, from, health, damage }` of hex `h`. */
export const tierDefOf = (world, h) => TIERS[tierIndexOf(world, h)];

/** The tier definition by index or id. */
export const tierDef = (key) => (typeof key === 'number' ? TIERS[key] : TIERS.find((t) => t.id === key)) ?? null;

/**
 * Where each tier past the first begins, for drawing its ring (G10, the Map
 * dialog): per tier from the second, `{ tier, edges: [[inside, outside], …] }`
 * where each pair is a hex just inside the boundary and its neighbour just
 * outside it. Only pairs whose outside hex is on the map are listed.
 */
export function tierBoundaries(world) {
  return TIERS.slice(1).map((t) => {
    const edges = [];
    for (const out of hexRing(world.sanctuary, t.from)) {
      if (!world.has(out)) continue;
      for (let i = 0; i < DIRECTIONS.length; i++) {
        const inside = hexNeighbor(out, i);
        if (hexDistance(inside, world.sanctuary) === t.from - 1) edges.push([inside, out]);
      }
    }
    return { tier: t.id, edges };
  });
}

/** The largest health bonus any tier gives (for save checks that do not know the home). */
export const MAX_TIER_HEALTH = Math.max(...TIERS.map((t) => t.health));
