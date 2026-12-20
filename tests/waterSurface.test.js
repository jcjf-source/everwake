/**
 * The water's surface (render/glTerrain.js waterSurfaceArrays): one mesh over all the water in view,
 * with no seam where two water hexes meet, shoaling to known land and pointing the way to it.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { waterSurfaceArrays, waterSurfaceBuffers, updateWaterVeils, ringsToShore, OPEN_RINGS, WATER_POINTS, WATER_INDICES, terrainPadding } from '../src/render/glTerrain.js';

const SQ3 = Math.sqrt(3);
const water = (q, r, level) => ({ h: { q, r }, x: SQ3 * (q + r / 2), z: 1.5 * r, level, veil: 0 });
const near = (a, b) => Math.abs(a - b) < 1e-6; // the buffers are 32-bit floats

test('moving sight over water matches a full refill, including partial edges and three-way joins', () => {
  const waters = [];
  for (let r = -4; r <= 4; r++) for (let q = -4; q <= 4; q++) {
    if ((q + 3 * r) % 5) waters.push(water(q, r, 2));
  }
  const land = ({ q, r }) => (q + 3 * r) % 5 === 0;
  const out = waterSurfaceArrays(waters, land);
  for (let x = -5; x <= 5; x++) {
    for (const w of waters) w.veil = Math.abs(w.h.q - x) < 2 ? 0 : 0.4;
    updateWaterVeils(waters, out.aVeil);
    assert.deepEqual(out, waterSurfaceArrays(waters, land));
  }
});

test('sliding the water mesh in place matches a fresh fill across shore, deep water and changes of order', () => {
  const coast = [];
  const land = ({ q, r }) => r < -2 || q === 0 && r === 0;
  for (let r = -2; r <= 3; r++) for (let q = -6; q <= 6; q++) {
    if (land({ q, r })) continue;
    const w = water(q, r, q === 5 ? 3 : 1);
    w.open = q === 5 ? 3 : 0;
    w.veil = r > 0 ? 0.4 : 0;
    w.tone = Array.from({ length: 12 }, (_, j) => (q + 6 + j) / 24);
    coast.push(w);
  }
  const buf = waterSurfaceBuffers(coast.length);
  let previous = null;
  function slide(next, reuse = true) {
    let probes = 0;
    const expected = waterSurfaceArrays(next.map((w) => ({ ...w })), land);
    const actual = waterSurfaceArrays(next, (h) => { probes++; return land(h); }, buf, previous);
    if (previous && reuse) assert.ok(probes < next.length * 18, 'only changed tiles check their shores');
    for (const [key, values] of Object.entries(expected)) {
      if (key !== 'hexes') assert.deepEqual(actual[key].subarray(0, values.length), values, key);
    }
    previous = next;
  }
  slide(coast.filter((w) => w.h.q < 5));
  slide(coast.filter((w) => w.h.q > -5));
  slide(coast);
  slide(coast.map((w, i) => i === 8 ? { ...w, veil: 0.2 } : w));
  slide([...coast].reverse(), false);
});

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
    const values = [a.aDepth[v], a.aShoreD[v], a.aShoreDir[v * 2], a.aShoreDir[v * 2 + 1], a.aVeil[v], a.aSea[v]].map((n) => Math.round(n * 1e6));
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

test('a corner mixes all three water colours, depths and veils whichever hex is drawn first', () => {
  const tiles = [water(-3, -4, 0), water(-2, -4, 1), water(-3, -3, 2)];
  for (const [i, tile] of tiles.entries()) {
    tile.tone = Object.freeze(Array.from({ length: 12 }, (_, j) => (i * 12 + j) / 36));
    tile.veil = 0.3 * i;
  }
  for (const order of [[0, 1, 2], [1, 2, 0], [2, 0, 1]]) {
    const a = waterSurfaceArrays(order.map((i) => tiles[i]), () => false);
    for (const [slot, i] of order.entries()) {
      const v = slot * WATER_POINTS + [1, 3, 5][i]; // the same corner on each tile
      assert.ok(near(a.aDepth[v], (0.25 + 0.6 + 1.1) / 3));
      assert.ok(near(a.aVeil[v], 0.3));
      for (const [k, buffer] of [a.aNear, a.aFar, a.aStill, a.aLights].entries()) {
        for (let c = 0; c < 3; c++) assert.ok(near(buffer[3 * v + c], (12 + 3 * k + c) / 36));
      }
    }
  }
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
  for (const name of ['position', 'aVeil', 'aShoreD', 'aDepth', 'aShoreDir', 'aSea']) {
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

test('rings to the nearest shore are counted out to the cap', () => {
  const shoreAt = (q, r) => (h) => h.q === q && h.r === r;
  assert.equal(ringsToShore({ q: 0, r: 0 }, shoreAt(1, 0), OPEN_RINGS), 1);
  assert.equal(ringsToShore({ q: 4, r: -2 }, shoreAt(1, 0), OPEN_RINGS), 3);
  assert.equal(ringsToShore({ q: 0, r: 0 }, shoreAt(-2, 5), OPEN_RINGS), 5);
  assert.equal(ringsToShore({ q: 0, r: 0 }, shoreAt(0, 40), OPEN_RINGS), OPEN_RINGS, 'none within the cap');
  assert.equal(ringsToShore({ q: 0, r: 0 }, () => false, OPEN_RINGS), OPEN_RINGS);
});

test('open water deepens ring by ring, with no step where its hexes meet', () => {
  // A row of deep water running out from the shallows at q = 0: open 1 (beside them), 2, 3, …
  const row = [water(0, 0, 1), { ...water(1, 0, 2), open: 1 }];
  for (let q = 2; q <= 6; q++) row.push({ ...water(q, 0, 3), open: q });
  const a = waterSurfaceArrays(row, () => false);
  const centre = (i) => a.aDepth[i * WATER_POINTS];
  for (let i = 1; i < row.length; i++) assert.ok(centre(i) > centre(i - 1), `hex ${i} is deeper than the one before`);
  // A point half way out to a corner lies between the centre's depth and the corner's.
  for (let k = 0; k < 6; k++) {
    const [c, corner, half] = [a.aDepth[4 * WATER_POINTS], a.aDepth[4 * WATER_POINTS + 1 + k], a.aDepth[4 * WATER_POINTS + 7 + k]];
    assert.ok(near(half, (c + corner) / 2), `half way to corner ${k}`);
  }
});

test('the sea is where open water lies near: its shallows too, and not a pond', () => {
  const pond = waterSurfaceArrays([water(0, 0, 1), { ...water(1, 0, 2), open: 1 }], () => false);
  assert.ok(pond.aSea.every((v) => v === 0), 'shallows and deep water beside them alone are no sea');
  const coast = [water(0, 0, 0), { ...water(1, 0, 2), open: 1 }, { ...water(2, 0, 3), open: 2 }, { ...water(3, 0, 3), open: 3 }];
  const sea = waterSurfaceArrays(coast, (h) => h.q === -1 && h.r === 0);
  const centre = (i) => sea.aSea[i * WATER_POINTS];
  assert.ok(centre(0) > 0 && centre(0) < 1, 'the shallows at its shore are partly the sea');
  assert.equal(centre(1), 1);
  assert.equal(centre(3), 1);
  assert.ok(sea.aSea.every((v) => v >= 0 && v <= 1));
});
