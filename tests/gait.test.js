import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGait, DEFAULT_MOVE_STYLE, GAIT, hexPhase, moveDialsFrom, moveStyleFrom, nearLanding, piecePose } from '../src/render/gait.js';

const close = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps;

/** Walk `hexes` hexes east from (0,0), one glide a hex at `msPerHex`, then rest `restMs`; returns every pose. */
function walk(style, hexes = 4, msPerHex = 250, restMs = 3000, dt = 16) {
  const g = createGait(style);
  const poses = [];
  let now = 1000;
  for (let h = 0; h < hexes; h++) {
    for (let t = 0; t < msPerHex; t += dt) {
      const k = t / msPerHex;
      poses.push(g.sample(now, { from: { q: h, r: 0 }, to: { q: h + 1, r: 0 }, t: k, k, hop: 0 }, 0));
      now += dt;
    }
  }
  for (let t = 0; t < restMs; t += dt) { poses.push(g.sample(now, null, 0)); now += dt; }
  return poses;
}

test('the style comes from ?move=, and is weight unless it says otherwise', () => {
  assert.equal(DEFAULT_MOVE_STYLE, 'weight');
  assert.equal(moveStyleFrom('?move=piece'), 'piece');
  assert.equal(moveStyleFrom('?seed=3&move=both'), 'both');
  assert.equal(moveStyleFrom('?move=off'), 'off');
  assert.equal(moveStyleFrom('?move=bounce'), 'weight');
  assert.equal(moveStyleFrom(''), 'weight');
});

test('off draws nothing of its own', () => {
  assert.equal(createGait('off').sample(0, null, 0), null);
});

test('the phase runs 0..1 through a hex, carrying on from the hex before', () => {
  assert.equal(hexPhase(0.25), 0.25);
  assert.equal(hexPhase(-0.2), 0.8);
  assert.equal(hexPhase(1.4), 1);
});

test('a piece is on the ground and squashed at a landing, highest and level mid-hex', () => {
  const land = piecePose(0);
  assert.ok(close(land.lift, 0));
  assert.ok(land.sy < 1 && land.sx > 1);
  const mid = piecePose(0.5);
  assert.ok(close(mid.lift, GAIT.arc));
  assert.equal(mid.sy, 1);
  assert.equal(nearLanding(0.5), 0);
});

test('a figure with weight keeps its feet on the ground: nothing lifts or squashes it, and it raises no dust', () => {
  const poses = walk('weight', 4);
  assert.ok(poses.every((p) => p.lift === 0 && p.sx === 1 && p.sy === 1 && !p.landed));
  assert.ok(walk('both', 2).some((p) => p.lift > 0.05), 'both still lifts it, as a piece');
});

test('a piece lands once on every hex it crosses', () => {
  const landed = walk('piece', 4).filter((p) => p.landed);
  assert.deepEqual(landed.map((p) => p.landed.q), [1, 2, 3, 4]);
});

test('weight walks nearly upright, leans into a run, rocks back when it stops, and settles', () => {
  const far = GAIT.runAfter + 6;
  const poses = walk('weight', far);
  const walking = poses.slice(16, Math.min(3, GAIT.runAfter) * 16 - 1);
  assert.ok(walking.every((p) => p.lean > 0.02 && p.lean < GAIT.lean * 0.5), 'a walk leans a little');
  assert.ok(poses.slice((far - 1) * 16, far * 16).every((p) => p.lean > GAIT.lean * 0.9), 'a run leans in');
  const after = poses.slice(far * 16);
  assert.ok(Math.min(...after.map((p) => p.lean)) < 0, 'rocks back past upright when it stops');
  assert.ok(Math.abs(poses.at(-1).lean) < 0.003 && !poses.at(-1).settling, 'settles');
});

test('the lantern swings back as it sets off and forward as it stops, within its limit', () => {
  const poses = walk('weight', 5);
  assert.ok(Math.min(...poses.slice(0, 15).map((p) => p.swing.fwd)) < -0.02, 'lags as it sets off');
  assert.ok(Math.max(...poses.slice(5 * 16, 5 * 16 + 30).map((p) => p.swing.fwd)) > 0.02, 'swings on as it stops');
  assert.ok(poses.every((p) => Math.abs(p.swing.fwd) <= GAIT.swingMax));
});

test('the turn eases round the short way', () => {
  const g = createGait('weight');
  g.sample(0, null, 3.0);
  const p = g.sample(16, null, -3.0); // 0.28 rad away going through ±π
  assert.ok(p.turn > 3.0, 'turns through π, not back through 0');
  let last = p;
  for (let t = 32; t < 1500; t += 16) last = g.sample(t, null, -3.0);
  assert.ok(close(Math.cos(last.turn), Math.cos(-3.0), 1e-3) && close(Math.sin(last.turn), Math.sin(-3.0), 1e-3));
});

test('the pace and arc dials read from the address, in range only', () => {
  assert.deepEqual(moveDialsFrom('?move=piece&pace=360&arc=0.16'), { pace: 360, arc: 0.16 });
  assert.deepEqual(moveDialsFrom('?pace=20&arc=2'), { pace: null, arc: null });
  assert.deepEqual(moveDialsFrom(''), { pace: null, arc: null });
});

