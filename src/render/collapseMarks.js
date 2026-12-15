/**
 * The fall of a place, drawn over its map (systems/collapse.js; the view of
 * it is systems/interior.js `collapseOf`, with what main.js adds: `stages`
 * and `way`). On the sky canvas, which the ambient loop repaints, when
 * motion is allowed; still, on the map's overlay, when it is not.
 *
 * What is about to happen is told by shape first and colour second:
 *
 *  - **about to fall** (stage 0, the hexes that come down on the next step):
 *    the floor is broken right through into plates that sag and shake apart
 *    over black, with heat-pale edges; stones drop on it and dust runs out of
 *    the cracks;
 *  - **next after that** (stage 1): cracks most of the way across, a trickle
 *    of grit;
 *  - **and after that** (stage 2): hairlines;
 *  - **fallen** (rubble now): broken stone in a heap over the rock that
 *    stands there, a lasting haze over it, and, where it has only just come
 *    down, a burst of dust that rolls out over the floor beside it;
 *  - **the way out** (`way`): a lit line along the floor with arrowheads that
 *    run towards the mouth, dark-edged so it reads on any ground. It beats
 *    faster with nothing in hand (`spare`).
 *
 * The same stones fall in the same places each time (by the hex and the
 * clock): nothing here is random, and nothing is kept but when each hex came
 * down. Only hexes the wanderer has seen are given. Returns whether anything
 * is moving.
 *
 * `view`: the frame's (render/gridView.js: flat or tilted).
 */
import { hexToScreen } from './gridView.js';
import { hexPolygon } from './tiltView.js';
import { hexCorners, hexKey } from '../world/hex.js';
import { hashInts, toUnit } from '../core/rng.js';

/** How long a hex's burst of dust lasts after it falls, in ms. */
export const DUST_MS = 1700;
/** How long one stone takes to come down, and how often one falls on a hex about to go (ms). */
const STONE = Object.freeze({ fall: 520, every: 1500 });

/** The dust and the fallen stone: pale in a half-lit ruin, and dull in a cave, where there is only the lantern to show them. */
const DUSTS = Object.freeze({ ruin: '168, 152, 130', cave: '92, 84, 76' });
const STONE_LIGHT = Object.freeze({ ruin: 0.9, cave: 0.52 });
let dust = DUSTS.ruin;
let stoneLight = STONE_LIGHT.ruin;
const DARK = '12, 9, 8';
const EDGE = '255, 214, 168';
const LINE = '226, 244, 250';

const rgba = (c, a) => `rgba(${c}, ${Math.max(0, Math.min(1, a)).toFixed(3)})`;
const unit = (...n) => toUnit(hashInts(...n));

/** When each hex was first drawn fallen (for its dust): by the place's key, then the hex's. */
let fellAtKey = null;
const fellAt = new Map();

/** The six corners of `h` on screen, at `scale` of its size, in either view. */
function cornersOf(view, h, scale = 1) {
  if (view.kind === 'tilt' && view.heightAt) return hexPolygon(view, h, view.heightAt(h), scale);
  const p = hexToScreen(view, h);
  return hexCorners(p.x, p.y, view.size * scale);
}

function trace(ctx, pts, dx = 0, dy = 0) {
  ctx.beginPath();
  ctx.moveTo(pts[0].x + dx, pts[0].y + dy);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x + dx, pts[i].y + dy);
  ctx.closePath();
}

const middleOf = (c) => ({ x: c.reduce((s, p) => s + p.x, 0) / c.length, y: c.reduce((s, p) => s + p.y, 0) / c.length });
const mix = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

/** A point inside the hex, `u` (0…1) of the way from its middle to the middle of side `k`. */
function inside(c, mid, k, u) {
  return mix(mid, mix(c[k % 6], c[(k + 1) % 6], 0.5), u);
}

