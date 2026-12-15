/**
 * Point-of-interest placement: part of the generated *world definition*.
 *
 * The plane is divided into axial cells of CELL × CELL hexes. Each cell, from
 * hashes of (seed, cell) alone, may propose one POI: it samples a few hexes
 * in the cell, scores every POI type on each from the local terrain (the
 * tile and its six neighbours, see `poiSuitability`), and proposes the best
 * (type, hex) if it scores well enough. A proposal is then dropped if a
 * higher-priority proposal from a nearby cell sits within MIN_SPACING hexes,
 * or a same-type one within SAME_TYPE_SPACING. Those rules read only the
 * proposals of cells at most two away, so the result is independent of
 * generation order and works per chunk later.
 *
 * Terrain rules (why things are where they are):
 *  - ruins: high, defensible ground (hills, rocky ground, hilltops);
 *  - camps: grassland or forest beside water;
 *  - chests: tucked away in woods, rocks and dunes;
 *  - shrines: forest clearings and rises;
 *  - caves: rocky ground or hills at the foot of mountains.
 * POIs sit only on walkable land (never water), never on a resource node,
 * and never within SANCTUARY_CLEARANCE of the sanctuary.
 *
 * Waystones (W09) are placed afterwards, by distance tier rather than by
 * cell (`placeWaystones`): HOLD.perTier of them in each tier's ring, on its
 * highest ground (hills and rocky ground first, then hilltops), spaced
 * apart and clear of the other POIs.
 *
 * The pass (world.js: a mountain hex in the rim wall, at the middle of the
 * north-east edge) is a site too. Nothing else stands within
 * GUARDIAN.siteClearing of it or on its stair, and a waystone stands near
 * the foot of the stair (`passWaystone`).
 *
 * Ruins of every size: a ruin's broken walls stand over some of the six
 * hexes round it, its `ring` (`ruinRing`): one to five of them in a row,
 * by hash, or all six for a great ruin, a fallen stronghold (data/pois.js
 * `ruins.great`). Only the middle hex is the site; the ring stays open
 * ground, but it must be dry, walkable and clear of resource nodes, the rim
 * and the stair, so a ruin hemmed in comes out smaller than it rolled.
 * (MIN_SPACING keeps every other site off it.)
 *
 * This is the baseline only: what has been searched or opened lives in the
 * persistent world changes (worldChanges.js), never here.
 */
import { POI_TYPES } from '../data/pois.js';
import { pickWeighted, lootItems } from '../data/items.js';
import { resolveGear } from '../data/gearLoot.js';
import { BLUEPRINTS, GUARDIAN, HOLD, TIERS } from '../data/expeditionTuning.js';
import { TERRAIN } from '../data/terrain.js';
import { GATED } from '../data/research.js';
import { hashInts, toUnit } from '../core/rng.js';
import { hexDistance, hexNeighbors } from './hex.js';
import { COUNTRIES, countryDef } from '../data/countries.js';
import { tierIndexAt, TIER_IDS } from './tiers.js';

/** Bump when placement output changes (a golden test guards it). 2: W09, waystones. 3: W13, gated sites. 4: larger world, waystones 1/3/4 by tier. 5: the pass and its waystone. 6: the sanctuary by the south-west wall, waystones 1/4/6. 7: a fifth more sites (CELL_CHANCE 0.7 → 0.85, SAME_TYPE_SPACING 9 → 8), so less empty road between them. 8: great ruins. 9: every ruin has a ring of one to six hexes. 10: sparser resource nodes (RESOURCE_LAYOUT_VERSION 3). 11: the countries, their lairs and lookouts. */
export const POI_LAYOUT_VERSION = 11;

/** Cell size in hexes (axial). Must exceed MIN_SPACING. */
export const CELL = 7;
/** No two POIs closer than this (hex distance). */
export const MIN_SPACING = 4;
/** No two POIs of the same type closer than this. At most 2·CELL. */
export const SAME_TYPE_SPACING = 8;
/** Hexes around the sanctuary kept clear. */
export const SANCTUARY_CLEARANCE = 3;

const CANDIDATES = 6;
const CELL_CHANCE = 0.85;
const MIN_SCORE = 0.45;
const SALT = 0x9013a1e5;

