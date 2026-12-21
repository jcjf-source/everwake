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
import { gunzipGlb, openGlb } from './glbLoader.js';
import { STAND_INS, standIn } from './modelStandIns.js';
import { RUIN_SETS } from './ruinSets.js';
import { keeperArchitecture } from './keeperModels.js';
import { LANDMARK_KEYS } from './landmarkSites.js';
import { landmarkGeometry } from './landmarkStore.js';
import { countryBuilders, COUNTRY_IDLE, COUNTRY_SCALE, COUNTRY_STANCES } from './countryModels.js';
import { carvedSites } from './carvedSites.js';
import { carvedRooms } from './carvedRooms.js';
import { carvedNodes } from './carvedNodes.js';
import { carvedRuinStone } from './carvedRuinStone.js';
import { carvedDressings } from './carvedDressings.js';
import { carvedWonders } from './carvedWonders.js';
import { carvedCoast } from './carvedCoast.js';

/**
 * Blender-authored glTF 2.0 figure models (tools/blender/build_models.py ->
 * tools/pack-figures.mjs -> assets/models/everwake-figures.glb.gz). Loaded once at module init in both
 * browser and Node (fs), with procedural builders below as fallback. Each model is read out of it the
 * first time it is drawn (glbLoader.js openGlb).
 *
 * In the game the page fetches it (index.html `everwakeFigures`): it starts at once, moves the loading bar by the
 * bytes that have come, and tries again when the line drops, so this waits for that and not for a fetch of its own.
 * The game is not started without its figures: the hand-built stand-ins below are for pages without that loader
 * (the tool pages), Node, and a file that will not open.
 */
let GLB_MODELS = new Map();
const GLB_URL = new URL('../../assets/models/everwake-figures.glb.gz', import.meta.url);
try {
  if (typeof process !== 'undefined' && process.versions?.node) {
    const { readFileSync } = await import('node:fs');
    GLB_MODELS = openGlb(await gunzipGlb(readFileSync(GLB_URL)));
  } else if (typeof window !== 'undefined' && window.everwakeFigures) {
    GLB_MODELS = openGlb(await gunzipGlb(await window.everwakeFigures.bytes));
  } else if (typeof fetch === 'function') {
    const res = await fetch(GLB_URL);
    if (res.ok) GLB_MODELS = openGlb(await gunzipGlb(new Uint8Array(await res.arrayBuffer())));
  }
} catch (err) {
  // Fall back to the hand-built models if the file will not open.
  console.warn('Figures: using the hand-built models', err);
}

const toU8 = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));

/** Build a Three.js BufferGeometry from a parsed GLB mesh, optionally tinting player cloak/lantern roles. */
function geometryFromGlb(data, look = null) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(data.pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(data.nor, 3));
  let col = data.col;
  if (look) {
    col = new Uint8Array(data.col);
    const cloak = colour(...look.cloak);
    const cloakDark = colour(...look.cloak, 0.68);
    const lantern = colour(...look.lantern);
    const role = data.role;
    const shade = data.shade;
    for (let i = 0; i < role.length; i++) {
      const r = role[i];
      if (r === 1) {
        const s = shade ? shade[i] : 1;
        col[i * 3] = toU8(cloak.r * s); col[i * 3 + 1] = toU8(cloak.g * s); col[i * 3 + 2] = toU8(cloak.b * s);
      } else if (r === 2) {
        const s = shade ? shade[i] : 1;
        col[i * 3] = toU8(cloakDark.r * s); col[i * 3 + 1] = toU8(cloakDark.g * s); col[i * 3 + 2] = toU8(cloakDark.b * s);
      } else if (r === 3) {
        col[i * 3] = toU8(lantern.r); col[i * 3 + 1] = toU8(lantern.g); col[i * 3 + 2] = toU8(lantern.b);
      }
    }
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3, true));
  geo.setAttribute('aMat', new THREE.BufferAttribute(data.mat, 2, true));
  geo.setAttribute('aGlow', new THREE.BufferAttribute(data.glow, 1, true));
  // Other poses of the model (the wanderer's, the Stair-warden's, the keepers', the Hound's, the adder's and the beasts': `STANCES`): morph targets, each how far a vertex moves.
  if (data.morphs) {
    geo.morphAttributes.position = data.morphs.map((m) => new THREE.BufferAttribute(m.delta, 3));
    geo.morphTargetsRelative = true;
    geo.userData.morphs = data.morphs.map((m) => m.name);
  }
  // Stones that circle the model's head (`ORBIT`), and a shield it can let go of: marked in the spare sign of `aSoft.y` (−1, −2).
  if (data.role.includes(6)) {
    const soft = new Float32Array(data.role.length * 3);
    for (let i = 0; i < data.role.length; i++) if (data.role[i] >= 6) soft[i * 3 + 1] = 5 - data.role[i];
    geo.setAttribute('aSoft', new THREE.BufferAttribute(soft, 3));
  }
  return geo;
}

/** Add default `aMat` (roughness, metalness) and subtle AO shading to a procedurally merged figure geometry. */
function finishProcedural(geo, key = '') {
  const pos = geo.getAttribute('position');
  const nor = geo.getAttribute('normal');
  const col = geo.getAttribute('color');
  const glow = geo.getAttribute('aGlow');
  const count = pos.count;
  const mat = new Uint8Array(count * 2);
  const rough = key === 'ironKeeper' ? 122 : 209;
  const metal = key === 'ironKeeper' ? 140 : 0;
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < count; i++) {
    const y = pos.getY(i);
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  const spanY = Math.max(0.08, maxY - minY);
  for (let i = 0; i < count; i++) {
    mat[i * 2] = rough;
    mat[i * 2 + 1] = metal;
    if (glow.getX(i) < 0.25) {
      const h = Math.max(0, Math.min(1, (pos.getY(i) - minY) / spanY));
      const t = Math.min(1, h / 0.28);
      const ground = 0.84 + 0.16 * (t * t * (3 - 2 * t));
      const up = Math.max(0, Math.min(1, nor.getY(i) * 0.5 + 0.5));
      const s = ground * (0.88 + 0.12 * up) * (0.95 + 0.09 * h);
      col.setXYZ(i, Math.min(1, col.getX(i) * s), Math.min(1, col.getY(i) * s), Math.min(1, col.getZ(i) * s));
    }
  }
  geo.setAttribute('aMat', new THREE.BufferAttribute(mat, 2, true));
  geo.deleteAttribute('aLeaf');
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
  const L = LANTERN_AT;
  const P = SWING_PIVOT;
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
    // The arm, the hand and the lantern it carries, hung where the model's hangs (LANTERN_AT).
    part(cyl(0.024, 0.03, 0.17, L.x - 0.03, P.y + 0.07, L.z + 0.04, { seg: 5, rx: -0.3 }), cloak),
    part(ico(0.022, 0.022, 0.022, L.x, P.y + 0.01, L.z), C(170, 140, 110)),
    part(box(0.055, 0.07, 0.055, L.x, L.y, L.z), C(...look.lantern), 1),
    part(cone(0.042, 0.035, L.x, L.y + 0.05, L.z, { seg: 4, spin: PI / 4 }), dark),
    part(cyl(0.007, 0.007, 0.03, L.x, P.y - 0.02, L.z, { seg: 4 }), dark),
  ];
}
/**
 * The lantern as the model holds it, a little out in front (model space): `at`, its middle, and `pivot`,
 * where its handle meets the hand. Printed by tools/blender/bake_wanderer.py (as LANTERN_SCULPTED): copy the
 * line from there. (How far out it is held is the bake's `HOLD`.)
 */
const LANTERN_SCULPTED = Object.freeze({ at: Object.freeze({ x: 0.121, y: 0.305, z: -0.167 }), pivot: Object.freeze({ x: 0.114, y: 0.367, z: -0.169 }) });
/** Where the player's lantern hangs as it stands (model space), for the light that goes with it (glFigures.js). */
export const LANTERN_AT = LANTERN_SCULPTED.at;
/** Where the lantern's handle meets the hand (model space): it swings from here (render/gait.js, glFigures.js). */
export const SWING_PIVOT = LANTERN_SCULPTED.pivot;

/**
 * Marks the lantern's vertices (`aSoft.z` 1, set by `markSoft`): the GLB's lantern (roles 3 and 4:
 * its panes and the rest of it); in the built model, what is below the hand and within a small box round it.
 */
function markLantern(geo, role = null) {
  const pos = geo.getAttribute('position');
  const w = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    if (role) { if (role[i] === 3 || role[i] === 4) w[i] = 1; continue; }
    const x = pos.getX(i); const y = pos.getY(i); const z = pos.getZ(i);
    if (Math.abs(x - LANTERN_AT.x) < 0.06 && Math.abs(z - LANTERN_AT.z) < 0.06 && y > LANTERN_AT.y - 0.08 && y < SWING_PIVOT.y - 0.005) w[i] = 1;
  }
  // (Kept with the soft parts in one attribute, `aSoft`: a vertex shader has few to spare.)
  geo.userData.lantern = w;
  return geo;
}

/**
 * Marks the wanderer's soft parts (`aSoft`), which the figure shader moves (glFigures.js):
 * z, the lantern (`markLantern`, called first);
 * x, the cloth below the waist (the tunic's skirt, the cloak behind) and its pale edging, 0 at the waist to 1 at the hem
 *    (it trails a walk and stirs in the wind);
 * y, the hood, 0 at the collar to 1 above it (it turns to look about at rest).
 * The pack is left alone. `role`: the GLB's roles (glbLoader.js); the built model has none.
 * (Its legs, its arms and its staff are not the shader's: the model is baked in poses, `STANCES.player`.)
 */
