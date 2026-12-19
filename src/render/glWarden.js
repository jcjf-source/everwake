/**
 * The fight at the cliff stair in WebGL (glTerrain.js makes one of these the first time a frame has a `stage`,
 * and gives it the sky, the scene and the lights; wardenModels.js: what stands there; wardenStage.js: what it is to look like).
 *
 * - `WARDEN_SKIN`: what the warden's own material adds: its mail split with a light inside, the mark it wears
 *   (stone dust, thorn's moss, iron's heat), its own rune stones and its shield left out once the stage has them.
 * - The sky: ridges standing in mist, drawn in one quad; the far edge follows the floor's on any screen.
 * - The ward: a sheet between the posts, and a pane before the warden while it holds block.
 * - The seals: three set in the left post, and three stones that circle its head; the one it wears comes round to
 *   the front and burns, the others go dim, a cracked one is in two halves.
 * - What drifts in the air, and what falls from the warden (dust, sparks): two small sets of points, moved in the shader.
 *
 * `fill` takes the stage at a repaint; `tick` eases what is shown towards it, each frame. The first fill of a fight
 * (`fresh`), and every one where nothing may move, is taken at once: a fight opened again is as it was left.
 */
import * as THREE from '../vendor/three.module.min.js';
import { colour } from './glKit.js';
import { BASE_HEX_SIZE } from './camera.js';
import { project } from './tiltView.js';
import { buildModel, MODEL_SCALE } from './figureModels.js';
import { GATE, LOOKS, mixLook, riseAt, SEALS, toWorld, WARDEN_AT } from './wardenStage.js';
import { POST, SEATS, sealHalf, sealMark, shedShield, stairCliff, stairGround, stairPosts, wardenBriar } from './wardenModels.js';

const NOISE3 = `
  float wHash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
  float wNoise(vec3 p) { vec3 i = floor(p); vec3 f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(wHash(i), wHash(i + vec3(1,0,0)), f.x), mix(wHash(i + vec3(0,1,0)), wHash(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(wHash(i + vec3(0,0,1)), wHash(i + vec3(1,0,1)), f.x), mix(wHash(i + vec3(0,1,1)), wHash(i + vec3(1,1,1)), f.x), f.y), f.z); }`;

const SKIN_U = { uSplit: { value: 0 }, uWorn: { value: new THREE.Vector3() }, uFlare: { value: 0 }, uOwn: { value: new THREE.Vector2() } };
/** What the warden's material adds to the figures' (glFigures.js `createFigures`). `vDressAt`: where on the model, as it stands. */
export const WARDEN_SKIN = Object.freeze({
  uniforms: SKIN_U,
  vDecl: ' uniform vec2 uOwn; varying float vGone;',
  vBegin: '\n vGone = aSoft.y < -1.5 ? uOwn.y : aSoft.y < -0.5 ? uOwn.x : 0.0; vDressAt = position;',
  fDecl: ` uniform float uSplit; uniform vec3 uWorn; uniform float uFlare; varying float vGone; float wardenRent; float wardenNear; ${NOISE3}`,
  fColor: `if (vGone > 0.5) discard;
    {
      vec3 p = vDressAt;
      // The rents: thin where they begin, running together down the breast and the shoulders.
      float body = smoothstep(0.16, 0.34, p.y) * (1.0 - smoothstep(0.74, 0.86, p.y)) * (1.0 - smoothstep(0.16, 0.27, length(p.xz)));
      float v = abs(wNoise(p * vec3(10.0, 7.0, 10.0) + 3.7) - 0.5);
      float jag = p.z + 0.018 + 0.035 * (abs(fract(p.y * 7.0) - 0.5) * 4.0 - 1.0);
      float seam = abs(jag) / (0.007 + 0.02 * smoothstep(0.72, 0.5, p.y) * smoothstep(0.3, 0.46, p.y));
      float wide = 0.016 + 0.034 * uSplit;
      wardenRent = uSplit * body * max(1.0 - smoothstep(wide * 0.35, wide * 0.8, v), (1.0 - smoothstep(0.55, 1.0, seam)) * smoothstep(0.4, 0.8, uSplit));
      wardenNear = uSplit * body * (1.0 - smoothstep(0.0, 0.17, v)) * 0.5;
      float patchy = wNoise(p * 9.0 + 11.0);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.44, 0.45), uWorn.x * (0.35 + 0.5 * smoothstep(0.35, 0.65, patchy)));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.085, 0.13, 0.045), uWorn.y * 0.9 * smoothstep(0.5, 0.66, patchy + 0.22 * (0.55 - p.y)));
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.4, 0.37, 0.37), uWorn.z);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.02, 0.01, 0.01), clamp(wardenNear, 0.0, 0.4));
    }`,
  fEmissive: `
    totalEmissiveRadiance += mix(vec3(1.0, 0.2, 0.05), vec3(1.0, 0.46, 0.16), wardenRent) * (wardenRent * 1.5 * (1.0 + 0.5 * uFlare) + wardenNear * 0.35);
    { float facing = saturate(dot(normal, normalize(vViewPosition)));
      totalEmissiveRadiance += vec3(1.0, 0.27, 0.07) * uWorn.z * (pow(1.0 - facing, 3.5) * 0.5 + 0.16 * smoothstep(0.68, 0.84, wNoise(vDressAt * 13.0)));
      totalEmissiveRadiance += vec3(0.5, 0.62, 0.7) * uFlare * pow(1.0 - facing, 2.0) * 0.7; }`,
});

