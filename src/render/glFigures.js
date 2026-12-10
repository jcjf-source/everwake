/**
 * The player, enemies, sites and sanctuary as 3D models on the WebGL
 * terrain (glTerrain.js makes one of these and fills it each repaint).
 * Where they stand comes from figurePlace.js; what they look like from
 * figureModels.js.
 *
 * - Each model is one instanced mesh (glKit.js Pool), made the first time
 *   it is needed, lit and shadowed like the trees.
 * - Glowing parts (a lantern, a rune, a wisp) give off their own light as
 *   far as the figure's `lit` says: a spent camp's fire is out.
 * - Creatures idle while motion is allowed: a breath, or a hover.
 * - The wanderer has more life than that (its soft parts: figureModels.js `markSoft`):
 *   its cloak's hem trails a walk (`trail`, render/gait.js) and stirs in the wind, and
 *   standing still (`rest`) it shifts its weight, its lantern sways and its flame
 *   wavers, and now and then it turns its hood to look about.
 * - A figure with `ghost` (the player, enemies) shows as a pale outline
 *   wherever trees or hills hide it, so it can always be found.
 * - The player's lantern lights the ground round it.
 */
import * as THREE from '../vendor/three.module.min.js';
import { colour, extend, Pool } from './glKit.js';
import { buildModel, LANTERN_AT, MODEL_IDLE, MODEL_SCALE, SWING_PIVOT } from './figureModels.js';
import { wandererColours } from './wandererLook.js';

/**
 * The wanderer's life at rest, in the figure shader (model units and radians; GLSL floats).
 * Kept small: a figure standing in fog with a lantern, not one fidgeting.
 */
export const LIFE = Object.freeze({
  lanternSway: '0.07', // the lantern's swing on its handle
  flame: '0.16', // how much the lantern's glow wavers
  hemStir: '0.005', // the hem's ripple in still air
  hemStorm: '0.012', // and what a storm adds
  glance: '0.4', // how far the hood turns to look aside
  glanceRate: '0.29', // a look each way about every 22 s
  shift: '0.028', // how far the head moves as the weight shifts, per unit of height
});
/** How much the lantern's light on the ground wavers. */
const LAMP_WAVER = 0.07;
const LAMP_POWER = 1.6;

/** Draw order: the figures after the land; the outlines of hidden ones just before them (Pool draws a ghost at order − 1). */
const FIGURE_ORDER = 2;

/**
 * @param {THREE.Scene} scene
 * @param {object} uniforms glTerrain.js's shared uniforms (uTime, uWind, uBg …)
 */
