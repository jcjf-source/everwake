/**
 * Travel motion (larger-world pass): the token's glide between hexes and
 * the camera's glide are presentation only; these are their pure helpers.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  easeInOut, easeIn, easeOut, glideEase, glideKind, chain, followShare, progress, lerpPoint, tokenPoint,
  HOP, hopOf, glideMs,
} from '../src/render/motion.js';
import { RUN_AFTER_STEPS, RUN_DELAY_MS, RUN_RAMP_STEPS, STEP_DELAY_MS, stepDelay } from '../src/systems/travel.js';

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

test('a single step by hand takes a calmer, longer glide than a route step', () => {
  for (const cost of [1, 2, 3, 4]) assert.ok(glideMs(stepDelay(cost), false) > glideMs(stepDelay(cost), true));
});

test('a walk eases in on its first hex, keeps a steady pace, and eases out on its last', () => {
  assert.equal(glideKind(false, false), 'both', 'a step by hand');
  assert.equal(glideKind(false, true), 'in');
  assert.equal(glideKind(true, true), 'steady');
  assert.equal(glideKind(true, false), 'out');
  for (const kind of ['both', 'in', 'steady', 'out']) {
    assert.equal(glideEase(kind, 0), 0);
    assert.equal(glideEase(kind, 1), 1);
    for (let t = 0; t < 1; t += 0.05) assert.ok(glideEase(kind, t + 0.05) >= glideEase(kind, t), `${kind} never goes back`);
  }
  assert.equal(glideEase('steady', 0.3), 0.3);
  // Where one kind hands over to the next, the pace is the steady one: no lurch between hexes.
  const d = 1e-4;
  assert.ok(easeIn(d) / d < 0.01, 'starts from rest');
  assert.ok(Math.abs((1 - easeIn(1 - d)) / d - 1) < 0.01, 'ends at walking pace');
  assert.ok(Math.abs(easeOut(d) / d - 1) < 0.01, 'starts at walking pace');
  assert.ok((1 - easeOut(1 - d)) / d < 0.01, 'comes to rest');
});

test('a step taken mid-glide carries on from where the token was', () => {
  assert.equal(chain(0, 0.1), -0.1, 'a tenth of a hex short of the hex it leaves');
  assert.equal(chain(1, 0.1), 1);
  assert.equal(chain(0.5), 0.5, 'from rest: unchanged');
  // The glide outlasts the pause between steps, so the next step finds the token moving.
  for (const cost of [1, 2, 3, 4]) assert.ok(glideMs(stepDelay(cost), true) > stepDelay(cost));
  const a = { x: 0, y: 0 };
  const b = { x: 100, y: 0 };
  assert.equal(tokenPoint(a, b, 0, 40, chain(0, 0.1)).x, -10);
});

test('the following camera closes on its target without overshooting', () => {
  assert.equal(followShare(0), 0);
  assert.ok(followShare(16) > 0 && followShare(16) < followShare(32));
  assert.ok(followShare(1e6) <= 1);
  // Two short frames close as much as one long one.
  assert.ok(Math.abs(1 - (1 - followShare(10)) ** 2 - followShare(20)) < 1e-12);
});

test('costly ground is slower to cross', () => {
  assert.equal(stepDelay(1), STEP_DELAY_MS);
  assert.equal(stepDelay(), STEP_DELAY_MS);
  assert.ok(stepDelay(2) > stepDelay(1) && stepDelay(3) > stepDelay(2) && stepDelay(4) > stepDelay(3));
  assert.equal(stepDelay(9), stepDelay(4), 'no slower than the slowest ground');
  assert.equal(stepDelay(Infinity), STEP_DELAY_MS);
  assert.equal(stepDelay(undefined), STEP_DELAY_MS);
});

test('a long walk ramps smoothly from walking pace down to running pace', () => {
  assert.equal(stepDelay(1, 0), STEP_DELAY_MS);
  assert.equal(stepDelay(1, RUN_AFTER_STEPS), STEP_DELAY_MS);
  if (RUN_RAMP_STEPS > 1) {
    const mid = stepDelay(1, RUN_AFTER_STEPS + 1);
    assert.ok(mid < STEP_DELAY_MS && mid > RUN_DELAY_MS, 'ramps partway down between walk and run');
  }
  assert.equal(stepDelay(1, RUN_AFTER_STEPS + RUN_RAMP_STEPS), RUN_DELAY_MS);
  assert.equal(stepDelay(1, RUN_AFTER_STEPS + RUN_RAMP_STEPS + 10), RUN_DELAY_MS);
  assert.ok(stepDelay(2, RUN_AFTER_STEPS + RUN_RAMP_STEPS) > RUN_DELAY_MS, 'costly ground stays slightly slower at a run');
});

test('a step by hand hops; a walk glides level', () => {
  assert.equal(hopOf('both'), HOP);
  for (const kind of ['in', 'steady', 'out']) assert.equal(hopOf(kind), 0, kind);
  const level = tokenPoint({ x: 0, y: 0 }, { x: 40, y: 0 }, 0.5, 40, 0.5, hopOf('steady'));
  assert.deepEqual(level, { x: 20, y: 0 });
});
