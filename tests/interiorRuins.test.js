import { test } from 'node:test';
import assert from 'node:assert/strict';
import { raisedLayout, ruinInterior } from '../src/world/interiorGen.js';
import { DIRECTIONS, hexDistance, hexKey, hexNeighbors } from '../src/world/hex.js';
import { FOG } from '../src/world/mapMemory.js';
import { collapsedLayout, ringsOf } from '../src/systems/collapse.js';
import { ROOM_KINDS, ruinArenaFigures, ruinFigures, ruinPlan, riseAt } from '../src/render/interiorRuins.js';
import { buildModel, MODEL_KEYS, MODEL_SCALE, INTERIOR_MODEL_KEYS } from '../src/render/figureModels.js';
import { battleBackdropFigures, hexWorld, interiorFigures, ruinSet } from '../src/render/figurePlace.js';
import { RUIN_SETS } from '../src/render/ruinSets.js';
import { LINEUP_PLAYER, lineupHex } from '../src/render/battleArt.js';

const TELLS = ['bones', 'chest', 'camp', 'altar', 'brazier'];
/** Ruins of every size and shape: rooms, rings, small and great. */
const RUINS = [];
for (const great of [false, true]) for (const rooms of [2, 3, 4]) for (const ring of [[], [0], [1, 4], [0, 1, 2, 3, 4], [0, 1, 2, 3, 4, 5]]) {
  const site = { q: 3 * rooms - ring.length, r: ring.length * 5 - 7 };
  RUINS.push({ site, layout: ruinInterior(99 + rooms, site, rooms, { ring, great }) });
}
const sceneOf = ({ layout, site }, shift = 0) => ({ layout, site, chambers: layout.chambers.map((c) => ({ ...c, opened: false, tell: TELLS[(c.index + shift) % TELLS.length] })) });
const all = { groundY: () => 0, stateAt: () => FOG.VISIBLE };
const near = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const middle = (a, b) => { const p = hexWorld(a); const q = hexWorld(b); return { x: (p.x + q.x) / 2, z: (p.z + q.z) / 2 }; };

test('no wall stands between two hexes that can be walked between, and every other side of the floor is closed or paved on', () => {
  for (const { layout } of RUINS) {
    const plan = ruinPlan(layout);
    const closed = [...plan.walls, plan.gate];
    for (const h of layout.floor) {
      for (const n of hexNeighbors(h)) {
        const side = middle(h, n);
        const wall = closed.some((w) => near(w, side) < 0.05);
        // (A gate's doorway is a way through whether or not it is barred: its bars are the mechanism's own figure.)
        if (layout.sees(n)) assert.equal(wall, false, `a wall between ${hexKey(h)} and ${hexKey(n)}`);
        else {
          const paved = (plan.pavedBy.get(hexKey(n)) ?? []).length > 0;
          assert.ok(wall || paved, `the side of ${hexKey(h)} towards ${hexKey(n)} is open to nothing`);
        }
      }
    }
    assert.ok(plan.gate, 'the way out is a gap in the wall');
    assert.ok(plan.doors.length >= layout.rooms, 'each room has its doorway');
  }
});

test('a barred doorway is built like any other, and its building is the same with the gate up', () => {
  let gates = 0;
  for (const ruin of RUINS) {
    const up = raisedLayout(ruin.layout);
    assert.equal(ruinPlan(up), ruinPlan(ruin.layout), 'one plan for both');
    for (const g of ruin.layout.gates) {
      gates += 1;
      const sill = middle(g.at, { q: g.at.q - DIRECTIONS[g.dir].q, r: g.at.r - DIRECTIONS[g.dir].r });
      assert.ok(ruinPlan(ruin.layout).doors.some((d) => near(d, sill) < 0.05), 'the gate hangs in a doorway');
    }
    const built = (layout) => ruinFigures({ ...sceneOf(ruin), layout }, all).length;
    assert.equal(built(up), built(ruin.layout), 'and nothing of it is down while the gate is');
  }
  assert.ok(gates > 5);
});

test('the walls close: every end of a wall meets another wall, a doorway or the gate', () => {
  for (const { layout } of RUINS) {
    const plan = ruinPlan(layout);
    const ends = new Map();
    const add = (w) => { for (const s of [-1, 1]) { const k = `${Math.round((w.x + s * w.nz * w.len / 2) * 20)},${Math.round((w.z - s * w.nx * w.len / 2) * 20)}`; ends.set(k, (ends.get(k) ?? 0) + 1); } };
    for (const w of [...plan.walls, ...plan.doors, plan.gate]) add(w);
    for (const [k, n] of ends) assert.ok(n >= 2, `a wall ends at nothing at ${k}`);
  }
});

