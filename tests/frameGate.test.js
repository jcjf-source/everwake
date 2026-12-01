import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFrameGate } from '../src/core/frameGate.js';

/** Frame times (ms) of a display at `hz` for `seconds`, rounded as `round` (Firefox: to the millisecond). */
function frames(hz, seconds, round = (t) => t) {
  const out = [];
  for (let i = 1; i <= hz * seconds; i++) out.push(round((i * 1000) / hz));
  return out;
}

/** The gaps between the frames `due` lets through, counted in display frames. */
function gapsIn(times, fps) {
  const due = createFrameGate();
  const taken = [];
  times.forEach((t, i) => { if (due(t, fps)) taken.push(i); });
  return taken.slice(1).map((n, i) => n - taken[i]);
}

test('30 a second on a 60 Hz screen is every other frame, also with times rounded to the ms', () => {
  for (const round of [(t) => t, Math.round, Math.floor]) {
    const gaps = gapsIn(frames(60, 2, round), 30);
    assert.ok(gaps.length >= 58);
    assert.ok(gaps.every((g) => g === 2), `uneven: ${gaps.join(',')}`);
  }
});

test('30 a second on a 120 Hz screen is every fourth frame', () => {
  const gaps = gapsIn(frames(120, 2, Math.round), 30);
  assert.ok(gaps.every((g) => g === 4), `uneven: ${gaps.join(',')}`);
});

test('20 a second on a 60 Hz screen is every third frame', () => {
  const gaps = gapsIn(frames(60, 2, Math.round), 20);
  assert.ok(gaps.every((g) => g === 3), `uneven: ${gaps.join(',')}`);
});

test('the old check (now - last >= interval) was uneven with rounded times', () => {
  let last = -Infinity;
  const taken = [];
  frames(60, 1, Math.round).forEach((t, i) => { if (t - last >= 1000 / 30) { last = t; taken.push(i); } });
  const gaps = taken.slice(1).map((n, i) => n - taken[i]);
  assert.ok(gaps.some((g) => g === 3), 'expected some dropped frames from the old check');
});

test('after a stall it starts afresh instead of rushing to catch up', () => {
  const due = createFrameGate();
  assert.ok(due(0, 30));
  assert.ok(due(1000, 30)); // a second's pause
  assert.equal(due(1016, 30), false);
  assert.ok(due(1033, 30));
});