/** A mark's light, sRGB: stone a pale frost, thorn lichen green, iron the ember's. */
const MARKS = Object.freeze({ stone: [214, 226, 234], thorn: [160, 194, 120], iron: [240, 132, 84] });

const SKY_F = `
  precision highp float;
  varying vec2 vUv;
  uniform vec4 uFrame; // the canvas in hex sizes; where the far edge stands on it (from the foot), and the gate's middle
  uniform vec3 uHigh, uLow, uMist, uSlit; uniform float uSlitK, uT;
  float h1(float n) { return fract(sin(n * 127.1) * 43758.5453); }
  float ridge(float x, float s) { float i = floor(x); float f = x - i; return mix(h1(i + s), h1(i + 1.0 + s), f); }
  float soft(vec2 p) { vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
    float a = h1(i.x + i.y * 57.0); float b = h1(i.x + 1.0 + i.y * 57.0); float c = h1(i.x + (i.y + 1.0) * 57.0); float d = h1(i.x + 1.0 + (i.y + 1.0) * 57.0);
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y); }
  void main() {
    float x = vUv.x * uFrame.x - uFrame.w; float y = vUv.y * uFrame.y - uFrame.z;
    float up = clamp(y / 3.4, 0.0, 1.0);
    vec3 c = mix(uLow, uHigh, pow(up, 0.7));
    // Long cloud, lying flat.
    float cl = soft(vec2(x * 0.28 + uT * 0.012, y * 1.5)) * 0.6 + soft(vec2(x * 0.7 - uT * 0.008, y * 3.4 + 9.0)) * 0.4;
    c *= 0.9 + 0.22 * smoothstep(0.35, 0.75, cl);
    // The light along the far edge, between cloud and ridge.
    float band = exp(-pow((y - 1.16 - 0.05 * x) / 0.34, 2.0)) * (0.45 + 0.55 * exp(-pow((x - 0.9) / 2.6, 2.0)));
    c += uSlit * uSlitK * band * (0.55 + 0.45 * cl);
    // Three ridges, each nearer, darker and lower, standing in mist.
    for (int i = 0; i < 3; i++) {
      float n = float(i);
      float top = 1.62 - n * 0.5 + (ridge(x * (0.55 + n * 0.22) + n * 7.0, 3.0 + n * 11.0) - 0.5) * (1.25 - n * 0.2) + (ridge(x * (1.7 + n * 0.5), 41.0 + n * 5.0) - 0.5) * 0.3;
      float in_ = smoothstep(0.0, 0.02, top - y);
      vec3 rock = mix(uLow * 0.78, uHigh * 0.55, n * 0.42 + 0.12);
      // (A face of each peak is lit: flat planes, as the land's.)
      rock *= 1.0 + 0.16 * step(0.5, fract(x * (0.55 + n * 0.22) * 0.5 + y * 0.3 + n * 0.4));
      float drown = smoothstep(top - 0.15, top - 1.25, y + 0.25 * soft(vec2(x * 0.8 + uT * 0.03 * (n + 1.0), n * 5.0)));
      c = mix(c, mix(rock, uMist, drown * 0.85), in_);
    }
    // Under the edge: mist, and then the drop.
    float sink = smoothstep(0.35, -0.6, y);
    float roll = soft(vec2(x * 0.5 + uT * 0.04, y * 1.4 - uT * 0.02));
    c = mix(c, uMist * (0.72 + 0.4 * roll), sink);
    c = mix(c, uHigh * 0.42, smoothstep(-0.5, -2.6, y));
    c += (h1(dot(gl_FragCoord.xy, vec2(0.0671, 0.1373))) - 0.5) * 0.012;
    gl_FragColor = vec4(c, 1.0);
  }`;

