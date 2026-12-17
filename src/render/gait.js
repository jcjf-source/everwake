/**
 * How the wanderer carries itself while it travels (2026-12-10;
 * claude/movement-animation-research.md). Presentation only: nothing here
 * touches game state, and none of it runs when motion is reduced.
 *
 * `weight` unless `?move=` says otherwise:
 * - `off`: as it was, a level slide on a walk, a small hop by hand.
 * - `piece`: a board-game piece, picked up and set down on every hex: a low
 *   arc, a tip towards where it is going, a squash and a puff of dust where
 *   it lands, an eased turn.
 * - `weight` (default): one figure with weight, walking on its own legs: its
 *   feet stay on the ground (the model's walk carries the rise and fall of a
 *   step, so nothing lifts it), a lean in when it sets off and a rock back when
 *   it stops (a spring), an eased turn, and the lantern swinging behind the motion.
 * - `both`: the piece's arcs and landings with the weight's lean and lantern.
 *   It was the default until 2026-12-14: on the rigged wanderer the arc lifts
 *   the feet off the ground at mid-step, which reads as bounding.
 *
 * In every style but `off` the cloak's hem trails the walk and settles when
 * it stops (`trail`), and `rest` says how still the figure stands: at rest
 * the figure shader (glFigures.js) sways the lantern, shifts the weight and
 * turns the hood to look about.
 *
 * `createGait(style)` keeps the springs; `sample(now, glide, facing)` is
 * called once a repaint with the glide under way (main.js `glideAt`, or
 * null at rest) and the way the figure should face, and returns the pose.
 */

import { RUN_AFTER_STEPS } from '../systems/travel.js';

export const MOVE_STYLES = Object.freeze(['off', 'piece', 'weight', 'both']);

/** The style the wanderer moves in when none is asked for. */
export const DEFAULT_MOVE_STYLE = 'weight';

