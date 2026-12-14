/**
 * The cave layout (world/interiorGen.js): fixed by the seed and the site,
 * all of one piece, and shaped as its header says.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { caveInterior, caveRadius, interiorFingerprint, litFrom, caveArenaTile, CAVE_ROOMS, INTERIOR_LAYOUT_VERSION } from '../src/world/interiorGen.js';
import { INTERIOR_TERRAIN, TERRAIN, validateTerrainDef } from '../src/data/terrain.js';
import { hexLine } from '../src/world/hex.js';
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
      assert.equal(c.tileAt(h).terrain, 'caveFloor');
    }
    for (const h of c.cells) if (!c.isWalkable(h)) assert.equal(c.tileAt(h).terrain, 'caveWall');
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

test('a cave’s ground is terrain of its own, kept out of the land’s', () => {
  for (const [id, def] of Object.entries(INTERIOR_TERRAIN)) {
    assert.deepEqual(validateTerrainDef(def), [], id);
    assert.equal(TERRAIN[id], undefined, `${id} is not a terrain of the land`);
    assert.ok(Object.values(def.resources).every((v) => v === 0), 'nothing is gathered under ground');
  }
  assert.equal(INTERIOR_TERRAIN.caveFloor.walkable, true);
  assert.equal(INTERIOR_TERRAIN.caveWall.walkable, false);
});

test('the light shows floor in a straight line, the walls of it, and nothing through rock', () => {
  let hidden = 0;
  for (const c of caves(200)) {
    for (const sight of [2, 4]) {
      const lit = litFrom(c, c.mouth, sight);
      const keys = new Set(lit.map(hexKey));
      assert.ok(keys.has(hexKey(c.mouth)), 'where the light stands is lit');
      for (const h of lit) {
        assert.ok(c.has(h));
        if (c.isWalkable(h)) {
          assert.ok(hexDistance(h, c.mouth) <= sight, 'no floor past the light’s reach');
          assert.ok(hexLine(c.mouth, h).every(c.isWalkable), 'nothing but floor between the light and lit floor');
        } else assert.ok(hexNeighbors(h).some((n) => c.isWalkable(n) && keys.has(hexKey(n))), 'lit rock stands against lit floor');
      }
      // Every wall of the lit floor is lit, so no lit floor borders the unknown.
      for (const h of lit) if (c.isWalkable(h)) for (const n of hexNeighbors(h)) if (c.has(n) && !c.isWalkable(n)) assert.ok(keys.has(hexKey(n)));
      // The stronger light shows at least what the weaker does.
      if (sight === 4) for (const h of litFrom(c, c.mouth, 2)) assert.ok(keys.has(hexKey(h)));
      if (c.floor.some((h) => hexDistance(h, c.mouth) <= sight && !keys.has(hexKey(h)))) hidden++;
    }
  }
  assert.ok(hidden > 20, `rock hides floor that is within reach (${hidden} times)`);
  // Standing in a chamber's middle, the whole of its first ring is lit.
  const c = caveInterior(99, { q: -12, r: 4 }, 3);
  const heart = c.chambers[2];
  const lit = new Set(litFrom(c, heart.at, 2).map(hexKey));
  for (const h of heart.hexes) if (hexDistance(h, heart.at) <= 1) assert.ok(lit.has(hexKey(h)));
});

test('a fight inside is drawn in a chamber: floor round the lines, rock beyond, the same every time', () => {
  for (const salt of [0, 7, 123456]) {
    for (let q = -1; q <= 4; q++) for (let r = -1; r <= 1; r++) assert.equal(caveArenaTile(q, r, salt).terrain, 'caveFloor', `${q},${r}`);
    for (const [q, r] of [[0, 3], [0, -3], [8, 0], [-5, 0], [7, 1]]) assert.equal(caveArenaTile(q, r, salt).terrain, 'caveWall', `${q},${r}`);
    assert.deepEqual(caveArenaTile(2, 2, salt), caveArenaTile(2, 2, salt));
    const t = caveArenaTile(3, -2, salt);
    assert.ok(t.q === 3 && t.r === -2 && t.elevation > 0 && t.elevation < 1);
  }
  const edges = (salt) => [-2, -1, 0, 1, 2, 3, 4, 5].map((q) => caveArenaTile(q, 2, salt).terrain).join();
  assert.notEqual(edges(1), edges(2), 'each cave’s chamber has its own edge');
});
