/**
 * The keeps that take a tool to reach. The first keep of the stair's seals
 * (enemyPlacement.js `keeperSites`) stands on open ground. Of the other two,
 * one stands on an island in a lake, crossed with the Raft, and one in a
 * valley among mountains, crossed with the Climbing Picks. The stair asks for
 * two seals, so one of the tools is needed to open it, and both for the seal
 * to spare.
 *
 * Which is which follows the land: the lake goes where there is water and low
 * ground already, the mountains where the land is high. A keep that natural
 * mountains already shut in is always the one for the Picks.
 *
 * Each barrier is a closed core, the hexes MOAT_RADIUS out from the keep, that
 * grows out over the ground round it: raggedly, by noise, and furthest
 * towards water or mountains near by, so it runs into them. Past its edge lie
 * shallows, or foothills. Growing never takes a hex that holds something, or
 * one that would part the open ground on either side of it.
 *
 * It is laid over the finished map: every site, keeper and field stays where
 * it was. Only what stood on the core gives way: its resource nodes go, and
 * beasts and Wildsong grounds move to the nearest fit ground (each keeps its
 * id, so a save still finds it).
 */
import { hashInts } from '../core/rng.js';
import { KEEPERS } from '../data/expeditionTuning.js';
import { TOOL_TERRAIN } from '../data/research.js';
import { hexDistance, hexKey, hexesInRange, hexNeighbors } from './hex.js';
import { createNoise2D, fbm } from './noise.js';

/** How far out from its keep a barrier's core lies: one hex past the ruin's own walls. */
export const MOAT_RADIUS = 2;
/** How far out from its keep a barrier may grow, and how far off it is drawn to its own kind of ground. */
const GROWS_TO = 7;
const DRAWN_FROM = 5;
const SALT = 0x4d0a75;
/** Mountains stand on high ground and water lies low (worldGen.js bands), as the map shades and shapes them. */
const LIFT = Object.freeze({ deepWater: [0.24, 0.31], mountains: [0.74, 0.86] });
const KIN = Object.freeze({ deepWater: ['deepWater', 'shallowWater'], mountains: ['mountains'] });

const coreOf = (p) => hexesInRange(p, MOAT_RADIUS).filter((h) => hexDistance(h, p) === MOAT_RADIUS);

/** How many hexes a walk from `start` over `open` ground reaches. */
export const countReach = (start, open, indexOf, size) => flood(start, open, indexOf, size).reduce((n, x) => n + x, 0);

/** Marks, by `indexOf`, of the hexes a walk from `start` over `open` ground reaches. */
function flood(start, open, indexOf, size) {
  const marks = new Uint8Array(size);
  marks[indexOf(start)] = 1;
  const queue = [start];
  for (let i = 0; i < queue.length; i++) {
    for (const n of hexNeighbors(queue[i])) {
      const k = indexOf(n);
      if (k < 0 || marks[k] || !open(n)) continue;
      marks[k] = 1;
      queue.push(n);
    }
  }
  return marks;
}

/** How much the land round `p` is already ground of `terrain`'s kind: more is more. */
function suits(p, terrain, tileAt) {
  let n = 0;
  for (const h of hexesInRange(p, GROWS_TO)) {
    const t = tileAt(h);
    if (!t) continue;
    if (KIN[terrain].includes(t.terrain)) n += 1;
    n += (terrain === 'mountains' ? t.elevation - 0.5 : 0.5 - t.elevation) * 0.5;
  }
  return n;
}

/**
 * The barriers' cores, for `keeps` (keeperSites' order):
 * `[{ keep, terrain, tool, core }]`. Of the two ways to share out the
 * terrains, the one that suits the land, or the other where only that lets
 * each keep be reached with its own tool.
 */
export function planMoats(keeps, { tileAt, isWalkable, isRim, onStair, indexOf, size, sanctuary }) {
  const gated = keeps.slice(1, 1 + KEEPERS.gates.length);
  if (!gated.length) return [];
  const cores = gated.map((p) => coreOf(p).filter((h) => tileAt(h) && !isRim(h)));
  // (Only on a small map: a core over the stair, or two run together. Those keeps are left open.)
  if (cores.flat().some(onStair) || gated.some((p, i) => gated.some((o, j) => j > i && hexDistance(p, o) <= 2 * MOAT_RADIUS + 1))) return [];
  const [a, b] = KEEPERS.gates;
  const ways = [[a, b], [b, a]].map((terrains) => gated.map((p, i) => ({
    keep: Object.freeze({ q: p.q, r: p.r }), terrain: terrains[i], tool: TOOL_TERRAIN[terrains[i]].tool, core: cores[i],
  })));
  const fit = (way) => way.reduce((n, m) => n + suits(m.keep, m.terrain, tileAt), 0);
  ways.sort((x, y) => fit(y) - fit(x));
  const works = (way) => {
    const laid = new Map(way.flatMap((m) => m.core.map((h) => [indexOf(h), m.terrain])));
    return way.every((m) => {
      const open = (h) => {
        const over = laid.get(indexOf(h));
        if (over) return over === m.terrain;
        return isWalkable(h) || (tileAt(h).terrain === m.terrain && !isRim(h));
      };
      const reached = flood(sanctuary, open, indexOf, size);
      return hexesInRange(m.keep, 1).some((h) => reached[indexOf(h)]);
    });
  };
  return ways.find(works) ?? [];
}

/**
 * Grow `moats` (planMoats) out over the land, and dress their edges.
 * `free(h)`: nothing stands on `h`, so it may change.
 * @returns {{ moats: ReadonlyArray<{ keep, terrain, tool, hexes }>, tiles: Array<[Hex, { terrain: string, elevation: number }]> }}
 *   `hexes`: the barrier itself; `tiles`: every hex to change, its shallows and foothills too.
 */
