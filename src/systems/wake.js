/**
 * The Wake (W06; design: docs/EXPLORATION_REWORK.md §5): how strongly the
 * land has woken around the player. It is the expedition's one clock, in
 * place of G05's stamina, fatigue, day parts, hunger and nights and G09's
 * threat. It only rises while the player is out, and is 0 again when the
 * expedition ends. There is no resting and no waiting it out.
 *
 *   game.expedition.wake       the whole Wake (bands and effects use it)
 *   game.expedition.wakeCarry  units of a Wake (WAKE_UNITS) from travel, not yet whole
 *   game.expedition.hurtCarry  past Breaking: move-cost not yet paid in health (0 to WAKE.hurtCost − 1)
 *   tally.peakWake             the highest Wake of the expedition (its report keeps it)
 *
 * **What raises it** (data/expeditionTuning.js WAKE):
 *  - travel: +1 per WAKE.newGroundCost move-cost onto ground never walked,
 *    +1 per WAKE.walkedCost onto walked ground, counted in units (WAKE_UNITS to a Wake;
 *    `stepWake`), so short hops add up; W13: the Ward Charm takes a share off,
 *    and Wayfarer (data/upgrades.js) a share off whatever is left;
 *  - searching, opening or reading a site (the interact that opens its
 *    scene or gives its finds): WAKE.site; an event option may add more or
 *    take some away (its `wake` effect, systems/sites.js);
 *  - a battle: WAKE.battleWon when won, WAKE.battleFled when fled
 *    (systems/battleFlow.js endBattle);
 *  - a Gather: WAKE.gather, or none with any level of Scavenger.
 * Nothing costs Wake on sanctuary ground (the ward): not a step onto it, nor
 * a Gather or an Interact made standing in it.
 *
 * **What settles it** (`settleWake`, never below `wakeFloor`: WAKE.settleFloor
 * of the expedition's peak): slaying the beasts the Wake brought
 * (WAKE.slainSettle each, systems/battleFlow.js endBattle) and leaving a site
 * be (WAKE.leaveSettle, systems/sites.js eventFor). Besides these, an event
 * may lower it, the Wakestorm drops it a band and the Hound slain sets it
 * back (`raiseWake`, no floor).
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
import { anomalyAvoidCostFn } from './anomalies.js';
import { relicRule } from './relics.js';
import { HEART_SITE_HUSH } from '../data/anomalies.js';
import { heartPower, heartRank } from './hearts.js';
import { groundOf, researchEffect, terrainOn } from './tools.js';
import { RESEARCH } from '../data/research.js';
import { WAKE, WAKE_BANDS } from '../data/expeditionTuning.js';
import { hexKey } from '../world/hex.js';
import { levelOf, effectsOf } from '../data/upgrades.js';
import { calmOf } from './lords.js';
import { stridesLeft } from './wildsongs.js';
import { inSanctuaryWard, siteGuards } from './enemies.js';
import { planRoute } from './movement.js';

/** @typedef {{ q: number, r: number }} Hex */

/**
 * Travel Wake is counted in fortieths of a Wake (W13; eighths before), so
 * the Ward Charm's 15% off a step can be counted: a step onto new grass is
 * 20 units, 17 with one level of the charm.
 */
export const WAKE_UNITS = 40;

/**
 * The Wake now: the expedition's, or 0 between expeditions. It belongs to the first land: in the Reach nothing could
 * lower it, so there it does nothing, and it waits (in the save) for the climb back.
 */