function markSoft(geo, role = null) {
  const pos = geo.getAttribute('position');
  const soft = new Float32Array(pos.count * 3);
  const lantern = geo.userData.lantern;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i); const y = pos.getY(i); const z = pos.getZ(i);
    const cloth = role ? role[i] === 1 || role[i] === 2 : true;
    const staff = !role && z > 0.1 && x > 0.04; // (the GLB's staff is not cloth; the built one has no roles to tell it by)
    const trim = role ? role[i] === 5 : false;
    if (y < SOFT.waist && ((cloth && !staff) || trim)) soft[i * 3] = Math.min(1, (SOFT.waist - y) / (SOFT.waist - SOFT.hem)) ** 1.5;
    if (cloth || (role && role[i] === 0 && Math.abs(z) < 0.1 && x > -0.04)) {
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
/**
 * How far the lantern is from where it hangs as the model stands, in each of the model's poses
 * (`{ pose: [x, y, z] }`, model space; the GLB only): the middle of its vertices' moves. The lantern's
 * light goes with it (glFigures.js).
 */
function lanternMoves(data) {
  const moves = {};
  for (const m of data.morphs ?? []) {
    let n = 0; let x = 0; let y = 0; let z = 0;
    for (let i = 0; i < data.role.length; i++) {
      if (data.role[i] !== 3 && data.role[i] !== 4) continue;
      x += m.delta[i * 3]; y += m.delta[i * 3 + 1]; z += m.delta[i * 3 + 2]; n++;
    }
    if (n) moves[m.name] = [x / n, y / n, z / n];
  }
  return moves;
}
/**
 * The Stair-warden's rune stones circle its head (the figure shader, glFigures.js): about the upright
 * through `x`, `z` (model space), `rate` radians a second (from +x towards +z), rising and falling
 * by `bob` as they go. A vertex with `aSoft.y` −1 is one (the GLB's role 6: the bake tags them; −2, role 7, is its shield).
 * `x`, `z` and `rate` are printed by tools/blender/bake_stair_warden.py: copy them from there.
 */
export const ORBIT = Object.freeze({ x: 0.019, z: -0.018, rate: -1.047, bob: 0.008 });
/**
 * Models that are baked in more than one pose (the GLB's morph targets, by name), and how the
 * figure moves between them (glFigures.js; figurePlace.js `BATTLE_STANCES` says which a fight asks of an enemy,
 * `PLAYER_STANCE` which of the wanderer):
 *  - `track`: the poses along one line, each at a place on it: a figure's `stance` is a place on that
 *    line, and it is drawn between the two poses either side (null: the model as built). A change of
 *    stance travels the line, so from the block to the wind-up it passes through standing, and the
 *    hammer goes up through `up1` to `up4` (an arc: straight from one pose to the other, the arm would shrink;
 *    the places are how far the hammer has turned by each, printed by the bake);
 *  - `sway`: the idle's other pose; the figure rocks to it and back every `swaySeconds`, in any stance;
 *  - `ease`: how briskly it moves to a new stance (higher: quicker; about 3 / ease seconds to settle);
 *  - poses on no track (the Stair-warden's `stagger`, `bared`, `kneel1` and `kneel`) are held by a figure's `hold` (glFigures.js);
 *  - `walk`: a walk, once round, as `poses` at even times: a figure's `walk` (`{ phase, amount }`,
 *    render/enemyWalk.js) says where in it the model is and how much of it it takes. `stride`: how far
 *    the sculpt's own walk carries it in a round (model units; the bake prints it).
 *  - `run`: a run, as `walk`: a figure's `walk.run` (0…1) is how much of its going is the run's poses in
 *    place of the walk's, at the same point of the round;
 *  - `wrap`: a track that ends standing again (the wanderer's blow, the Iron-keeper's, the Hound's and the skeleton's: wound up, struck,
 *    recovered) is gone round, not gone back along: past `wrapFrom` on it the figure goes on to `wrap`,
 *    which is 0 again;
 *  - `fall`: a death, once through, as `poses` at even times after standing (the wanderer's: render/fall.js): a figure's
 *    `fall` (0…1) says how far through it is, and the model then takes nothing else (no stance, walk or idle).
 */
export const STANCES = Object.freeze({
  // (1 to 2 its blow, the hammer brought down in front; 2 to 3 back to standing. `bake_stair_warden.py` prints this line.)
  stairWarden: Object.freeze({
    track: Object.freeze([[-1, 'block'], [0, null], [0.187, 'up1'], [0.39, 'up2'], [0.593, 'up3'], [0.797, 'up4'], [1, 'windup'], [1.35, 'swing1'], [1.7, 'swing2'], [2, 'strike'], [2.5, 'recover'], [3, null]]),
    wrap: 3,
    wrapFrom: 1.1,
    sway: 'sway',
    swaySeconds: 6,
    ease: 7,
  }),
  // The Thorn-keeper: −1 a step forward behind its shield; 1 its spear up beside the head and levelled at the
  // wanderer, lifted there through `up1` to `up3` (tools/blender/bake_thorn_keeper.py prints this line).
  thornKeeper: Object.freeze({ track: Object.freeze([[-1, 'block'], [0, null], [0.25, 'up1'], [0.5, 'up2'], [0.75, 'up3'], [1, 'aim']]), sway: 'sway', swaySeconds: 6, ease: 7 }),
  // The Iron-keeper (tools/blender/bake_iron_keeper.py prints this line) stands behind its shield, which is planted
  // on the ground with its left hand on top: −1 down behind it, the shield drawn square before the body; 0 to 1 its
  // hammer lifted over the shoulder (`windup`: it holds there while it means to strike); 1 to 2 the blow, a step
  // past the shield and the hammer brought down (`strike`); 2 to 3 back to standing. Past `wrapFrom` the blow is
  // under way and goes on round (figurePlace.js `ENEMY_BLOWS` asks for it as the keeper lunges).
  ironKeeper: Object.freeze({ track: Object.freeze([[-1, 'block'], [0, null], [0.25, 'up1'], [0.5, 'up2'], [0.75, 'up3'], [1, 'windup'], [1.25, 'swing1'], [1.5, 'swing2'], [1.75, 'swing3'], [2, 'strike'], [2.5, 'recover'], [3, null]]), wrap: 3, wrapFrom: 1.1, sway: 'sway', swaySeconds: 5.5, ease: 10 }),
  // The adder lies coiled, idles and fights (tools/blender/bake_adder.py prints this line; its coils never move, only its neck):
  // −1 its guard, the neck drawn back and down over the coils (`block1`: half way there); 0 to 1 reared up and back, the neck folded
  // tight behind the head (`windup`: it holds there while it means to bite); 1 to 2 the bite, the neck thrown out straight in front
  // (`strike`); 2 to 3 back to how it lies. Past `wrapFrom` the bite is under way and goes on round (figurePlace.js `ENEMY_BLOWS`).
  adder: Object.freeze({ track: Object.freeze([[-1, 'block'], [-0.5, 'block1'], [0, null], [0.5, 'up1'], [1, 'windup'], [1.5, 'swing1'], [2, 'strike'], [2.5, 'recover'], [3, null]]), wrap: 3, wrapFrom: 1.1, sway: 'sway', swaySeconds: 4.8, ease: 10 }),
  // The husk (tools/blender/bake_husk.py prints this line) stands behind the Iron-keeper's shield, planted before it, a hand each
  // side of the middle of its top; the shield never moves. −1 its guard, sunk down behind the shield and leaning into it, the hands
  // still on it (`block1`: half way there); 0 to 1 the hands lifted off and the arms opened out wide to either side (`windup`: it
  // holds there while it means to strike); 1 to 2 the blow, the chest thrust forward over the shield and the arms flung wide and back
  // (`strike`); 2 to 3 the hands back to the shield. Past `wrapFrom` the blow is under way and goes on round.
  husk: Object.freeze({ track: Object.freeze([[-1, 'block'], [-0.5, 'block1'], [0, null], [0.25, 'up1'], [0.5, 'up2'], [0.75, 'up3'], [1, 'windup'], [1.5, 'swing1'], [2, 'strike'], [2.5, 'recover'], [3, null]]), wrap: 3, wrapFrom: 1.1, sway: 'sway', swaySeconds: 5, ease: 10 }),
  // The Stone-keeper (tools/blender/bake_stone_keeper.py prints this line) is a stone figure on a pillar that holds a rune slab, its
  // shield, before it by both sides: the slab and the arms move, each a block, the back bends a little with them, and it has no idle (it is stone). −1 its guard,
  // the slab lifted off the plinth and held out in front at arm's length, upright (`block1`: half way there); 0 to 1 the slab heaved
  // straight up, still upright, its pointed foot to the ground (`windup`: it holds there while it means to strike); 1 to 2 the
  // blow, the slab driven down and out in front, its point first (`strike`); 2 to 3 back to standing. Past `wrapFrom` the blow is under way and goes on round.
  stoneKeeper: Object.freeze({ track: Object.freeze([[-1, 'block'], [-0.5, 'block1'], [0, null], [0.2, 'up1'], [0.4, 'up2'], [0.6, 'up3'], [0.8, 'up4'], [1, 'windup'], [1.25, 'swing1'], [1.5, 'swing2'], [1.75, 'swing3'], [2, 'strike'], [2.5, 'recover'], [3, null]]), wrap: 3, wrapFrom: 1.1, ease: 9 }),
  // The wanderer (tools/blender/bake_wanderer.py prints this line): −1 its guard, low, the staff across the body;
  // 0 to 1 its blow, the staff lifted over the shoulder (`windup`) and brought down in front (`strike`), and 1 to 2
  // back to standing; a walk and a run, each once round in twelve poses (the right leg under the body and coming
  // forward at 0, as render/gait.js counts a stride); and its fall (Models/wanderer/death.fbx): a stagger, down on its knees
  // leaning on the staff, then forward onto its face, the staff and the lantern left lying.
  player: Object.freeze({
    track: Object.freeze([[-1, 'block'], [0, null], [0.2, 'up1'], [0.4, 'windup'], [0.6, 'swing1'], [0.8, 'swing2'], [1, 'strike'], [1.5, 'recover'], [2, null]]),
    wrap: 2,
    wrapFrom: 0.3,
    sway: 'sway',
    swaySeconds: 5,
    ease: 14,
    walk: Object.freeze({ poses: Object.freeze(['walk0', 'walk1', 'walk2', 'walk3', 'walk4', 'walk5', 'walk6', 'walk7', 'walk8', 'walk9', 'walk10', 'walk11']), stride: 0.560 }),
    run: Object.freeze({ poses: Object.freeze(['run0', 'run1', 'run2', 'run3', 'run4', 'run5', 'run6', 'run7', 'run8', 'run9', 'run10', 'run11']), stride: 0.787 }),
    fall: Object.freeze({ poses: Object.freeze(['fall1', 'fall2', 'fall3', 'fall4', 'fall5', 'fall6', 'fall7', 'fall8', 'fall9', 'fall10', 'fall11', 'fall12', 'fall13', 'fall14', 'fall15', 'fall16']) }),
  }),
  // The Hound stands, idles, walks and fights (tools/blender/bake_hound.py prints the track and the walk): −1 its
  // guard, a short step back with its forearms crossed before its face (`block1`: half way there, so the arms rise
  // in an arc); 0 to 1 its left arm (the near one in a fight) drawn out wide and back (`windup`: it holds there while it means to strike);
  // 1 to 2 the blow, a step in and the arm swept wide across the front (`strike`); 2 to 3 back to standing. Past
  // `wrapFrom` the blow is under way and goes on round (figurePlace.js `ENEMY_BLOWS` asks for it as the Hound lunges).
  hound: Object.freeze({
    track: Object.freeze([[-1, 'block'], [-0.5, 'block1'], [0, null], [0.33, 'up1'], [0.67, 'up2'], [1, 'windup'], [1.25, 'swing1'], [1.5, 'swing2'], [1.75, 'swing3'], [2, 'strike'], [2.5, 'recover'], [3, null]]),
    wrap: 3,
    wrapFrom: 1.1,
    sway: 'sway',
    swaySeconds: 3.9,
    ease: 10,
    walk: Object.freeze({ poses: Object.freeze(['walk0', 'walk1', 'walk2', 'walk3', 'walk4', 'walk5', 'walk6', 'walk7']), stride: 0.267 }),
  }),
  // The wolf, the boar and the bear (tools/blender/bake_wolf.py, bake_boar.py and bake_bear.py each print their line; the poses are
  // scripted in bake_beast.py). They have no weapon to swing: −1 is the guard, 0 to 1 what each holds while it means to strike,
  // 1 to 2 the blow, 2 to 3 back to standing; past `wrapFrom` the blow is under way and goes on round (figurePlace.js `ENEMY_BLOWS`).
  // The wolf: fallen back onto its haunches, head low and ears flat; gathered to spring, low in front; a lurch forward off its fore
  // feet with its jaws open.
  wolf: Object.freeze({ track: Object.freeze([[-1, 'block'], [-0.5, 'block1'], [0, null], [0.5, 'up1'], [1, 'windup'], [1.5, 'swing1'], [2, 'strike'], [2.5, 'recover'], [3, null]]), wrap: 3, wrapFrom: 1.1, sway: 'sway', swaySeconds: 4.2, ease: 10 }),
  // The boar: a step back with its head down and its tusks forward; its weight back and a fore foot lifted to paw the ground; a
  // lurch forward with its head thrown up.
  boar: Object.freeze({ track: Object.freeze([[-1, 'block'], [-0.5, 'block1'], [0, null], [0.5, 'up1'], [1, 'windup'], [1.5, 'swing1'], [2, 'strike'], [2.5, 'recover'], [3, null]]), wrap: 3, wrapFrom: 1.1, sway: 'sway', swaySeconds: 4.6, ease: 10 }),
  // The bear: on all fours with its head low and turned aside; reared up on its hind legs with its left paw raised (`up1` to `up3`:
  // it rises in an arc); down forward again with the paw swept down in front.
  bear: Object.freeze({ track: Object.freeze([[-1, 'block'], [-0.5, 'block1'], [0, null], [0.25, 'up1'], [0.5, 'up2'], [0.75, 'up3'], [1, 'windup'], [1.33, 'swing1'], [1.67, 'swing2'], [2, 'strike'], [2.5, 'recover'], [3, null]]), wrap: 3, wrapFrom: 1.1, sway: 'sway', swaySeconds: 5.2, ease: 10 }),
  // The skeleton (tools/blender/bake_skeleton.py prints this line) has a sword in its right hand and a round shield in its left:
  // −1 its guard, a step forward and low, the shield square before the body and the head just over its rim (`block1`: half way
  // there, so the shield arm rises in an arc); 0 to 1 its sword lifted in front and on up over the right shoulder (`windup`: it
  // holds there while it means to strike); 1 to 2 the blow, a step in and the sword brought down in front (`strike`); 2 to 3 back
  // to standing. Past `wrapFrom` the blow is under way and goes on round (figurePlace.js `ENEMY_BLOWS`).
  skeleton: Object.freeze({ track: Object.freeze([[-1, 'block'], [-0.5, 'block1'], [0, null], [0.25, 'up1'], [0.5, 'up2'], [0.75, 'up3'], [1, 'windup'], [1.25, 'swing1'], [1.5, 'swing2'], [1.75, 'swing3'], [2, 'strike'], [2.5, 'recover'], [3, null]]), wrap: 3, wrapFrom: 1.1, sway: 'sway', swaySeconds: 4.6, ease: 10 }),
  // The countries' beasts and lords (countryModels.js).
  ...COUNTRY_STANCES,
});
/**
 * How much of each pose a figure at `stance` on a track takes at time `t` (seconds; 0: nothing may
 * move): `{ pose: weight }`, the poses it takes none of left out. Pure.
 * `walk` (`{ phase, amount, run? }`, for a model with a walk): `amount` of the walk at `phase` (0…1, once
 * round: a share of the pose either side of it), and that much less of the idle's sway. `run` (0…1, for a
 * model with a run): that share of it is the run's poses in place of the walk's.
 * `fall` (0…1, for a model with a fall; null: it is not falling): how far through its fall it is, and it takes nothing else.
 */
export function stanceWeights(spec, stance = 0, t = 0, walk = null, fall = null) {
  const w = {};
  if (spec.fall && fall !== null) {
    // Standing at 0, then its poses at even times: a share of the pose either side.
    const { poses } = spec.fall;
    const u = Math.min(1, Math.max(0, fall)) * poses.length;
    const i = Math.min(poses.length - 1, Math.floor(u));
    const k = u - i;
    if (i > 0 && k < 1) w[poses[i - 1]] = 1 - k;
    if (k > 0) w[poses[i]] = k;
    return w;
  }
  const { track } = spec;
  const s = Math.min(track[track.length - 1][0], Math.max(track[0][0], stance));
  for (let i = 0; i + 1 < track.length; i++) {
    const [a, from] = track[i];
    const [b, to] = track[i + 1];
    if (s > b) continue;
    const k = (s - a) / (b - a);
    if (from && k < 1) w[from] = 1 - k;
    if (to && k > 0) w[to] = k;
    break;
  }
  const amount = spec.walk && walk ? Math.min(1, Math.max(0, walk.amount)) : 0;
  if (t && spec.sway && amount < 1) w[spec.sway] = (1 - amount) * (0.5 - 0.5 * Math.cos((2 * Math.PI * t) / spec.swaySeconds));
  if (amount > 0) {
    const run = spec.run ? Math.min(1, Math.max(0, walk.run ?? 0)) : 0;
    for (const [poses, share] of [[spec.walk.poses, amount * (1 - run)], [spec.run?.poses, amount * run]]) {
      if (!(share > 0)) continue;
      const u = (((walk.phase % 1) + 1) % 1) * poses.length;
      const i = Math.floor(u) % poses.length;
      const k = u - Math.floor(u);
      if (k < 1) w[poses[i]] = share * (1 - k);
      if (k > 0) w[poses[(i + 1) % poses.length]] = share * k;
    }
  }
  return w;
}
/**
 * A model's poses with others held over them: `w` (stanceWeights) given way to `hold` (`{ pose: share }`, all of them at
 * most 1 together). `bared` gives way instead: it is how the Stair-warden stands between blows once its shield is down.
 */
export function heldWeights(w, hold, sway = null) {
  const { bared = 0, ...over } = hold ?? {};
  const sum = Math.min(1, Object.values(over).reduce((a, b) => a + b, 0));
  const out = {};
  let track = 0;
  for (const [name, k] of Object.entries(w)) { out[name] = k * (1 - sum); if (name !== sway) track += k; }
  for (const [name, k] of Object.entries(over)) if (k > 0) out[name] = (out[name] ?? 0) + k;
  const open = bared * Math.max(0, 1 - track) * (1 - sum);
  if (open > 0) out.bared = open;
  return out;
}
/** The heights the wanderer's soft parts run between (model space; `markSoft`). */
export const SOFT = Object.freeze({ waist: 0.37, hem: 0.12, collar: 0.56, crown: 0.66 });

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

/** The Hound's stand-in when the pack is missing (the pack's is the sculpt: tools/blender/bake_hound.py): a gaunt, bipedal oxblood werewolf (a deep red: the bright crimson read as comical) with shaggy dark mane, glowing ember eyes, and splayed claws. */
function hound() {
  const skin = C(70, 12, 18);
  const dark = C(44, 9, 13);
  const mane = C(26, 8, 11);
  const claw = C(178, 158, 148);
  const eye = C(255, 88, 32);
  const out = [
    part(cyl(0.072, 0.044, 0.21, 0.015, 0.40, 0, { seg: 7, rz: -0.14 }), skin),
    part(ico(0.082, 0.068, 0.092, 0.028, 0.505, 0), mane),
    part(ico(0.056, 0.048, 0.052, 0.09, 0.514, 0), dark),
    part(cone(0.032, 0.125, 0.165, 0.485, 0, { seg: 5, rz: -PI / 2 - 0.35 }), C(82, 18, 20)),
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

/** `look` (optional): `{ stone, dark, shine, shield }` colours in place of the husk's own (the keepers of the stair's seals). */
function husk(look = {}) {
  const stone = look.stone ?? C(118, 128, 124);
  const dark = look.dark ?? C(70, 78, 76);
  const shine = look.shine ?? C(160, 214, 206);
  return [
    part(cone(0.17, 0.56, 0, 0.28, 0, { seg: 7 }), stone),
    part(ico(0.13, 0.07, 0.12, 0, 0.52, 0), stone),
    part(box(0.1, 0.12, 0.1, 0, 0.64, 0), dark),
    part(box(0.012, 0.016, 0.07, 0.051, 0.65, 0), shine, 1),
    part(box(0.04, 0.42, 0.28, 0.17, 0.32, 0), look.shield ?? C(92, 100, 96)),
    part(box(0.045, 0.44, 0.03, 0.17, 0.32, 0.14), dark),
    part(box(0.045, 0.44, 0.03, 0.17, 0.32, -0.14), dark),
    part(box(0.012, 0.13, 0.05, 0.193, 0.36, 0), shine, 0.8),
    part(cyl(0.03, 0.03, 0.2, 0.09, 0.4, 0.08, { seg: 5, rz: -0.9 }), stone),
  ];
}

/**
 * The keepers of the stair's seals (data/enemies.js `keeper`): each a husk in its own colours, drawn a tenth
 * larger, with one thing of its own. Built here only: they are not yet in the Blender pack (tools/blender).
 */
/** The Iron Keeper: dark iron mail with nothing in it (no light in the hood), and a hammer head-down beside it. */
function ironKeeper() {
  const iron = C(96, 104, 116);
  return [
    ...husk({ stone: iron, dark: C(46, 50, 58), shine: C(120, 128, 140), shield: C(72, 78, 88) }),
    part(cyl(0.014, 0.014, 0.5, 0.05, 0.27, 0.2, { seg: 5 }), C(86, 66, 46)),
    part(box(0.16, 0.08, 0.08, 0.05, 0.05, 0.2), C(60, 64, 70)),
  ];
}

/** The Stone Keeper: a warden gone to stone, pale and unlit, on a low plinth of the same stone. */
function stoneKeeper() {
  const stone = C(150, 146, 134);
  return [
    ...husk({ stone, dark: C(112, 108, 98), shine: C(170, 166, 152), shield: C(132, 128, 116) }),
    part(cyl(0.22, 0.24, 0.05, 0, 0.025, 0, { seg: 7 }), C(124, 120, 110)),
  ];
}

/** The Thorn Keeper: a husk the briar has grown through, green, with thorns standing out of its back and hood. */
function thornKeeper() {
  const briar = C(74, 104, 66);
  const thorn = C(52, 70, 44);
  return [
    ...husk({ stone: C(92, 120, 84), dark: C(54, 72, 50), shine: C(196, 220, 150), shield: briar }),
    part(cone(0.03, 0.2, -0.12, 0.5, 0.05, { seg: 5, rz: 0.9 }), thorn),
    part(cone(0.03, 0.18, -0.13, 0.36, -0.06, { seg: 5, rz: 1.1 }), thorn),
    part(cone(0.025, 0.1, -0.03, 0.71, 0.03, { seg: 5, rz: 0.3 }), thorn),
    part(cone(0.025, 0.14, -0.1, 0.24, 0.1, { seg: 5, rz: 1.2 }), thorn),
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

// Ruins are sculpted pieces in the pack (ruinSets.js). What follows are their stand-ins when the pack is missing
// (`RUIN_STAND_INS`): they are no models of their own.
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

/** A great ruin's broken keep: a hollow tower, one side fallen lower, its doorway towards +z. */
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

/** A sculpted ruin piece's stand-in when the pack is missing: the built model of its part, at the size that was drawn. */
const RUIN_STAND_INS = Object.freeze({
  site: [ruins, 1.25],
  keep: [ruinsKeep, 1.625],
  wall: [() => ruinsWall(true), 1.625],
  low: [() => ruinsWall(false), 1.625],
  column: [ruinsColumn, 1.4375],
});
const RUIN_PIECES = Object.values(RUIN_SETS).flatMap((set) => Object.entries(set).flatMap(([role, keys]) => keys.map((key) => [key, role])));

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
  const base = C(76, 82, 94);
  const stone = C(134, 142, 160);
  const hi = C(166, 174, 190);
  const trim = C(178, 154, 104);
  const shine = C(148, 194, 252);
  const core = C(222, 240, 255);
  const mz = -0.46;
  const out = [
    // Wide ceremonial hex dais + inner floor disc + glowing rune ring
    part(cyl(0.75, 0.78, 0.018, 0, 0.009, 0, { seg: 6, spin: PI / 6 }), base),
    part(cyl(0.45, 0.47, 0.014, 0, 0.025, 0, { seg: 12 }), hi),
    part(torus(0.405, 0.012, 0, 0.032, 0), shine, 1),
    part(box(0.036, 0.009, 0.24, 0, 0.033, -0.22), shine, 1),
    // Central monolith plinth & shaft at the back of the hex
    part(cyl(0.225, 0.25, 0.064, 0, 0.048, mz, { seg: 6 }), base),
    part(cyl(0.175, 0.195, 0.052, 0, 0.106, mz, { seg: 6 }), stone),
    part(cyl(0.098, 0.14, 0.83, 0, 0.55, mz, { seg: 8, spin: PI / 8 }), stone),
    ...[0.34, 0.55, 0.76].map((y, idx) => part(cyl(0.135 - idx * 0.011, 0.135 - idx * 0.011, 0.034, 0, y, mz, { seg: 8, spin: PI / 8 }), shine, 1)),
    ...[0.32, 0.53, 0.74].map((y, idx) => part(cyl(0.139 - idx * 0.011, 0.139 - idx * 0.011, 0.012, 0, y, mz, { seg: 8, spin: PI / 8 }), trim)),
    // Split-fork crown + suspended glowing core + floating capstone shard
    part(box(0.06, 0.42, 0.08, -0.09, 1.18, mz), hi),
    part(box(0.06, 0.42, 0.08, 0.09, 1.18, mz), hi),
    part(octa(0.054, 0.12, 0.054, 0, 1.18, mz), core, 1),
    part(octa(0.034, 0.07, 0.034, 0, 1.48, mz), shine, 1),
  ];
  // 6 ascending perimeter pylons around the hex rim
  for (const [ang, rad, h, w] of [
    [-2.38, 0.70, 0.72, 0.088], [2.38, 0.70, 0.72, 0.088],
    [-1.60, 0.75, 0.56, 0.080], [1.60, 0.75, 0.56, 0.080],
    [-0.84, 0.72, 0.38, 0.072], [0.84, 0.72, 0.38, 0.072],
  ]) {
    const a = PI / 2 + ang;
    const px = Math.cos(a) * rad;
    const pz = Math.sin(a) * rad;
    out.push(part(cyl(w * 0.34, w * 0.58, h, px, h / 2, pz, { seg: 6 }), stone));
    out.push(part(cyl(w * 0.50, w * 0.50, 0.026, px, h * 0.62, pz, { seg: 6 }), shine, 1));
  }
  return out;
}

/** A field's heart with its Heart gone: a cracked crater and the dull stubs of what stood round it. */
function anomaly() {
  const stub = C(92, 88, 108);
  return [
    part(ico(0.2, 0.05, 0.2, 0, 0.02, 0), C(58, 54, 72)),
    part(cyl(0.07, 0.085, 0.012, 0, 0.056, 0, { seg: 7 }), C(26, 24, 34)),
    part(octa(0.035, 0.07, 0.035, 0.1, 0.06, 0.05, { tz: -0.5 }), stub),
    part(octa(0.032, 0.06, 0.032, -0.1, 0.055, -0.03, { tz: 0.5 }), stub),
    part(octa(0.028, 0.05, 0.028, 0.02, 0.05, -0.11, { tx: -0.6 }), stub),
  ];
}

/** Drift (the Wind-knot): an empty centre, a tilted ring of shards in orbit round a knot of air. */
function anomalyDrift() {
  const shard = C(150, 188, 228);
  const out = [part(ico(0.2, 0.045, 0.2, 0, 0.02, 0), C(62, 70, 86))];
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * PI * 2;
    const y = 0.3 + 0.075 * Math.sin(a + 0.6);
    out.push(part(octa(0.05, 0.018, 0.018, 0, 0, 0).rotateY(-a + PI / 2).translate(Math.cos(a) * 0.185, y, Math.sin(a) * 0.185), i % 3 ? shard : C(204, 226, 250), i % 3 ? 0.55 : 0.8));
  }
  out.push(part(torus(0.055, 0.009, 0, 0, 0).rotateX(0.9).translate(0, 0.3, 0), C(232, 244, 255), 1));
  out.push(part(torus(0.05, 0.009, 0, 0, 0).rotateZ(1.1).translate(0, 0.3, 0), C(232, 244, 255), 1));
  return out;
}

/** Stillwater (the Unrippled): a black pool ringed with stones, more stones hanging over it, and one bead of water. */
function anomalyStillwater() {
  const rim = C(86, 100, 104);
  const hi = C(124, 142, 144);
  const out = [
    part(cyl(0.215, 0.235, 0.022, 0, 0.011, 0, { seg: 12 }), rim),
    part(cyl(0.185, 0.185, 0.004, 0, 0.024, 0, { seg: 14 }), C(12, 20, 26)),
    part(torus(0.115, 0.006, 0, 0.028, 0), C(120, 196, 186), 0.5),
    part(ico(0.036, 0.046, 0.036, 0, 0.5, 0, 1), C(214, 250, 244), 1),
  ];
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * PI * 2 + 0.2;
    const s = 0.034 + 0.014 * ((i * 7) % 3);
    out.push(part(ico(s * 1.2, s, s, Math.cos(a) * 0.215, 0.03, Math.sin(a) * 0.215), i % 2 ? hi : rim));
  }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * PI * 2.5 + 0.9;
    const r = 0.135 - 0.014 * i;
    const s = 0.04 - 0.004 * i;
    out.push(part(ico(s, s * 0.8, s * 0.9, Math.cos(a) * r, 0.14 + 0.058 * i, Math.sin(a) * r), i % 2 ? hi : rim));
  }
  return out;
}

/** Hollow Light (the Noon-seed): a broken ring of stone on its edge, a seed of light in the middle of it. */
function anomalyHollowLight() {
  const stone = C(150, 138, 108);
  const hi = C(196, 182, 142);
  const cy = 0.3;
  const out = [
    part(cyl(0.18, 0.2, 0.03, 0, 0.015, 0, { seg: 8 }), C(104, 96, 80)),
    part(cyl(0.12, 0.13, 0.018, 0, 0.039, 0, { seg: 8 }), stone),
    part(octa(0.036, 0.085, 0.036, 0, cy, 0), C(255, 244, 196), 1),
    part(box(0.085, 0.05, 0.06, 0.17, 0.045, 0.12, 0.5), stone),
    part(box(0.075, 0.045, 0.055, -0.18, 0.04, 0.1, -0.7), hi),
  ];
  for (let i = 0; i < 12; i++) {
    if (i === 2 || i === 7 || i === 8) continue;
    const a = ((i + 0.5) / 12) * PI * 2;
    out.push(part(box(0.07, 0.095, 0.085, 0, 0, 0).rotateZ(a).translate(Math.cos(a) * 0.205, cy + Math.sin(a) * 0.205, 0), i % 2 ? hi : stone));
  }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * PI * 2 + 0.26;
    out.push(part(octa(0.008, 0.028, 0.008, 0, 0, 0).rotateZ(a - PI / 2).translate(Math.cos(a) * 0.1, cy + Math.sin(a) * 0.1, 0), C(226, 206, 132), 0.45));
  }
  return out;
}

