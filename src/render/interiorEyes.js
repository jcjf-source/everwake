/**
 * Eyes in the dark (docs/INTERIORS_IDEAS.md ideas 70 and 87), drawn on the
 * map's overlay canvas over the inside of a cave or a ruin: a pair of
 * glowing eyes in a chamber beyond the light where something waits
 * (systems/interiorThreats.js eyesInDark decides which, honestly).
 *
 * They open slowly when first seen, blink now and then at times of their
 * own, look towards the wanderer, narrow when the wanderer comes near, and
 * close when they are no longer shown (the light has reached the chamber,
 * or it was opened). Amber for a fight, a paler green for the beast's or
 * the dead's tell alone. With reduced motion they are drawn still: open,
 * unblinking, and gone at once.
 *
 * `drawInteriorEyes(ctx, view, eyes, { now, motion, from, place })` draws
 * them and returns how many ms until it wants the overlay drawn again (a
 * blink, an opening or a closing under way), or null when nothing moves.
 * `place`: any key for the place the wanderer is in; the eyes start over
 * when it changes. `from`: the wanderer's hex, for where they look.
 */
import { hexToScreen } from './gridView.js';
import { hashInts } from '../core/rng.js';
import { hexDistance } from '../world/hex.js';

/** How long a blink takes, an opening, and a closing (ms). */
export const BLINK_MS = 180;
export const OPEN_MS = 600;
export const CLOSE_MS = 420;
/** How open eyes are, at most, when the wanderer is near (`wary`). */
export const WARY_OPEN = 0.4;
/** The shortest and longest time between one blink and the next (ms), roughly. */
const BLINK_GAP = Object.freeze({ min: 2200, spread: 4200 });

const COLOUR = Object.freeze({ fight: [255, 186, 84], beast: [196, 232, 150] });

/** How long the dark stays empty between eyes closing in one room and opening in another (ms): one thing, moving. */
export const MOVE_MS = 900;

/**
 * The eyes to show now, given those shown before (`before`) and those that are there (`now`: systems/
 * interiorThreats.js eyesInDark). While nothing in the place has been opened there is one thing in the dark, shown in
 * the nearest room it could be in: so that it does not flit between two rooms about as near with every few steps, it
 * stays where it was while that is still true (`holds(eye)`: not opened, not buried, not in the light) and the other
 * room is not nearer by 2 hexes or more. Pure.
 */
export function steadyEyes(before, now, { at, holds = () => false, wary = 2 }) {
  if (before.length !== 1 || now.length !== 1 || now[0].chamber === before[0].chamber) return now;
  const was = before[0];
  if (!holds(was)) return now;
  const distance = hexDistance(at, was.at);
  if (now[0].distance <= distance - 2) return now;
  return [{ ...was, distance, wary: distance <= wary }];
}

/** What has been shown: chamber index → `{ eye, born, gone }`. */
let shown = new Map();
let shownPlace = null;

/** When the blink of eye `id` in its cycle round `now` starts (ms), and the cycle's length. */
function blinkAt(id, now) {
  const period = BLINK_GAP.min + (hashInts(0x3e7e5, id, 1) % BLINK_GAP.spread);
  const offset = hashInts(0x3e7e5, id, 2) % period;
  const cycle = Math.floor((now + offset) / period);
  const start = (c) => c * period - offset + (hashInts(0x3e7e5, id, 3 + c) % (period - BLINK_MS - 120));
  return { now: start(cycle), next: start(cycle + 1) };
}

/** How shut a blink has the lids at `now`: 0 open … 1 shut, and when the next one starts. */
function lidsAt(id, now) {
  const b = blinkAt(id, now);
  const into = now - b.now;
  if (into >= 0 && into < BLINK_MS) return { shut: 1 - Math.abs(into / BLINK_MS * 2 - 1), wait: 16 };
  return { shut: 0, wait: Math.max(16, (into < 0 ? b.now : b.next) - now) };
}

