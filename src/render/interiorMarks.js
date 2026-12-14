/**
 * Marks over the inside of a cave or a ruin (systems/interior.js), drawn on the map's
 * overlay canvas after the usual overlays: where the way out is, and which
 * chambers have not been opened. Plain shapes, until interiors have art of
 * their own (docs/INTERIORS_IDEAS.md stage 3).
 *
 * `marks`: `[{ at, kind: 'mouth' | 'chamber' | 'heart' }]`, already
 * filtered to what the wanderer has seen. `view`: the frame's
 * (render/gridView.js: flat or tilted).
 */
import { hexToScreen } from './gridView.js';

const GOLD = 'rgba(232, 196, 112, ';
const PALE = 'rgba(206, 226, 232, ';

export function drawInteriorMarks(ctx, view, marks) {
  const size = view.size;
  if (!marks.length || size < 6) return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const m of marks) {
    const p = hexToScreen(view, m.at);
    const r = size * (m.kind === 'heart' ? 0.3 : 0.22);
    if (m.kind === 'mouth') {
      // The way out: a pale arch, open at the foot.
      ctx.lineWidth = Math.max(1.5, size * 0.08);
      ctx.strokeStyle = `${PALE}0.85)`;
      ctx.beginPath();
      ctx.moveTo(p.x - r * 1.1, p.y + r * 0.7);
      ctx.lineTo(p.x - r * 1.1, p.y - r * 0.2);
      ctx.arc(p.x, p.y - r * 0.2, r * 1.1, Math.PI, 0);
      ctx.lineTo(p.x + r * 1.1, p.y + r * 0.7);
      ctx.stroke();
      continue;
    }
    // A chamber not yet opened: a gold diamond (the heart's is larger, and filled).
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - r * 1.3);
    ctx.lineTo(p.x + r, p.y);
    ctx.lineTo(p.x, p.y + r * 1.3);
    ctx.lineTo(p.x - r, p.y);
    ctx.closePath();
    ctx.fillStyle = `${GOLD}${m.kind === 'heart' ? 0.55 : 0.18})`;
    ctx.fill();
    ctx.lineWidth = Math.max(1.5, size * 0.07);
    ctx.strokeStyle = `${GOLD}0.9)`;
    ctx.stroke();
  }
  ctx.restore();
}
