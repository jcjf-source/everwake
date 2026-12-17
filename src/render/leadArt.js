/**
 * Leads and remains on the map (W12; systems/leads.js): each open lead's
 * search circle (a dashed ring over the land it covers, drawn over the fog
 * too, since a lead points at land not yet walked), its site once
 * revealed, and every hex with unrecovered remains. The rings flatten
 * to lie on tilted ground. In 3D the light follows the projected grave
 * as the camera turns.
 */
import { hexEquals, hexKey } from '../world/hex.js';
import { FOG } from '../world/mapMemory.js';
import { hexToScreen } from './gridView.js';
import { drawSoftDisc, softGradient } from './softDisc.js';

const INK = 'rgba(246, 222, 160, 0.9)';
const INK_SOFT = 'rgba(246, 222, 160, 0.14)';
/** Front left keeps the way through the middle of the hex clear. */
export const GRAVE_OFFSET = Object.freeze({ x: -0.39, z: 0.31 });

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {object} view a GridView or TiltView
 * @param {{ circles: Array<{ centre: {q:number,r:number}, radius: number, site: {q:number,r:number} | null }>, remains: Array<{q:number,r:number}> }} leads
 */
export function drawLeads(ctx, view, leads) {
  const s = view.size;
  if (s < 3 || !leads) return;
  const flat = view.kind === 'tilt' ? 0.62 : 1;
  ctx.save();
  for (const { centre, radius, site } of leads.circles) {
    const c = hexToScreen(view, centre);
    // A hex ring of radius n spans about (n + 0.5) hex widths (√3 · size) from the centre.
    const r = (radius + 0.5) * Math.sqrt(3) * s;
    ctx.beginPath();
    ctx.ellipse(c.x, c.y, r, r * flat, 0, 0, Math.PI * 2);
    ctx.fillStyle = INK_SOFT;
    ctx.fill();
    ctx.lineWidth = Math.max(1.5, s * 0.08);
    ctx.setLineDash([Math.max(3, s * 0.35), Math.max(3, s * 0.25)]);
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.setLineDash([]);
    if (site) pageMark(ctx, hexToScreen(view, site), s, flat);
    else if (s >= 8) {
      // A question mark at the centre: somewhere in here.
      ctx.fillStyle = INK;
      ctx.font = `700 ${Math.round(s * 0.9)}px "Crimson Text", Georgia, serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('?', c.x, c.y);
    }
  }
  ctx.restore();
}

/** A folded page standing on the site. */
function pageMark(ctx, c, s, flat) {
  const w = s * 0.5;
  const h = s * 0.62;
  ctx.beginPath();
  ctx.ellipse(c.x, c.y, s * 0.6, s * 0.6 * flat, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(30, 24, 14, 0.45)';
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(c.x - w / 2, c.y - h);
  ctx.lineTo(c.x + w / 2 - w * 0.3, c.y - h);
  ctx.lineTo(c.x + w / 2, c.y - h + w * 0.3);
  ctx.lineTo(c.x + w / 2, c.y);
  ctx.lineTo(c.x - w / 2, c.y);
  ctx.closePath();
  ctx.fillStyle = 'rgb(240, 228, 196)';
  ctx.strokeStyle = 'rgb(92, 70, 40)';
  ctx.lineWidth = Math.max(1, s * 0.05);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  for (let i = 1; i <= 3; i++) {
    const y = c.y - h + (h * i) / 4.2 + w * 0.15;
    ctx.moveTo(c.x - w * 0.3, y);
    ctx.lineTo(c.x + w * 0.3, y);
  }
  ctx.stroke();
}

/** One grave per recovery action, even when several expeditions fell here.
 * The atlas already has its own labelled skull pin. */
export function drawRemains(ctx, frame, graveFoot = null) {
  const { view, leads, player, width, height, fog } = frame;
  if (!leads?.remains?.length || frame.overview || frame.inside) return;
  const seen = new Set();
  const flat = view.squash ?? 1;
  for (const at of leads.remains) {
    const key = hexKey(at);
    if (seen.has(key) || fog?.stateAt(at) === FOG.UNKNOWN) continue;
    seen.add(key);
    const here = player && hexEquals(player, at);
    const c = graveFoot ? graveFoot(view, at) : hexToScreen(view, at);
    const s = view.size * (c.s ?? 1);
    if (c.x < -s || c.x > width + s || c.y < -s || c.y > height + s * 3) continue;
    ctx.save();
    ctx.translate(c.x, c.y);
    if (!graveFoot) ctx.translate(GRAVE_OFFSET.x * s, GRAVE_OFFSET.z * s * flat);
    ctx.lineJoin = 'round';
    // The near rim glows below the stones. Leave the back open, behind the model.
    const r = Math.max(7, s * 0.46);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.ellipse(0, 0, r, r * flat, 0, -0.35, Math.PI + 0.35);
    ctx.lineWidth = Math.max(2.5, s * 0.068);
    ctx.strokeStyle = 'rgba(44, 15, 20, 0.78)';
    ctx.stroke();
    ctx.lineWidth = Math.max(1.25, s * 0.034);
    ctx.strokeStyle = '#ff9977';
    ctx.stroke();
    graveLight(ctx, s, here);
    if (!graveFoot) graveIcon(ctx, s);
    ctx.restore();
  }
}

/** A narrow shaft of ember light with a notched arrow distinct from the
 * wanderer's gold pennant. Lift it clear of the pennant on the same hex. */
function graveLight(ctx, s, here) {
  const h = Math.max(30, s * (here ? 2.08 : 1.52));
  const w = Math.max(6, Math.min(12, s * 0.23));
  const glow = softGradient(ctx, 'rgba(255, 108, 66, 0.63)', 'rgba(255, 74, 37, 0)');
  drawSoftDisc(ctx, glow, 0, -h * 0.79, w * 1.55, h * 0.47);
  const foot = s * 0.75;
  const ray = ctx.createLinearGradient(0, -foot, 0, -h);
  ray.addColorStop(0, 'rgba(255, 111, 56, 0)');
  ray.addColorStop(0.24, 'rgba(255, 149, 80, 0.36)');
  ray.addColorStop(0.5, 'rgba(255, 219, 149, 0.88)');
  ray.addColorStop(1, 'rgba(255, 135, 84, 0.15)');
  ctx.fillStyle = ray;
  ctx.beginPath();
  ctx.moveTo(-w * 0.5, -foot);
  ctx.lineTo(-w * 0.10, -h);
  ctx.lineTo(w * 0.10, -h);
  ctx.lineTo(w * 0.5, -foot);
  ctx.fill();
  for (const [x, y] of [[-0.65, 0.64], [0.6, 0.79], [-0.4, 0.87]]) {
    ctx.beginPath();
    ctx.ellipse(x * w, -y * h, w * 0.09, w * 0.17, 0, 0, 2 * Math.PI);
    ctx.fillStyle = '#ffdc9d';
    ctx.fill();
  }
  ctx.beginPath();
  ctx.moveTo(0, -h);
  ctx.lineTo(-w, -h - w);
  ctx.lineTo(-w, -h - w * 1.65);
  ctx.lineTo(0, -h - w * 1.03);
  ctx.lineTo(w, -h - w * 1.65);
  ctx.lineTo(w, -h - w);
  ctx.closePath();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#260f15';
  ctx.stroke();
  ctx.fillStyle = '#ff7251';
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-w, -h - w * 1.65);
  ctx.lineTo(0, -h - w * 1.03);
  ctx.lineTo(w, -h - w * 1.65);
  ctx.strokeStyle = '#ffe8b8';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

/** The same sword and stones in ink, on maps without models. */
function graveIcon(ctx, s) {
  ctx.scale(s, s);
  ctx.beginPath();
  ctx.moveTo(0, -0.92);
  ctx.lineTo(0, -0.16);
  ctx.moveTo(-0.23, -0.69);
  ctx.lineTo(0.23, -0.69);
  ctx.lineCap = 'round';
  ctx.lineWidth = 0.16;
  ctx.strokeStyle = '#261b1d';
  ctx.stroke();
  ctx.lineWidth = 0.075;
  ctx.strokeStyle = '#ffdfac';
  ctx.stroke();
  for (const [x, y, r] of [[-0.15, -0.03, 0.19], [0.14, -0.03, 0.18], [0, -0.21, 0.2]]) {
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * 0.68, 0, 0, 2 * Math.PI);
    ctx.fillStyle = '#c5ab8d';
    ctx.strokeStyle = '#332928';
    ctx.lineWidth = 0.04;
    ctx.fill();
    ctx.stroke();
  }
}
