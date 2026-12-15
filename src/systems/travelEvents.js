/**
 * Travel events and leg interrupts (W07; design: docs/EXPLORATION_REWORK.md
 * §5.6). A leg of travel can be cut short by something happening on the
 * way. This module is the turn pipeline's **leg reaction** (registered after
 * the enemies and the player's condition, systems/battleFlow.js
 * createCombatReactions). After each step it:
 *
 *  - **checks for a travel event** every TRAVEL_EVENTS.newGroundEvery
 *    move-cost walked onto new ground (every TRAVEL_EVENTS.walkedEvery on
 *    walked ground), counted in twelfths (`travelCarry`) so short hops add
 *    up. Nothing counts on sanctuary ground. Each check happens with
 *    `travelChance(wake)` in 100 (TRAVEL_EVENTS.chance, +1 per
 *    TRAVEL_EVENTS.wakePerPoint Wake). A hit draws an event for `travel`
 *    from the tier the player stands in and the Wake now (data/events.js
 *    EVENTS; events met this expedition are not drawn again while others
 *    fit) and opens it where the player stands (systems/sites.js
 *    openTravelScene). A check that falls on a step that started a battle,
 *    or left the player at 0 health, is lost;
 *  - **interrupts travel**: `travelEvent` when one opens, `wakeBand` when
 *    the step took the Wake into a higher band (it is meant to be noticed,
 *    §5.2). The walk stops; the rest of the route stays planned (main.js).
 *
 * Opening a travel event adds no Wake (there is nothing to search); its
 * options may. Randomness is a seeded hash of the world, the expedition
 * and the check's number, so a save needs no PRNG state:
 *   game.expedition.travelCarry   twelfths towards the next check (0–11)
 *   game.expedition.travelChecks  checks made this expedition
 *   game.expedition.travelMet     travel events met this expedition, in order
 *
 * Simulation only (no DOM).
 */
import { raiseWake } from './wake.js';
import { relicRule, noteRule } from './relics.js';
import { TRAVEL_EVENTS } from '../data/expeditionTuning.js';
import { HEARTFALL } from '../data/anomalies.js';
import { groundOf, terrainOn } from './tools.js';
import { EVENTS } from '../data/events.js';
import { hashInts } from '../core/rng.js';
import { tierOf } from '../world/tiers.js';
import { drawEvent } from './events.js';
import { openTravelScene } from './sites.js';
import { inSanctuaryWard } from './enemies.js';

/** A check is due every this many units; a step adds move-cost × LEG_UNITS / every. */
export const LEG_UNITS = 12;

const SALT = 0x3b1d9a47;

/** The travel state of a new expedition (systems/expedition.js). */
export const freshTravel = () => ({ travelCarry: 0, travelChecks: 0, travelMet: [] });

/**
 * The units a step onto `to` adds towards the next check: 0 off the map,
 * onto impassable ground or onto sanctuary ground. `world` is the
 * player’s ground (W13: systems/tools.js groundOf).
 * @param {{ world: object, isWalked: (h: {q:number,r:number}) => boolean }} ctx
 */
export function stepUnits({ world, isWalked }, to) {
  const terrain = terrainOn(world, to);
  if (!terrain || !terrain.walkable || inSanctuaryWard(world, to)) return 0;
  const every = isWalked(to) ? TRAVEL_EVENTS.walkedEvery : TRAVEL_EVENTS.newGroundEvery;
  return Math.round((terrain.moveCost * LEG_UNITS) / every);
}

/** The chance in 100 that a check finds a travel event at `wake`. */
export const travelChance = (wake) => Math.min(100, TRAVEL_EVENTS.chance + Math.floor(Math.max(0, wake) / TRAVEL_EVENTS.wakePerPoint));

const seedOf = (game) => ((game.world.seedNumber ?? 0) ^ SALT) >>> 0;

/**
 * Make one check (counted whatever comes of it). Returns the travel event
 * it draws, `{ id, key }` (`key` seeds its outcomes), or null: the roll
 * missed, or no travel event fits here.
 */
export function rollTravelEvent(game) {
  const x = game.expedition;
  const n = x.travelChecks;
  x.travelChecks = n + 1;
  if (hashInts(seedOf(game), x.number, n, 0) % 100 >= travelChance(x.wake)) return null;
  const id = drawEvent(EVENTS, {
    site: 'travel',
    tier: tierOf(game.world, game.player.position),
    country: game.world.countryAt?.(game.player.position) ?? null,
    wake: x.wake,
    expedition: x.number,
    used: x.travelMet,
  }, hashInts(seedOf(game), x.number, n, 1));
  return id ? { id, key: hashInts(seedOf(game), x.number, n, 2) } : null;
}

/** Can a travel event open now? Not in a battle or a scene, nor on the turn the wanderer goes inside a cave or a ruin, nor once the player has fallen. */
const canOpen = (game) => !game.battle && !game.scene && !game.interior && game.player.health > 0;

/**
 * The leg reaction (core/game.js step 4, after a step). Returns its events
 * (`travelEvent { at, event, title }`) and the interrupt, or null.
 */
export function createLegReaction() {
  return (game, { action, events }) => {
    const x = game.expedition;
    if (action.type !== 'move' || x?.status !== 'active') return null;
    let interrupt = events.some((e) => e.type === 'wakeBand') ? { reason: 'wakeBand' } : null;
    const out = [];
    // The hex stepped onto is marked walked only in step 5, so this is the ground as it was.
    const carried = x.travelCarry + stepUnits({ world: groundOf(game), isWalked: game.memory.isWalked }, action.to);
    x.travelCarry = carried % LEG_UNITS;
    for (let due = Math.floor(carried / LEG_UNITS); due > 0; due--) {
      // A fight begun by this very step has its enemies' strength already, so the leg's own Wake is let off
      // (raised past a band here, it would leave them weaker than the land says, and the save is refused).
      // W11: the Glass Moth's catch: every leg adds Wake.
      const perLeg = game.battle ? 0 : relicRule(game, 'wakePerLeg');
      if (perLeg > 0) out.push(...raiseWake(game, perLeg, 'relic'), ...noteRule(game, 'wakePerLeg'));
      // Heartfall: a Heart carried wakes the land with every leg.
      if (x.heart && !game.battle) out.push(...raiseWake(game, HEARTFALL.wakePerLeg, 'heart'));
      if (!canOpen(game)) {
        x.travelChecks += 1; // lost, but counted, so the rolls after it stay the same
        continue;
      }
      const met = rollTravelEvent(game);
      if (!met) continue;
      x.travelMet.push(met.id);
      openTravelScene(game, met.id, met.key);
      out.push({ type: 'travelEvent', at: { ...game.player.position }, event: met.id, title: EVENTS.byId[met.id].title });
      interrupt = { reason: 'travelEvent' };
    }
    return out.length || interrupt ? { events: out, interrupt } : null;
  };
}
