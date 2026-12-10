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
 * - A figure with `ghost` (the player, enemies) shows as a pale outline
 *   wherever trees or hills hide it, so it can always be found.
 * - The player's lantern lights the ground round it.
 */
import * as THREE from '../vendor/three.module.min.js';
import { colour, extend, Pool } from './glKit.js';
import { buildModel, LANTERN_AT, MODEL_IDLE, MODEL_SCALE, SWING_PIVOT } from './figureModels.js';
import { wandererColours } from './wandererLook.js';

/** Draw order: the figures after the land; the outlines of hidden ones just before them (Pool draws a ghost at order − 1). */
const FIGURE_ORDER = 2;

/**
 * @param {THREE.Scene} scene
 * @param {object} uniforms glTerrain.js's shared uniforms (uTime, uWind, uBg …)
 */
export function createFigures(scene, uniforms) {
  // `transparent` only puts the figures in the pass after the outlines; they are fully opaque.
  const mat = extend(new THREE.MeshStandardMaterial({ roughness: 0.82, flatShading: true, vertexColors: true, transparent: true }), uniforms, {
    vDecl: 'uniform float uTime; uniform float uWind; attribute float aGlow; attribute float aLit; attribute vec2 aIdle; attribute vec2 aSwing; attribute float aSwingW; varying float vGlow;',
    vBegin: `vGlow = aGlow * aLit;
      #ifdef USE_INSTANCING
        // The lantern swings on its handle (render/gait.js): aSwing.x forward and back, aSwing.y to the side.
        if (aSwingW > 0.0) {
          vec3 pv = vec3(${SWING_PIVOT.x}, ${SWING_PIVOT.y}, ${SWING_PIVOT.z});
          vec3 d = transformed - pv;
          float cf = cos(aSwing.x); float sf = sin(aSwing.x);
          d = vec3(d.x * cf - d.y * sf, d.x * sf + d.y * cf, d.z);
          float cs = cos(aSwing.y); float ss = sin(aSwing.y);
          d = vec3(d.x, d.z * ss + d.y * cs, d.z * cs - d.y * ss);
          transformed = mix(transformed, pv + d, aSwingW);
        }
        float ph = instanceMatrix[3].x * 1.3 + instanceMatrix[3].z * 0.7;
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
  scene.add(lamp);

  /** @type {Map<string, Pool>} */
  const pools = new Map();
  function poolFor(key, ghost) {
    let pool = pools.get(key);
    if (!pool) {
      pool = new Pool(scene, buildModel(key), mat, { extras: { aLit: 1, aIdle: 2, aSwing: 2 }, ghost: ghost ? ghostMat : null, order: FIGURE_ORDER });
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
      pool.x.aLit[i] = f.lit;
      const idle = MODEL_IDLE[f.key] ?? NO_IDLE;
      pool.x.aIdle[i * 2] = idle.breath;
      pool.x.aIdle[i * 2 + 1] = idle.hover;
      pool.x.aSwing[i * 2] = f.swing?.fwd ?? 0;
      pool.x.aSwing[i * 2 + 1] = f.swing?.side ?? 0;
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
    lamp.intensity = lampOn ? 1.6 : 0;
    for (const pool of pools.values()) pool.end();
  }

  return { fill };
}
