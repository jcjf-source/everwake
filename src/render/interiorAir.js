/**
 * The air inside a cave or a ruin, drawn in glTerrain.js's WebGL scene over
 * the floor (a look only: nothing here reads the rules, and nothing of the
 * rules waits on it).
 *
 * - **Motes.** Specks drifting over the floor that has been seen: spores in a
 *   cave (cold blue-green, rising), dust in a ruin (warm, settling). They give
 *   off no light of their own; each glows only as much as the lights round it
 *   reach it (the wanderer's lantern and the pool of local lights,
 *   glFigures.js), so they show where the light is and vanish in the dark.
 * - **Floor air.** One flat sheet just over the floor (the walls and the rock
 *   stand over it, so the depth test cuts it to the floor; it is cut from the
 *   hexes that are known, and thins to nothing towards the dark): in a cave a low
 *   mist, thicker in the chambers, lit by the same lights; in a ruin almost
 *   nothing, only the pool of the shaft below.
 * - **The shaft** (a ruin): the day's light falling through the broken roof
 *   into the court, leaning from where the sun (or the moon) stands, coloured
 *   by the hour and the weather outside: grey under rain, red in the
 *   Wakestorm. The dust in it is lit.
 * - **The heartbeat:** while a heart chamber that has been seen is unopened,
 *   it beats (`heartBeat`): its light swells twice a beat (glFigures.js) and a
 *   faint wave of its light runs out over the floor from it.
 *
 * Every colour here is written as it should reach the screen (additive, no
 * tone mapping), and kept faint: brightness is never what tells the player
 * anything (docs/INTERIORS_IDEAS.md idea 19), and nothing here hides what the
 * floor shows. With reduced motion the time is 0: the motes hang still, the
 * mist does not move, and nothing beats.
 */
import * as THREE from '../vendor/three.module.min.js';
import { FOG } from '../world/mapMemory.js';
import { hashCoords } from '../core/hash.js';
import { BASE_HEX_SIZE } from './camera.js';
import { darkCorners } from './insideDark.js';

/** How many lights the air reads: the lantern and glFigures.js's pool of four. */
export const AIR_LIGHTS = 5;

/** The look of the air in each kind of place (colours 0…1, as they reach the screen). */
export const AIR_SETS = Object.freeze({
  cave: Object.freeze({
    mote: [0.45, 1.0, 0.85], // spores: cold blue-green, whatever lights them
    moteTake: 0.8, // how much of a mote's colour is its own, against the light's
    rise: 0.018, // spores rise (band heights a second)
    band: 0.55, // how high over the floor they drift
    size: 0.07,
    glow: 1.3, // how bright a lit mote is
    perHex: 5,
    mist: [0.3, 0.62, 0.68],
    mistBase: 0.5, // mist everywhere on the floor
    mistPool: 0.7, // and more in a chamber
    mistLight: 0.7,
    mistDark: 0.07, // how much of the mist shows where no light reaches: faint banks in the dark
    // The sky's light inside, mixed into the day's (glTerrain.js `mood`): cold and green-blue.
    sky: [0.36, 0.55, 0.6], ground: [0.06, 0.09, 0.1], grade: 0.7,
  }),
  ruin: Object.freeze({
    mote: [1.0, 0.84, 0.6], // dust: warm
    moteTake: 0.4,
    rise: -0.012, // dust settles
    band: 0.75,
    size: 0.06,
    glow: 0.9,
    perHex: 4,
    mist: [0.9, 0.72, 0.5],
    mistBase: 0.05,
    mistPool: 0.08,
    mistLight: 0.12,
    mistDark: 0,
    sky: [0.78, 0.62, 0.46], ground: [0.12, 0.09, 0.06], grade: 0.55,
  }),
});

/** At most this many motes over the floor (before the quality's scale), and this many more in the shaft. */
const MAX_MOTES = 340;
const SHAFT_MOTES = 70;

