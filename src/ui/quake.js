/**
 * The ground shaking: the whole play area trembles for a moment
 * (css/motion.css, `.app[data-quake]`). Used for the Wakestorm: a tremor
 * when it is first felt, a jolt at 5, 3 and 1 turns left, and a hard shake when
 * it strikes (less of one under shelter).
 *
 * From 5 turns left the ground also shakes without a stop until it strikes
 * (`rumble`: the map only, `.app[data-rumble]`, so the HUD can still be read
 * and pressed), harder each turn. When it strikes the screen whites out and
 * clears over a couple of seconds (`stormFlash`, `#storm-flash`).
 *
 * Inside a cave or a ruin that is coming down, each ring that falls shakes the
 * ground by how near it is (`quakeOfFall`).
 *
 * The keyframes live inside the reduced-motion query, so with reduced motion
 * set the attribute is still set and cleared but nothing moves. A phone that
 * can vibrate also buzzes on a strike in the open (`vibrate`), unless reduced
 * motion is set.
 */

/** The kinds of shake, mildest first, and how long each lasts (ms; css/motion.css agrees). */
export const QUAKES = Object.freeze({ tremor: 320, near: 450, heave: 620, warn: 1100, sheltered: 900, strike: 1600 });

/** How long the flash of a strike lasts (ms; css/motion.css agrees). */
export const FLASH_MS = 2600;

/**
 * How hard the ground shakes without a stop while the Wakestorm is `left`
 * turns off: 0 (not yet: more than `from` turns, or none coming), else 1
 * (at `from`) up to `from` (one turn left).
 */
export function rumbleOf(left, from) {
  if (!Number.isFinite(left) || left < 1 || left > from) return 0;
  return from - left + 1;
}

/** Shake the map of `el` (the app) without a stop at `level` (rumbleOf), or still it at 0. */
export function rumble(el, level) {
  if (!el) return;
  const now = level > 0 ? String(level) : undefined;
  if (el.dataset.rumble === now) return;
  if (now) el.dataset.rumble = now; else delete el.dataset.rumble;
}

/**
 * The strike's flash on `el` (#storm-flash): the screen whites out and clears
 * over FLASH_MS; fainter when `sheltered`. Nothing with reduced motion.
 */
export function stormFlash(el, { sheltered = false, motion = true } = {}) {
  if (!el || !motion) return false;
  el.hidden = true;
  void el.offsetWidth; // restart it if one is still clearing
  el.dataset.kind = sheltered ? 'sheltered' : 'strike';
  el.hidden = false;
  clearTimeout(el._flashTimer);
  el._flashTimer = setTimeout(() => { el.hidden = true; }, FLASH_MS + 50);
  return true;
}

/** The shake for a Wakestorm event (systems/wakestorm.js), or null. */
export function quakeFor(e) {
  if (e.type === 'wakestormWarned') return 'warn';
  if (e.type === 'wakestormNear') return 'near';
  if (e.type === 'wakestormStruck') return e.shelter ? 'sheltered' : 'strike';
  return null;
}

/**
 * The shake as a ring of a place comes down behind the wanderer (systems/collapse.js), by how many steps they have
 * in hand (`spare`, systems/interior.js collapseOf; null at the mouth, or once it has stopped): it builds as the
 * fall nears, from a tremor far behind to a heave underfoot.
 */
export function quakeOfFall(spare) {
  if (spare === null || spare === undefined || spare >= 3) return 'tremor';
  return spare >= 1 ? 'near' : 'heave';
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
  if (motion && kind === 'heave') vibrate?.([0, 60, 40, 110]);
  return true;
}
