/**
 * The 3D models of the player, the enemies, the sites and the sanctuary
 * (glFigures.js draws them): low-poly and flat-shaded like the trees and
 * rocks of glTerrain.js, each built once from a few simple solids merged
 * into one geometry with vertex colours.
 *
 * Units are hex sizes (a hex is 1 from centre to corner), y up, feet at
 * y = 0. Creatures face +x; sites show their front to +z, the near edge of
 * an unturned map. Parts marked with a glow give off their own light (a
 * lantern, a rune, a wisp), as far as the instance's `aLit` lets them.
 *
 * The art follows the 2D figures (entityArt.js, enemyArt.js, poiArt.js,
 * terrainArt.js): the same colours and the same idea of each thing.
 */
import * as THREE from '../vendor/three.module.min.js';
import { colour, merge } from './glKit.js';
import { wandererColours } from './wandererLook.js';
import { parseGlb } from './glbLoader.js';

/**
 * Blender-authored glTF 2.0 figure models (tools/blender/build_models.py ->
 * assets/models/everwake-figures.glb). Loaded once at module init in both
 * browser (fetch) and Node (fs), with procedural builders below as fallback.
 */
let GLB_MODELS = new Map();
const GLB_URL = new URL('../../assets/models/everwake-figures.glb', import.meta.url);
try {
  if (typeof process !== 'undefined' && process.versions?.node) {
    const { readFileSync } = await import('node:fs');
    GLB_MODELS = parseGlb(readFileSync(GLB_URL));
  } else if (typeof fetch === 'function') {
    const res = await fetch(GLB_URL);
    if (res.ok) GLB_MODELS = parseGlb(await res.arrayBuffer());
  }
} catch {
  // Fall back gracefully to procedural models if the GLB asset is unavailable.
}

/** Build a Three.js BufferGeometry from a parsed GLB mesh, optionally tinting player cloak/lantern roles. */
function geometryFromGlb(data, look = null) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(data.pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(data.nor, 3));
  let col = data.col;
  if (look) {
    col = new Float32Array(data.col);
    const cloak = colour(...look.cloak);
    const cloakDark = colour(...look.cloak, 0.68);
    const lantern = colour(...look.lantern);
    const role = data.role;
    for (let i = 0; i < role.length; i++) {
      const r = role[i];
      if (r === 1) { col[i * 3] = cloak.r; col[i * 3 + 1] = cloak.g; col[i * 3 + 2] = cloak.b; }
      else if (r === 2) { col[i * 3] = cloakDark.r; col[i * 3 + 1] = cloakDark.g; col[i * 3 + 2] = cloakDark.b; }
      else if (r === 3) { col[i * 3] = lantern.r; col[i * 3 + 1] = lantern.g; col[i * 3 + 2] = lantern.b; }
    }
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aLeaf', new THREE.BufferAttribute(data.leaf, 1));
  geo.setAttribute('aGlow', new THREE.BufferAttribute(data.glow, 1));
  return geo;
}

const PI = Math.PI;

// Solids, built at the origin and then moved; `spin` turns about y first.
const ico = (rx, ry, rz, x, y, z, detail = 0) => new THREE.IcosahedronGeometry(1, detail).scale(rx, ry, rz).translate(x, y, z);
const box = (w, h, d, x, y, z, spin = 0) => new THREE.BoxGeometry(w, h, d).rotateY(spin).translate(x, y, z);
/** A cylinder of height h centred at (x, y, z), upright unless turned (`rx`, `rz` about x and z). */
const cyl = (rt, rb, h, x, y, z, { seg = 7, rx = 0, rz = 0, spin = 0 } = {}) => new THREE.CylinderGeometry(rt, rb, h, seg)
  .rotateY(spin).rotateX(rx).rotateZ(rz).translate(x, y, z);
/** A cone of height h centred at (x, y, z), its tip up unless turned. */
const cone = (r, h, x, y, z, { seg = 6, rx = 0, rz = 0, spin = 0 } = {}) => new THREE.ConeGeometry(r, h, seg)
  .rotateY(spin).rotateX(rx).rotateZ(rz).translate(x, y, z);
const octa = (rx, ry, rz, x, y, z, { tx = 0, tz = 0 } = {}) => new THREE.OctahedronGeometry(1).scale(rx, ry, rz).rotateX(tx).rotateZ(tz).translate(x, y, z);
const torus = (r, tube, x, y, z) => new THREE.TorusGeometry(r, tube, 5, 12).rotateX(PI / 2).translate(x, y, z);

const C = (r, g, b) => colour(r, g, b);
/** A part: [geometry, colour, leaf (unused here), glow]. */
const part = (geo, c, glow = 0) => [geo, c, false, glow];

/**
 * The player: a hooded wanderer in a cloak (green-grey unless another is
 * chosen: data/wanderer.js), a pack on the back, a staff, and a lantern that glows.
 */
function player(look = { cloak: [52, 66, 60], lantern: [252, 214, 130] }) {
  const cloak = C(...look.cloak);
  const trim = C(206, 196, 170);
  const dark = C(18, 22, 20);
  const pack = C(96, 74, 52);
  const wood = C(90, 66, 44);
  return [
    part(cone(0.17, 0.5, 0, 0.25, 0, { seg: 8 }).scale(1, 1, 0.85), cloak),
    part(cyl(0.172, 0.178, 0.035, 0, 0.018, 0, { seg: 8 }).scale(1, 1, 0.85), trim),
    part(ico(0.11, 0.08, 0.1, 0, 0.42, 0), cloak),
    part(ico(0.092, 0.1, 0.088, 0, 0.52, 0), cloak),
    part(cone(0.06, 0.13, -0.035, 0.6, 0, { rz: 0.55 }), cloak),
    part(ico(0.034, 0.052, 0.05, 0.072, 0.51, 0), dark),
    part(box(0.09, 0.17, 0.15, -0.13, 0.38, 0), pack),
    part(cyl(0.038, 0.038, 0.17, -0.14, 0.49, 0, { rx: PI / 2 }), C(120, 104, 80)),
    part(cyl(0.012, 0.012, 0.7, 0.1, 0.34, 0.13, { seg: 5, rz: -0.08 }), wood),
    part(cyl(0.024, 0.03, 0.17, 0.05, 0.34, -0.1, { seg: 5, rx: -0.55, rz: -0.5 }), cloak),
    part(ico(0.022, 0.022, 0.022, 0.1, 0.27, -0.14), C(170, 140, 110)),
    part(box(0.055, 0.07, 0.055, 0.12, 0.25, -0.14), C(...look.lantern), 1),
    part(cone(0.042, 0.035, 0.12, 0.3, -0.14, { seg: 4, spin: PI / 4 }), dark),
    part(cyl(0.007, 0.007, 0.1, 0.12, 0.33, -0.14, { seg: 4 }), dark),
  ];
}
/** Where the player's lantern hangs (model space), for the light that goes with it (glFigures.js). */
export const LANTERN_AT = Object.freeze({ x: 0.12, y: 0.25, z: -0.14 });
/** Where the lantern's handle meets the hand (model space): it swings from here (render/gait.js, glFigures.js). */
export const SWING_PIVOT = Object.freeze({ x: 0.12, y: 0.32, z: -0.14 });

