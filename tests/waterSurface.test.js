/**
 * The water's surface (render/glTerrain.js waterSurfaceArrays): one mesh over all the water in view,
 * with no seam where two water hexes meet, shoaling to known land and pointing the way to it.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { waterSurfaceArrays } from '../src/render/glTerrain.js';

const SQ3 = Math.sqrt(3);
const water = (q, r, level) => ({ h: { q, r }, x: SQ3 * (q + r / 2), z: 1.5 * r, level, veil: 0 });

test('each water hex is 24 triangles, facing up', () => {
  const a = waterSurfaceArrays([water(0, 0, 3)], () => false);
  assert.equal(a.position.length / 3, 24 * 3);
  assert.equal(a.aShoreDir.length, 24 * 3 * 2);
  // Counter-clockwise from above: the cross product of each triangle's edges points up (+y).
  for (let i = 0; i < a.position.length; i += 9) {
    const [x0, , z0, x1, , z1, x2, , z2] = a.position.slice(i, i + 9);
    const cy = (z1 - z0) * (x2 - x0) - (x1 - x0) * (z2 - z0);
    assert.ok(cy > 0, `triangle ${i / 9} faces up`);
  }
});

test('where two water hexes meet, both give each shared point the same depth, distance and way to shore', () => {
  const deep = water(0, 0, 3);
  const shallow = water(1, 0, 0);
  const land = (h) => h.q === 2 && h.r === 0;
  const a = waterSurfaceArrays([deep, shallow], land);
  const seen = new Map();
  for (let v = 0; v < a.position.length / 3; v++) {
    const key = `${Math.round(a.position[v * 3] * 1000)},${Math.round(a.position[v * 3 + 2] * 1000)}`;
    const values = [a.aDepth[v], a.aShoreD[v], a.aShoreDir[v * 2], a.aShoreDir[v * 2 + 1], a.aVeil[v]].map((n) => Math.round(n * 1e6));
    if (seen.has(key)) assert.deepEqual(values, seen.get(key), `point ${key}`);
    else seen.set(key, values);
  }
  // Land's edge: no depth to speak of, distance 0, and the way to it points east (+x), where the land is.
  const atLand = [...seen.entries()].filter(([, v]) => v[1] === 0);
  assert.ok(atLand.length >= 3);
  for (const [, v] of atLand) {
    assert.ok(v[0] <= 0.12 * 1e6 + 1, 'it shoals to land');
    assert.equal(v[2], 1e6, 'towards the land');
    assert.equal(v[3], 0);
  }
  // Out in the deep hex's middle: deep, and far from land.
  const middle = seen.get('0,0');
  assert.ok(middle[0] > 1.0e6 && middle[1] > 1.5e6);
});

test('with no known land near, the water is its full depth, the distance capped, and no way to shore', () => {
  const a = waterSurfaceArrays([water(0, 0, 3)], () => false);
  assert.equal(Math.max(...a.aShoreD), 2);
  assert.ok(a.aDepth.every((d) => Math.abs(d - 1.8) < 1e-9));
  assert.ok(a.aShoreDir.every((n) => n === 0));
});
