/**
 * What moves in the air about a landmark (landmarkSites.js `air`): smoke,
 * sparks, falling leaves, fireflies, mist, moths, and the pools of light that
 * hang round a glow. glFigures.js makes one of these and fills it with the
 * figures of each repaint.
 *
 * All of it is one instanced mesh of upright squares that face the viewer,
 * drawn over the land and the figures in one call. Each is one mote whose
 * life comes round again: where it starts, where it goes and when are hashed
 * from its landmark's place and its number, so nothing is kept between
 * frames and the shader does the moving. With nothing allowed to move the
 * time is 0: the smoke hangs where it is, and the sparks are still.
 *
 * Colours are as they reach the screen (no tone mapping). Light is added to
 * the picture and smoke laid over it in the same draw, by alpha already
 * multiplied in. Smoke and mist darken by night; light is dimmer by day
 * (an emitter's `night`). A landmark under fog (its figure's `veil`) keeps
 * its light but loses most of its mist.
 */
import * as THREE from '../vendor/three.module.min.js';
import { hashCoords } from '../core/hash.js';
import { LANDMARKS } from './landmarkSites.js';

const SHAPES = Object.freeze({ puff: 0, spark: 1, leaf: 2, moth: 3, halo: 4 });
/** At most this many motes at once: two or three landmarks' worth. */
export const MAX_MOTES = 420;
/** Numbers for each mote, by attribute. */
const SIZES = Object.freeze({ aFrom: 3, aGo: 3, aTint: 4, aLife: 4, aHow: 4 });

/**
 * The motes of `figures`' landmarks, as the mesh's attributes: how many, written into `out` (one array for each of SIZES).
 *  - `aFrom`: where it starts; `aGo`: how far it goes in a life;
 *  - `aTint`: its colour (0…1) and how strong it is;
 *  - `aLife`: where in its life it is at time 0, lives a second, its size, and how much it grows;
 *  - `aHow`: its shape, how far it gives off light (1) or covers (0), how far it sways, and how much of it is left by day.
 * Pure, so it can be tested without WebGL.
 */
export function moteAttributes(figures, out) {
  let n = 0;
  for (const f of figures) {
    const mark = LANDMARKS[f.key];
    if (!mark || !(f.lit > 0)) continue;
    const k = f.scale ?? 1;
    const c = Math.cos(f.turn); const s = Math.sin(f.turn);
    const q = Math.round(f.x * 64); const r = Math.round(f.z * 64);
    // (The way the model is turned, as Pool.add turns it.)
    const turned = (x, z) => [(c * x + s * z) * k, (c * z - s * x) * k];
    mark.air.forEach((e, which) => {
      const covers = 1 - e.shine;
      // Under fog the mist is lost in it; a glow still shows.
      const strength = e.alpha * Math.min(1, f.lit) * (1 - (f.veil ?? 0) * (covers > 0.5 ? 0.75 : 0.3));
      for (let i = 0; i < e.n && n < MAX_MOTES; i++, n++) {
        const u = (salt) => hashCoords(q + i, r + which * 31, 700 + salt);
        const w = (salt) => u(salt) * 2 - 1;
        const [x, z] = turned(e.at[0] + w(1) * e.over[0], e.at[2] + w(3) * e.over[2]);
        const [gx, gz] = turned(e.go[0] * (0.7 + 0.6 * u(4)), e.go[2] * (0.7 + 0.6 * u(5)));
        out.aFrom.set([f.x + x, f.y + (e.at[1] + w(2) * e.over[1]) * k, f.z + z], n * 3);
        out.aGo.set([gx, e.go[1] * (0.75 + 0.5 * u(6)) * k, gz], n * 3);
        out.aTint.set([e.colour[0] / 255, e.colour[1] / 255, e.colour[2] / 255, strength * (e.shape === 'halo' ? 1 : 0.65 + 0.35 * u(7))], n * 4);
        out.aLife.set([u(8), 1 / (e.life * (0.8 + 0.4 * u(9))), e.size * (e.shape === 'halo' ? 1 : 0.75 + 0.5 * u(10)) * k, e.grow], n * 4);
        out.aHow.set([SHAPES[e.shape], e.shine, e.sway * k, e.night], n * 4);
      }
    });
  }
  return n;
}

/**
 * @param {THREE.Scene} scene
 * @param {object} uniforms glTerrain.js's shared uniforms (uTime, uWind, uStorm, uNight)
 */
