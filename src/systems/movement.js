/**
 * Player movement rules: route planning and single validated steps.
 *
 * Simulation only (no rendering or DOM). `checkStep` is the rule for a single
 * one-hex step; the move action (src/core/actions.js) uses it, so every step,
 * single or part of a route, goes through the turn pipeline (src/core/game.js)
 * and costs one turn. Long routes are walked one move action at a time by the
 * travel controller (travel.js), so the player never teleports.
 *
 * Every hex entered costs one turn. Route choice is weighted by cost: by
 * default the terrain `moveCost` (going around a forest beats pushing
 * through it); the game plans by the Wake instead (W06: `stepCost`, from
 * systems/wake.js planningCost), so the planned route raises the least Wake.
 */
import { terrainOn } from './tools.js';
import { hexDistance, hexRing, hexEquals } from '../world/hex.js';
import { findPath } from '../world/pathfinding.js';

/**
 * Cost of entering a hex of this world (Infinity if impassable or off the
 * map). W13: every rule here takes `world` as the player's ground
 * (systems/tools.js groundOf), so the Raft and the Picks open deep water
 * and mountains; a plain world is the ground with no tools.
 */
export function moveCostFn(world) {
  return (h) => {
    const t = terrainOn(world, h);
    return t && t.walkable ? t.moveCost : Infinity;
  };
}

/**
 * Plan a route from `from` to `to`.
 *
 * With `knows` (map memory's isKnown), routes cross only hexes the player
 * has mapped, and an unmapped destination is 'unexplored'. Planning then
 * never reads hidden terrain, so a preview cannot leak what fog conceals.
 * With `avoid` (hexes held by enemies the player can see), routes go
 * around those hexes; they are planned around where enemies are now, and
 * each step is re-validated as it is walked. `stepCost` weights each hex
 * entered (default: terrain `moveCost`); it must give finite costs ≥ 1 for
 * hexes that can be entered (world/pathfinding.js), and `cost` is its sum.
 * @param {{ knows?: ((h: {q:number,r:number}) => boolean) | null,
 *   avoid?: ((h: {q:number,r:number}) => boolean) | null,
 *   stepCost?: ((h: {q:number,r:number}) => number) | null }} [opts]
 * @returns {{ status: 'here' }
 *   | { status: 'outside' }
 *   | { status: 'unexplored' }
 *   | { status: 'impassable' }
 *   | { status: 'unreachable' }
 *   | { status: 'ok', path: Array<{q:number,r:number}>, cost: number }}
 *   `path` excludes the starting hex, so `path.length` is the number of steps.
 */
export function planRoute(world, from, to, { knows = null, avoid = null, stepCost = null } = {}) {
  if (!world.has(to)) return { status: 'outside' };
  if (hexDistance(from, to) === 0) return { status: 'here' };
  if (knows && !knows(to)) return { status: 'unexplored' };
  if (!world.isWalkable(to)) return { status: 'impassable' };
  const cost = stepCost ?? moveCostFn(world);
  const costOf = (h) => ((knows && !knows(h)) || (avoid && avoid(h)) ? Infinity : cost(h));
  const result = findPath(from, to, { costOf });
  if (!result.found) return { status: 'unreachable' };
  return { status: 'ok', path: result.path.slice(1), cost: result.cost };
}

/** The furthest from a sighted site that planTowards looks for mapped ground to head for. */
export const TOWARDS_REACH = 12;

/**
 * Exact squared Euclidean distance between two hex centres, in units of
 * `3 * size²` (exact integer, so ties never suffer floating-point drift).
 */
function hexEuclidSq(a, b) {
  const dq = a.q - b.q;
  const dr = a.r - b.r;
  return dq * dq + dq * dr + dr * dr;
}

/**
 * Plan a route towards a hex whose ground is not mapped yet (a sighted site,
 * W05, or a tap in the fog): to the mapped, walkable hex nearest to it that
 * can be reached, crossing mapped hexes only, as `planRoute` does, so nothing
 * hidden leaks. When several hexes on the closest ring are reachable, ties
 * break by cheapest route (default) or by exact Euclidean distance to `site`
 * first (`preferNearest: true`), then cheapest route.
 * @param {{ knows: (h: {q:number,r:number}) => boolean,
 *   avoid?: ((h: {q:number,r:number}) => boolean) | null,
 *   stepCost?: ((h: {q:number,r:number}) => number) | null,
 *   maxReach?: number,
 *   preferNearest?: boolean }} opts
 * @returns {{ status: 'here' } | { status: 'unreachable' }
 *   | { status: 'ok', destination: {q:number,r:number}, path: Array<{q:number,r:number}>, cost: number }}
 *   `here`: no mapped ground nearer the target than where the player stands;
 *   `unreachable`: there is some, but no mapped way to it.
 */
export function planTowards(world, from, site, { knows, avoid = null, stepCost = null, maxReach = TOWARDS_REACH, preferNearest = false }) {
  const own = hexDistance(from, site);
  let nearer = false;
  for (let d = 1; d <= maxReach && d < own; d++) {
    let best = null;
    for (const h of hexRing(site, d)) {
      if (!world.has(h) || !knows(h) || !world.isWalkable(h) || (avoid && avoid(h)) || hexEquals(h, from)) continue;
      nearer = true;
      const r = planRoute(world, from, h, { knows, avoid, stepCost });
      if (r.status !== 'ok') continue;
      const euclid = preferNearest ? hexEuclidSq(h, site) : 0;
      const better = !best
        || (preferNearest && euclid < best.euclid)
        || ((!preferNearest || euclid === best.euclid) && r.cost < best.cost);
      if (better) best = { destination: { q: h.q, r: h.r }, path: r.path, cost: r.cost, euclid };
    }
    if (best) return { status: 'ok', destination: best.destination, path: best.path, cost: best.cost };
  }
  return { status: nearer ? 'unreachable' : 'here' };
}

/**
 * Can the player step to `to`? It must be on the map, adjacent, and
 * walkable. Changes nothing.
 * @returns {{ ok: true } | { ok: false, reason: 'outside' | 'notAdjacent' | 'impassable' }}
 */
export function checkStep(player, world, to) {
  if (!world.has(to)) return { ok: false, reason: 'outside' };
  if (hexDistance(player.position, to) !== 1) return { ok: false, reason: 'notAdjacent' };
  if (!world.isWalkable(to)) return { ok: false, reason: 'impassable' };
  return { ok: true };
}