/** The ward: cold threads in a sheet, brighter at its edges; \`uGap\` parts it down the middle. */
const WARD_F = `
  varying vec2 vUv; uniform float uK, uT, uGap, uPane; uniform vec3 uTint;
  float h1(float n) { return fract(sin(n * 127.1) * 43758.5453); }
  void main() {
    float lanes = uPane > 0.5 ? 6.0 : 11.0;
    float lane = floor(vUv.x * lanes);
    float f = fract(vUv.x * lanes);
    float edge = smoothstep(0.1, 0.0, min(f, 1.0 - f));
    float top = 1.0 - (uPane > 0.5 ? 0.2 : 0.1) * h1(lane + 3.0);
    float a = smoothstep(top, top - 0.02, vUv.y) * smoothstep(0.0, 0.08, vUv.y);
    float run = 0.5 + 0.5 * sin(vUv.y * 9.0 - uT * 1.1 + h1(lane) * 6.28);
    float rim = smoothstep(0.05, 0.0, top - vUv.y);
    float body = (uPane > 0.5 ? 0.15 : 0.12) + 0.1 * run * h1(lane + 9.0) + 0.34 * edge + 0.5 * rim;
    float open = smoothstep(uGap - 0.04, uGap + 0.05, abs(vUv.x - 0.5) * 2.0);
    float lip = uGap > 0.01 ? smoothstep(0.09, 0.0, abs(abs(vUv.x - 0.5) * 2.0 - uGap)) : 0.0;
    float k = a * (body * open + lip * 0.6) * uK;
    gl_FragColor = vec4(uTint * (0.8 + 0.4 * rim + 0.2 * edge), clamp(k, 0.0, 0.85));
  }`;
const PLAIN_V = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';

/** Light standing up out of the stair below, between the posts. */
const GLOW_F = `varying vec2 vUv; uniform float uK; uniform vec3 uTint;
  void main() { float x = abs(vUv.x - 0.5) * 2.0; float a = pow(1.0 - vUv.y, 1.6) * smoothstep(1.0, 0.25, x); gl_FragColor = vec4(uTint, a * uK); }`;

/** Points that drift: each goes its own way round a box, for ever; no more than \`uK\` of them show. */
const MOTE_V = `
  attribute vec4 aSeed; uniform float uT, uK, uDrift, uPx; uniform vec3 uBox, uMid; uniform float uSpread; varying float vA;
  void main() {
    float life = fract(aSeed.y + uT * (0.05 + 0.05 * aSeed.w) * uSpread);
    float y = uDrift > 0.0 ? life : 1.0 - life;
    vec3 p = vec3(aSeed.x - 0.5, y, aSeed.z - 0.5) * uBox + uMid;
    p.x += 0.22 * sin(uT * 0.5 + aSeed.w * 30.0) + (uDrift < 0.0 ? -0.5 * life : 0.0);
    p.z += 0.14 * cos(uT * 0.4 + aSeed.x * 30.0);
    vA = step(aSeed.w, uK) * smoothstep(0.0, 0.12, life) * smoothstep(1.0, 0.6, life);
    vec4 at = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
    gl_Position = at;
    gl_PointSize = uPx * (0.5 + aSeed.w * 0.8);
  }`;