test('what stands tall never hides the middle of a hex of floor, at any sixth of a turn, seen or not', () => {
  for (const ruin of RUINS) {
    const plan = ruinPlan(ruin.layout);
    for (let k = 0; k < 6; k++) {
      const a = (k * Math.PI) / 3;
      const away = { x: -Math.sin(a), z: -Math.cos(a) };
      for (const w of [...plan.walls, ...plan.posts, ...plan.columns]) {
        if (!w.rise[k]) continue;
        for (const h of ruin.layout.floor) {
          const c = hexWorld(h);
          const along = (c.x - w.x) * away.x + (c.z - w.z) * away.z;
          const aside = Math.abs((c.x - w.x) * away.z - (c.z - w.z) * away.x);
          assert.ok(!(along > 0.1 && along < 1.7 && aside < 0.3), `a tall piece at ${w.x.toFixed(1)},${w.z.toFixed(1)} stands before ${hexKey(h)} at turn ${k}`);
        }
      }
    }
    assert.ok([0, 1, 2, 3, 4, 5].every((k) => plan.walls.filter((w) => w.rise[k]).length >= 5), 'and from every side there are walls standing behind');
  }
});

test('walls sink and rise as the map turns, and stand whole at each sixth', () => {
  const rise = [1, 0, 0, 1, 1, 0];
  for (let k = -6; k < 12; k++) assert.equal(Math.round(riseAt(rise, (k * Math.PI) / 3) * 1e6) / 1e6, rise[((k % 6) + 6) % 6]);
  const half = riseAt(rise, Math.PI / 6);
  assert.ok(half > 0.4 && half < 0.6);
});

test('nothing a ruin is dressed with stands in the middle of a hex that is walked on', () => {
  const flat = new Set(['heartInlay', 'heartInlaySide', 'ruinSill', 'ruinThreshold']);
  for (const ruin of RUINS) {
    for (let shift = 0; shift < TELLS.length; shift++) {
      for (const f of ruinFigures(sceneOf(ruin, shift), { ...all, set: 'cloister' })) {
        if (flat.has(f.key)) continue;
        for (const h of ruin.layout.floor) assert.ok(near(f, hexWorld(h)) > 0.6, `${f.key} stands in ${hexKey(h)}`);
      }
    }
  }
});

test('what rooms hold is low enough to see over from any side', () => {
  const things = new Set(Object.values(ROOM_KINDS).flatMap((k) => k.bays).concat('brokenColumn', 'fallenBeam', 'ruinPost', 'ruinPier', 'ruinCourse', 'ruinCourseB', 'ruinCourseC'));
  for (const key of things) {
    const geo = buildModel(key);
    geo.computeBoundingBox();
    const k = MODEL_SCALE[key] ?? 1;
    assert.ok(geo.boundingBox.max.y * k <= 0.6, `${key} is ${(geo.boundingBox.max.y * k).toFixed(2)} tall`);
    assert.ok(geo.boundingBox.min.y * k >= -0.06, `${key} goes below the ground`);
    const reach = Math.max(-geo.boundingBox.min.x, geo.boundingBox.max.x) * k;
    assert.ok(reach < 0.85, `${key} reaches ${reach.toFixed(2)}`);
  }
});

test('only what has been seen is drawn, as veiled as its floor, and nothing is told of the rest', () => {
  for (const ruin of RUINS) {
    const { layout } = ruin;
    const scene = sceneOf(ruin);
    assert.equal(ruinFigures(scene, { ...all, stateAt: () => FOG.UNKNOWN }).length, 0);
    // Only the mouth and what is beside it seen, remembered.
    const stateAt = (h) => (hexDistance(h, layout.mouth) <= 1 ? FOG.REMEMBERED : FOG.UNKNOWN);
    const some = ruinFigures(scene, { ...all, stateAt });
    assert.ok(some.length > 0);
    for (const f of some) {
      assert.ok(f.veil > 0, `${f.key} is as remembered as its floor`);
      assert.ok(near(f, hexWorld(layout.mouth)) < 3.6, `${f.key} is far from all that has been seen`);
    }
    assert.ok(ruinFigures(scene, all).every((f) => f.veil === 0));
  }
});

