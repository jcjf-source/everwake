/**
 * Marks over the inside of a cave or a ruin (systems/interior.js), drawn on a
 * canvas over the map: where the way out is, which chambers have not been
 * opened, and which nooks hold something still. They live: the heart is a
 * beacon that pulses, an unopened chamber shimmers, a nook twinkles and the
 * mouth breathes pale light. Something opened or claimed goes out with a short
 * burst, and the heart's first sight sends a ring across the screen.
 *
 * They are ranked, so that one look says what matters: the heart (filled, tall,
 * brightest), then the rooms (an outlined diamond), then the nooks (a small
 * glint), and last the way out (a pale light on the floor: the doorway itself
 * stands there in 3D; the flat views, which have none, get the arch: `arch`).
 * Those of rooms float clear above what stands there, on a thin stem down to
 * it, and draw in and go quiet once the wanderer is beside them (`near`: how
 * many hexes off). While the place comes down (`urgent`) the order turns over:
 * the way out is the bright one, and the rest fall back.
 *
 * main.js draws them on the sky canvas, which the ambient loop repaints, when
 * motion is allowed; with reduced motion they are drawn still on the map's
 * own overlay, with no bursts (`motion: false`: every pulse at rest).
 *
 * `marks`: `[{ at, kind: 'mouth' | 'chamber' | 'heart' | 'nook', here?, near? }]`, already
 * filtered to what the wanderer has seen (`here`: the wanderer stands on it).
 * `view`: the frame's (render/gridView.js: flat or tilted).
 * `bursts`: `[{ kind: 'chamber' | 'heartOpen' | 'nook' | 'light' | 'heart', at, start, duration, cold? }]` (`cold`: a light woken in a cave),
 * `start` in ms (performance.now), or null for one not yet seen (it starts on
 * the first frame it is drawn: a burst that came under a scene waits for the map).
 */
import { hexToScreen } from './gridView.js';

const GOLD = '232, 196, 112';
const GOLD_HI = '255, 236, 186';
const PALE = '214, 230, 236';
const TEAL = '138, 224, 218';
const EMBER = '255, 186, 110';

/** How long each kind of burst lasts (ms). */
export const BURST_MS = Object.freeze({ chamber: 950, heartOpen: 1300, nook: 750, light: 1100, heart: 3200 });

const rgba = (c, a) => `rgba(${c}, ${Math.max(0, Math.min(1, a)).toFixed(3)})`;
/** A steady phase for a hex, so marks side by side do not pulse together. */
const phaseOf = (h) => (((h.q * 92821) ^ (h.r * 68917)) >>> 0) % 997 / 997 * Math.PI * 2;
const easeOut = (x) => 1 - (1 - x) ** 3;

/** The diamond path of a chamber's mark. */
function diamond(ctx, x, y, w, h) {
  ctx.beginPath();
  ctx.moveTo(x, y - h);
  ctx.lineTo(x + w, y);
  ctx.lineTo(x, y + h);
  ctx.lineTo(x - w, y);
  ctx.closePath();
}

/** A four-point glint. */
function glint(ctx, x, y, r, waist = 0.38) {
  const k = r * waist;
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.lineTo(x + k, y - k);
  ctx.lineTo(x + r, y);
  ctx.lineTo(x + k, y + k);
  ctx.lineTo(x, y + r);
  ctx.lineTo(x - k, y + k);
  ctx.lineTo(x - r, y);
  ctx.lineTo(x - k, y - k);
  ctx.closePath();
}