const MOTE_F = 'uniform vec3 uTint; varying float vA; void main() { vec2 d = gl_PointCoord - 0.5; float a = smoothstep(0.5, 0.1, length(d)) * vA; if (a < 0.02) discard; gl_FragColor = vec4(uTint, a * 0.85); }';

/** Where the landing's far edge, behind the gate, is on the canvas. */
const farEdge = (view, y) => { const w = toWorld(GATE.X, -4.6); return project(view, w.x * BASE_HEX_SIZE, w.z * BASE_HEX_SIZE, y * BASE_HEX_SIZE); };
const rgb = (v, c) => v.set(c[0] / 255, c[1] / 255, c[2] / 255);

/**
 * @param {THREE.Scene} scene
 * @param {THREE.Group} skies drawn first, under everything (glTerrain.js)
 */
export function createGlWarden(scene, skies, { motion = true } = {}) {
  const place = new THREE.Group(); // the place's own axes: X right, Z near
  place.rotation.y = -Math.PI / 4;
  place.visible = false;
  scene.add(place);

  // ---- what stands there
  const rockMat = new THREE.MeshStandardMaterial({ roughness: 0.94, flatShading: true, vertexColors: true, side: THREE.DoubleSide });
  const solid = (geo, { cast = true } = {}) => { const m = new THREE.Mesh(geo, rockMat); m.castShadow = cast; m.receiveShadow = true; place.add(m); return m; };
  solid(stairGround());
  solid(stairCliff());
  solid(stairPosts());
  const briar = solid(wardenBriar());
  briar.position.set(WARDEN_AT.X, riseAt(WARDEN_AT.Z), WARDEN_AT.Z);
  const shieldGeo = shedShield(buildModel('stairWarden'), MODEL_SCALE.stairWarden * 1.5);
  const shield = shieldGeo ? solid(shieldGeo) : null;
  if (shield) { shield.position.set(WARDEN_AT.X - 1.15, riseAt(-1.2) + 0.13, -1.12); shield.rotation.set(0.42, 0.5, 0.1); }

  // ---- the sky
  const skyU = { uFrame: { value: new THREE.Vector4(10, 6, 3, 5) }, uHigh: { value: new THREE.Vector3() }, uLow: { value: new THREE.Vector3() }, uMist: { value: new THREE.Vector3() }, uSlit: { value: new THREE.Vector3() }, uSlitK: { value: 0 }, uT: { value: 0 } };
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: skyU, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: SKY_F, depthTest: false, depthWrite: false }));
  sky.frustumCulled = false;
  sky.renderOrder = 5;
  sky.visible = false;
  skies.add(sky);

  // ---- the ward
  const air = (fragmentShader, uniforms, vertexShader = PLAIN_V, blending = THREE.NormalBlending) => new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending, toneMapped: false });
  const wardU = (pane) => ({ uK: { value: 0 }, uT: { value: 0 }, uGap: { value: 0 }, uPane: { value: pane }, uTint: { value: new THREE.Vector3(0.72, 0.83, 0.9) } });
  const yTop = riseAt(GATE.Z);
  const wide = GATE.half * 2 - POST.w * 0.9;
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(wide, 2.6).translate(0, 1.3, 0), air(WARD_F, wardU(0)));
  sheet.position.set(GATE.X, yTop, GATE.Z);
  // The pane: six flat facets about the warden's front.
  const paneGeo = new THREE.CylinderGeometry(1.2, 1.32, 2.5, 6, 1, true, -0.95, 1.9).translate(0, 1.25, 0);
  const pane = new THREE.Mesh(paneGeo, air(WARD_F, wardU(1)));
  pane.position.set(WARDEN_AT.X, riseAt(WARDEN_AT.Z), WARDEN_AT.Z);
  pane.rotation.y = -0.62; // towards the wanderer
  const glowUp = new THREE.Mesh(new THREE.PlaneGeometry(wide, 3).translate(0, 1.5, 0), air(GLOW_F, { uK: { value: 0 }, uTint: { value: new THREE.Vector3(0.8, 0.9, 0.97) } }, PLAIN_V, THREE.AdditiveBlending));
  glowUp.position.set(GATE.X, yTop - 0.1, GATE.Z - 0.35);
  for (const m of [glowUp, sheet, pane]) { m.renderOrder = m === pane ? 5 : 1; m.frustumCulled = false; place.add(m); }

  // ---- the seals
  const halves = [1, -1].map((side) => sealHalf(side));
  const marks = Object.fromEntries(SEALS.map((id) => [id, sealMark(id)]));
  function makeSeal(id, r) {
    const g = new THREE.Group();
    const two = halves.map((geo) => { const m = new THREE.Mesh(geo, rockMat.clone()); m.castShadow = true; g.add(m); return m; });
    const lit = new THREE.MeshBasicMaterial({ toneMapped: false });
    const mark = new THREE.Mesh(marks[id], lit);
    mark.scale.setScalar(0.92);
    mark.position.z = 0.03;
    g.add(mark);
    g.scale.setScalar(r);
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 4.4), new THREE.ShaderMaterial({ uniforms: { uK: { value: 0 }, uTint: { value: new THREE.Vector3() } }, vertexShader: PLAIN_V, fragmentShader: 'varying vec2 vUv; uniform float uK; uniform vec3 uTint; void main() { float d = length(vUv - 0.5) * 2.0; gl_FragColor = vec4(uTint, pow(max(0.0, 1.0 - d), 2.2) * uK); }', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    halo.position.z = -0.1;
    halo.renderOrder = 4;
    g.add(halo);
    place.add(g);
    const base = colour(...MARKS[id]); const dim = colour(58, 63, 70);
    return {
      g, k: 0, crack: 0,
      show(k, crack, flare) {
        two.forEach((m, i) => { const s = i ? -1 : 1; m.position.x = s * 0.085 * crack; m.position.y = -s * 0.07 * crack; m.rotation.z = -s * 0.13 * crack; m.material.emissive.copy(base).multiplyScalar(0.1 * k); });
        mark.rotation.z = 0.16 * crack;
        lit.color.copy(dim).lerp(base, Math.min(1, k * 1.15)).multiplyScalar(0.85 + 0.35 * k + 0.5 * flare);
        rgb(halo.material.uniforms.uTint.value, MARKS[id]);
        halo.material.uniforms.uK.value = 0.5 * k * k + 0.3 * flare;
        halo.visible = halo.material.uniforms.uK.value > 0.01;
      },
    };
  }
  const set = SEALS.map((id) => makeSeal(id, 0.24));
  set.forEach((s, i) => s.g.position.set(SEATS[i].X, yTop + SEATS[i].y - 0.1, SEATS[i].Z));
  const orbit = SEALS.map((id) => makeSeal(id, 0.17));

  // ---- the air
  const motes = (n, box, mid, spread) => {
    const g = new THREE.BufferGeometry();
    const seed = new Float32Array(n * 4);
    for (let i = 0; i < n * 4; i++) { const v = Math.sin(i * 78.233 + 1.7) * 43758.5453; seed[i] = v - Math.floor(v); }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
    const m = new THREE.Points(g, air(MOTE_F, { uT: { value: 0 }, uK: { value: 0 }, uDrift: { value: -1 }, uPx: { value: 4 }, uSpread: { value: spread }, uTint: { value: new THREE.Vector3(1, 1, 1) }, uBox: { value: new THREE.Vector3(...box) }, uMid: { value: new THREE.Vector3(...mid) } }, MOTE_V));
    m.frustumCulled = false;
    m.renderOrder = 6;
    place.add(m);
    return m;
  };
  const drift = motes(110, [10, 4.2, 6.5], [1.2, 0, -1.4], 1);
  const shedding = motes(52, [1.3, 2.3, 1.0], [WARDEN_AT.X, riseAt(WARDEN_AT.Z) + 0.1, WARDEN_AT.Z + 0.15], 7);

  // The fixed steps and post keep their size. The ward, worn seal and sparks
  // are measured from the Warden's boots, even on a narrow portrait screen.
  const mantle = new THREE.Group();
  const boots = new THREE.Vector3(WARDEN_AT.X, riseAt(WARDEN_AT.Z), WARDEN_AT.Z);
  mantle.add(pane, briar, shedding, ...orbit.map(s => s.g));
  place.add(mantle);

  // ---- what is shown now
  let stage = null;
  let cur = null;
  let at = null;
  let fresh = true;
  const worn = { stone: 0, thorn: 0, iron: 0 };
  let ward = 0; let gap = 0; let flare = 0;
  let y0 = 0;
  let scale = 60;

  /** The stage at a repaint. `view`, `width`, `height`: the picture's; `ground`: the lower floor's height (hex sizes). `next` null: there is none. */
  function fill(next, { view, width, height, ground = 0, ratio = 1 } = {}) {
    if (!next) { if (stage) { stage = null; place.visible = false; sky.visible = false; SKIN_U.uOwn.value.set(0, 0); SKIN_U.uSplit.value = 0; SKIN_U.uWorn.value.set(0, 0, 0); SKIN_U.uFlare.value = 0; } return; }
    fresh = !stage || !!next.fresh;
    stage = next;
    y0 = ground;
    place.position.y = ground;
    place.visible = true;
    const fit = (view.giant?.scale ?? 1.5) / 1.5;
    mantle.scale.setScalar(fit);
    mantle.position.copy(boots).multiplyScalar(1 - fit);
    if (shield) shield.scale.setScalar(fit);
    sky.visible = true;
    scale = view.size;
    const edge = farEdge(view, ground + yTop);
    skyU.uFrame.value.set(width / scale, height / scale, (height - edge.y) / scale, edge.x / scale);
    drift.material.uniforms.uPx.value = Math.max(2.2, scale * 0.05) * ratio;
    shedding.material.uniforms.uPx.value = Math.max(2.4, scale * 0.055) * ratio;
  }

  /** The ground the shadows fall on, for glTerrain.js `shade`. */
  const box = { minX: -2.4, maxX: 6, minZ: -4.2, maxZ: 3.4 };

  /** Each frame, at time `t` (seconds; 0 with nothing allowed to move). */
  function tick(t) {
    if (!stage) return;
    const dt = t && at !== null ? Math.min(0.1, Math.max(0, t - at)) : 0;
    at = t || null;
    const cut = !motion || !t || fresh || !cur;
    const to = (rate) => (cut ? 1 : 1 - Math.exp(-dt * rate));
    cur = stage.look ? stage.look : mixLook(cur ?? LOOKS[stage.phase], LOOKS[stage.phase], to(1.8));
    for (const id of SEALS) worn[id] += ((stage.aspect === id ? (stage.worn ? 0.55 : 1) : 0) - worn[id]) * to(4.5);
    ward += (stage.ward - ward) * to(7);
    flare += (stage.flare - flare) * to(14);
    gap = stage.ended ? cur.gate : 0;
    const breathe = t ? Math.sin(t * 1.7) : 0;
    SKIN_U.uSplit.value = cur.split * (1 + 0.1 * breathe);
    SKIN_U.uWorn.value.set(worn.stone, worn.thorn, worn.iron);
    SKIN_U.uFlare.value = flare;
    SKIN_U.uOwn.value.set(1, stage.shed ? 1 : 0);
    if (shield) shield.visible = !!stage.shed;

    rgb(skyU.uHigh.value, cur.high); rgb(skyU.uLow.value, cur.low); rgb(skyU.uMist.value, cur.mist); rgb(skyU.uSlit.value, cur.slit);
    skyU.uSlitK.value = cur.slitK * (1 + 0.4 * flare);
    skyU.uT.value = t;

    // The sheet between the posts, and as the stair opens, parted.
    const su = sheet.material.uniforms;
    su.uK.value = Math.max(cur.ward * (0.85 + 0.15 * breathe), stage.ended ? 0.55 * (1 - cur.gate) * smoothstep(0.02, 0.2, cur.gate) : 0);
    su.uGap.value = gap; su.uT.value = t;
    sheet.visible = su.uK.value > 0.01;
    const pu = pane.material.uniforms;
    pu.uK.value = ward > 0.01 ? (0.45 + 0.75 * ward) * Math.min(1, ward * 6) : 0; pu.uT.value = t * 1.3;
    pane.visible = pu.uK.value > 0.01;
    glowUp.material.uniforms.uK.value = 1.15 * cur.gate;
    glowUp.visible = cur.gate > 0.01;

    // The seals in the post, and the stones about its head.
    const turn = t * 0.5;
    stage.seals.forEach((s, i) => {
      for (const [k, seal] of [[0, set[i]], [1, orbit[i]]]) {
        seal.k += (s.lit - seal.k) * to(k ? 5 : 3.5);
        seal.crack = s.cracked ? 1 : 0;
        seal.show(seal.k, seal.crack, flare);
      }
      const seal = orbit[i];
      const out = cur.stones;
      seal.g.visible = out > 0.03;
      // Each goes round; the one worn comes round to the front, over the shield arm's shoulder, and stays, larger.
      const lead = worn[s.id] / (stage.worn ? 0.55 : 1);
      const a = turn + (i * Math.PI * 2) / 3;
      const r = 0.5 + 0.42 * out;
      const px = Math.cos(a) * r; const pz = Math.sin(a) * r * 0.8; const py = 2.3 + 0.07 * Math.sin((t || 0) * 1.3 + i * 2);
      const k = lead * lead * (3 - 2 * lead);
      seal.g.position.set(WARDEN_AT.X + px + (-0.95 - px) * k, riseAt(WARDEN_AT.Z) + py + (2.0 - py) * k, WARDEN_AT.Z + pz + (0.75 - pz) * k);
      seal.g.scale.setScalar((0.09 + 0.075 * out) * (1 + 0.7 * k) * Math.min(1, out * 4));
      seal.g.rotation.set(-0.3, (1 - k) * 0.5 * Math.sin(a), 0);
    });

    // The thorn comes up out of the stone, and goes back into it.
    briar.visible = worn.thorn > 0.02;
    briar.scale.set(0.7 + 0.3 * worn.thorn, Math.max(0.01, worn.thorn * (stage.worn ? 1.1 : 1)), 0.7 + 0.3 * worn.thorn);

    const du = drift.material.uniforms;
    du.uT.value = t; du.uK.value = t ? cur.flecks : 0; du.uDrift.value = cur.drift; rgb(du.uTint.value, cur.fleck);
    drift.visible = du.uK.value > 0.01;
    const hu = shedding.material.uniforms;
    const hot = Math.max(worn.iron, Math.max(0, cur.split - 0.4));
    hu.uT.value = t; hu.uK.value = t ? Math.max(worn.stone * 0.9, hot * 0.75, flare) : 0;
    hu.uDrift.value = hot > worn.stone ? 1 : -1;
    rgb(hu.uTint.value, hot > worn.stone ? [250, 150, 84] : [206, 212, 216]);
    shedding.visible = hu.uK.value > 0.01;
    fresh = false;
  }
  const smoothstep = (a, b, v) => { const k = Math.max(0, Math.min(1, (v - a) / (b - a))); return k * k * (3 - 2 * k); };

  /** Sets the lights as the look has them (the sun's way is `from`, towards it, in the world). */
  function lights({ sun, hemi, fillLight, from }) {
    if (!stage || !cur) return false;
    const set3 = (c, v) => c.setRGB(v[0] / 255, v[1] / 255, v[2] / 255);
    set3(sun.color, cur.sun); sun.intensity = cur.sunK * (1 + 0.5 * flare);
    set3(hemi.color, cur.sky); set3(hemi.groundColor, cur.ground); hemi.intensity = cur.hemi;
    set3(fillLight.color, cur.back); fillLight.intensity = cur.backK * (1 + 0.8 * flare);
    // Over the viewer's left shoulder; and from behind the gate.
    const key = toWorld(-0.72, 0.55); from.set(key.x, 0.95, key.z).normalize();
    const back = toWorld(GATE.X * 0.4, -2.2); fillLight.position.set(back.x, 1.5, back.z);
    return true;
  }

  return { fill, tick, lights, box, get on() { return !!stage; } };
}
