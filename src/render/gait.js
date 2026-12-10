/**
 * How the wanderer carries itself while it travels (prototype, 2026-12-10;
 * claude/movement-animation-research.md). Presentation only: nothing here
 * touches game state, and none of it runs when motion is reduced.
 *
 * Chosen with `?move=`:
 * - `off` (default): as before, a level slide on a walk, a small hop by hand.
 * - `piece`: a board-game piece, picked up and set down on every hex: a low
 *   arc, a tip towards where it is going, a squash and a puff of dust where
 *   it lands, an eased turn.
 * - `weight`: one figure with weight: two footfalls a hex, a lean in when it
 *   sets off and a rock back when it stops (a spring), an eased turn, and the
 *   lantern swinging behind the motion.
 * - `both`: the piece's arcs and landings with the weight's lean and lantern.
 *
 * `createGait(style)` keeps the springs; `sample(now, glide, facing)` is
 * called once a repaint with the glide under way (main.js `glideAt`, or
 * null at rest) and the way the figure should face, and returns the pose.
 */

export const MOVE_STYLES = Object.freeze(['off', 'piece', 'weight', 'both']);

/** The style asked for in a query string (`?move=…`), or 'off'. */
export function moveStyleFrom(search) {
  const v = new URLSearchParams(search ?? '').get('move');
  return MOVE_STYLES.includes(v) ? v : 'off';
}

/**
 * Prototype dials from a query string: `?pace=` ms a hex on open ground
 * (150–800; costlier ground keeps its share), `?arc=` the piece's lift in
 * hex sizes (0–0.4). Either is null when not given or out of range.
 */
export function moveDialsFrom(search) {
  const q = new URLSearchParams(search ?? '');
  const num = (k, lo, hi) => { const v = Number(q.get(k)); return q.has(k) && Number.isFinite(v) && v >= lo && v <= hi ? v : null; };
  return { pace: num('pace', 150, 800), arc: num('arc', 0, 0.4) };
}

/** Tunings, in hex sizes, radians and seconds. Kept low: the game is ink and lantern light, not a toy box. */
export const GAIT = Object.freeze({
  arc: 0.11, // the piece's lift at mid-hex
  arcByHand: 0.13, // a single step by hand lifts a little higher
  pieceTip: 0.13, // forward tip while lifted
  squash: 0.07, // at a landing (and the crouch before a lift)
  squashSpan: 0.16, // how much of a hex either side of a landing it lasts
  bob: 0.022, // a footfall's lift
  stepsPerHex: 2,
  lean: 0.16, // forward lean at full walking pace
  leanSpring: { w: 13, z: 0.42 }, // underdamped: it rocks back when the walk stops
  turnSpring: { w: 16, z: 0.85 },
  swingSpring: { w: 8.5, z: 0.22 }, // a lantern on a short chain
  swingPush: 0.055, // how far the lantern lags per (hex/s²) of acceleration
  swingSide: 0.045, // how far it swings out on a turn, per (rad/s × hex/s)
  swingMax: 0.65,
  pace: 2.6, // hexes a second at a walk on open ground (travel.js stepDelay 360 ms + motion.js margin 30); main.js passes the real one
});

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
/** One step of a damped spring towards `target` (semi-implicit Euler). */
function spring(s, target, { w, z }, dt, push = 0) {
  s.v += (-(w * w) * (s.x - target) - 2 * z * w * s.v + push) * dt;
  s.x += s.v * dt;
}

/** Axial hex to a flat point, in hex sizes (pointy: neighbours are √3 apart). */
function flat(h) {
  return { x: Math.sqrt(3) * (h.q + h.r / 2), y: 1.5 * h.r };
}

/**
 * How far through the current hex the figure is, 0..1, from a glide's `k`
 * (motion.js `chain`: below 0 while it is still finishing the hex before).
 */
export function hexPhase(k) {
  return k < 0 ? clamp(1 + k, 0, 1) : clamp(k, 0, 1);
}

/** 1 at a landing (phase 0 or 1), falling to 0 `span` away from it. */
export function nearLanding(phase, span = GAIT.squashSpan) {
  return clamp(1 - Math.min(phase, 1 - phase) / span, 0, 1);
}

/**
 * The piece's shape at `phase` of a hex: `lift` (hex sizes), `tip` (lean
 * forward), `sx`/`sy` (squash at the landing, or the crouch before a lift).
 * Pure; tested.
 */
export function piecePose(phase, height = GAIT.arc) {
  const air = Math.sin(Math.PI * phase);
  const c = nearLanding(phase);
  const sq = GAIT.squash * c * c;
  return { lift: air * height, tip: GAIT.pieceTip * air, sx: 1 + sq * 0.5, sy: 1 - sq };
}

/** A footfall's lift at `phase` of a hex (two a hex), scaled by how fast it goes (0..1). Pure. */
export function footfall(phase, pace = 1) {
  return GAIT.bob * Math.abs(Math.sin(Math.PI * GAIT.stepsPerHex * phase)) * clamp(pace, 0, 1);
}

/**
 * @typedef {{ lift: number, lean: number, sx: number, sy: number, turn: number,
 *   swing: { fwd: number, side: number }, settling: boolean, landed: object | null }} Pose
 */

