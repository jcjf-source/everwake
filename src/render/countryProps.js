/**
 * What stands and grows on the land, as low-poly shapes (countryLook.js says
 * which country has what, and in what colours; glTerrain.js places them).
 * Each is built once and drawn instanced. In hex sizes, its foot at the
 * origin; a tree is about 1 high at scale 1.
 *
 * A part that is `leaf` takes the colour it is placed in, shaded by its own
 * grey; any other part keeps its own colour. A part's `glow` (0…1) is light
 * it gives off itself.
 *
 *  - Trees (`TREES`, they bend with the wind): `pine`, `snowpine` (snow on
 *    every tier), `broad`, `oak` (a wide, many-massed crown), `birch` (tall,
 *    narrow, white-stemmed), `bent` (its crown blown out to the east),
 *    `dead` (bare limbs), `stump` (snapped off), `shroom` and `shroomTall`
 *    (mushrooms with lit gills and spots).
 *  - Small things that bend: `tuft`, `reed`, `heather`, `flower`, `capling`.
 *  - Things that do not: `stone` (standing), `mound`, `log`, `ice`, `vent`
 *    (a cracked cone with fire in it).
 */
import * as THREE from '../vendor/three.module.min.js';
import { colour, merge } from './glKit.js';

const UP = new THREE.Vector3(0, 1, 0);
const grey = (k) => new THREE.Color(k, k, k);
const TRUNK = colour(70, 50, 36);
const OLD_TRUNK = colour(78, 62, 48);
const BIRCH = colour(212, 206, 190);
const SNOW = colour(222, 234, 248);
const STEM = colour(150, 140, 178);

/** A tapered limb from `a` to `b` (each [x, y, z]), `ra` and `rb` thick. */
function limb(a, b, ra, rb, sides = 5) {
  const from = new THREE.Vector3(...a);
  const way = new THREE.Vector3(...b).sub(from);
  const len = way.length();
  const geo = new THREE.CylinderGeometry(rb, ra, len, sides, 1, true).translate(0, len / 2, 0);
  geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, way.normalize()));
  return geo.translate(...a);
}
const blob = (rad, x, y, z, squash = 0.9, stretch = 1) => new THREE.IcosahedronGeometry(rad, 0).rotateY(x * 7 + z * 5).scale(stretch, squash, 1).translate(x, y, z);
const tier = (rad, h, y, sides = 7) => new THREE.ConeGeometry(rad, h, sides).translate(0, y + h / 2, 0);

/** A blade: one triangle standing at (x, z), `w` wide, leaning out `lean` towards `a` (radians) as it rises `h`. */
function blade(x, z, a, lean, h, w, from = 0) {
  const cs = Math.cos(a);
  const sn = Math.sin(a);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([
    x - sn * w, from, z + cs * w, x + sn * w, from, z - cs * w, x + cs * lean, from + h, z + sn * lean,
  ], 3));
  g.computeVertexNormals();
  return g;
}

/** Even turns, each a little off: `[angle, i]`. */
const round = (n, f) => Array.from({ length: n }, (_, i) => f((i / n) * Math.PI * 2 + 0.7 * Math.sin(i * 5.3), i)).flat();

function pine() {
  return merge([
    [limb([0, 0, 0], [0, 0.24, 0], 0.05, 0.03), TRUNK, false],
    [tier(0.3, 0.46, 0.14), grey(0.72), true],
    [tier(0.23, 0.42, 0.37), grey(0.9), true],
    [tier(0.15, 0.38, 0.62), grey(1.12), true],
  ]);
}

/** A pine with snow lying on each tier: a paler cone over the upper part of it, a little askew, so dark boughs show under. */
function snowpine() {
  const laden = (rad, h, y, k) => {
    const r = rad * k;
    const high = h * k;
    return new THREE.ConeGeometry(r, high, 7).rotateY(0.45).translate(0.012, y + h - high / 2 + 0.022, -0.008);
  };
  return merge([
    [limb([0, 0, 0], [0, 0.24, 0], 0.05, 0.03), TRUNK, false],
    [tier(0.31, 0.46, 0.14), grey(0.75), true],
    [laden(0.31, 0.46, 0.14, 0.86), SNOW, false],
    [tier(0.24, 0.42, 0.37), grey(0.9), true],
    [laden(0.24, 0.42, 0.37, 0.84), SNOW, false],
    [tier(0.155, 0.38, 0.62), grey(1.05), true],
    [laden(0.155, 0.38, 0.62, 0.86), SNOW, false],
  ]);
}