/**
 * Marks the lantern's vertices (`aSoft.z` 1, set by `markSoft`): below the hand and within a
 * small box round it, the sleeve excluded (cloak roles 1 and 2 in the GLB).
 */
function markLantern(geo, role = null) {
  const pos = geo.getAttribute('position');
  const w = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    if (role && (role[i] === 1 || role[i] === 2)) continue;
    const x = pos.getX(i); const y = pos.getY(i); const z = pos.getZ(i);
    if (Math.abs(x - LANTERN_AT.x) < 0.06 && Math.abs(z - LANTERN_AT.z) < 0.06 && y > 0.17 && y < SWING_PIVOT.y - 0.005) w[i] = 1;
  }
  // (Kept with the soft parts in one attribute, `aSoft`: a vertex shader has few to spare.)
  geo.userData.lantern = w;
  return geo;
}

/**
 * Marks the wanderer's moving parts (`aSoft`), which the figure shader moves (glFigures.js):
 * z, the lantern (`markLantern`, called first);
 * x, the cloak's skirt and its hem band, 0 at the waist to 1 at the hem (it trails a walk and stirs in the wind);
 * y, the hood, 0 at the collar to 1 above it (it turns to look about at rest).
 * The boots, pack, staff and lantern are left alone. `role`, `col`: the GLB's tint roles and colours.
 */
function markSoft(geo, role = null) {
  const pos = geo.getAttribute('position');
  const col = geo.getAttribute('color');
  const soft = new Float32Array(pos.count * 3);
  const lantern = geo.userData.lantern;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i); const y = pos.getY(i); const z = pos.getZ(i);
    const cloth = role ? role[i] === 1 || role[i] === 2 : true;
    const staff = !role && z > 0.1 && x > 0.04; // (the GLB's staff is not cloth; the built one has no roles to tell it by)
    // The hem band is not cloak-coloured in the GLB: it is the pale ring at the foot (the boots and the staff are dark).
    const band = role ? role[i] === 0 && y < SOFT.band && col.getX(i) + col.getY(i) + col.getZ(i) > 1.2 : false;
    if (y < SOFT.waist && ((cloth && !staff && Math.hypot(x, z) < 0.2) || band)) soft[i * 3] = ((SOFT.waist - y) / SOFT.waist) ** 1.5;
    if (cloth || (role && role[i] === 0 && Math.abs(z) < 0.1 && x > -0.09)) {
      // (The last: the dark inside of the cowl, which turns with it; the bedroll behind the head does not.)
      if (y > SOFT.collar && Math.abs(z) < 0.1155 && (cloth || y > SOFT.collar + 0.03)) {
        const k = Math.min(1, (y - SOFT.collar) / (SOFT.crown - SOFT.collar));
        soft[i * 3 + 1] = k * k * (3 - 2 * k);
      }
    }
  }
  if (lantern) for (let i = 0; i < pos.count; i++) soft[i * 3 + 2] = lantern[i];
  delete geo.userData.lantern;
  geo.setAttribute('aSoft', new THREE.BufferAttribute(soft, 3));
  return geo;
}
/** The heights the wanderer's soft parts run between (model space; `markSoft`). */
export const SOFT = Object.freeze({ waist: 0.3, band: 0.06, collar: 0.44, crown: 0.52 });

/** A wolf's shape; the Hound is a larger, darker one with burning eyes and a spined back. */
function canine({ coat, legs, belly, eyes = null, spines = null }) {
  const out = [
    part(ico(0.2, 0.085, 0.08, -0.02, 0.25, 0), coat),
    part(ico(0.11, 0.1, 0.085, 0.12, 0.27, 0), coat),
    part(ico(0.1, 0.05, 0.06, 0.06, 0.2, 0), belly),
    part(ico(0.075, 0.065, 0.06, 0.24, 0.33, 0), coat),
    part(cone(0.032, 0.11, 0.33, 0.31, 0, { seg: 5, rz: -PI / 2 }), coat),
    part(ico(0.016, 0.016, 0.018, 0.385, 0.31, 0), C(20, 20, 22)),
    part(cone(0.022, 0.06, 0.22, 0.4, 0.035, { seg: 4 }), coat),
    part(cone(0.022, 0.06, 0.22, 0.4, -0.035, { seg: 4 }), coat),
    part(cone(0.035, 0.17, -0.28, 0.22, 0, { seg: 5, rz: 2.0 }), coat),
  ];
  for (const x of [-0.13, 0.12]) {
    for (const z of [-0.045, 0.045]) {
      out.push(part(cyl(0.03, 0.02, 0.2, x, 0.11, z, { seg: 5 }), legs));
      out.push(part(ico(0.026, 0.014, 0.022, x + 0.012, 0.012, z), legs));
    }
  }
  if (eyes) for (const z of [-0.032, 0.032]) out.push(part(ico(0.014, 0.012, 0.012, 0.29, 0.35, z), eyes, 1));
  if (spines) for (const [x, h] of [[-0.12, 0.07], [-0.02, 0.09], [0.08, 0.08]]) out.push(part(cone(0.022, h, x, 0.33 + h / 2 - 0.02, 0, { seg: 4, rz: 0.35 }), spines));
  return out;
}

