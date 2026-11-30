/**
 * A wisp of mist on the wind, blowing now and then across the map towards
 * the cliff stair (world.pass): the only sign, from far off, of which way
 * the Stair-warden lies. It is meant to be noticed in time, not at once:
 * faint, long, red strands that drift slowly across the screen over a dozen
 * seconds, once every minute or so, and only while the pass is still held.
 *
 * Drawn on the weather canvas (main.js), over the weather. Pure but for
 * the canvas calls: where a wisp is is a function of its age (0…1).
 * With reduced motion a wisp does not travel: it fades in and out where
 * it is, still lying the way to the stair.
 */
import { hashCoords } from '../core/hash.js';
import { hexToPixel } from '../world/hex.js';
import { TILT_SQUASH } from './tiltView.js';

/** How long one wisp takes to cross (seconds). */
export const WISP_SECONDS = 13;
/** The first wisp comes this long after the map is shown, the next ones this far apart (seconds, a range each). */
export const WISP_FIRST = Object.freeze([18, 40]);
export const WISP_GAP = Object.freeze([45, 95]);
/** No wisps within this many hexes of the pass: it is in sight by then. */
export const WISP_NEAR = 8;
/** The most a strand is seen (alpha): kept low, so it is never in the way. */
const PEAK = 0.17;

/**
 * Which way `to` lies from `from` (hexes) on the screen, as a unit vector: the world direction
 * turned and squashed as the view draws the ground (a tilted view: by its turn, then flattened
 * top to bottom; a flat view: as it is). Null if they are the same hex.
 */
export function wayOnScreen(view, from, to) {
  const a = hexToPixel(from, 1);
  const b = hexToPixel(to, 1);
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  let x = dx;
  let y = dy;
  if (view && Number.isFinite(view.ca)) {
    x = dx * view.ca - dy * view.sa;
    y = (dx * view.sa + dy * view.ca) * TILT_SQUASH;
  }
  const n = Math.hypot(x, y);
  return n > 0 ? { x: x / n, y: y / n } : null;
}

/**
 * Seconds until the wisp after wisp number `n` (0: the first after the map is shown), from a seed:
 * irregular, so it never becomes a beat to wait for.
 */
export function wispGap(seed, n) {
  const [lo, hi] = n === 0 ? WISP_FIRST : WISP_GAP;
  return lo + (hi - lo) * hashCoords(n, 17, seed);
}

/**
 * Draw wisp `seed` at `age` (0 starting … 1 gone) on a width × height canvas, blowing along `way`
 * (a unit vector on screen). It crosses from beyond one edge to beyond the other, passing a little
 * off the middle, and fades in and out as it goes.
 * @param {CanvasRenderingContext2D} ctx
 */
export function drawWisp(ctx, width, height, way, age, seed, { motion = true } = {}) {
  if (!way || age <= 0 || age >= 1) return;
  const fade = Math.sin(Math.PI * age) ** 1.5;
  const reach = Math.hypot(width, height) * 0.62;
  const across = { x: -way.y, y: way.x };
  // Its path: off the middle by up to a fifth of the screen, to one side or the other.
  const side = (hashCoords(seed, 3, 91) - 0.5) * 0.4 * Math.min(width, height);
  const cx = width / 2 + across.x * side;
  const cy = height / 2 + across.y * side;
  // Where its head is: travelling (eased in and out a little), or still with reduced motion.
  const eased = age < 0.5 ? 2 * age * age : 1 - 2 * (1 - age) * (1 - age);
  const along = motion ? (eased * 2 - 1) * reach : 0.18 * reach;
  const hx = cx + way.x * along;
  const hy = cy + way.y * along;
  const len = Math.min(width, height) * (0.45 + 0.2 * hashCoords(seed, 5, 91));
  const t = motion ? age * WISP_SECONDS : 0;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // Three strands, each a long wave trailing behind the head, thinner and fainter towards its tail.
  for (let k = 0; k < 3; k++) {
    const off = (k - 1) * 9 + (hashCoords(seed, 20 + k, 91) - 0.5) * 10;
    const amp = 6 + 8 * hashCoords(seed, 30 + k, 91);
    const waveLen = 0.55 + 0.3 * hashCoords(seed, 40 + k, 91);
    const short = 0.6 + 0.4 * hashCoords(seed, 50 + k, 91);
    const pts = [];
    const steps = 28;
    for (let i = 0; i <= steps; i++) {
      const u = i / steps; // 0 head … 1 tail
      const back = u * len * short;
      const wave = Math.sin(u * Math.PI * 2 / waveLen + t * 1.3 + k * 2.1) * amp * (0.4 + u);
      pts.push([hx - way.x * back + across.x * (off + wave), hy - way.y * back + across.y * (off + wave)]);
    }
    // Soft: a wide faint stroke under a narrower, brighter one; the whole strand thins to its tail.
    for (const [w, a] of [[16, 0.22], [8, 0.4], [3, 0.7]]) {
      for (let i = 0; i < steps; i++) {
        const u = i / steps;
        const taper = Math.sin(Math.PI * Math.min(1, u * 1.15 + 0.04)) ** 0.8;
        ctx.strokeStyle = `rgba(214, 88, 72, ${(PEAK * a * fade * taper * (k === 1 ? 1 : 0.75)).toFixed(3)})`;
        ctx.lineWidth = w * (1 - 0.5 * u);
        ctx.beginPath();
        ctx.moveTo(pts[i][0], pts[i][1]);
        ctx.lineTo(pts[i + 1][0], pts[i + 1][1]);
        ctx.stroke();
      }
    }
  }
  ctx.restore();
}