function broad() {
  return merge([
    [limb([0, 0, 0], [0.02, 0.44, 0], 0.06, 0.035), TRUNK, false],
    [blob(0.34, 0, 0.62, 0), grey(0.8), true],
    [blob(0.24, 0.2, 0.52, 0.1), grey(0.68), true],
    [blob(0.22, -0.13, 0.8, -0.05), grey(1.14), true],
  ]);
}

function oak() {
  return merge([
    [limb([0, 0, 0], [0.02, 0.34, 0], 0.1, 0.06, 6), OLD_TRUNK, false],
    [limb([0, 0.26, 0], [0.26, 0.5, 0.06], 0.045, 0.025, 4), OLD_TRUNK, false],
    [limb([0, 0.28, 0], [-0.24, 0.52, 0.04], 0.045, 0.025, 4), OLD_TRUNK, false],
    [blob(0.3, 0.02, 0.66, -0.08, 0.8), grey(0.86), true],
    [blob(0.25, 0.32, 0.56, 0.06, 0.78), grey(0.74), true],
    [blob(0.25, -0.31, 0.6, 0.04, 0.78), grey(0.98), true],
    [blob(0.23, 0.06, 0.54, 0.28, 0.76), grey(0.8), true],
    [blob(0.2, -0.1, 0.84, -0.06, 0.85), grey(1.18), true],
  ]);
}

function birch() {
  return merge([
    [limb([0, 0, 0], [0.03, 0.5, 0], 0.035, 0.028), BIRCH, false],
    [limb([0.03, 0.5, 0], [0.0, 0.86, 0.01], 0.028, 0.012, 4), BIRCH, false],
    [limb([0.005, 0.2, 0], [0.011, 0.25, 0], 0.036, 0.036), grey(0.03), false],
    [limb([0.02, 0.34, 0], [0.022, 0.37, 0], 0.034, 0.034), grey(0.03), false],
    [blob(0.17, 0.05, 0.56, 0.03, 1.05), grey(0.78), true],
    [blob(0.18, -0.03, 0.75, -0.03, 1.15), grey(1), true],
    [blob(0.12, 0.02, 0.96, 0.01, 1.3), grey(1.2), true],
  ]);
}

/** Grown in the wind: the stem leans east and the crown streams off it in flat masses. */
function bent() {
  return merge([
    [limb([0, 0, 0], [0.1, 0.26, 0], 0.055, 0.04), OLD_TRUNK, false],
    [limb([0.1, 0.26, 0], [0.34, 0.5, 0.02], 0.04, 0.02, 4), OLD_TRUNK, false],
    [limb([0.1, 0.26, 0], [0.16, 0.54, -0.04], 0.03, 0.015, 4), OLD_TRUNK, false],
    [blob(0.19, 0.2, 0.58, 0, 0.5, 1.5), grey(1.05), true],
    [blob(0.17, 0.46, 0.55, 0.04, 0.42, 1.6), grey(0.84), true],
    [blob(0.1, 0.74, 0.55, 0, 0.4, 1.7), grey(0.95), true],
  ]);
}