/** Mirefog (the Mire-breath): ribs arching over a mound of bones, fog banked between them, a green breath underneath. */
function anomalyMirefog() {
  const bone = C(206, 198, 170);
  const dark = C(160, 152, 126);
  const fog = C(150, 164, 128);
  const out = [
    part(ico(0.23, 0.05, 0.21, 0, 0.02, 0), C(70, 76, 58)),
    part(ico(0.055, 0.045, 0.05, 0, 0.08, 0), bone),
    part(ico(0.04, 0.033, 0.036, 0.06, 0.075, 0.03), dark),
    part(ico(0.042, 0.034, 0.038, -0.055, 0.075, 0.02), bone),
    part(cyl(0.02, 0.02, 0.4, 0, 0.06, 0, { seg: 6, rx: PI / 2 }), dark),
    part(ico(0.034, 0.042, 0.034, 0, 0.19, 0, 1), C(150, 240, 150), 1),
  ];
  for (let i = 0; i < 5; i++) {
    const z = -0.16 + i * 0.08;
    const h = 0.4 - 0.045 * Math.abs(i - 2);
    const w = 0.2 - 0.018 * Math.abs(i - 2);
    for (const side of [-1, 1]) {
      out.push(part(cyl(0.017, 0.02, h * 0.5, side * w, h * 0.25, z, { seg: 5 }), (i + (side > 0 ? 1 : 0)) % 2 ? bone : dark));
      out.push(part(cyl(0.008, 0.015, w * 0.95, side * w * 0.62, h * 0.74, z + 0.015, { seg: 5, rz: side * 0.72 }), (i + (side > 0 ? 1 : 0)) % 2 ? bone : dark));
    }
  }
  for (const [x, y, z, s] of [[0.1, 0.1, 0.1, 0.085], [-0.11, 0.09, -0.06, 0.09], [0.03, 0.13, -0.13, 0.07], [-0.05, 0.12, 0.14, 0.075]]) {
    out.push(part(ico(s, s * 0.38, s * 0.8, x, y, z), fog, 0.18));
  }
  return out;
}

