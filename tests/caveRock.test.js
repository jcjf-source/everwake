/** The cave's rock (render/caveRock.js): one surface without seams, floor kept in sight, nothing shown of what is not known. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { caveInterior } from '../src/world/interiorGen.js';
import { clearances, CLEAR_MAX, CLEAR_WAYS, createCaveRock, DARK, eyeOf, floorEdge, OPEN, ROCK, RUBBLE } from '../src/render/caveRock.js';
import { darkCorners } from '../src/render/insideDark.js';
import { createTiltView } from '../src/render/tiltView.js';

const SQ3 = Math.sqrt(3);
const middle = (h) => [SQ3 * (h.q + h.r / 2), 1.5 * h.r];
const cave = caveInterior(1234, { q: 5, r: -9 }, 3);
const whole = (q, r) => (!cave.has({ q, r }) ? DARK : cave.isWalkable({ q, r }) ? OPEN : ROCK);
const pointsOf = (got) => Array.from({ length: got.vertices }, (_, i) => ({
  x: got.position[i * 3], y: got.position[i * 3 + 1], z: got.position[i * 3 + 2],
  edge: got.aRock[i * 3], heap: got.aRock[i * 3 + 1], dark: got.aRock[i * 3 + 2],
  clear: Array.from(got.aClear.subarray(i * CLEAR_WAYS, (i + 1) * CLEAR_WAYS), (b) => (b / 255) * CLEAR_MAX),
}));

test('the rock is the same each time, and only what changed is made again', () => {
  const rock = createCaveRock({ detail: 4 });
  const a = rock.update(cave.cells, whole);
  const before = a.position.slice(0, a.vertices * 3);
  assert.equal(a.changed, true);
  assert.equal(rock.update(cave.cells, whole).changed, false, 'nothing new, nothing sent');
  const b = createCaveRock({ detail: 4 }).update(cave.cells, whole);
  assert.deepEqual(b.position.slice(0, b.vertices * 3), before);
  // One hex of floor at the mouth falls in: the far end of the cave is left as it is.
  const { q, r } = cave.mouth;
  const c = rock.update(cave.cells, (hq, hr) => (hq === q && hr === r ? RUBBLE : whole(hq, hr)));
  assert.equal(c.changed, true);
  assert.ok(c.made > 0 && c.made < c.count / 2, `${c.made} of ${c.count} patches`);
});

test('patches meet without a seam: a point two hexes share is one point', () => {
  const rock = createCaveRock({ detail: 4 });
  const got = rock.update(cave.cells, whole);
  const per = got.vertices / got.count;
  // Each edge point of a patch is in a neighbour's patch too, to the last bit, wherever the neighbour is drawn.
  const seen = new Map();
  for (const p of pointsOf(got)) { const k = `${p.x},${p.z}`; if (!seen.has(k)) seen.set(k, []); seen.get(k).push(p); }
  const shared = [...seen.values()].filter((l) => l.length > 1);
  assert.ok(shared.length > got.count * 4, `${shared.length} shared points in ${got.count} patches of ${per}`);
  for (const l of shared) for (const p of l) assert.deepEqual(p, l[0]);
  // And no two patches have points that nearly meet.
  const all = [...seen.keys()].map((k) => k.split(',').map(Number)).sort((a, b) => a[0] - b[0]);
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length && all[j][0] - all[i][0] < 1e-3; j++) assert.ok(Math.abs(all[j][1] - all[i][1]) > 1e-3);
});

test('the middle of every hex of floor is level and lit, and rock stands round it', () => {
  const points = pointsOf(createCaveRock({ detail: 6 }).update(cave.cells, whole));
  for (const h of cave.floor) {
    const [x, z] = middle(h);
    const near = points.filter((p) => Math.hypot(p.x - x, p.z - z) < 0.5);
    assert.ok(near.length > 10);
    for (const p of near) { assert.ok(p.edge < 0, 'floor'); assert.ok(Math.abs(p.y) < 0.06); assert.equal(p.dark, 0); }
  }
  assert.ok(Math.max(...points.map((p) => p.y)) > 0.8, 'the rock stands');
});

test('a point knows how far off floor lies each way, and loses sight of it by degrees', () => {
  const north = 9; // (way k lies at 30k degrees from +x towards +z, so 9 is −z)
  const at = (x, z) => clearances(x, z, [[0, 0]])[north];
  assert.equal(at(0, 0), 0, 'on the floor');
  assert.ok(at(0, 1.2) < 0.4, 'close before it');
  assert.ok(at(0, 3) > 1.5 && at(0, 3) < 2.5);
  assert.equal(at(0, -2), Math.fround(CLEAR_MAX), 'behind it the way is clear');
  assert.equal(clearances(0, 0, [])[0], Math.fround(CLEAR_MAX));
  // No teeth: from one point to the next the clearance never jumps.
  for (const line of [(t) => [t, 1.6], (t) => [0.4, t], (t) => [t, -0.3]]) {
    let last = null;
    for (let t = -4; t <= 4; t += 0.05) { const c = at(...line(t)); if (last !== null) assert.ok(Math.abs(c - last) < 0.45, `${t}: ${last} to ${c}`); last = c; }
  }
});

test('what is not known is not drawn, and gives nothing away', () => {
  // Only the mouth and what lies round it has been seen.
  const near = (q, r) => Math.max(Math.abs(q - cave.mouth.q), Math.abs(r - cave.mouth.r), Math.abs(q + r - cave.mouth.q - cave.mouth.r)) <= 2;
  const seen = (q, r) => (near(q, r) ? whole(q, r) : DARK);
  const got = createCaveRock({ detail: 4 }).update(cave.cells, seen);
  assert.ok(got.count > 0 && got.count <= 19);
  // Another cave, the same as far as it has been seen, looks the same.
  const other = createCaveRock({ detail: 4 }).update([...cave.cells].filter((h) => near(h.q, h.r)), seen);
  assert.deepEqual(other.position.slice(0, other.vertices * 3), got.position.slice(0, got.vertices * 3));
  assert.deepEqual(other.aClear.slice(0, other.vertices * CLEAR_WAYS), got.aClear.slice(0, got.vertices * CLEAR_WAYS));
  // Where the dark begins the floor has gone dark.
  for (const p of pointsOf(got)) {
    for (const h of cave.cells) {
      if (near(h.q, h.r)) continue;
      const [x, z] = middle(h);
      if (Math.hypot(p.x - x, p.z - z) < 0.85) assert.ok(p.dark > 0.9, `${p.dark}`);
    }
  }
});

test('floor that has fallen in is a heap, low enough to see over', () => {
  const { q, r } = cave.chambers[0].at;
  const points = pointsOf(createCaveRock({ detail: 6 }).update(cave.cells, (hq, hr) => (hq === q && hr === r ? RUBBLE : whole(hq, hr))));
  const [x, z] = middle({ q, r });
  const heap = points.filter((p) => Math.hypot(p.x - x, p.z - z) < 0.6);
  assert.ok(heap.every((p) => p.heap > 0.5 && p.y < 0.5));
  assert.ok(heap.some((p) => p.y > 0.12));
});

test('the foot of the rock is found from any hex of floor, and not across open floor', () => {
  const { foot, edge } = floorEdge(whole);
  for (const h of cave.floor) {
    for (let k = 0; k < 6; k++) {
      const p = foot(h, (k * Math.PI) / 3);
      if (p) { assert.ok(p.d > 0.5); assert.ok(Math.abs(edge(p.x, p.z)) < 0.06); }
    }
  }
  const room = cave.chambers.find((c) => c.hexes.length >= 4);
  const inner = room.hexes.find((h) => cave.isWalkable({ q: h.q + 1, r: h.r }));
  if (inner) assert.equal(foot(inner, 0, 0, 1.0), null);
});

test('the eye stands before the view, on the side it looks from', () => {
  const eye = (angle) => eyeOf(createTiltView({ x: 320, y: -64, zoom: 1, angle }, 800, 600));
  const a = eye(0);
  assert.ok(Math.abs(a.x - 10) < 1e-9 && a.z > -2 + 5);
  const b = eye(Math.PI);
  assert.ok(b.z < -2 - 5, 'turned half round, it looks from the other side');
  assert.ok(Math.abs(a.dist - b.dist) < 1e-9);
});

test('a slab goes dark only at the corners where something unknown meets it', () => {
  const h = { q: 2, r: -1 };
  assert.deepEqual(darkCorners(h, () => true), { a: [0, 0, 0], b: [0, 0, 0] });
  assert.deepEqual(darkCorners(h, () => false), { a: [1, 1, 1], b: [1, 1, 1] });
  const { a, b } = darkCorners(h, (n) => !(n.q === 3 && n.r === -1));
  assert.deepEqual([...a, ...b], [1, 0, 0, 0, 0, 1], 'the two corners to the east');
});
