/**
 * Leads and remains on the map (W12; systems/leads.js): each open lead's
 * search circle (a dashed ring over the land it covers, drawn over the fog
 * too, since a lead points at land not yet walked), its site once
 * revealed, and the remains of the last defeat. Works on the flat and the
 * tilted view alike (positions from gridView.js hexToScreen; on the
 * tilted view the rings are squashed to lie on the ground).
 */
import { hexToScreen } from './gridView.js';

const INK = 'rgba(246, 222, 160, 0.9)';
const INK_SOFT = 'rgba(246, 222, 160, 0.14)';
const REMAINS = 'rgba(232, 132, 112, 0.95)';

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
  for (const at of leads.remains ?? []) remainsMark(ctx, hexToScreen(view, at), s, flat);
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

/** A cairn with a red mark: where you fell. */
function remainsMark(ctx, c, s, flat) {
  ctx.beginPath();
  ctx.ellipse(c.x, c.y, s * 0.7, s * 0.7 * flat, 0, 0, Math.PI * 2);
  ctx.lineWidth = Math.max(1.5, s * 0.08);
  ctx.strokeStyle = REMAINS;
  ctx.stroke();
  const stones = [[0, 0, 0.32], [-0.22, -0.28, 0.24], [0.2, -0.3, 0.22], [0, -0.55, 0.18]];
  for (const [dx, dy, r] of stones) {
    ctx.beginPath();
    ctx.ellipse(c.x + dx * s, c.y + dy * s, r * s, r * s * 0.8, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgb(150, 144, 132)';
    ctx.strokeStyle = 'rgb(60, 54, 48)';
    ctx.lineWidth = Math.max(1, s * 0.04);
    ctx.fill();
    ctx.stroke();
  }
  ctx.beginPath();
  const x = c.x;
  const y = c.y - s * 0.9;
  const k = s * 0.14;
  ctx.moveTo(x - k, y - k); ctx.lineTo(x + k, y + k);
  ctx.moveTo(x + k, y - k); ctx.lineTo(x - k, y + k);
  ctx.strokeStyle = REMAINS;
  ctx.lineWidth = Math.max(1.5, s * 0.07);
  ctx.stroke();
}
