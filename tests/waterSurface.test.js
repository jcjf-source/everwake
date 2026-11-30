/**
 * The water's surface (render/glTerrain.js waterSurfaceArrays): one mesh over all the water in view,
 * with no seam where two water hexes meet.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { waterSurfaceArrays } from '../src/render/glTerrain.js';

const SQ3 = Math.sqrt(3);
const water = (q, r, level, colour = [0.1, 0.2, 0.3]) => ({ h: { q, r }, x: SQ3 * (q + r / 2), z: 1.5 * r, level, r: colour[0], g: colour[1], b: colour[2], veil: 0 });

test('each water hex is 24 triangles, facing up', () => {
  const a = waterSurfaceArrays([water(0, 0, 3)], () => false);
  assert.equal(a.position.length / 3, 24 * 3);
  // Counter-clockwise from above: the cross product of each triangle's edges points up (+y).
  for (let i = 0; i < a.position.length; i += 9) {
    const [x0, , z0, x1, , z1, x2, , z2] = a.position.slice(i, i + 9);
    const cy = (z1 - z0) * (x2 - x0) - (x1 - x0) * (z2 - z0);
    assert.ok(cy > 0, `triangle ${i / 9} faces up`);
  }
});

test('where two water hexes meet, both give each shared point the same colour, depth and distance to shore', () => {
  const deep = water(0, 0, 3, [0.05, 0.1, 0.2]);
  const shallow = water(1, 0, 0, [0.3, 0.5, 0.5]);
  const land = (h) => h.q === 2 && h.r === 0;
  const a = waterSurfaceArrays([deep, shallow], land);
  const seen = new Map();
  for (let v = 0; v < a.position.length / 3; v++) {
    const key = `${Math.round(a.position[v * 3] * 1000)},${Math.round(a.position[v * 3 + 2] * 1000)}`;
    const values = [...a.color.slice(v * 3, v * 3 + 3), a.aShoreD[v], a.aLevel[v]].map((n) => Math.round(n * 1e6));
    if (seen.has(key)) assert.deepEqual(values, seen.get(key), `point ${key}`);
    else seen.set(key, values);
  }
  // On the shared edge the colour is half and half, and the level between.
  const edgeX = SQ3 / 2;
  const onEdge = [...seen.entries()].filter(([k]) => Math.abs(Number(k.split(',')[0]) / 1000 - edgeX) < 1e-3);
  assert.ok(onEdge.length >= 3);
  for (const [, v] of onEdge) assert.equal(v[4], Math.round(1.5 * 1e6));
  // Next to land the distance falls to 0 at its edge; far from it, it is capped.
  assert.ok(Math.min(...a.aShoreD) < 1e-6);
  assert.equal(Math.max(...waterSurfaceArrays([deep], () => false).aShoreD), 2);
});
