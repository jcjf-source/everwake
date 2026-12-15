/** What stands in a cave (render/interiorCaves.js): at the edge, in the light, dressed for the room, and never in the way. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { caveArenaTile, caveInterior } from '../src/world/interiorGen.js';
import { caveBackdrop, caveDressing, caveFigures, lowered } from '../src/render/interiorCaves.js';
import { INTERIOR_MODEL_KEYS } from '../src/render/figureModels.js';
import { FOG } from '../src/world/mapMemory.js';

const SQ3 = Math.sqrt(3);
const middle = (h) => ({ x: SQ3 * (h.q + h.r / 2), z: 1.5 * h.r });
const SOUTH = { x: 0, z: 30 };
const TELLS = ['crystal', 'bones', 'chest', 'altar', 'camp'];
const caves = Array.from({ length: 24 }, (_, i) => caveInterior(9000 + i, { q: i * 3 - 20, r: 11 - i }, 1 + (i % 4)));
const roomsOf = (cave, i) => cave.chambers.map((c, n) => ({ ...c, tell: TELLS[(i + n) % TELLS.length], opened: false }));
const view = (over = {}) => ({ groundY: () => 0.5, stateAt: () => FOG.VISIBLE, veilOf: () => 0, eye: SOUTH, ...over });

test('a cave is dressed the same each time, and no two alike', () => {
  const again = caveInterior(9003, { q: -11, r: 8 }, 4);
  assert.deepEqual(caveDressing(again, roomsOf(again, 3)).pieces, caveDressing(caves[3], roomsOf(caves[3], 3)).pieces);
  assert.equal(new Set(caves.map((c, i) => JSON.stringify(caveDressing(c, roomsOf(c, i)).pieces.map((p) => [p.key, p.scale])))).size, caves.length);
});

test('everything stands at the foot of the rock: the middles and the ways between them are clear', () => {
  caves.forEach((cave, i) => {
    for (const p of caveDressing(cave, roomsOf(cave, i)).pieces) {
      assert.ok(INTERIOR_MODEL_KEYS.includes(p.key), p.key);
      for (const h of cave.floor) {
        const c = middle(h);
        assert.ok(Math.hypot(p.x - c.x, p.z - c.z) > 0.5, `${p.key} stands in a middle`);
        for (const [dq, dr] of [[1, 0], [0, 1], [1, -1]]) {
          const n = { q: h.q + dq, r: h.r + dr };
          if (!cave.isWalkable(n)) continue;
          const m = middle(n);
          assert.ok(Math.hypot(p.x - (c.x + m.x) / 2, p.z - (c.z + m.z) / 2) > 0.4, `${p.key} stands in the way`);
        }
      }
    }
  });
});

test('each kind of room has its own things', () => {
  const keys = Object.fromEntries(TELLS.map((t) => [t, new Set()]));
  caves.forEach((cave, i) => {
    const rooms = roomsOf(cave, i);
    for (const p of caveDressing(cave, rooms).pieces) if (p.chamber >= 0) keys[rooms[p.chamber].tell].add(p.key);
  });
  assert.ok(keys.crystal.has('crystalCluster') && !keys.crystal.has('ribCage'));
  assert.ok(keys.bones.has('ribCage') && keys.bones.has('boneScatter') && !keys.bones.has('crystalCluster'));
  for (const t of ['chest', 'altar']) { assert.ok(keys[t].has('caveColumn')); assert.ok(!keys[t].has('boneScatter') && !keys[t].has('crystalCluster')); }
  assert.ok(keys.camp.has('caveBoulder') && !keys.camp.has('crystalCluster'));
});

test('only floor that has been seen is dressed, as veiled as it is, and nothing stands on a fall', () => {
  const cave = caves[7];
  const rooms = roomsOf(cave, 0);
  const all = caveFigures({ layout: cave, chambers: rooms }, view());
  assert.ok(all.length > 12);
  assert.deepEqual(caveFigures({ layout: cave, chambers: rooms }, view({ stateAt: () => FOG.UNKNOWN })), []);
  const some = caveFigures({ layout: cave, chambers: rooms }, view({ stateAt: (h) => (h.r > 0 ? FOG.REMEMBERED : FOG.UNKNOWN), veilOf: () => 0.58 }));
  assert.ok(some.length > 0 && some.length < all.length);
  for (const f of some) { assert.equal(f.veil, 0.58); assert.ok(f.z > 0); }
  // The furthest room comes down (as systems/interior.js insideLayout gives it).
  const heart = rooms.at(-1);
  const down = (h) => heart.hexes.some((x) => x.q === h.q && x.r === h.r);
  const fallen = { ...cave, isWalkable: (h) => cave.isWalkable(h) && !down(h), tileAt: (h) => (down(h) ? { ...cave.tileAt(h), terrain: 'caveWall', rubble: true } : cave.tileAt(h)), floor: cave.floor.filter((h) => !down(h)) };
  const left = caveFigures({ layout: fallen, chambers: rooms }, view());
  assert.ok(left.length < all.length);
  // What is left has not moved or changed.
  const had = new Set(all.map((f) => JSON.stringify(f)));
  for (const f of left) assert.ok(had.has(JSON.stringify(f)));
});

test('what stands before the floor is low, and what stands behind it is not, from every side', () => {
  assert.equal(lowered(0, -1, -Math.PI / 2, SOUTH), 1, 'behind');
  assert.ok(lowered(0, 1, Math.PI / 2, SOUTH) < 0.25, 'before');
  for (let k = 0; k < 6; k++) {
    const a = (k * Math.PI) / 3;
    const eye = { x: Math.sin(a) * 30, z: Math.cos(a) * 30 };
    assert.ok(lowered(Math.sin(a), Math.cos(a), Math.atan2(Math.cos(a), Math.sin(a)), eye) < 0.25);
  }
});

test('an opened room goes dim', () => {
  const cave = caves[6];
  const light = (opened) => caveFigures({ layout: cave, chambers: cave.chambers.map((c) => ({ ...c, tell: 'crystal', opened })) }, view()).reduce((s, f) => s + f.lit, 0);
  assert.ok(light(true) < light(false) * 0.6);
});

test('a fight in a cave has its scenery behind the fighters and to the sides, never before them', () => {
  const tiles = [];
  for (let q = -8; q <= 10; q++) for (let r = -7; r <= 5; r++) tiles.push({ q, r });
  // (battleArt.js looks from 45 degrees round.)
  const mid = { x: 2.6, z: 0 };
  const eye = { x: mid.x - 8, z: 8 };
  for (let salt = 0; salt < 12; salt++) {
    const out = caveBackdrop(tiles, () => 0, { tileAt: (h) => caveArenaTile(h.q, h.r, salt), eye, middle: mid, salt });
    assert.ok(out.length > 3, `${out.length} pieces`);
    assert.ok(out.filter((f) => f.light).length <= 2);
    for (const f of out) assert.ok((f.x - mid.x) * Math.SQRT1_2 - (f.z - mid.z) * Math.SQRT1_2 > 0.2, `${f.key} stands before the fighters`);
  }
});