/** The sanctuary: a grand central hearth plaza, the Insight Stone behind it, tent and workbench at the sides. */
function sanctuary() {
  const stone = C(176, 170, 150);
  const hi = C(204, 196, 174);
  const dark = C(112, 106, 96);
  const wood = C(96, 70, 46);
  const canvas = C(174, 140, 96);
  const flame = C(244, 168, 82);
  const core = C(255, 232, 158);
  const out = [
    part(cyl(0.75, 0.78, 0.018, 0, 0.009, 0, { seg: 6, spin: PI / 6 }), dark),
    part(cyl(0.50, 0.52, 0.014, 0, 0.025, 0, { seg: 12 }), stone),
    // Hearth firepit & tall flame
    part(cyl(0.165, 0.175, 0.024, 0, 0.032, -0.34, { seg: 10 }), dark),
    part(cone(0.078, 0.23, 0, 0.16, -0.34, { seg: 6 }), flame, 1),
    part(cone(0.046, 0.16, 0.01, 0.13, -0.34, { seg: 5 }), core, 1),
    // Insight Stone behind the hearth
    part(cyl(0.18, 0.21, 0.055, 0, 0.045, -0.60, { seg: 6 }), dark),
    part(cyl(0.07, 0.11, 0.92, 0, 0.55, -0.60, { seg: 6 }), hi),
    part(octa(0.034, 0.13, 0.034, 0, 0.60, -0.54), core, 1),
    // Tent (left) & workbench (right)
    part(cone(0.20, 0.30, -0.52, 0.17, -0.16, { seg: 4, spin: PI / 4 }), canvas),
    part(box(0.24, 0.04, 0.13, 0.52, 0.16, -0.16), wood),
    part(box(0.036, 0.052, 0.036, 0.62, 0.36, -0.06), core, 1),
  ];
  return out;
}

/** A monumental weathered trilithon gateway for the 6-hex outer Sanctuary ring. */
function sanctuaryArch() {
  const stone = C(176, 170, 150);
  const hi = C(204, 196, 174);
  const dark = C(114, 108, 98);
  const flame = C(255, 224, 148);
  return [
    part(box(0.26, 0.08, 0.24, -0.30, 0.04, 0), dark),
    part(box(0.26, 0.08, 0.24, 0.30, 0.04, 0), dark),
    part(cyl(0.088, 0.115, 0.88, -0.30, 0.52, 0, { seg: 6 }), stone),
    part(cyl(0.088, 0.115, 0.88, 0.30, 0.52, 0, { seg: 6 }), stone),
    part(box(0.92, 0.15, 0.21, 0, 1.03, 0), hi),
    part(box(0.036, 0.14, 0.178, -0.30, 0.46, 0), flame, 1),
    part(box(0.036, 0.14, 0.178, 0.30, 0.46, 0), flame, 1),
  ];
}

/** A curved arc of three massive standing menhirs for the 6-hex outer Sanctuary ring. */
function sanctuaryStones() {
  const stone = C(176, 170, 150);
  const hi = C(202, 194, 172);
  const dark = C(114, 108, 98);
  const flame = C(255, 224, 148);
  return [
    part(box(0.88, 0.11, 0.16, 0, 0.055, 0), dark),
    part(cyl(0.06, 0.12, 1.00, 0, 0.56, 0, { seg: 6 }), hi),
    part(cyl(0.05, 0.095, 0.72, -0.34, 0.40, 0.02, { seg: 6 }), stone),
    part(cyl(0.05, 0.095, 0.64, 0.34, 0.36, 0.02, { seg: 6 }), stone),
    part(box(0.034, 0.18, 0.148, 0, 0.64, 0), flame, 1),
  ];
}

