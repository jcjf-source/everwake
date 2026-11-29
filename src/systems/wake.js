/**
 * The Wake (W06; design: docs/EXPLORATION_REWORK.md §5): how strongly the
 * land has woken around the player. It is the expedition's one clock, in
 * place of G05's stamina, fatigue, day parts, hunger and nights and G09's
 * threat. It only rises while the player is out, and is 0 again when the
 * expedition ends. There is no resting and no waiting it out.
 *
 *   game.expedition.wake       the whole Wake (bands and effects use it)
 *   game.expedition.wakeCarry  eighths of a Wake from travel, not yet whole (0–7)
 *   game.expedition.hurtCarry  past Breaking: move-cost not yet paid in health (0 to WAKE.hurtCost − 1)
 *   tally.peakWake             the highest Wake of the expedition (its report keeps it)
 *
 * **What raises it** (data/expeditionTuning.js WAKE):
 *  - travel: +1 per WAKE.newGroundCost move-cost onto ground never walked,
 *    +1 per WAKE.walkedCost onto walked ground, counted in eighths
 *    (`stepEighths`), so short hops add up;
 *  - searching, opening or reading a site (the interact that opens its
 *    scene or gives its finds): WAKE.site; an event option may add more or
 *    take some away (its `wake` effect, systems/sites.js);
 *  - a battle: WAKE.battleWon when won, WAKE.battleFled when fled
 *    (systems/battleFlow.js endBattle);
 *  - a Gather: WAKE.gather, or none with any level of Scavenger.
 * Nothing costs Wake on sanctuary ground (the ward): not a step onto it, nor
 * a Gather or an Interact made standing in it.
 *
 * **Bands** (WAKE_BANDS: Quiet, Stirring, Restless, Surging, Breaking): what
 * each one does to the wild is in systems/bands.js. Crossing into a higher
 * band is a `wakeBand` event, so the readout and the HUD can mark it.
 *
 * **Past Breaking** (Wake 100+), travel also costs health: 1 per
 * WAKE.hurtCost move-cost at Breaking, 1 more for every WAKE.hurtStep Wake
 * above it (`hurtRate`), at the Wake before the step. The rest carries over
 * (`hurtCarry`). At 0 health the player falls (systems/combat.js, cause
 * `wake`).
 *
 * The turn pipeline (core/game.js) works out a step's charge before the
 * step (`chargeOf`: the hex is not yet walked) and pays it after
 * (`payCharge`); the other gains go through `raiseWake`.
 *
 * Simulation only (no DOM).
 */
import { anomalyAvoidCost } from './anomalies.js';
import { relicRule } from './relics.js';
import { TERRAIN } from '../data/terrain.js';
import { WAKE, WAKE_BANDS } from '../data/expeditionTuning.js';
import { levelOf } from '../data/upgrades.js';
import { inSanctuaryWard } from './enemies.js';
import { planRoute } from './movement.js';

/** @typedef {{ q: number, r: number }} Hex */

/** Travel Wake is counted in eighths of a Wake. */
export const EIGHTHS = 8;

/** The Wake now: the expedition's, or 0 between expeditions. */
export const wakeOf = (game) => (game.expedition?.status === 'active' ? game.expedition.wake ?? 0 : 0);

/** The index in WAKE_BANDS of the band `wake` falls in. */
export function bandIndexAt(wake) {
  let i = 0;
  while (i + 1 < WAKE_BANDS.length && wake >= WAKE_BANDS[i + 1].from) i++;
  return i;
}

/** The band `wake` falls in: `{ id, name, from }`. */
export const bandAt = (wake) => WAKE_BANDS[bandIndexAt(wake)];

/** The band index for `game` now (0, Quiet, between expeditions). */
export const bandIndexOf = (game) => bandIndexAt(wakeOf(game));

/** The index of a band by id ('quiet' … 'breaking'). */
export const bandIndex = (id) => WAKE_BANDS.findIndex((b) => b.id === id);

/** Is `game` at band `id` or higher? */
export const atBand = (game, id) => bandIndexOf(game) >= bandIndex(id);

/** The Wake at which Breaking begins. */
export const BREAKING = WAKE_BANDS[WAKE_BANDS.length - 1].from;

