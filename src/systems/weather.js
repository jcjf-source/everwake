/**
 * The weather: which kind (data/weather.js) is out at a world turn, and what
 * it does to sight, notice and sighting.
 *
 * It is a pure function of the world's seed and the clock's turn, so nothing
 * is saved and every reader agrees: two smooth values over time, `wet` and
 * `murk`, are set by hash every KNOT turns and eased between (so rain builds
 * from drizzle and eases off again rather than flickering). Before turn
 * `calmUntil` nothing worse than a drizzle is out. The weather is
 * the same everywhere on the map; it goes on while you are at the sanctuary,
 * but only matters out in the wilds.
 *
 * Read by: expedition.js `sightRadiusOf`, bands.js `detectRangeOf`,
 * sighting.js `sightingRange`; `createWeatherReaction` (in the turn's
 * reactions, systems/battleFlow.js) tells a change. Simulation only (no DOM).
 */
import { WEATHER, WEATHER_TUNING as T, MIN_SIGHT, MIN_SIGHTING } from '../data/weather.js';
import { hashInts } from '../core/rng.js';

const WET_SALT = 0x57e7;
const MURK_SALT = 0x3f09;

/** The value of a smooth curve at `turn`: knots every KNOT turns, cosine-eased between. 0..1. */
function smooth(seed, salt, turn) {
  const k = Math.floor(turn / T.KNOT);
  const f = (turn - k * T.KNOT) / T.KNOT;
  const at = (i) => (hashInts((seed ^ salt) >>> 0, i, 77) >>> 0) / 0x100000000;
  const e = (1 - Math.cos(Math.PI * f)) / 2;
  return at(k) * (1 - e) + at(k + 1) * e;
}

/** The weather kind at world turn `turn` in the world of seed `seed`. */
export function weatherAt(seed, turn) {
  const s = (seed ?? 0) >>> 0;
  const t = Math.max(0, Math.floor(turn));
  const wet = smooth(s, WET_SALT, t);
  // A world's first turns are calm: rain and storm are held to a drizzle (which takes nothing away), and there is no fog.
  if (t < T.calmUntil) return wet >= T.drizzle ? 'drizzle' : 'clear';
  if (wet >= T.storm) return 'storm';
  if (wet >= T.rain) return 'rain';
  if (wet >= T.drizzle) return 'drizzle';
  if (smooth(s, MURK_SALT, t) >= T.fog) return 'fog';
  return 'clear';
}

/** The weather out now: `{ kind, ...WEATHER[kind] }`. */
export function weatherOf(game) {
  const kind = game.world?.harbour ? 'clear' : weatherAt(game.world?.seedNumber, game.clock?.turn ?? 0);
  return { kind, ...WEATHER[kind] };
}

/**
 * Next weather change within `ahead` turns (deterministic lookahead over `weatherAt`),
 * or null if steady. Returns `{ kind, inTurns }`.
 */
export function weatherForecast(game, ahead = 10) {
  if (game?.world?.harbour) return null;
  const seed = game?.world?.seedNumber;
  const turn = game?.clock?.turn ?? 0;
  const now = weatherAt(seed, turn);
  for (let dt = 1; dt <= ahead; dt++) {
    const next = weatherAt(seed, turn + dt);
    if (next !== now) return { kind: next, inTurns: dt };
  }
  return null;
}

/** Sight `base` as the weather leaves it (never below MIN_SIGHT, or `base` if that is less). */
export const weatheredSight = (game, base) => Math.max(Math.min(base, MIN_SIGHT), base - weatherOf(game).sight);

/** How many hexes closer the weather lets you come before an enemy notices you. */
export const weatherHush = (game) => weatherOf(game).hush;

/** A site's sighting `range` as the weather leaves it (never below MIN_SIGHTING, or `range` if that is less). */
export const weatheredSighting = (game, range) => Math.max(Math.min(range, MIN_SIGHTING), range - weatherOf(game).sighting);

/**
 * The reaction that tells a change of weather: after a turn of an active
 * expedition whose weather differs from the turn before, a `weatherChanged`
 * event `{ from, to }`. It doesn't stop travel.
 */
export function createWeatherReaction() {
  return (game, { turn }) => {
    if (game.expedition?.status !== 'active' || turn < 1) return null;
    const seed = game.world?.seedNumber;
    const from = weatherAt(seed, turn - 1);
    const to = weatherAt(seed, turn);
    return from === to ? null : { events: [{ type: 'weatherChanged', from, to }] };
  };
}