/** The types the cells propose, in a fixed order (their index salts the jitter). Waystones are placed apart. */
const CELL_TYPES = Object.freeze(['ruins', 'camp', 'chest', 'shrine', 'cave']);

/** Relative frequency of each type, applied to its terrain score. */
const TYPE_WEIGHT = Object.freeze({ ruins: 1, camp: 1, chest: 0.8, shrine: 0.88, cave: 1.6 });

const isWater = (t) => t === 'deepWater' || t === 'shallowWater';

/**
 * How well each POI type suits a hex, from 0 (never) upward. Pure.
 * @param {{ terrain: string, elevation: number }} tile
 * @param {Array<{ terrain: string, elevation: number } | null>} neighbours six tiles (null off the map)
 * @returns {Record<string, number>}
 */
export function poiSuitability(tile, neighbours) {
  const t = tile.terrain;
  const out = { ruins: 0, camp: 0, chest: 0, shrine: 0, cave: 0 };
  if (!TERRAIN[t].walkable || isWater(t)) return out;
  const present = neighbours.filter(Boolean);
  const count = (pred) => present.reduce((n, x) => n + (pred(x) ? 1 : 0), 0);
  const mountains = count((x) => x.terrain === 'mountains');
  const water = count((x) => isWater(x.terrain));
  const woods = count((x) => x.terrain === 'forest' || x.terrain === 'denseForest');
  const hilltop = present.length === 6 && present.every((x) => x.elevation <= tile.elevation);

  out.ruins = ({ hills: 1, rocky: 0.8, grassland: 0.5, forest: 0.3, sand: 0.2, denseForest: 0.15 }[t] ?? 0) + (hilltop ? 0.4 : 0);
  out.camp = ({ grassland: 0.7, forest: 0.8, hills: 0.4, sand: 0.3 }[t] ?? 0) * (water > 0 ? 1.4 : 0.35);
  out.chest = { denseForest: 1, forest: 0.7, rocky: 0.5, hills: 0.5, sand: 0.5, grassland: 0.3 }[t] ?? 0;
  out.shrine = ({ grassland: 0.5, hills: 0.7, forest: 0.35, sand: 0.3 }[t] ?? 0)
    + (t === 'grassland' && woods >= 3 ? 0.6 : 0) + (hilltop ? 0.3 : 0);
  out.cave = (t === 'rocky' || t === 'hills') && mountains > 0 ? 1 + 0.15 * Math.min(3, mountains) : 0;
  return out;
}

/**
 * The POI a cell proposes, or null. Pure in (seed, cell, terrain).
 * @param {number} s salted seed
 * @param {{ tileAt: Function, allowed: (h: {q:number,r:number}) => boolean }} ctx
 */
function cellProposal(s, cq, cr, ctx) {
  if (toUnit(hashInts(s, cq, cr, 0)) >= CELL_CHANCE) return null;
  let best = null;
  for (let i = 0; i < CANDIDATES; i++) {
    const hq = hashInts(s, cq, cr, 1 + i);
    const h = { q: cq * CELL + (hq % CELL), r: cr * CELL + ((hq >>> 12) % CELL) };
    if (!ctx.allowed(h)) continue;
    const suit = poiSuitability(ctx.tileAt(h), hexNeighbors(h).map(ctx.tileAt));
    CELL_TYPES.forEach((id, ti) => {
      if (suit[id] <= 0) return;
      const jitter = 0.6 + 0.8 * toUnit(hashInts(s, h.q, h.r, 16 + ti));
      const score = suit[id] * TYPE_WEIGHT[id] * jitter;
      if (!best || score > best.score) best = { q: h.q, r: h.r, type: id, score };
    });
  }
  if (!best || best.score < MIN_SCORE) return null;
  return { ...best, cq, cr, priority: hashInts(s, cq, cr, 99) };
}

/**
 * The hexes round the site `c` (of type `def`) that its walls stand on: none for a type with no
 * `ring`. By seed: all six for a great ruin (by tier, far enough out), else `def.ring` of them, and
 * always hexes in a row, starting at a hashed side. Only open, dry ground with no other site
 * (`taken`) counts, so where the roll doesn't fit the longest row that does is used.
 */