/** A carved stone ward-brazier pillar at the 6 corners of the Sanctuary's outer ring. */
function sanctuaryBrazier() {
  const stone = C(176, 170, 150);
  const dark = C(112, 106, 96);
  const flame = C(244, 168, 82);
  const core = C(255, 232, 158);
  return [
    part(cyl(0.145, 0.165, 0.055, 0, 0.028, 0, { seg: 6 }), dark),
    part(cyl(0.072, 0.088, 0.48, 0, 0.30, 0, { seg: 8 }), stone),
    part(cyl(0.135, 0.095, 0.075, 0, 0.58, 0, { seg: 8 }), dark),
    part(cone(0.075, 0.21, 0, 0.75, 0, { seg: 6 }), flame, 1),
    part(cone(0.042, 0.14, 0, 0.72, 0, { seg: 5 }), core, 1),
  ];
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
      part(box(0.068, 0.011, 0.02, -0.04, 0.01, 0.03, 0.45), cut),
      part(box(0.052, 0.01, 0.016, 0.05, 0.009, -0.02, -0.65), barkMid),
      part(box(0.04, 0.008, 0.014, 0.01, 0.008, 0.06, 1.1), cut),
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

/** Fish shoal: silver fish circling at the water's surface (or a quiet ripple ring when fished out). */
function fishShoal(still) {
  if (still) {
    const ripple = C(142, 168, 184);
    return [
      part(torus(0.1, 0.008, 0, 0.005, 0).scale(1, 0.4, 1), ripple),
      part(torus(0.155, 0.006, 0, 0.004, 0).scale(1, 0.4, 1), ripple),
    ];
  }
  const hi = C(214, 226, 234);
  const mid = C(152, 176, 194);
  const fin = C(86, 114, 134);
  const out = [];
  const ring = [
    [0, 0.145, 1.0, hi],
    [PI, 0.142, 0.96, hi],
    [PI * 0.52, 0.092, 0.82, mid],
    [PI * 1.48, 0.095, 0.85, mid],
  ];
  for (const [a, r, s, c] of ring) {
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const yaw = Math.atan2(-Math.cos(a), -Math.sin(a));
    out.push(part(ico(0.065 * s, 0.022 * s, 0.016 * s, 0, 0, 0).rotateY(yaw).translate(x, -0.009, z), c));
    out.push(part(cone(0.016 * s, 0.032 * s, 0, 0, 0, { seg: 4, rz: PI / 2 }).rotateY(yaw).translate(x + Math.sin(a) * 0.065 * s, -0.009, z - Math.cos(a) * 0.065 * s), fin));
  }
  return out;
}

/** Interior props (cave & ruin exploration, render/figurePlace.js interiorFigures): all grounded at y = 0. */
function caveCrystal() {
  const base = C(58, 64, 74);
  const shard = C(110, 212, 216);
  const tip = C(198, 246, 248);
  return [
    part(ico(0.16, 0.055, 0.14, 0, 0.04, 0), base),
    part(cone(0.055, 0.34, 0, 0.19, 0, { seg: 5, rz: 0.08 }), shard, 0.9),
    part(cone(0.042, 0.24, 0.08, 0.13, 0.04, { seg: 5, rz: -0.34, rx: 0.18 }), tip, 1),
    part(cone(0.04, 0.22, -0.075, 0.12, -0.03, { seg: 5, rz: 0.36, rx: -0.14 }), shard, 0.9),
    part(cone(0.03, 0.15, -0.02, 0.09, 0.085, { seg: 5, rx: 0.42 }), tip, 1),
  ];
}

function stalagmite() {
  const dark = C(70, 66, 64);
  const rock = C(94, 87, 80);
  const pale = C(118, 108, 96);
  return [
    part(ico(0.17, 0.05, 0.15, 0, 0.035, 0), dark),
    part(cone(0.075, 0.36, -0.02, 0.19, 0, { seg: 6, rz: 0.06 }), rock),
    part(cone(0.052, 0.23, 0.085, 0.125, 0.04, { seg: 5, rz: -0.14 }), pale),
    part(cone(0.042, 0.17, -0.08, 0.095, -0.05, { seg: 5, rz: 0.18 }), dark),
  ];
}

function bonePile() {
  const bone = C(218, 210, 188);
  const worn = C(176, 168, 148);
  const dark = C(36, 34, 34);
  return [
    part(cyl(0.015, 0.014, 0.24, -0.02, 0.018, 0.03, { seg: 5, rz: PI / 2, spin: 0.4 }), bone),
    part(cyl(0.014, 0.013, 0.21, 0.04, 0.02, -0.03, { seg: 5, rz: PI / 2, spin: -0.65 }), worn),
    part(cyl(0.013, 0.012, 0.18, -0.05, 0.035, -0.01, { seg: 5, rz: PI / 2 - 0.18, spin: 1.1 }), bone),
    part(cyl(0.012, 0.012, 0.15, 0.02, 0.016, 0.07, { seg: 5, rz: PI / 2, spin: -0.15 }), worn),
    part(ico(0.058, 0.052, 0.054, 0.055, 0.058, 0.015, 1), bone),
    part(ico(0.014, 0.016, 0.014, 0.095, 0.062, 0.035), dark),
    part(ico(0.014, 0.016, 0.014, 0.095, 0.062, -0.005), dark),
  ];
}

function ruinBrazier() {
  const stone = C(124, 120, 110);
  const iron = C(54, 56, 62);
  const ember = C(246, 142, 58);
  const flame = C(255, 224, 142);
  return [
    part(cyl(0.11, 0.14, 0.06, 0, 0.03, 0, { seg: 6 }), stone),
    part(cyl(0.045, 0.06, 0.22, 0, 0.16, 0, { seg: 6 }), iron),
    part(cyl(0.135, 0.075, 0.09, 0, 0.3, 0, { seg: 7 }), iron),
    part(ico(0.09, 0.04, 0.09, 0, 0.34, 0), ember, 0.9),
    part(cone(0.065, 0.16, 0, 0.42, 0, { seg: 5 }), ember, 1),
    part(cone(0.036, 0.11, 0.01, 0.41, 0.01, { seg: 5 }), flame, 1),
  ];
}

function interiorAltar() {
  const base = C(108, 104, 96);
  const stone = C(156, 150, 136);
  const gold = C(238, 208, 128);
  return [
    part(box(0.38, 0.05, 0.26, 0, 0.025, 0), base),
    part(box(0.28, 0.17, 0.18, 0, 0.135, 0), stone),
    part(box(0.32, 0.04, 0.22, 0, 0.24, 0), stone),
    part(box(0.09, 0.16, 0.04, 0, 0.34, -0.02), base),
    part(octa(0.042, 0.065, 0.042, 0, 0.35, 0.02), gold, 0.95),
  ];
}

function interiorArch() {
  const tones = [C(150, 142, 132), C(126, 121, 117), C(168, 158, 142)];
  const pale = C(196, 218, 226);
  const out = [];
  // Rocks from one foot, over, to the other: large at the feet and small at the crown, none of them quite in line.
  for (let i = 0; i <= 8; i++) {
    const a = Math.PI * (i / 8);
    const crown = Math.sin(a);
    const jut = wob(700 + i);
    const r = 0.115 - 0.035 * crown + 0.02 * jut;
    const rock = ico(r * 1.15, r * (0.9 + 0.3 * wob(720 + i)), r * 1.05, 0, 0, 0).rotateX(jut * 2).rotateZ(a + jut)
      .translate(Math.cos(a) * (0.27 + 0.02 * jut), 0.05 + crown * 0.4, (wob(740 + i) - 0.5) * 0.05);
    out.push(part(rock, tones[i % 3]));
  }
  for (const [x, z, r, k] of [[-0.39, 0.03, 0.1, 1], [0.4, -0.02, 0.12, 0], [-0.3, 0.12, 0.06, 2], [0.31, 0.13, 0.05, 1]]) out.push(part(ico(r, r * 0.75, r, x, r * 0.5, z).rotateY(k), tones[k]));
  out.push(part(box(0.4, 0.012, 0.1, 0, 0.008, 0.02), pale, 0.65));
  return out;
}

function salvageStash() {
  const wood = C(116, 84, 52);
  const cloth = C(132, 114, 86);
  const band = C(236, 198, 108);
  return [
    part(box(0.18, 0.11, 0.14, -0.04, 0.055, 0, 0.22), wood),
    part(ico(0.085, 0.06, 0.075, 0.09, 0.05, 0.04), cloth),
    part(box(0.19, 0.022, 0.145, -0.04, 0.065, 0, 0.22), band, 0.45),
    part(octa(0.032, 0.042, 0.032, 0.05, 0.135, 0.02), band, 0.9),
  ];
}

function crackedSeam() {
  const rock = C(68, 70, 78);
  const dark = C(46, 48, 56);
  const vein = C(238, 186, 88);
  return [
    part(ico(0.17, 0.15, 0.14, -0.03, 0.1, 0), rock),
    part(ico(0.12, 0.11, 0.12, 0.1, 0.08, 0.03), dark),
    part(box(0.032, 0.18, 0.16, 0.02, 0.12, 0.02, 0.25), vein, 0.9),
    part(octa(0.035, 0.05, 0.035, 0.04, 0.22, 0.02), vein, 1),
  ];
}

function companyNote() {
  const stone = C(118, 114, 108);
  const wood = C(96, 70, 46);
  const paper = C(238, 230, 206);
  return [
    part(ico(0.11, 0.055, 0.1, 0, 0.04, 0), stone),
    part(ico(0.075, 0.045, 0.07, 0.01, 0.095, -0.01), stone),
    part(cyl(0.012, 0.014, 0.26, 0.06, 0.13, 0.03, { seg: 5, rz: -0.1 }), wood),
    part(box(0.09, 0.075, 0.012, 0.075, 0.21, 0.045, 0.25), paper, 0.5),
  ];
}

// ---- A ruin from the inside (render/interiorRuins.js): what its walls are built up from, and what its rooms hold. The
// walls' own pieces (course, post, sill, pier, inlay) are in pale stone and take the tint of the ruin's set.

/** A repeatable 0 … 1 for a part's small unevenness. */
const wob = (n) => { const v = Math.sin(n * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };
const PALE = [158, 152, 138];
const stoneOf = (n, k = 1) => { const t = k * (0.86 + 0.24 * wob(n)); return C(PALE[0] * t, PALE[1] * t, PALE[2] * t * (0.97 + 0.05 * wob(n + 3))); };

/** One length of a wall's low courses, along x (1 long): a footing and two rows of blocks, the upper one broken by `salt`. */
function wallCourse(salt) {
  const out = [part(box(1.02, 0.07, 0.25, 0, 0.015, 0), stoneOf(salt, 0.8))];
  for (const [row, y, h, d] of [[0, 0.1, 0.1, 0.19], [1, 0.195, 0.09, 0.165]]) {
    let x = -0.5;
    let n = salt * 10 + row * 5;
    while (x < 0.499) {
      let w = 0.2 + 0.14 * wob(n);
      if (0.5 - x - w < 0.12) w = 0.5 - x;
      if (row === 0 || wob(n + 40) > 0.34) {
        const top = h * (row ? 0.75 + 0.5 * wob(n + 9) : 1);
        out.push(part(box(w - 0.012, top, d * (0.94 + 0.12 * wob(n + 5)), x + w / 2, y - h / 2 + top / 2, (wob(n + 6) - 0.5) * 0.02, row ? (wob(n + 7) - 0.5) * 0.08 : 0), stoneOf(n)));
      }
      x += w;
      n += 1;
    }
  }
  return out;
}

/** The block a wall ends or turns on. */
function ruinPost() {
  return [
    part(cyl(0.17, 0.19, 0.08, 0, 0.03, 0, { seg: 6 }), stoneOf(1, 0.82)),
    part(cyl(0.135, 0.145, 0.15, 0, 0.14, 0, { seg: 6, spin: 0.1 }), stoneOf(2)),
    part(cyl(0.125, 0.135, 0.11, 0.006, 0.27, 0.004, { seg: 6, spin: -0.07 }), stoneOf(3, 0.95)),
    part(cyl(0.155, 0.13, 0.045, 0, 0.345, 0, { seg: 6 }), stoneOf(4, 1.06)),
  ];
}

/** The worn step of a doorway, level with the paving. */
function ruinSill() {
  return [-0.3, 0, 0.3].map((x, i) => part(box(0.285, 0.05, 0.3 + 0.03 * i, x, -0.008 + 0.004 * i, 0, (i - 1) * 0.03), stoneOf(20 + i, 1.02)));
}

/** The way out: a step with the day's pale light on it, between two jambs. */
function ruinThreshold() {
  return [
    ...[-1, 1].flatMap((s) => [part(box(0.2, 0.1, 0.3, s * 0.47, 0.05, 0), stoneOf(30 + s, 0.85)), part(box(0.15, 0.34, 0.22, s * 0.47, 0.26, 0, s * 0.05), stoneOf(33 + s)), part(box(0.19, 0.06, 0.26, s * 0.47, 0.45, 0), stoneOf(36 + s, 1.05))]),
    part(box(0.78, 0.04, 0.34, 0, 0.004, 0), stoneOf(38, 1.05)),
    part(box(0.7, 0.012, 0.1, 0, 0.028, 0.06), C(196, 218, 226), 0.65),
  ];
}

/** A great pier broken off low, its drums beside it. */
function ruinPier() {
  return [
    part(cyl(0.42, 0.46, 0.08, 0, 0.04, 0, { seg: 8 }), stoneOf(50, 0.84)),
    part(cyl(0.34, 0.38, 0.08, 0, 0.12, 0, { seg: 8 }), stoneOf(51, 0.95)),
    part(cyl(0.27, 0.29, 0.2, 0, 0.26, 0, { seg: 8, spin: 0.2 }), stoneOf(52)),
    part(cyl(0.255, 0.27, 0.12, 0.01, 0.42, 0.01, { seg: 8, rz: 0.1 }), stoneOf(53, 1.05)),
    part(cyl(0.24, 0.24, 0.2, 0.56, 0.2, 0.16, { seg: 8, rx: PI / 2, spin: 0.3 }), stoneOf(54, 0.96)),
    part(ico(0.12, 0.08, 0.1, 0.42, 0.05, -0.28), stoneOf(55, 0.85)),
  ];
}

/** The altar of the heart: three broad steps, a block with a cloth of dust over it, and a stele that holds the light. */
function heartAltar() {
  const gold = C(238, 208, 128);
  return [
    part(box(0.98, 0.05, 0.44, 0, 0.025, 0), stoneOf(210, 0.82)), part(box(0.82, 0.05, 0.34, 0, 0.075, -0.02), stoneOf(211, 0.92)),
    part(box(0.56, 0.17, 0.2, 0, 0.185, -0.04), stoneOf(212, 1)), part(box(0.66, 0.04, 0.26, 0, 0.29, -0.04), stoneOf(213, 1.12)),
    ...[-0.17, 0, 0.17].map((x, i) => part(box(0.11, 0.1, 0.012, x, 0.185, 0.063), stoneOf(214 + i, 0.72))),
    part(box(0.17, 0.2, 0.05, 0, 0.41, -0.08), stoneOf(218, 0.95)), part(octa(0.04, 0.07, 0.03, 0, 0.43, -0.05), gold, 1),
    ...[-1, 1].flatMap((s) => [part(cyl(0.02, 0.024, 0.1, s * 0.25, 0.36, -0.03, { seg: 6 }), C(232, 220, 190)), part(cone(0.016, 0.055, s * 0.25, 0.44, -0.03, { seg: 5 }), C(255, 208, 120), 1),
      part(cyl(0.02, 0.024, 0.06, s * 0.19, 0.34, 0.01, { seg: 6 }), C(232, 220, 190)), part(cone(0.016, 0.05, s * 0.19, 0.395, 0.01, { seg: 5 }), C(255, 208, 120), 1)]),
  ];
}

/**
 * The floor of the heart: rings of set stone about its middle, worn through in places. The rings in its middle hex, or
 * (`side`) a sixth of the wide rings and rays round that, about +x: one to a hex, so none lies where the floor is not.
 */
function heartInlay(side = false) {
  const pale = (n) => stoneOf(n, 1.2);
  const red = (n) => { const t = 0.85 + 0.3 * wob(n); return C(126 * t, 62 * t, 48 * t); };
  const gold = C(206, 164, 92);
  const out = [];
  const tile = (r0, r1, a0, a1, c, glow = 0) => {
    const p = (r, a) => [Math.cos(a) * r, 0.012, Math.sin(a) * r];
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([...p(r0, a0), ...p(r0, a1), ...p(r1, a1), ...p(r0, a0), ...p(r1, a1), ...p(r1, a0)], 3));
    geo.computeVertexNormals();
    out.push(part(geo, c, glow));
  };
  const ring = (r0, r1, n, c, worn, salt, glow = 0, only = n) => {
    for (let i = 0; i < only; i++) {
      if (wob(salt + i) < worn) continue;
      const a = (i / n) * PI * 2 - (only < n ? PI / 6 : 0);
      tile(r0, r1, a + 0.012 / r1, a + (PI * 2) / n - 0.012 / r1, c(salt + i), glow);
    }
  };
  if (!side) {
    ring(0.62, 0.68, 24, () => gold, 0.12, 60, 0.35);
    ring(0.7, 0.92, 24, (n) => (n % 2 ? pale(n) : red(n)), 0.1, 100);
    return out;
  }
  ring(1.42, 1.5, 36, red, 0.12, 140, 0, 6);
  ring(1.52, 1.72, 36, pale, 0.18, 192, 0, 6);
  ring(1.74, 1.79, 36, () => gold, 0.2, 241, 0.3, 6);
  tile(0.96, 1.4, -0.035, 0.035, red(310));
  tile(1.0, 1.38, PI / 6 - 0.03, PI / 6 + 0.03, pale(311));
  return out;
}

function sarcophagus(open = false) {
  const out = [
    part(box(0.74, 0.06, 0.4, 0, 0.03, 0), stoneOf(70, 0.78)),
    part(box(0.62, 0.17, 0.28, 0, 0.145, 0), stoneOf(71, 0.94)),
    ...[-0.2, 0, 0.2].map((x, i) => part(box(0.12, 0.1, 0.012, x, 0.145, 0.143), stoneOf(72 + i, 0.72))),
  ];
  if (!open) {
    out.push(part(box(0.68, 0.045, 0.34, 0, 0.25, 0), stoneOf(75, 1.05)), part(box(0.54, 0.035, 0.2, 0, 0.288, 0), stoneOf(76, 1.1)));
    // The one who lies in it, in low relief.
    out.push(part(ico(0.05, 0.035, 0.045, -0.2, 0.315, 0), stoneOf(77, 1.12)), part(box(0.26, 0.035, 0.11, -0.01, 0.315, 0), stoneOf(78, 1.06)), part(box(0.05, 0.05, 0.1, 0.15, 0.32, 0), stoneOf(79, 1.02)));
  } else {
    out.push(part(box(0.56, 0.012, 0.22, 0, 0.232, 0), C(24, 22, 22)), part(box(0.68, 0.045, 0.34, 0.1, 0.262, 0.13, 0.32), stoneOf(75, 1.05)));
    out.push(part(ico(0.04, 0.035, 0.036, -0.2, 0.245, -0.04), C(206, 198, 176)));
  }
  return out;
}

function urns() {
  const clay = (n) => { const t = 0.8 + 0.35 * wob(n); return C(126 * t, 96 * t, 74 * t); };
  const jar = (x, z, k, n) => [
    part(cyl(0.085 * k, 0.05 * k, 0.1 * k, x, 0.05 * k, z, { seg: 8 }), clay(n)),
    part(cyl(0.055 * k, 0.085 * k, 0.08 * k, x, 0.14 * k, z, { seg: 8 }), clay(n + 1)),
    part(cyl(0.065 * k, 0.048 * k, 0.03 * k, x, 0.195 * k, z, { seg: 8 }), clay(n + 2)),
  ];
  return [
    ...jar(-0.12, -0.06, 1.35, 80), ...jar(0.1, -0.12, 1.05, 84),
    // One on its side, broken, and its shards.
    part(cyl(0.085, 0.05, 0.14, 0.13, 0.075, 0.12, { seg: 8, rz: 1.35, spin: 0.4 }), clay(88)),
    part(box(0.07, 0.012, 0.05, 0.0, 0.01, 0.17, 0.6), clay(90)), part(box(0.05, 0.012, 0.06, 0.24, 0.01, 0.02, 1.2), clay(91)), part(box(0.05, 0.012, 0.035, -0.08, 0.01, 0.12, 2), clay(92)),
  ];
}

/** Candles burnt down on a block. */
function candles() {
  const wax = C(232, 220, 190);
  const flame = C(255, 208, 120);
  const out = [part(box(0.34, 0.11, 0.24, 0, 0.055, 0, 0.1), stoneOf(95, 0.9)), part(cyl(0.15, 0.17, 0.02, 0, 0.12, 0, { seg: 9 }), wax)];
  [[-0.09, 0.02, 0.15], [0, -0.05, 0.2], [0.08, 0.03, 0.11], [0.03, 0.07, 0.07], [-0.03, 0.07, 0.1], [0.24, 0.08, 0.08], [-0.25, 0.04, 0.1]].forEach(([x, z, h], i) => {
    const foot = i < 5 ? 0.12 : 0;
    out.push(part(cyl(0.022, 0.026, h, x, foot + h / 2, z, { seg: 6 }), wax), part(cone(0.016, 0.055, x, foot + h + 0.03, z, { seg: 5 }), flame, 1));
  });
  return out;
}

const WOOD = [104, 82, 60];
const woodOf = (n, k = 1) => { const t = k * (0.78 + 0.4 * wob(n)); return C(WOOD[0] * t, WOOD[1] * t, WOOD[2] * t); };
const IRON = C(66, 68, 74);

function barrels() {
  const barrel = (x, y, z, n, lie = 0) => {
    const o = lie ? { seg: 9, rx: PI / 2, spin: n } : { seg: 9 };
    const shift = (t) => (lie ? [x, y, z + t] : [x, y + t, z]);
    return [
      part(cyl(lie ? 0.115 : 0.118, lie ? 0.095 : 0.1, 0.13, ...shift(-0.065), o), woodOf(n)), part(cyl(lie ? 0.095 : 0.1, lie ? 0.115 : 0.118, 0.13, ...shift(0.065), o), woodOf(n + 1)),
      part(cyl(0.123, 0.123, 0.022, ...shift(-0.03), o), IRON), part(cyl(0.123, 0.123, 0.022, ...shift(0.035), o), IRON),
      part(cyl(0.085, 0.085, 0.01, ...shift(0.128), o), woodOf(n + 2, 0.55)),
    ];
  };
  return [...barrel(-0.16, 0.13, -0.1, 110), ...barrel(0.1, 0.13, -0.15, 114), ...barrel(0.12, 0.118, 0.13, 118, 1)];
}

function crates() {
  const crate = (x, y, z, s, spin, n) => [
    part(box(s, s * 0.84, s, x, y + s * 0.42, z, spin), woodOf(n, 0.9)),
    ...[0.1, 0.74].map((t, i) => part(box(s * 1.05, s * 0.11, s * 1.05, x, y + s * t, z, spin), woodOf(n + 1 + i, 1.15))),
  ];
  return [
    ...crate(-0.13, 0, -0.08, 0.25, 0.15, 120), ...crate(0.14, 0, -0.13, 0.2, -0.3, 124), ...crate(-0.11, 0.21, -0.09, 0.17, 0.5, 128),
    // One stove in: its boards lie about.
    part(box(0.22, 0.02, 0.05, 0.1, 0.012, 0.13, 0.3), woodOf(131)), part(box(0.2, 0.02, 0.05, 0.03, 0.03, 0.17, -0.5), woodOf(132)), part(box(0.18, 0.02, 0.05, 0.2, 0.012, 0.06, 1.2), woodOf(133)),
  ];
}

/** Racking gone over on itself, with nothing left on it but a jar. */
function shelf() {
  return [
    ...[-0.32, 0.32].map((x, i) => part(box(0.045, 0.42, 0.18, x, 0.21, -0.08, 0), woodOf(140 + i, 0.8))),
    part(box(0.66, 0.025, 0.2, 0, 0.1, -0.08), woodOf(142)),
    part(box(0.66, 0.025, 0.2, 0, 0.015, 0).rotateZ(0.2).translate(0.02, 0.24, -0.08), woodOf(143, 1.1)),
    part(box(0.4, 0.02, 0.14, 0.12, 0.012, 0.16, 0.35), woodOf(144)),
    part(cyl(0.045, 0.035, 0.09, -0.2, 0.16, -0.07, { seg: 7 }), C(150, 98, 66)), part(cyl(0.04, 0.03, 0.08, 0.06, 0.04, 0.12, { seg: 7, rz: 1.4 }), C(128, 112, 88)),
  ];
}

function bedroll() {
  const cloth = C(116, 92, 66);
  const wool = C(86, 92, 84);
  return [
    part(box(0.62, 0.025, 0.26, 0, 0.014, 0, 0.08), cloth), part(box(0.4, 0.03, 0.27, 0.1, 0.035, 0.0, 0.11), wool),
    part(cyl(0.055, 0.055, 0.26, -0.26, 0.06, 0.02, { seg: 8, rx: PI / 2 }), C(134, 112, 82)),
    part(ico(0.08, 0.07, 0.07, 0.02, 0.06, -0.24), C(98, 74, 50)), part(cyl(0.035, 0.03, 0.06, 0.2, 0.03, -0.22, { seg: 7 }), IRON),
  ];
}

function woodStack() {
  const out = [];
  [[-0.14, 0.05], [0, 0.05], [0.14, 0.05], [-0.07, 0.135], [0.07, 0.135], [0, 0.215]].forEach(([x, y], i) => {
    out.push(part(cyl(0.055, 0.06, 0.44 + 0.06 * wob(150 + i), x, y, 0, { seg: 6, rx: PI / 2, spin: i }), woodOf(150 + i, 0.85)), part(cyl(0.044, 0.044, 0.012, x, y, 0.235, { seg: 6, rx: PI / 2, spin: i }), C(176, 138, 92)));
  });
  return out.map(([g, ...rest]) => [g.rotateY(PI / 2 - 0.25), ...rest]);
}

/** A stone bench, its end chipped. */
function pew() {
  return [
    part(box(0.7, 0.05, 0.19, 0, 0.18, 0), stoneOf(160, 1.02)), part(box(0.07, 0.16, 0.16, -0.26, 0.08, 0), stoneOf(161, 0.85)), part(box(0.07, 0.16, 0.16, 0.26, 0.08, 0), stoneOf(162, 0.85)),
    part(box(0.7, 0.16, 0.04, 0, 0.27, -0.085), stoneOf(163, 0.95)), part(ico(0.05, 0.035, 0.04, 0.4, 0.03, 0.1), stoneOf(164, 0.9)),
  ];
}

function weaponRack() {
  const steel = C(150, 154, 160);
  const spear = (x, lean, h) => [
    part(cyl(0.012, 0.013, h, 0, h / 2, 0, { seg: 5 }).rotateZ(lean).translate(x, 0.02, 0.02), woodOf(170 + x * 10, 1.1)), part(cone(0.024, 0.08, 0, h + 0.03, 0, { seg: 4 }).rotateZ(lean).translate(x, 0.02, 0.02), steel),
  ];
  return [
    ...[-0.3, 0.3].map((x, i) => part(box(0.045, 0.34, 0.05, x, 0.17, -0.02), woodOf(172 + i, 0.8))), part(box(0.68, 0.035, 0.05, 0, 0.3, -0.02), woodOf(174)), part(box(0.68, 0.035, 0.05, 0, 0.1, -0.02), woodOf(175)),
    ...spear(-0.16, 0.06, 0.42), ...spear(0.04, -0.05, 0.4),
    // A round shield left against it.
    part(cyl(0.13, 0.13, 0.022, 0, 0, 0, { seg: 12, rx: PI / 2 - 0.35 }).translate(0.2, 0.13, 0.08), C(112, 52, 42)), part(ico(0.034, 0.034, 0.03, 0.2, 0.135, 0.1), steel),
  ];
}

function guardTable() {
  return [
    part(box(0.52, 0.035, 0.3, 0, 0.23, 0, 0.06), woodOf(180, 1.1)), ...[[-0.2, 0.1], [0.2, 0.1], [-0.2, -0.1], [0.2, -0.1]].map(([x, z], i) => part(box(0.04, 0.22, 0.04, x, 0.11, z), woodOf(181 + i, 0.75))),
    part(cyl(0.032, 0.026, 0.06, -0.1, 0.28, 0.04, { seg: 7 }), C(140, 140, 132)), part(cyl(0.045, 0.04, 0.1, 0.1, 0.3, -0.05, { seg: 7 }), C(142, 92, 64)),
    part(cyl(0.08, 0.07, 0.03, -0.05, 0.14, 0.27, { seg: 7 }), woodOf(186)), part(cyl(0.02, 0.03, 0.13, -0.05, 0.065, 0.27, { seg: 5 }), woodOf(187, 0.8)),
    part(cyl(0.08, 0.07, 0.03, 0.24, 0.08, 0.27, { seg: 7, rz: 1.3 }), woodOf(188)),
  ];
}

/** Timbers of the roof that is gone. */
function fallenBeam() {
  return [
    part(box(0.86, 0.085, 0.095, 0, 0, 0).rotateZ(0.16).rotateY(0.5).translate(0, 0.13, 0), woodOf(190, 0.75)), part(box(0.7, 0.075, 0.085, 0, 0, 0).rotateZ(-0.05).rotateY(-0.65).translate(0.04, 0.05, 0.02), woodOf(191, 0.9)),
    part(box(0.3, 0.03, 0.12, -0.14, 0.02, 0.2, 0.9), woodOf(192)), part(ico(0.1, 0.07, 0.09, 0.22, 0.05, -0.16), stoneOf(193, 0.9)), part(ico(0.07, 0.05, 0.06, -0.26, 0.04, -0.06), stoneOf(194)),
  ];
}

/** A column down: its foot standing, its drums where they rolled. */
function brokenColumn() {
  return [
    part(cyl(0.19, 0.21, 0.06, -0.12, 0.03, -0.08, { seg: 8 }), stoneOf(200, 0.84)), part(cyl(0.135, 0.145, 0.17, -0.12, 0.145, -0.08, { seg: 8 }), stoneOf(201)), part(cyl(0.125, 0.135, 0.1, -0.115, 0.27, -0.08, { seg: 8, rz: 0.14 }), stoneOf(202, 1.06)),
    part(cyl(0.13, 0.13, 0.17, 0.17, 0.12, 0.02, { seg: 8, rx: PI / 2, spin: 0.2 }).rotateY(0.4), stoneOf(203, 0.98)), part(cyl(0.125, 0.125, 0.12, 0.02, 0.115, 0.2, { seg: 8, rz: PI / 2 }).rotateY(0.25), stoneOf(204, 0.92)),
    part(ico(0.06, 0.04, 0.05, 0.3, 0.03, 0.18), stoneOf(205, 0.85)),
  ];
}

/** A cave's own dressing (render/interiorCaves.js): what grows and lies along the foot of its rock. Unit numbers from the index, the same every time. */
const odd = (i, k = 0) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };

/** A cone on its base at (x, z), leaning out along `way` by `lean` (radians from upright). */
const spike = (r, h, x, z, way, lean, seg = 5) => new THREE.ConeGeometry(r, h, seg).translate(0, h / 2, 0).rotateZ(-lean).rotateY(-way).translate(x, 0, z);

/** A shard of crystal: a six-sided shaft with a point on it. */
const shardAt = (r, h, x, z, way, lean) => [
  new THREE.CylinderGeometry(r * 0.92, r * 0.7, h * 0.74, 6, 1, true).translate(0, h * 0.37, 0).rotateZ(-lean).rotateY(-way).translate(x, 0, z),
  new THREE.ConeGeometry(r * 0.92, h * 0.26, 6, 1, true).translate(0, h * 0.87, 0).rotateZ(-lean).rotateY(-way).translate(x, 0, z),
];

function crystals(count, tall, wide) {
  const rock = C(56, 60, 68);
  const deep = C(34, 104, 112);
  const shard = C(58, 148, 152);
  const tip = C(132, 206, 206);
  const parts = [part(ico(wide * 1.05, 0.07, wide * 0.9, 0, 0.02, 0), rock), part(ico(wide * 0.6, 0.09, wide * 0.5, -wide * 0.5, 0.03, wide * 0.4), rock)];
  for (let i = 0; i < count; i++) {
    const a = i * 2.4 + odd(i, 1);
    const d = wide * 0.75 * Math.sqrt(i / count);
    const h = tall * (1 - 0.55 * (i / count)) * (0.75 + 0.4 * odd(i, 2));
    const r = h * (0.1 + 0.05 * odd(i, 3));
    const [shaft, point] = shardAt(r, h, Math.cos(a) * d, Math.sin(a) * d, a, 0.12 + 0.75 * (d / wide) * (0.7 + 0.6 * odd(i, 4)));
    parts.push(part(shaft, i % 3 === 2 ? deep : shard, i % 3 === 2 ? 0.3 : 0.42), part(point, tip, 0.6));
  }
  return parts;
}
const crystalCluster = () => crystals(9, 0.62, 0.2);
const crystalSpray = () => crystals(6, 0.24, 0.12);