/** A bare tree: a crooked stem and limbs that fork once. */
function dead() {
  const bark = grey(1);
  const pale = grey(1.35);
  const arms = [
    [[0.03, 0.42, 0], [0.26, 0.64, 0.08], [0.31, 0.86, 0.04], [0.43, 0.7, 0.18]],
    [[0.0, 0.5, 0.01], [-0.21, 0.72, -0.05], [-0.22, 0.94, -0.09], [-0.39, 0.8, 0.03]],
    [[0.01, 0.6, 0], [0.05, 0.8, -0.17], [0.13, 0.97, -0.2], [-0.04, 0.95, -0.26]],
    [[0.02, 0.36, 0.01], [-0.08, 0.5, 0.2], [-0.05, 0.66, 0.3], [-0.2, 0.57, 0.29]],
  ];
  return merge([
    [limb([0, 0, 0], [0.04, 0.36, 0], 0.075, 0.048), bark, true],
    [limb([0.04, 0.36, 0], [0, 0.66, 0], 0.048, 0.028), bark, true],
    [limb([0, 0.66, 0], [0.05, 1.02, 0.03], 0.028, 0.004, 4), pale, true],
    ...arms.flatMap(([from, knee, tip, spur]) => [
      [limb(from, knee, 0.028, 0.016, 4), bark, true],
      [limb(knee, tip, 0.016, 0.003, 3), pale, true],
      [limb(knee, spur, 0.013, 0.003, 3), pale, true],
    ]),
  ]);
}

/** A tree snapped off: a stub with a splintered top. */
function stump() {
  return merge([
    [limb([0, 0, 0], [0.02, 0.34, 0], 0.12, 0.08, 6), grey(0.9), true],
    ...round(5, (a, i) => [[limb([0.02 + Math.cos(a) * 0.055, 0.3, Math.sin(a) * 0.055], [0.03 + Math.cos(a) * 0.075, 0.42 + 0.13 * (i % 3), Math.sin(a) * 0.075], 0.04, 0.004, 3), grey(1.3), true]]),
    [new THREE.CircleGeometry(0.08, 6).rotateX(-Math.PI / 2).translate(0.02, 0.335, 0), grey(0.5), true],
  ]);
}

/** A cap's outer skin (`points`, [radius, height] from the top down). */
const turned = (points, sides) => new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), sides);

/** A mushroom `high` to the top of its cap, the cap `wide` across its half; gills, spots and the cap itself lit. */
function shroomParts(high, wide, sides, spots) {
  const rim = high * 0.68;
  return [
    [limb([0, 0, 0], [0.03, rim * 0.55, 0.01], 0.085, 0.055, 6), STEM, false, 0.05],
    [limb([0.03, rim * 0.55, 0.01], [0, rim + 0.04, 0], 0.055, 0.07, 6), STEM, false, 0.16],
    [turned([[wide * 0.8, rim + (high - rim) * 0.6], [wide * 0.42, rim + (high - rim) * 0.92], [0.001, high]], sides), grey(0.75), true, 0.06],
    [turned([[wide * 0.97, rim + (high - rim) * 0.24], [wide * 0.8, rim + (high - rim) * 0.6]], sides), grey(1), true, 0.14],
    [turned([[wide, rim], [wide * 0.97, rim + (high - rim) * 0.24]], sides), grey(1.35), true, 0.4],
    // (The rim: a bright hem, so the cap is outlined in its own light from above.)
    [turned([[wide * 0.96, rim - 0.035], [wide * 1.03, rim + 0.004]], sides), grey(3), true, 1],
    [turned([[0.06, rim + 0.07], [wide * 0.96, rim - 0.035]], sides), grey(2.4), true, 0.9],
    ...spots.map(([a, d, r]) => [new THREE.IcosahedronGeometry(r * 1.2, 0).scale(1, 0.5, 1)
      .translate(Math.cos(a) * d * wide, rim + (high - rim) * (1.02 - 0.62 * d * d), Math.sin(a) * d * wide), grey(1.7), true, 0.8]),
  ];
}
const shroom = () => merge(shroomParts(0.86, 0.42, 10, [[0.4, 0.5, 0.05], [2.3, 0.62, 0.042], [3.9, 0.45, 0.055], [5.2, 0.66, 0.036], [1.4, 0.18, 0.045]]));
const shroomTall = () => merge(shroomParts(1.1, 0.25, 8, [[0.8, 0.5, 0.034], [2.9, 0.55, 0.038], [4.8, 0.5, 0.03]]));

