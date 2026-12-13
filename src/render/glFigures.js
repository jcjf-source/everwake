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
 *   wavers, and now and then it turns its hood to look about. On a walk its legs step
 *   (`stride`, render/gait.js; `STRIDE` below): each swings from its hip, bends at the knee as it
 *   comes forward, and keeps its boot near level at the ankle. There is no skeleton: the shader turns
 *   the legs' vertices (figureModels.js `LEGS`) about three points.
 * - A figure with `ghost` (the player, enemies) shows as a pale outline
 *   wherever trees or hills hide it, so it can always be found.
 * - The player's lantern lights the ground round it.
 */
import * as THREE from '../vendor/three.module.min.js';
import { colour, extend, Pool } from './glKit.js';
import { buildModel, LANTERN_AT, LEGS, MODEL_IDLE, MODEL_SCALE, SWING_PIVOT } from './figureModels.js';
import { wandererColours } from './wandererLook.js';

/**
 * The wanderer's life at rest, in the figure shader (model units and radians; GLSL floats).
 * Kept small: a figure standing in fog with a lantern, not one fidgeting.
 */
export const LIFE = Object.freeze({
  lanternSway: '0.10', // the lantern's swing on its handle
  flame: '0.015', // how much the lantern's glow wavers
  flameGlow: '1.8', // how much brighter the wanderer's flame burns than other glowing things
  hemStir: '0.005', // the hem's ripple in still air
  hemStorm: '0.012', // and what a storm adds
  glance: '0.4', // how far the hood turns to look aside
  glanceRate: '0.29', // a look each way about every 22 s
  shift: '0.028', // how far the head moves as the weight shifts, per unit of height
});
/**
 * The wanderer's walk (radians, unless said; the figure shader and `legDip`). The dials to tune it by:
 * each leg goes round once every GAIT.strideHexes hexes (render/gait.js), the left half a turn behind the right.
 */
export const STRIDE = Object.freeze({
  hip: 0.42, // how far a thigh swings forward and back from the hip
  hipForward: 0.04, // and how much further forward than back (a walk leans into its step)
  knee: 0.95, // how far the knee bends as the leg comes forward
  kneeLead: 0.45, // how long before the leg is straight under the body the bend is deepest (in phase)
  kneeSharp: 1.4, // how briefly it bends (higher: a quicker flick)
  kneeRest: 0.06, // the bend a walking leg keeps even when it is planted
  flat: 0.85, // how level the ankle keeps the boot (1: always level; 0: it tilts with the shin)
  toe: 0.35, // how far the boot tips toe-down as it pushes off
  toeAt: 0.3, // how long before the leg starts forward the push-off is (in phase)
  dip: 1, // how much of the body's drop between steps is taken (1: the planted foot stays on the ground)
});
/** A GLSL float. */
const fl = (n) => (Number.isInteger(n) ? `${n}.0` : `${n}`);
/** How far the body drops (model units) with the legs apart, so the planted boot stays on the ground. Pure. */
export function legDip(stride) {
  if (!stride || !stride.amount) return 0;
  return STRIDE.dip * LEGS.hip.y * (1 - Math.cos(stride.amount * STRIDE.hip * Math.sin(stride.phase)));
}
/** The legs' walk, for the figure shader (`transformed`; the names are its own). */
const LEG_GLSL = `
        if (aSoft.z < 0.0) {
          float lw = -aSoft.z;
          float amt = uStride.y * uWind;
          float sp = uStride.x + (transformed.z > ${fl(LEGS.mid)} ? 0.0 : 3.14159265);
          float th = amt * (${fl(STRIDE.hip)} * sin(sp) + ${fl(STRIDE.hipForward)});
          float tk = -amt * (${fl(STRIDE.knee)} * pow(max(0.0, cos(sp + ${fl(STRIDE.kneeLead)})), ${fl(STRIDE.kneeSharp)}) + ${fl(STRIDE.kneeRest)});
          float ta = -${fl(STRIDE.flat)} * (th + tk) - amt * ${fl(STRIDE.toe)} * pow(max(0.0, -sin(sp + ${fl(STRIDE.toeAt)})), 3.0);
          float wh = lw * (1.0 - smoothstep(${fl(LEGS.thigh[0])}, ${fl(LEGS.thigh[1])}, transformed.y));
          float wk = lw * (1.0 - smoothstep(${fl(LEGS.shin[0])}, ${fl(LEGS.shin[1])}, transformed.y));
          float wa = lw * (1.0 - smoothstep(${fl(LEGS.foot[0])}, ${fl(LEGS.foot[1])}, transformed.y));
          vec2 hipAt = vec2(${fl(LEGS.hip.x)}, ${fl(LEGS.hip.y)});
          vec2 kneeAt = hipAt + legTurn(vec2(${fl(LEGS.knee.x)}, ${fl(LEGS.knee.y)}) - hipAt, th);
          vec2 ankleAt = kneeAt + legTurn(hipAt + legTurn(vec2(${fl(LEGS.ankle.x)}, ${fl(LEGS.ankle.y)}) - hipAt, th) - kneeAt, tk);
          vec2 lp = hipAt + legTurn(transformed.xy - hipAt, th * wh);
          lp = kneeAt + legTurn(lp - kneeAt, tk * wk);
          lp = ankleAt + legTurn(lp - ankleAt, ta * wa);
          transformed.xy = lp;
        }`;

