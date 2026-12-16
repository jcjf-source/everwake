import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildModel, CARVED_KEYS } from '../src/render/figureModels.js';
import { carvedRooms } from '../src/render/carvedRooms.js';

/** What a ruin's rooms hold, carved in code (render/carvedRooms.js). */
const KEYS = ['salvageStash', 'interiorAltar', 'pew', 'sarcophagus', 'sarcophagusOpen', 'bedroll', 'shelf', 'crates', 'ruinBrazier', 'fallenBeam', 'weaponRack', 'guardTable', 'heartAltar', 'urns', 'candles', 'woodStack'];
const GLOWS = ['salvageStash', 'interiorAltar', 'ruinBrazier', 'heartAltar', 'candles'];
/** The box each stood in before it was carved: [x0, x1, y1, z0, z1]. A carved one keeps to it (rooms set them in bays against their walls). */
const WAS = {
  salvageStash: [-0.149, 0.162, 0.177, -0.091, 0.104], interiorAltar: [-0.19, 0.19, 0.42, -0.13, 0.13], pew: [-0.35, 0.443, 0.35, -0.105, 0.134],
  sarcophagus: [-0.37, 0.37, 0.345, -0.2, 0.2], sarcophagusOpen: [-0.37, 0.476, 0.285, -0.2, 0.398], bedroll: [-0.319, 0.319, 0.12, -0.3, 0.156],
  shelf: [-0.343, 0.343, 0.42, -0.18, 0.294], crates: [-0.279, 0.271, 0.353, -0.261, 0.24], ruinBrazier: [-0.132, 0.132, 0.5, -0.14, 0.14],
  fallenBeam: [-0.401, 0.401, 0.24, -0.248, 0.355], weaponRack: [-0.34, 0.34, 0.509, -0.045, 0.135], guardTable: [-0.269, 0.273, 0.35, -0.165, 0.35],
  heartAltar: [-0.49, 0.49, 0.51, -0.22, 0.22], urns: [-0.235, 0.277, 0.283, -0.209, 0.21], candles: [-0.273, 0.263, 0.377, -0.16, 0.17], woodStack: [-0.284, 0.278, 0.273, -0.245, 0.242],
};
const built = Object.fromEntries(KEYS.map((key) => [key, buildModel(key)]));
const boxOf = (geo) => { geo.computeBoundingBox(); return geo.boundingBox; };

test('every model of a ruin\'s rooms is carved here, and built from here', () => {
  const kit = { part: (g, c, glow = 0) => [g, c, false, glow], C: () => ({ r: 1, g: 1, b: 1 }), ico: () => null, octa: () => null };
  for (const key of KEYS) {
    assert.ok(CARVED_KEYS.includes(key), `${key} is carved`);
    assert.equal(typeof carvedRooms(kit)[key], 'function', `${key} has a builder`);
  }
});

test('each has what the figure shader draws, and a sane number of triangles', () => {
  for (const key of KEYS) {
    const geo = built[key];
    for (const name of ['position', 'normal', 'color', 'aGlow']) assert.ok(geo.getAttribute(name), `${key} has ${name}`);
    const count = geo.getAttribute('position').count;
    assert.equal(geo.getAttribute('normal').count, count);
    assert.equal(geo.getAttribute('color').count, count);
    assert.equal(geo.getAttribute('aGlow').count, count);
    const triangles = count / 3;
    assert.ok(triangles >= 200 && triangles <= 1600, `${key} has ${triangles} triangles`);
    for (const v of geo.getAttribute('position').array) assert.ok(Number.isFinite(v), `${key} has a place for every vertex`);
  }
});

test('each face has one normal, of unit length, the way its corners turn', () => {
  for (const key of KEYS) {
    const pos = built[key].getAttribute('position');
    const nor = built[key].getAttribute('normal');
    let wrong = 0;
    for (let i = 0; i < pos.count; i += 3) {
      const p = [0, 1, 2].map((k) => [pos.getX(i + k), pos.getY(i + k), pos.getZ(i + k)]);
      const u = p[1].map((v, k) => v - p[0][k]);
      const w = p[2].map((v, k) => v - p[0][k]);
      const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      const len = Math.hypot(...n);
      if (len < 1e-10) continue;
      for (let k = 0; k < 3; k++) {
        const got = [nor.getX(i + k), nor.getY(i + k), nor.getZ(i + k)];
        if (Math.abs(Math.hypot(...got) - 1) > 1e-3 || (got[0] * n[0] + got[1] * n[1] + got[2] * n[2]) / len < 0.999) wrong++;
      }
    }
    assert.equal(wrong, 0, `${key}: every face is flat and faces the way it is wound`);
  }
});

test('each stands on the ground, in the box the old one stood in', () => {
  for (const key of KEYS) {
    const { min, max } = boxOf(built[key]);
    assert.ok(min.y >= -0.05 && min.y <= 0.02, `${key} stands on the ground (${min.y})`);
    const [x0, x1, y1, z0, z1] = WAS[key];
    const near = (got, was, name) => assert.ok(got / was > 0.8 && got / was < 1.2, `${key} is ${got.toFixed(3)} ${name}, was ${was.toFixed(3)}`);
    near(max.x - min.x, x1 - x0, 'wide');
    near(max.y, y1, 'high');
    near(max.z - min.z, z1 - z0, 'deep');
    // (Nor has it moved: a bay's wall is behind it, and marks float over its middle.)
    for (const [got, was, span] of [[min.x, x0, x1 - x0], [max.x, x1, x1 - x0], [min.z, z0, z1 - z0], [max.z, z1, z1 - z0]]) assert.ok(Math.abs(got - was) < 0.15 * span + 0.01, `${key} keeps its place (${got.toFixed(3)} for ${was})`);
  }
});

test('what glowed still glows, and nothing else does', () => {
  for (const key of KEYS) {
    const glow = built[key].getAttribute('aGlow').array;
    const lit = glow.some((v) => v > 0);
    assert.equal(lit, GLOWS.includes(key), `${key} ${GLOWS.includes(key) ? 'glows' : 'is unlit'}`);
    for (const v of glow) assert.ok(v >= 0 && v <= 1);
  }
});

test('the open tomb is the same tomb, its lid off', () => {
  const shut = built.sarcophagus.getAttribute('position').array;
  const open = built.sarcophagusOpen.getAttribute('position').array;
  assert.ok(shut.length !== open.length || shut.some((v, i) => v !== open[i]));
  // (Its lid lies out before it and to one side.)
  assert.ok(boxOf(built.sarcophagusOpen).max.z > boxOf(built.sarcophagus).max.z + 0.1);
});

test('the same every time', () => {
  for (const key of KEYS) assert.deepEqual(Array.from(buildModel(key).getAttribute('position').array.slice(0, 300)), Array.from(built[key].getAttribute('position').array.slice(0, 300)));
});