/**
 * The shaft of light in a ruin's court: how high it starts over the floor, its radius (hex sizes), how far
 * it may lean from straight down, and its strength by the weather outside (`k`) with a colour to take
 * towards (`tint`, and how much: `mix`).
 */
export const SHAFT = Object.freeze({
  height: 3.4,
  radius: 0.7,
  maxLean: 0.55, // horizontal over vertical: no lower than about 61° from the floor
  beam: 0.65, // how bright the beam is at its strongest
  pool: 0.26, // and the patch it lights on the floor
  weather: Object.freeze({
    clear: { k: 1, tint: [1, 1, 1], mix: 0 },
    drizzle: { k: 0.6, tint: [0.72, 0.78, 0.84], mix: 0.45 },
    rain: { k: 0.42, tint: [0.62, 0.7, 0.78], mix: 0.65 },
    fog: { k: 0.55, tint: [0.84, 0.86, 0.86], mix: 0.6, wide: 1.5 },
    storm: { k: 0.3, tint: [0.55, 0.62, 0.72], mix: 0.75 },
    wakestorm: { k: 0.95, tint: [1.0, 0.2, 0.12], mix: 0.85 },
  }),
});

/** The heart's beat: how long one is (s), and how fast its wave runs out over the floor (hex sizes a second). */
export const HEART = Object.freeze({ period: 1.6, wave: 4.2, reach: 7 });

/**
 * How strongly a heart beats at time `t` (seconds): two swells a beat, lub and dub, then rest (0 … about 1).
 * glFigures.js lights the heart's light by it; the floor's wave keeps step. 0 at t = 0 is not promised.
 */
export function heartBeat(t) {
  const p = ((t / HEART.period) % 1 + 1) % 1;
  return Math.exp(-(((p - 0.05) / 0.045) ** 2)) + 0.6 * Math.exp(-(((p - 0.24) / 0.055) ** 2));
}

/** A slow swell for glowing crystals: about −1 … 1, so no two crystals breathe together (`phase`). */
export function crystalBreath(t, phase = 0) {
  return Math.sin(t * 0.9 + phase) * 0.7 + Math.sin(t * 0.37 + phase * 1.7) * 0.3;
}

const LIGHTS_GLSL = `
uniform vec3 uLPos[${AIR_LIGHTS}];
uniform vec3 uLCol[${AIR_LIGHTS}];
uniform float uLRange[${AIR_LIGHTS}];
uniform vec3 uShaftTop;
uniform vec3 uShaftDir;
uniform vec2 uShaftSize; // length, radius at the floor
uniform vec3 uShaftCol;
vec3 airLight(vec3 p) {
  vec3 s = vec3(0.0);
  for (int i = 0; i < ${AIR_LIGHTS}; i++) {
    float r = uLRange[i];
    if (r <= 0.0) continue;
    float f = clamp(1.0 - distance(p, uLPos[i]) / r, 0.0, 1.0);
    s += uLCol[i] * f * f;
  }
  return s;
}
// How far inside the shaft a point is (0 outside … 1 on its axis); it widens a little towards the floor.
float shaftAt(vec3 p) {
  if (uShaftSize.x <= 0.0) return 0.0;
  vec3 d = p - uShaftTop;
  float t = dot(d, uShaftDir);
  if (t < 0.0 || t > uShaftSize.x * 1.05) return 0.0;
  float rr = uShaftSize.y * (0.7 + 0.3 * t / uShaftSize.x);
  float r = length(d - uShaftDir * t);
  return smoothstep(rr, rr * 0.35, r);
}`;

const NOISE_GLSL = `
float airHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float airNoise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(airHash(i), airHash(i + vec2(1.0, 0.0)), f.x), mix(airHash(i + vec2(0.0, 1.0)), airHash(i + vec2(1.0, 1.0)), f.x), f.y);
}`;

const SQ3 = Math.sqrt(3);
const hexWorld = (h) => ({ x: SQ3 * (h.q + h.r / 2), z: 1.5 * h.r });
const seenOf = (fog) => (fog ? (h) => fog.stateAt(h) !== FOG.UNKNOWN : () => true);

