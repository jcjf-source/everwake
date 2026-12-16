/**
 * The gathering spots and the two cave pieces carved in code (render/carvedNodes.js): each builds, is a sane
 * size, stands on the ground within its hex, and the arrangements of one kind differ from each other and from
 * the spot once it is spent.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildModel, CARVED_KEYS, MODEL_SCALE } from '../src/render/figureModels.js';

const FAMILIES = Object.freeze({
  looseStone: ['looseStone', 'looseStoneB', 'looseStoneC', 'looseStoneTaken'],
  deadfall: ['deadfall', 'deadfallB', 'deadfallC', 'deadfallCleared'],
  herbPatch: ['herbPatch', 'herbPatchB', 'herbPatchC', 'herbPatchCut'],
  berryBushes: ['berryBushes', 'berryBushesB', 'berryBushesC', 'berryBushesBare'],
});
const CAVE = ['stalagmite', 'caveCrystal'];
const KEYS = [...Object.values(FAMILIES).flat(), ...CAVE];

function measure(key) {
  const geo = buildModel(key);
  const pos = geo.attributes.position;
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  let reach = 0;
  for (let i = 0; i < pos.count; i++) {
    const v = [pos.getX(i), pos.getY(i), pos.getZ(i)];
    for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], v[k]); max[k] = Math.max(max[k], v[k]); }
    reach = Math.max(reach, Math.hypot(v[0], v[2]));
  }
  return { geo, min, max, reach, triangles: pos.count / 3 };
}
/** How far two models differ: the share of the larger one's vertices that are not where the other's are. */
function differ(a, b) {
  const pa = a.attributes.position.array;
  const pb = b.attributes.position.array;
  const n = Math.min(pa.length, pb.length);
  let same = 0;
  for (let i = 0; i < n; i += 3) if (Math.abs(pa[i] - pb[i]) < 1e-5 && Math.abs(pa[i + 1] - pb[i + 1]) < 1e-5 && Math.abs(pa[i + 2] - pb[i + 2]) < 1e-5) same++;
  return 1 - same / (Math.max(pa.length, pb.length) / 3);
}

test('every gathering spot and cave piece carved here is drawn from carvedNodes.js', () => {
  for (const key of KEYS) assert.ok(CARVED_KEYS.includes(key), key);
});

test('each builds whole, with a sane count of triangles, and the same every time', () => {
  for (const key of KEYS) {
    const { geo, triangles } = measure(key);
    for (const name of ['position', 'normal', 'color', 'aGlow']) {
      assert.ok(geo.attributes[name], `${key} ${name}`);
      assert.equal(geo.attributes[name].count, geo.attributes.position.count, `${key} ${name} count`);
      assert.ok(geo.attributes[name].array.every((v) => Number.isFinite(v)), `${key} ${name} is finite`);
    }
    assert.ok(Number.isInteger(triangles) && triangles >= 150 && triangles <= 1000, `${key}: ${triangles} triangles`);
    assert.deepEqual(Array.from(buildModel(key).attributes.position.array), Array.from(geo.attributes.position.array), `${key} is the same twice`);
  }
});

test('each stands on the ground and keeps within its hex', () => {
  for (const key of KEYS) {
    const { min, max, reach } = measure(key);
    const k = MODEL_SCALE[key] ?? 1;
    assert.ok(min[1] > -0.06 && min[1] < 0.02, `${key} stands on the ground (${min[1]})`);
    assert.ok(max[1] * k < 1.3 * 0.6, `${key} is too tall (${max[1] * k})`);
    assert.ok(reach * k < 0.5 * 0.9, `${key} reaches too far (${reach * k})`);
    assert.ok(max[1] > 0.03, `${key} is something to see (${max[1]})`);
  }
});

