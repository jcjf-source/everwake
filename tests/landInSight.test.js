/**
 * What is left out of the land's drawing (render/inSight.js) can never be seen: things at random, seen from views
 * at random, are tried point by point against where the camera's own matrix puts them.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../src/vendor/three.module.min.js';
import { createSight } from '../src/render/inSight.js';
import { createTiltView } from '../src/render/tiltView.js';
import { glClipMatrix } from '../src/render/glCamera.js';
import { BASE_HEX_SIZE } from '../src/render/camera.js';
import { Pool, shadowsOf } from '../src/render/glKit.js';
import { createFigures } from '../src/render/glFigures.js';

test('a change in optical centre or lens invalidates the visibility bounds', () => {
  const sight = createSight(0);
  const v = createTiltView({ x: 0, y: 0, zoom: 1 }, 390, 844);
  assert.equal(sight.aim(v), true);
  assert.equal(sight.aim(v), false);
  v.cy += 10;
  assert.equal(sight.aim(v), true);
  v.lens = { foot: 500, convergence: 0.001 };
  assert.equal(sight.aim(v), true);
  v.lens.foot++;
  assert.equal(sight.aim(v), true);
});

test('a pan changes the scenery in view while its shadows keep the full set of casters', () => {
  const scene = new THREE.Scene();
  const figures = createFigures(scene, {});
  const view = (x) => createTiltView({ x: x * BASE_HEX_SIZE, y: 0, zoom: 1 }, 390, 844);
  const at = (x) => ({ key: 'sanctuary', x, y: 0, z: 0, turn: 0, bright: 1, lit: 1, veil: 0 });
  const list = [at(0), at(60)];
  const fill = (x) => figures.fill(list, null, 0.4, view(x));
  assert.equal(fill(0), true);
  const [pool] = figures.casters;
  assert.equal(pool.caster.count, 2);
  assert.equal(pool.mesh.count, 1);
  assert.equal(pool.mesh.instanceMatrix.array[12], 0);
  assert.equal(fill(60), false);
  assert.equal(pool.mesh.instanceMatrix.array[12], 60);
  assert.equal(fill(30), false);
  assert.equal(pool.mesh.visible, false);
  assert.equal(pool.caster.count, 2);
  list[0].x++;
  assert.equal(fill(30), true);
  list.pop();
  assert.equal(fill(30), true);
  list.length = 0;
  assert.equal(fill(30), true);
  assert.equal(pool.caster.count, 0);
});

/** Dice with no memory of the day: the same throws every run. */
function dice(seed) {
  return () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const onScreen = (m, x, y, z) => {
  const at = (row) => m[row] * x + m[4 + row] * y + m[8 + row] * z + m[12 + row];
  const w = at(3);
  return w > 0 && Math.abs(at(0)) <= w && Math.abs(at(1)) <= w;
};

test('nothing that is seen is ever left out', () => {
  const roll = dice(3);
  const span = (a, b) => a + (b - a) * roll();
  let left = 0; let seen = 0;
  for (let n = 0; n < 120; n++) {
    const cam = { x: span(-900, 900), y: span(-900, 900), zoom: span(0.35, 2), angle: n % 3 ? span(-3.2, 3.2) : 0, ...(n % 5 ? {} : { squash: span(0.4, 0.9) }) };
    const [width, height] = n % 2 ? [390, 844] : [1280, 720];
    const sight = createSight();
    assert.equal(sight.aim(createTiltView(cam, width, height)), true);
    // A pan that the answer still stands for.
    const way = span(0, 6.3); const far = span(0, 1.49) * BASE_HEX_SIZE;
    const panned = createTiltView({ ...cam, x: cam.x + Math.cos(way) * far, y: cam.y + Math.sin(way) * far }, width, height);
    assert.equal(sight.aim(panned), false);
    const m = glClipMatrix(panned);
    for (let k = 0; k < 250; k++) {
      const reach = 1500 / (BASE_HEX_SIZE * cam.zoom);
      const x = cam.x / BASE_HEX_SIZE + span(-reach, reach); const z = cam.y / BASE_HEX_SIZE + span(-reach, reach);
      const r = span(0.1, 1.2); const y0 = span(-0.4, 1); const y1 = y0 + span(0, 2.6);
      let is = false;
      for (let p = 0; p < 60 && !is; p++) {
        const a = span(0, 6.3); const d = roll() < 0.6 ? r : r * roll(); const y = roll() < 0.5 ? y1 : span(y0, y1);
        const px = x + Math.cos(a) * d; const pz = z + Math.sin(a) * d;
        is = onScreen(m, px, y, pz);
      }
      const says = sight.sees(x, z, r, y0, y1);
      if (is) { seen++; assert.ok(says, `left out: ${[x, z, r, y0, y1]} from ${JSON.stringify(cam)}`); } else if (!says) left++;
    }
  }
  assert.ok(seen > 1500 && left > 5000, `it was tried, and it does leave things out (${seen} seen, ${left} left out)`);
});

test('it is worked out again when the view changes, a pan goes on, or it is told to', () => {
  const sight = createSight();
  const cam = { x: 0, y: 0, zoom: 1, angle: 0 };
  const from = (over = {}, w = 390) => createTiltView({ ...cam, ...over }, w, 844);
  assert.equal(sight.aim(from()), true);
  assert.equal(sight.aim(from()), false);
  assert.equal(sight.aim(from({ x: BASE_HEX_SIZE * 1.6 })), true);
  assert.equal(sight.aim(from({ x: BASE_HEX_SIZE * 1.6, zoom: 1.01 })), true);
  assert.equal(sight.aim(from({ x: BASE_HEX_SIZE * 1.6, zoom: 1.01, angle: 0.1 })), true);
  assert.equal(sight.aim(from({ x: BASE_HEX_SIZE * 1.6, zoom: 1.01, angle: 0.1 }, 400)), true);
  sight.forget();
  assert.equal(sight.aim(from({ x: BASE_HEX_SIZE * 1.6, zoom: 1.01, angle: 0.1 }, 400)), true);
});

test('a sifted pool draws those picked, in the order they were added, with all their attributes', () => {
  const pool = new Pool(new THREE.Scene(), new THREE.BoxGeometry(), new THREE.MeshStandardMaterial(), { extras: { aPair: 2 }, sifted: true, steady: true, cap: 2 });
  pool.begin();
  for (let i = 0; i < 9; i++) { const at = pool.add(i, 0, 0, 2, 3, 1, 0, i / 10, 0, 0, i / 100); pool.x.aPair[at * 2 + 1] = i; }
  pool.end();
  const asked = [];
  pool.show((x, z, r, y0, y1) => { asked.push([r, y0, y1]); return x % 2 === 0; });
  assert.equal(asked.length, 9);
  assert.ok(Math.abs(asked[0][0] - Math.SQRT1_2 * 2) < 1e-6, 'as wide as its corners reach, at its widest scale');
  assert.deepEqual(asked[0].slice(1), [-1.5, 1.5]);
  const { mesh } = pool;
  const read = (name, per, k) => mesh.geometry.attributes[name].array[k * per + per - 1];
  assert.equal(mesh.count, 5);
  assert.deepEqual([0, 1, 2, 3, 4].map((k) => mesh.instanceMatrix.array[k * 16 + 12]), [0, 2, 4, 6, 8]);
  assert.deepEqual([0, 1, 2, 3, 4].map((k) => read('aPair', 2, k)), [0, 2, 4, 6, 8]);
  // A veil changed by the instance's own number reaches the place it is drawn from.
  pool.x.aVeil[6] = 0.5;
  pool.resend('aVeil');
  assert.equal(read('aVeil', 1, 3), 0.5);
  pool.show(() => false);
  assert.equal(mesh.visible, false);
});

test('a pan reuses unchanged rows but a new fill with the same picks replaces their data', () => {
  const pool = new Pool(new THREE.Scene(), new THREE.BoxGeometry(), new THREE.MeshStandardMaterial(),
    { extras: { aPair: 2 }, sifted: true, steady: true });
  function fill(y) {
    pool.begin();
    for (let i = 0; i < 6; i++) {
      const index = pool.add(i, y, 0, 1, 1, 1, 0, 1, 1, 1, 0);
      pool.x.aPair.set([i, y], index * 2);
    }
    pool.end();
  }
  fill(0);
  pool.show((x) => x !== 2);
  const m = pool.mesh.instanceMatrix;
  const pair = pool.mesh.geometry.attributes.aPair;
  const version = m.version;
  m.updateRange.count = pair.updateRange.count = -1;
  pool.show((x) => x !== 2 && x < 5);
  assert.equal(pool.mesh.count, 4);
  assert.equal(m.version, version, 'a shorter prefix only changes the count');
  pool.show((x) => x !== 1 && x < 5);
  assert.deepEqual(m.updateRange, { offset: 28, count: 1 });
  assert.deepEqual(pair.updateRange, { offset: 2, count: 1 });
  assert.deepEqual([...pair.array.slice(0, 8)], [0, 0, 2, 0, 3, 0, 4, 0]);
  pool.x.aVeil[5] = 0.5;
  pool.resend('aVeil');
  pool.show((x) => x !== 1);
  assert.equal(pool.mesh.geometry.attributes.aVeil.array[4], 0.5, 'a hidden change arrives on re-entry');
  fill(7);
  pool.show((x) => x !== 1);
  assert.equal(m.array[13], 7);
  assert.deepEqual([...pair.array.slice(0, 10)], [0, 7, 2, 7, 3, 7, 4, 7, 5, 7]);
});

test('all of a sifted pool throws its shadow, and only while the shadows are drawn', () => {
  const scene = new THREE.Scene();
  const pool = new Pool(scene, new THREE.BoxGeometry(), new THREE.MeshStandardMaterial(), { sifted: true, steady: true, cap: 2 });
  const still = new Pool(scene, new THREE.BoxGeometry(), new THREE.MeshStandardMaterial(), { sifted: true, steady: true, cast: false });
  let drawn = null;
  const renderer = { shadowMap: { autoUpdate: false, needsUpdate: true, type: 1, render() { if (!this.type) return; drawn = []; scene.traverseVisible((o) => { if (o.castShadow) drawn.push([o.count, o.instanceMatrix.array[12 + 16 * (o.count - 1)]]); }); } } };
  shadowsOf(renderer, [pool, still]);
  for (const p of [pool, still]) { p.begin(); for (let i = 0; i < 5; i++) p.add(i, 0, 0, 1, 1, 1, 0, 1, 1, 1, 0); p.end(); p.show((x) => x === 1); }
  assert.equal(pool.mesh.count, 1);
  assert.equal(pool.mesh.castShadow, false);
  renderer.shadowMap.render([], scene, null);
  assert.deepEqual(drawn, [[5, 4]], 'all five, once, and nothing of what throws none');
  assert.equal(pool.caster.visible, false, 'and hidden again for the picture');
  drawn = null;
  renderer.shadowMap.needsUpdate = false;
  renderer.shadowMap.render([], scene, null);
  assert.equal(drawn, null, 'nothing is done when none is due');
});

test('the wanderer on a WebGL 1 shore keeps the same poses without using morph attributes or changing shared geometry', () => {
  const view = createTiltView({ x: 0, y: 0, zoom: 1 }, 390, 844);
  const make = (cpuPoses) => {
    const scene = new THREE.Scene();
    const figures = createFigures(scene, {}, null, { cpuPoses });
    return (stance) => {
      figures.fill([{ key: 'player', stance, snap: true, x: 0, y: 0, z: 0, turn: 0, bright: 1, lit: 1, veil: 0 }], null, .4, view);
      figures.tick(0);
      return scene.children.find(mesh => mesh.isInstancedMesh && mesh.geometry.userData.morphs);
    };
  };
  const gpu = make(false), cpu = make(true);
  const base = gpu(0).geometry.attributes.position.array.slice();
  let moved = false;
  for (const stance of [0, .52, 1, -1, 0]) {
    const mesh = gpu(stance);
    const poses = mesh.geometry.morphAttributes.position;
    const geo = cpu(stance).geometry;
    assert.equal(geo.morphAttributes.position, undefined);
    const position = geo.attributes.position;
    assert.deepEqual(mesh.geometry.attributes.position.array, base);
    const expected = base.slice();
    for (const [i, weight] of mesh.morphTargetInfluences.entries()) {
      if (!weight) continue;
      const delta = poses[i].array;
      for (let j = 0; j < base.length; j++) expected[j] += weight * delta[j];
    }
    assert.deepEqual(position.array, expected);
    moved ||= position.version > 0;
    const version = position.version;
    cpu(stance);
    assert.equal(position.version, version);
  }
  assert.ok(moved);
});
