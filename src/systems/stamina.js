/**
 * Stamina costs and route estimates.
 *
 * Moving, gathering and searching spend daily stamina (`game.expedition.stamina`).
 * Stamina is checked in `validateAction` (core/actions.js) and spent before
 * the action applies (`payStamina` in core/game.js). Refused actions cost
 * neither a turn nor stamina.
 *
 * What costs what:
 *  - a step: the terrain's `moveCost` × NEW_GROUND_MULTIPLIER (2) onto a hex
 *    never walked (G01), × 1 onto walked ground;
 *  - Gather and Interact (search, open, read): ACTION_COSTS (3 each); a
 *    Gather costs 2 with any level of Scavenger (G14, `gatherStamina`);
 *  - everything else nothing: eat, equip, unequip, battle actions, return, wait, camp;
 *  - nothing at all on sanctuary ground (the ward, systems/enemies.js): a
 *    step onto it, or a Gather or Interact made standing in it.
 *
 * The day's ceiling is `maxStaminaOf(game)`: BASE_STAMINA plus Endurance
 * (G14). Day 1 starts there, and every dawn takes fatigue from it
 * (systems/dawn.js dawnStamina).
 *
 * Simulation only (no DOM).
 */
import { TERRAIN } from '../data/terrain.js';
import { ACTION_COSTS, BASE_STAMINA, NEW_GROUND_MULTIPLIER } from '../data/expeditionTuning.js';
import { UPGRADES, effectsOf, levelOf } from '../data/upgrades.js';
import { inSanctuaryWard } from './enemies.js';
import { planRoute } from './movement.js';

/** @typedef {{ q: number, r: number }} Hex */

/** The day's stamina ceiling: BASE_STAMINA plus Endurance (G14). */
export const maxStaminaOf = (game) => BASE_STAMINA + effectsOf(game).stamina;

/** What a Gather costs away from the ward: ACTION_COSTS.gather, or Scavenger's `gatherStamina` with any level (G14). */
export const gatherStaminaOf = (game) =>
  (levelOf(game?.progress?.upgrades, 'scavenger') > 0 ? UPGRADES.scavenger.gatherStamina : ACTION_COSTS.gather);

/**
 * The stamina a step onto `to` costs: Infinity if it is off the map or
 * impassable, 0 onto sanctuary ground.
 * @param {{ world: object, isWalked: (h: Hex) => boolean }} ctx
 * @param {Hex} to
 */
export function stepStamina({ world, isWalked }, to) {
  const tile = world.tileAt(to);
  const terrain = tile ? TERRAIN[tile.terrain] : null;
  if (!terrain || !terrain.walkable) return Infinity;
  if (inSanctuaryWard(world, to)) return 0;
  return isWalked(to) ? terrain.moveCost : terrain.moveCost * NEW_GROUND_MULTIPLIER;
}

/** Route planning weights (world/pathfinding.js needs finite costs ≥ 1): free steps plan as 1. */
export function planningCostOf(ctx) {
  return (h) => {
    const c = stepStamina(ctx, h);
    return c === 0 ? 1 : c;
  };
}

const stepContext = (game) => ({ world: game.world, isWalked: game.memory.isWalked });

/** How `game` plans routes: the cheapest in stamina (walked ground costs half). */
export const planningCost = (game) => planningCostOf(stepContext(game));

const inWard = (game) => inSanctuaryWard(game.world, game.player.position);

/**
 * The stamina `action` would cost now. Call only for an action that has
 * passed its own validation (actions.js).
 */
export function staminaCost(game, action) {
  switch (action.type) {
    case 'move': return stepStamina(stepContext(game), action.to);
    case 'gather': return inWard(game) ? 0 : gatherStaminaOf(game);
    case 'interact': return inWard(game) ? 0 : ACTION_COSTS.interact;
    default: return 0;
  }
}

/**
 * Can today's remaining stamina pay for `action`? Changes nothing.
 * @returns {{ ok: true, cost: number } | { ok: false, reason: 'noStamina', cost: number, stamina: number }}
 */
export function checkStamina(game, action) {
  const cost = staminaCost(game, action);
  const stamina = game.expedition?.stamina ?? 0;
  if (cost > 0 && stamina < cost) return { ok: false, reason: 'noStamina', cost, stamina };
  return { ok: true, cost };
}

/**
 * Pay for `action` (already checked) from `game.expedition.stamina`.
 * @returns {{ stamina: number }}
 */
export function payStamina(game, action) {
  const cost = staminaCost(game, action);
  if (cost === 0) return { stamina: 0 };
  const available = game.expedition?.stamina ?? 0;
  if (available < cost) throw new Error(`stamina was checked but cannot be paid (${available} < ${cost})`);
  game.expedition.stamina = available - cost;
  return { stamina: cost };
}

/**
 * Total stamina `path` will spend from where the player stands now (Infinity
 * if any step is impassable). Pure.
 * @param {{ world: object, isWalked: (h: Hex) => boolean }} ctx
 * @param {Hex[]} path the hexes to enter, in order (not the start)
 */
export function routeStamina({ world, isWalked }, path) {
  let stamina = 0;
  for (const to of path) {
    const cost = stepStamina({ world, isWalked }, to);
    if (!Number.isFinite(cost)) return Infinity;
    stamina += cost;
  }
  return stamina;
}

/**
 * The route readout's numbers for `path` from where the player stands now.
 * @returns {{ stamina: number, available: number, shortfall: number, covered: boolean }}
 */
export function routeEstimate(game, path) {
  const stamina = routeStamina({ world: game.world, isWalked: game.memory.isWalked }, path);
  const available = game.expedition?.stamina ?? 0;
  const shortfall = Math.max(0, stamina - available);
  return { stamina, available, shortfall, covered: available >= stamina };
}

/**
 * The Home estimate: the stamina to reach the sanctuary from where the player
 * stands, along the cheapest route over mapped ground (walked hexes cost less).
 * @returns {{ status: 'home' } | { status: 'noRoute' }
 *   | ({ status: 'ok', steps: number } & ReturnType<typeof routeEstimate>)}
 */
export function homeEstimate(game) {
  const { world, player, memory } = game;
  if (inSanctuaryWard(world, player.position)) return { status: 'home' };
  const route = planRoute(world, player.position, world.sanctuary, { knows: memory.isKnown, stepCost: planningCost(game) });
  if (route.status !== 'ok') return { status: 'noRoute' };
  return { status: 'ok', steps: route.path.length, ...routeEstimate(game, route.path) };
}