export const wakeOf = (game) => (game.expedition?.status === 'active' && !game.world?.harbour ? game.expedition.wake ?? 0 : 0);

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
 * The units (WAKE_UNITS to a Wake) a step onto `to` adds: Infinity if it
 * is off the map or impassable, 0 onto sanctuary ground. `world` is the
 * player's ground (systems/tools.js groundOf: the Raft and the Picks open
 * terrain); `ward` the Ward Charm's level (each takes RESEARCH.wardPerLevel %
 * off, rounded per step); `stride` the Burning Tine's percent off a
 * step onto ground never walked (data/trophies.js).
 * `pace`: Wayfarer's percent off what the other discounts leave (data/upgrades.js), so with it a step is
 * cheaper but never free.
 * `knot`: the Wind-knot's percent off a step onto walked ground, likewise off what is left (a Heart in the socket: systems/hearts.js).
 * `calm`: the percent off a step in a country whose lord has fallen (systems/lords.js calmOf).
 * @param {{ world: object, isWalked: (h: Hex) => boolean, ward?: number, stride?: number, pace?: number, knot?: number, calm?: ((h: Hex) => number) | null }} ctx
 */
export function stepWake({ world, isWalked, ward = 0, stride = 0, pace = 0, knot = 0, calm = null }, to) {
  const terrain = terrainOn(world, to);
  if (!terrain || !terrain.walkable) return Infinity;
  if (inSanctuaryWard(world, to)) return 0;
  const walked = isWalked(to);
  const per = walked ? WAKE.walkedCost : WAKE.newGroundCost;
  const share = Math.max(0, 100 - RESEARCH.wardPerLevel * ward - (walked ? 0 : stride) - (calm?.(to) ?? 0)) * (100 - (walked ? knot : 0));
  return Math.round((terrain.moveCost * WAKE_UNITS * share * (100 - pace)) / (per * 1000000));
}

/** The move-cost a step onto `to` counts towards the health cost past Breaking (0 onto sanctuary ground). */
export function stepHurtCost(world, to) {
  const terrain = terrainOn(world, to);
  if (!terrain || !terrain.walkable || inSanctuaryWard(world, to)) return 0;
  return terrain.moveCost;
}

/** Route planning weights (world/pathfinding.js needs finite costs ≥ 1): the Wake in units, free steps as 1. */
export function planningCostOf(ctx) {
  return (h) => {
    const c = stepWake(ctx, h);
    return c === 0 ? 1 : c;
  };
}

/** W13: a step's context: the player's ground (tools), the Ward Charm's level, the share off new ground and Wayfarer's off every step. */
export const stepContext = (game) => ({ world: groundOf(game), isWalked: game.memory.isWalked, ward: researchEffect(game, 'ward'), stride: effectsOf(game).stride, pace: effectsOf(game).pace, knot: heartPower(game, 'drift'), calm: calmOf(game) });

/**
 * How `game` plans routes: the least Wake (walked ground costs half). W11:
 * known anomaly ground costs ANOMALY.avoidCost more, so routes go round it.
 */
export function planningCost(game) {
  const base = planningCostOf(stepContext(game));
  const avoid = anomalyAvoidCostFn(game);
  return (h) => base(h) + avoid(h);
}

const inWard = (game) => inSanctuaryWard(game.world, game.player.position);

/** What a Gather adds away from the ward: WAKE.gather, none with any level of Scavenger. */
export const gatherWakeOf = (game) => (levelOf(game?.progress?.upgrades, 'scavenger') > 0 ? 0 : WAKE.gather);

/** What opening a site adds: WAKE.site, less the Still flask and the Unrippled, never below 1. */
export const siteWakeOf = (game) => Math.max(1, WAKE.site - RESEARCH.stillPerLevel * researchEffect(game, 'stillSite') - (heartRank(game, 'stillwater') > 0 ? HEART_SITE_HUSH : 0));

/**
 * The Wake `action` will add, worked out before it applies (so a step is
 * charged by the ground as it was): `{ units, hurtCost, whole }`.
 * `units` and `hurtCost` are a step's; `whole` is a Gather's or an Interact's.
 */