function ruinRing(s, c, def, ctx, taken) {
  if (!def.ring) return [];
  const round = hexNeighbors(c);
  const open = round.map((n) => ctx.has(n) && ctx.isWalkable(n) && !isWater(ctx.tileAt(n).terrain)
    && !ctx.resourceAt(n) && !ctx.isRim?.(n) && !ctx.onStair?.(n) && !taken.has(ctx.indexOf(n)));
  const g = def.great;
  const d = hexDistance(c, ctx.sanctuary);
  const great = !!g && d >= g.from && toUnit(hashInts(s, c.q, c.r, 42)) < g.share[TIER_IDS[tierIndexAt(d)]];
  const [lo, hi] = def.ring;
  const want = great ? round.length : lo + (hashInts(s, c.q, c.r, 43) % (hi - lo + 1));
  const first = hashInts(s, c.q, c.r, 44) % round.length;
  for (let n = Math.min(want, great ? round.length : round.length - 1); n > 0; n--) {
    for (let k = 0; k < round.length; k++) {
      const row = Array.from({ length: n }, (_, i) => (first + k + i) % round.length);
      if (row.every((i) => open[i])) return row.map((i) => round[i]);
    }
  }
  return [];
}

/** Does proposal `o` outrank `c`? (priority, then cell order as a tiebreak) */
const outranks = (o, c) => o.priority > c.priority
  || (o.priority === c.priority && (o.cr < c.cr || (o.cr === c.cr && o.cq < c.cq)));

/**
 * POIs for a bounded map.
 * @param {number} seedNumber
 * @param {{
 *   radius: number,
 *   has: (h: {q:number,r:number}) => boolean,
 *   tileAt: (h: {q:number,r:number}) => object | null,
 *   isWalkable: (h: {q:number,r:number}) => boolean,
 *   resourceAt: (h: {q:number,r:number}) => object | null,
 *   indexOf: (h: {q:number,r:number}) => number,
 *   sanctuary: {q:number,r:number},
 * }} ctx
 * @returns {{ poiAt: (h: {q:number,r:number}) => object | null, pois: ReadonlyArray<object> }}
 */
export function placePois(seedNumber, ctx) {
  const s = (seedNumber ^ SALT) >>> 0;
  const allowed = (h) => ctx.has(h) && ctx.isWalkable(h) && !isWater(ctx.tileAt(h).terrain)
    && !ctx.resourceAt(h) && hexDistance(h, ctx.sanctuary) >= SANCTUARY_CLEARANCE && !ctx.onStair?.(h);
  const pctx = { tileAt: ctx.tileAt, allowed };

  const lo = Math.floor(-ctx.radius / CELL) - 2;
  const hi = Math.floor(ctx.radius / CELL) + 2;
  const proposals = new Map();
  for (let cr = lo; cr <= hi; cr++) {
    for (let cq = lo; cq <= hi; cq++) {
      const p = cellProposal(s, cq, cr, pctx);
      if (p) proposals.set(`${cq},${cr}`, p);
    }
  }

  const kept = [];
  for (const c of proposals.values()) {
    let ok = true;
    for (let dr = -2; dr <= 2 && ok; dr++) {
      for (let dq = -2; dq <= 2 && ok; dq++) {
        if (dq === 0 && dr === 0) continue;
        const o = proposals.get(`${c.cq + dq},${c.cr + dr}`);
        if (!o || !outranks(o, c)) continue;
        const d = hexDistance(o, c);
        if (d < MIN_SPACING || (o.type === c.type && d < SAME_TYPE_SPACING)) ok = false;
      }
    }
    if (ok) kept.push(c);
  }
  // The pass: a site in the rim wall, with nothing else near it.
  const pass = ctx.pass ? { q: ctx.pass.q, r: ctx.pass.r, type: 'pass' } : null;
  if (pass) {
    for (let i = kept.length - 1; i >= 0; i--) if (hexDistance(kept[i], pass) < GUARDIAN.siteClearing) kept.splice(i, 1);
    kept.push(pass);
  }
  // The lords' lairs, before all but the pass: what stands too near one gives way to it.
  for (const l of placeLairs(s, ctx, allowed)) {
    for (let i = kept.length - 1; i >= 0; i--) if (kept[i].type !== 'lair' && hexDistance(kept[i], l) < LAIR_CLEARING) kept.splice(i, 1);
    kept.push(l);
  }
  kept.push(...placeLookouts(s, ctx, allowed, kept));
  kept.push(...placeWaystones(s, ctx, allowed, kept));
  if (pass) {
    // The pass's own waystone takes the place of any other near it.
    for (const w of passWaystone(s, ctx, allowed, kept, pass)) {
      for (let i = kept.length - 1; i >= 0; i--) if (kept[i].type === 'waystone' && hexDistance(kept[i], w) < SAME_TYPE_SPACING) kept.splice(i, 1);
      kept.push(w);
    }
  }
  kept.push(...placeGated(s, ctx, kept));
  kept.sort((a, b) => a.r - b.r || a.q - b.q);

  const byIndex = new Map();
  const ringIndex = new Map();
  const taken = new Set(kept.map((c) => ctx.indexOf(c)));
  const list = kept.map((c) => {
    const def = POI_TYPES[c.type];
    const [ulo, uhi] = def.uses;
    const ring = ruinRing(s, c, def, ctx, taken);
    const great = ring.length === 6;
    const names = great ? def.great.names : def.names;
    const poi = Object.freeze({
      q: c.q, r: c.r, type: c.type,
      name: c.type === 'lair' ? countryDef(c.country).lair : names[hashInts(s, c.q, c.r, 40) % names.length],
      ...(c.country ? { country: c.country } : {}),
      uses: ulo + (hashInts(s, c.q, c.r, 41) % (uhi - ulo + 1)),
      ...(ring.length ? { ring: Object.freeze(ring.map((n) => Object.freeze({ q: n.q, r: n.r }))) } : {}),
      ...(great ? { great: true } : {}),
    });
    byIndex.set(ctx.indexOf(c), poi);
    for (const n of ring) ringIndex.set(ctx.indexOf(n), poi);
    return poi;
  });

  return {
    poiAt(h) {
      const i = ctx.indexOf(h);
      return i < 0 ? null : byIndex.get(i) ?? null;
    },
    /** The ruin whose walls stand on `h` (one of its `ring`, the hexes round it), or null. */
    ruinRingAt(h) {
      const i = ctx.indexOf(h);
      return i < 0 ? null : ringIndex.get(i) ?? null;
    },
    pois: Object.freeze(list),
  };
}

