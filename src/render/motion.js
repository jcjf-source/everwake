/**
 * Presentation motion for travel (larger-world pass): the player's token
 * glides from hex to hex with a small footstep hop instead of snapping, and
 * the camera glides when it recentres. Pure helpers only; main.js owns the
 * timers. Nothing here touches game state: a step is still one whole turn,
 * resolved before its glide starts.
 */

/** How long the token takes to cross one hex (just under STEP_DELAY_MS, so a walk flows). */
export const STEP_GLIDE_MS = 190;
/** How long a camera recentre takes. */
export const CAMERA_GLIDE_MS = 420;
/** Height of the footstep hop, as a fraction of the hex size. */
export const HOP = 0.1;

/** Smooth start and stop, 0..1 → 0..1. */
export function easeInOut(t) {
  const x = Math.min(1, Math.max(0, t));
  return x < 0.5 ? 2 * x * x : 1 - ((-2 * x + 2) ** 2) / 2;
}

/** Progress 0..1 of a glide that started at `start` and lasts `duration`, at `now`. */
export function progress(start, duration, now) {
  if (!(duration > 0)) return 1;
  return Math.min(1, Math.max(0, (now - start) / duration));
}

/** The point `t` (0..1) of the way from `a` to `b`. */
export function lerpPoint(a, b, t) {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

/**
 * Where to draw the token on screen, gliding from `from` to `to` (screen
 * points) at raw progress `t`, with a hop of `HOP × size` at mid-step.
 */
export function tokenPoint(from, to, t, size) {
  const p = lerpPoint(from, to, easeInOut(t));
  return { x: p.x, y: p.y - Math.sin(Math.PI * Math.min(1, Math.max(0, t))) * HOP * size };
}
