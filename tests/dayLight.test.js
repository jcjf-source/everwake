import test from 'node:test';
import assert from 'node:assert/strict';
import { dayLightAt, hourOf, DEFAULT_TURN, DAY_TURNS } from '../src/render/dayLight.js';

const TURNS_PER_DAY = DAY_TURNS;

test('turn 0 is six in the morning, and a day of turns comes round to it again', () => {
  assert.equal(hourOf(0), 6);
  assert.equal(hourOf(TURNS_PER_DAY), 6);
  assert.equal(hourOf(TURNS_PER_DAY / 2), 18);
  assert.deepEqual(dayLightAt(3), dayLightAt(3 + TURNS_PER_DAY * 5));
});

test('the default turn is the afternoon look the map always had', () => {
  const d = dayLightAt(DEFAULT_TURN);
  assert.deepEqual(d.sun, [0xff, 0xdf, 0xb0]);
  assert.deepEqual(d.sky, [0x9f, 0xb4, 0xc4]);
  assert.equal(d.power, 1.75);
  assert.equal(d.night, 0);
  const len = Math.hypot(-17, 15, 7);
  assert.ok(Math.abs(d.from[0] + 17 / len) < 1e-9 && Math.abs(d.from[1] - 15 / len) < 1e-9);
});

test('night is dark but lit, day is bright, and every turn of the day is a sound light', () => {
  const noon = dayLightAt(26); // 12:30
  const midnight = dayLightAt(72); // 00:00
  assert.equal(midnight.night, 1);
  assert.ok(midnight.power < noon.power / 2 && midnight.power > 0.3, 'moonlight: dim, not black');
  for (let turn = 0; turn < TURNS_PER_DAY; turn += 0.25) {
    const d = dayLightAt(turn);
    assert.ok(Math.abs(Math.hypot(...d.from) - 1) < 1e-9, 'a unit direction');
    assert.ok(d.from[1] > 0.2, `the light stays above the ground at turn ${turn}`);
    assert.ok(d.power > 0.3 && d.power < 2 && d.night >= 0 && d.night <= 1 && d.glow >= 0 && d.glow <= 1);
    for (const c of [...d.sun, ...d.sky]) assert.ok(c >= 0 && c <= 255);
  }
});

test('the light moves by small steps from one turn to the next', () => {
  for (let turn = 0; turn < TURNS_PER_DAY; turn++) {
    const a = dayLightAt(turn);
    const b = dayLightAt(turn + 1);
    assert.ok(Math.abs(a.power - b.power) < 0.4, `no jump in strength after turn ${turn}`);
    assert.ok(a.from[0] * b.from[0] + a.from[1] * b.from[1] + a.from[2] * b.from[2] > 0.7, `no jump in the sun's place after turn ${turn}`);
  }
});