export function createFigures(scene, uniforms) {
  // `transparent` only puts the figures in the pass after the outlines; they are fully opaque.
  const mat = extend(new THREE.MeshStandardMaterial({ roughness: 0.82, flatShading: true, vertexColors: true, transparent: true }), uniforms, {
    vDecl: 'uniform float uTime; uniform float uWind; attribute float aGlow; attribute vec2 aLit; attribute vec2 aIdle; attribute vec4 aSwing; attribute vec3 aSoft; uniform float uStorm; varying float vGlow;',
    vBegin: `vGlow = aGlow * aLit.x;
      #ifdef USE_INSTANCING
        float ph = instanceMatrix[3].x * 1.3 + instanceMatrix[3].z * 0.7;
        // How still the wanderer stands (aLit.y; 0 for everything else), while anything may move.
        float still = aLit.y * uWind;
        // The lantern swings on its handle (render/gait.js): aSwing.x forward and back, aSwing.y to the side.
        // Standing still it sways a little of itself, more in a storm, and its flame wavers.
        if (aSoft.z > 0.0) {
          vec2 sw = aSwing.xy + still * (1.0 + uStorm) * vec2(${LIFE.lanternSway} * sin(uTime * 1.15 + ph), ${LIFE.lanternSway} * 0.7 * sin(uTime * 0.83 + ph * 1.7));
          vec3 pv = vec3(${SWING_PIVOT.x}, ${SWING_PIVOT.y}, ${SWING_PIVOT.z});
          vec3 d = transformed - pv;
          float cf = cos(sw.x); float sf = sin(sw.x);
          d = vec3(d.x * cf - d.y * sf, d.x * sf + d.y * cf, d.z);
          float cs = cos(sw.y); float ss = sin(sw.y);
          d = vec3(d.x, d.z * ss + d.y * cs, d.z * cs - d.y * ss);
          transformed = mix(transformed, pv + d, aSoft.z);
          vGlow *= 1.0 + ${LIFE.flame} * uWind * sin(uTime * 11.0) * sin(uTime * 7.3 + 1.0);
        }
        // The cloak's hem hangs back from a walk (aSwing.zw: behind, and to the side) and stirs in the wind.
        if (aSoft.x > 0.0) {
          float stir = (${LIFE.hemStir} + ${LIFE.hemStorm} * uStorm) * uWind;
          vec2 ripple = stir * vec2(sin(uTime * 1.7 + ph + transformed.z * 14.0), sin(uTime * 1.3 + ph * 1.3 + transformed.x * 14.0));
          transformed.xz += (ripple - aSwing.zw) * aSoft.x;
        }
        if (still > 0.0) {
          // Now and then the hood turns to look to one side, then the other: not every look is as far.
          if (aSoft.y > 0.0) {
            float g = sin(uTime * ${LIFE.glanceRate} + ph) * (0.65 + 0.35 * sin(uTime * 0.11 + 1.7));
            float a = (smoothstep(0.5, 0.85, g) - smoothstep(0.5, 0.85, -g)) * ${LIFE.glance} * still * aSoft.y;
            float ca = cos(a); float sa = sin(a);
            transformed.xz = vec2(transformed.x * ca + transformed.z * sa, transformed.z * ca - transformed.x * sa);
          }
          // Its weight shifts from foot to foot: the feet stay where they are.
          transformed.z += still * ${LIFE.shift} * sin(uTime * 0.47 + ph * 0.7) * transformed.y;
          transformed.x += still * ${LIFE.shift} * 0.45 * sin(uTime * 0.31 + ph) * transformed.y;
        }
        transformed.y *= 1.0 + aIdle.x * sin(uTime * 2.4 + ph) * uWind;
        transformed.y += aIdle.y * sin(uTime * 1.7 + ph) * uWind;
      #endif`,
    fDecl: 'varying float vGlow;',
    fEmissive: 'totalEmissiveRadiance += diffuseColor.rgb * vGlow * 1.5;',
  });
  const ghostMat = new THREE.MeshBasicMaterial({
    color: colour(236, 222, 184), transparent: true, opacity: 0.4, depthWrite: false, depthFunc: THREE.GreaterDepth,
  });

  const lamp = new THREE.PointLight(0xffc27a, 0, 2.8, 2);
  let lampPower = 0;
  scene.add(lamp);

  /** @type {Map<string, Pool>} */
  const pools = new Map();
  function poolFor(key, ghost) {
    let pool = pools.get(key);
    if (!pool) {
      pool = new Pool(scene, buildModel(key), mat, { extras: { aLit: 2, aIdle: 2, aSwing: 4 }, ghost: ghost ? ghostMat : null, order: FIGURE_ORDER });
      pools.set(key, pool);
    }
    return pool;
  }
  const NO_IDLE = { breath: 0, hover: 0 };
  const WHITE = [1, 1, 1];

  /**
   * Draws `figures` (figurePlace.js Figure) until the next fill.
   * @param {Array<import('./figurePlace.js').Figure>} figures
   */
  function fill(figures) {
    for (const pool of pools.values()) pool.begin();
    let lampOn = false;
    // The player is drawn in the look chosen (render/wandererLook.js): a model of its own for each look.
    const look = wandererColours();
    for (const f of figures) {
      const pool = poolFor(f.key === 'player' ? look.model : f.key, f.ghost);
      const k = (MODEL_SCALE[f.key] ?? 1) * (f.scale ?? 1);
      const b = f.bright;
      // A pose (figurePlace.js battleFigures): a stretch along and up, a tint and a lean.
      const [tr, tg, tb] = f.tint ?? WHITE;
      const i = pool.add(f.x, f.y, f.z, k * (f.sx ?? 1), k * (f.sy ?? 1), k, f.turn, b * tr, b * tg, b * tb, f.veil, f.lean ?? 0);
      // (Packed two to an attribute: a vertex shader has few to spare.)
      pool.x.aLit[i * 2] = f.lit;
      pool.x.aLit[i * 2 + 1] = f.key === 'player' ? f.rest ?? 1 : 0;
      const idle = MODEL_IDLE[f.key] ?? NO_IDLE;
      pool.x.aIdle[i * 2] = idle.breath;
      pool.x.aIdle[i * 2 + 1] = idle.hover;
      pool.x.aSwing[i * 4] = f.swing?.fwd ?? 0;
      pool.x.aSwing[i * 4 + 1] = f.swing?.side ?? 0;
      pool.x.aSwing[i * 4 + 2] = f.trail?.back ?? 0;
      pool.x.aSwing[i * 4 + 3] = f.trail?.side ?? 0;
      if (f.lamp && !lampOn) {
        // The lantern's place, turned with the figure (Pool.add's turn), and swung on its handle.
        const cs = Math.cos(f.turn);
        const sn = Math.sin(f.turn);
        const drop = SWING_PIVOT.y - LANTERN_AT.y;
        const lx = (LANTERN_AT.x + drop * Math.sin(f.swing?.fwd ?? 0)) * k;
        const lz = (LANTERN_AT.z + drop * Math.sin(f.swing?.side ?? 0)) * k;
        lamp.position.set(f.x + cs * lx + sn * lz, f.y + LANTERN_AT.y * k + 0.05, f.z - sn * lx + cs * lz);
        lamp.color.setHex(look.light);
        lampOn = true;
      }
    }
    lampPower = lampOn ? LAMP_POWER : 0;
    lamp.intensity = lampPower;
    for (const pool of pools.values()) pool.end();
  }

  /** Each frame, at time `t` (seconds; 0 when nothing may move): the lantern's light wavers with its flame. */
  function tick(t) {
    lamp.intensity = lampPower * (1 + LAMP_WAVER * Math.sin(t * 11) * Math.sin(t * 7.3 + 1));
  }

  return { fill, tick };
}