/**
 * The flame's flicker, about −1.8 … 1 at time `t` (seconds), written once for the shader (the flame) and
 * for `tick` (its light on the ground), so the two keep step:
 *  - `quick`: three waves at rates that share no beat (rad/s), so it never settles into a pulse;
 *  - `lull`: how lively it is, drifting between nearly still and full over tens of seconds;
 *  - `gutter`: now and then the flame dips sharply for a moment, at uneven intervals.
 * (`FLICKER` is the shader's copy, of time `T`; `flicker` is the same sum for `tick`: change both alike.)
 */
const FLICKER = `(
  (0.5 * sin(T * 4.5) + 0.3 * sin(T * 3.1 + 1.3) + 0.2 * sin(T * 7.9 + 4.1))
  * (0.55 + 0.45 * sin(T * 0.37 + 0.6 * sin(T * 0.13)))
  - 0.8 * pow(max(0.0, sin(T * 0.71 + 2.0 * sin(T * 0.23))), 12.0))`;
function flicker(T) {
  const { sin, pow, max } = Math;
  return (0.5 * sin(T * 4.5) + 0.3 * sin(T * 3.1 + 1.3) + 0.2 * sin(T * 7.9 + 4.1))
    * (0.55 + 0.45 * sin(T * 0.37 + 0.6 * sin(T * 0.13)))
    - 0.8 * pow(max(0.0, sin(T * 0.71 + 2.0 * sin(T * 0.23))), 12.0);
}
/** How much the lantern's light on the ground wavers. */
const LAMP_WAVER = 0.44;
const LAMP_POWER = 2.8;
/** How far the lantern's light reaches over the ground (hex sizes): little past the wanderer's own hex. */
const LAMP_REACH = 2.5;

/** Draw order: the figures after the land; the outlines of hidden ones just before them (Pool draws a ghost at order − 1). */
const FIGURE_ORDER = 2;

/**
 * @param {THREE.Scene} scene
 * @param {object} uniforms glTerrain.js's shared uniforms (uTime, uWind, uBg …)
 */