test('faces are flat, wound outward, and coloured', () => {
  for (const key of KEYS) {
    const { geo } = measure(key);
    const pos = geo.attributes.position.array;
    const nor = geo.attributes.normal.array;
    const col = geo.attributes.color.array;
    let agree = 0; let faces = 0; let lit = 0;
    for (let o = 0; o < pos.length; o += 9) {
      const u = [pos[o + 3] - pos[o], pos[o + 4] - pos[o + 1], pos[o + 5] - pos[o + 2]];
      const v = [pos[o + 6] - pos[o], pos[o + 7] - pos[o + 1], pos[o + 8] - pos[o + 2]];
      const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const l = Math.hypot(...n);
      if (l < 1e-10) continue;
      faces++;
      // The stored normal is the face's own (flat), the same at its three corners, and agrees with its winding.
      for (let c = 1; c < 3; c++) for (let k = 0; k < 3; k++) assert.ok(Math.abs(nor[o + c * 3 + k] - nor[o + k]) < 1e-4, `${key} face ${o / 9} is flat`);
      if ((n[0] * nor[o] + n[1] * nor[o + 1] + n[2] * nor[o + 2]) / l > 0.99) agree++;
      if (col[o] + col[o + 1] + col[o + 2] > 0.01) lit++;
    }
    assert.ok(agree / faces > 0.99, `${key}: normals agree with winding (${agree}/${faces})`);
    assert.ok(lit / faces > 0.95, `${key}: faces are coloured`);
    // Not inside out: the space its faces enclose, counted with its sign, is positive (each part is closed, or open only to the ground).
    let vol = 0;
    for (let o = 0; o < pos.length; o += 9) {
      vol += pos[o] * (pos[o + 4] * pos[o + 8] - pos[o + 5] * pos[o + 7]) - pos[o + 1] * (pos[o + 3] * pos[o + 8] - pos[o + 5] * pos[o + 6]) + pos[o + 2] * (pos[o + 3] * pos[o + 7] - pos[o + 4] * pos[o + 6]);
    }
    assert.ok(vol > 0, `${key}: wound outward (${vol})`);
  }
});

test('the three arrangements of a kind differ, and the spent spot is not the fresh one', () => {
  for (const [kind, [a, b, c, spent]] of Object.entries(FAMILIES)) {
    const m = Object.fromEntries([a, b, c, spent].map((key) => [key, measure(key)]));
    for (const [x, y] of [[a, b], [a, c], [b, c], [a, spent], [b, spent], [c, spent]]) {
      assert.ok(differ(m[x].geo, m[y].geo) > 0.5, `${kind}: ${x} and ${y} differ`);
    }
    // Their outlines differ too: no two of the three are as wide, as deep and as high as each other.
    const size = (key) => [0, 1, 2].map((k) => m[key].max[k] - m[key].min[k]);
    for (const [x, y] of [[a, b], [a, c], [b, c]]) {
      const d = size(x).reduce((s, v, k) => s + Math.abs(v - size(y)[k]), 0);
      assert.ok(d > 0.03, `${kind}: ${x} and ${y} have different outlines (${d})`);
    }
    // Spent, there is less of it.
    assert.ok(m[spent].triangles < m[a].triangles, `${kind}: less is left once spent`);
  }
});

test('the berries and the crystal are bright; the bare bush has no red left on it', () => {
  const red = (key) => {
    const col = buildModel(key).attributes.color.array;
    let n = 0;
    for (let i = 0; i < col.length; i += 3) if (col[i] > 0.35 && col[i] > col[i + 1] * 3 && col[i] > col[i + 2] * 3) n++;
    return n / 3;
  };
  for (const key of ['berryBushes', 'berryBushesB', 'berryBushesC']) assert.ok(red(key) > 100, `${key} shows its berries (${red(key)})`);
  assert.ok(red('berryBushesBare') < 30, 'the bare bush keeps only a few fallen');
  const glow = buildModel('caveCrystal').attributes.aGlow.array;
  assert.ok(glow.some((g) => g > 0.8), 'the crystal glows');
  assert.ok(buildModel('stalagmite').attributes.aGlow.array.every((g) => g === 0), 'the stalagmite does not');
});
