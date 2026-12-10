/**
 * Stepwise route following.
 *
 * Walks a planned path one hex at a time by calling `step(hex)` (normally a
 * move action through the turn pipeline, so one turn per hex) for each hex,
 * with a short delay between steps so the journey is visible.
 *
 * A step the pipeline refuses stops travel with a `blocked` event. (W06
 * removed G05's `outOfStamina` stop: the Wake never refuses a step.)
 *
 * `guard(hex)` (optional, W07) is asked before each step: a reason (a
 * string) halts travel before that step with a `halted` event, the step
 * not taken. main.js uses it so the walk never takes the step that would
 * spend the last of the player's health past Breaking (§5.4). A step taken
 * by hand is not guarded.
 *
 * `next()` (optional, W07: auto-walk) is asked when a route is walked to
 * its end: a further path carries the walk on as a new **leg** (a `leg`
 * event, then its steps at the usual pace), so a walk towards a site
 * sighted from afar goes on as the fog lifts; null or empty arrives.
 *
 * `delay` is the pause after a step, in ms: a number, or a function of the
 * hex just entered (main.js passes the ground's pace, `stepDelay`, so costly
 * ground is slower to cross).
 *
 * The timer is injectable so tests can drive travel deterministically.
 */

/**
 * Pause between route steps, in milliseconds. Presentation pacing only
 * (W07: one hex per turn; §15 question 1). Larger-world pass: 220 (was 100),
 * with the token gliding between hexes (render/motion.js), so a long walk
 * reads as distance covered rather than a jump. 280 since walks became a
 * slow glide (no footstep hop on a walk, render/motion.js). 360 since the
 * carriage prototype (2026-12-10, render/gait.js): slow enough for a step to
 * read, a lean to show and the lantern to swing.
 */
export const STEP_DELAY_MS = 360;
/** How much longer a step takes for each point of the ground's move cost above 1. */
export const STEP_DELAY_PER_COST_MS = 40;
/** The move cost at which ground stops getting slower (mountains with the Picks cost 4). */
export const STEP_DELAY_MAX_COST = 4;

/**
 * How long a step onto ground of `moveCost` takes: 360 ms on open ground
 * (cost 1), 400 at cost 2 (sand, forest, hills, rocky ground), 440 at cost 3 (shallows, dense
 * forest, deep water by raft), 480 at cost 4: close enough that a walk's pace
 * barely changes from one ground to the next. Presentation pacing only: a
 * step is one turn whatever the ground.
 */
export function stepDelay(moveCost = 1) {
  const cost = Number.isFinite(moveCost) ? Math.min(STEP_DELAY_MAX_COST, Math.max(1, moveCost)) : 1;
  return STEP_DELAY_MS + (cost - 1) * STEP_DELAY_PER_COST_MS;
}

/**
 * @typedef {{ q: number, r: number }} Hex
 * @typedef {{ type: 'step' | 'arrived', at: Hex, done: number, total: number, destination: Hex }
 *   | { type: 'stopped', done: number, total: number, destination: Hex }
 *   | { type: 'blocked', at: Hex, reason: string, done: number, total: number, destination: Hex }
 *   | { type: 'halted', at: Hex, reason: string, done: number, total: number, destination: Hex }
 *   | { type: 'leg', at: Hex, done: number, total: number, destination: Hex }
 *   | { type: 'interrupted', at: Hex, reason: string, done: number, total: number, destination: Hex }} TravelEvent
 */
export function createTravel({ step, onEvent, guard = null, next = null, delay = STEP_DELAY_MS, schedule = setTimeout, cancel = clearTimeout }) {
  /** @type {{ path: Hex[], index: number } | null} */
  let route = null;
  let timer = null;
  const delayAfter = (at) => (typeof delay === 'function' ? delay(at) : delay);

  function finish() {
    route = null;
    timer = null;
  }

  function runStep() {
    timer = null;
    if (!route) return;
    const { path } = route;
    const destination = path[path.length - 1];
    const to = path[route.index];
    const halt = guard ? guard(to) : null;
    if (halt) {
      const done = route.index;
      finish();
      onEvent({ type: 'halted', at: to, reason: halt, done, total: path.length, destination });
      return;
    }
    const result = step(to);
    if (!result.ok) {
      const done = route.index;
      finish();
      onEvent({ type: 'blocked', at: to, reason: result.reason ?? 'blocked', done, total: path.length, destination });
      return;
    }
    route.index += 1;
    const done = route.index;
    if (done >= path.length) {
      // W07: a walk towards a sighted site carries on with its next leg, if it has one.
      const more = result.interrupt ? null : next?.();
      if (more && more.length) {
        route = { path: more.slice(), index: 0 };
        onEvent({ type: 'leg', at: to, done: 0, total: more.length, destination: more[more.length - 1] });
        if (route) timer = schedule(runStep, delayAfter(to));
        return;
      }
      finish();
      onEvent({ type: 'arrived', at: to, done, total: path.length, destination });
      return;
    }
    if (result.interrupt) {
      finish();
      onEvent({ type: 'interrupted', at: to, reason: result.interrupt.reason ?? 'interrupted', done, total: path.length, destination });
      return;
    }
    onEvent({ type: 'step', at: to, done, total: path.length, destination });
    if (route) timer = schedule(runStep, delayAfter(to));
  }

  return {
    /** Begin following `path` (excluding the start hex). The first step is taken at once. */
    start(path) {
      if (route) this.stop({ silent: true });
      if (!path || path.length === 0) return;
      route = { path: path.slice(), index: 0 };
      runStep();
    },
    /** Stop after the current step. Returns true if travel was active. */
    stop({ silent = false } = {}) {
      if (!route) return false;
      if (timer !== null) cancel(timer);
      const { path, index } = route;
      finish();
      if (!silent) onEvent({ type: 'stopped', done: index, total: path.length, destination: path[path.length - 1] });
      return true;
    },
    get active() { return route !== null; },
    get destination() { return route ? route.path[route.path.length - 1] : null; },
    /** Hexes still to walk, in order. */
    get remaining() { return route ? route.path.slice(route.index) : []; },
  };
}