/**
 * The floor's sheet over the hexes `cells`: each a fan of six, holding the air in full (`aHold` 1) but at corners
 * where a hex not `known` meets it. `rock`: hexes it thins out over (a cave's, whose near rock is cut too low to hide it).
 */
function floorSheet(cells, known, rock = () => false) {
  const pos = new Float32Array(cells.length * 21);
  const hold = new Float32Array(cells.length * 7);
  const index = [];
  cells.forEach((h, n) => {
    const c = hexWorld(h);
    const { a, b } = darkCorners(h, known);
    const dark = [...a, ...b];
    const solid = rock(h);
    const beside = solid ? null : darkCorners(h, (n) => !rock(n));
    const rim = solid ? null : [...beside.a, ...beside.b];
    for (let k = 0; k < 7; k++) {
      const t = (Math.PI / 180) * (60 * k - 30); // (corner k − 1, as darkCorners counts them)
      pos[(n * 7 + k) * 3] = c.x + (k ? Math.cos(t) : 0);
      pos[(n * 7 + k) * 3 + 2] = c.z + (k ? Math.sin(t) : 0);
      hold[n * 7 + k] = !k ? (solid ? 0 : 1) : dark[k - 1] ? 0 : solid || rim[k - 1] ? 0.5 : 1;
      if (k) index.push(n * 7, n * 7 + 1 + (k % 6), n * 7 + k);
    }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aHold', new THREE.BufferAttribute(hold, 1));
  geo.setIndex(index);
  return geo;
}

/**
 * @param {THREE.Scene} scene
 * @param {{ uTime: { value: number } }} U glTerrain.js's shared uniforms
 * @param {{ motion?: boolean }} [opts]
 */
export function createInteriorAir(scene, U, { motion = true } = {}) {
  const shared = {
    uTime: U.uTime,
    uLPos: { value: Array.from({ length: AIR_LIGHTS }, () => new THREE.Vector3()) },
    uLCol: { value: Array.from({ length: AIR_LIGHTS }, () => new THREE.Vector3()) },
    uLRange: { value: new Array(AIR_LIGHTS).fill(0) },
    uShaftTop: { value: new THREE.Vector3() },
    uShaftDir: { value: new THREE.Vector3(0, -1, 0) },
    uShaftSize: { value: new THREE.Vector2(0, 1) },
    uShaftCol: { value: new THREE.Vector3() },
  };

  // Motes: one point each, drifting about where it was put (aSeed: phase, pace, size, how high it drifts).
  const moteGeo = new THREE.BufferGeometry();
  const motePos = new Float32Array((MAX_MOTES + SHAFT_MOTES) * 3);
  const moteSeed = new Float32Array((MAX_MOTES + SHAFT_MOTES) * 4);
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  moteGeo.setAttribute('aSeed', new THREE.BufferAttribute(moteSeed, 4));
  moteGeo.setDrawRange(0, 0);
  const moteU = {
    ...shared,
    uUnitPx: { value: 100 },
    uMote: { value: new THREE.Vector3(1, 1, 1) },
    uMoteTake: { value: 0.5 },
    uGlow: { value: 0.5 },
    uRise: { value: 0 },
    uSize: { value: 0.05 },
    uLean: { value: new THREE.Vector2() },
  };
  const moteMat = new THREE.ShaderMaterial({
    uniforms: moteU,
    vertexShader: `
      uniform float uTime; uniform float uUnitPx; uniform vec3 uMote; uniform float uMoteTake; uniform float uGlow; uniform float uRise; uniform float uSize; uniform vec2 uLean;
      attribute vec4 aSeed;
      varying vec3 vCol;
      ${LIGHTS_GLSL}
      void main() {
        float ph = aSeed.x * 6.2832;
        float pace = aSeed.y;
        vec3 p = position;
        // A slow wander in the plane, and a rise (or a settling) through its band that comes round again.
        p.x += 0.16 * sin(uTime * 0.31 * pace + ph) + 0.05 * sin(uTime * 1.1 * pace + ph * 2.3);
        p.z += 0.16 * cos(uTime * 0.27 * pace + ph * 1.7) + 0.05 * cos(uTime * 0.9 * pace + ph * 3.1);
        float h = fract(aSeed.x * 7.13 + uTime * uRise * (0.6 + 0.8 * pace) / max(aSeed.w, 0.05));
        p.y += h * aSeed.w;
        // (Dust in the shaft is hung up its length, so it leans with it.)
        p.xz += uLean * h * aSeed.w * step(1.5, aSeed.w);
        float fade = smoothstep(0.0, 0.18, h) * smoothstep(1.0, 0.75, h);
        vec3 lit = airLight(p);
        float sh = shaftAt(p);
        vec3 col = mix(lit, uMote * dot(lit, vec3(0.3, 0.5, 0.2)), uMoteTake) * uGlow + uShaftCol * sh * 2.2;
        // Now and then a mote catches the light.
        float glint = 0.65 + 0.35 * sin(uTime * (1.5 + 2.0 * pace) + ph * 3.0);
        vCol = col * fade * glint;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float bright = max(vCol.r, max(vCol.g, vCol.b));
        gl_PointSize = bright < 0.012 ? 0.0 : max(1.5, uSize * aSeed.z * uUnitPx / gl_Position.w);
      }`,
    fragmentShader: `
      varying vec3 vCol;
      void main() {
        vec2 d = gl_PointCoord - 0.5;
        float a = exp(-dot(d, d) * 14.0);
        gl_FragColor = vec4(vCol * a, 1.0);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
  const motes = new THREE.Points(moteGeo, moteMat);
  motes.frustumCulled = false;
  motes.renderOrder = 4;
  motes.visible = false;
  scene.add(motes);

  // The floor's air: one sheet over the floor (positioned and scaled in `fill`).
  const floorU = {
    ...shared,
    uMist: { value: new THREE.Vector3(0.5, 0.7, 0.7) },
    uMistBase: { value: 0.2 },
    uMistPool: { value: 0.5 },
    uMistLight: { value: 0.2 },
    uMistDark: { value: 0 },
    uPools: { value: Array.from({ length: 6 }, () => new THREE.Vector3(0, 0, 0)) },
    uHeart: { value: new THREE.Vector4(0, 0, 0, 0) }, // x, z, beat (0 none), wave radius
    uHeartCol: { value: new THREE.Vector3() },
    uPoolK: { value: SHAFT.pool },
  };
  const floorMat = new THREE.ShaderMaterial({
    uniforms: floorU,
    vertexShader: `
      attribute float aHold; varying float vHold;
      varying vec3 vWp;
      void main() { vHold = aHold; vec4 w = modelMatrix * vec4(position, 1.0); vWp = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `
      uniform float uTime; uniform vec3 uMist; uniform float uMistBase; uniform float uMistPool; uniform float uMistLight; uniform float uMistDark;
      uniform vec3 uPools[6]; uniform vec4 uHeart; uniform vec3 uHeartCol; uniform float uPoolK;
      varying vec3 vWp; varying float vHold;
      ${LIGHTS_GLSL}
      ${NOISE_GLSL}
      void main() {
        vec2 p = vWp.xz;
        float dens = uMistBase;
        for (int i = 0; i < 6; i++) {
          if (uPools[i].z <= 0.0) continue;
          dens += uMistPool * smoothstep(uPools[i].z, uPools[i].z * 0.3, distance(p, uPools[i].xy));
        }
        // Banks of mist that creep, two ways at once.
        float n = 0.65 * airNoise(p * 0.75 + vec2(uTime * 0.05, uTime * 0.021)) + 0.35 * airNoise(p * 1.9 - vec2(uTime * 0.034, -uTime * 0.047));
        float m = dens * smoothstep(0.38, 0.9, n);
        vec3 lit = airLight(vWp + vec3(0.0, 0.12, 0.0));
        // (Softened where the light is strong, so the mist by the lantern is a haze and not a glare.)
        float lum = dot(lit, vec3(0.3, 0.5, 0.2));
        vec3 col = uMist * ((lum / (1.0 + 0.7 * lum)) * uMistLight + uMistDark) * m;
        // Where the shaft meets the floor, a patch of the day.
        col += uShaftCol * shaftAt(vWp) * uPoolK * (0.85 + 0.15 * n);
        // The heart's beat: a ring of its light running out over the floor, fading as it goes.
        if (uHeart.z > 0.0) {
          float hd = distance(p, uHeart.xy);
          float ring = exp(-pow((hd - uHeart.w) * 2.2, 2.0));
          float near = smoothstep(${HEART.reach.toFixed(1)}, 0.0, hd);
          col += uHeartCol * (ring * 0.3 + uHeart.z * 0.12 * smoothstep(2.8, 0.0, hd)) * near * (0.45 + 0.55 * n);
        }
        gl_FragColor = vec4(col * vHold * vHold, 1.0);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
  const floor = new THREE.Mesh(floorSheet([], () => true), floorMat);
  floor.frustumCulled = false;
  floor.renderOrder = 3;
  floor.visible = false;
  scene.add(floor);

  // The shaft: an open tube from the roof to the floor, brightest down its middle as seen, dust running down it.
  const shaftMat = new THREE.ShaderMaterial({
    uniforms: shared,
    vertexShader: `
      varying vec3 vWp; varying vec3 vN; varying float vAlong;
      void main() {
        vAlong = position.y + 0.5;
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWp = w.xyz;
        vN = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: `
      uniform float uTime; uniform vec3 uShaftCol;
      varying vec3 vWp; varying vec3 vN; varying float vAlong;
      ${NOISE_GLSL}
      void main() {
        vec3 v = normalize(cameraPosition - vWp);
        float face = abs(dot(normalize(vN), v));
        float core = pow(face, 2.2);
        // (vAlong: 1 at the roof, 0 at the floor.) It comes out of the dark above and is strongest near the floor.
        float along = smoothstep(1.0, 0.55, vAlong) * (0.55 + 0.45 * smoothstep(0.6, 0.0, vAlong));
        float streak = 0.7 + 0.3 * airNoise(vec2(atan(vN.z, vN.x) * 3.0, vAlong * 4.0 + uTime * 0.12));
        gl_FragColor = vec4(uShaftCol * core * along * streak, 1.0);
      }`,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 1, 1, 20, 1, true), shaftMat);
  shaft.frustumCulled = false;
  shaft.renderOrder = 3;
  shaft.visible = false;
  scene.add(shaft);

  let set = null;
  let scale = 1;
  /** What the floor's sheet was last cut from: the place's cells, and how many of them were known and were floor. */
  let sheetOf = null;
  let sheetKnown = -1;
  let kept = null;
  /** The court's floor point and the sky outside, while a ruin's court is seen; else null. */
  let court = null;
  /** The heart chamber to beat, while it is seen and unopened. */
  let heart = null;
  /** @type {THREE.PointLight[]} */
  let lights = [];

  /** Fewer motes at a lower quality (core/quality.js `rainScale`). */
  function setScale(k) {
    scale = Math.max(0.2, Math.min(1, k ?? 1));
    kept = null;
  }

  function hide() {
    motes.visible = false;
    floor.visible = false;
    shaft.visible = false;
    set = null;
    court = null;
    heart = null;
    kept = null;
  }

  /**
   * On a full repaint: the air for the frame's inside (`frame.interiorScene`), or none. `lightList` is
   * the lantern and the pool of local lights (glFigures.js `lights`), read again each `tick`.
   */
  function fill(frame, lightList, pixelRatio = 1) {
    const sceneIn = frame.interiorScene;
    const layout = sceneIn?.layout;
    if (!layout || !frame.inside) { hide(); return; }
    const kind = layout.kind === 'ruin' ? 'ruin' : 'cave';
    set = AIR_SETS[kind];
    lights = lightList;
    const view = frame.view;
    const seen = seenOf(frame.fog);
    const groundY = (h) => view.heightAt(h) / BASE_HEX_SIZE;
    moteU.uUnitPx.value = BASE_HEX_SIZE * view.zoom * pixelRatio;
    moteU.uMote.value.set(...set.mote);
    moteU.uMoteTake.value = set.moteTake;
    moteU.uGlow.value = set.glow;
    moteU.uRise.value = set.rise;
    moteU.uSize.value = set.size;
    floorU.uMist.value.set(...set.mist);
    floorU.uMistBase.value = set.mistBase;
    floorU.uMistPool.value = set.mistPool;
    floorU.uMistLight.value = set.mistLight;
    floorU.uMistDark.value = set.mistDark;

    const floorHexes = layout.floor.filter(seen);
    const floorY = floorHexes.length ? groundY(floorHexes[0]) : 0;
    const chambers = sceneIn.chambers ?? [];
    const sky = sceneIn.sky ?? 'clear';
    court = kind === 'ruin' && layout.court && seen(layout.court) ? { ...hexWorld(layout.court), y: groundY(layout.court), sky } : null;
    const h = chambers.find((c) => c.heart && !c.opened && !c.warded && seen(c.at));
    heart = h ? { ...hexWorld(h.at), col: h.tell === 'crystal' || (!h.tell && kind === 'cave') ? [0.46, 0.9, 0.86] : [0.95, 0.78, 0.42] } : null;

    // The floor's sheet covers what is known of the place (the rock and walls over it hide what is not floor).
    const known = layout.cells.filter(seen);
    const sign = known.length * 1000 + floorHexes.length;
    if (sheetOf !== layout.cells || sheetKnown !== sign) {
      sheetOf = layout.cells; sheetKnown = sign;
      floor.geometry.dispose();
      floor.geometry = floorSheet(known, (h) => layout.has(h) && seen(h), kind === 'cave' ? (h) => layout.has(h) && !layout.isWalkable(h) : undefined);
    }
    floor.position.set(0, floorY + (kind === 'cave' ? 0.05 : 0.03), 0);
    floor.visible = floorHexes.length > 0;
    const pools = floorU.uPools.value;
    const lit = chambers.filter((c) => seen(c.at)).slice(0, pools.length);
    for (let i = 0; i < pools.length; i++) {
      const c = lit[i];
      if (c) { const w = hexWorld(c.at); pools[i].set(w.x, w.z, c.hexes?.length > 7 ? 3.6 : 2.6); } else pools[i].set(0, 0, 0);
    }

    // The motes only change as more of the floor is seen (each hex's are always where its hash puts them).
    const key = `${kind}|${floorHexes.length}|${court ? 1 : 0}|${scale}|${layout.radius}|${floorY.toFixed(3)}`;
    if (!kept || kept.layout !== layout || kept.key !== key) {
      kept = { layout, key };
      const perHex = Math.max(1, Math.round(set.perHex * scale));
      let n = 0;
      const put = (x, y, z, seed, band) => {
        motePos[n * 3] = x; motePos[n * 3 + 1] = y; motePos[n * 3 + 2] = z;
        moteSeed[n * 4] = seed;
        moteSeed[n * 4 + 1] = 0.5 + hashCoords(Math.floor(seed * 1e6), n, 901);
        moteSeed[n * 4 + 2] = 0.6 + 0.8 * hashCoords(n, Math.floor(seed * 1e6), 902);
        moteSeed[n * 4 + 3] = band;
        n++;
      };
      for (const fh of floorHexes) {
        const c = hexWorld(fh);
        const y = groundY(fh);
        for (let i = 0; i < perHex && n < MAX_MOTES; i++) {
          const a = hashCoords(fh.q * 7 + i, fh.r, 911) * Math.PI * 2;
          const r = Math.sqrt(hashCoords(fh.q, fh.r * 7 + i, 912)) * 0.85;
          put(c.x + Math.cos(a) * r, y + 0.02, c.z + Math.sin(a) * r, hashCoords(fh.q + i, fh.r - i, 913), set.band * (0.55 + 0.45 * hashCoords(i, fh.q, fh.r)));
        }
      }
      if (court) {
        // Dust hung in the shaft, from the floor most of the way up it (placed about its foot; `tick` leans the shaft, not them).
        const shaftMotes = Math.round(SHAFT_MOTES * scale);
        for (let i = 0; i < shaftMotes; i++) {
          const a = hashCoords(i, 3, 921) * Math.PI * 2;
          const r = Math.sqrt(hashCoords(i, 5, 922)) * SHAFT.radius * 0.9;
          put(court.x + Math.cos(a) * r, court.y + 0.02, court.z + Math.sin(a) * r, hashCoords(i, 7, 923), 2.2);
        }
      }
      moteGeo.attributes.position.needsUpdate = true;
      moteGeo.attributes.aSeed.needsUpdate = true;
      moteGeo.setDrawRange(0, n);
    }
    motes.visible = true;
    shaft.visible = !!court;
  }

  const tmp = new THREE.Vector3();
  /**
   * Each frame, at time `t` (0 with reduced motion): the lights' places and strength as they are now (so the
   * air flickers and beats with them), the shaft placed and coloured by the day's light (`day`: dayLight.js)
   * and the weather outside.
   */
  function tick(t, day) {
    if (!set) return;
    for (let i = 0; i < AIR_LIGHTS; i++) {
      const l = lights[i];
      if (l && l.intensity > 0) {
        shared.uLPos.value[i].copy(l.position);
        shared.uLCol.value[i].set(l.color.r, l.color.g, l.color.b).multiplyScalar(l.intensity);
        shared.uLRange.value[i] = l.distance * 0.9;
      } else shared.uLRange.value[i] = 0;
    }
    if (heart && motion) {
      const beat = heartBeat(t);
      const p = ((t / HEART.period) % 1 + 1) % 1;
      floorU.uHeart.value.set(heart.x, heart.z, Math.max(0.001, beat), p * HEART.period * HEART.wave);
      floorU.uHeartCol.value.set(...heart.col).multiplyScalar((1 - p) ** 1.5);
    } else floorU.uHeart.value.set(0, 0, 0, 0);

    if (court && day) {
      const w = SHAFT.weather[court.sky] ?? SHAFT.weather.clear;
      // Where the light comes from: the sun (or the moon), leaning no more than maxLean.
      tmp.set(day.from[0], Math.max(0.2, day.from[1]), day.from[2]);
      const lean = Math.hypot(tmp.x, tmp.z) / tmp.y;
      if (lean > SHAFT.maxLean) { tmp.x *= SHAFT.maxLean / lean; tmp.z *= SHAFT.maxLean / lean; }
      tmp.normalize();
      const len = SHAFT.height / tmp.y;
      const top = shared.uShaftTop.value.set(court.x, court.y, court.z).addScaledVector(tmp, len);
      shared.uShaftDir.value.copy(tmp).negate();
      const radius = SHAFT.radius * (w.wide ?? 1);
      shared.uShaftSize.value.set(len, radius);
      moteU.uLean.value.set(tmp.x / tmp.y, tmp.z / tmp.y);
      // The day's colour and strength: by night a thin moonbeam.
      const strength = w.k * Math.min(1, 0.25 + 0.75 * day.power / 1.85);
      const red = court.sky === 'wakestorm' && motion ? 0.85 + 0.15 * Math.sin(t * 0.8) : 1;
      const col = [0, 1, 2].map((c) => ((day.sun[c] / 255) * (1 - w.mix) + w.tint[c] * w.mix) * strength * SHAFT.beam * red);
      shared.uShaftCol.value.set(col[0], col[1], col[2]);
      // The tube: its middle half-way down, standing along the light, widening towards the floor.
      shaft.position.copy(top).addScaledVector(tmp, -len / 2);
      shaft.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tmp);
      shaft.scale.set(radius, len, radius);
    } else shared.uShaftSize.value.set(0, 1);
  }

  return { fill, tick, setScale, hide, get set() { return set; } };
}