const capling = () => merge([[0, 0, 0.26, 0.085], [0.13, 0.06, 0.17, 0.06], [-0.1, 0.1, 0.2, 0.065], [0.03, -0.13, 0.13, 0.05]].flatMap(([x, z, h, r]) => [
  [limb([x, 0, z], [x, h * 0.8, z], 0.018, 0.014, 4), STEM, false, 0.2],
  [new THREE.ConeGeometry(r, h * 0.42, 6).translate(x, h, z), grey(1.25), true, 0.75],
]));

const tuft = () => merge(round(8, (a, i) => [[blade(Math.cos(a) * 0.05, Math.sin(a) * 0.05, a, 0.1 + 0.05 * (i % 3), 0.2 + 0.05 * ((i * 2) % 3), 0.018), grey(0.8 + 0.14 * (i % 3)), true]]));

const reed = () => merge([
  ...round(7, (a, i) => [[blade(Math.cos(a) * 0.07, Math.sin(a) * 0.07, a, 0.07 + 0.04 * (i % 3), 0.42 + 0.12 * (i % 3), 0.018), grey(0.75 + 0.16 * (i % 3)), true]]),
  ...[[0.05, 0.02, 0.56], [-0.06, 0.05, 0.66], [0.0, -0.07, 0.5]].flatMap(([x, z, h]) => [
    [limb([x, 0, z], [x * 1.3, h, z * 1.3], 0.009, 0.007, 3), grey(0.7), true],
    [limb([x * 1.3, h, z * 1.3], [x * 1.36, h + 0.13, z * 1.36], 0.024, 0.02, 5), colour(82, 52, 32), false],
  ]),
]);

const heather = () => merge([
  [blob(0.15, 0, 0.05, 0, 0.55), grey(0.5), true],
  [blob(0.11, 0.13, 0.04, 0.07, 0.55), grey(0.66), true],
  [blob(0.09, -0.11, 0.05, 0.08, 0.6), colour(84, 92, 58), false],
  ...round(16, (a, i) => { const d = 0.03 + 0.04 * (i % 4); return [[blade(Math.cos(a) * d, Math.sin(a) * d, a, 0.05 + 0.02 * (i % 3), 0.1 + 0.035 * (i % 3), 0.015, 0.06), grey(0.9 + 0.3 * (i % 3)), true]]; }),
]);

const flower = () => merge(round(5, (a, i) => {
  const d = 0.07 + 0.05 * (i % 3);
  const x = Math.cos(a) * d;
  const z = Math.sin(a) * d;
  const h = 0.12 + 0.035 * (i % 3);
  return [
    [blade(x, z, a, 0.02, h, 0.01), colour(78, 116, 48), false],
    [new THREE.OctahedronGeometry(0.03, 0).scale(1, 0.6, 1).translate(x + Math.cos(a) * 0.02, h, z + Math.sin(a) * 0.02), grey(1), true, 0.12],
  ];
}));

/** A standing stone: a leaning slab with its top broken to a slant. */
function stone() {
  const g = new THREE.CylinderGeometry(0.1, 0.16, 0.6, 5, 2).toNonIndexed();
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) + 0.3;
    const x = p.getX(i);
    p.setXYZ(i, x * 1.15 + y * 0.07, y > 0.55 ? y + x * 0.9 : y, p.getZ(i) * 0.72 + (y > 0.2 && y < 0.4 ? 0.014 : 0));
  }
  g.computeVertexNormals();
  return merge([[g.translate(0, -0.03, 0), grey(1), true]]);
}

/** A low swell of ground: half of a flattened ball, its foot sunk so it runs into the hex. */
function mound() {
  const g = new THREE.SphereGeometry(1, 12, 4, 0, Math.PI * 2, 0, Math.PI / 2).toNonIndexed();
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const a = Math.atan2(p.getZ(i), p.getX(i));
    const k = 1 + 0.09 * Math.sin(a * 3 + 1) + 0.06 * Math.sin(a * 5 + 4);
    p.setXYZ(i, p.getX(i) * k, p.getY(i) - 0.04, p.getZ(i) * k);
  }
  g.computeVertexNormals();
  return merge([[g, grey(1), true]]);
}