/** A gaunt, bipedal crimson werewolf Hound with shaggy dark mane, glowing ember eyes, and splayed claws. */
function hound() {
  const skin = C(132, 34, 38);
  const dark = C(86, 22, 26);
  const mane = C(44, 14, 18);
  const claw = C(178, 158, 148);
  const eye = C(255, 88, 32);
  const out = [
    part(cyl(0.072, 0.044, 0.21, 0.015, 0.40, 0, { seg: 7, rz: -0.14 }), skin),
    part(ico(0.082, 0.068, 0.092, 0.028, 0.505, 0), mane),
    part(ico(0.056, 0.048, 0.052, 0.09, 0.514, 0), dark),
    part(cone(0.032, 0.125, 0.165, 0.485, 0, { seg: 5, rz: -PI / 2 - 0.35 }), C(148, 44, 42)),
    part(ico(0.013, 0.012, 0.013, 0.226, 0.462, 0), C(18, 12, 14)),
    part(cone(0.022, 0.14, -0.105, 0.24, 0.025, { seg: 5, rz: 2.3 }), mane),
  ];
  for (const s of [-1, 1]) {
    out.push(part(cone(0.022, 0.07, 0.07, 0.558, s * 0.048, { seg: 4, rx: s * 0.38, rz: 0.38 }), mane));
    out.push(part(ico(0.014, 0.009, 0.013, 0.132, 0.517, s * 0.028), eye, 1));
    out.push(part(cyl(0.038, 0.028, 0.14, 0.005, 0.25, s * 0.072, { seg: 6, rz: -0.18 }), skin));
    out.push(part(cyl(0.025, 0.02, 0.18, -0.015, 0.11, s * 0.082, { seg: 6, rz: 0.22 }), skin));
    out.push(part(ico(0.044, 0.02, 0.028, 0.022, 0.018, s * 0.082), dark));
    out.push(part(cyl(0.028, 0.02, 0.24, 0.05, 0.36, s * 0.155, { seg: 5, rx: -s * 0.45, rz: -0.25 }), skin));
    out.push(part(cone(0.014, 0.07, 0.105, 0.215, s * 0.195, { seg: 4, rz: PI - 0.2 }), claw));
  }
  return out;
}

function boar() {
  const hide = C(116, 82, 58);
  const dark = C(80, 56, 40);
  const tusk = C(232, 224, 200);
  const out = [
    part(ico(0.21, 0.13, 0.12, -0.02, 0.22, 0), hide),
    part(ico(0.1, 0.09, 0.085, 0.19, 0.2, 0), hide),
    part(cyl(0.04, 0.045, 0.06, 0.29, 0.18, 0, { rz: -PI / 2 }), C(150, 110, 90)),
    part(cone(0.014, 0.07, 0.27, 0.22, 0.05, { seg: 4, rz: -0.4 }), tusk),
    part(cone(0.014, 0.07, 0.27, 0.22, -0.05, { seg: 4, rz: -0.4 }), tusk),
    part(cone(0.03, 0.05, 0.15, 0.3, 0.05, { seg: 4 }), dark),
    part(cone(0.03, 0.05, 0.15, 0.3, -0.05, { seg: 4 }), dark),
    part(cone(0.02, 0.08, -0.24, 0.24, 0, { seg: 4, rz: 2.2 }), dark),
  ];
  for (const x of [-0.15, -0.05, 0.05]) out.push(part(cone(0.026, 0.07, x, 0.36, 0, { seg: 4 }), dark));
  for (const x of [-0.12, 0.12]) for (const z of [-0.06, 0.06]) out.push(part(cyl(0.025, 0.02, 0.12, x, 0.06, z, { seg: 5 }), dark));
  return out;
}

function skeleton() {
  const bone = C(222, 214, 192);
  const dark = C(30, 28, 26);
  const blade = C(150, 146, 136);
  const out = [
    part(ico(0.065, 0.07, 0.06, 0, 0.62, 0, 1), bone),
    part(ico(0.016, 0.02, 0.016, 0.055, 0.63, 0.025), dark),
    part(ico(0.016, 0.02, 0.016, 0.055, 0.63, -0.025), dark),
    part(box(0.05, 0.025, 0.07, 0.02, 0.56, 0), bone),
    part(cyl(0.014, 0.014, 0.24, 0, 0.42, 0, { seg: 5 }), bone),
    part(box(0.06, 0.04, 0.12, 0, 0.31, 0), bone),
    part(cyl(0.014, 0.012, 0.3, 0, 0.15, 0.04, { seg: 5 }), bone),
    part(cyl(0.014, 0.012, 0.3, 0, 0.15, -0.04, { seg: 5 }), bone),
    part(cyl(0.012, 0.012, 0.22, 0.03, 0.42, 0.095, { seg: 5, rx: 0.25 }), bone),
    part(cyl(0.012, 0.012, 0.22, 0.03, 0.42, -0.095, { seg: 5, rx: -0.25 }), bone),
    part(box(0.26, 0.026, 0.012, 0.16, 0.32, 0.12), blade),
    part(box(0.02, 0.06, 0.03, 0.04, 0.32, 0.12), C(90, 66, 44)),
  ];
  for (let i = 0; i < 3; i++) out.push(part(box(0.035, 0.018, 0.15 - i * 0.02, 0.02, 0.4 + i * 0.045, 0), bone));
  return out;
}

function adder() {
  const scale = C(122, 138, 84);
  const band = C(80, 92, 54);
  return [
    part(torus(0.12, 0.04, -0.02, 0.04, 0), scale),
    part(torus(0.075, 0.034, 0, 0.11, 0), band),
    part(cyl(0.028, 0.034, 0.2, 0.08, 0.2, 0, { seg: 6, rz: -0.55 }), scale),
    part(ico(0.06, 0.034, 0.045, 0.16, 0.29, 0), scale),
    part(ico(0.01, 0.01, 0.01, 0.19, 0.305, 0.03), C(236, 206, 120), 0.4),
    part(ico(0.01, 0.01, 0.01, 0.19, 0.305, -0.03), C(236, 206, 120), 0.4),
    part(box(0.05, 0.004, 0.012, 0.23, 0.28, 0), C(180, 60, 50)),
  ];
}

/** One crow, built facing +x, then turned (`spin`) and placed. */
function crow(x, y, z, spin, flap) {
  const black = C(42, 44, 54);
  const beak = C(150, 140, 110);
  const at = (geo) => geo.rotateY(spin).translate(x, y, z);
  return [
    part(at(ico(0.055, 0.035, 0.035, 0, 0, 0)), black),
    part(at(ico(0.03, 0.028, 0.028, 0.05, 0.02, 0)), black),
    part(at(cone(0.011, 0.035, 0.09, 0.018, 0, { seg: 4, rz: -PI / 2 })), beak),
    part(at(box(0.07, 0.008, 0.1, -0.01, 0.01, 0.055).rotateX(-flap)), black),
    part(at(box(0.07, 0.008, 0.1, -0.01, 0.01, -0.055).rotateX(flap)), black),
    part(at(box(0.06, 0.008, 0.04, -0.07, 0, 0)), black),
  ];
}
const crows = () => [...crow(0, 0.55, 0, 0, 0.5), ...crow(-0.13, 0.4, 0.13, 0.6, -0.3), ...crow(0.1, 0.46, -0.14, -0.5, 0.2)];

