/**
 * The open land's air, by the country the wanderer stands in (countryLook.js
 * `air` and `light`), drawn in glTerrain.js's WebGL scene. A look only.
 *
 * - **Things adrift:** leaves, snow, ash and sparks, spores, fireflies, the
 *   marsh's pale lights, streaks of wind. One cloud of points that goes with
 *   the eye: each has its place in a box that repeats over the whole land, so
 *   none is ever placed by hand, the number is the same however far the map
 *   is panned, and nothing about the ground can be told from them. Crossing
 *   a border, the old country's fade out as the new one's fade in.
 * - **Mist:** one sheet low over the ground; hills, trees and the wanderer
 *   stand out of it.
 * - **Haze:** the far land paling into the country's own distance, and where
 *   it has them, slant bars of the sun. Over the scene, under the weather
 *   (glWeather.js) and the map's marks.
 *
 * Mist and haze take their colours and strength from the light, which
 * glTerrain.js eases from one country to the next. Colours are written as
 * they should reach the screen. A storm blows everything along faster and
 * hides the sun's bars. With reduced motion all of it hangs still, and the
 * wind's streaks are not drawn. A lower quality has fewer points, and the
 * lowest no mist.
 */
import * as THREE from '../vendor/three.module.min.js';
import { hashCoords } from '../core/hash.js';
import { BASE_HEX_SIZE } from './camera.js';
import { COUNTRY_LOOKS } from './countryLook.js';

/** The most points of one country's at once, before its own `count` and the quality's scale. */
const MAX_ADRIFT = 640;
/** The sizes the repeating box comes in (hex sizes): the least that covers the view is used. */
const BOXES = [12, 18, 27, 40, 60];
/** Seconds for one country's air to give way to the next's. */
const FADE_SECONDS = 2.5;
/** How high over the plain (hex sizes) the mist lies: terrainHeight of grassland, and a little. */
const MIST_AT = 0.4;
const SHAPES = { dot: 0, glow: 1, flake: 2, leaf: 3, streak: 4 };

const KIND_UNIFORMS = ['Col', 'Col2', 'Look', 'Move', 'Way'];

/** The repeating box for a view that shows `across` hex sizes. */
export const boxFor = (across) => BOXES.find((b) => b >= across) ?? BOXES[BOXES.length - 1];

const ADRIFT_VERT = `
  uniform float uClock; uniform float uTime; uniform vec2 uEye; uniform float uBox; uniform float uUnitPx; uniform float uFade;
  uniform float uNight; uniform float uDay; uniform float uStorm; uniform float uStill; uniform float uShare;
  // For each of the two kinds: its colours; size, shape, glow, twinkle; rise, band, swirl; its drift, and how bright by day and by night.
  ${[0, 1].map((k) => `uniform vec3 uCol_${k}; uniform vec3 uCol2_${k}; uniform vec4 uLook_${k}; uniform vec3 uMove_${k}; uniform vec4 uWay_${k};`).join('\n  ')}
  attribute vec4 aSeed;
  varying vec4 vCol; varying float vGlow; varying float vShape; varying vec2 vTurn;
  void main() {
    float k = step(uShare, aSeed.w);
    vec4 look = mix(uLook_0, uLook_1, k);
    vec3 move = mix(uMove_0, uMove_1, k);
    vec4 way = mix(uWay_0, uWay_1, k);
    float own = fract(aSeed.w * 37.7);
    float ph = own * 6.2832;
    float pace = 0.7 + 0.6 * fract(aSeed.w * 91.3);
    vec2 at = position.xz * uBox + way.xy * pace * uClock;
    at += move.z * vec2(sin(uClock * 0.7 * pace + ph), cos(uClock * 0.53 * pace + ph * 1.7));
    at = mod(at - uEye + uBox * 0.5, uBox) - uBox * 0.5 + uEye;
    float h = fract(position.y + move.x * pace * uClock / move.y);
    vec4 mv = viewMatrix * vec4(at.x, 0.3 + h * move.y, at.y, 1.0);
    gl_Position = projectionMatrix * mv;
    float bright = mix(way.z, way.w, uNight) * uFade * smoothstep(0.0, 0.12, h) * smoothstep(1.0, 0.82, h);
    // A twinkle: some of the time it is out altogether.
    bright *= mix(1.0, smoothstep(-0.25, 0.9, sin(uTime * (0.6 + own) + ph * 3.0)), look.w);
    float streak = step(3.5, look.y);
    bright *= 1.0 - streak * uStill;
    float px = look.x * (0.65 + 0.7 * fract(aSeed.w * 53.1)) * uUnitPx / gl_Position.w;
    vCol = vec4(mix(mix(uCol_0, uCol2_0, step(0.5, own)), mix(uCol_1, uCol2_1, step(0.5, own)), k), bright);
    vGlow = look.z; vShape = look.y;
    vTurn = vec2(cos(uClock * (0.8 + own) + ph), cos(uClock * 1.7 * pace + ph * 2.0));
    gl_PointSize = bright < 0.01 ? 0.0 : clamp(px, 1.5, 220.0);
  }`;