/** A soft round of dust or light. */
function puff(ctx, x, y, r, colour, alpha, sy = 1) {
  if (r <= 0 || alpha <= 0.004) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, sy);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
  g.addColorStop(0, rgba(colour, alpha));
  g.addColorStop(0.5, rgba(colour, alpha * 0.5));
  g.addColorStop(1, rgba(colour, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** A rough stone: a dark body with a lit top, `r` wide, turned by `a`. */
function stone(ctx, x, y, r, seed, a = 0, alpha = 1) {
  const pts = [];
  for (let k = 0; k < 6; k++) {
    const t = a + (k / 6) * Math.PI * 2 + (unit(seed, 3, k) - 0.5) * 0.7;
    const rr = r * (0.72 + 0.45 * unit(seed, 4, k));
    pts.push({ x: x + Math.cos(t) * rr, y: y + Math.sin(t) * rr * 0.78 });
  }
  const tone = 70 + Math.floor(34 * unit(seed, 5));
  trace(ctx, pts);
  const lit = (...c) => c.map((v) => Math.round(v * stoneLight)).join(', ');
  ctx.fillStyle = rgba(lit(tone, tone - 7, tone - 15), alpha);
  ctx.fill();
  ctx.strokeStyle = rgba(DARK, 0.7 * alpha);
  ctx.lineWidth = Math.max(0.8, r * 0.14);
  ctx.stroke();
  // Its top, in the light.
  const c = middleOf(pts);
  trace(ctx, pts.map((p) => ({ x: c.x + (p.x - c.x) * 0.58 - r * 0.08, y: c.y + (p.y - c.y) * 0.5 - r * 0.24 })));
  ctx.fillStyle = rgba(lit(tone + 62, tone + 50, tone + 34), 0.85 * alpha);
  ctx.fill();
}

/** A crack from the middle to corner `k`, as points; `reach` of the way. Wanders by the hex, the same each time. */
function crack(c, mid, h, k, reach, size) {
  const end = c[k % 6];
  const pts = [mid];
  for (let s = 1; s <= 4; s++) {
    const f = (s / 4) * reach;
    const off = s === 4 && reach >= 1 ? 0 : (unit(h.q * 977 + h.r, k, s, 0xc7ac) - 0.5) * size * 0.17;
    const dx = end.x - mid.x;
    const dy = end.y - mid.y;
    const len = Math.hypot(dx, dy) || 1;
    pts.push({ x: mid.x + dx * f - (dy / len) * off, y: mid.y + dy * f + (dx / len) * off * 0.6 });
  }
  return pts;
}

function line(ctx, pts, dx = 0, dy = 0) {
  ctx.beginPath();
  ctx.moveTo(pts[0].x + dx, pts[0].y + dy);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x + dx, pts[i].y + dy);
  ctx.stroke();
}

/** Where a hex's cracks meet: a little off its middle, by the hex. */
function hubOf(c, h, size) {
  const m = middleOf(c);
  return { x: m.x + (unit(h.q, h.r, 91) - 0.5) * size * 0.3, y: m.y + (unit(h.q, h.r, 92) - 0.5) * size * 0.16 };
}

function drawRubble(ctx, view, h, now, motion) {
  const size = view.size;
  const key = hexKey(h);
  if (!fellAt.has(key)) fellAt.set(key, now);
  const age = motion ? now - fellAt.get(key) : Infinity;
  const c = cornersOf(view, h, 0.96);
  const mid = middleOf(c);
  trace(ctx, c);
  ctx.fillStyle = 'rgba(16, 13, 12, 0.5)';
  ctx.fill();
  // A heap: stones round the edge first, larger ones on top in the middle, the far ones behind the near.
  const heap = [];
  for (let i = 0; i < 11; i++) {
    const seed = hashInts(h.q * 131 + h.r, i, 0x7b1e);
    const core = i >= 7;
    const p = inside(c, mid, seed % 6, core ? 0.32 * unit(seed, 1) : 0.45 + 0.42 * unit(seed, 1));
    heap.push({ x: p.x, y: p.y - (core ? size * (0.1 + 0.12 * unit(seed, 6)) : 0), r: size * (core ? 0.15 + 0.07 * unit(seed, 2) : 0.08 + 0.07 * unit(seed, 2)), seed, base: p.y });
  }
  heap.sort((a, b) => a.base - b.base);
  // (Just down: the stones land one after another, from above.)
  for (const s of heap) {
    const t = Number.isFinite(age) ? Math.min(1, Math.max(0, (age - 160 * unit(s.seed, 8)) / 260)) : 1;
    if (t <= 0) continue;
    stone(ctx, s.x, s.y - (1 - t * t) * size * 1.6, s.r, s.seed, unit(s.seed, 7) * 3, t);
  }
  return age;
}

/** The dust of a fall: a burst that rolls out and up, and a haze that stays over the rubble. */
function drawDust(ctx, view, h, age, now, motion) {
  const size = view.size;
  const m = middleOf(cornersOf(view, h));
  const drift = motion ? Math.sin(now / 1900 + h.q * 1.7 + h.r) * size * 0.1 : 0;
  puff(ctx, m.x + drift, m.y - size * 0.25, size * 1.05, dust, 0.17, 0.62);
  if (!(age >= 0 && age < DUST_MS)) return false;
  const t = age / DUST_MS;
  const out = 1 - (1 - t) ** 3;
  for (let i = 0; i < 9; i++) {
    const seed = hashInts(h.q, h.r, 0xd057 + i);
    const a = (i / 9) * Math.PI * 2 + unit(seed) * 0.8;
    const d = size * (0.25 + 1.05 * out) * (0.7 + 0.5 * unit(seed, 1));
    const x = m.x + Math.cos(a) * d;
    const y = m.y + Math.sin(a) * d * 0.5 - size * 0.55 * t * unit(seed, 2);
    puff(ctx, x, y, size * (0.3 + 0.55 * out) * (0.7 + 0.5 * unit(seed, 3)), dust, 0.5 * (1 - t) ** 1.6, 0.8);
  }
  puff(ctx, m.x, m.y - size * (0.3 + 0.7 * t), size * (0.6 + 0.8 * out), dust, 0.55 * (1 - t) ** 2);
  return true;
}

/** Stage 0: the hex broken right through, its plates sunk into the dark by different depths, and shaking. */
function drawBreaking(ctx, view, h, now, motion, close) {
  const size = view.size;
  const c = cornersOf(view, h, 0.97);
  const hub = hubOf(c, h, size);
  const shake = motion ? (close ? 1 : 0.5) : 0;
  const ks = [0, 1, 2, 3, 4, 5].filter((k) => k % 2 === (hashInts(h.q, h.r, 5) & 1) || unit(h.q, h.r, k, 6) > 0.62);
  const rays = ks.map((k) => crack(c, hub, h, k, 1, size));
  for (let i = 0; i < ks.length; i++) {
    const a = ks[i];
    const b = ks[(i + 1) % ks.length];
    const rim = [];
    for (let k = (a + 1) % 6; k !== b; k = (k + 1) % 6) rim.push(c[k]);
    const plate = [...rays[i], ...rim, ...[...rays[(i + 1) % ks.length]].reverse()];
    const seed = hashInts(h.q * 31 + h.r, i, 0x51a7);
    const w = motion ? Math.sin(now / (62 + 30 * unit(seed)) + i * 2.1) : 0;
    // (The floor itself shows through: what is drawn is how far each plate has dropped out of the light.)
    trace(ctx, plate);
    ctx.fillStyle = rgba(DARK, 0.2 + 0.46 * unit(seed, 1) + 0.07 * w * shake);
    ctx.fill();
  }
  // The gaps between them: black, as wide as a hand, and lit along the near lip; they work open and shut.
  const open = size * (0.085 + (motion ? 0.022 * Math.sin(now / 90 + h.q * 2 + h.r) * shake : 0));
  ctx.strokeStyle = rgba(DARK, 0.96);
  // (Its edge has broken too, raggedly, and not all the way round: an even outline would read as a frame.)
  for (let k = 0; k < 6; k++) {
    const seed = hashInts(h.q, h.r, k, 0x2c1b);
    if (unit(seed) < 0.3) continue;
    const a = c[k];
    const b = c[(k + 1) % 6];
    const m1 = mix(mix(a, b, 0.3), hub, 0.05 + 0.09 * unit(seed, 1));
    const m2 = mix(mix(a, b, 0.68), hub, 0.02 + 0.08 * unit(seed, 2));
    ctx.lineWidth = open * (0.35 + 0.4 * unit(seed, 3));
    line(ctx, [a, m1, m2, b]);
  }
  for (const ray of rays) {
    for (let s = 1; s < ray.length; s++) {
      // (Widest at the middle, where it broke.)
      ctx.lineWidth = open * (1.55 - 0.2 * s);
      line(ctx, [ray[s - 1], ray[s]]);
    }
  }
  ctx.strokeStyle = rgba(EDGE, 0.5);
  ctx.lineWidth = Math.max(0.8, size * 0.014);
  for (const ray of rays) line(ctx, ray, 0, open * 0.62);
}

/** Stages 1 and 2: cracks that have not met the edges yet. */
function drawCracks(ctx, view, h, stage) {
  const size = view.size;
  const c = cornersOf(view, h, 0.97);
  const hub = hubOf(c, h, size);
  const n = stage === 1 ? 4 : 2;
  const from = hashInts(h.q, h.r, 5) % 6;
  for (let i = 0; i < n; i++) {
    const pts = crack(c, hub, h, (from + i * (stage === 1 ? 1 : 3) + (i > 1 ? 1 : 0)) % 6, stage === 1 ? 0.82 : 0.5, size);
    // (Widest where it starts, and gone to nothing at its end, with a split off its side.)
    const wide = size * (stage === 1 ? 0.075 : 0.042);
    ctx.strokeStyle = rgba(DARK, stage === 1 ? 0.88 : 0.66);
    for (let s = 1; s < pts.length; s++) {
      ctx.lineWidth = Math.max(0.8, wide * (1.2 - 0.25 * s));
      line(ctx, [pts[s - 1], pts[s]]);
    }
    if (stage === 1) line(ctx, [pts[2], mix(pts[2], c[(from + i + 2) % 6], 0.26)]);
    ctx.lineWidth = Math.max(0.7, size * 0.013);
    ctx.strokeStyle = rgba(EDGE, stage === 1 ? 0.36 : 0.2);
    line(ctx, pts, 0, size * (stage === 1 ? 0.032 : 0.018));
  }
}

/** Stones coming down on a hex about to go, each with its shadow closing under it; and grit on the one after. */
function drawStones(ctx, view, h, stage, now, close) {
  const size = view.size;
  const c = cornersOf(view, h);
  const mid = middleOf(c);
  const every = STONE.every * (stage === 0 ? (close ? 0.6 : 1) : 2.2);
  const n = stage === 0 ? 2 : 1;
  for (let i = 0; i < n; i++) {
    const clock = now + (hashInts(h.q, h.r, i, 0x57) % 10000) + i * every * 0.5;
    const turn = Math.floor(clock / every);
    const ms = clock - turn * every;
    const seed = hashInts(h.q * 53 + h.r, turn, i);
    const at = inside(c, mid, seed % 6, 0.8 * unit(seed, 1));
    const r = size * (stage === 0 ? 0.07 + 0.08 * unit(seed, 2) : 0.03 + 0.02 * unit(seed, 2));
    if (ms < STONE.fall) {
      const t = ms / STONE.fall;
      const up = (1 - t * t) * size * 2.6;
      ctx.fillStyle = rgba('0, 0, 0', 0.42 * t);
      ctx.beginPath();
      ctx.ellipse(at.x, at.y, r * (2 - t), r * (2 - t) * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();
      // Its streak, then the stone.
      ctx.strokeStyle = rgba(dust, 0.3 * t);
      ctx.lineWidth = Math.max(1, r * 0.7);
      line(ctx, [{ x: at.x, y: at.y - up - size * 0.5 * t }, { x: at.x, y: at.y - up }]);
      stone(ctx, at.x, at.y - up, r, seed, t * 5, Math.min(1, t * 4));
    } else {
      const t = (ms - STONE.fall) / (every - STONE.fall);
      stone(ctx, at.x + size * 0.05, at.y, r, seed, 5, Math.min(1, (1 - t) * 3));
      if (t < 0.5) puff(ctx, at.x, at.y - size * 0.1 * t, size * (0.12 + 0.6 * t), dust, 0.5 * (1 - t * 2), 0.7);
    }
  }
}

/** The way out along the floor: a dark-edged line of light, with arrowheads that run to the mouth. */
function drawWay(ctx, view, way, now, motion, spare) {
  if (way.length < 2) return;
  const size = view.size;
  const pts = way.map((h) => hexToScreen(view, h));
  // Rounded through the middles of the steps, from just past the wanderer's feet.
  const path = [mix(pts[0], pts[1], 0.42)];
  for (let i = 1; i < pts.length - 1; i++) {
    const a = mix(pts[i - 1], pts[i], i === 1 ? 0.6 : 0.5);
    const b = mix(pts[i], pts[i + 1], 0.5);
    for (let k = 0; k <= 4; k++) path.push(mix(mix(a, pts[i], k / 4), mix(pts[i], b, k / 4), k / 4));
  }
  path.push(pts[pts.length - 1]);
  const tight = spare !== null && spare <= 1;
  const beat = motion ? 0.5 + 0.5 * Math.sin((now / 1000) * Math.PI * 2 * (tight ? 1.9 : 0.9)) : 0.6;
  ctx.strokeStyle = 'rgba(6, 9, 12, 0.4)';
  ctx.lineWidth = Math.max(5, size * 0.2);
  line(ctx, path);
  ctx.strokeStyle = rgba(LINE, 0.16 + 0.2 * beat);
  ctx.lineWidth = Math.max(2, size * 0.1);
  line(ctx, path);
  // The arrowheads, evenly along it.
  const len = [0];
  for (let i = 1; i < path.length; i++) len.push(len[i - 1] + Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y));
  const total = len[len.length - 1];
  const gap = size * 0.86;
  const run = motion ? ((now / 1000) * (tight ? 1.5 : 0.85) * gap) % gap : gap * 0.5;
  const w = Math.max(5, size * 0.2);
  for (let d = run; d < total - size * 0.12; d += gap) {
    let i = 1;
    while (i < len.length - 1 && len[i] < d) i++;
    const p = mix(path[i - 1], path[i], (d - len[i - 1]) / Math.max(1e-6, len[i] - len[i - 1]));
    const a = Math.atan2((path[i].y - path[i - 1].y) / 0.6, path[i].x - path[i - 1].x);
    const fade = Math.min(1, d / (gap * 0.5), (total - d) / (gap * 0.5));
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(1, 0.6); // (it lies on the floor)
    ctx.rotate(a);
    ctx.beginPath();
    ctx.moveTo(w, 0);
    ctx.lineTo(-w * 0.8, -w * 1.1);
    ctx.lineTo(-w * 0.25, 0);
    ctx.lineTo(-w * 0.8, w * 1.1);
    ctx.closePath();
    ctx.fillStyle = rgba(LINE, 0.96 * fade);
    ctx.strokeStyle = `rgba(6, 9, 12, ${(0.75 * fade).toFixed(3)})`;
    ctx.lineWidth = Math.max(1.5, size * 0.035);
    ctx.stroke();
    ctx.fill();
    ctx.restore();
  }
}

/** Wipe what has been drawn here softly off the wanderer, who stands in the terrain under this canvas: they are never lost in the dust. */
function clearFigure(ctx, view, { from, to = from, k = 1 }) {
  const size = view.size;
  const p = mix(hexToScreen(view, from), hexToScreen(view, to), k);
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  ctx.translate(p.x, p.y - size * 0.5);
  ctx.scale(0.56, 1);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, size * 1.15);
  g.addColorStop(0, 'rgba(0, 0, 0, 0.96)');
  g.addColorStop(0.6, 'rgba(0, 0, 0, 0.88)');
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(-size * 1.15, -size * 1.15, size * 2.3, size * 2.3);
  ctx.restore();
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {object} view
 * @param {{ fallen: Array<{q:number,r:number}>, next: Array<{q:number,r:number}>, wait: number, falling: boolean, spare?: number | null,
 *   stages?: Array<{ h: {q:number,r:number}, stage: number }>, way?: Array<{q:number,r:number}> }} fall
 *   `stages`: the standing floor by how many falls off it is (0 the next); from `next` alone when not given
 * @param {{ now?: number, motion?: boolean, place?: string, figure?: { from: {q:number,r:number}, to?: {q:number,r:number}, k?: number } | null }} [opts]
 *   `figure`: where the wanderer is (between two hexes as they walk), when they are drawn on another canvas under this one
 * @returns {boolean} something is still moving
 */
export function drawCollapseMarks(ctx, view, fall, { now = 0, motion = true, place = '', figure = null } = {}) {
  if (!fall || view.size < 6) return false;
  dust = DUSTS[fall.kind] ?? DUSTS.ruin;
  stoneLight = STONE_LIGHT[fall.kind] ?? STONE_LIGHT.ruin;
  // A place first drawn (come into, or loaded mid-fall) shows what had fallen already settled: only what falls while it is watched bursts.
  if (fellAtKey !== place) {
    fellAtKey = place;
    fellAt.clear();
    for (const h of fall.fallen) fellAt.set(hexKey(h), -Infinity);
  }
  const spare = fall.spare ?? null;
  const close = fall.wait === 0 && spare !== null && spare <= 1;
  // Far rows first, so near stones stand over them.
  const byRow = (list, of = (x) => x) => list.map((x) => ({ x, y: hexToScreen(view, of(x)).y })).sort((a, b) => a.y - b.y).map((o) => o.x);
  const stages = byRow(fall.stages ?? fall.next.map((h) => ({ h, stage: 0 })), (x) => x.h);
  const fallen = byRow(fall.fallen);
  let moving = motion && stages.length > 0;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const { h, stage } of stages) {
    // (While the first ring still waits, nothing has broken through yet: each is a stage behind.)
    const shown = fall.wait > 0 ? stage + 1 : stage;
    if (shown === 0) drawBreaking(ctx, view, h, now, motion, close);
    else if (shown <= 2) drawCracks(ctx, view, h, shown);
  }
  if (fall.way?.length) drawWay(ctx, view, fall.way, now, motion, spare);
  const ages = fallen.map((h) => drawRubble(ctx, view, h, now, motion));
  if (motion) for (const { h, stage } of stages) if (stage <= 1) drawStones(ctx, view, h, stage, now, close);
  fallen.forEach((h, i) => { if (drawDust(ctx, view, h, ages[i], now, motion)) moving = true; });
  if (figure) clearFigure(ctx, view, figure);
  ctx.restore();
  return moving;
}