test('a higher arc lifts the piece higher', () => {
  const lift = (arc) => {
    const g = createGait('piece', { arc });
    g.sample(0, { from: { q: 0, r: 0 }, to: { q: 1, r: 0 }, t: 0.4, k: 0.4, hop: 0 }, 0);
    return g.sample(16, { from: { q: 0, r: 0 }, to: { q: 1, r: 0 }, t: 0.5, k: 0.5, hop: 0 }, 0).lift;
  };
  assert.ok(close(lift(0.16), 0.16) && close(lift(null), GAIT.arc));
});

test("the cloak's hem hangs back on a walk, swings on past when it stops, and settles", () => {
  for (const style of ['piece', 'weight', 'both']) {
    const poses = walk(style, 5);
    assert.ok(poses.slice(40, 70).every((p) => p.trail.back > 0.02), `${style}: hangs behind the walk`);
    assert.ok(Math.min(...poses.slice(5 * 16).map((p) => p.trail.back)) < 0, `${style}: swings forward past the feet when it stops`);
    assert.ok(poses.every((p) => Math.abs(p.trail.back) <= GAIT.trailMax && Math.abs(p.trail.side) <= GAIT.trailMax));
    assert.ok(Math.abs(poses.at(-1).trail.back) < 0.001 && !poses.at(-1).settling, `${style}: settles`);
  }
});

test('a long walk becomes a run, and a short one does not', () => {
  assert.ok(walk('weight', GAIT.runAfter).every((p) => p.stride.run === 0), 'a walk no longer than that stays a walk');
  const far = GAIT.runAfter + 6;
  const poses = walk('weight', far);
  const per = Math.ceil(250 / 16);
  assert.ok(poses.slice(0, GAIT.runAfter * per - 1).every((p) => p.stride.run === 0), 'it sets off at a walk');
  const late = poses.slice((far - 1) * per, far * per);
  assert.ok(late.every((p) => p.stride.run > 0.9 && p.stride.run <= 1), 'and is running by the end');
  const runs = poses.map((p) => p.stride.run);
  assert.ok(runs.slice(0, far * per).every((r, i) => i === 0 || r >= runs[i - 1]), 'it takes the run up by degrees');
  assert.equal(poses.at(-1).stride.run, 0, 'standing, it is not running');
  // A step by hand is never a run, however many are taken one after the other.
  const g = createGait('weight');
  let now = 0;
  for (let h = 0; h < far; h++) for (let t = 0; t < 250; t += 16) { const k = t / 250; assert.equal(g.sample(now, { from: { q: h, r: 0 }, to: { q: h + 1, r: 0 }, t: k, k, hop: 0.06 }, 0).stride.run, 0); now += 16; }
  assert.ok(walk('piece', far).every((p) => p.stride.run === 0), 'a piece is carried');
});

test('the figure is at rest only when it stands still', () => {
  const poses = walk('weight', 3);
  assert.ok(poses.slice(0, 3 * 16).every((p) => p.rest === 0), 'not while it walks');
  assert.equal(poses.at(-1).rest, 1);
  assert.equal(createGait('both').sample(0, null, 0).rest, 1, 'standing from the start');
});

test('the legs walk a step a hex, and come to rest with the feet together when the walk stops', () => {
  for (const style of ['weight', 'both']) {
    const poses = walk(style, 5);
    const walking = poses.slice(40, 70);
    assert.ok(walking.every((p) => p.stride.amount > 0.8 && p.stride.amount <= 1), `${style}: at full stride in the walk`);
    assert.ok(walking.every((p) => p.stride.phase >= 0 && p.stride.phase <= 2 * Math.PI), `${style}: a turn of the circle is two steps`);
    assert.ok(new Set(walking.map((p) => p.stride.phase.toFixed(2))).size > 10, `${style}: the phase moves on`);
    assert.equal(poses.at(-1).stride.amount, 0, `${style}: the legs come to rest`);
    for (const hexes of [1, 2, 3, 4]) {
      const end = walk(style, hexes).at(-1).stride.phase / Math.PI;
      assert.ok(Math.abs(end - Math.round(end)) < 1e-6, `${style}: after ${hexes} hexes the feet are side by side (a whole or half turn)`);
    }
    assert.ok(!poses.at(-1).settling, `${style}: and the repaints stop`);
  }
  assert.ok(walk('piece', 3).every((p) => p.stride.amount === 0), 'a piece is carried: its legs hold still');
  assert.equal(createGait('both').sample(0, null, 0).stride.amount, 0, 'standing from the start');
});

test('on a slow phone too the figure turns once, calmly, and is soon at rest', () => {
  for (const ms of [16, 33, 42, 50, 100]) {
    const gait = createGait('weight');
    let now = 0;
    const from = { q: 0, r: 0 };
    const to = { q: 1, r: 0 };
    gait.sample(now, null, 1.2);
    let most = 0;
    for (let t = 0; t < 560; t += ms) { now += ms; most = Math.max(most, Math.abs(gait.sample(now, { from, to, t: t / 560, k: t / 560 }, 0).turn)); }
    assert.ok(most <= 1.2, `${ms} ms a frame: flung round to ${most}`);
    let pose;
    const still = now;
    do { now += ms; pose = gait.sample(now, null, 0); } while (pose.settling && now - still < 9000);
    // (It is the settling that has the map drawn again every frame: main.js poseNow. A step is clamped to 50 ms, so at 100 it takes twice as long.)
    assert.ok(now - still < 5000, `${ms} ms a frame: still moving after ${now - still} ms`);
  }
});