export function chargeOf(game, action) {
  if (game.expedition?.status !== 'active') return { units: 0, hurtCost: 0, whole: 0 };
  switch (action.type) {
    case 'move': {
      if (stridesLeft(game)) return { units: 0, hurtCost: 0, whole: 0 };
      const e = stepWake(stepContext(game), action.to);
      return { units: Number.isFinite(e) ? e : 0, hurtCost: stepHurtCost(groundOf(game), action.to), whole: 0 };
    }
    case 'gather': return { units: 0, hurtCost: 0, whole: inWard(game) ? 0 : gatherWakeOf(game) };
    // W09: touching a waystone (attuning it) or activating it adds no Wake of its own (a hold's battle does).
    // W10: the Still Hourglass (`siteNoWake`): opening a site adds no Wake; Still Flask (`stillSite`) takes RESEARCH.stillPerLevel off it.
    case 'interact': return {
      units: 0, hurtCost: 0,
      // (Using a held site only starts the fight with its guard: the fight's own Wake is all it adds.)
      whole: inWard(game) || game.world.poiAt?.(action.at)?.type === 'waystone' || relicRule(game, 'siteNoWake') || siteGuards(game, action.at).length
        ? 0 : siteWakeOf(game),
    };
    // W12: searching a lead's site is opening a site.
    case 'searchLead': return {
      units: 0, hurtCost: 0,
      whole: inWard(game) || relicRule(game, 'siteNoWake') ? 0 : siteWakeOf(game),
    };
    default: return { units: 0, hurtCost: 0, whole: 0 };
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
 * units are carried; past Breaking its move-cost is paid in health at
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
  if (charge.units > 0) {
    const carried = (x.wakeCarry ?? 0) + charge.units;
    x.wakeCarry = carried % WAKE_UNITS;
    events.push(...setWake(game, x.wake + Math.floor(carried / WAKE_UNITS)));
  }
  return events;
}

/** The lowest `settleWake` takes the Wake: WAKE.settleFloor of the expedition's peak, rounded up. */
export function wakeFloor(game) {
  const x = game.expedition;
  return Math.ceil(Math.max(x?.tally?.peakWake ?? 0, x?.wake ?? 0) * WAKE.settleFloor);
}

/**
 * Lower the Wake by `amount` from `source` (the player's doing: 'slain',
 * 'leave'), but not below `wakeFloor` (nor raise it if it is already
 * there). Returns the `wake` event, or nothing if it didn't move.
 */
export function settleWake(game, amount, source) {
  const x = game.expedition;
  if (!(amount > 0) || x?.status !== 'active') return [];
  const to = Math.max(Math.min(x.wake, wakeFloor(game)), x.wake - amount);
  return raiseWake(game, to - x.wake, source);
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
  // A free step still makes walked ground. Count a later crossing on
  // this same route as walked without changing the real map.
  const entered = new Set();
  ctx.isWalked = (h) => game.memory.isWalked(h) || entered.has(hexKey(h));
  const x = game.expedition;
  const start = x?.wake ?? 0;
  let wake = start;
  let carry = x?.wakeCarry ?? 0;
  let hurt = x?.hurtCarry ?? 0;
  let health = 0;
  let free = stridesLeft(game);
  for (const to of path) {
    const e = stepWake(ctx, to);
    if (!Number.isFinite(e)) return { wake: Infinity, wakeAfter: Infinity, health: Infinity, healthAfter: 0, deadly: true };
    entered.add(hexKey(to));
    if (free > 0) { free--; continue; }
    const rate = hurtRate(wake);
    if (rate > 0) {
      const owed = hurt + stepHurtCost(ctx.world, to) * rate;
      health += Math.floor(owed / WAKE.hurtCost);
      hurt = owed % WAKE.hurtCost;
    }
    carry += e;
    wake += Math.floor(carry / WAKE_UNITS);
    carry %= WAKE_UNITS;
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
  const route = planRoute(groundOf(game), player.position, world.sanctuary, { knows: memory.isKnown, stepCost: planningCost(game) });
  if (route.status !== 'ok') return { status: 'noRoute' };
  return { status: 'ok', steps: route.path.length, ...routeEstimate(game, route.path) };
}