test('where the floor has fallen nothing is left standing over it', () => {
  const ruin = RUINS.find((x) => x.layout.great && x.layout.rooms === 4);
  const { layout } = ruin;
  const { last } = ringsOf(layout);
  for (let fallen = 1; fallen <= last; fallen++) {
    const down = collapsedLayout(layout, { fallen });
    assert.equal(ruinPlan(down), ruinPlan(layout), 'it is the same building');
    const figures = ruinFigures({ ...sceneOf(ruin), layout: down }, all);
    const low = new Set(Object.values(RUIN_SETS).flatMap((s) => s.low));
    // (Paved ground: the floor, and a barred doorway.)
    const stands = (h) => down.tileAt(h).terrain === 'ruinFloor';
    const ground = down.cells.filter(stands);
    // What it may stand by: a hex of floor not fallen, or the paving beside one that is still drawn (glTerrain.js ruinGround).
    const paved = ruinPlan(down).paving.filter((p) => p.owners.some(stands))
      .map((p) => (p.shape === 'sector' ? { x: p.x + Math.cos(p.turn) * 0.55, z: p.z - Math.sin(p.turn) * 0.55 } : p));
    for (const figure of figures) {
      if (low.has(figure.key)) continue;
      // (A side of the heart's inlay is built about the room's middle, and lies on the hex beside it.)
      const f = figure.key === 'heartInlaySide' ? { key: figure.key, x: figure.x + Math.cos(figure.turn) * 1.4, z: figure.z - Math.sin(figure.turn) * 1.4 } : figure;
      assert.ok(ground.some((h) => near(f, hexWorld(h)) < 1.05) || paved.some((p) => near(f, p) < 1.05), `${f.key} stands with no floor by it after ${fallen} rings`);
    }
  }
});

test('a ruin is the same every time, built of one set and told apart by its site', () => {
  const ruin = RUINS[8];
  const draw = (site, set) => ruinFigures({ ...sceneOf(ruin), site }, { ...all, set }).map((f) => [f.key, f.x, f.z, f.turn]);
  assert.deepEqual(draw(ruin.site, 'ashlar'), draw(ruin.site, 'ashlar'));
  assert.notDeepEqual(draw(ruin.site, 'ashlar'), draw({ q: 40, r: 2 }, 'ashlar'));
  for (const [set, other] of [['ashlar', 'Cloister'], ['cloister', 'Ashlar']]) assert.ok(draw(ruin.site, set).every(([key]) => !key.includes(other)), `${set} alone`);
});

test('every figure inside a ruin has a model, and there are not too many of them', () => {
  const known = new Set([...MODEL_KEYS, ...INTERIOR_MODEL_KEYS]);
  for (const ruin of RUINS) {
    for (let angle = 0; angle < 6; angle++) {
      const figures = interiorFigures(sceneOf(ruin, angle), { ...all, angle: (angle * Math.PI) / 3 });
      for (const f of figures) assert.ok(known.has(f.key), f.key);
      assert.ok(figures.length < 340, `${figures.length} figures`);
      assert.ok(figures.filter((f) => f.light).length <= 2 + ruin.layout.rooms + 1, 'the pool of lights is not swamped');
    }
  }
});

test('a fight in a ruin has that ruin\'s walls round it, and nothing among the fighters', () => {
  for (const site of [{ q: 60, r: -76 }, { q: 75, r: -63 }]) {
    const { figures } = battleBackdropFigures([], () => 0, { origin: { q: 0, r: 0 }, ground: { terrain: 'ruinFloor', site } });
    assert.ok(figures.length > 20 && figures.length < 90);
    const other = ruinSet(site) === 'ashlar' ? 'Cloister' : 'Ashlar';
    assert.ok(figures.every((f) => !f.key.includes(other)));
    const fighters = [LINEUP_PLAYER, ...Array.from({ length: 6 }, (_, i) => lineupHex(i))].map(hexWorld);
    for (const f of figures) for (const p of fighters) assert.ok(near(f, p) > 1.15, `${f.key} stands among the fighters`);
    assert.ok(figures.filter((f) => f.light).length <= 4);
  }
  assert.ok(ruinArenaFigures(() => 0).length > 0);
  assert.equal(battleBackdropFigures([], () => 0, { origin: { q: 0, r: 0 }, ground: { terrain: 'grassland' } }).figures.length, 0);
});
