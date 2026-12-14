/**
 * The cave layout (world/interiorGen.js): fixed by the seed and the site,
 * all of one piece, and shaped as its header says.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { caveInterior, caveRadius, interiorFingerprint, CAVE_ROOMS, INTERIOR_LAYOUT_VERSION } from '../src/world/interiorGen.js';
import { floodWalkable } from '../src/world/world.js';
import { hexDistance, hexKey, hexNeighbors } from '../src/world/hex.js';
import { findPath } from '../src/world/pathfinding.js';
import { createMapMemory } from '../src/world/mapMemory.js';
import { hashString } from '../src/core/rng.js';

const ORIGIN = { q: 0, r: 0 };
/** Many caves: a spread of seeds, sites and depths. */
function* caves(count = 400) {
  for (let i = 0; i < count; i++) {
    const rooms = CAVE_ROOMS.min + (i % (CAVE_ROOMS.max - CAVE_ROOMS.min + 1));
    yield caveInterior(hashString(`seed-${i % 23}`), { q: (i * 7) % 61 - 30, r: (i * 13) % 53 - 26 }, rooms);
  }
}

test('a cave is fixed by the seed, the site and its rooms', () => {
  const a = caveInterior(1234, { q: 5, r: -9 }, 3);
  const b = caveInterior(1234, { q: 5, r: -9 }, 3);
  assert.equal(interiorFingerprint(a), interiorFingerprint(b));
  assert.deepEqual(a.floor, b.floor);
  const others = [caveInterior(1235, { q: 5, r: -9 }, 3), caveInterior(1234, { q: 6, r: -9 }, 3), caveInterior(1234, { q: 5, r: -9 }, 2)];
  for (const o of others) assert.notEqual(interiorFingerprint(o), interiorFingerprint(a));
  assert.throws(() => caveInterior(1, ORIGIN, 0), RangeError);
  assert.throws(() => caveInterior(1, ORIGIN, CAVE_ROOMS.max + 1), RangeError);
});

test('every hex of floor can be walked to from the mouth, and the rock closes it in', () => {
  for (const c of caves()) {
    assert.equal(c.radius, caveRadius(c.rooms));
    assert.ok(c.isWalkable(c.mouth), 'the mouth is floor');
    const reached = floodWalkable(c.mouth, c.isWalkable);
    assert.equal(reached.length, c.floor.length, 'the floor is one piece');
    for (const h of c.floor) {
      assert.ok(hexDistance(h, ORIGIN) < c.radius, 'no floor on the outermost ring');
      assert.equal(c.tileAt(h).terrain, 'rocky');
    }
    for (const h of c.cells) if (!c.isWalkable(h)) assert.equal(c.tileAt(h).terrain, 'mountains');
    assert.equal(c.tileAt({ q: c.radius + 1, r: 0 }), null);
    assert.equal(c.has({ q: c.radius + 1, r: 0 }), false);
  }
});

test('a cave has its rooms, each further in than the last, and the last is the heart', () => {
  for (const c of caves()) {
    assert.equal(c.chambers.length, c.rooms);
    let row = c.mouth.r;
    c.chambers.forEach((ch, i) => {
      assert.equal(ch.index, i);
      assert.equal(ch.heart, i === c.rooms - 1);
      assert.ok(ch.at.r < row, 'each chamber is higher up the map');
      row = ch.at.r;
      assert.ok(ch.hexes.length >= 3, `a chamber is a room, not a hex (${ch.hexes.length})`);
      for (const h of ch.hexes) {
        assert.ok(c.isWalkable(h));
        assert.equal(c.chamberAt(h), i);
      }
      // Its hexes hang together.
      const own = new Set(ch.hexes.map(hexKey));
      assert.equal(floodWalkable(ch.at, (h) => own.has(hexKey(h))).length, ch.hexes.length);
    });
    assert.equal(c.chamberAt(c.mouth), -1);
    // A tunnel from the mouth, one to each next chamber, and at most one squeeze.
    assert.deepEqual(c.links.slice(0, c.rooms), Array.from({ length: c.rooms }, (_, i) => [i - 1, i]));
    assert.ok(c.links.length <= c.rooms + 1);
    for (const [a, b] of c.links.slice(c.rooms)) assert.equal(b - a, 2, 'a squeeze goes past one chamber');
  }
});

test('caves stay small, and vary', () => {
  const sizes = [];
  let squeezed = 0;
  let deep = 0;
  for (const c of caves()) {
    sizes.push(c.floor.length);
    const way = findPath(c.mouth, c.chambers.at(-1).at, { costOf: (h) => (c.isWalkable(h) ? 1 : Infinity) });
    assert.ok(way.found);
    assert.ok(way.path.length <= 4 * c.radius, `the heart is a short walk in (${way.path.length - 1} steps)`);
    if (c.rooms >= 3) { deep++; if (c.links.length > c.rooms) squeezed++; }
    assert.ok(c.floor.length >= 6 && c.floor.length <= 60, `floor of ${c.floor.length}`);
  }
  assert.ok(new Set(sizes).size > 12, 'floors of many sizes');
  assert.ok(squeezed > deep * 0.3 && squeezed < deep * 0.9, `some deeper caves loop (${squeezed} of ${deep})`);
});

test('a cave answers as a world does: map memory and pathfinding take it', () => {
  const c = caveInterior(99, { q: -12, r: 4 }, 3);
  const memory = createMapMemory(c.radius);
  memory.observe(c.mouth, 2);
  assert.ok(memory.isVisible(c.mouth));
  assert.ok(memory.markWalked(c.mouth));
  assert.ok(hexNeighbors(c.mouth).some(c.isWalkable), 'there is a way on from the mouth');
});

test('layout golden fingerprint (bump INTERIOR_LAYOUT_VERSION if this changes on purpose)', () => {
  assert.equal(INTERIOR_LAYOUT_VERSION, 1);
  const prints = [2, 3, 4].map((rooms) => interiorFingerprint(caveInterior(hashString('everwake'), { q: 11, r: -7 }, rooms)));
  assert.deepEqual(prints, GOLDEN);
});
const GOLDEN = ['6:18:4245251721', '7:32:3031447981', '8:45:1943325484'];
