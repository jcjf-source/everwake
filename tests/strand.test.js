/** Where the Reach's sea meets its land (render/strand.js), and the water's mesh carrying it (glTerrain.js). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shoreOf, strandAt } from '../src/render/strand.js';
import { waterSurfaceArrays, waterSurfaceBuffers, WATER_POINTS } from '../src/render/glTerrain.js';

const SQ3 = Math.sqrt(3);
const sand = shoreOf('sand', [0.5, 0.3, 0.2], 0.2);
const cliff = shoreOf('rocky', [0.2, 0.2, 0.2], 0.5);
const at = (away, shores) => [...strandAt(new Float64Array(5), away, shores, shores.length)];

test('a beach is widest in the bay between two hexes, and is not there off open water', () => {
  const [r, g, b, point, top] = at([0], [sand]);
  assert.deepEqual([r, g, b, top], [0.5, 0.3, 0.2, 0.2]);
  assert.ok(point > 0.1);
  const bay = at([0, 0], [sand, sand])[3];
  assert.ok(bay > point * 1.5, `${bay} against ${point}`);
  // The water left past the beach is still most of the hex (0.866 from its edge to its middle).
  assert.ok(bay < 0.6);
  assert.deepEqual(at([], []), [0, 0, 0, 0, 0]);
  assert.deepEqual(at([1.4], [sand]), [0, 0, 0, 0, 0]);
});

test('rock falls sheer into the sea, and a bank of grass keeps some of its height over the beach', () => {
  const [, , , width, top] = at([0], [cliff]);
  assert.ok(width < 0);
  assert.equal(top, 0);
  const bank = at([0], [shoreOf('grassland', [0.1, 0.2, 0.1], 0.3)]);
  assert.ok(bank[3] > 0 && bank[4] > 0 && bank[4] < 0.3);
  // Where the two meet, the sand banks up against the rock.
  assert.equal(at([0, 0], [cliff, sand])[4], sand.top);
});

const coast = [];
const isLand = ({ q, r }) => q < -2 || (q + 2 * r) % 7 === 0;
for (let r = -3; r <= 3; r++) for (let q = -2; q <= 4; q++) {
  if (!isLand({ q, r })) coast.push({ h: { q, r }, x: SQ3 * (q + r / 2), z: 1.5 * r, level: 1, veil: 0 });
}
const shoreAt = ({ q, r }) => ((q + r) % 3 ? sand : cliff);

test('water hexes agree on the beach at every point they share, and only the land\'s edge is lifted', () => {
  const out = waterSurfaceArrays(coast, isLand, null, null, shoreAt);
  const seen = new Map();
  let lifted = 0;
  for (let v = 0; v < coast.length * WATER_POINTS; v++) {
    const y = out.position[v * 3 + 1];
    if (out.aShoreD[v] > 1e-4) assert.equal(y, 0);
    else if (y > 0) lifted++;
    const key = `${out.position[v * 3].toFixed(3)},${out.position[v * 3 + 2].toFixed(3)}`;
    const now = [y, ...out.aStrand.subarray(v * 4, v * 4 + 4)];
    if (seen.has(key)) assert.deepEqual(now, seen.get(key));
    seen.set(key, now);
  }
  assert.ok(lifted > 20);
});

test('a pan keeps the beaches of the tiles it keeps', () => {
  const buf = waterSurfaceBuffers(coast.length);
  const first = coast.filter((w) => w.h.q < 3);
  waterSurfaceArrays(first, isLand, buf, null, shoreAt);
  const next = coast.filter((w) => w.h.q > -2);
  const slid = waterSurfaceArrays(next, isLand, buf, first, shoreAt);
  const fresh = waterSurfaceArrays(next.map((w) => ({ ...w })), isLand, null, null, shoreAt);
  assert.deepEqual(slid.aStrand.subarray(0, fresh.aStrand.length), fresh.aStrand);
  assert.deepEqual(slid.position.subarray(0, fresh.position.length), fresh.position);
});

test('without beaches (the main game) the water is flat and carries none', () => {
  const out = waterSurfaceArrays(coast, isLand);
  assert.ok(out.aStrand.every((v) => v === 0));
  for (let i = 1; i < out.position.length; i += 3) assert.equal(out.position[i], 0);
});