/** A soft round light. */
function glow(ctx, x, y, r, colour, alpha, sy = 1) {
  if (r <= 0 || alpha <= 0) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, sy);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
  g.addColorStop(0, rgba(colour, alpha));
  g.addColorStop(0.45, rgba(colour, alpha * 0.45));
  g.addColorStop(1, rgba(colour, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** A ring on the floor (squashed as the floor is seen). */
function floorRing(ctx, x, y, r, colour, alpha, width) {
  if (r <= 0 || alpha <= 0) return;
  ctx.strokeStyle = rgba(colour, alpha);
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.ellipse(x, y, r, r * 0.5, 0, 0, Math.PI * 2);
  ctx.stroke();
}

function drawMouth(ctx, p, size, t, motion, here, { arch = true, urgent = false } = {}) {
  const r = size * 0.24;
  const breath = motion ? 0.5 + 0.5 * Math.sin(t * (urgent ? 3.2 : 1.5)) : 0.6;
  const dim = here ? 0.45 : 1;
  const ax = p.x;
  const ay = p.y - r * 0.15;
  // The pale light of outside, on the floor.
  glow(ctx, p.x, p.y + r * 0.2, size * (urgent ? 0.95 : 0.7), PALE, (urgent ? 0.34 + 0.2 * breath : 0.14 + 0.1 * breath) * dim, 0.5);
  if (urgent && !here) {
    // The way out while the place falls: a shaft of day standing in it, and rings drawing in to it.
    const shaft = ctx.createLinearGradient(0, p.y - size * 2.1, 0, p.y);
    shaft.addColorStop(0, rgba(PALE, 0));
    shaft.addColorStop(1, rgba(PALE, 0.3 + 0.18 * breath));
    ctx.fillStyle = shaft;
    ctx.beginPath();
    ctx.moveTo(p.x - size * 0.34, p.y);
    ctx.lineTo(p.x - size * 0.2, p.y - size * 2.1);
    ctx.lineTo(p.x + size * 0.2, p.y - size * 2.1);
    ctx.lineTo(p.x + size * 0.34, p.y);
    ctx.closePath();
    ctx.fill();
    const k = motion ? (t / 1.1) % 1 : 0.3;
    floorRing(ctx, p.x, p.y, size * (1.05 - 0.6 * k), PALE, 0.8 * Math.sin(Math.PI * Math.max(0.15, k)), Math.max(1.5, size * 0.035));
  }
  // (Where a doorway stands there in 3D a drawn one over it would be a second door.)
  if (arch) {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(ax - r * 1.1, ay + r * 0.85);
    ctx.lineTo(ax - r * 1.1, ay - r * 0.2);
    ctx.arc(ax, ay - r * 0.2, r * 1.1, Math.PI, 0);
    ctx.lineTo(ax + r * 1.1, ay + r * 0.85);
    const inner = ctx.createLinearGradient(0, ay - r * 1.3, 0, ay + r * 0.85);
    inner.addColorStop(0, rgba(PALE, (0.32 + 0.22 * breath) * dim));
    inner.addColorStop(1, rgba(PALE, 0.04 * dim));
    ctx.fillStyle = inner;
    ctx.fill();
    ctx.shadowColor = rgba(PALE, 0.7 * dim);
    ctx.shadowBlur = size * (0.08 + 0.1 * breath);
    ctx.lineWidth = Math.max(1.5, size * 0.07);
    ctx.strokeStyle = rgba(PALE, (0.72 + 0.25 * breath) * dim);
    ctx.stroke();
    ctx.restore();
  }
  // Motes drifting in from outside, up through the arch.
  if (motion && !here) {
    for (let i = 0; i < 3; i++) {
      const k = (t * 0.32 + i / 3) % 1;
      const mx = ax + Math.sin(t * 0.9 + i * 2.1) * r * 0.5;
      const my = ay + r * 0.7 - k * r * 2.1;
      ctx.fillStyle = rgba(PALE, 0.7 * Math.sin(k * Math.PI));
      ctx.beginPath();
      ctx.arc(mx, my, Math.max(0.8, size * 0.012), 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/** How high a mark floats over its hex, in hex sizes: clear of what stands there (an altar, a chest, a brazier). */
export const MARK_LIFT = Object.freeze({ chamber: 1.5, heart: 1.75, nook: 1.2 });

/**
 * How loud a mark is with the wanderer `near` hexes off (1 from 3 hexes, quiet beside it): it has said what it had to
 * by then, and what it marks is in front of them.
 */
export function markPresence(near) {
  if (!Number.isFinite(near)) return 1;
  return near <= 1 ? 0.34 : near === 2 ? 0.7 : 1;
}

/** The thin line a floating mark stands on, down to what it marks. */
function stem(ctx, x, top, bottom, colour, alpha, size) {
  const g = ctx.createLinearGradient(0, top, 0, bottom);
  g.addColorStop(0, rgba(colour, alpha));
  g.addColorStop(1, rgba(colour, 0));
  ctx.strokeStyle = g;
  ctx.lineWidth = Math.max(1, size * 0.016);
  ctx.beginPath();
  ctx.moveTo(x, top);
  ctx.lineTo(x, bottom);
  ctx.stroke();
}

function drawChamber(ctx, p, size, t, motion, ph, loud) {
  const r = Math.max(5, size * 0.135) * (0.7 + 0.3 * loud);
  const bob = motion ? Math.sin(t * 1.4 + ph) * size * 0.025 : 0;
  const y = p.y - size * MARK_LIFT.chamber + bob;
  const pulse = motion ? 0.5 + 0.5 * Math.sin(t * 1.1 + ph) : 0.5;
  ctx.save();
  ctx.globalAlpha = loud;
  stem(ctx, p.x, y + r * 1.5, y + r * 1.5 + size * 0.34, GOLD, 0.6, size);
  glow(ctx, p.x, y, r * 2.4, GOLD, 0.12 + 0.08 * pulse);
  diamond(ctx, p.x, y, r, r * 1.3);
  ctx.fillStyle = 'rgba(22, 17, 9, 0.62)'; // (its own dark behind it, over pale stone)
  ctx.fill();
  // The shimmer: a band of light that sweeps across now and then.
  if (motion && loud > 0.5) {
    const k = ((t + ph) % 3.4) / 1.1;
    if (k < 1) {
      ctx.save();
      ctx.clip();
      const sx = p.x - r * 1.6 + k * r * 3.2;
      const g = ctx.createLinearGradient(sx - r * 0.6, y - r, sx + r * 0.6, y + r);
      g.addColorStop(0, rgba(GOLD_HI, 0));
      g.addColorStop(0.5, rgba(GOLD_HI, 0.75 * Math.sin(k * Math.PI)));
      g.addColorStop(1, rgba(GOLD_HI, 0));
      ctx.fillStyle = g;
      ctx.fillRect(p.x - r * 1.2, y - r * 1.4, r * 2.4, r * 2.8);
      ctx.restore();
      diamond(ctx, p.x, y, r, r * 1.3);
    }
  }
  ctx.lineWidth = Math.max(1.4, size * 0.032);
  ctx.strokeStyle = rgba(GOLD, 0.92);
  ctx.stroke();
  ctx.restore();
}

function drawHeart(ctx, p, size, t, motion, ph, loud) {
  const r = Math.max(8, size * 0.21) * (0.75 + 0.25 * loud);
  const bob = motion ? Math.sin(t * 1.2 + ph) * size * 0.03 : 0;
  const y = p.y - size * MARK_LIFT.heart + bob;
  const beat = motion ? 0.5 + 0.5 * Math.sin(t * 2.2) : 0.55;
  ctx.save();
  ctx.globalAlpha = 0.25 + 0.75 * loud;
  // The beacon: a shaft of gold standing up out of the heart, past its mark.
  const top = y - size * 1.1;
  const shaft = ctx.createLinearGradient(0, top, 0, p.y);
  shaft.addColorStop(0, rgba(GOLD, 0));
  shaft.addColorStop(0.45, rgba(GOLD, (0.2 + 0.1 * beat) * loud));
  shaft.addColorStop(1, rgba(GOLD, 0.05));
  ctx.fillStyle = shaft;
  ctx.beginPath();
  ctx.moveTo(p.x - r * 0.75, p.y);
  ctx.lineTo(p.x - r * 0.3, top);
  ctx.lineTo(p.x + r * 0.3, top);
  ctx.lineTo(p.x + r * 0.75, p.y);
  ctx.closePath();
  ctx.fill();
  glow(ctx, p.x, p.y, size * 0.8, GOLD, (0.14 + 0.1 * beat) * loud, 0.5);
  glow(ctx, p.x, y, r * (2.4 + 0.5 * beat), GOLD, 0.2 + 0.14 * beat);
  // Ripples on the floor, one each beat or so.
  if (motion) {
    for (let i = 0; i < 2; i++) {
      const k = ((t / 2.6) + i / 2) % 1;
      floorRing(ctx, p.x, p.y, size * (0.22 + 0.62 * easeOut(k)), GOLD, 0.5 * (1 - k) * loud, Math.max(1, size * 0.02));
    }
  } else floorRing(ctx, p.x, p.y, size * 0.5, GOLD, 0.35 * loud, Math.max(1, size * 0.02));
  diamond(ctx, p.x, y, r, r * 1.35);
  const fill = ctx.createRadialGradient(p.x, y - r * 0.3, 0, p.x, y, r * 1.4);
  fill.addColorStop(0, rgba(GOLD_HI, 0.95));
  fill.addColorStop(0.6, rgba(GOLD, 0.85));
  fill.addColorStop(1, rgba(GOLD, 0.6));
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = Math.max(1.6, size * 0.04);
  ctx.strokeStyle = rgba(GOLD_HI, 0.95);
  ctx.stroke();
  diamond(ctx, p.x, y, r * 0.48, r * 0.65);
  ctx.lineWidth = Math.max(1, size * 0.02);
  ctx.strokeStyle = rgba('120, 84, 30', 0.55);
  ctx.stroke();
  // Motes that circle it.
  if (motion && loud > 0.5) {
    for (let i = 0; i < 4; i++) {
      const a = t * 0.9 + (i * Math.PI) / 2;
      const mx = p.x + Math.cos(a) * r * 1.9;
      const my = y + Math.sin(a) * r * 0.8;
      const front = Math.sin(a) > 0;
      ctx.fillStyle = rgba(GOLD_HI, front ? 0.9 : 0.45);
      ctx.beginPath();
      ctx.arc(mx, my, Math.max(1, size * (front ? 0.022 : 0.015)), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawNook(ctx, p, size, t, motion, ph, loud) {
  const r = Math.max(3.5, size * 0.085) * (0.75 + 0.25 * loud);
  const tw = motion ? Math.max(0, Math.sin(t * 2.1 + ph)) ** 4 : 0.4;
  const y = p.y - size * MARK_LIFT.nook;
  ctx.save();
  ctx.globalAlpha = 0.85 * loud;
  glow(ctx, p.x, y, r * (2.4 + 1.6 * tw), TEAL, 0.16 + 0.24 * tw);
  ctx.save();
  ctx.translate(p.x, y);
  if (motion) ctx.rotate(Math.sin(t * 0.6 + ph) * 0.25);
  glint(ctx, 0, 0, r * (1 + 0.35 * tw), 0.36);
  ctx.fillStyle = rgba(TEAL, 0.8 + 0.2 * tw);
  ctx.fill();
  // The twinkle: a long thin cross flaring for a moment.
  if (tw > 0.05) {
    ctx.strokeStyle = rgba('236, 255, 252', 0.85 * tw);
    ctx.lineWidth = Math.max(1, size * 0.012);
    const L = r * (1.4 + 1.8 * tw);
    ctx.beginPath();
    ctx.moveTo(-L, 0); ctx.lineTo(L, 0);
    ctx.moveTo(0, -L); ctx.lineTo(0, L);
    ctx.stroke();
  }
  glint(ctx, 0, 0, r * 0.45, 0.4);
  ctx.fillStyle = rgba('236, 255, 252', 0.9);
  ctx.fill();
  ctx.restore();
  ctx.restore();
}

/**
 * The way out when it is off the screen (docs/INTERIORS_IDEAS.md idea 27): a pale badge at the edge of `safe`
 * (the part of the screen the HUD leaves, CSS px), on the line from its middle towards the mouth, with an arrow.
 * Only when the mouth is out of `safe.seen` (the map's own view, above the bottom stack), else nothing.
 */
function drawWayOutEdge(ctx, p, safe, size, t, motion) {
  const cx = (safe.left + safe.right) / 2;
  const cy = (safe.top + safe.bottom) / 2;
  const R = Math.max(13, Math.min(20, size * 0.2));
  const inset = R + 6;
  const l = safe.left + inset;
  const r = safe.right - inset;
  const tp = safe.top + inset;
  const b = safe.bottom - inset;
  if (r <= l || b <= tp) return;
  const seen = safe.seen ?? safe;
  if (p.x >= seen.left + 8 && p.x <= seen.right - 8 && p.y >= seen.top + 8 && p.y <= seen.bottom - 8) return;
  const dx = p.x - cx;
  const dy = p.y - cy;
  const k = Math.min(dx ? (dx > 0 ? (r - cx) / dx : (l - cx) / dx) : Infinity, dy ? (dy > 0 ? (b - cy) / dy : (tp - cy) / dy) : Infinity);
  const x = cx + dx * k;
  const y = cy + dy * k;
  const a = Math.atan2(dy, dx);
  const breath = motion ? 0.5 + 0.5 * Math.sin(t * 1.5) : 0.6;
  const nudge = motion ? Math.sin(t * 3) * 2 : 0;
  glow(ctx, x, y, R * 2.2, PALE, 0.16 + 0.12 * breath);
  ctx.save();
  ctx.fillStyle = 'rgba(10, 13, 16, 0.82)';
  ctx.strokeStyle = rgba(PALE, 0.65 + 0.3 * breath);
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(x, y, R, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // The arch, small, inside the badge.
  const s = R * 0.42;
  ctx.lineWidth = Math.max(1.4, R * 0.12);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - s, y + s * 0.9);
  ctx.lineTo(x - s, y);
  ctx.arc(x, y, s, Math.PI, 0);
  ctx.lineTo(x + s, y + s * 0.9);
  ctx.strokeStyle = rgba(PALE, 0.95);
  ctx.stroke();
  // The arrow, outside the badge, pointing the way.
  ctx.translate(x, y);
  ctx.rotate(a);
  ctx.translate(R + 5 + nudge, 0);
  ctx.beginPath();
  ctx.moveTo(6, 0);
  ctx.lineTo(-3, -6);
  ctx.lineTo(-1, 0);
  ctx.lineTo(-3, 6);
  ctx.closePath();
  ctx.fillStyle = rgba(PALE, 0.75 + 0.25 * breath);
  ctx.fill();
  ctx.restore();
}

/** A burst at `p`, `k` of the way through (0 to 1). */
function drawBurst(ctx, b, p, size, k, width, height) {
  const fade = 1 - k;
  const e = easeOut(k);
  if (b.kind === 'heart') {
    // The heart seen for the first time: rings across the floor, one wide ring across the whole screen, and the beacon flaring.
    const y = p.y - size * MARK_LIFT.heart;
    for (let i = 0; i < 3; i++) {
      const ki = Math.max(0, Math.min(1, (k - i * 0.12) / 0.7));
      if (ki <= 0 || ki >= 1) continue;
      floorRing(ctx, p.x, p.y, size * (0.3 + 2.6 * easeOut(ki)), GOLD_HI, 0.75 * (1 - ki), Math.max(1.5, size * 0.035 * (1 - ki)));
    }
    const far = Math.hypot(Math.max(p.x, width - p.x), Math.max(p.y, height - p.y));
    const kr = Math.min(1, k / 0.8);
    if (kr < 1) {
      ctx.save();
      ctx.strokeStyle = rgba(GOLD_HI, 0.38 * (1 - kr));
      ctx.lineWidth = 2 + 14 * (1 - kr);
      ctx.shadowColor = rgba(GOLD, 0.6 * (1 - kr));
      ctx.shadowBlur = 18;
      ctx.beginPath();
      ctx.arc(p.x, y, size * 0.4 + far * easeOut(kr), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    glow(ctx, p.x, y, size * (0.6 + 1.6 * e), GOLD_HI, 0.55 * fade);
    const shaft = ctx.createLinearGradient(0, y - size * 3, 0, y);
    shaft.addColorStop(0, rgba(GOLD_HI, 0));
    shaft.addColorStop(1, rgba(GOLD_HI, 0.45 * fade));
    ctx.fillStyle = shaft;
    const w = size * (0.12 + 0.3 * fade);
    ctx.fillRect(p.x - w, y - size * 3, w * 2, size * 3);
    // Its name over the beacon, for a moment: in, held, and gone.
    const a = Math.min(1, k / 0.12) * Math.min(1, (1 - k) / 0.3);
    if (a > 0) {
      const px = Math.max(12, Math.min(20, size * 0.18));
      const ty = Math.max(px * 2, y - size * 0.55 - k * size * 0.15);
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `600 ${Math.round(px)}px "Marcellus", "Crimson Text", Georgia, serif`;
      if ('letterSpacing' in ctx) ctx.letterSpacing = `${(px * 0.28).toFixed(1)}px`;
      ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
      ctx.shadowBlur = 6;
      ctx.fillStyle = rgba(GOLD_HI, 0.95 * a);
      ctx.fillText(b.label ?? 'THE HEART', p.x, ty);
      ctx.restore();
    }
    return;
  }
  const lit = b.kind === 'light';
  // (A light kindled is a brazier's warmth in a ruin, a crystal's cold in a cave: `cold`.)
  const cool = b.kind === 'nook' || (lit && b.cold);
  const colour = cool ? TEAL : lit ? EMBER : GOLD;
  const hi = cool ? '236, 255, 252' : GOLD_HI;
  const big = b.kind === 'heartOpen' ? 1.6 : lit ? 1.3 : b.kind === 'nook' ? 0.6 : 1;
  const y = p.y - size * 0.2;
  // A flash where the mark stood, a ring going out over the floor, and rays.
  glow(ctx, p.x, y, size * big * (0.3 + 0.7 * e), hi, 0.7 * fade * fade);
  floorRing(ctx, p.x, p.y, size * big * (0.15 + 0.9 * e), colour, 0.8 * fade, Math.max(1, size * 0.03 * fade));
  const rays = b.kind === 'nook' ? 6 : 10;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = rgba(hi, 0.85 * fade);
  ctx.lineWidth = Math.max(1, size * 0.022 * fade + 0.5);
  ctx.beginPath();
  for (let i = 0; i < rays; i++) {
    const a = (i / rays) * Math.PI * 2 + (b.kind === 'nook' ? 0.3 : 0);
    const r0 = size * big * (0.12 + 0.5 * e);
    const r1 = r0 + size * big * 0.22 * fade;
    ctx.moveTo(p.x + Math.cos(a) * r0, y + Math.sin(a) * r0 * 0.75);
    ctx.lineTo(p.x + Math.cos(a) * r1, y + Math.sin(a) * r1 * 0.75);
  }
  ctx.stroke();
  ctx.restore();
  // Sparks rising.
  const sparks = b.kind === 'nook' ? 5 : 8;
  for (let i = 0; i < sparks; i++) {
    const a = (i / sparks) * Math.PI * 2 + i * 0.7;
    const d = size * big * 0.55 * e;
    const sx = p.x + Math.cos(a) * d;
    const sy = y + Math.sin(a) * d * 0.5 - size * big * 0.6 * e;
    ctx.fillStyle = rgba(hi, 0.9 * fade);
    ctx.beginPath();
    ctx.arc(sx, sy, Math.max(0.8, size * 0.02 * fade), 0, Math.PI * 2);
    ctx.fill();
  }
}

/**
 * Draw the marks.
 * @param {CanvasRenderingContext2D} ctx
 * @param {object} view the frame's view
 * @param {Array<{ at: { q: number, r: number }, kind: string, here?: boolean }>} marks
 * @param {{ t?: number, now?: number, motion?: boolean, bursts?: Array<object>, safe?: { left: number, top: number, right: number, bottom: number } | null,
 *   width?: number, height?: number }} [opts] `t`: seconds, for the pulses; `now`: ms, for the bursts;
 *   `arch`: draw the mouth's arch (off where a 3D doorway stands there); `urgent`: the place is coming down;
 *   `safe`: the part of the screen the HUD leaves, for the way out's edge marker (none without it).
 * @returns {boolean} whether a burst is still under way (or waiting to start)
 */
export function drawInteriorMarks(ctx, view, marks, { t = 0, now = 0, motion = true, bursts = [], safe = null, width = 0, height = 0, arch = true, urgent = false } = {}) {
  const size = view.size;
  if (size < 6) return false;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // The least first, so the heart is over the rest (and the way out is, while the place comes down).
  const order = { mouth: urgent ? 9 : 0, nook: 1, chamber: 2, heart: 3 };
  for (const m of [...marks].sort((a, b) => (order[a.kind] ?? 9) - (order[b.kind] ?? 9))) {
    const p = hexToScreen(view, m.at);
    const ph = phaseOf(m.at);
    const loud = markPresence(m.near) * (urgent ? 0.4 : 1);
    if (m.kind === 'mouth') {
      drawMouth(ctx, p, size, t, motion, !!m.here, { arch, urgent });
      if (safe && !m.here) drawWayOutEdge(ctx, p, safe, size, t, motion);
    } else if (m.kind === 'nook') drawNook(ctx, p, size, t, motion, ph, loud);
    else if (m.kind === 'heart') drawHeart(ctx, p, size, t, motion, ph, loud);
    else drawChamber(ctx, p, size, t, motion, ph, loud);
  }
  let live = false;
  if (motion) {
    for (const b of bursts) {
      if (b.start === null || b.start === undefined) b.start = now;
      const k = (now - b.start) / (b.duration ?? BURST_MS[b.kind] ?? 900);
      if (k < 0 || k >= 1) continue;
      live = true;
      drawBurst(ctx, b, hexToScreen(view, b.at), size, k, width, height);
    }
  }
  ctx.restore();
  return live;
}

/** The bursts still to draw at `now` (ms): those not yet started, and those not yet over. */
export const pruneBursts = (bursts, now) => bursts.filter((b) => b.start === null || b.start === undefined || now - b.start < (b.duration ?? BURST_MS[b.kind] ?? 900));