function bear() {
  const fur = C(84, 62, 48);
  const dark = C(54, 40, 32);
  const out = [
    part(ico(0.25, 0.17, 0.16, -0.03, 0.3, 0), fur),
    part(ico(0.13, 0.1, 0.12, 0.07, 0.42, 0), fur),
    part(ico(0.1, 0.09, 0.09, 0.25, 0.37, 0), fur),
    part(ico(0.05, 0.04, 0.045, 0.34, 0.35, 0), C(130, 100, 76)),
    part(ico(0.018, 0.016, 0.02, 0.388, 0.36, 0), C(20, 18, 16)),
    part(ico(0.03, 0.03, 0.02, 0.22, 0.46, 0.06), fur),
    part(ico(0.03, 0.03, 0.02, 0.22, 0.46, -0.06), fur),
  ];
  for (const x of [-0.15, 0.13]) for (const z of [-0.08, 0.08]) out.push(part(cyl(0.045, 0.04, 0.2, x, 0.1, z, { seg: 6 }), dark));
  return out;
}

function wisp() {
  const light = C(190, 214, 176);
  return [
    part(ico(0.11, 0.11, 0.11, 0, 0.5, 0, 1), C(120, 170, 140), 0.3),
    part(ico(0.06, 0.06, 0.06, 0.075, 0.52, 0, 1), C(230, 244, 200), 0.8),
    part(cone(0.07, 0.26, 0, 0.33, 0, { seg: 6, rx: PI }), C(96, 140, 116), 0.2),
    part(ico(0.024, 0.024, 0.024, 0.16, 0.58, 0.04), light, 1),
    part(ico(0.02, 0.02, 0.02, -0.12, 0.62, -0.1), light, 1),
    part(ico(0.018, 0.018, 0.018, -0.05, 0.42, 0.15), light, 1),
  ];
}

function husk() {
  const stone = C(118, 128, 124);
  const dark = C(70, 78, 76);
  const shine = C(160, 214, 206);
  return [
    part(cone(0.17, 0.56, 0, 0.28, 0, { seg: 7 }), stone),
    part(ico(0.13, 0.07, 0.12, 0, 0.52, 0), stone),
    part(box(0.1, 0.12, 0.1, 0, 0.64, 0), dark),
    part(box(0.012, 0.016, 0.07, 0.051, 0.65, 0), shine, 1),
    part(box(0.04, 0.42, 0.28, 0.17, 0.32, 0), C(92, 100, 96)),
    part(box(0.045, 0.44, 0.03, 0.17, 0.32, 0.14), dark),
    part(box(0.045, 0.44, 0.03, 0.17, 0.32, -0.14), dark),
    part(box(0.012, 0.13, 0.05, 0.193, 0.36, 0), shine, 0.8),
    part(cyl(0.03, 0.03, 0.2, 0.09, 0.4, 0.08, { seg: 5, rz: -0.9 }), stone),
  ];
}

/**
 * The Stair-warden: a warden husk grown great. Built like the husk (the same
 * hooded mail and tall shield) with a crest, a ring of old bronze at the
 * neck and a long hammer held head-down, and drawn half as large again.
 */
function stairWarden() {
  const stone = C(108, 124, 116);
  const dark = C(60, 70, 68);
  const bronze = C(92, 138, 112);
  const shine = C(160, 214, 206);
  const iron = C(74, 78, 82);
  return [
    part(cone(0.19, 0.6, 0, 0.3, 0, { seg: 8 }), stone),
    part(cyl(0.192, 0.2, 0.04, 0, 0.02, 0, { seg: 8 }), bronze),
    part(ico(0.16, 0.08, 0.15, 0, 0.56, 0), stone),
    part(cyl(0.085, 0.1, 0.035, 0, 0.62, 0, { seg: 8 }), bronze),
    part(box(0.11, 0.13, 0.11, 0, 0.7, 0), dark),
    part(box(0.012, 0.018, 0.08, 0.057, 0.71, 0), shine, 1),
    part(box(0.03, 0.09, 0.02, -0.01, 0.8, 0), bronze),
    part(box(0.045, 0.5, 0.32, 0.19, 0.34, -0.03), C(84, 96, 92)),
    part(box(0.05, 0.52, 0.035, 0.19, 0.34, 0.13), dark),
    part(box(0.05, 0.52, 0.035, 0.19, 0.34, -0.19), dark),
    part(box(0.012, 0.2, 0.06, 0.215, 0.38, -0.03), shine, 0.8),
    part(box(0.012, 0.05, 0.16, 0.215, 0.4, -0.03), shine, 0.8),
    part(cyl(0.035, 0.035, 0.22, 0.08, 0.44, 0.13, { seg: 5, rz: -0.9 }), stone),
    // The hammer, head-down beside it.
    part(cyl(0.016, 0.016, 0.62, 0.06, 0.33, 0.24, { seg: 5 }), C(86, 66, 46)),
    part(box(0.2, 0.1, 0.1, 0.06, 0.06, 0.24), iron),
    part(box(0.205, 0.03, 0.105, 0.06, 0.06, 0.24), bronze),
  ];
}

/**
 * The pass: a stair cut into the cliff between two cut posts. `held`: its
 * warden's ward hangs between the posts, lit. The warden itself is its own
 * figure (figurePlace.js), standing on the stair while it holds it.
 */
