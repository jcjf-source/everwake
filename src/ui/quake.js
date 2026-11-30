/**
 * The ground shaking: the whole play area trembles for a moment
 * (css/motion.css, `.app[data-quake]`). Used for the Wakestorm: a tremor
 * when it is first felt, a jolt at 3 and 1 turns left, and a hard shake when
 * it strikes (less of one under shelter).
 *
 * The keyframes live inside the reduced-motion query, so with reduced motion
 * set the attribute is still set and cleared but nothing moves. A phone that
 * can vibrate also buzzes on a strike in the open (`vibrate`), unless reduced
 * motion is set.
 */

/** The kinds of shake, mildest first, and how long each lasts (ms; css/motion.css agrees). */
export const QUAKES = Object.freeze({ near: 450, warn: 1100, sheltered: 900, strike: 1600 });

/** The shake for a Wakestorm event (systems/wakestorm.js), or null. */
export function quakeFor(e) {
  if (e.type === 'wakestormWarned') return 'warn';
  if (e.type === 'wakestormNear') return 'near';
  if (e.type === 'wakestormStruck') return e.shelter ? 'sheltered' : 'strike';
  return null;
}

/**
 * Shake `el` with `kind` (QUAKES). A stronger shake already running is not cut
 * short by a milder one. Returns whether it started.
 * @param {HTMLElement} el
 * @param {keyof QUAKES} kind
 * @param {{ motion?: boolean, vibrate?: (pattern: number[]) => void }} [opts]
 */
export function quake(el, kind, { motion = true, vibrate = null } = {}) {
  if (!el || !Object.hasOwn(QUAKES, kind)) return false;
  const order = Object.keys(QUAKES);
  const running = el.dataset.quake;
  if (running && order.indexOf(running) > order.indexOf(kind)) return false;
  // Restart the animation: take the attribute off, let the browser see it gone, put it back.
  delete el.dataset.quake;
  void el.offsetWidth;
  el.dataset.quake = kind;
  clearTimeout(el._quakeTimer);
  el._quakeTimer = setTimeout(() => { if (el.dataset.quake === kind) delete el.dataset.quake; }, QUAKES[kind] + 50);
  if (motion && kind === 'strike') vibrate?.([0, 220, 90, 420]);
  return true;
}