/** Broken rock: a few lumps fallen together. */
function caveBoulder() {
  const tones = [C(84, 78, 74), C(68, 66, 68), C(100, 90, 80)];
  const lump = (i, r, x, z) => {
    const g = new THREE.IcosahedronGeometry(r, 1);
    const p = g.attributes.position;
    for (let v = 0; v < p.count; v++) {
      const [px, py, pz] = [p.getX(v), p.getY(v), p.getZ(v)];
      const k = 0.78 + 0.4 * odd(Math.round(px * 31 / r) + Math.round(py * 17 / r) * 3 + Math.round(pz * 23 / r) * 7, i);
      p.setXYZ(v, px * k, py * k * 0.78, pz * k);
    }
    g.computeVertexNormals();
    return part(g.rotateY(i * 1.9).translate(x, r * 0.42, z), tones[i % 3]);
  };
  return [lump(0, 0.17, 0, 0), lump(1, 0.1, 0.18, 0.07), lump(2, 0.075, -0.12, 0.15), lump(3, 0.05, 0.1, 0.2)];
}

/** Dripstone from floor to roof: stone that has run and set, thick at the foot, and gone into the dark overhead (its top is black). */
function caveColumn() {
  const H = 1.8; const around = 8; const up = 14;
  const g = new THREE.CylinderGeometry(1, 1, H, around, up, true).translate(0, H / 2, 0).toNonIndexed();
  const p = g.attributes.position;
  const tones = new Float32Array(p.count * 3);
  for (let v = 0; v < p.count; v++) {
    const [x, y, z] = [p.getX(v), p.getY(v), p.getZ(v)];
    const u = y / H; const ring = Math.round(u * up); const side = ((Math.round((Math.atan2(z, x) / (Math.PI * 2)) * around) % around) + around) % around;
    // Flutes run down it; it swells where the drip has pooled.
    const r = (0.07 + 0.13 * (1 - u) ** 5 + 0.07 * u ** 4) * (0.82 + 0.36 * odd(side, 5)) * (0.88 + 0.26 * odd(ring, 6));
    p.setXYZ(v, x * r + 0.02 * Math.sin(ring * 0.9), y, z * r + 0.02 * Math.cos(ring * 0.7));
    const k = Math.max(0, 1 - Math.max(0, (u - 0.3) / 0.62) ** 1.5);
    const c = C((118 + 18 * odd(ring, 7)) * k, (106 + 14 * odd(ring, 7)) * k, (92 + 8 * odd(ring, 7)) * k);
    tones[v * 3] = c.r; tones[v * 3 + 1] = c.g; tones[v * 3 + 2] = c.b;
  }
  g.computeVertexNormals();
  g.setAttribute('tone', new THREE.BufferAttribute(tones, 3));
  const pale = C(122, 112, 98);
  return [part(g, C(255, 255, 255)), part(spike(0.05, 0.34, 0.16, 0.06, 0.4, 0.06, 6), pale), part(spike(0.04, 0.22, -0.13, 0.1, 2.4, 0.08, 6), C(98, 92, 84)), part(ico(0.23, 0.05, 0.2, 0, 0.02, 0.02), C(84, 79, 74))];
}

/** Old bones, trodden flat. */
function boneScatter() {
  const bone = C(196, 188, 164);
  const worn = C(146, 138, 120);
  const parts = [];
  for (let i = 0; i < 9; i++) {
    const a = odd(i, 11) * Math.PI * 2; const d = 0.04 + 0.2 * Math.sqrt(odd(i, 12)); const len = 0.09 + 0.12 * odd(i, 13); const r = 0.009 + 0.006 * odd(i, 14);
    const x = Math.cos(a) * d; const z = Math.sin(a) * d; const spin = odd(i, 15) * Math.PI;
    const c = i % 3 ? worn : bone;
    parts.push(part(cyl(r, r * 0.8, len, x, 0.026, z, { seg: 5, rz: PI / 2, spin }), c), part(ico(r * 1.8, r * 1.5, r * 1.8, x + Math.cos(spin) * len * 0.5, 0.026, z - Math.sin(spin) * len * 0.5), c));
  }
  parts.push(part(ico(0.052, 0.046, 0.05, -0.06, 0.05, 0.05, 1), bone), part(ico(0.013, 0.014, 0.013, -0.03, 0.054, 0.088), C(26, 24, 24)), part(ico(0.013, 0.014, 0.013, -0.068, 0.054, 0.098), C(26, 24, 24)));
  return parts;
}

/** The ribs of something large, still standing. */
function ribCage() {
  const bone = C(190, 182, 158);
  const worn = C(150, 142, 122);
  const parts = [part(cyl(0.02, 0.028, 0.62, 0, 0.045, 0, { seg: 6, rz: PI / 2 }), worn)];
  for (let i = 0; i < 5; i++) {
    const x = -0.22 + i * 0.11; const h = 0.3 - 0.05 * Math.abs(i - 1.6);
    for (const s of [-1, 1]) {
      if (i === 3 && s > 0) continue; // (one long since broken off)
      let y = 0.05; let z = 0; let lean = 1.05;
      for (let j = 0; j < 4; j++) {
        const len = h * 0.36; const dy = Math.cos(lean) * len; const dz = Math.sin(lean) * len * s;
        parts.push(part(new THREE.CylinderGeometry(0.011 - j * 0.0016, 0.013 - j * 0.0016, len * 1.12, 5).rotateX(Math.atan2(dz, dy)).translate(x + 0.012 * j, y + dy / 2, z + dz / 2), j % 2 ? bone : worn));
        y += dy; z += dz; lean -= 0.62;
      }
    }
  }
  return parts;
}

/**
 * A ruin's gate (render/interiorMechanisms.js), across its doorway: two piers and a lintel, and an iron grating that
 * shuts it to the floor, or hangs with only its teeth under the lintel.
 */
function portcullis(shut) {
  const stone = C(138, 130, 116);
  const dark = C(98, 92, 84);
  const iron = C(84, 88, 98);
  const edge = C(150, 156, 168);
  const out = [
    part(box(0.13, 0.92, 0.17, -0.56, 0.46, 0), stone),
    part(box(0.13, 0.92, 0.17, 0.56, 0.46, 0), stone),
    part(box(0.17, 0.07, 0.21, -0.56, 0.035, 0), dark),
    part(box(0.17, 0.07, 0.21, 0.56, 0.035, 0), dark),
    part(box(1.3, 0.13, 0.2, 0, 0.98, 0), dark),
    part(box(1.1, 0.05, 0.15, 0, 1.07, 0), stone),
  ];
  const bottom = shut ? 0.05 : 0.76;
  for (let i = -3; i <= 3; i++) {
    const x = i * 0.142;
    out.push(part(cyl(0.02, 0.02, 0.92 - bottom, x, (0.92 + bottom) / 2, 0, { seg: 5 }), iron));
    out.push(part(cone(0.026, 0.07, x, bottom - 0.02, 0, { seg: 5, rx: PI }), edge, 0.15));
  }
  for (const y of shut ? [0.24, 0.48, 0.72] : [0.84]) out.push(part(box(0.98, 0.035, 0.03, 0, y, 0), edge, 0.1));
  return out;
}

/** The winch that raises a ruin's gates: a drum between two posts, a crank at its end, and its chain (slack on the floor, or wound in). */
function winch(wound) {
  const wood = C(120, 84, 52);
  const dark = C(78, 56, 38);
  const iron = C(104, 108, 118);
  const chain = C(188, 178, 150);
  const out = [
    part(box(0.5, 0.05, 0.3, 0, 0.025, 0), dark),
    part(box(0.06, 0.42, 0.1, -0.2, 0.23, 0), wood),
    part(box(0.06, 0.42, 0.1, 0.2, 0.23, 0), wood),
    part(box(0.06, 0.3, 0.05, -0.2, 0.15, 0.1), dark),
    part(box(0.06, 0.3, 0.05, 0.2, 0.15, 0.1), dark),
    part(cyl(wound ? 0.1 : 0.065, wound ? 0.1 : 0.065, 0.32, 0, 0.36, 0, { seg: 8, rz: PI / 2 }), wound ? chain : wood),
    part(cyl(0.018, 0.018, 0.6, 0, 0.36, 0, { seg: 5, rz: PI / 2 }), iron),
  ];
  // The crank: a wheel of four spokes on the axle's end.
  for (let i = 0; i < 2; i++) out.push(part(box(0.024, 0.34, 0.03, 0, 0, 0).rotateX((i * PI) / 2 + (wound ? PI / 4 : 0)).translate(0.3, 0.36, 0), iron, 0.15));
  for (let i = 0; i < 4; i++) {
    const a = (i * PI) / 2 + (wound ? PI / 4 : 0);
    out.push(part(box(0.075, 0.03, 0.03, 0.335, 0.36 + Math.cos(a) * 0.16, Math.sin(a) * 0.16), wood, 0.1));
  }
  // The chain, up from the drum and away into the wall behind.
  for (let i = 0; i < 4; i++) out.push(part(box(0.03, 0.06, 0.02, 0.02, 0.46 + i * 0.07, -0.05 - i * 0.025, i % 2 ? PI / 2 : 0), chain, 0.25));
  if (!wound) for (const [x, z] of [[-0.06, 0.12], [0.03, 0.15], [0.1, 0.11]]) out.push(part(ico(0.04, 0.022, 0.035, x, 0.065, z), chain, 0.2));
  return out;
}

