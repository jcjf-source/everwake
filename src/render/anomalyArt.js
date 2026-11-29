/**
 * Anomaly fields on the map (W11; systems/anomalies.js): the hexes the
 * player knows are field ground, tinted by kind with a small mark of its
 * rule, and the shimmer of a field not yet understood, around its heart.
 * Works on the flat and the tilted view alike (positions from gridView.js
 * hexToScreen; on the tilted view the marks are squashed to lie on the
 * ground).
 */
import { hexToScreen } from './gridView.js';
import { ANOMALIES } from '../data/anomalies.js';
import { DIRECTIONS, hexToPixel } from '../world/hex.js';

/** Below this on-screen hex size, only the tint is drawn. */
const MARK_MIN_SIZE = 14;

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {object} view a GridView or TiltView
 * @param {{ known: Array<{ at: {q:number,r:number}, kind: string, dir: number }>, shimmers: Array<{ at: {q:number,r:number} }> }} anomalies
 */
export function drawAnomalies(ctx, view, anomalies) {
  const s = view.size;
  if (s < 4 || !anomalies) return;
  const flat = view.kind === 'tilt' ? 0.62 : 1;
  ctx.save();
  // Known field ground: a tinted pool and, close up, the mark of its rule.
  for (const { at, kind, dir } of anomalies.known) {
    const c = hexToScreen(view, at);
    const tint = ANOMALIES[kind]?.tint ?? 'rgb(200,200,220)';
    ctx.beginPath();
    ctx.ellipse(c.x, c.y, s * 0.74, s * 0.74 * flat, 0, 0, Math.PI * 2);
    ctx.globalAlpha = 0.26;
    ctx.fillStyle = tint;
    ctx.fill();
    ctx.globalAlpha = 0.8;
    ctx.lineWidth = Math.max(1, s * 0.05);
    ctx.setLineDash([Math.max(2, s * 0.14), Math.max(2, s * 0.1)]);
    ctx.strokeStyle = tint;
    ctx.stroke();
    ctx.setLineDash([]);
    if (s >= MARK_MIN_SIZE) mark(ctx, c, s, kind, dir, flat, tint);
  }
  // A shimmer: rings of light around the heart, no exact hexes.
  for (const { at } of anomalies.shimmers) {
    const c = hexToScreen(view, at);
    ctx.globalAlpha = 1;
    for (let i = 0; i < 3; i++) {
      const r = s * (0.9 + i * 0.45);
      ctx.beginPath();
      ctx.ellipse(c.x, c.y, r, r * flat, 0, 0, Math.PI * 2);
      ctx.lineWidth = Math.max(1, s * 0.05);
      ctx.strokeStyle = ['rgba(200,220,255,0.45)', 'rgba(226,200,255,0.3)', 'rgba(200,255,236,0.18)'][i];
      ctx.setLineDash([Math.max(2, s * 0.2), Math.max(3, s * 0.3)]);
      ctx.lineDashOffset = i * s * 0.17;
      ctx.stroke();
    }
    ctx.setLineDash([]);
    // A few sparkles.
    ctx.fillStyle = 'rgba(240,246,255,0.85)';
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.4;
      const x = c.x + Math.cos(a) * s * 1.1;
      const y = c.y + Math.sin(a) * s * 1.1 * flat;
      const k = Math.max(1.5, s * 0.07);
      ctx.beginPath();
      ctx.moveTo(x, y - k * 2); ctx.lineTo(x + k * 0.5, y); ctx.lineTo(x, y + k * 2); ctx.lineTo(x - k * 0.5, y); ctx.closePath();
      ctx.moveTo(x - k * 2, y); ctx.lineTo(x, y + k * 0.5); ctx.lineTo(x + k * 2, y); ctx.lineTo(x, y - k * 0.5); ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();
}

/** The mark of a kind's rule: Drift an arrow along its current, Stillwater level lines, Hollow Light rays, Mirefog wisps. */
function mark(ctx, c, s, kind, dir, flat, tint) {
  const u = s * 0.3;
  ctx.globalAlpha = 0.95;
  ctx.lineWidth = Math.max(1.2, s * 0.06);
  ctx.lineCap = 'round';
  ctx.strokeStyle = tint;
  ctx.beginPath();
  if (kind === 'drift') {
    const d = hexToPixel(DIRECTIONS[dir], 1);
    const len = Math.hypot(d.x, d.y) || 1;
    const dx = (d.x / len) * u;
    const dy = (d.y / len) * u * flat;
    ctx.moveTo(c.x - dx, c.y - dy); ctx.lineTo(c.x + dx, c.y + dy);
    ctx.moveTo(c.x + dx, c.y + dy); ctx.lineTo(c.x + dx * 0.3 - dy * 0.6, c.y + dy * 0.3 + dx * 0.6);
    ctx.moveTo(c.x + dx, c.y + dy); ctx.lineTo(c.x + dx * 0.3 + dy * 0.6, c.y + dy * 0.3 - dx * 0.6);
  } else if (kind === 'stillwater') {
    for (const k of [-0.4, 0, 0.4]) { ctx.moveTo(c.x - u, c.y + k * u * flat); ctx.lineTo(c.x + u, c.y + k * u * flat); }
  } else if (kind === 'hollowLight') {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      ctx.moveTo(c.x + Math.cos(a) * u * 0.35, c.y + Math.sin(a) * u * 0.35 * flat);
      ctx.lineTo(c.x + Math.cos(a) * u, c.y + Math.sin(a) * u * flat);
    }
  } else {
    for (const k of [-0.35, 0.35]) {
      ctx.moveTo(c.x - u, c.y + k * u * flat);
      ctx.quadraticCurveTo(c.x - u * 0.5, c.y + (k - 0.3) * u * flat, c.x, c.y + k * u * flat);
      ctx.quadraticCurveTo(c.x + u * 0.5, c.y + (k + 0.3) * u * flat, c.x + u, c.y + k * u * flat);
    }
  }
  ctx.stroke();
}