/** No other site stands nearer a lair than this. */
export const LAIR_CLEARING = 4;
/** How many lookouts a country past the green one has, and how far apart they stand. */
export const LOOKOUTS = Object.freeze({ each: 2, spacing: 14 });
/** How far from the sanctuary the green country's lair is, in hexes: a first journey. */
export const FIRST_LAIR = Object.freeze({ from: 14, to: 26 });

/** The hexes walked to from the sanctuary that a site may stand on, by country: `Map<id, [{ q, r }]>`. */
function groundByCountry(ctx, allowed) {
  const out = new Map(COUNTRIES.map((c) => [c.id, []]));
  const home = flood(ctx, [ctx.sanctuary], (h) => ctx.isWalkable(h), (2 * ctx.radius + 1) ** 2);
  for (const h of home.list) if (allowed(h) && hexNeighbors(h).every(ctx.has)) out.get(ctx.tileAt(h).country)?.push(h);
  return out;
}

/**
 * The lairs of the countries' lords (data/countries.js): one to each, on
 * open ground with room to fight on every side, near the middle of its
 * country (by a seeded jitter), so that getting there is crossing it. The
 * green country's is a first journey (FIRST_LAIR). None in a world too
 * small for a pass.
 * @returns {Array<{ q: number, r: number, type: 'lair', country: string }>}
 */
function placeLairs(s, ctx, allowed) {
  if (!ctx.pass) return [];
  const ground = groundByCountry(ctx, allowed);
  const out = [];
  for (const c of COUNTRIES) {
    const list = ground.get(c.id);
    if (!list.length) continue;
    const mid = { x: 0, y: 0 };
    for (const h of list) { mid.x += (h.q + h.r / 2) / list.length; mid.y += h.r / list.length; }
    let best = null;
    for (const h of list) {
      const home = hexDistance(h, ctx.sanctuary);
      if (c.tier === 'inner' && (home < FIRST_LAIR.from || home > FIRST_LAIR.to)) continue;
      if (hexDistance(h, ctx.pass) < GUARDIAN.clearing + 2) continue;
      const open = hexNeighbors(h).filter((n) => ctx.isWalkable(n) && !isWater(ctx.tileAt(n).terrain) && !ctx.resourceAt(n)).length;
      if (open < 5) continue;
      const off = c.tier === 'inner' ? 0 : Math.hypot((h.q + h.r / 2 - mid.x) * Math.sqrt(3), (h.r - mid.y) * 1.5) / 10;
      const score = open * 0.2 - off + 1.2 * toUnit(hashInts(s, h.q, h.r, 120));
      if (!best || score > best.score) best = { q: h.q, r: h.r, score };
    }
    if (best) out.push({ q: best.q, r: best.r, type: 'lair', country: c.id });
  }
  return out;
}

