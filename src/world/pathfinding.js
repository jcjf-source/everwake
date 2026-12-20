/**
 * Hex A* pathfinding.
 *
 * Pure and map-agnostic: the caller supplies `costOf(hex)`, the cost of
 * *entering* a hex. A cost that is not a finite number >= 1 (Infinity,
 * undefined, NaN…) means the hex is impassable; that also covers hexes
 * outside the map. The heuristic is hex distance × the cheapest possible
 * step cost, which never overestimates, so returned paths are optimal.
 *
 * Results are deterministic: ties in the open set are broken by lower
 * heuristic (straighter towards the goal) and then by insertion order, and
 * neighbours are expanded in fixed DIRECTIONS order.
 */
import { DIRECTIONS, hexDistance } from './hex.js';

/**
 * @typedef {{ q: number, r: number }} Hex
 * @typedef {{ found: true, path: Hex[], cost: number, expanded: number }
 *   | { found: false, reason: 'blocked' | 'unreachable' | 'limit', expanded: number }} PathResult
 */

const passable = (c) => typeof c === 'number' && c >= 1 && Number.isFinite(c);
const KEY_BIAS = 33554432; // 2^25
const KEY_SPAN = 67108864; // 2^26 (safe integer for |q|,|r| < 2^25)
const numKey = (q, r) => (q + KEY_BIAS) * KEY_SPAN + (r + KEY_BIAS);

/**
 * @param {Hex} start
 * @param {Hex} goal
 * @param {{
 *   costOf: (h: Hex) => number,
 *   minCost?: number,       // cheapest step cost on the map (heuristic scale), default 1
 *   maxExpanded?: number,   // give up after expanding this many nodes (reason 'limit')
 * }} opts
 * @returns {PathResult} `path` runs from start to goal inclusive; `cost`
 *   is the sum of entry costs of every hex after the start.
 */
export function findPath(start, goal, { costOf, minCost = 1, maxExpanded = Infinity }) {
  if (start.q === goal.q && start.r === goal.r) return { found: true, path: [start], cost: 0, expanded: 0 };
  if (!passable(costOf(goal))) return { found: false, reason: 'blocked', expanded: 0 };

  const startKey = numKey(start.q, start.r);
  const goalKey = numKey(goal.q, goal.r);
  const g = new Map([[startKey, 0]]);
  const cameFrom = new Map();
  const nodes = new Map([[startKey, start]]);
  const closed = new Set();
  const heap = new MinHeap();
  let seq = 0;
  const h0 = hexDistance(start, goal);
  heap.push({ f: h0 * minCost, h: h0, seq: seq++, key: startKey });

  let expanded = 0;
  const probe = { q: 0, r: 0 };
  while (heap.size > 0) {
    const { key } = heap.pop();
    if (closed.has(key)) continue; // stale entry superseded by a cheaper one
    if (key === goalKey) return { found: true, path: rebuild(cameFrom, nodes, goalKey), cost: g.get(goalKey), expanded };
    closed.add(key);
    if (++expanded > maxExpanded) return { found: false, reason: 'limit', expanded };

    const current = nodes.get(key);
    const cq = current.q;
    const cr = current.r;
    const gCurrent = g.get(key);
    for (let i = 0; i < 6; i++) {
      const d = DIRECTIONS[i];
      const nq = cq + d.q;
      const nr = cr + d.r;
      const nk = numKey(nq, nr);
      if (closed.has(nk)) continue;
      probe.q = nq;
      probe.r = nr;
      const step = costOf(probe);
      if (!passable(step)) continue;
      const tentative = gCurrent + step;
      const known = g.get(nk);
      if (known !== undefined && tentative >= known) continue;
      g.set(nk, tentative);
      cameFrom.set(nk, key);
      nodes.set(nk, { q: nq, r: nr });
      const dq = nq - goal.q;
      const dr = nr - goal.r;
      const h = (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2;
      heap.push({ f: tentative + h * minCost, h, seq: seq++, key: nk });
    }
  }
  return { found: false, reason: 'unreachable', expanded };
}

function rebuild(cameFrom, nodes, goalKey) {
  const path = [];
  for (let k = goalKey; k !== undefined; k = cameFrom.get(k)) path.push(nodes.get(k));
  return path.reverse();
}

/** Total entry cost of a path (excluding its first hex); Infinity if any hex is impassable. */
export function pathCost(path, costOf) {
  let total = 0;
  for (let i = 1; i < path.length; i++) {
    const c = costOf(path[i]);
    if (!passable(c)) return Infinity;
    total += c;
  }
  return total;
}

/** Binary min-heap ordered by (f, h, seq). */
class MinHeap {
  constructor() { this.items = []; }
  get size() { return this.items.length; }

  static less(a, b) {
    if (a.f !== b.f) return a.f < b.f;
    if (a.h !== b.h) return a.h < b.h;
    return a.seq < b.seq;
  }

  push(item) {
    const a = this.items;
    a.push(item);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (!MinHeap.less(a[i], a[p])) break;
      [a[i], a[p]] = [a[p], a[i]];
      i = p;
    }
  }

  pop() {
    const a = this.items;
    const top = a[0];
    const last = a.pop();
    if (a.length > 0) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < a.length && MinHeap.less(a[l], a[m])) m = l;
        if (r < a.length && MinHeap.less(a[r], a[m])) m = r;
        if (m === i) break;
        [a[i], a[m]] = [a[m], a[i]];
        i = m;
      }
    }
    return top;
  }
}