/** Sleep, over a beast that lies in it: three letters, each larger and higher than the last. */
function sleepMark() {
  const pale = C(206, 224, 255);
  const out = [];
  for (const [x, y, s] of [[0, 0, 0.6], [0.1, 0.13, 0.85], [0.23, 0.3, 1.15]]) {
    const w = 0.1 * s;
    const t = 0.024 * s;
    out.push(part(box(w, t, t, x, y + w / 2, 0), pale, 1));
    out.push(part(box(w, t, t, x, y - w / 2, 0), pale, 1));
    out.push(part(box(w * 1.36, t, t, 0, 0, 0).rotateZ(PI / 4).translate(x, y, 0), pale, 1));
  }
  return out;
}

/** Procedural-only interior prop models (not yet in the Blender GLB pack; render/figurePlace.js interiorFigures). */
const INTERIOR_BUILDERS = Object.freeze({
  caveCrystal,
  stalagmite,
  crystalCluster,
  crystalSpray,
  caveBoulder,
  caveColumn,
  boneScatter,
  ribCage,
  bonePile,
  ruinBrazier,
  interiorAltar,
  interiorArch,
  salvageStash,
  crackedSeam,
  companyNote,
  ruinCourse: () => wallCourse(1),
  ruinCourseB: () => wallCourse(2),
  ruinCourseC: () => wallCourse(3),
  ruinPost,
  ruinSill,
  ruinThreshold,
  ruinPier,
  heartInlay: () => heartInlay(),
  heartInlaySide: () => heartInlay(true),
  heartAltar,
  sarcophagus: () => sarcophagus(false),
  sarcophagusOpen: () => sarcophagus(true),
  urns,
  candles,
  barrels,
  crates,
  shelf,
  bedroll,
  woodStack,
  pew,
  weaponRack,
  guardTable,
  fallenBeam,
  brokenColumn,
  gateShut: () => portcullis(true),
  gateRaised: () => portcullis(false),
  winch: () => winch(false),
  winchWound: () => winch(true),
  sleepMark,
});
const INTERIOR_BUILT = Object.keys(INTERIOR_BUILDERS);

/** Every model's parts, by key: 'player', each enemy type, each site model (figurePlace.js siteModel) and 'sanctuary'. */
const BUILDERS = Object.freeze({
  ...countryBuilders({ part, C, ico, box, cyl, cone, octa, canine }),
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
  ironKeeper,
  stoneKeeper,
  thornKeeper,
  stairWarden,
  camp,
  chest: () => chest(false),
  chestOpen: () => chest(true),
  shrine,
  cave,
  waystone,
  anomaly,
  anomalyDrift,
  anomalyStillwater,
  anomalyHollowLight,
  anomalyMirefog,
  sanctuary,
  sanctuaryArch,
  sanctuaryStones,
  sanctuaryBrazier,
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
  fishShoal: () => fishShoal(false),
  fishShoalB: () => fishShoal(false),
  fishShoalC: () => fishShoal(false),
  fishShoalStill: () => fishShoal(true),
  ...Object.fromEntries(RUIN_PIECES.map(([key, role]) => {
    const [build, k] = RUIN_STAND_INS[role];
    return [key, () => build().map(([geo, ...rest]) => [geo.scale(k, k, k), ...rest])];
  })),
});
/**
 * Models carved in code in place of an older, plainer one (carvedSites.js: what stands on the map; carvedRooms.js:
 * what a ruin's rooms and a cave hold; carvedNodes.js: the gathering spots; carvedRuinStone.js: the stone a ruin is
 * built of inside), and new ones (carvedDressings.js: what lies on a ruin's floors and hangs on its walls). A key carved here is built from here,
 * whatever the Blender file or the builders above hold for it, as the lairs and lookouts are (landmarkModels.js).
 */
const CARVE_KIT = Object.freeze({ part, C, ico, box, cyl, cone, octa, torus });
const ROOM_MODELS = carvedRooms(CARVE_KIT);
const WONDER_MODELS = carvedWonders(CARVE_KIT);
const COAST_MODELS = carvedCoast(CARVE_KIT);
const CARVED = Object.freeze({ ...carvedSites(CARVE_KIT), ...WONDER_MODELS, ...COAST_MODELS, ...ROOM_MODELS, ...carvedNodes(CARVE_KIT), ...carvedRuinStone(CARVE_KIT), ...carvedDressings(CARVE_KIT) });
export const CARVED_KEYS = Object.freeze(Object.keys(CARVED));

/** The keys of what is drawn inside a cave or a ruin: the old builders', and the new pieces carved for a ruin's inside. */
export const INTERIOR_MODEL_KEYS = Object.freeze([...new Set([...INTERIOR_BUILT, ...Object.keys(ROOM_MODELS), ...Object.keys(carvedRuinStone(CARVE_KIT)), ...Object.keys(carvedDressings(CARVE_KIT))])]);

export const MODEL_KEYS = Object.freeze([...Object.keys(BUILDERS), ...Object.keys(WONDER_MODELS), ...Object.keys(COAST_MODELS), 'remains', ...Object.keys(STAND_INS), ...LANDMARK_KEYS]);
/** A table by model key, with each stand-in (modelStandIns.js) given what the model drawn for it has. */
const withStandIns = (table) => Object.freeze({ ...Object.fromEntries(Object.entries(STAND_INS).filter(([, as]) => as in table).map(([key, as]) => [key, table[as]])), ...table });

/** Creatures and sites are built small and drawn this much larger, so they read at the map's usual zoom. */
const CREATURE = 1.6;
const SITE = 1.25;
/** A field's heart stands larger than other sites: it is the thing to be seen from afar. */
const HEART = SITE * 1.3;
/** Gathering spots are small things: drawn larger still, so they read beside the player and among the grass. */
const NODE = 1.75;
/** How large each model is drawn (the Hound stands larger than other creatures; the chest is small for its glints). */
export const MODEL_SCALE = withStandIns({
  player: CREATURE, wolf: CREATURE, hound: CREATURE * 1.35, boar: CREATURE, skeleton: CREATURE, adder: CREATURE,
  crows: CREATURE, bear: CREATURE, wisp: CREATURE, husk: CREATURE, stairWarden: CREATURE * 1.3,
  ironKeeper: CREATURE * 1.1, stoneKeeper: CREATURE * 1.1, thornKeeper: CREATURE * 1.1,
  ...COUNTRY_SCALE,
  camp: SITE, chest: SITE * 1.3, chestOpen: SITE * 1.3, shrine: SITE, cave: SITE, waystone: 1, anomaly: SITE, anomalyDrift: HEART, anomalyStillwater: HEART, anomalyHollowLight: HEART, anomalyMirefog: HEART,
  sanctuary: 1, sanctuaryArch: 1, sanctuaryStones: 1, sanctuaryBrazier: 1,
  caveCrystal: 1.35, stalagmite: 1.35, crystalCluster: 1, crystalSpray: 1, caveBoulder: 1, caveColumn: 1, boneScatter: 1.15, ribCage: 1.15, bonePile: 1.45, ruinBrazier: 1.35, interiorAltar: 1.35, interiorArch: 1.5, salvageStash: 1.45, crackedSeam: 1.45, companyNote: 1.45,
  // (What a ruin's rooms hold stands larger than it is, as everything on the map does; its walls' own parts are built in hex sizes.)
  sarcophagus: 1.3, sarcophagusOpen: 1.3, urns: 1.5, candles: 1.35, barrels: 1.45, crates: 1.4, shelf: 1.15, bedroll: 1.35, woodStack: 1.3, pew: 1.2, weaponRack: 1.15, guardTable: 1.35, patrolTable: 1.94, fallenBeam: 1.2, brokenColumn: 1.2,
  gateShut: 1, gateRaised: 1, winch: 1.35, winchWound: 1.35, sleepMark: 1.1,
  looseStone: NODE, looseStoneB: NODE, looseStoneC: NODE, looseStoneTaken: NODE,
  herbPatch: NODE, herbPatchB: NODE, herbPatchC: NODE, herbPatchCut: NODE,
  berryBushes: NODE, berryBushesB: NODE, berryBushesC: NODE, berryBushesBare: NODE,
  deadfall: NODE, deadfallB: NODE, deadfallC: NODE, deadfallCleared: NODE,
  fishShoal: NODE, fishShoalB: NODE, fishShoalC: NODE, fishShoalStill: NODE,
  ...Object.fromEntries(RUIN_PIECES.map(([key]) => [key, 1])),
});

/**
 * How each model idles (glFigures.js, while motion is allowed): `breath`
 * stretches it a little, `hover` lifts and lowers it, `spin` turns it round
 * its middle (rad/s) while `hover` dips each side through the water in turn.
 */
export const MODEL_IDLE = withStandIns({
  'coast:skiff': { breath: 0, hover: 0.018 },
  player: { breath: 0, hover: 0 }, // (its idle is its own: `STANCES`, and the figure shader's life at rest)
  wolf: { breath: 0, hover: 0 }, // (its idle is its own: `STANCES`)
  hound: { breath: 0, hover: 0 }, // (its idle is its own: `STANCES`)
  boar: { breath: 0, hover: 0 }, // (its idle is its own: `STANCES`)
  skeleton: { breath: 0, hover: 0 }, // (its idle is its own: `STANCES`)
  adder: { breath: 0, hover: 0 }, // (its idle is its own: `STANCES`)
  crows: { breath: 0, hover: 0.04 },
  bear: { breath: 0, hover: 0 }, // (its idle is its own: `STANCES`)
  wisp: { breath: 0.03, hover: 0.05 },
  husk: { breath: 0, hover: 0 }, // (its idle is its own: `STANCES`)
  stairWarden: { breath: 0, hover: 0 }, // (its idle is its own: `STANCES`, `ORBIT`)
  ironKeeper: { breath: 0, hover: 0 }, // (its idle is its own: `STANCES`)
  stoneKeeper: { breath: 0, hover: 0 },
  thornKeeper: { breath: 0.02, hover: 0 },
  ...COUNTRY_IDLE,
  whiteHind: { breath: 0.02, hover: 0.014 },
  silverHind: { breath: 0.02, hover: 0.014 },
  drownedBell: { breath: 0, hover: 0.024 },
  fallenStar: { breath: 0.05, hover: 0.085 },
  nightCaps: { breath: 0.024, hover: 0 },
  sleepMark: { breath: 0.04, hover: 0.03 },
  fishShoal: { breath: 0, hover: 0.015, spin: 0.55 },
  fishShoalB: { breath: 0, hover: 0.016, spin: 0.48 },
  fishShoalC: { breath: 0, hover: 0.013, spin: 0.65 },
});

/** Models with a file of their own, loaded only where they are needed (the Reach's: render/skiffModel.js). They stand in place of the built ones. */
const SUPPLIED = new Map();
export function supplyModel(key, build) { SUPPLIED.set(key, build); }

/**
 * Builds the geometry of model `key`: one of MODEL_KEYS, or the player in a
 * look of its own, `player:<cloak>:<lantern>` (render/wandererLook.js wandererColours),
 * or the stonework of a particular keeper (`gate:` and `hall:`, keeperModels.js).
 */
export function buildModel(asked) {
  if (SUPPLIED.has(asked)) return SUPPLIED.get(asked)();
  if (asked.startsWith('gate:') || asked.startsWith('hall:')) return keeperArchitecture(asked);
  const key = standIn(asked);
  if (key.startsWith('player:')) {
    const [, cloak, lantern] = key.split(':');
    const look = wandererColours({ cloak, lantern });
    const glb = GLB_MODELS.get('player');
    if (glb) {
      const geo = markSoft(markLantern(geometryFromGlb(glb, { cloak: look.cloak, lantern: look.lantern }), glb.role), glb.role);
      geo.userData.lanternMoves = lanternMoves(glb);
      return geo;
    }
    return markSoft(markLantern(finishProcedural(merge(player({ cloak: look.cloak, lantern: look.lantern })), 'player')));
  }
  // The lairs and the lookouts are carved in code, at their own size (landmarkModels.js).
  if (LANDMARK_KEYS.includes(key)) return landmarkGeometry(key);
  // Carved in code (carvedSites.js, carvedRooms.js, carvedNodes.js): these stand in place of the older model.
  if (CARVED[key]) return finishProcedural(merge(CARVED[key]()), key);
  const glb = GLB_MODELS.get(key);
  if (glb) return geometryFromGlb(glb);
  const build = BUILDERS[key] ?? INTERIOR_BUILDERS[key];
  if (!build) throw new Error(`no model for ${key}`);
  return finishProcedural(merge(build()), key);
}
