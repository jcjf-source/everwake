/**
 * The water's surface (render/glTerrain.js waterSurfaceArrays): one mesh over all the water in view,
 * with no seam where two water hexes meet, shoaling to known land and pointing the way to it.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { waterSurfaceArrays, waterSurfaceBuffers, WATER_POINTS, WATER_INDICES, terrainPadding } from '../src/render/glTerrain.js';

const SQ3 = Math.sqrt(3);
const water = (q, r, level) => ({ h: { q, r }, x: SQ3 * (q + r / 2), z: 1.5 * r, level, veil: 0 });
const near = (a, b) => Math.abs(a - b) < 1e-6; // the buffers are 32-bit floats

test('each water hex is 24 triangles over 19 points, facing up', () => {
  const a = waterSurfaceArrays([water(0, 0, 3)], () => false);
  assert.equal(a.position.length / 3, WATER_POINTS);
  assert.equal(a.index.length, WATER_INDICES);
  assert.equal(a.index.length / 3, 24);
  assert.equal(a.aShoreDir.length, WATER_POINTS * 2);
  const at = (i) => [a.position[i * 3], a.position[i * 3 + 2]];
  // Counter-clockwise from above: the cross product of each triangle's edges points up (+y).
  let area = 0;
  for (let i = 0; i < a.index.length; i += 3) {
    const [x0, z0] = at(a.index[i]);
    const [x1, z1] = at(a.index[i + 1]);
    const [x2, z2] = at(a.index[i + 2]);
    const cy = (z1 - z0) * (x2 - x0) - (x1 - x0) * (z2 - z0);
    assert.ok(cy > 0, `triangle ${i / 3} faces up`);
    area += cy / 2;
  }
  // Together they cover the hex and no more (a hex of circumradius 1).
  assert.ok(Math.abs(area - (3 * SQ3) / 2) < 1e-5, `the triangles cover the hex (${area})`);
  assert.ok(a.normal.every((n, i) => n === (i % 3 === 1 ? 1 : 0)), 'every normal points up');
});

test('where two water hexes meet, both give each shared point the same depth, distance and way to shore', () => {
  const deep = water(0, 0, 3);
  const shallow = water(1, 0, 0);
  const land = (h) => h.q === 2 && h.r === 0;
  const a = waterSurfaceArrays([deep, shallow], land);
  const seen = new Map();
  let shared = 0;
  for (let v = 0; v < a.position.length / 3; v++) {
    const key = `${Math.round(a.position[v * 3] * 1000)},${Math.round(a.position[v * 3 + 2] * 1000)}`;
    const values = [a.aDepth[v], a.aShoreD[v], a.aShoreDir[v * 2], a.aShoreDir[v * 2 + 1], a.aVeil[v]].map((n) => Math.round(n * 1e6));
    if (seen.has(key)) { shared += 1; assert.deepEqual(values, seen.get(key), `point ${key}`); }
    else seen.set(key, values);
  }
  assert.equal(shared, 3, 'the edge between them: its two corners and its middle');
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
  assert.ok(a.aDepth.every((d) => near(d, 1.8)));
  assert.ok(a.aShoreDir.every((n) => n === 0));
});

test('buffers with room to spare are filled in place, hex by hex, and too small a buffer is refused', () => {
  const waters = [water(0, 0, 3), water(1, 0, 0)];
  const land = (h) => h.q === 2 && h.r === 0;
  const exact = waterSurfaceArrays(waters, land);
  const room = waterSurfaceBuffers(8);
  assert.equal(waterSurfaceArrays(waters, land, room), room);
  for (const name of ['position', 'aVeil', 'aShoreD', 'aDepth', 'aShoreDir']) {
    assert.deepEqual([...room[name].subarray(0, exact[name].length)], [...exact[name]], name);
  }
  // The index is a fixed pattern, the same for every hex, so it is right before anything is filled.
  assert.deepEqual([...room.index.subarray(0, exact.index.length)], [...exact.index]);
  assert.equal(room.index[WATER_INDICES * 7], WATER_POINTS * 7, 'the eighth hex starts at its own centre');
  assert.throws(() => waterSurfaceArrays(waters, land, waterSurfaceBuffers(1)), RangeError);
});

test('the terrain is filled further past the edge at small hex sizes', () => {
  assert.ok(terrainPadding(19) > terrainPadding(64));
  assert.ok(terrainPadding(200) >= 2 && terrainPadding(4) <= 6);
});
