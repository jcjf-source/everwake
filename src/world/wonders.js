/**
 * The places that sing. They are laid over the completed map, so adding
 * them changes no site, spawn, field, or roll on an existing journey.
 * The six neighbouring hexes are the playing space. In the Waste the
 * glass runs out one ring farther. Even a growing field must miss it.
 * One laid on `closed` ground (round a keep, keepMoats.js) moves to the
 * nearest fit ground in its country. It keeps the id of its first place, so
 * what a save says of it still holds.
 */
import { hashInts } from '../core/rng.js';
import { countryDef } from '../data/countries.js';
import { TIERS } from '../data/expeditionTuning.js';
import { SONG_COUNTRIES, WONDERS } from '../data/wildsongs.js';
import { hexDistance, hexEquals, hexKey, hexesInRange, hexNeighbors } from './hex.js';
import { tierIndexAt } from './tiers.js';

const SALT = 0x74756e65;
const offsets = [null, hexNeighbors({ q: 0, r: 0 }), hexesInRange({ q: 0, r: 0 }, 2)];

/** Each country has a voice near the way in, then others spread over its land. */
export function placeWonders(seed, { reachable, steps, sanctuary, tileAt, indexOf, onStair, resourceAt, pois, enemies, fields, closed = () => false }) {
  if (!reachable.length) return Object.freeze([]);
  const occupied = new Set([...enemies, ...pois].map(indexOf));
  for (const p of pois) for (const h of p.ring ?? []) occupied.add(indexOf(h));
  for (const f of fields) for (const h of f.hexes) {
    occupied.add(indexOf(h));
    for (const n of hexNeighbors(h)) occupied.add(indexOf(n));
  }
  // Neighbouring candidates share most of their play space. Test each
  // walkable hex once, in the map's existing dense coordinate system.
  const open = [];
  for (const h of reachable) {
    const i = indexOf(h);
    if (!occupied.has(i) && !onStair(h) && !resourceAt(h)) open[i] = tileAt(h).country;
  }
  const byCountry = new Map(SONG_COUNTRIES.map((id) => [id, []]));
  for (let i = 0; i < reachable.length; i++) {
    const at = reachable[i];
    const country = open[indexOf(at)];
    if (!byCountry.has(country)) continue;
    const distance = hexDistance(at, sanctuary);
    if (TIERS[tierIndexAt(distance)].id !== countryDef(country).tier) continue;
    const radius = country === 'ashlands' ? 2 : 1;
    if (!offsets[radius].every((d) => open[indexOf({ q: at.q + d.q, r: at.r + d.r })] === country)) continue;
    const roll = hashInts(seed ^ SALT, at.q, at.r);
    byCountry.get(country).push({ at, roll, distance, walk: steps[i] });
  }

  const wonders = [];
  for (const [country, candidates] of byCountry) {
    const tier = countryDef(country).tier;
    const from = TIERS.find((t) => t.id === tier).from;
    const count = WONDERS.perCountry[tier];
    // The first should be near the border on foot as well as on the
    // map. A lake or mountain range can put a near hex a world away.
    // Put the second well inland, then spread the others across the land.
    const edge = (c) => Math.max(0, c.distance - from - 6, c.walk - from - 12);
    candidates.sort((a, b) => edge(a) - edge(b) || a.roll - b.roll);
    for (let i = 0; i < count; i++) {
      if (i === 1) candidates.sort((a, b) => b.distance - a.distance || a.roll - b.roll);
      if (i === 2) candidates.sort((a, b) => a.roll - b.roll);
      const far = (spacing) => candidates.find(({ at }) => wonders.every((w) => hexDistance(w.at, at) >= spacing));
      const pick = far(WONDERS.spacing) ?? far(7);
      if (!pick) break;
      const at = Object.freeze({ q: pick.at.q, r: pick.at.r });
      wonders.push(Object.freeze({ id: hexKey(at), country, at, seed: pick.roll }));
    }
  }
  const free = (country, at) => hexesInRange(at, country === 'ashlands' ? 2 : 1).every((h) => !closed(h));
  wonders.forEach((w, i) => {
    if (free(w.country, w.at)) return;
    const near = byCountry.get(w.country).filter((c) => free(w.country, c.at) && wonders.every((o) => o === w || hexDistance(o.at, c.at) >= 7))
      .sort((a, b) => hexDistance(a.at, w.at) - hexDistance(b.at, w.at) || a.roll - b.roll);
    const to = near.find((c) => !hexEquals(c.at, w.at));
    if (to) wonders[i] = Object.freeze({ ...w, at: Object.freeze({ q: to.at.q, r: to.at.r }) });
  });
  return Object.freeze(wonders);
}
