/**
 * The Hound (W10; design: docs/EXPLORATION_REWORK.md §5.3).
 *
 * Once per expedition, after the turn in which the Wake reaches HOUND.at
 * (100, Breaking; the Still Hourglass's catch brings it at 80), a Hound is
 * placed at the edge of the player's sight, already hunting. It is a
 * transient enemy (systems/spawns.js), so it is gone when the expedition
 * ends. It moves every turn, never leashes (data/enemies.js `hunter`), and
 * gets stronger with the tier it is in, as every enemy does. It can't
 * follow the player onto sanctuary ground, but it waits outside.
 *
 * Killing it is possible but costly: it drops a relic the player doesn't
 * carry (if any is left) and sets the Wake back to HOUND.setBack (85),
 * which buys a little time but not much. A slain Hound doesn't come back
 * that expedition.
 *
 * `game.expedition.hound` records it: null (not yet come), or `{ id,
 * slain }`. Saved with the expedition.
 *
 * Simulation only (no DOM).
 */
import { HOUND } from '../data/expeditionTuning.js';
import { hexDistance, hexRing } from '../world/hex.js';
import { hashInts } from '../core/rng.js';
import { canSpawnAt, addTransient } from './spawns.js';
import { relicRule, noteRule, relicsNotCarried, gainRelic } from './relics.js';
import { sightRadiusOf } from './expedition.js';
import { inSanctuaryWard } from './enemies.js';
import { WAKE_UNITS } from './wake.js';

const SALT = 0x40d0c0de;

/** The Wake at which the Hound comes this expedition (HOUND.at, or a relic's `houndAt`). */
export const houndThreshold = (game) => relicRule(game, 'houndAt') || HOUND.at;

/** Is `enemy` this expedition's Hound? */
export const isHound = (game, enemy) => !!game.expedition?.hound && enemy?.id === game.expedition.hound.id;

/** This expedition's Hound while it lives and hunts (the enemy, with its `position`), or null: not yet come, slain, or the expedition over. */
export function houndOf(game) {
  const x = game.expedition;
  if (!x || x.status !== 'active' || !x.hound || x.hound.slain) return null;
  const e = (game.enemies?.list ?? []).find((o) => o.id === x.hound.id);
  return e && e.health > 0 ? e : null;
}

/**
 * Debug only (`?debug=hound`, main.js): put an expedition the Hound has not come to one unit of Wake short of
 * calling it, with its Wakestorm already past (it comes first in a real one, and would take the turn's
 * news), so the next step off sanctuary ground brings the Hound. The save stays one a real game could
 * make (the peak is kept at or above the Wake). Returns whether anything was changed.
 */
export function primeHound(game) {
  const x = game.expedition;
  if (!x || x.status !== 'active' || x.hound) return false;
  const wake = houndThreshold(game) - 1;
  if (x.wake >= wake) return false;
  x.wake = wake;
  x.wakeCarry = WAKE_UNITS - 1;
  if (x.tally) x.tally.peakWake = Math.max(x.tally.peakWake ?? 0, wake);
  x.wakestorm = { left: 0, struck: true };
  return true;
}

/**
 * Where the Hound appears: dry land at the edge of sight (the ring at the
 * sight radius), else a ring or two beyond, in a seeded order; null if
 * there is nowhere (it tries again after the next turn).
 */
export function houndSpot(game) {
  const p = game.player.position;
  const seed = ((game.world.seedNumber ?? 0) ^ SALT) >>> 0;
  const sight = sightRadiusOf(game);
  for (let d = sight; d <= sight + 3; d++) {
    const ring = hexRing(p, d).filter((h) => canSpawnAt(game, h) && !inSanctuaryWard(game.world, h));
    if (ring.length) {
      ring.sort((a, b) => hashInts(seed, a.q, a.r, game.expedition.number) - hashInts(seed, b.q, b.r, game.expedition.number) || a.r - b.r || a.q - b.q);
      return ring[0];
    }
  }
  return null;
}

/**
 * The Hound's reaction for the turn pipeline (systems/battleFlow.js
 * createCombatReactions): after a turn that leaves the Wake at the
 * threshold or above, place it (once per expedition), and stop any travel.
 * Returns `houndCame { id, at, wake }` (and a `relicRevealed` when the
 * Still Hourglass brought it early), or nothing.
 */
export function createHoundReaction() {
  return function hound(game) {
    const x = game.expedition;
    if (!x || x.status !== 'active' || x.hound || game.battle || game.scene) return undefined;
    // Heartfall: a Heart carried looses it whatever the Wake (systems/heartfall.js).
    if (x.wake < houndThreshold(game) && !x.heart) return undefined;
    const at = houndSpot(game);
    if (!at) return undefined;
    const e = addTransient(game, 'hound', at, 'hunting');
    x.hound = { id: e.id, slain: false };
    const events = [{ type: 'houndCame', id: e.id, at: { q: at.q, r: at.r }, wake: x.wake, distance: hexDistance(at, game.player.position), ...(x.wake < houndThreshold(game) ? { heart: true } : {}) }];
    if (houndThreshold(game) < HOUND.at && x.wake >= houndThreshold(game)) events.push(...noteRule(game, 'houndAt'));
    return { events, interrupt: { reason: 'hound' } };
  };
}

/**
 * The Hound has fallen in battle (systems/battleFlow.js endBattle): a relic
 * the player doesn't carry, chosen by the seed, and the Wake set back.
 * Returns `houndSlain { relic, wake }` and the `relicFound` event.
 */
export function houndSlain(game) {
  const x = game.expedition;
  x.hound.slain = true;
  const events = [];
  const left = relicsNotCarried(game);
  let relic = null;
  if (left.length) {
    relic = left[hashInts(((game.world.seedNumber ?? 0) ^ SALT) >>> 0, x.number, game.clock.turn, 7) % left.length];
  }
  const wake = Math.min(x.wake, HOUND.setBack);
  x.wake = wake;
  events.push({ type: 'houndSlain', relic, wake });
  if (relic) events.push(gainRelic(game, relic, { from: 'hound' }));
  return events;
}

/** Problem with a saved `expedition.hound`, or null. */
export function houndProblem(h) {
  if (h === undefined || h === null) return null;
  if (typeof h !== 'object' || !Number.isSafeInteger(h.id) || typeof h.slain !== 'boolean') return 'the Hound record is malformed';
  return null;
}
