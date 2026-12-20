/** What stands on the map, carved in code (render/carvedSites.js): the chest, the shrine, the camp, the cave mouth, a spent field, the sanctuary's brazier. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildModel, CARVED_KEYS, MODEL_SCALE } from '../src/render/figureModels.js';

const KEYS = ['chest', 'chestOpen', 'shrine', 'camp', 'cave', 'anomaly', 'sanctuaryBrazier'];
/** How far each may reach from its foot along x or z, and how high it may stand, once drawn at its scale (tests/figures.test.js). */
const LIMIT = (key) => (key === 'sanctuaryBrazier' ? { reach: 0.6, top: 1.9 } : { reach: 0.5, top: 1.3 });
/** What each stood within before it was carved again (its old model, at its scale), with a little room: marks and glints are placed by these. */
const OLD = {
  chest: { reach: 0.21, top: 0.33 }, chestOpen: { reach: 0.23, top: 0.45 }, shrine: { reach: 0.23, top: 0.79 }, camp: { reach: 0.37, top: 0.44 },
  cave: { reach: 0.42, top: 0.56 }, anomaly: { reach: 0.31, top: 0.15 }, sanctuaryBrazier: { reach: 0.165, top: 0.86 },
};
const GLOWS = { chest: 0.15, shrine: 0.9, camp: 0.9, anomaly: 0.2, sanctuaryBrazier: 0.9 };

function measure(geo) {
  const p = geo.attributes.position;
  const lo = [Infinity, Infinity, Infinity]; const hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < p.count; i++) [p.getX(i), p.getY(i), p.getZ(i)].forEach((v, k) => { lo[k] = Math.min(lo[k], v); hi[k] = Math.max(hi[k], v); });
  return { lo, hi, reach: Math.max(-lo[0], hi[0], -lo[2], hi[2]) };
}

test('each of them is carved here, and builds whole', () => {
  for (const key of KEYS) {
    assert.ok(CARVED_KEYS.includes(key), `${key} is carved`);
    const geo = buildModel(key);
    for (const name of ['position', 'normal', 'color', 'aGlow']) assert.ok(geo.attributes[name], `${key} ${name}`);
    const n = geo.attributes.position.count;
    assert.equal(geo.attributes.normal.count, n); assert.equal(geo.attributes.color.count, n); assert.equal(geo.attributes.aGlow.count, n);
    const tris = n / 3;
    assert.ok(Number.isInteger(tris) && tris >= 300 && tris <= 2000, `${key} has ${tris} triangles`);
    for (const name of ['position', 'normal', 'color', 'aGlow']) assert.ok(geo.attributes[name].array.every(Number.isFinite), `${key} ${name} is all numbers`);
  }
});

test('each stands on the ground, within its hex and about where the old one stood', () => {
  for (const key of KEYS) {
    const { lo, hi, reach } = measure(buildModel(key));
    const k = MODEL_SCALE[key] ?? 1;
    assert.ok(lo[1] > -0.2 && lo[1] < 0.02, `${key} stands on the ground (${lo[1]})`);
    assert.ok(hi[1] * k < LIMIT(key).top * 0.8, `${key} is ${hi[1] * k} high`);
    assert.ok(reach * k < LIMIT(key).reach * 0.92, `${key} reaches ${reach * k}`);
    // No more than a fifth past its old reach and height, and no less than two thirds of them.
    assert.ok(reach * k < OLD[key].reach * 1.2 + 0.03 && reach * k > OLD[key].reach * 0.66, `${key} reaches ${reach * k}, the old one ${OLD[key].reach}`);
    assert.ok(hi[1] * k < OLD[key].top * 1.2 + 0.02 && hi[1] * k > OLD[key].top * 0.66, `${key} is ${hi[1] * k} high, the old one ${OLD[key].top}`);
  }
});

test('every site and singing ground face is flat, has an area, and its normal is square to it', () => {
  const wonders = ['whiteHind', 'silverHind', 'drownedBell', 'pealStones', 'fallenStar', 'snowArch', 'nightCaps'];
  for (const key of [...KEYS, ...wonders]) {
    const geo = buildModel(key);
    const p = geo.attributes.position.array; const n = geo.attributes.normal.array;
    for (let i = 0; i < p.length; i += 9) {
      const u = [p[i + 3] - p[i], p[i + 4] - p[i + 1], p[i + 5] - p[i + 2]]; const v = [p[i + 6] - p[i], p[i + 7] - p[i + 1], p[i + 8] - p[i + 2]];
      const c = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const l = Math.hypot(...c);
      assert.ok(l > 0, `${key} face ${i / 9} has an area`);
      for (let k = 0; k < 3; k++) {
        const dot = (n[i + k * 3] * c[0] + n[i + k * 3 + 1] * c[1] + n[i + k * 3 + 2] * c[2]) / l;
        assert.ok(dot > 0.999, `${key} face ${i / 9}: its normal is the face's own, the way it is wound (${dot})`);
      }
    }
  }
});

test('little of each looks down: its tops are not wound inside out', () => {
  // (Seen from above, as the map is: a top face wound the wrong way would look down, and not be drawn.)
  for (const key of KEYS) {
    const n = buildModel(key).attributes.normal.array;
    let down = 0; let up = 0;
    for (let i = 0; i < n.length; i += 9) { if (n[i + 1] < -0.5) down++; if (n[i + 1] > 0.5) up++; }
    assert.ok(down < (n.length / 9) * 0.3 && up > down, `${key}: ${down} faces look down, ${up} up, of ${n.length / 9}`);
  }
});

test('what should glow glows, and an emptied chest does not', () => {
  for (const [key, least] of Object.entries(GLOWS)) {
    const glow = buildModel(key).attributes.aGlow.array;
    assert.ok(glow.some((v) => v >= least), `${key} glows`);
    assert.ok(glow.filter((v) => v > 0).length < glow.length * 0.5, `${key} is not all alight`);
  }
  assert.ok(buildModel('chestOpen').attributes.aGlow.array.every((v) => v === 0), 'an emptied chest has no glint');
  assert.ok(buildModel('cave').attributes.aGlow.array.every((v) => v === 0), 'a cave mouth is dark');
});

test('an open chest is the same chest with its lid thrown back', () => {
  const shut = measure(buildModel('chest')); const open = measure(buildModel('chestOpen'));
  assert.ok(open.hi[1] > shut.hi[1] + 0.05, 'its lid stands up');
  assert.ok(open.lo[2] < shut.lo[2] - 0.05, 'and leans back behind it');
  assert.ok(Math.abs(open.hi[0] - shut.hi[0]) < 1e-6 && Math.abs(open.hi[2] - shut.hi[2]) < 0.02, 'its box is where it was');
  assert.notDeepEqual(Array.from(buildModel('chest').attributes.position.array), Array.from(buildModel('chestOpen').attributes.position.array));
});

test('the same every time', () => {
  for (const key of KEYS) {
    const a = buildModel(key); const b = buildModel(key);
    for (const name of ['position', 'color', 'aGlow']) assert.deepEqual(Array.from(a.attributes[name].array), Array.from(b.attributes[name].array), `${key} ${name}`);
  }
});
