import test from 'node:test';
import assert from 'node:assert/strict';
import { drawWater } from '../src/render/oceanMarks.js';

/** The longest straight piece of foam in a whirlpool, `time` seconds after the page was opened. */
function longest(time) {
  let last = null, most = 0;
  const own = {
    beginPath() { last = null; },
    lineTo(x, y) { if (last) most = Math.max(most, Math.hypot(x - last[0], y - last[1])); last = [x, y]; },
    createRadialGradient: () => ({ addColorStop() {} }),
  };
  const c = new Proxy(own, { get: (o, k) => o[k] ?? (() => {}), set: () => true });
  const field = { pools: [{ at: { q: 0, r: 0 }, spin: 1 }], arrows: [], storm: [], peaks: [] };
  drawWater(c, a => ({ x: 90 * (a.q + a.r / 2), y: 50 * a.r }), field, { at: { q: 0, r: 0 } }, 90, time, () => true);
  return most;
}

test('a whirlpool keeps its shape however long the page has been open', () => {
  assert.ok(longest(0) > 0);
  for (const time of [60, 2700, 36000]) assert.ok(longest(time) < 0.6, `${time} s: ${longest(time).toFixed(2)}`);
});
