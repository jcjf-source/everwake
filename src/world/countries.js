/**
 * Which country each hex lies in (data/countries.js), and what its ground
 * becomes there. Run once by createWorld, after the sanctuary and the pass
 * are placed and before anything else is, so sites, nodes and beasts are
 * placed on the land as it ends up.
 *
 * A tier's countries divide it by the way they lie from the sanctuary: its
 * hexes are put in order round the sanctuary, and cut into as many equal
 * runs as it has countries, so each is whole, about the same size in every
 * world, and reached by setting out in a different direction. Which country
 * gets which run is the seed's. The borders wander (smooth noise) both round
 * the sanctuary and in and out, by up to BORDER_DRIFT hexes, so a border is
 * a coast and not a line. A hex near a tier's edge may then look like the
 * country beyond; its danger is still its distance's (world/tiers.js).
 *
 * Pure: the seed, the map and the sanctuary.
 */
import { COUNTRIES } from '../data/countries.js';
import { TIERS } from '../data/expeditionTuning.js';
import { hashInts } from '../core/rng.js';
import { hexDistance } from './hex.js';
import { createNoise2D, fbm } from './noise.js';

const SALT = 0x6c0f17e5;
/** How far a country's inner border wanders from its tier's, in hexes either way. */
export const BORDER_DRIFT = 4;
/** How far the borders between a tier's countries wander, in radians either way. */
const TURN_DRIFT = 0.16;
/** Ground this near the sanctuary is left as it was made. */
const HOME = 6;

const point = (h) => ({ x: Math.sqrt(3) * (h.q + h.r / 2), y: 1.5 * h.r });

/**
 * @param {number} seedNumber
 * @param {{ cells: ReadonlyArray<{q:number,r:number}>, tileAt: (h: object) => object,
 *   sanctuary: {q:number,r:number}, keep: (h: object) => boolean }} ctx `keep`: a hex whose terrain must not change
 * @returns {Map<object, { country: string, terrain: string }>} by the cells' own objects
 */
export function layCountries(seedNumber, { cells, tileAt, sanctuary, keep }) {
  const s = (seedNumber ^ SALT) >>> 0;
  const drift = createNoise2D(hashInts(s, 1));
  const turn = createNoise2D(hashInts(s, 2));
  const home = point(sanctuary);
  // The way the land lies from the sanctuary: straight across the map, so no country is split by the wrap of an angle.
  const ahead = Math.atan2(-home.y, -home.x);
  const byTier = TIERS.map(() => []);
  for (const h of cells) {
    const p = point(h);
    const d = hexDistance(h, sanctuary) + BORDER_DRIFT * 1.6 * fbm(drift, p.x / 17, p.y / 17, 3);
    let t = 0;
    while (t + 1 < TIERS.length && d >= TIERS[t + 1].from) t++;
    let a = Math.atan2(p.y - home.y, p.x - home.x) - ahead;
    a = Math.atan2(Math.sin(a), Math.cos(a)) + TURN_DRIFT * 1.6 * fbm(turn, p.x / 24, p.y / 24, 3);
    byTier[t].push({ h, a });
  }
  const out = new Map();
  byTier.forEach((list, t) => {
    const own = COUNTRIES.filter((c) => c.tier === TIERS[t].id)
      .map((c, i) => ({ c, roll: hashInts(s, t, i, 3) })).sort((a, b) => a.roll - b.roll).map((x) => x.c);
    list.sort((x, y) => x.a - y.a || x.h.r - y.h.r || x.h.q - y.h.q);
    list.forEach(({ h }, i) => {
      const c = own[Math.min(own.length - 1, Math.floor((i / list.length) * own.length))];
      out.set(h, { country: c.id, terrain: dressed(c, h, tileAt(h), keep(h) || hexDistance(h, sanctuary) < HOME, patches) });
    });
  });
  return out;

  /** How high hex `h` lies in the patches (0…1, about evenly spread) that `n`-th change of a country is laid in. */
  function patches(h, n) {
    const p = point(h);
    const v = fbm(drift, p.x / 7.5 + 90 * (n + 1), p.y / 7.5 - 60 * n, 2);
    // (The noise bunches round its middle: stretched, so a share of it is about that share of the ground.)
    return Math.min(1, Math.max(0, 0.5 + v * 1.15));
  }
}

/** The terrain `tile` has in country `c`. */
function dressed(c, h, tile, kept, patches) {
  if (kept || tile.river) return tile.terrain;
  const i = c.dress.findIndex(([from]) => from === tile.terrain);
  if (i < 0) return tile.terrain;
  const [, to, share] = c.dress[i];
  return patches(h, i) < share ? to : tile.terrain;
}
