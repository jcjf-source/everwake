import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lightningAt } from '../src/render/weatherArt.js';

test('lightning is a pure function of time: brief flashes, some periods without', () => {
  let flashes = 0;
  const periodsWithStrike = new Set();
  for (let t = 0; t < 700; t += 0.05) {
    const a = lightningAt(t);
    assert.deepEqual(a, lightningAt(t));
    if (!a) continue;
    flashes++;
    periodsWithStrike.add(a.period);
    assert.ok(a.strength > 0 && a.strength <= 1);
    assert.ok(a.x >= 0.15 && a.x <= 0.85);
  }
  assert.ok(flashes > 0);
  // 100 periods of 7 seconds: some, but not all, have a strike.
  assert.ok(periodsWithStrike.size > 30 && periodsWithStrike.size < 100, `${periodsWithStrike.size}`);
});