function pass(held) {
  const rock = C(120, 114, 106);
  const worn = C(150, 144, 130);
  const dark = C(72, 70, 68);
  const out = [];
  // Five steps climbing away from the near edge.
  for (let i = 0; i < 5; i++) {
    out.push(part(box(0.46 - i * 0.03, 0.07 * (i + 1), 0.13, 0, 0.035 * (i + 1), 0.24 - i * 0.13), i % 2 ? rock : worn));
  }
  // The cliff the stair is cut from, on either side and behind.
  out.push(part(ico(0.17, 0.34, 0.28, -0.32, 0.2, -0.08, 1), dark));
  out.push(part(ico(0.17, 0.4, 0.28, 0.32, 0.22, -0.1, 1), dark));
  out.push(part(ico(0.4, 0.3, 0.12, 0, 0.3, -0.4, 1), dark));
  // The posts at the head of the stair.
  for (const x of [-0.2, 0.2]) {
    out.push(part(box(0.07, 0.42, 0.07, x, 0.56, -0.3), worn));
    out.push(part(cone(0.06, 0.07, x, 0.8, -0.3, { seg: 4, spin: PI / 4 }), worn));
    out.push(part(box(0.074, 0.03, 0.074, x, 0.62, -0.3), C(160, 214, 206), held ? 1 : 0));
  }
  if (held) out.push(part(box(0.33, 0.012, 0.012, 0, 0.62, -0.3), C(160, 214, 206), 1));
  return out;
}

function ruins() {
  const stone = C(200, 190, 164);
  const worn = C(150, 142, 122);
  const moss = C(104, 118, 80);
  return [
    part(box(0.62, 0.06, 0.42, 0, 0.03, 0), worn),
    part(cyl(0.055, 0.062, 0.56, -0.2, 0.34, -0.08, { seg: 8 }), stone),
    part(box(0.15, 0.05, 0.15, -0.2, 0.64, -0.08), stone),
    part(cyl(0.055, 0.062, 0.22, 0.03, 0.17, -0.1, { seg: 8 }), stone),
    part(cyl(0.055, 0.062, 0.42, 0.22, 0.27, -0.06, { seg: 8 }), stone),
    part(box(0.34, 0.07, 0.09, 0.04, 0.095, 0.13, 0.3), stone),
    part(ico(0.05, 0.04, 0.05, -0.18, 0.07, 0.14), moss),
    part(ico(0.04, 0.035, 0.04, 0.24, 0.07, 0.12), moss),
    part(ico(0.035, 0.03, 0.035, 0.1, 0.08, -0.16), worn),
  ];
}

/**
 * A great ruin (data/pois.js `ruins.great`): a broken keep in its own hex, and
 * pieces of its curtain wall over the six round it (figurePlace.js). The keep
 * is a hollow tower, one side fallen lower, its doorway towards +z.
 */
function ruinsKeep() {
  const stone = C(200, 190, 164);
  const worn = C(150, 142, 122);
  const moss = C(104, 118, 80);
  const dark = C(34, 32, 30);
  return [
    part(box(0.44, 0.06, 0.44, 0, 0.03, 0), worn),
    part(box(0.24, 0.02, 0.24, 0, 0.07, 0), dark),
    part(box(0.36, 1.02, 0.07, 0, 0.53, -0.145), stone), // back
    part(box(0.08, 0.08, 0.07, -0.14, 1.08, -0.145), stone), // its battlements
    part(box(0.08, 0.08, 0.07, 0.03, 1.08, -0.145), stone),
    part(box(0.07, 0.88, 0.29, -0.145, 0.47, 0), stone), // left
    part(box(0.07, 0.5, 0.29, 0.145, 0.28, 0), stone), // right, fallen lower
    part(box(0.07, 0.16, 0.12, 0.145, 0.6, -0.085), stone),
    part(box(0.11, 0.74, 0.07, -0.125, 0.4, 0.145), stone), // front, either side of the doorway
    part(box(0.11, 0.4, 0.07, 0.125, 0.23, 0.145), stone),
    part(box(0.03, 0.12, 0.012, -0.125, 0.58, 0.185), dark), // arrow slits
    part(box(0.03, 0.12, 0.012, 0, 0.78, -0.105), dark),
    part(box(0.06, 0.6, 0.1, -0.2, 0.33, -0.15), worn), // buttress
    part(box(0.1, 0.07, 0.09, -0.2, 0.035, 0.2, 0.4), stone), // fallen blocks
    part(box(0.08, 0.06, 0.08, -0.08, 0.03, 0.21, 1.1), worn),
    part(ico(0.05, 0.035, 0.05, -0.19, 0.08, 0.12), moss),
    part(ico(0.04, 0.03, 0.04, 0.17, 0.07, 0.17), moss),
    part(ico(0.035, 0.025, 0.04, -0.16, 0.92, 0.0), moss),
  ];
}

/** A length of a great ruin's curtain wall (along x, faces +z): standing, with a pier and a broken top, or tumbled low. */
function ruinsWall(standing) {
  const stone = C(200, 190, 164);
  const worn = C(150, 142, 122);
  const moss = C(104, 118, 80);
  const out = [part(box(0.66, 0.05, 0.16, 0, 0.025, 0), worn)];
  if (standing) {
    out.push(
      part(box(0.58, 0.28, 0.09, 0.02, 0.17, 0), stone),
      part(box(0.22, 0.16, 0.09, -0.16, 0.39, 0), stone),
      part(box(0.1, 0.07, 0.09, 0.0, 0.345, 0), stone),
      part(box(0.13, 0.56, 0.14, -0.26, 0.28, 0), worn), // a pier
      part(box(0.15, 0.04, 0.16, -0.26, 0.58, 0), stone),
    );
  } else {
    out.push(
      part(box(0.5, 0.12, 0.09, -0.04, 0.11, 0), stone),
      part(box(0.14, 0.1, 0.09, -0.22, 0.22, 0), stone),
      part(cyl(0.05, 0.05, 0.36, 0.12, 0.05, 0.13, { seg: 8, rz: PI / 2, spin: 0.25 }), stone), // a fallen column
    );
  }
  out.push(
    part(box(0.1, 0.07, 0.08, 0.22, 0.035, -0.13, 0.5), stone),
    part(box(0.08, 0.06, 0.08, -0.12, 0.03, 0.14, 1.2), worn),
    part(ico(0.05, 0.035, 0.05, 0.28, 0.06, 0.06), moss),
    part(ico(0.04, 0.03, 0.04, -0.2, 0.05, -0.1), moss),
  );
  return out;
}

/** A column still standing where two lengths of a great ruin's wall met, and a drum fallen from it. */
function ruinsColumn() {
  const stone = C(200, 190, 164);
  const worn = C(150, 142, 122);
  return [
    part(box(0.16, 0.06, 0.16, 0, 0.03, 0), worn),
    part(cyl(0.055, 0.062, 0.62, 0, 0.37, 0, { seg: 8 }), stone),
    part(box(0.15, 0.05, 0.15, 0, 0.7, 0), stone),
    part(cyl(0.055, 0.055, 0.12, 0.13, 0.055, 0.08, { seg: 8, rz: PI / 2, spin: 0.7 }), stone),
  ];
}

