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
 * - A model baked in several poses (figureModels.js `STANCES`) is drawn between them: a figure's
 *   `stance` says where it should be, and it moves there over a moment (`tick`), swaying as it
 *   stands, and a model with a walk goes round its walk's poses as its figure's `walk` says (the
 *   Hound: render/enemyWalk.js; the wanderer, which has a run too: render/gait.js), and the wanderer,
 *   defeated, goes down through its fall's (a figure's `fall`: render/fall.js). The poses are
 *   morph targets: one set of weights for the model, so every figure of it stands alike (there is
 *   one Stair-warden, one wanderer). A figure's `hold` holds poses that are on no track over the rest (the
 *   Stair-warden's: render/wardenStage.js), `pace` quickens its stance, `snap` puts it there at once. The shader's own moves are made on the model as it stands, and
 *   the pose is added after. The Stair-warden's rune stones circle its head (`ORBIT`).
 * - A figure with `ghost` (the player, enemies) shows as a pale outline
 *   wherever trees or hills hide it, so it can always be found.
 * - The player's lantern lights the ground round it.
 * - A site wears its country (a figure's `dress`: siteDressing.js): snow, ash, moss or leaves on what faces up.
 * - The landmarks have air of their own: smoke, sparks, mist (landmarkAir.js).
 */
import * as THREE from '../vendor/three.module.min.js';
import { colour, extend, Pool } from './glKit.js';
import { createSight } from './inSight.js';
import { REMEMBERED_MIX } from './tiltRenderer.js';
import { buildModel, LANTERN_AT, MODEL_IDLE, heldWeights, MODEL_SCALE, ORBIT, STANCES, stanceWeights, SWING_PIVOT } from './figureModels.js';
import { wandererColours } from './wandererLook.js';
import { crystalBreath, heartBeat } from './interiorAir.js';
import { createLandmarkAir } from './landmarkAir.js';
import { DRESSING_GLSL, DRESSING_VARYING } from './siteDressing.js';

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
/** A GLSL float. */
const fl = (n) => (Number.isInteger(n) ? `${n}.0` : `${n}`);
/** A turn in the plane, for the figure shader (the rune stones' circling). */
const TURN_GLSL = 'vec2 legTurn(vec2 d, float t) { float c = cos(t); float s = sin(t); return vec2(d.x * c - d.y * s, d.x * s + d.y * c); }';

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
  - 0.8 * pow(max(1e-5, sin(T * 0.71 + 2.0 * sin(T * 0.23))), 12.0))`;
function flicker(T) {
  const { sin, pow, max } = Math;
  return (0.5 * sin(T * 4.5) + 0.3 * sin(T * 3.1 + 1.3) + 0.2 * sin(T * 7.9 + 4.1))
    * (0.55 + 0.45 * sin(T * 0.37 + 0.6 * sin(T * 0.13)))
    - 0.8 * pow(max(0.0, sin(T * 0.71 + 2.0 * sin(T * 0.23))), 12.0);
}
/** How the living are set off from the land (glsl floats): the light along their edges, and how much their own colour is lifted. */
const LIVING = Object.freeze({ edge: '0.52', lift: '0.75' });
/**
 * The wanderer's model is cut fine, and drawn small: lit facet by facet it breaks into pale specks, and the lantern in
 * its own hand bleaches it. So its facets are eased towards its whole round shape (`form`: how far), the light along
 * its edge follows that shape and takes the cloak's own colour (`own`), and no light on it goes past a soft ceiling
 * (`most`, times its colour). Beasts are eased the same way, by less. (glsl floats.)
 */
const SOLID = Object.freeze({ form: '0.62', beast: '0.3', own: '2.2', most: '2.6' });
/** How much the lantern's light on the ground wavers. */
const LAMP_WAVER = 0.44;
const LAMP_POWER = 2.8;
/** How far the lantern's light reaches over the ground (hex sizes): little past the wanderer's own hex. */
const LAMP_REACH = 3.2;
/** From one hex's middle to the next, in hex sizes: a reach given in hexes (a frame's `lamp`) is this many times as far. */
const HEX_STEP = Math.sqrt(3);

/** How quickly a held pose comes and goes (per second). */
const HOLD_EASE = 13;
/** Draw order: the figures after the land; the outlines of hidden ones just before them (Pool draws a ghost at order − 1). */
const FIGURE_ORDER = 2;

// WebGL 1 binds up to eight pose attributes alongside the instance matrix,
// colours and cloth. That exceeds 16 vertex slots and can hide the wanderer
// entirely. Blend only the active deltas into one private position buffer.
// The base positions are shared with other appearances and must stay intact.
function poseBuffer(geo) {
  const base = geo.attributes.position;
  const deltas = geo.morphAttributes.position;
  const names = geo.userData.morphs;
  const position = base.clone().setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', position);
  delete geo.morphAttributes.position;
  const last = new Float64Array(deltas.length);
  return (weights) => {
    let changed = false;
    for (let i = 0; i < names.length; i++) {
      const weight = weights[names[i]] ?? 0;
      if (last[i] !== weight) changed = true;
      last[i] = weight;
    }
    if (!changed) return;
    const out = position.array;
    out.set(base.array);
    for (let i = 0; i < last.length; i++) {
      if (!last[i]) continue;
      const delta = deltas[i].array;
      for (let v = 0; v < out.length; v++) out[v] += delta[v] * last[i];
    }
    position.needsUpdate = true;
  };
}

/**
 * @param {THREE.Scene} scene
 * @param {object} uniforms glTerrain.js's shared uniforms (uTime, uWind, uBg …)
 * @param {{ uniforms: object, vDecl: string, vBegin: string, fDecl: string, fEmissive: string, fColor: string } | null} [warden]
 *   what the Stair-warden's own material adds in the fight at the stair (glWarden.js WARDEN_SKIN); null: it is drawn as the rest are
 * @param {{ cpuPoses?: boolean }} [options] Blend relative poses on the CPU for WebGL 1.
 */
export function createFigures(scene, uniforms, warden = null, { cpuPoses = false } = {}) {
  // `transparent` only puts the figures in the pass after the outlines; they are fully opaque.
  const skin = () => new THREE.MeshStandardMaterial({ roughness: 0.82, flatShading: true, vertexColors: true, transparent: true });
  const parts = {
    moon: 0.1,
    vDecl: `uniform float uTime; uniform float uWaterTime; uniform float uWind; attribute float aGlow; attribute vec2 aMat; attribute vec2 aLit; attribute vec4 aSwing; attribute vec3 aSoft; uniform float uStorm; varying float vGlow; varying vec2 vMat; varying float vEdge; varying vec3 vForm; ${DRESSING_VARYING} ${TURN_GLSL}`,
    vBegin: `vec3 aIdle = aVeil.yzw;
      vGlow = aGlow * aLit.x; vMat = aMat;
      vEdge = aLit.y > 3.5 ? 0.18 : aLit.y > 1.5 ? 1.0 : aLit.y > 0.5 ? 0.45 : 0.0;
      vDress = max(0.0, -aLit.y); vDressAt = position;
      // The whole shape the facets are cut from: upright and tapering for the wanderer, rounder for a beast.
      vForm = aLit.y > 1.5 ? vec3(position.x, 0.16 + 0.3 * (position.y - 0.4), position.z) : vec3(position.x * 0.6, position.y - 0.2, position.z);
      #ifdef USE_INSTANCING
        vForm = mat3(viewMatrix) * mat3(instanceMatrix) * vForm;
      #endif
      #ifdef USE_INSTANCING
        float ph = instanceMatrix[3].x * 1.3 + instanceMatrix[3].z * 0.7;
        // How still the wanderer stands (aLit.y - 2, or - 4 in a fight; nothing for everything else), while anything may move.
        float still = max(0.0, aLit.y - (aLit.y > 3.5 ? 4.0 : 2.0)) * uWind;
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
        // Rune stones circle the head (ORBIT), rising and falling a little as they go.
        if (aSoft.y < -0.5 && aSoft.y > -1.5) {
          vec2 oc = vec2(${fl(ORBIT.x)}, ${fl(ORBIT.z)});
          vec2 od = transformed.xz - oc;
          transformed.xz = oc + legTurn(od, uTime * ${fl(ORBIT.rate)} * uWind);
          transformed.y += ${fl(ORBIT.bob)} * uWind * sin(uTime * 1.3 + 2.0 * atan(od.y, od.x));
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
        if (aIdle.x < 0.0) {
          // Match the long wave directions and clock on the terrain. Pitch
          // along the keel and roll across it, even while turning the view.
          vec2 p=instanceMatrix[3].xz;
          vec2 forward=normalize(instanceMatrix[0].xz);
          vec2 side=vec2(-forward.y,forward.x);
          vec2 d0=vec2(.9553,-.2955), d1=vec2(.8253,.5646);
          float a=dot(p,d0)*.8-uWaterTime*.671;
          float b=dot(p,d1)*1.3-uWaterTime*.855;
          float wave=uWind*(1.+uStorm*.75);
          vec2 slope=(d0*.051*cos(a)+d1*.043*cos(b))*wave;
          float roll=dot(slope,side)*1.33+.035*sin(uTime*1.8)*wave+aIdle.y;
          transformed.yz=legTurn(transformed.yz,-roll);
          transformed.xy=legTurn(transformed.xy,dot(slope,forward)+aIdle.z);
          transformed.y+=(.037*sin(a)+.024*sin(b))*wave;
          transformed.z+=smoothstep(.65,2.,position.y)*.039*sin(5.*uTime+position.x*6.)*wave;
        } else if (aIdle.z != 0.0) {
          // A shoal circles its spot, each side cresting above the water and dipping back under in turn.
          float th = atan(transformed.z, transformed.x);
          float ang = uTime * aIdle.z * uWind;
          float ca = cos(ang); float sa = sin(ang);
          transformed.xz = vec2(transformed.x * ca - transformed.z * sa, transformed.x * sa + transformed.z * ca);
          transformed.y += aIdle.y * sin(uTime * 1.9 + ph + th) * uWind;
        } else {
          transformed.y *= 1.0 + aIdle.x * sin(uTime * 2.4 + ph) * uWind;
          transformed.y += aIdle.y * sin(uTime * 1.7 + ph) * uWind;
        }
      #endif`,
    fDecl: `varying float vGlow; varying vec2 vMat; varying float vEdge; varying vec3 vForm; ${DRESSING_VARYING}`,
    fNormal: `${DRESSING_GLSL}
      vec3 form = normalize(vForm);
      if (vEdge > 0.0) normal = normalize(mix(normal, form, vEdge > 0.9 ? ${SOLID.form} : ${SOLID.beast}));`,
    fRoughness: 'roughnessFactor = clamp(vMat.x, 0.15, 1.0);',
    fMetalness: 'metalnessFactor = clamp(vMat.y, 0.0, 0.85);',
    fEmissive: 'totalEmissiveRadiance += diffuseColor.rgb * (vGlow + dressGlow) * 1.5;',
    fLight: 'float rimBase = 1.0 - saturate(dot(geometry.normal, geometry.viewDir)); float rim = rimBase * rimBase * rimBase; reflectedLight.indirectDiffuse += mix(vec3(0.55, 0.64, 0.72), diffuseColor.rgb, 0.45) * rim * 0.14;'
      // The living stand out from the land, whatever its colours: the wanderer is edged and lifted by lantern light, beasts by a paler, fainter one.
      + `if (vEdge > 0.0) {
        bool me = vEdge > 0.9 || vEdge < 0.2;
        vec3 own = diffuseColor.rgb;
        if (me) {
          vec3 lit = reflectedLight.directDiffuse / max(own, vec3(0.004));
          reflectedLight.directDiffuse = own * lit / (1.0 + max(lit.r, max(lit.g, lit.b)) / ${SOLID.most});
        }
        float edge = 1.0 - saturate(dot(me ? form : geometry.normal, geometry.viewDir));
        vec3 rimmed = me ? own * ${SOLID.own} * vec3(1.1, 1.0, 0.86) + vec3(0.12, 0.092, 0.06) : vec3(0.62, 0.68, 0.74);
        reflectedLight.indirectDiffuse += (rimmed * edge * edge * ${LIVING.edge} + own * ${LIVING.lift}) * vEdge;
      }`,
  };
  const mat = extend(skin(), uniforms, parts);
  const wardenMat = warden ? extend(skin(), { ...uniforms, ...warden.uniforms }, {
    ...parts, vDecl: parts.vDecl + warden.vDecl, vBegin: parts.vBegin + warden.vBegin, fDecl: parts.fDecl + warden.fDecl, fColor: warden.fColor, fEmissive: parts.fEmissive + warden.fEmissive,
  }) : null;
  // Three draws the transparent queue *after* every opaque mesh, regardless
  // of renderOrder. There the model's own rear faces pass GreaterDepth and
  // wash out its cloak. Blend in the opaque queue instead, between scenery
  // and living figures. Only fragments obscured by scenery leave a trace.
  // (Marked in the stencil as it goes, so each pixel is laid on once however many of the model's faces are behind it:
  // one even shape, not a tangle of limbs.)
  const ghostOf = (color, opacity) => new THREE.MeshBasicMaterial({
    color, opacity, depthWrite: false, depthFunc: THREE.GreaterDepth,
    blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    stencilWrite: true, stencilRef: 1, stencilFunc: THREE.NotEqualStencilFunc, stencilZPass: THREE.ReplaceStencilOp,
  });
  const ghostMat = ghostOf(colour(236, 222, 184), 0.36);
  // The wanderer's own is of its cloak, lifted a little, and close to solid: it stands behind the leaves, it is not made of mist.
  const ownGhost = ghostOf(new THREE.Color(), 0.72);

  const lamp = new THREE.PointLight(0xffc27a, 0, LAMP_REACH, 2);
  let lampPower = 0;
  scene.add(lamp);
  // Fixed pool of local point lights for interior braziers, glowing crystals and altars (parked at 0 when unused).
  const LOCAL_LIGHTS = 4;
  const locals = Array.from({ length: LOCAL_LIGHTS }, () => {
    const light = new THREE.PointLight(0xffb86c, 0, 3.2, 2);
    scene.add(light);
    return { light, power: 0, byDay: 1, pulse: 'fire', phase: 0 };
  });

  /** @type {Map<string, Pool>} */
  const pools = new Map();
  // Figures are filled on every camera move, so their bounds need no allowance for a later pan.
  const sight = createSight(0);
  const casters = [];
  function poolFor(key, ghost) {
    const id = ghost ? `${key}|ghost` : key;
    let pool = pools.get(id);
    if (!pool) {
      const geo = buildModel(key);
      // Only rigid scenery. Animated models, outlines and moving cloth can extend beyond their rest mesh.
      const sifted = !ghost && !MODEL_IDLE[key] && !geo.attributes.aSoft && !geo.morphAttributes.position;
      pool = new Pool(scene, geo, key === 'stairWarden' && wardenMat ? wardenMat : mat, {
        cast: !key.startsWith('fishShoal'), extras: { aLit: 2, aVeil: 4, aSwing: 4 },
        ghost: ghost ? (key.startsWith('player') ? ownGhost : ghostMat) : null,
        order: ghost ? FIGURE_ORDER + 2 : FIGURE_ORDER, steady: true, sifted,
      });
      if (sifted) casters.push(pool);
      // A model with poses (STANCES; the built stand-in has none): where it is on its track, where it is going, how fast,
      // and how much of each pose it last took. (Every look of the wanderer is the one model, 'player'.)
      const spec = STANCES[key.split(':')[0]];
      // (`falls`: it has a fall of its own; `fall`: how far through it the figure drawn is, or null.)
      if (spec && geo.userData.morphs) {
        const names = geo.userData.morphs;
        if (cpuPoses && geo.morphTargetsRelative && geo.morphAttributes.position) pool.blendPose = poseBuffer(geo);
        pool.stance = { spec, names, at: 0, to: 0, speed: 0, w: {}, hold: {}, holdTo: null, pace: 1, snap: false, lantern: geo.userData.lanternMoves ?? null, falls: !!spec.fall && spec.fall.poses.every((p) => names.includes(p)), fall: null };
      }
      pools.set(id, pool);
    }
    return pool;
  }
  const landmarkAir = createLandmarkAir(scene, uniforms);
  const NO_IDLE = { breath: 0, hover: 0, spin: 0 };
  const WHITE = [1, 1, 1];

  /**
   * Draws `figures` (figurePlace.js Figure) until the next fill.
   * @param {Array<import('./figurePlace.js').Figure>} figures
   * @param {{ reach?: number, power?: number } | null} lampAs the lantern where it is the light to see by (under
   *   ground): how far it reaches, in hexes, and how strong it is (times its own); null out in the day
   * @param {number} remembered how far what stands on remembered ground is veiled
   * @param {import('./tiltView.js').TiltView} view
   * @returns {boolean} whether the shadow casters or their transforms changed
   */
  function fill(figures, lampAs, remembered, view) {
    sight.aim(view);
    lamp.distance = lampAs?.reach ? (lampAs.reach + 0.6) * HEX_STEP : LAMP_REACH;
    for (const pool of pools.values()) { pool.begin(); if (pool.stance) { pool.stance.walk = null; pool.stance.fall = null; } }
    let lampOn = false;
    const litProps = [];
    // The player is drawn in the look chosen (render/wandererLook.js): a model of its own for each look.
    const look = wandererColours();
    ownGhost.color.copy(colour(...look.cloak.map((v) => v * 1.15 + 14)));
    for (const f of figures) {
      const pool = poolFor(f.key === 'player' ? look.model : f.key, f.ghost);
      const k = (MODEL_SCALE[f.key] ?? 1) * (f.scale ?? 1);
      const b = f.bright;
      // A pose (figurePlace.js battleFigures): a stretch along and up, a tint and a lean.
      const [tr, tg, tb] = f.tint ?? WHITE;
      // A fall (render/fall.js): a model with a fall of its own goes down in its poses, and is not also tipped and squashed.
      const falls = f.fall != null && !!pool.stance?.falls;
      const i = pool.add(f.x, f.y, f.z, k * (f.sx ?? 1), falls ? k : k * (f.sy ?? 1), k, f.turn, b * tr, b * tg, b * tb, f.veil === REMEMBERED_MIX ? remembered : f.veil, falls ? 0 : f.lean ?? 0);
      if (pool.stance) { pool.stance.to = f.stance ?? 0; pool.stance.walk = f.walk ?? null; pool.stance.fall = falls ? f.fall : null; pool.stance.holdTo = f.hold ?? null; pool.stance.pace = f.pace ?? 1; pool.stance.snap ||= !!f.snap; }
      // (Packed two to an attribute: a vertex shader has few to spare.)
      pool.x.aLit[i * 2] = f.lit;
      pool.x.aLit[i * 2 + 1] = f.key === 'player' ? (f.ghost ? 2 : 4) + (f.rest ?? 1) : f.ghost ? 1 : -(f.dress ?? 0); // (2 and up: the wanderer, and how still, with 4 and up close by in a fight, where it needs less edge; 1: a beast; below 0: what a site wears, siteDressing.js)
      const idle = MODEL_IDLE[f.key] ?? NO_IDLE;
      // Share the veil's slot so Firefox has room for gl_VertexID on models with morph targets.
      // A negative breath marks a vessel. Reuse the hover channel for list.
      pool.x.aVeil[i * 4 + 1] = f.boat ? -1 : idle.breath;
      pool.x.aVeil[i * 4 + 2] = f.boat ? (f.damaged ? .19 : 0) + (f.heel ?? 0) : f.bob ? f.bob / k : idle.hover; // (`bob`: carried on something that hovers, in hex sizes)
      pool.x.aVeil[i * 4 + 3] = f.boat ? f.pitch ?? 0 : idle.spin ?? 0;
      pool.x.aSwing[i * 4] = f.swing?.fwd ?? 0;
      pool.x.aSwing[i * 4 + 1] = f.swing?.side ?? 0;
      pool.x.aSwing[i * 4 + 2] = f.trail?.back ?? 0;
      pool.x.aSwing[i * 4 + 3] = f.trail?.side ?? 0;
      if (f.light && f.lit > 0) litProps.push(f);
      if (f.lamp && !lampOn) {
        // The lantern's place, turned with the figure (Pool.add's turn), carried with the hand in the pose
        // the model is in (as it last was drawn: `tick`), and swung on its handle.
        const cs = Math.cos(f.turn);
        const sn = Math.sin(f.turn);
        const drop = SWING_PIVOT.y - LANTERN_AT.y;
        const carry = [0, 0, 0];
        const st = f.key === 'player' ? pool.stance : null;
        if (st?.lantern) for (const [pose, share] of Object.entries(st.w)) { const mv = st.lantern[pose]; if (mv) for (let a = 0; a < 3; a++) carry[a] += mv[a] * share; }
        const lx = (LANTERN_AT.x + carry[0] + drop * Math.sin(f.swing?.fwd ?? 0)) * k;
        const lz = (LANTERN_AT.z + carry[2] + drop * Math.sin(f.swing?.side ?? 0)) * k;
        lamp.position.set(f.x + cs * lx + sn * lz, f.y + (LANTERN_AT.y + carry[1]) * k + 0.05, f.z - sn * lx + cs * lz);
        lamp.color.setHex(look.light);
        lampOn = true;
      }
    }
    lampPower = lampOn ? LAMP_POWER * (lampAs?.power ?? 1) : 0;
    lamp.intensity = lampPower;
    // Assign the nearest local point lights (braziers, crystals, altars) to the fixed light pool.
    if (litProps.length > LOCAL_LIGHTS && lampOn) {
      const lx = lamp.position.x; const lz = lamp.position.z;
      litProps.sort((a, b) => ((a.x - lx) ** 2 + (a.z - lz) ** 2) - ((b.x - lx) ** 2 + (b.z - lz) ** 2));
    }
    for (let j = 0; j < LOCAL_LIGHTS; j++) {
      const f = litProps[j];
      const slot = locals[j];
      if (f) {
        slot.light.position.set(f.x + (f.light.x ?? 0), f.y + (f.light.y ?? 0.45), f.z + (f.light.z ?? 0));
        slot.light.color.setHex(f.light.color ?? 0xffb86c);
        slot.light.distance = (f.light.reach ?? 2.2) * HEX_STEP;
        slot.power = (f.light.power ?? 1.8) * Math.min(1, f.lit);
        slot.byDay = f.light.byDay ?? 1; // (how much of it is left in daylight)
        slot.pulse = f.light.pulse ?? 'fire';
        slot.phase = (f.x * 1.3 + f.z * 0.7) % 6.2832;
        slot.light.intensity = slot.power;
      } else {
        slot.power = 0;
        slot.light.intensity = 0;
      }
    }
    let moved = false;
    for (const pool of pools.values()) {
      const before = pool.caster ?? pool.mesh;
      const count = before?.count;
      const version = before?.instanceMatrix.version;
      pool.end();
      if (pool.sifted) pool.show(sight.sees);
      const after = pool.caster ?? pool.mesh;
      if (pool.cast && (before !== after || count !== after.count || version !== after.instanceMatrix.version)) moved = true;
    }
    landmarkAir.fill(figures);
    return moved;
  }

  /**
   * How a local light lives (a light's `pulse`, figurePlace.js): a fire flickers and now and then gutters,
   * a crystal breathes slowly, a heart that has not been opened beats (render/interiorAir.js heartBeat),
   * and a steady light holds. A multiple of its power; 1 with nothing allowed to move (t = 0).
   */
  function lightPulse(slot, t, j) {
    if (!t) return 1;
    switch (slot.pulse) {
      case 'steady': return 1;
      case 'breathe': return 1 + 0.2 * crystalBreath(t, slot.phase);
      case 'heart': return 0.55 + 0.9 * heartBeat(t);
      default: return 1 + 0.3 * flicker(t * 1.15 + j * 1.7 + slot.phase);
    }
  }

  let tickAt = null;
  /**
   * Each frame, at time `t` (seconds; 0 when nothing may move): the lantern's light wavers with its flame,
   * and a model with poses moves towards the stance asked of it (a spring with no bounce: it starts and
   * stops gently) and sways. With nothing allowed to move it is in its stance at once. A track that wraps
   * (the wanderer's blow) is gone round: once the blow is under way it goes on through the strike and the
   * recovery to standing, whatever is asked meanwhile. A figure that falls is as far through its fall as it is told, at once.
   */
  function tick(t) {
    lamp.intensity = lampPower * Math.max(0, 1 + LAMP_WAVER * (t ? flicker(t) : 0));
    for (let j = 0; j < LOCAL_LIGHTS; j++) {
      const slot = locals[j];
      if (slot.power > 0) slot.light.intensity = slot.power * (1 + (slot.byDay - 1) * uniforms.uDay.value) * Math.max(0, lightPulse(slot, t, j));
    }
    const dt = t && tickAt !== null ? Math.min(0.1, Math.max(0, t - tickAt)) : 0;
    tickAt = t || null;
    for (const pool of pools.values()) {
      const st = pool.stance;
      if (!st || (!pool.blendPose && !pool.mesh?.morphTargetInfluences)) continue;
      const { wrap } = st.spec;
      const still = !t || pool.n === 0 || st.snap;
      if (still) { st.at = wrap && st.to >= wrap ? 0 : st.to; st.speed = 0; }
      for (let left = still ? 0 : dt; left > 0; left -= 1 / 120) {
        const h = Math.min(left, 1 / 120);
        const to = wrap && st.at > st.spec.wrapFrom && st.to < st.at ? wrap : st.to;
        const ease = st.spec.ease * st.pace;
        st.speed += (ease * ease * (to - st.at) - 2 * ease * st.speed) * h;
        st.at += st.speed * h;
        if (wrap && st.at > wrap - 0.02) { st.at = 0; st.speed = 0; }
      }
      let w = stanceWeights(st.spec, st.at, t, st.walk, st.fall);
      // Poses held over the track (a figure's `hold`) come and go over a moment.
      if (st.holdTo || Object.keys(st.hold).length) {
        for (const name of new Set([...Object.keys(st.hold), ...Object.keys(st.holdTo ?? {})])) {
          const to = st.holdTo?.[name] ?? 0;
          const k = still ? to : (st.hold[name] ?? 0) + (to - (st.hold[name] ?? 0)) * (1 - Math.exp(-dt * HOLD_EASE));
          if (k < 0.002 && !to) delete st.hold[name]; else st.hold[name] = k;
        }
        w = heldWeights(w, st.hold, st.spec.sway);
      }
      st.snap = false;
      st.w = w;
      if (pool.blendPose) {
        if (pool.n) pool.blendPose(w);
        continue;
      }
      for (const mesh of [pool.mesh, pool.ghost]) {
        if (mesh?.morphTargetInfluences) st.names.forEach((name, i) => { mesh.morphTargetInfluences[i] = w[name] ?? 0; });
      }
    }
  }

  /** The lantern and the pool of local lights, for what is lit by them (render/interiorAir.js). */
  const lights = () => [lamp, ...locals.map((s) => s.light)];

  return { fill, tick, lights, casters };
}