/** The style asked for in a query string (`?move=…`), or the default. */
export function moveStyleFrom(search) {
  const v = new URLSearchParams(search ?? '').get('move');
  return MOVE_STYLES.includes(v) ? v : DEFAULT_MOVE_STYLE;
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
  stepsPerHex: 2, // the cloak's swishes a hex
  lean: 0.16, // forward lean at full pace, at a run
  walkLean: 0.25, // how much of that lean (and of a lifted piece's tip) a walk keeps: it goes upright, and leans in as it becomes a run
  leanSpring: { w: 13, z: 0.42 }, // underdamped: it rocks back when the walk stops
  turnSpring: { w: 22, z: 0.9 },
  swingSpring: { w: 8.5, z: 0.22 }, // a lantern on a short chain
  swingPush: 0.055, // how far the lantern lags per (hex/s²) of acceleration
  swingSide: 0.045, // how far it swings out on a turn, per (rad/s × hex/s)
  swingMax: 0.65,
  trail: 0.055, // how far the cloak's hem hangs back at full walking pace (model units: the hem is 0.17 wide)
  trailStep: 0.012, // and how far it swishes with each footfall
  trailSide: 0.012, // how far it swings out on a turn, per rad/s
  trailMax: 0.09,
  trailSpring: { w: 10, z: 0.3 }, // cloth: it swings on past and settles when the walk stops
  strideHexes: 1, // hexes to one turn of the legs at a walk (1: one full cycle / two footsteps a hex, matching STEP_DELAY_MS 560 ms)
  runStrideHexes: 1, // hexes to one turn of the legs at a run (1: one full cycle / two strides a hex)
  strideEase: 18, // how fast the legs take up a walk and come to rest (per second)
  runAfter: RUN_AFTER_STEPS, // a walk along a route that has gone this many hexes without stopping becomes a run (synced with travel.js)
  runEase: 4, // how fast the walk becomes a run, and the run a walk again (per second)
  pace: 1.69, // hexes a second at a walk on open ground (travel.js stepDelay 560 ms + motion.js margin 30); main.js passes the real one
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

/**
 * @typedef {{ lift: number, lean: number, sx: number, sy: number, turn: number,
 *   swing: { fwd: number, side: number }, trail: { back: number, side: number }, rest: number,
 *   stride: { phase: number, amount: number, run: number },
 *   settling: boolean, landed: object | null }} Pose
 *   `trail`: how far the cloak's hem hangs behind and to the side (model units);
 *   `rest`: 1 standing still, 0 at a walk;
 *   `stride`: the legs' walk (the model's own poses, figureModels.js `STANCES.player`): `phase`, radians, a
 *   turn of the circle every GAIT.strideHexes hexes (a turn is two steps: the right leg leads at 0, the left
 *   half a turn behind), `amount`, 0 standing to 1 at full pace, and `run`, 0 at a walk to 1 at a run
 *   (GAIT.runAfter: a long walk along a route becomes one).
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
  const trailB = { x: 0, v: 0 };
  const trailS = { x: 0, v: 0 };
  const stride = { hexes: 0, cycles: 0, phase: 0, amount: 0, run: 0, gone: 0 }; // `hexes`: hexes walked in this stint; `cycles`: walk/run leg turns; `gone`: whole hexes walked since it last stood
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
    // (The stiffest of the springs: stepped more than about 40 ms at once it flies apart, and a phone drawing under 25 frames a
    // second saw the figure flung round, and the map redrawn for it, long after a step. Longer frames are taken in shorter steps.)
    for (let n = Math.max(1, Math.ceil(dt * 30 - 0.02)), i = 0; i < n; i++) spring(turn, target, GAIT.turnSpring, dt / n);
    const turnRate = dt > 0 ? (turn.x - before) / dt : 0;

    const pace = clamp(speed / walkPace, 0, 1.2);
    let lift = 0;
    let tip = 0;
    let sx = 1;
    let sy = 1;
    // A walk is upright: it keeps a share of the lean, and all of it at a run (stride.run, as it was a moment ago).
    const leanShare = weight ? GAIT.walkLean + (1 - GAIT.walkLean) * stride.run : 1;
    if (piece && glide) {
      const pose = piecePose(phase, byHand ? arcHand : arcH);
      ({ lift, sx, sy } = pose);
      tip = pose.tip * leanShare;
    }
    // (A figure with weight alone is not lifted: its walk's poses keep the lower boot on the ground, and the hips rise and sink with the step.)

    if (weight) {
      if (dt > 0) {
        spring(lean, GAIT.lean * pace * leanShare, GAIT.leanSpring, dt);
        // The lantern lags what the body does: it swings back as it speeds up, forward as it stops, out on a turn.
        spring(swingF, 0, GAIT.swingSpring, dt, -accel * GAIT.swingPush * GAIT.swingSpring.w ** 2 / 10);
        spring(swingS, 0, GAIT.swingSpring, dt, -turnRate * speed * GAIT.swingSide * GAIT.swingSpring.w ** 2 / 10);
        swingF.x = clamp(swingF.x, -GAIT.swingMax, GAIT.swingMax);
        swingS.x = clamp(swingS.x, -GAIT.swingMax, GAIT.swingMax);
      }
    }

    // The cloak's hem hangs back from the walk, swishes with each footfall, and swings out on a turn.
    if (dt > 0) {
      const step = glide ? GAIT.trailStep * Math.sin(2 * Math.PI * GAIT.stepsPerHex * phase) * clamp(pace, 0, 1) : 0;
      spring(trailB, GAIT.trail * clamp(pace, 0, 1) + step, GAIT.trailSpring, dt);
      spring(trailS, clamp(turnRate * GAIT.trailSide, -GAIT.trailMax, GAIT.trailMax) * clamp(pace, 0, 1), GAIT.trailSpring, dt);
      trailB.x = clamp(trailB.x, -GAIT.trailMax, GAIT.trailMax);
      trailS.x = clamp(trailS.x, -GAIT.trailMax, GAIT.trailMax);
    }

    // The legs walk at `strideHexes` (and lengthen to `runStrideHexes` at a run), and come to rest with
    // the feet side by side (a whole or half turn) whenever the walk stops.
    if (weight) {
      if (glide) {
        let whole = Math.floor(stride.hexes + 1e-6);
        if (last?.glide && phase < last.phase - 0.5) { whole += 1; stride.gone += 1; }
        const prev = stride.hexes;
        const next = whole + phase;
        const dHex = Math.max(0, next - prev);
        stride.hexes = next;
        const cyclesPerHex = (1 / GAIT.strideHexes) * (1 - stride.run) + (1 / GAIT.runStrideHexes) * stride.run;
        stride.cycles = (stride.cycles + dHex * cyclesPerHex) % 2;
      } else if (last?.glide) {
        stride.hexes = 0;
        stride.cycles = Math.round(stride.cycles * 2) / 2;
      }
      if (!glide) stride.gone = 0;
      stride.phase = (2 * Math.PI * stride.cycles) % (2 * Math.PI);
      const want = glide ? clamp(Math.max(pace, byHand ? 1 : 0), 0, 1) : 0;
      stride.amount += (want - stride.amount) * Math.min(1, dt * GAIT.strideEase);
      if (!glide && stride.amount < 0.002) stride.amount = 0;
      // A long walk becomes a run: the same round of the legs, in the run's poses.
      const runs = glide && !byHand && stride.gone + phase >= GAIT.runAfter ? 1 : 0;
      stride.run += (runs - stride.run) * Math.min(1, dt * GAIT.runEase);
      if (stride.amount === 0) stride.run = 0;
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
      || Math.abs(trailB.x) + Math.abs(trailS.x) + (Math.abs(trailB.v) + Math.abs(trailS.v)) * 0.1 > 0.0008
      || stride.amount > 0
      || Math.abs(wrapAngle(facing - turn.x)) > 0.004;

    last = { now, p, speed, phase, glide };
    return {
      lift,
      lean: (weight ? lean.x : 0) + tip,
      sx,
      sy,
      turn: turn.x,
      swing: { fwd: swingF.x, side: swingS.x },
      trail: { back: trailB.x, side: trailS.x },
      rest: glide ? 0 : 1 - clamp(pace * 2, 0, 1),
      stride: { phase: stride.phase, amount: stride.amount, run: stride.run },
      settling,
      landed,
    };
  }

  /** Forget the springs (after a jump home, a load). */
  function reset() {
    lean.x = 0; lean.v = 0; turn.x = NaN; turn.v = 0;
    swingF.x = 0; swingF.v = 0; swingS.x = 0; swingS.v = 0;
    trailB.x = 0; trailB.v = 0; trailS.x = 0; trailS.v = 0;
    stride.hexes = 0; stride.cycles = 0; stride.phase = 0; stride.amount = 0; stride.run = 0; stride.gone = 0;
    last = null;
  }

  return { style, sample, reset };
}