const ADRIFT_FRAG = `
  varying vec4 vCol; varying float vGlow; varying float vShape; varying vec2 vTurn;
  void main() {
    vec2 d = gl_PointCoord - 0.5;
    float a;
    if (vShape < 0.5) a = exp(-dot(d, d) * 18.0) * 1.15 - 0.013;
    else if (vShape < 1.5) { float r = dot(d, d); a = 1.2 * exp(-r * 260.0) + 0.55 * exp(-r * 17.0) - 0.008; }
    else if (vShape < 2.5) a = smoothstep(0.5, 0.3, length(d));
    else if (vShape < 3.5) {
      // A leaf, turning over as it comes down: an ellipse seen more or less edge on.
      float c = vTurn.x, s = sqrt(max(0.0, 1.0 - c * c));
      vec2 q = vec2(c * d.x + s * d.y, c * d.y - s * d.x);
      q.y /= 0.2 + 0.36 * abs(vTurn.y);
      a = smoothstep(0.5, 0.4, length(q));
    } else {
      // A streak of wind: a hair, bright in its middle.
      a = smoothstep(0.012, 0.0, abs(d.y + 0.05 * sin(d.x * 5.0 + vTurn.x * 3.0))) * smoothstep(0.5, 0.0, abs(d.x));
    }
    a *= vCol.a;
    if (a <= 0.004) discard;
    vec3 c = vCol.rgb * (vShape > 2.5 && vShape < 3.5 ? 0.62 + 0.38 * abs(vTurn.y) : 1.0);
    // (Premultiplied: what glows is only added to what is behind it, what does not covers it.)
    gl_FragColor = vec4(c * a, a * (1.0 - vGlow));
  }`;

const NOISE = `
  float ah(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float an(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(ah(i), ah(i + vec2(1.0, 0.0)), f.x), mix(ah(i + vec2(0.0, 1.0)), ah(i + vec2(1.0, 1.0)), f.x), f.y); }`;

/**
 * @param {THREE.Scene} scene
 * @param {object} U glTerrain.js's shared uniforms (uTime, uNight, uDay, uStorm)
 * @param {{ motion?: boolean }} [opts]
 */