export function createLandmarkAir(scene, uniforms) {
  const data = Object.fromEntries(Object.entries(SIZES).map(([name, per]) => [name, new Float32Array(MAX_MOTES * per)]));
  let mesh = null;

  /** Made the first time a landmark is drawn: most of a journey has none in sight. */
  function make() {
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    for (const [name, per] of Object.entries(SIZES)) geo.setAttribute(name, new THREE.InstancedBufferAttribute(data[name], per).setUsage(THREE.DynamicDrawUsage));
    const mat = new THREE.ShaderMaterial({
      uniforms: { uTime: uniforms.uTime, uWind: uniforms.uWind, uStorm: uniforms.uStorm, uNight: uniforms.uNight },
      vertexShader: `
        uniform float uTime; uniform float uWind; uniform float uStorm; uniform float uNight;
        attribute vec3 aFrom; attribute vec3 aGo; attribute vec4 aTint; attribute vec4 aLife; attribute vec4 aHow;
        varying vec2 vAt; varying vec3 vCol; varying vec2 vOn; varying vec2 vKind;
        void main() {
          float shape = aHow.x;
          float ph = aLife.x * 6.2832;
          float turn = aLife.x + uTime * aLife.y;
          float p = shape > 3.5 ? 0.0 : fract(turn);
          // (Each life starts a little elsewhere, so a spark is not seen to come round.)
          float n = shape > 3.5 ? 0.0 : floor(turn);
          vec3 w = aFrom + aGo * p + vec3(uStorm * 0.5 * p * length(aGo), 0.0, 0.0);
          w += aHow.z * vec3(sin(uTime * 0.83 + ph + n * 2.4) + 0.4 * sin(uTime * 2.1 + ph * 3.0), 0.5 * sin(uTime * 1.07 + ph * 2.0), cos(uTime * 0.71 + ph * 1.6 + n)) * (shape > 0.5 ? 1.0 : p);
          float size = aLife.z * (1.0 + aLife.w * p);
          // It comes and it goes.
          float on = shape > 3.5 ? 1.0 : smoothstep(0.0, 0.14, p) * smoothstep(1.0, shape < 0.5 ? 0.35 : 0.7, p);
          vec2 at = position.xy;
          if (shape > 3.5) on *= 1.0 + 0.1 * uWind * sin(uTime * 1.1 + ph) + 0.05 * uWind * sin(uTime * 3.7 + ph);
          else if (shape > 2.5) at.x *= 0.25 + 0.75 * abs(sin(uTime * 9.0 + ph * 5.0));
          else if (shape > 1.5) { float a = uTime * 2.2 + ph * 4.0; at = vec2(at.x * cos(a) - at.y * sin(a), (at.x * sin(a) + at.y * cos(a)) * (0.35 + 0.65 * abs(sin(a * 0.7)))); }
          else if (shape > 0.5) on *= 0.6 + 0.4 * sin(uTime * (2.0 + 3.0 * aLife.x) + ph * 7.0);
          // Across the screen, along the ground; and up.
          mat4 view = projectionMatrix * viewMatrix;
          vec3 across = normalize(vec3(view[0][0], 0.0, view[2][0]));
          gl_Position = view * vec4(w + across * at.x * size + vec3(0.0, at.y * size, 0.0), 1.0);
          vAt = position.xy;
          vKind = vec2(shape, ph);
          // Smoke is lit by the sky, so it is darker by night; what gives off light pales by day.
          vCol = aTint.rgb * mix(1.0, 0.42, uNight * (1.0 - aHow.y));
          vOn = vec2(on * aTint.a * mix(aHow.w, 1.0, uNight), aHow.y);
        }`,
      fragmentShader: `
        varying vec2 vAt; varying vec3 vCol; varying vec2 vOn; varying vec2 vKind;
        float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float n2(vec2 p) { vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), f.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + vec2(1.0, 1.0)), f.x), f.y); }
        void main() {
          float r = length(vAt);
          float a;
          if (vKind.x > 3.5) { a = max(0.0, 1.0 - r); a *= a; }
          else if (vKind.x > 2.5) a = smoothstep(0.1, 0.0, abs(vAt.y - 0.35 * abs(vAt.x)) - 0.42 * (1.0 - abs(vAt.x)) - 0.02) * step(abs(vAt.x), 1.0);
          else if (vKind.x > 1.5) a = smoothstep(0.9, 0.75, abs(vAt.x) + abs(vAt.y) * 1.8);
          else if (vKind.x > 0.5) { a = exp(-r * r * 5.0) + exp(-r * r * 40.0); a *= smoothstep(1.0, 0.8, r); }
          else a = smoothstep(1.0, 0.15, r + 0.55 * (n2(vAt * 2.3 + vKind.y * 9.0) - 0.4));
          a = min(1.0, a * vOn.x);
          if (a < 0.004) discard;
          gl_FragColor = vec4(vCol * a, a * (1.0 - vOn.y));
        }`,
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      toneMapped: false,
    });
    mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = 5; // (over the figures)
    scene.add(mesh);
  }

  /** What was last put in the mesh: the landmarks drawn, and how. */
  let kept = '';
  /** The motes of the landmarks among `figures`, until the next fill. */
  function fill(figures) {
    const marks = figures.filter((f) => LANDMARKS[f.key]);
    const key = marks.map((f) => [f.key, f.x, f.y, f.z, f.turn, f.lit, f.veil, f.scale ?? 1].join()).join(';');
    if (key === kept) return;
    kept = key;
    if (!marks.length) { if (mesh) mesh.visible = false; return; }
    if (!mesh) make();
    const n = moteAttributes(marks, data);
    for (const name of Object.keys(SIZES)) mesh.geometry.attributes[name].needsUpdate = true;
    mesh.geometry.instanceCount = n;
    mesh.visible = n > 0;
  }

  return { fill };
}
