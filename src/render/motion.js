/**
 * Presentation motion for travel (larger-world pass): the player's token
 * glides from hex to hex with a small footstep hop instead of snapping, and
 * the camera glides when it recentres. Pure helpers only; main.js owns the
 * timers. Nothing here touches game state: a step is still one whole turn,
 * resolved before its glide starts.
 *
 * A step taken by hand eases in and out, with a small hop. On a walk along
 * a route the token glides instead, with no hop: it eases in on the first
 * hex, crosses the middle ones at a steady pace and eases out on the last
 * (`glideEase`), and the camera follows it, a little behind (main.js).
 */

/**
 * How much a glide's length differs from the step's pace (travel.js
 * `stepDelay`: 360 ms on open ground, more on costly ground). A glide on a
 * route lasts this much longer, so the next step always arrives while the
 * token is still moving and takes over from where it is (`chain`): the
 * token never stands waiting on a hex.
 */
export const GLIDE_MARGIN_MS = 30;
/**
 * Extra time given to a single step taken by hand (ms), so clicking an
 * adjacent hex gives the wanderer a calm, readable walk across instead of a
 * quick snap. Clicking again mid-step chains seamlessly at walking pace.
 */
export const HAND_STEP_EXTRA_MS = 100;

/** How long a glide lasts for a step whose pace is `stepMs`, on a walk or by hand. */
export function glideMs(stepMs, walking) {
  return walking ? stepMs + GLIDE_MARGIN_MS : stepMs + HAND_STEP_EXTRA_MS;
}
/** How long a camera recentre takes. */
export const CAMERA_GLIDE_MS = 420;
/** How quickly the camera closes on the token while it follows a walk (time constant, ms). */
export const CAMERA_FOLLOW_MS = 380;
/** Height of the footstep hop of a step by hand, as a fraction of the hex size. A walk glides, with none (`hopOf`). */
export const HOP = 0.06;

/** The hop of a glide of `kind` (`glideKind`): a step by hand hops; a walk glides level. */
export function hopOf(kind) {
  return kind === 'both' ? HOP : 0;
}

const clamp01 = (t) => Math.min(1, Math.max(0, t));

/** Smooth start and stop, 0..1 → 0..1. */
export function easeInOut(t) {
  const x = clamp01(t);
  return x < 0.5 ? 2 * x * x : 1 - ((-2 * x + 2) ** 2) / 2;
}

/** From rest up to walking pace: starts still and ends at the steady pace of `t` itself. */
export function easeIn(t) {
  const x = clamp01(t);
  return 2 * x * x - x * x * x;
}

/** From walking pace down to rest: `easeIn` mirrored. */
export function easeOut(t) {
  return 1 - easeIn(1 - clamp01(t));
}

/**
 * How far along its hex a glide of `kind` is at raw progress `t`:
 * 'both' (a step by hand), 'in' (a walk's first hex), 'steady' (its middle
 * hexes) or 'out' (its last).
 */
export function glideEase(kind, t) {
  if (kind === 'in') return easeIn(t);
  if (kind === 'out') return easeOut(t);
  if (kind === 'steady') return clamp01(t);
  return easeInOut(t);
}

/**
 * The kind of glide for a step: `moving` if the token was still gliding
 * when the step was taken, `more` if the walk goes on after it.
 */
export function glideKind(moving, more) {
  if (moving) return more ? 'steady' : 'out';
  return more ? 'in' : 'both';
}

/**
 * A glide that takes over from one still `lead` (0..1) of a hex short of
 * its end: eased progress `k` becomes a position from `-lead` to 1 along
 * the new hex, so the token carries on from where it was.
 */
export function chain(k, lead = 0) {
  return (1 + lead) * k - lead;
}

/** Progress 0..1 of a glide that started at `start` and lasts `duration`, at `now`. */
export function progress(start, duration, now) {
  if (!(duration > 0)) return 1;
  return clamp01((now - start) / duration);
}

/** The point `t` of the way from `a` to `b`. */
export function lerpPoint(a, b, t) {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

/** How much of the way a camera following its target closes in `dt` ms. */
export function followShare(dt, tau = CAMERA_FOLLOW_MS) {
  return dt > 0 ? 1 - Math.exp(-dt / tau) : 0;
}

/**
 * Where to draw the token on screen, gliding from `from` to `to` (screen
 * points) at raw progress `t`, with a hop of `hop × size` at mid-step
 * (`hopOf`: none on a walk). `k` is how far along it is (`glideEase`,
 * `chain`); eased in and out if not given.
 */
export function tokenPoint(from, to, t, size, k = easeInOut(t), hop = HOP) {
  const p = lerpPoint(from, to, k);
  return { x: p.x, y: p.y - Math.sin(Math.PI * clamp01(t)) * hop * size };
}