/** Health per WAKE.hurtCost move-cost of travel at `wake`: 0 below Breaking. */
export const hurtRate = (wake) => (wake < BREAKING ? 0 : 1 + Math.floor((wake - BREAKING) / WAKE.hurtStep));

// ---------------------------------------------------------------- what things cost

/**
 * The eighths of a Wake a step onto `to` adds: Infinity if it is off the
 * map or impassable, 0 onto sanctuary ground.
 * @param {{ world: object, isWalked: (h: Hex) => boolean }} ctx
 */
export function stepEighths({ world, isWalked }, to) {
  const tile = world.tileAt(to);
  const terrain = tile ? TERRAIN[tile.terrain] : null;
  if (!terrain || !terrain.walkable) return Infinity;
  if (inSanctuaryWard(world, to)) return 0;
  const per = isWalked(to) ? WAKE.walkedCost : WAKE.newGroundCost;
  return Math.round((terrain.moveCost * EIGHTHS) / per);
}

/** The move-cost a step onto `to` counts towards the health cost past Breaking (0 onto sanctuary ground). */
export function stepHurtCost(world, to) {
  const tile = world.tileAt(to);
  if (!tile || inSanctuaryWard(world, to)) return 0;
  return TERRAIN[tile.terrain].moveCost;
}

/** Route planning weights (world/pathfinding.js needs finite costs ≥ 1): the Wake in eighths, free steps as 1. */
export function planningCostOf(ctx) {
  return (h) => {
    const c = stepEighths(ctx, h);
    return c === 0 ? 1 : c;
  };
}

const stepContext = (game) => ({ world: game.world, isWalked: game.memory.isWalked });

/**
 * How `game` plans routes: the least Wake (walked ground costs half). W11:
 * known anomaly ground costs ANOMALY.avoidCost more, so routes go round it.
 */
export function planningCost(game) {
  const base = planningCostOf(stepContext(game));
  return (h) => base(h) + anomalyAvoidCost(game, h);
}

const inWard = (game) => inSanctuaryWard(game.world, game.player.position);

/** What a Gather adds away from the ward: WAKE.gather, none with any level of Scavenger. */
export const gatherWakeOf = (game) => (levelOf(game?.progress?.upgrades, 'scavenger') > 0 ? 0 : WAKE.gather);

/**
 * The Wake `action` will add, worked out before it applies (so a step is
 * charged by the ground as it was): `{ eighths, hurtCost, whole }`.
 * `eighths` and `hurtCost` are a step's; `whole` is a Gather's or an Interact's.
 */
export function chargeOf(game, action) {
  if (game.expedition?.status !== 'active') return { eighths: 0, hurtCost: 0, whole: 0 };
  switch (action.type) {
    case 'move': {
      const e = stepEighths(stepContext(game), action.to);
      return { eighths: Number.isFinite(e) ? e : 0, hurtCost: stepHurtCost(game.world, action.to), whole: 0 };
    }
    case 'gather': return { eighths: 0, hurtCost: 0, whole: inWard(game) ? 0 : gatherWakeOf(game) };
    // W09: activating a waystone adds no Wake of its own (the hold's battle does).
    // W10: the Still Hourglass (`siteNoWake`): opening a site adds no Wake.
    case 'interact': return {
      eighths: 0, hurtCost: 0,
      whole: inWard(game) || game.world.poiAt?.(action.at)?.type === 'waystone' || relicRule(game, 'siteNoWake') ? 0 : WAKE.site,
    };
    // W12: searching a lead's site is opening a site.
    case 'searchLead': return { eighths: 0, hurtCost: 0, whole: inWard(game) || relicRule(game, 'siteNoWake') ? 0 : WAKE.site };
    default: return { eighths: 0, hurtCost: 0, whole: 0 };
  }
}

// ---------------------------------------------------------------- changing it

/** `wakeBand { band, name, index, from, wake }` events for each band `from` → `to` crosses upward. */
function bandEvents(before, after) {
  const events = [];
  for (let i = bandIndexAt(before) + 1; i <= bandIndexAt(after); i++) {
    const b = WAKE_BANDS[i];
    events.push({ type: 'wakeBand', band: b.id, name: b.name, index: i, wake: after });
  }
  return events;
}

