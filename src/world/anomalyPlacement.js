/**
 * Anomaly fields (W11; docs/EXPLORATION_REWORK.md §9.2, §6.4): where they
 * are, decided once from the world seed. Each distance tier gets
 * ANOMALY.perTier fields. A field is a cluster of 3–7 walkable hexes
 * (ANOMALY.size by tier, more deeper in) grown from its **heart**, which
 * holds a site of its own (the POI type `anomaly`, with an event for its
 * kind, data/events/anomaly.js). The kind is drawn by its tier's weights
 * (data/anomalies.js); a Drift also gets a current, one of the six
 * directions.
 *
 * Fields are placed after the other places and the enemies, and keep
 * clear of them: a heart at least ANOMALY.clear from every other place and
 * ANOMALY.spacing from another heart, and no field hex on water, a
 * resource node, a place, an enemy's home, the sanctuary's ground or the
 * map's rim. So adding them moved nothing else.
 *
 * Pure: the same seed and map give the same fields.
 */
import { hexDistance, hexNeighbors, hexesInRange, DIRECTIONS } from './hex.js';
import { hashInts, toUnit } from '../core/rng.js';
import { ANOMALY, ANOMALIES, ANOMALY_IDS } from '../data/anomalies.js';
import { TIERS } from '../data/expeditionTuning.js';
import { SANCTUARY_CLEARANCE } from './poiPlacement.js';

/** Bump when the fields this places change. */
/** 2: larger world, fields 2/5/8 by tier. */
export const ANOMALY_LAYOUT_VERSION = 2;

const SALT = 0x0a4011a1;
const isWater = (t) => t === 'deepWater' || t === 'shallowWater';
const key = (h) => `${h.q},${h.r}`;

/** Names a heart may have (they don't give away its kind). */
const HEART_NAMES = Object.freeze(['Shimmering ground', 'Strange ground', 'Bright hollow', 'Quiet ground']);

/**
 * @param {number} seed
 * @param {{ radius: number, has: Function, tileAt: Function, isWalkable: Function, sanctuary: {q:number,r:number},
 *   pois: ReadonlyArray<{q:number,r:number}>, resourceAt: Function, enemySpawns: ReadonlyArray<{q:number,r:number}> }} ctx
 * @returns {{ fields: Array<{ id: number, kind: string, heart: {q:number,r:number}, hexes: Array<{q:number,r:number}>, dir: number }>,
 *   hearts: Array<{ q: number, r: number, type: 'anomaly', name: string, uses: 1 }> }}
 */
export function placeAnomalies(seed, ctx) {
  const s = (seed ^ SALT) >>> 0;
  const taken = new Set([...ctx.pois.map(key), ...ctx.enemySpawns.map(key)]);
  const ground = (h) => ctx.has(h) && ctx.isWalkable(h) && !isWater(ctx.tileAt(h).terrain)
    && !ctx.resourceAt(h) && !taken.has(key(h))
    && hexDistance(h, ctx.sanctuary) > SANCTUARY_CLEARANCE
    && hexNeighbors(h).every((n) => ctx.has(n));
  // Within reach of a site: marked out round each, rather than every site measured from every hex of the map.
  const crowded = new Set(ctx.pois.flatMap((p) => hexesInRange(p, ANOMALY.clear - 1)).map(key));
  const fields = [];
  const used = new Set();

  TIERS.forEach((tier, i) => {
    const from = tier.from;
    const to = i + 1 < TIERS.length ? TIERS[i + 1].from - 1 : Infinity;
    const candidates = [];
    for (let q = -ctx.radius; q <= ctx.radius; q++) {
      for (let r = -ctx.radius; r <= ctx.radius; r++) {
        const h = { q, r };
        const d = hexDistance(h, ctx.sanctuary);
        if (d < Math.max(from, SANCTUARY_CLEARANCE + 3) || d > to || !ground(h)) continue;
        if (crowded.has(key(h))) continue;
        candidates.push({ q, r, k: hashInts(s, q, r, 1) });
      }
    }
    candidates.sort((a, b) => a.k - b.k || a.r - b.r || a.q - b.q);
    const [lo, hi] = ANOMALY.size[tier.id];
    let placed = 0;
    for (const c of candidates) {
      if (placed >= (ANOMALY.perTier[tier.id] ?? 0)) break;
      if (fields.some((f) => hexDistance(f.heart, c) < ANOMALY.spacing)) continue;
      const want = lo + (hashInts(s, c.q, c.r, 2) % (hi - lo + 1));
      // Grow from the heart over free ground, in a seeded order.
      const hexes = [{ q: c.q, r: c.r }];
      const inField = new Set([key(c)]);
      for (let step = 0; hexes.length < want && step < 40; step++) {
        const edge = hexes.flatMap(hexNeighbors)
          .filter((n) => !inField.has(key(n)) && !used.has(key(n)) && ground(n) && !ctx.pois.some((p) => hexDistance(p, n) < 2));
        if (!edge.length) break;
        edge.sort((a, b) => hashInts(s, a.q, a.r, 3 + hexes.length) - hashInts(s, b.q, b.r, 3 + hexes.length) || a.r - b.r || a.q - b.q);
        hexes.push(edge[0]);
        inField.add(key(edge[0]));
      }
      if (hexes.length < lo) continue;
      for (const h of hexes) used.add(key(h));
      const kind = pickKind(tier.id, toUnit(hashInts(s, c.q, c.r, 4)));
      fields.push({ id: fields.length, kind, heart: { q: c.q, r: c.r }, hexes, dir: hashInts(s, c.q, c.r, 5) % DIRECTIONS.length });
      placed++;
    }
  });

  const hearts = fields.map((f) => ({
    q: f.heart.q, r: f.heart.r, type: 'anomaly', name: HEART_NAMES[hashInts(s, f.heart.q, f.heart.r, 6) % HEART_NAMES.length], uses: 1,
  }));
  return { fields, hearts };
}

function pickKind(tier, u) {
  const weights = ANOMALY_IDS.map((id) => ANOMALIES[id].weights[tier] ?? 0);
  const total = weights.reduce((a, b) => a + b, 0);
  let x = u * total;
  for (let i = 0; i < ANOMALY_IDS.length; i++) {
    x -= weights[i];
    if (x < 0) return ANOMALY_IDS[i];
  }
  return ANOMALY_IDS.find((_, i) => weights[i] > 0);
}