export function createCountryAir(scene, U, { motion = true } = {}) {
  const over = { transparent: true, depthWrite: false, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation };
  const shared = {
    uTime: U.uTime, uNight: U.uNight, uDay: U.uDay, uStorm: U.uStorm,
    uClock: { value: 0 },
    uEye: { value: new THREE.Vector2() },
    uBox: { value: BOXES[0] },
    uUnitPx: { value: 60 },
    uStill: { value: motion ? 0 : 1 },
  };
  const seeds = new Float32Array(MAX_ADRIFT * 3);
  const more = new Float32Array(MAX_ADRIFT * 4);
  for (let i = 0; i < MAX_ADRIFT; i++) {
    for (let k = 0; k < 3; k++) seeds[i * 3 + k] = hashCoords(i, k, 771);
    more[i * 4 + 3] = hashCoords(i, 3, 772);
  }

  /** One country's cloud; two of them, so one can go as the next comes. */
  function cloud() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(seeds, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(more, 4));
    geo.setDrawRange(0, 0);
    const own = { uFade: { value: 0 }, uShare: { value: 1 } };
    for (const k of [0, 1]) for (const n of KIND_UNIFORMS) own[`u${n}_${k}`] = { value: n === 'Look' || n === 'Way' ? new THREE.Vector4() : new THREE.Vector3() };
    const points = new THREE.Points(geo, new THREE.ShaderMaterial({ uniforms: { ...shared, ...own }, vertexShader: ADRIFT_VERT, fragmentShader: ADRIFT_FRAG, ...over }));
    points.frustumCulled = false;
    points.renderOrder = 6;
    points.visible = false;
    scene.add(points);
    return { id: null, fade: 0, points, geo, own };
  }
  let coming = cloud();
  let going = cloud();

  function dress(c, id) {
    c.id = id;
    const look = COUNTRY_LOOKS[id];
    c.own.uShare.value = look.air[0].share;
    look.air.forEach((s, k) => {
      c.own[`uCol_${k}`].value.set(...s.colour).multiplyScalar(1 / 255);
      c.own[`uCol2_${k}`].value.set(...(s.colour2 ?? s.colour)).multiplyScalar(1 / 255);
      c.own[`uLook_${k}`].value.set(s.size, SHAPES[s.shape], s.glow, s.twinkle);
      c.own[`uMove_${k}`].value.set(s.rise, s.band, s.swirl);
      c.own[`uWay_${k}`].value.set(s.drift[0], s.drift[1], s.day, s.night);
    });
  }

  // The mist: a sheet over the plain, cut by whatever stands higher.
  const mistU = { uTime: shared.uTime, uClock: shared.uClock, uMist: { value: new THREE.Vector3() }, uMistK: { value: 0 }, uNight: U.uNight };
  const mist = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: mistU,
    vertexShader: 'varying vec2 vP; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `
      uniform float uClock; uniform vec3 uMist; uniform float uMistK; uniform float uNight;
      varying vec2 vP;
      ${NOISE}
      void main() {
        vec2 p = vP * vec2(0.3, 0.46);
        float n = 0.6 * an(p + vec2(uClock * 0.045, uClock * 0.012)) + 0.4 * an(p * 2.3 - vec2(uClock * 0.03, -uClock * 0.02));
        float a = smoothstep(0.34, 0.8, n) * uMistK * (1.0 - 0.45 * uNight);
        gl_FragColor = vec4(uMist * (1.0 - 0.5 * uNight) * a, a);
      }`,
    ...over,
  }));
  mist.frustumCulled = false;
  mist.renderOrder = 5;
  mist.visible = false;
  scene.add(mist);

  // The haze over the far land and the bars of the sun: the whole screen, over the scene.
  const hazeU = {
    uTime: shared.uTime, uNight: U.uNight, uDay: U.uDay, uStorm: U.uStorm,
    uHaze: { value: new THREE.Vector3() }, uHazeK: { value: 0 }, uRay: { value: new THREE.Vector3() }, uRayK: { value: 0 }, uWide: { value: 1 },
  };
  const haze = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: hazeU,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `
      uniform float uTime; uniform float uNight; uniform float uDay; uniform float uStorm;
      uniform vec3 uHaze; uniform float uHazeK; uniform vec3 uRay; uniform float uRayK; uniform float uWide;
      varying vec2 vUv;
      ${NOISE}
      void main() {
        float far = smoothstep(0.35, 1.05, vUv.y);
        float a = uHazeK * (far * far + 0.1) * (1.0 - 0.55 * uNight);
        vec3 c = uHaze * (1.0 - 0.6 * uNight) * a;
        // Bars of light from the upper left, each coming and going slowly.
        float along = vUv.x * uWide * 0.82 + vUv.y * 0.57;
        float bars = smoothstep(0.42, 0.85, 0.65 * an(vec2(along * 3.2, uTime * 0.05)) + 0.35 * an(vec2(along * 9.0, uTime * 0.07 + 5.0)));
        float ray = uRayK * bars * smoothstep(0.1, 1.0, vUv.y) * smoothstep(1.25, 0.1, vUv.x) * uDay * (1.0 - uNight) * (1.0 - uStorm);
        gl_FragColor = vec4(c + uRay * ray, a);
      }`,
    depthTest: false,
    ...over,
  }));
  haze.frustumCulled = false;
  haze.renderOrder = 8;
  haze.visible = false;
  scene.add(haze);

  let scale = 1;
  let misty = true;
  let on = false;
  let last = null;

  /** Fewer points at a lower quality (core/quality.js `rainScale`), and `sheets`: whether the mist is drawn. */
  function setScale(k, sheets = true) {
    scale = Math.max(0.2, Math.min(1, k ?? 1));
    misty = sheets;
  }

  /** On a full repaint: the country the wanderer stands in (null: none, or inside), and how the land is seen. */
  function fill(id, { view, width, height }, pixelRatio = 1) {
    on = id !== null;
    if (!on) { coming.id = null; coming.fade = 0; going.fade = 0; return; }
    const unit = BASE_HEX_SIZE * view.zoom;
    shared.uEye.value.set(view.cam.x / BASE_HEX_SIZE, view.cam.y / BASE_HEX_SIZE);
    shared.uUnitPx.value = unit * pixelRatio;
    shared.uBox.value = boxFor(Math.max(width, height * 1.5) / unit * 1.15);
    hazeU.uWide.value = width / Math.max(1, height);
    mist.position.set(shared.uEye.value.x, MIST_AT, shared.uEye.value.y);
    mist.scale.setScalar(shared.uBox.value * 2.4);
    if (coming.id === id) return;
    if (going.id === id) [coming, going] = [going, coming];
    else {
      const first = coming.id === null;
      if (!first) [coming, going] = [going, coming];
      dress(coming, id);
      coming.fade = first || !motion ? 1 : 0;
      if (!motion) going.fade = 0;
    }
  }

  /** Each frame at time `t` (seconds), with the light as it now stands (countryLook.js `light`, eased), or null. */
  function tick(t, light) {
    const dt = last === null || !motion ? 0 : Math.min(0.25, Math.max(0, t - last));
    last = t;
    shared.uClock.value += dt * (1 + 1.6 * U.uStorm.value);
    const step = dt / FADE_SECONDS;
    coming.fade = Math.min(1, coming.fade + step);
    going.fade = Math.max(0, going.fade - step);
    for (const c of [coming, going]) {
      c.points.visible = on && c.id !== null && c.fade > 0;
      if (!c.points.visible) continue;
      c.own.uFade.value = c.fade;
      c.geo.setDrawRange(0, Math.round(MAX_ADRIFT * COUNTRY_LOOKS[c.id].count * scale));
    }
    haze.visible = on && !!light;
    mist.visible = haze.visible && misty && light.mistK > 0.005;
    if (!haze.visible) return;
    const set = (u, c) => u.value.set(c[0] / 255, c[1] / 255, c[2] / 255);
    set(mistU.uMist, light.mist); mistU.uMistK.value = light.mistK;
    set(hazeU.uHaze, light.haze); hazeU.uHazeK.value = light.hazeK;
    set(hazeU.uRay, light.ray); hazeU.uRayK.value = light.rayK;
  }

  return { fill, tick, setScale };
}
