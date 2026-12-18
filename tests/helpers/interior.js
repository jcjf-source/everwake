/**
 * Helpers for tests at sites that are walked into (systems/interior.js: caves
 * and ruins), through the real turn pipeline: use the site as far as its
 * first scene, walk to a hex inside, and come out.
 */
import { insideLayout, chambersOf } from '../../src/systems/interior.js';
import { findPath } from '../../src/world/pathfinding.js';

/**
 * Walk inside to `to` (a hex of floor), stopping where a scene or a battle
 * opens. Returns the last step's result (null if already there).
 */
export function walkInside(turns, game, to) {
  const layout = insideLayout(game);
  const way = findPath(game.interior.position, to, { costOf: (h) => (layout.isWalkable(h) ? 1 : Infinity) }).path.slice(1);
  let r = null;
  for (const step of way) {
    r = turns.perform(game, { type: 'interiorMove', to: step });
    if (!r.ok) throw new Error(`a step inside was refused: ${r.reason}`);
    if (game.scene || game.battle || !game.interior) break;
  }
  return r;
}

/** Walk into the nearest chamber not yet opened (its scene opens). Returns that step's result, or null if none is left. */
export function openNextChamber(turns, game) {
  const layout = insideLayout(game);
  const costOf = (h) => (layout.isWalkable(h) ? 1 : Infinity);
  const next = chambersOf(game).filter((c) => !c.opened && !c.lost && !c.warded)
    .map((c) => ({ c, steps: findPath(game.interior.position, c.at, { costOf }).path?.length }))
    .filter(({ steps }) => steps)
    .sort((a, b) => a.steps - b.steps || a.c.index - b.c.index)[0];
  return next ? walkInside(turns, game, next.c.at) : null;
}

/**
 * Use the site at `at` as a player does: the `interact` action, and where
 * that goes inside, on into the chamber holding the site's own scene.
 * Returns the result that opened the scene (its events
 * begin with `interacted`), with `entered`: the result of going in; or the
 * `interact` result itself where the site is not walked into or the action
 * was refused.
 */
export function useSite(turns, game, at) {
  const entered = turns.perform(game, { type: 'interact', at });
  if (!entered.ok || !game.interior || game.scene || game.battle) return entered;
  const layout = insideLayout(game);
  const r = layout.kind === 'ruin' ? walkInside(turns, game, layout.chambers[0].at) : openNextChamber(turns, game);
  return { ...r, entered };
}

/** Come out of the place the wanderer is inside, by its mouth (nothing on the map). Returns the leaving result, or null. */
export function comeOut(turns, game) {
  if (!game.interior) return null;
  walkInside(turns, game, insideLayout(game).mouth);
  const r = turns.perform(game, { type: 'interiorLeave' });
  if (!r.ok) throw new Error(`coming out was refused: ${r.reason}`);
  return r;
}