function camp() {
  const canvas = C(176, 138, 92);
  const dark = C(40, 30, 24);
  const wood = C(90, 66, 44);
  const stone = C(120, 116, 108);
  const out = [
    part(cone(0.25, 0.36, -0.07, 0.18, -0.06, { seg: 4, spin: PI / 4 }), canvas),
    part(cone(0.075, 0.17, -0.07, 0.085, 0.11, { seg: 4, spin: PI / 4 }).scale(1, 1, 0.5), dark),
    part(cyl(0.008, 0.008, 0.08, -0.07, 0.38, -0.06, { seg: 4 }), wood),
    part(cyl(0.018, 0.018, 0.16, 0.19, 0.025, 0.14, { seg: 5, rz: PI / 2, spin: 0.6 }), wood),
    part(cyl(0.018, 0.018, 0.16, 0.19, 0.025, 0.14, { seg: 5, rz: PI / 2, spin: -0.6 }), wood),
    part(cone(0.045, 0.12, 0.19, 0.09, 0.14, { seg: 5 }), C(250, 150, 70), 1),
    part(cone(0.025, 0.07, 0.19, 0.07, 0.14, { seg: 5 }), C(255, 220, 140), 1),
  ];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * PI * 2;
    out.push(part(ico(0.03, 0.022, 0.03, 0.19 + Math.cos(a) * 0.08, 0.015, 0.14 + Math.sin(a) * 0.08), stone));
  }
  out.push(part(cyl(0.03, 0.03, 0.18, -0.02, 0.03, 0.22, { seg: 6, rz: PI / 2 }), wood));
  return out;
}

function chest(open) {
  const wood = C(110, 76, 46);
  const band = C(214, 176, 96);
  const out = [
    part(box(0.24, 0.13, 0.16, 0, 0.065, 0), wood),
    part(box(0.03, 0.135, 0.165, -0.08, 0.066, 0), band),
    part(box(0.03, 0.135, 0.165, 0.08, 0.066, 0), band),
  ];
  if (open) {
    out.push(part(box(0.25, 0.17, 0.03, 0, 0.21, -0.085), wood));
    out.push(part(box(0.21, 0.01, 0.13, 0, 0.125, 0), C(24, 18, 14)));
  } else {
    out.push(part(box(0.25, 0.06, 0.17, 0, 0.16, 0), wood));
    out.push(part(box(0.035, 0.065, 0.175, -0.08, 0.16, 0), band));
    out.push(part(box(0.035, 0.065, 0.175, 0.08, 0.16, 0), band));
    out.push(part(box(0.04, 0.05, 0.012, 0, 0.12, 0.085), band, 0.15));
  }
  return out;
}

function shrine() {
  const stone = C(150, 152, 142);
  const base = C(104, 106, 98);
  return [
    part(box(0.36, 0.05, 0.26, 0, 0.025, 0), base),
    part(box(0.26, 0.05, 0.18, 0, 0.075, 0), base),
    part(box(0.14, 0.48, 0.07, 0, 0.34, 0), stone),
    part(cone(0.1, 0.08, 0, 0.62, 0, { seg: 4, spin: PI / 4 }).scale(1, 1, 0.55), stone),
    part(box(0.055, 0.15, 0.076, 0, 0.38, 0), C(160, 214, 206), 1),
    part(box(0.03, 0.03, 0.076, 0, 0.5, 0), C(160, 214, 206), 1),
  ];
}

function cave() {
  const rock = C(116, 110, 102);
  const moss = C(96, 108, 76);
  const dark = C(84, 80, 74);
  // A hill of rock with two shoulders and a lintel over a mouth that faces the near edge (+z), so it reads
  // as a way in and not a boulder.
  return [
    part(ico(0.38, 0.3, 0.3, 0, 0.12, -0.08, 1), rock),
    part(ico(0.18, 0.14, 0.16, 0.16, 0.3, -0.14), rock),
    part(ico(0.13, 0.05, 0.13, -0.1, 0.4, -0.12), moss),
    part(ico(0.17, 0.2, 0.16, -0.21, 0.13, 0.1), rock),
    part(ico(0.16, 0.18, 0.15, 0.22, 0.12, 0.1), dark),
    part(box(0.34, 0.07, 0.12, 0, 0.31, 0.16, 0.08), dark),
    part(ico(0.15, 0.04, 0.1, 0.02, 0.36, 0.14), moss),
    part(ico(0.13, 0.17, 0.05, 0, 0.12, 0.25), C(12, 10, 10)),
    part(ico(0.06, 0.04, 0.06, 0.15, 0.03, 0.31), rock),
    part(ico(0.04, 0.03, 0.04, -0.12, 0.02, 0.33), dark),
  ];
}

function waystone() {
  const stone = C(130, 136, 150);
  const shine = C(150, 170, 214);
  return [
    part(box(0.3, 0.05, 0.3, 0, 0.025, 0, 0.3), C(96, 100, 108)),
    part(cyl(0.07, 0.1, 0.78, 0, 0.44, 0, { seg: 4, spin: PI / 4 }), stone),
    part(cone(0.075, 0.08, 0, 0.87, 0, { seg: 4, spin: PI / 4 }), stone),
    ...[0.36, 0.48, 0.6].map((y) => part(box(0.128, 0.03, 0.128, 0, y, 0), shine, 1)),
  ];
}

function anomaly() {
  const crystal = C(206, 196, 240);
  return [
    part(ico(0.17, 0.05, 0.17, 0, 0.02, 0), C(60, 56, 74)),
    part(octa(0.05, 0.22, 0.05, 0, 0.2, 0), crystal, 0.8),
    part(octa(0.04, 0.15, 0.04, 0.1, 0.13, 0.05, { tz: -0.4 }), crystal, 0.8),
    part(octa(0.035, 0.12, 0.035, -0.09, 0.11, -0.03, { tz: 0.5 }), crystal, 0.8),
    part(octa(0.03, 0.1, 0.03, 0.02, 0.09, -0.11, { tx: -0.5 }), crystal, 0.8),
  ];
}

