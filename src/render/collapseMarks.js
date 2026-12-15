/**
 * The fall of a place, drawn over its map (systems/collapse.js; the view of
 * it is systems/interior.js `collapseOf`): on the map's overlay canvas,
 * after the inside's own marks (render/interiorMarks.js).
 *
 *  - **cracking** (the hexes that come down next): an ember glow that
 *    pulses, and dark cracks across the hex, so the front can be read
 *    before it moves;
 *  - **fallen** (rubble now): a scatter of broken stone over the rock that
 *    stands there now, and a puff of dust where it has only just come down.
 *
 * With reduced motion the glow is steady and no dust rises. Only hexes the
 * wanderer has seen are marked (`seen`). Returns whether anything is still
 * moving (so the caller keeps repainting).
 *
 * `view`: the frame's (render/gridView.js: flat or tilted).
 */
import { hexToScreen } from './gridView.js';
import { hexPolygon } from './tiltView.js';
import { hexCorners, hexKey } from '../world/hex.js';
import { hashInts, toUnit } from '../core/rng.js';

/** How long a hex's dust hangs after it falls, in ms. */
export const DUST_MS = 900;
/** How fast the cracking hexes pulse, in pulses a second. */
const PULSE_HZ = 1.6;

/** When each hex was first drawn fallen (for its dust): by the place's key, then the hex's. */
let fellAtKey = null;
const fellAt = new Map();

/** The six corners of `h` on screen, at `scale` of its size, in either view. */
function cornersOf(view, h, scale = 1) {
  if (view.kind === 'tilt' && view.heightAt) return hexPolygon(view, h, view.heightAt(h), scale);
  const p = hexToScreen(view, h);
  return hexCorners(p.x, p.y, view.size * scale);
}

function trace(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
}

/** A point inside the hex: `u`, `v` in 0…1 blended between its middle and two corners (so it keeps to the hex in either view). */
function inside(c, mid, k, u) {
  const a = c[k % 6];
  const b = c[(k + 1) % 6];
  return { x: mid.x + (a.x - mid.x) * u * 0.5 + (b.x - mid.x) * u * 0.5, y: mid.y + (a.y - mid.y) * u * 0.5 + (b.y - mid.y) * u * 0.5 };
}

const middleOf = (c) => ({ x: c.reduce((s, p) => s + p.x, 0) / c.length, y: c.reduce((s, p) => s + p.y, 0) / c.length });

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {object} view
 * @param {{ fallen: Array<{q:number,r:number}>, next: Array<{q:number,r:number}>, wait: number, falling: boolean }} fall
 * @param {{ now?: number, motion?: boolean, seen?: (h: {q:number,r:number}) => boolean, place?: string }} [opts]
 * @returns {boolean} something is still moving
 */
export function drawCollapseMarks(ctx, view, fall, { now = 0, motion = true, seen = () => true, place = '' } = {}) {
  if (!fall || view.size < 6) return false;
  // A place first drawn (come into, or loaded mid-fall) shows what had fallen already settled: only what falls while it is watched puffs.
  if (fellAtKey !== place) {
    fellAtKey = place;
    fellAt.clear();
    for (const h of fall.fallen) fellAt.set(hexKey(h), -Infinity);
  }
  let moving = false;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Rubble: broken stone over what came down, and fresh dust.
  for (const h of fall.fallen) {
    if (!seen(h)) continue;
    const key = hexKey(h);
    if (!fellAt.has(key)) fellAt.set(key, now);
    const c = cornersOf(view, h, 0.92);
    const mid = middleOf(c);
    trace(ctx, c);
    ctx.fillStyle = 'rgba(28, 24, 22, 0.42)';
    ctx.fill();
    for (let i = 0; i < 6; i++) {
      const seed = hashInts(h.q * 131 + h.r, i, 0x7b1e);
      const p = inside(c, mid, seed % 6, 0.25 + 0.6 * toUnit(hashInts(seed, 1)));
      const r = view.size * (0.07 + 0.07 * toUnit(hashInts(seed, 2)));
      ctx.beginPath();
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2 + toUnit(hashInts(seed, 3, k)) * 0.8;
        const rr = r * (0.7 + 0.5 * toUnit(hashInts(seed, 4, k)));
        const x = p.x + Math.cos(a) * rr;
        const y = p.y + Math.sin(a) * rr * 0.7;
        if (k === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fillStyle = i % 2 ? 'rgba(122, 112, 100, 0.9)' : 'rgba(92, 84, 76, 0.9)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(20, 16, 14, 0.6)';
      ctx.lineWidth = Math.max(1, view.size * 0.02);
      ctx.stroke();
    }
    const age = now - fellAt.get(key);
    if (motion && age >= 0 && age < DUST_MS) {
      moving = true;
      const t = age / DUST_MS;
      // Soft billows that rise, spread and thin out.
      for (let i = 0; i < 5; i++) {
        const seed = hashInts(h.q, h.r, 0xd057 + i);
        const x = mid.x + (toUnit(seed) - 0.5) * view.size * (0.5 + 0.7 * t);
        const y = mid.y - view.size * (0.05 + (0.35 + 0.3 * toUnit(hashInts(seed, 1))) * t);
        const r = view.size * (0.18 + 0.4 * t) * (0.7 + 0.5 * toUnit(hashInts(seed, 2)));
        const a = 0.6 * (1 - t) * (1 - t);
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, `rgba(186, 170, 146, ${a.toFixed(3)})`);
        g.addColorStop(1, 'rgba(186, 170, 146, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Cracking: what falls next. Steadier while the first ring still waits.
  if (fall.next.length) {
    const near = fall.wait === 0;
    const pulse = motion ? 0.5 + 0.5 * Math.sin((now / 1000) * Math.PI * 2 * PULSE_HZ * (near ? 1.5 : 1)) : 0.6;
    if (motion) moving = true;
    for (const h of fall.next) {
      if (!seen(h)) continue;
      const c = cornersOf(view, h, 0.9);
      const mid = middleOf(c);
      trace(ctx, c);
      ctx.fillStyle = `rgba(226, 112, 52, ${((near ? 0.18 : 0.1) + 0.16 * pulse).toFixed(3)})`;
      ctx.fill();
      ctx.lineWidth = Math.max(1.2, view.size * 0.05);
      ctx.strokeStyle = `rgba(240, 150, 80, ${(0.45 + 0.4 * pulse).toFixed(3)})`;
      ctx.stroke();
      // Cracks: three jagged lines from near the middle out towards the corners, by the hex.
      ctx.strokeStyle = 'rgba(24, 14, 10, 0.85)';
      ctx.lineWidth = Math.max(1, view.size * 0.035);
      for (let i = 0; i < 3; i++) {
        const seed = hashInts(h.q * 977 + h.r, i, 0xc7ac);
        const k = (seed % 6);
        const end = c[k];
        ctx.beginPath();
        let x = mid.x + (toUnit(hashInts(seed, 9)) - 0.5) * view.size * 0.2;
        let y = mid.y + (toUnit(hashInts(seed, 10)) - 0.5) * view.size * 0.12;
        ctx.moveTo(x, y);
        for (let s = 1; s <= 3; s++) {
          const f = s / 3;
          const jx = (toUnit(hashInts(seed, 11, s)) - 0.5) * view.size * 0.16 * (1 - f);
          const jy = (toUnit(hashInts(seed, 12, s)) - 0.5) * view.size * 0.1 * (1 - f);
          x = mid.x + (end.x - mid.x) * f * 0.85 + jx;
          y = mid.y + (end.y - mid.y) * f * 0.85 + jy;
          ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    }
  }
  ctx.restore();
  return moving;
}