const log = () => merge([
  [limb([-0.46, 0.085, -0.02], [0.38, 0.07, 0.03], 0.1, 0.066, 7), grey(1), true],
  [new THREE.CircleGeometry(0.1, 7).rotateY(-Math.PI / 2).translate(-0.46, 0.085, -0.02), grey(1.9), true],
  [limb([0.14, 0.1, 0.02], [0.3, 0.32, -0.12], 0.032, 0.006, 4), grey(1.1), true],
  [limb([-0.08, 0.1, 0.02], [0, 0.27, 0.19], 0.028, 0.005, 4), grey(1.1), true],
  [limb([0.36, 0.07, 0.03], [0.56, 0.14, 0.1], 0.05, 0.004, 4), grey(1), true],
]);

const ice = () => merge([[0, 0, 0.72, 0.13, 0.08, 0], [0.16, 0.05, 0.46, 0.1, 0.22, 0.05], [-0.15, 0.04, 0.52, 0.1, -0.2, 0.04], [0.02, 0.17, 0.34, 0.085, 0.02, 0.18], [0.04, -0.15, 0.42, 0.09, 0.08, -0.16]].map(([x, z, h, r, lx, lz], i) => {
  const g = limb([x, -0.03, z], [x + lx, h, z + lz], r, 0.006, 5);
  return [g, grey(0.85 + 0.1 * (i % 3)), true, 0.12];
}));

/** A cone of black crust split open, with the fire showing in its mouth and down its side. */
const vent = () => merge([
  [new THREE.CylinderGeometry(0.17, 0.5, 0.34, 9, 1, true).translate(0, 0.16, 0), grey(1), true],
  [new THREE.CylinderGeometry(0.13, 0.17, 0.05, 9, 1, true).translate(0, 0.345, 0), grey(1.6), true],
  [new THREE.CircleGeometry(0.165, 9).rotateX(-Math.PI / 2).translate(0, 0.3, 0), colour(255, 120, 28), false, 1],
  ...[[0.5, 0.05], [2.5, 0.04], [4.3, 0.055]].map(([a, w]) => {
    const g = new THREE.BufferGeometry();
    const at = (r, y, off) => [Math.cos(a) * r - Math.sin(a) * off, y, Math.sin(a) * r + Math.cos(a) * off];
    g.setAttribute('position', new THREE.Float32BufferAttribute([...at(0.2, 0.335, w), ...at(0.2, 0.335, -w), ...at(0.52, 0.015, 0)], 3));
    g.computeVertexNormals();
    return [g, colour(255, 84, 18), false, 1];
  }),
]);

/** The shapes by name, and how each is drawn: `sway` (bends with the wind), `both` (seen from both sides), `cast` (throws a shadow). */
export const PROPS = Object.freeze({
  pine: { make: pine, sway: true, cast: true, foot: 0.3 },
  snowpine: { make: snowpine, sway: true, cast: true, foot: 0.3 },
  broad: { make: broad, sway: true, cast: true, foot: 0.3, squash: 0.85 },
  oak: { make: oak, sway: true, cast: true, foot: 0.42 },
  birch: { make: birch, sway: true, cast: true, foot: 0.2 },
  bent: { make: bent, sway: true, cast: true, foot: 0.42, faces: true },
  dead: { make: dead, sway: true, cast: true, foot: 0.22 },
  stump: { make: stump, cast: true, foot: 0.14 },
  shroom: { make: shroom, sway: true, both: true, cast: true, foot: 0.42 },
  shroomTall: { make: shroomTall, sway: true, both: true, cast: true, foot: 0.25 },
  tuft: { make: tuft, sway: true, both: true, foot: 0.08 },
  reed: { make: reed, sway: true, both: true, foot: 0.1 },
  heather: { make: heather, sway: true, both: true, foot: 0.14 },
  flower: { make: flower, sway: true, both: true, foot: 0.1 },
  capling: { make: capling, foot: 0.12 },
  stone: { make: stone, cast: true, foot: 0.14 },
  mound: { make: mound, foot: 0.9 },
  log: { make: log, cast: true, both: true, foot: 0.4 },
  ice: { make: ice, cast: true, foot: 0.3 },
  vent: { make: vent, cast: true, both: true, foot: 0.45 },
});