/** The sanctuary: a ring of standing stones round the hex, and a hearth behind the middle (where you stand). */
function sanctuary() {
  const stone = C(176, 170, 150);
  const out = [];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * PI * 2 + PI / 2;
    const h = 0.2 + 0.06 * ((i * 5) % 3) / 2;
    out.push(part(box(0.075, h, 0.05, Math.cos(a) * 0.64, h / 2, Math.sin(a) * 0.64, -a + PI / 2), stone));
  }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * PI * 2;
    out.push(part(ico(0.03, 0.024, 0.03, Math.cos(a) * 0.09, 0.016, -0.34 + Math.sin(a) * 0.09), C(110, 104, 96)));
  }
  out.push(part(cone(0.055, 0.15, 0, 0.09, -0.34, { seg: 5 }), C(236, 170, 90), 1));
  out.push(part(cone(0.03, 0.09, 0, 0.07, -0.34, { seg: 5 }), C(255, 226, 150), 1));
  return out;
}

// ---------------------------------------------------------------- gathering spots (figurePlace.js nodeModel)

/** A rough stone: a low-detail icosahedron turned about y, then squashed. */
const rock = (rx, ry, rz, x, y, z, spin = 0) => new THREE.IcosahedronGeometry(1, 0).rotateY(spin).rotateX(spin * 0.7).scale(rx, ry, rz).translate(x, y, z);

/** Loose stone: one large stone tipped on its side, a few smaller round it, grey as resourceArt.js draws them. */
function looseStone() {
  const hi = C(184, 186, 178);
  const mid = C(152, 154, 146);
  const lo = C(120, 122, 116);
  return [
    part(rock(0.12, 0.085, 0.1, -0.03, 0.06, -0.01, 0.4), hi),
    part(rock(0.08, 0.06, 0.075, 0.1, 0.042, 0.06, 1.3), mid),
    part(rock(0.065, 0.05, 0.06, -0.02, 0.036, 0.12, 2.1), lo),
    part(rock(0.04, 0.03, 0.04, -0.13, 0.024, 0.08, 0.9), mid),
    part(rock(0.035, 0.026, 0.035, 0.13, 0.02, -0.07, 2.6), lo),
    part(rock(0.025, 0.02, 0.025, 0.05, 0.015, -0.12, 1.7), hi),
  ];
}

/** Bare earth where something was taken: a low, dark patch of soil, a little proud of the grass. */
const scrape = (rx, rz, x = 0, z = 0) => part(cyl(rx, rx * 1.15, 0.005, x, 0.0025, z, { seg: 9 }).scale(1, 1, rz / rx), C(92, 70, 48));

/** Stone taken: the heap gone, a scraped patch of earth, a couple of chips left on it. */
function looseStoneTaken() {
  const lo = C(120, 122, 116);
  return [
    scrape(0.15, 0.12),
    part(rock(0.03, 0.02, 0.028, -0.05, 0.022, 0.03, 0.8), lo),
    part(rock(0.024, 0.017, 0.022, 0.06, 0.02, -0.02, 2.2), C(150, 152, 146)),
    part(rock(0.018, 0.013, 0.018, 0.01, 0.018, 0.07, 1.4), lo),
  ];
}

/** Herbs cut: short pale stalks, cut square, on a patch of turned earth; no leaves, no flowers. */
function herbPatchCut() {
  const stalk = [C(150, 160, 96), C(126, 138, 80)];
  const out = [scrape(0.13, 0.1)];
  const stubs = [[0, 0], [0.04, 0.03], [-0.04, 0.02], [0.02, -0.04], [-0.03, -0.03], [0.12, 0.07], [0.1, 0.1]];
  stubs.forEach(([x, z], i) => out.push(part(cyl(0.008, 0.01, 0.045, x, 0.03, z, { seg: 4 }), stalk[i % 2])));
  return out;
}

/** Herbs: a clump of leaves splayed from the middle, light and dark green, with a few pale flowers held above them. */
function herbPatch() {
  const leaves = [C(150, 196, 110), C(112, 160, 82), C(176, 214, 128)];
  const out = [];
  const n = 9;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * PI * 2 + (i % 2) * 0.3;
    const tilt = 0.55 + (i % 3) * 0.12;
    const h = 0.15 + (i % 3) * 0.03;
    const r = 0.04 + (h / 2) * Math.sin(tilt);
    out.push(part(cone(0.045, h, Math.cos(a) * r, (h / 2) * Math.cos(tilt), Math.sin(a) * r, { seg: 4, rx: tilt * Math.sin(a), rz: -tilt * Math.cos(a), spin: a }), leaves[i % 3]));
  }
  // A second clump, smaller, beside the first.
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * PI * 2;
    const tilt = 0.6;
    const h = 0.1;
    const r = 0.025 + (h / 2) * Math.sin(tilt);
    out.push(part(cone(0.036, h, 0.12 + Math.cos(a) * r, (h / 2) * Math.cos(tilt), 0.07 + Math.sin(a) * r, { seg: 4, rx: tilt * Math.sin(a), rz: -tilt * Math.cos(a) }), leaves[(i + 1) % 3]));
  }
  for (const [x, z, c] of [[0.0, 0.0, C(236, 232, 214)], [0.05, -0.04, C(214, 196, 240)], [-0.04, 0.04, C(236, 232, 214)], [0.12, 0.07, C(214, 196, 240)]]) {
    out.push(part(cyl(0.004, 0.004, 0.2, x, 0.1, z, { seg: 3 }), C(96, 140, 70)));
    out.push(part(ico(0.022, 0.016, 0.022, x, 0.205, z), c, 0.12));
  }
  return out;
}

/** Berry bushes: two round mounds of dark leaves and, while there are berries left, red berries all over their fronts and tops. */
function berryBushes(berries) {
  const leaf = [C(66, 110, 60), C(52, 92, 50)];
  const lobes = [[-0.04, 0.1, 0, 0.13], [0.1, 0.075, 0.05, 0.095], [-0.1, 0.06, 0.08, 0.08]];
  const out = lobes.map(([x, y, z, r], i) => part(ico(r, r * 0.9, r, x, y, z, 1), leaf[i % 2]));
  if (!berries) return out;
  const red = C(206, 56, 66);
  const dark = C(150, 30, 46);
  // Points over the fronts (+z) and tops of the mounds, fixed so every bush is the same.
  const dirs = [[0.2, 0.5, 0.84], [-0.5, 0.3, 0.8], [0.7, 0.2, 0.7], [-0.1, 0.9, 0.4], [0.5, 0.75, 0.4], [-0.75, 0.55, 0.35], [0.1, 0.15, 0.98]];
  lobes.forEach(([x, y, z, r], li) => {
    dirs.slice(0, li === 0 ? 7 : 4).forEach(([dx, dy, dz], i) => {
      const k = Math.hypot(dx, dy, dz);
      out.push(part(ico(0.022, 0.022, 0.022, x + (dx / k) * r * 0.95, y + (dy / k) * r * 0.86, z + (dz / k) * r * 0.95), (i + li) % 3 ? red : dark, 0.08));
    });
  });
  return out;
}