/** Set the Wake to `wake` (never below 0), keeping the peak. Returns the band events. */
function setWake(game, wake) {
  const x = game.expedition;
  const before = x.wake;
  x.wake = Math.max(0, wake);
  x.tally.peakWake = Math.max(x.tally.peakWake ?? 0, x.wake);
  return bandEvents(before, x.wake);
}

/**
 * Raise (or, with a negative `amount`, lower) the Wake by a whole amount
 * from `source` ('site', 'gather', 'battle', 'event', …). Returns
 * `wake { amount, wake, source }` (nothing for 0) and any `wakeBand` events.
 * Nothing between expeditions.
 */
export function raiseWake(game, amount, source) {
  const x = game.expedition;
  if (!amount || x?.status !== 'active') return [];
  const before = x.wake;
  const bands = setWake(game, x.wake + amount);
  const moved = x.wake - before;
  if (moved === 0) return [];
  return [{ type: 'wake', amount: moved, wake: x.wake, source }, ...bands];
}

/**
 * Pay a charge worked out by `chargeOf` (the action has applied). A step's
 * eighths are carried; past Breaking its move-cost is paid in health at
 * the Wake before it. Returns any `wakeBand` events, `wakeHurt { damage,
 * health, maxHealth, wake }` when the land hurts, and for a Gather or an
 * Interact a `wake` event.
 */
export function payCharge(game, charge, source) {
  const x = game.expedition;
  if (x?.status !== 'active') return [];
  const events = [];
  if (charge.whole) events.push(...raiseWake(game, charge.whole, source));
  if (charge.hurtCost > 0) {
    const rate = hurtRate(x.wake);
    if (rate > 0) {
      const owed = (x.hurtCarry ?? 0) + charge.hurtCost * rate;
      const damage = Math.min(game.player.health, Math.floor(owed / WAKE.hurtCost));
      x.hurtCarry = owed % WAKE.hurtCost;
      if (damage > 0) {
        game.player.health -= damage;
        events.push({ type: 'wakeHurt', damage, health: game.player.health, maxHealth: game.player.maxHealth, wake: x.wake });
      }
    }
  }
  if (charge.eighths > 0) {
    const carried = (x.wakeCarry ?? 0) + charge.eighths;
    x.wakeCarry = carried % EIGHTHS;
    events.push(...setWake(game, x.wake + Math.floor(carried / EIGHTHS)));
  }
  return events;
}

/** The Wake state of a new expedition (systems/expedition.js createExpedition). */
export const freshWake = () => ({ wake: 0, wakeCarry: 0, hurtCarry: 0 });

// ---------------------------------------------------------------- estimates

/**
 * What walking `path` from where the player stands would do, step by step
 * as `payCharge` would (pure; Infinity if a step is impassable):
 * `{ wake, wakeAfter, health, healthAfter, deadly }`. `wake`: whole Wake
 * added; `health`: health lost past Breaking; `deadly`: it would take the
 * last of the player's health.
 * @param {Hex[]} path the hexes to enter, in order (not the start)
 */
export function routeEstimate(game, path) {
  const ctx = stepContext(game);
  const x = game.expedition;
  const start = x?.wake ?? 0;
  let wake = start;
  let carry = x?.wakeCarry ?? 0;
  let hurt = x?.hurtCarry ?? 0;
  let health = 0;
  for (const to of path) {
    const e = stepEighths(ctx, to);
    if (!Number.isFinite(e)) return { wake: Infinity, wakeAfter: Infinity, health: Infinity, healthAfter: 0, deadly: true };
    const rate = hurtRate(wake);
    if (rate > 0) {
      const owed = hurt + stepHurtCost(game.world, to) * rate;
      health += Math.floor(owed / WAKE.hurtCost);
      hurt = owed % WAKE.hurtCost;
    }
    carry += e;
    wake += Math.floor(carry / EIGHTHS);
    carry %= EIGHTHS;
  }
  const have = game.player.health;
  return { wake: wake - start, wakeAfter: wake, health, healthAfter: Math.max(0, have - health), deadly: health >= have };
}

/**
 * The Home estimate: what reaching the sanctuary from here costs along the
 * cheapest route over mapped ground (walked hexes cost less).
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