export function growMoats(seedNumber, moats, { tileAt, isWalkable, free }) {
  const tiles = new Map();
  const walk = (h) => { const t = tiles.get(hexKey(h)); return t ? t[1].terrain !== 'deepWater' && t[1].terrain !== 'mountains' : isWalkable(h); };
  /** Can `h` be shut without parting the open ground beside it? (What is open round it lies in one stretch.) */
  const partsNothing = (h) => {
    const round = hexNeighbors(h).map((n) => !!tileAt(n) && walk(n));
    return round.filter((x, i) => x && !round[(i + 5) % 6]).length <= 1;
  };
  const grown = moats.map((m, i) => {
    const noise = createNoise2D(hashInts(seedNumber, SALT, i));
    const at = (h, scale) => fbm(noise, (Math.sqrt(3) * (h.q + h.r / 2)) / scale, (1.5 * h.r) / scale, 2);
    const [low, high] = LIFT[m.terrain];
    const lay = (h) => tiles.set(hexKey(h), [h, { terrain: m.terrain, elevation: low + (high - low) * Math.min(1, Math.max(0, at(h, 3) * 0.7 + 0.5)) }]);
    const others = moats.filter((o) => o !== m);
    const kin = hexesInRange(m.keep, GROWS_TO + DRAWN_FROM).filter((h) => KIN[m.terrain].includes(tileAt(h)?.terrain));
    const mine = new Set(m.core.map(hexKey));
    const hexes = [...m.core];
    hexes.forEach(lay);
    const wants = (h) => {
      const near = kin.reduce((d, k) => Math.min(d, hexDistance(k, h)), DRAWN_FROM);
      return 0.62 + at(h, 4.5) * 1.1 + 0.55 * (1 - near / DRAWN_FROM) - 0.24 * (hexDistance(h, m.keep) - MOAT_RADIUS) > 0;
    };
    const fits = (h) => !mine.has(hexKey(h)) && tileAt(h) && isWalkable(h) && free(h) && !tiles.has(hexKey(h))
      && hexDistance(h, m.keep) > MOAT_RADIUS && others.every((o) => hexDistance(h, o.keep) > GROWS_TO + 1);
    // (`hexes` grows as it is walked: outward from the core.)
    for (let j = 0; j < hexes.length; j++) {
      for (const n of hexNeighbors(hexes[j])) {
        if (hexDistance(n, m.keep) > GROWS_TO || !fits(n) || !wants(n) || !partsNothing(n)) continue;
        mine.add(hexKey(n));
        hexes.push(n);
        lay(n);
      }
    }
    // The edge: shallows, as every shore has, or foothills in places.
    const edge = new Map(hexes.flatMap(hexNeighbors).filter(fits).map((h) => [hexKey(h), h]));
    for (const h of edge.values()) {
      const t = tileAt(h);
      if (m.terrain === 'deepWater') tiles.set(hexKey(h), [h, { terrain: 'shallowWater', elevation: 0.34 }]);
      else if (t.terrain !== 'shallowWater' && at(h, 2.5) > -0.25) {
        tiles.set(hexKey(h), [h, { terrain: at(h, 1.7) > 0 ? 'hills' : 'rocky', elevation: Math.max(t.elevation, 0.66) }]);
      }
    }
    return Object.freeze({ keep: m.keep, terrain: m.terrain, tool: m.tool, hexes: Object.freeze(hexes.map((h) => Object.freeze({ q: h.q, r: h.r }))) });
  });
  return { moats: Object.freeze(grown), tiles: [...tiles.values()] };
}

/**
 * `moats` (growMoats) with the open ground each has cut off, where one lies close to the world's edge or to other
 * water or mountains: `pocket`, those of the hexes `before` (what the sanctuary could walk to) that it can't walk to now.
 */
export function withPockets(moats, before, { sanctuary, isWalkable, indexOf, size }) {
  const now = flood(sanctuary, isWalkable, indexOf, size);
  const pockets = new Map(moats.map((m) => [m, []]));
  for (const h of before) {
    if (now[indexOf(h)] || !isWalkable(h)) continue;
    const m = moats.reduce((a, b) => (hexDistance(b.keep, h) < hexDistance(a.keep, h) ? b : a));
    if (hexDistance(m.keep, h) > MOAT_RADIUS) pockets.get(m).push(Object.freeze({ q: h.q, r: h.r }));
  }
  return Object.freeze(moats.map((m) => Object.freeze({ ...m, pocket: Object.freeze(pockets.get(m)) })));
}

/** `moatAt(h)`: the barrier that `h` is part of or shut in by, or null. (Of planMoats' cores, or of growMoats' barriers.) */
export function moatLookup(moats) {
  const at = new Map(moats.flatMap((m) => [...hexesInRange(m.keep, MOAT_RADIUS), ...(m.hexes ?? []), ...(m.pocket ?? [])].map((h) => [hexKey(h), m])));
  return (h) => (h ? at.get(hexKey(h)) ?? null : null);
}

/** The hex nearest `from` (not itself) that `fits`, within `reach`, or null. Ties by map order. */
export function nearestFit(from, fits, reach = 12) {
  return hexesInRange(from, reach).map((h) => ({ h, d: hexDistance(h, from) })).filter(({ d }) => d > 0)
    .sort((a, b) => a.d - b.d || a.h.r - b.h.r || a.h.q - b.h.q).find(({ h }) => fits(h))?.h ?? null;
}