/** Deadfall: stacked fallen logs with pale cut ends (or scraped earth with wood chips when cleared). */
function deadfall(cleared) {
  const barkHi = C(158, 110, 68);
  const barkMid = C(124, 82, 48);
  const barkLo = C(94, 60, 34);
  const cut = C(226, 198, 148);
  if (cleared) {
    return [
      scrape(0.145, 0.12),
      part(box(0.068, 0.011, 0.02, -0.04, 0.01, 0.03, { spin: 0.45 }), cut),
      part(box(0.052, 0.01, 0.016, 0.05, 0.009, -0.02, { spin: -0.65 }), barkMid),
      part(box(0.04, 0.008, 0.014, 0.01, 0.008, 0.06, { spin: 1.1 }), cut),
    ];
  }
  const log = (r, len, x, y, z, spin, c) => part(cyl(r, r * 0.94, len, x, y, z, { seg: 7, rz: PI / 2, spin }), c);
  return [
    log(0.038, 0.29, 0, 0.038, 0.015, -0.26, barkMid),
    log(0.034, 0.27, 0, 0.033, -0.015, 0.4, barkLo),
    log(0.033, 0.24, 0.005, 0.088, -0.01, -0.2, barkHi),
    log(0.019, 0.14, 0.075, 0.038, 0.08, -0.4, barkHi),
  ];
}

/** Every model's parts, by key: 'player', each enemy type, each site model (figurePlace.js siteModel) and 'sanctuary'. */
const BUILDERS = Object.freeze({
  player,
  wolf: () => canine({ coat: C(104, 110, 116), legs: C(70, 74, 80), belly: C(140, 142, 140) }),
  hound,
  boar,
  skeleton,
  adder,
  crows,
  bear,
  wisp,
  husk,
  stairWarden,
  pass: () => pass(true),
  passOpen: () => pass(false),
  ruins,
  ruinsKeep,
  ruinsWall: () => ruinsWall(true),
  ruinsWallLow: () => ruinsWall(false),
  ruinsColumn,
  camp,
  chest: () => chest(false),
  chestOpen: () => chest(true),
  shrine,
  cave,
  waystone,
  anomaly,
  sanctuary,
  looseStone,
  looseStoneB: looseStone,
  looseStoneC: looseStone,
  looseStoneTaken,
  herbPatch,
  herbPatchB: herbPatch,
  herbPatchC: herbPatch,
  herbPatchCut,
  berryBushes: () => berryBushes(true),
  berryBushesB: () => berryBushes(true),
  berryBushesC: () => berryBushes(true),
  berryBushesBare: () => berryBushes(false),
  deadfall: () => deadfall(false),
  deadfallB: () => deadfall(false),
  deadfallC: () => deadfall(false),
  deadfallCleared: () => deadfall(true),
});
export const MODEL_KEYS = Object.freeze(Object.keys(BUILDERS));

/** Creatures and sites are built small and drawn this much larger, so they read at the map's usual zoom. */
const CREATURE = 1.6;
const SITE = 1.25;
/** Gathering spots are small things: drawn larger still, so they read beside the player and among the grass. */
const NODE = 1.75;
/** How large each model is drawn (the Hound is a wolf at a larger size; the chest is small for its glints). */
export const MODEL_SCALE = Object.freeze({
  player: CREATURE, wolf: CREATURE, hound: CREATURE * 1.35, boar: CREATURE, skeleton: CREATURE, adder: CREATURE,
  crows: CREATURE, bear: CREATURE, wisp: CREATURE, husk: CREATURE, stairWarden: CREATURE * 1.3,
  pass: SITE * 1.2, passOpen: SITE * 1.2,
  ruins: SITE, ruinsKeep: SITE * 1.3, ruinsWall: SITE * 1.3, ruinsWallLow: SITE * 1.3, ruinsColumn: SITE * 1.15, camp: SITE, chest: SITE * 1.3, chestOpen: SITE * 1.3, shrine: SITE, cave: SITE, waystone: SITE, anomaly: SITE,
  sanctuary: 1,
  looseStone: NODE, looseStoneB: NODE, looseStoneC: NODE, looseStoneTaken: NODE,
  herbPatch: NODE, herbPatchB: NODE, herbPatchC: NODE, herbPatchCut: NODE,
  berryBushes: NODE, berryBushesB: NODE, berryBushesC: NODE, berryBushesBare: NODE,
  deadfall: NODE, deadfallB: NODE, deadfallC: NODE, deadfallCleared: NODE,
});

/**
 * How each model idles (glFigures.js, while motion is allowed): `breath`
 * stretches it a little, `hover` lifts and lowers it.
 */
export const MODEL_IDLE = Object.freeze({
  player: { breath: 0.012, hover: 0 },
  wolf: { breath: 0.03, hover: 0 },
  hound: { breath: 0.04, hover: 0 },
  boar: { breath: 0.03, hover: 0 },
  skeleton: { breath: 0.015, hover: 0 },
  adder: { breath: 0.05, hover: 0 },
  crows: { breath: 0, hover: 0.04 },
  bear: { breath: 0.03, hover: 0 },
  wisp: { breath: 0.03, hover: 0.05 },
  husk: { breath: 0.01, hover: 0 },
  stairWarden: { breath: 0.008, hover: 0 },
});

/**
 * Builds the geometry of model `key`: one of MODEL_KEYS, or the player in a
 * look of its own, `player:<cloak>:<lantern>` (render/wandererLook.js wandererColours).
 */
export function buildModel(key) {
  if (key.startsWith('player:')) {
    const [, cloak, lantern] = key.split(':');
    const look = wandererColours({ cloak, lantern });
    const glb = GLB_MODELS.get('player');
    if (glb) return markSoft(markLantern(geometryFromGlb(glb, { cloak: look.cloak, lantern: look.lantern }), glb.role), glb.role);
    return markSoft(markLantern(merge(player({ cloak: look.cloak, lantern: look.lantern }))));
  }
  const glb = GLB_MODELS.get(key);
  if (glb) return geometryFromGlb(glb);
  const build = BUILDERS[key];
  if (!build) throw new Error(`no model for ${key}`);
  return merge(build());
}