/**
 * @param {string} style one of MOVE_STYLES
 * @param {{ arc?: number | null, pace?: number | null }} [dials] the piece's lift; walking pace in hexes a second
 */
export function createGait(style = 'off', { arc = null, pace = null } = {}) {
  const arcH = arc ?? GAIT.arc;
  const arcHand = arc === null ? GAIT.arcByHand : arc * (GAIT.arcByHand / GAIT.arc);
  const walkPace = pace ?? GAIT.pace;
  const piece = style === 'piece' || style === 'both';
  const weight = style === 'weight' || style === 'both';
  const lean = { x: 0, v: 0 };
  const turn = { x: NaN, v: 0 };
  const swingF = { x: 0, v: 0 };
  const swingS = { x: 0, v: 0 };
  let last = null; // { now, p: flat point, speed, phase, turn }

  /**
   * @param {number} now ms
   * @param {{ from, to, t: number, k: number, hop?: number } | null} glide the glide under way, or null at rest
   * @param {number} facing the turn the figure should face (figurePlace.js), radians
   * @returns {Pose | null} null for 'off'
   */
  function sample(now, glide, facing) {
    if (style === 'off') return null;
    const dt = last ? clamp((now - last.now) / 1000, 0, 1 / 20) : 0;
    let p = last?.p ?? null;
    let phase = 0;
    let byHand = false;
    if (glide) {
      const a = flat(glide.from);
      const b = flat(glide.to);
      p = { x: a.x + (b.x - a.x) * glide.k, y: a.y + (b.y - a.y) * glide.k };
      phase = hexPhase(glide.k);
      byHand = (glide.hop ?? 0) > 0;
    }
    // Speed in hexes a second (neighbours are √3 apart), from the last repaint.
    let speed = 0;
    if (dt > 0 && p && last?.p) speed = Math.hypot(p.x - last.p.x, p.y - last.p.y) / Math.sqrt(3) / dt;
    speed = last ? last.speed + (speed - last.speed) * Math.min(1, dt * 25) : speed;
    const accel = dt > 0 && last ? (speed - last.speed) / dt : 0;

    // The turn eases round to face the way it goes.
    if (Number.isNaN(turn.x)) turn.x = facing;
    const target = turn.x + wrapAngle(facing - turn.x);
    const before = turn.x;
    if (dt > 0) spring(turn, target, GAIT.turnSpring, dt);
    const turnRate = dt > 0 ? (turn.x - before) / dt : 0;

    const pace = clamp(speed / walkPace, 0, 1.2);
    let lift = 0;
    let tip = 0;
    let sx = 1;
    let sy = 1;
    if (piece && glide) {
      const pose = piecePose(phase, byHand ? arcHand : arcH);
      ({ lift, sx, sy } = pose);
      tip = pose.tip;
    } else if (weight && glide) {
      lift = footfall(phase, Math.max(pace, byHand ? 0.8 : 0));
      sy = 1 - 0.3 * GAIT.bob * (1 - Math.abs(Math.sin(Math.PI * GAIT.stepsPerHex * phase))) * clamp(pace, 0, 1);
    }

    if (weight) {
      if (dt > 0) {
        spring(lean, GAIT.lean * pace, GAIT.leanSpring, dt);
        // The lantern lags what the body does: it swings back as it speeds up, forward as it stops, out on a turn.
        spring(swingF, 0, GAIT.swingSpring, dt, -accel * GAIT.swingPush * GAIT.swingSpring.w ** 2 / 10);
        spring(swingS, 0, GAIT.swingSpring, dt, -turnRate * speed * GAIT.swingSide * GAIT.swingSpring.w ** 2 / 10);
        swingF.x = clamp(swingF.x, -GAIT.swingMax, GAIT.swingMax);
        swingS.x = clamp(swingS.x, -GAIT.swingMax, GAIT.swingMax);
      }
    }

    // A landing: the phase wrapped past the end of a hex, or the glide just ended.
    let landed = null;
    if (piece && last) {
      if (glide && last.glide && last.phase > 0.7 && phase < 0.3) landed = glide.from;
      else if (!glide && last.glide) landed = last.glide.to;
    }

    const settling = !!glide
      || Math.abs(lean.x) + Math.abs(lean.v) * 0.1 > 0.002
      || Math.abs(swingF.x) + Math.abs(swingS.x) + (Math.abs(swingF.v) + Math.abs(swingS.v)) * 0.1 > 0.004
      || Math.abs(wrapAngle(facing - turn.x)) > 0.004;

    last = { now, p, speed, phase, glide };
    return {
      lift,
      lean: (weight ? lean.x : 0) + tip,
      sx,
      sy,
      turn: turn.x,
      swing: { fwd: swingF.x, side: swingS.x },
      settling,
      landed,
    };
  }

  /** Forget the springs (after a jump home, a load). */
  function reset() {
    lean.x = 0; lean.v = 0; turn.x = NaN; turn.v = 0;
    swingF.x = 0; swingF.v = 0; swingS.x = 0; swingS.v = 0;
    last = null;
  }

  return { style, sample, reset };
}