/** The lookouts: LOOKOUTS.each to a country past the green one, on its highest open ground, apart from each other and the lairs. */
function placeLookouts(s, ctx, allowed, others) {
  if (!ctx.pass) return [];
  const ground = groundByCountry(ctx, allowed);
  const placed = [];
  for (const c of COUNTRIES) {
    if (c.tier === 'inner') continue;
    const list = ground.get(c.id).map((h) => ({ q: h.q, r: h.r, score: ctx.tileAt(h).elevation + 0.25 * toUnit(hashInts(s, h.q, h.r, 121)) }))
      .sort((a, b) => b.score - a.score || a.r - b.r || a.q - b.q);
    let n = 0;
    for (const h of list) {
      if (n >= LOOKOUTS.each) break;
      if (others.some((o) => hexDistance(o, h) < (o.type === 'lair' ? 10 : MIN_SPACING)) || placed.some((o) => hexDistance(o, h) < LOOKOUTS.spacing)) continue;
      placed.push({ q: h.q, r: h.r, type: 'lookout', country: c.id });
      n++;
    }
  }
  return placed;
}

/**
 * Waystones (W09; see the header): for each distance tier, HOLD.perTier of
 * them on the best high ground in its ring, by a seeded score, each at
 * least HOLD.spacing from the others and MIN_SPACING from every other POI.
 * @returns {Array<{ q: number, r: number, type: 'waystone' }>}
 */
function placeWaystones(s, ctx, allowed, others) {
  const placed = [];
  const lift = { hills: 1, rocky: 0.85, grassland: 0.3, forest: 0.2, sand: 0.15 };
  TIERS.forEach((tier, i) => {
    const from = Math.max(tier.from, i === 0 ? HOLD.innerFrom : 0);
    const to = i + 1 < TIERS.length ? TIERS[i + 1].from - 1 : Infinity;
    const ring = [];
    for (let q = -ctx.radius; q <= ctx.radius; q++) {
      for (let r = -ctx.radius; r <= ctx.radius; r++) {
        const h = { q, r };
        const d = hexDistance(h, ctx.sanctuary);
        // Not on the map's rim, so the ring doesn't depend on how far the scan reaches.
        if (d < from || d > to || !allowed(h) || !hexNeighbors(h).every(ctx.has)) continue;
        const tile = ctx.tileAt(h);
        const base = lift[tile.terrain] ?? 0;
        if (base <= 0) continue;
        const neighbours = hexNeighbors(h).map((n) => (ctx.has(n) ? ctx.tileAt(n) : null)).filter(Boolean);
        const hilltop = neighbours.length === 6 && neighbours.every((n) => n.elevation <= tile.elevation);
        ring.push({ q, r, score: (base + (hilltop ? 0.5 : 0) + tile.elevation) * (0.8 + 0.4 * toUnit(hashInts(s, q, r, 77))) });
      }
    }
    ring.sort((a, b) => b.score - a.score || a.r - b.r || a.q - b.q);
    let n = 0;
    for (const c of ring) {
      if (n >= (HOLD.perTier[tier.id] ?? 0)) break;
      if (placed.some((w) => hexDistance(w, c) < HOLD.spacing)) continue;
      if (others.some((o) => hexDistance(o, c) < MIN_SPACING)) continue;
      placed.push({ q: c.q, r: c.r, type: 'waystone' });
      n++;
    }
  });
  return placed;
}

/**
 * The waystone by the pass (docs/THE_CENTRE.md §4.2): none if the tiers' own
 * already put one within GUARDIAN.waystoneWithin of it; else one on ground
 * that can be walked to from the foot of the stair, GUARDIAN.waystoneFrom to
 * waystoneWithin hexes from the pass, clear of the other POIs: the nearest
 * such hex, ties broken by a seeded hash.
 * @returns {Array<{ q: number, r: number, type: 'waystone' }>}
 */
