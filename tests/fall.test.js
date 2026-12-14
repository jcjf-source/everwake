import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FALL, FALL_STILL, FALL_ANGLE, LAMP_OUT, fallPose, fallCamera, fallGloom, fallLength } from '../src/render/fall.js';

test('the figure stands at the start of a fall and lies nearly flat at the end, lamp out', () => {
  const start = fallPose(0);
  assert.ok(Math.abs(start.angle) < 1e-12);
  assert.equal(start.lamp, true);
  const end = fallPose(FALL.topple);
  assert.ok(Math.abs(end.angle - FALL_ANGLE) < 1e-9);
  assert.equal(end.lamp, false);
  assert.ok(end.sy < 0.3 && end.lean > 2);
  assert.ok(end.bright < start.bright);
  // Past the topple it stays down.
  assert.deepEqual(fallPose(FALL.topple * 3), end);
});

test('the fall runs once through over the topple, and the lantern goes out as it meets the ground', () => {
  assert.equal(fallPose(0).t, 0);
  assert.equal(fallPose(FALL.topple / 2).t, 0.5);
  assert.equal(fallPose(FALL.topple * 2).t, 1);
  assert.equal(fallPose(0, FALL_STILL).t, 1);
  assert.equal(fallPose(FALL.topple * (LAMP_OUT - 0.01)).lamp, true);
  assert.equal(fallPose(FALL.topple * (LAMP_OUT + 0.01)).lamp, false);
  // The figure is down before the screen is dark.
  assert.ok(FALL.topple < FALL.dark && FALL.zoom < FALL.dark);
});

test('the fall sways back first, then goes forward', () => {
  assert.ok(fallPose(FALL.topple * 0.14).angle < 0);
  assert.ok(fallPose(FALL.topple * 0.7).angle > 0.2);
});

test('the squash keeps the toppling figure about its own length', () => {
  for (const k of [0.3, 0.5, 0.7]) {
    const ms = FALL.topple * k;
    const p = fallPose(ms);
    const len = Math.hypot(p.lean * p.sy, p.sy);
    assert.ok(len > 0.75 && len <= 1.0001, `length ${len} at ${ms}`);
  }
});

test('with reduced motion the figure is already down', () => {
  assert.equal(fallPose(0, FALL_STILL).angle, FALL_ANGLE);
});

test('the camera closes in on where the player fell, never past its closest zoom', () => {
  const from = { x: 0, y: 0, zoom: 1, minZoom: 0.6, maxZoom: 2.5, bounds: null };
  const at = { x: 100, y: -40 };
  assert.deepEqual(fallCamera(from, at, 0), from);
  const end = fallCamera(from, at, FALL.zoom);
  assert.equal(end.x, 100);
  assert.equal(end.y, -40);
  assert.ok(end.zoom > 1.8 && end.zoom <= 2.5);
  assert.ok(fallCamera({ ...from, zoom: 2.4 }, at, FALL.zoom).zoom <= 2.5);
  // Already in close: it does not pull back.
  assert.equal(fallCamera({ ...from, zoom: 2.5 }, at, FALL.zoom / 2).zoom, 2.5);
});

test('the gloom grows with the close-in, and the whole fall ends after the fade', () => {
  assert.equal(fallGloom(0), 0);
  assert.equal(fallGloom(FALL.zoom), 1);
  assert.equal(fallLength(), FALL.dark + FALL.fade);
  assert.ok(fallLength(FALL_STILL) < fallLength());
});
