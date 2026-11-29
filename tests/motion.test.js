/**
 * Travel motion (larger-world pass): the token's glide between hexes and
 * the camera's glide are presentation only; these are their pure helpers.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { easeInOut, progress, lerpPoint, tokenPoint, HOP, STEP_GLIDE_MS } from '../src/render/motion.js';
import { STEP_DELAY_MS } from '../src/systems/travel.js';

test('easing starts and ends still, is symmetric, and clamps', () => {
  assert.equal(easeInOut(0), 0);
  assert.equal(easeInOut(1), 1);
  assert.equal(easeInOut(0.5), 0.5);
  assert.ok(Math.abs(easeInOut(0.25) + easeInOut(0.75) - 1) < 1e-12);
  assert.equal(easeInOut(-1), 0);
  assert.equal(easeInOut(2), 1);
  for (let t = 0; t < 1; t += 0.05) assert.ok(easeInOut(t + 0.05) >= easeInOut(t), 'never goes back');
});

test('progress runs 0..1 over the duration', () => {
  assert.equal(progress(100, 200, 100), 0);
  assert.equal(progress(100, 200, 200), 0.5);
  assert.equal(progress(100, 200, 900), 1);
  assert.equal(progress(100, 200, 50), 0);
  assert.equal(progress(100, 0, 100), 1, 'no duration: already there');
});

test('the token glides from hex to hex and hops at mid-step', () => {
  const a = { x: 0, y: 0 };
  const b = { x: 100, y: 0 };
  assert.deepEqual(lerpPoint(a, b, 0.25), { x: 25, y: 0 });
  assert.deepEqual(tokenPoint(a, b, 0, 40), { x: 0, y: 0 });
  const end = tokenPoint(a, b, 1, 40);
  assert.ok(Math.abs(end.x - 100) < 1e-9 && Math.abs(end.y) < 1e-9);
  const mid = tokenPoint(a, b, 0.5, 40);
  assert.equal(mid.x, 50);
  assert.ok(Math.abs(mid.y + HOP * 40) < 1e-9, 'up by the hop');
});

test('a glide ends before the next step of a walk', () => {
  assert.ok(STEP_GLIDE_MS < STEP_DELAY_MS);
});