function passWaystone(s, ctx, allowed, others, pass) {
  const near = (h) => hexDistance(h, pass) <= GUARDIAN.waystoneWithin;
  if (others.some((o) => o.type === 'waystone' && near(o))) return [];
  const stair = ctx.stair ?? [];
  if (!stair.length) return [];
  const key = (h) => `${h.q},${h.r}`;
  const seen = new Set(stair.map(key));
  const list = [...stair];
  for (let i = 0; i < list.length; i++) {
    for (const n of hexNeighbors(list[i])) {
      if (seen.has(key(n)) || !ctx.has(n) || !ctx.isWalkable(n) || !near(n)) continue;
      seen.add(key(n));
      list.push(n);
    }
  }
  const spots = list.filter((h) => allowed(h) && hexDistance(h, pass) >= GUARDIAN.waystoneFrom && hexNeighbors(h).every(ctx.has)
    && !others.some((o) => hexDistance(o, h) < MIN_SPACING));
  if (!spots.length) return [];
  spots.sort((a, b) => hexDistance(a, pass) - hexDistance(b, pass) || hashInts(s, a.q, a.r, 78) - hashInts(s, b.q, b.r, 78) || a.r - b.r || a.q - b.q);
  return [{ q: spots[0].q, r: spots[0].r, type: 'waystone' }];
}

/**
 * Map hexes reachable from `starts` by 6-neighbour steps onto hexes `open`
 * allows: `{ marks, list }`, `marks[ctx.indexOf(h)]` 1 for each.
 */
function flood(ctx, starts, open, size) {
  const marks = new Uint8Array(size);
  const list = [];
  for (const h of starts) { marks[ctx.indexOf(h)] = 1; list.push(h); }
  for (let i = 0; i < list.length; i++) {
    for (const n of hexNeighbors(list[i])) {
      const k = ctx.indexOf(n);
      if (k < 0 || marks[k] || !open(n)) continue;
      marks[k] = 1;
      list.push(n);
    }
  }
  return { marks, list };
}

/**
 * Gated sites (W13; data/research.js GATED): for each tier, GATED.perTier
 * places on deep water (a shrine) or mountains (a cave) that the Raft or
 * the Picks can reach from the sanctuary's ground but nothing else can:
 * at least GATED.fromHome hexes from any hex walkable from the sanctuary
 * without tools, not on a resource node, the map's last ring or the world's rim wall (world.js isRim), and spaced from
 * the other places as the cells' places are (MIN_SPACING, SAME_TYPE_SPACING). A seeded score picks them, one of each gate first
 * where a tier holds two.
 * @returns {Array<{ q: number, r: number, type: string }>}
 */
function placeGated(s, ctx, others) {
  const size = (2 * ctx.radius + 1) ** 2; // ctx.indexOf's dense layout (world.js)
  const terrainAt = (h) => ctx.tileAt(h)?.terrain ?? null;
  const home = flood(ctx, [ctx.sanctuary], (h) => ctx.isWalkable(h), size);
  // Hexes closer than GATED.fromHome to the home ground: home, then a ring at a time.
  const near = Uint8Array.from(home.marks);
  let edge = home.list;
  for (let d = 1; d < GATED.fromHome; d++) {
    const next = [];
    for (const h of edge) {
      for (const n of hexNeighbors(h)) {
        const k = ctx.indexOf(n);
        if (k >= 0 && !near[k]) { near[k] = 1; next.push(n); }
      }
    }
    edge = next;
  }
  const placed = [];
  const byGate = Object.entries(GATED.types).map(([terrain, type]) => {
    const reach = flood(ctx, home.list, (h) => ctx.isWalkable(h) || (terrainAt(h) === terrain && !ctx.isRim?.(h)), size);
    const list = [];
    for (const h of reach.list) {
      if (near[ctx.indexOf(h)]) continue;
      if (terrainAt(h) !== terrain || ctx.resourceAt(h) || ctx.isRim?.(h) || !hexNeighbors(h).every(ctx.has)) continue;
      list.push({ q: h.q, r: h.r, type, gate: terrain, score: toUnit(hashInts(s, h.q, h.r, 0x6a7e)) });
    }
    return list;
  });
  TIERS.forEach((tier, i) => {
    const want = GATED.perTier[tier.id] ?? 0;
    if (want <= 0) return;
    const to = i + 1 < TIERS.length ? TIERS[i + 1].from - 1 : Infinity;
    const inRing = (c) => { const d = hexDistance(c, ctx.sanctuary); return d >= tier.from && d <= to; };
    const apart = (o, c) => { const d = hexDistance(o, c); return d >= MIN_SPACING && (o.type !== c.type || d >= SAME_TYPE_SPACING); };
    const free = (c) => placed.every((p) => apart(p, c)) && others.every((o) => apart(o, c));
    const gates = byGate.map((list) => list.filter(inRing).sort((a, b) => b.score - a.score || a.r - b.r || a.q - b.q));
    let n = 0;
    // One of each gate first (the better-scoring gate first), then the best left.
    const firsts = gates.map((g) => g.find(free)).filter(Boolean).sort((a, b) => b.score - a.score);
    for (const c of firsts) {
      if (n >= want || !free(c)) continue;
      placed.push({ q: c.q, r: c.r, type: c.type });
      n++;
    }
    for (const c of gates.flat().sort((a, b) => b.score - a.score || a.r - b.r || a.q - b.q)) {
      if (n >= want) break;
      if (!free(c)) continue;
      placed.push({ q: c.q, r: c.r, type: c.type });
      n++;
    }
  });
  return placed;
}