/** The hollow the eyes look out of: a pool of dark over whatever is drawn behind them. */
function hollow(ctx, x, y, r, alpha) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(2, 3, 4, ${(0.92 * alpha).toFixed(3)})`);
  g.addColorStop(0.55, `rgba(2, 3, 4, ${(0.66 * alpha).toFixed(3)})`);
  g.addColorStop(1, 'rgba(2, 3, 4, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

/** One almond eye at (x, y), `w` half as wide as it is, open `open` (0…1), its slit `look` (-1…1) of the way to a side. */
function drawEye(ctx, x, y, w, open, look, [r, g, b]) {
  const h = Math.max(0.6, w * 0.55 * open);
  // The glow round it, brighter the more it is open.
  const glow = ctx.createRadialGradient(x, y, 0, x, y, w * 2.6);
  glow.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${0.42 * open})`);
  glow.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
  ctx.fillStyle = glow;
  ctx.fillRect(x - w * 2.6, y - w * 2.6, w * 5.2, w * 5.2);
  // The eye: an almond between two lids.
  ctx.beginPath();
  ctx.moveTo(x - w, y);
  ctx.quadraticCurveTo(x, y - h * 2, x + w, y);
  ctx.quadraticCurveTo(x, y + h * 2, x - w, y);
  ctx.closePath();
  const fill = ctx.createRadialGradient(x, y, 0, x, y, w);
  fill.addColorStop(0, `rgba(255, 246, 214, ${0.95 * Math.min(1, open * 1.5)})`);
  fill.addColorStop(1, `rgba(${r}, ${g}, ${b}, ${0.9 * Math.min(1, open * 1.5)})`);
  ctx.fillStyle = fill;
  ctx.fill();
  // The slit, towards where the wanderer is.
  if (open > 0.25) {
    const px = x + look * w * 0.4;
    ctx.fillStyle = 'rgba(16, 10, 6, 0.85)';
    ctx.beginPath();
    ctx.ellipse(px, y, Math.max(0.6, w * 0.13), h * 0.85, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawInteriorEyes(ctx, view, eyes, { now = 0, motion = true, from = null, place = null } = {}) {
  if (place !== shownPlace) { shown = new Map(); shownPlace = place; }
  // What is shown now, what has just come, and what has just gone.
  const live = new Set();
  // (Eyes that have just shut somewhere else: new ones wait until the dark has been empty a moment.)
  const leaving = [...shown.values()].some((s) => !eyes.some((e) => e.chamber === s.eye.chamber));
  for (const eye of eyes) {
    live.add(eye.chamber);
    const was = shown.get(eye.chamber);
    if (!was || was.gone !== null) shown.set(eye.chamber, { eye, born: motion ? now + (leaving ? CLOSE_MS + MOVE_MS : 0) : -Infinity, gone: null });
    else was.eye = eye;
  }
  for (const [k, s] of shown) {
    if (live.has(k) || s.gone !== null) continue;
    if (motion) s.gone = now;
    else shown.delete(k);
  }
  const size = view.size;
  if (!shown.size || size < 6) return null;

  let wait = null;
  const soon = (ms) => { wait = wait === null ? ms : Math.min(wait, ms); };
  const wanderer = from ? hexToScreen(view, from) : null;
  ctx.save();
  for (const [k, s] of shown) {
    let open = 1;
    if (s.gone !== null) {
      open = 1 - (now - s.gone) / CLOSE_MS;
      if (open <= 0) { shown.delete(k); continue; }
      soon(16);
    } else if (now < s.born) {
      soon(Math.max(16, s.born - now));
      continue;
    } else if (now - s.born < OPEN_MS) {
      open = Math.max(0, (now - s.born) / OPEN_MS);
      soon(16);
    }
    if (motion && s.gone === null) {
      const lids = lidsAt(k * 7919 + (s.eye.at.q * 31 + s.eye.at.r), now);
      open *= 1 - lids.shut;
      soon(lids.wait);
    }
    if (s.eye.wary) open *= WARY_OPEN;
    const p = hexToScreen(view, s.eye.at);
    // At the height of a head over the ground there (the dark stands as high as the rock), each pair a little its own,
    // in a hollow of deeper dark, so that they look out of it and are not marks on a stone.
    const y = p.y - size * (s.eye.heart ? 0.62 : 0.46 + 0.1 * ((s.eye.at.q * 7 + s.eye.at.r * 13) & 1));
    const look = wanderer ? Math.max(-1, Math.min(1, (wanderer.x - p.x) / (size * 3))) : 0;
    const w = size * (s.eye.heart ? 0.12 : 0.1);
    const apart = size * (s.eye.heart ? 0.32 : 0.27);
    const colour = COLOUR[s.eye.threat] ?? COLOUR.fight;
    hollow(ctx, p.x, y + size * 0.1, size * (s.eye.heart ? 0.72 : 0.6), Math.min(1, open * 2));
    drawEye(ctx, p.x - apart / 2, y, w, open, look, colour);
    drawEye(ctx, p.x + apart / 2, y, w, open, look, colour);
  }
  ctx.restore();
  return motion ? wait : null;
}