export function createFigures(scene, uniforms) {
  // The wanderer's stride (phase, amount): one for all, as there is one wanderer (and no attribute to spare).
  uniforms.uStride = uniforms.uStride ?? { value: new THREE.Vector2(0, 0) };
  // `transparent` only puts the figures in the pass after the outlines; they are fully opaque.
  const mat = extend(new THREE.MeshStandardMaterial({ roughness: 0.82, flatShading: true, vertexColors: true, transparent: true }), uniforms, {
    vDecl: 'uniform float uTime; uniform float uWind; attribute float aGlow; attribute vec2 aMat; attribute vec2 aLit; attribute vec3 aIdle; attribute vec4 aSwing; attribute vec3 aSoft; uniform float uStorm; uniform vec2 uStride; varying float vGlow; varying vec2 vMat; vec2 legTurn(vec2 d, float t) { float c = cos(t); float s = sin(t); return vec2(d.x * c - d.y * s, d.x * s + d.y * c); }',
    vBegin: `vGlow = aGlow * aLit.x; vMat = aMat;
      #ifdef USE_INSTANCING
        float ph = instanceMatrix[3].x * 1.3 + instanceMatrix[3].z * 0.7;
        // How still the wanderer stands (aLit.y; 0 for everything else), while anything may move.
        float still = aLit.y * uWind;
        // The legs step on a walk (STRIDE): a positive turn swings what hangs below a joint forward.${LEG_GLSL}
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
          vGlow *= ${LIFE.flameGlow} * (1.0 + ${LIFE.flame} * uWind * ${FLICKER.replaceAll('T', 'uTime')});
        } else if (vGlow > 0.0) {
          // Glowing runes, crystals and fires breathe with a slow upward wave of light.
          vGlow *= 1.0 + 0.24 * uWind * sin(uTime * 1.8 + ph - transformed.y * 3.2);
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
        if (aIdle.z != 0.0) {
          // A shoal circles its spot, each side cresting above the water and dipping back under in turn.
          float th = atan(transformed.z, transformed.x);
          float ang = uTime * aIdle.z * uWind;
          float ca = cos(ang); float sa = sin(ang);
          transformed.xz = vec2(transformed.x * ca - transformed.z * sa, transformed.x * sa + transformed.z * ca);
          transformed.y += aIdle.y * sin(uTime * 1.9 + ph + th) * uWind;
        } else {
          transformed.y += aIdle.y * sin(uTime * 1.7 + ph) * uWind;
        }
      #endif`,
    fDecl: 'varying float vGlow; varying vec2 vMat;',
    fRoughness: 'roughnessFactor = clamp(vMat.x, 0.15, 1.0);',
    fMetalness: 'metalnessFactor = clamp(vMat.y, 0.0, 0.85);',
    fEmissive: 'totalEmissiveRadiance += diffuseColor.rgb * vGlow * 1.5;',
    fLight: 'float rim = pow(1.0 - saturate(dot(geometry.normal, geometry.viewDir)), 3.0); reflectedLight.indirectDiffuse += mix(vec3(0.55, 0.64, 0.72), diffuseColor.rgb, 0.45) * rim * 0.14;',
  });
  const ghostMat = new THREE.MeshBasicMaterial({
    color: colour(236, 222, 184), transparent: true, opacity: 0.4, depthWrite: false, depthFunc: THREE.GreaterDepth,
  });

  const lamp = new THREE.PointLight(0xffc27a, 0, LAMP_REACH, 2);
  let lampPower = 0;
  scene.add(lamp);

  /** @type {Map<string, Pool>} */
  const pools = new Map();
  function poolFor(key, ghost) {
    let pool = pools.get(key);
    if (!pool) {
      pool = new Pool(scene, buildModel(key), mat, { cast: !key.startsWith('fishShoal'), extras: { aLit: 2, aIdle: 3, aSwing: 4 }, ghost: ghost ? ghostMat : null, order: FIGURE_ORDER });
      pools.set(key, pool);
    }
    return pool;
  }
  const NO_IDLE = { breath: 0, hover: 0, spin: 0 };
  const WHITE = [1, 1, 1];

  /**
   * Draws `figures` (figurePlace.js Figure) until the next fill.
   * @param {Array<import('./figurePlace.js').Figure>} figures
   */
  function fill(figures) {
    for (const pool of pools.values()) pool.begin();
    uniforms.uStride.value.set(0, 0);
    let lampOn = false;
    // The player is drawn in the look chosen (render/wandererLook.js): a model of its own for each look.
    const look = wandererColours();
    for (const f of figures) {
      const pool = poolFor(f.key === 'player' ? look.model : f.key, f.ghost);
      const k = (MODEL_SCALE[f.key] ?? 1) * (f.scale ?? 1);
      const b = f.bright;
      // A pose (figurePlace.js battleFigures): a stretch along and up, a tint and a lean.
      const [tr, tg, tb] = f.tint ?? WHITE;
      if (f.key === 'player' && f.stride) uniforms.uStride.value.set(f.stride.phase, f.stride.amount);
      const i = pool.add(f.x, f.y - (f.key === 'player' ? legDip(f.stride) * k : 0), f.z, k * (f.sx ?? 1), k * (f.sy ?? 1), k, f.turn, b * tr, b * tg, b * tb, f.veil, f.lean ?? 0);
      // (Packed two to an attribute: a vertex shader has few to spare.)
      pool.x.aLit[i * 2] = f.lit;
      pool.x.aLit[i * 2 + 1] = f.key === 'player' ? f.rest ?? 1 : 0;
      const idle = MODEL_IDLE[f.key] ?? NO_IDLE;
      pool.x.aIdle[i * 3] = idle.breath;
      pool.x.aIdle[i * 3 + 1] = idle.hover;
      pool.x.aIdle[i * 3 + 2] = idle.spin ?? 0;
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
    lamp.intensity = lampPower * Math.max(0, 1 + LAMP_WAVER * (t ? flicker(t) : 0));
  }

  return { fill, tick };
}