/**
 * Version of the find tables and their rolls. 1: Task 08. 2: G10, a table
 * per distance tier (the Inner Wilds keep version 1's tables and rolls).
 * 3: G12, charged cards in every table and blueprints in Deep Frontier
 * ruins (every tier's rolls change). Uses already taken stay taken: world
 * changes record how many uses a POI has had, not what they gave, so a save
 * keeps its spent places.
 */
export const FIND_TABLE_VERSION = 5; // 5: off-hand pieces and charms rolled too. 4: gear rolled with affixes (data/gearLoot.js)

/**
 * The entry one use of a POI (0-based `useIndex`) rolls: a weighted roll of
 * its type's find table for `tier` (G10: the POI's own distance tier,
 * world/tiers.js tierOf; default the Inner Wilds), from hashes of (seed,
 * hex, use). Items `{ item: n }`, `{ card: id }` or `{ blueprint: true }`
 * (G12; data/items.js lootKind). Pure, so what a chest holds is part of the
 * world definition, not chosen when opened.
 * @returns {Record<string, unknown> | null} a copy; null for types without finds
 */
export function rollFindEntry(seedNumber, poi, useIndex, tier = 'inner') {
  const def = POI_TYPES[poi.type];
  if (def.effect !== 'finds') return null;
  const s = (seedNumber ^ SALT) >>> 0;
  return resolveGear(pickWeighted(def.finds[tier], hashInts(s, poi.q, poi.r, 64 + useIndex)), hashInts(s, poi.q, poi.r, 192 + useIndex));
}

/**
 * The items one use of a POI gives (rollFindEntry's items; `{}` when the
 * entry is a card or a blueprint).
 * @returns {Record<string, number> | null} null for types without finds
 */
export function rollFind(seedNumber, poi, useIndex, tier = 'inner') {
  const entry = rollFindEntry(seedNumber, poi, useIndex, tier);
  return entry && lootItems(entry);
}

/**
 * Does reading this shrine teach a blueprint (G12; BLUEPRINTS.shrineChance)?
 * From hashes of (seed, hex), so it is part of the world definition; which
 * blueprint depends on what the player knows by then (systems/blueprints.js).
 * Also gives the hash that picks it.
 * @returns {{ teaches: boolean, pick: number }}
 */
export function shrineLesson(seedNumber, poi) {
  const s = (seedNumber ^ SALT) >>> 0;
  return { teaches: toUnit(hashInts(s, poi.q, poi.r, 90)) < BLUEPRINTS.shrineChance, pick: hashInts(s, poi.q, poi.r, 91) };
}

/** The hash that picks the blueprint a `{ blueprint: true }` find teaches (G12). */
export const findBlueprintPick = (seedNumber, poi, useIndex) => hashInts((seedNumber ^ SALT) >>> 0, poi.q, poi.r, 128 + useIndex);
