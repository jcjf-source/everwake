/**
 * The main map's terrain drawn with WebGL (three.js, vendored): lit slabs
 * with soil sides, water with moving ripples and shore foam, trees that
 * sway, and broken rock peaks, all casting shadows.
 *
 * It replaces the tilted view's three lower canvases (water, ground,
 * standing things) with one. The camera is tiltView's projection as a
 * matrix (glCamera.js), so everything lands exactly where the 2D overlays
 * on the main canvas and the hit-testing expect: those are unchanged
 * (tiltRenderer.drawTiltOverlays).
 *
 * Scene space is in hex sizes, y up (see glCamera.js). Every kind of thing
 * is one instanced mesh, refilled from the frame's visible cells on a full
 * repaint (`draw`); between repaints `render` only moves time on, for the
 * water and the wind.
 *
 * The fog is kept as in the 2D view: unknown hexes are all the same low,
 * dark slab, a few rings deep and fading out; remembered ground is veiled
 * towards the background and nothing on it gives away more than its terrain.
 * Nothing here reads beyond the frame it is given.
 */
import * as THREE from '../vendor/three.module.min.js';
import { FOG } from '../world/mapMemory.js';
import { fogRings, fogKey } from './fogArt.js';
import { hashCoords } from '../core/hash.js';
import { BASE_HEX_SIZE } from './camera.js';
import { terrainHeight, UNKNOWN_HEIGHT, isWaterTerrain, TILT_SQUASH } from './tiltView.js';
import {
  tileColour, depthLevel, EDGE_NEIGHBOURS, SOIL_MIX, UNKNOWN_TOP, UNKNOWN_FADE_RINGS,
  WATER_CALM, WATER_STORM, REMEMBERED_MIX, RIDGE_WAYS,
} from './tiltRenderer.js';
import { glClipMatrix } from './glCamera.js';

/** Frames per second for the water and the wind between repaints. */
export const GL_AMBIENT_FPS = 30;

const SQ3 = Math.sqrt(3);
const TAU = Math.PI * 2;
/** Below this on-screen hex size nothing stands on the ground; below FULL_PROP_SIZE there are fewer, larger trees. */
const PROP_MIN_SIZE = 10;
const FULL_PROP_SIZE = 18;
const TUFT_MIN_SIZE = 22;
/** The game's flat fills, scaled to sit under real lighting. */
const LIFT = 0.9;
const GREEN = new Set(['grassland', 'hills', 'forest', 'denseForest']);
const BG = [14, 20, 22];

/** sRGB channel (0…255) to linear light. */
const lin = (v) => {
  const c = Math.min(255, Math.max(0, v)) / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const colour = (r, g, b, k = 1) => new THREE.Color(lin(r * k), lin(g * k), lin(b * k));

// Value noise for building the peak shapes (once, at start-up).
function vnoise(x, y, s) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const fx = x - xi;
  const fy = y - yi;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const a = hashCoords(xi, yi, s);
  const b = hashCoords(xi + 1, yi, s);
  const c = hashCoords(xi, yi + 1, s);
  const d = hashCoords(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const fbm = (x, y, s) => (vnoise(x, y, s) + 0.5 * vnoise(x * 2.1, y * 2.1, s + 1) + 0.25 * vnoise(x * 4.3, y * 4.3, s + 2)) / 1.75;

const NOISE = `
  float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
  float fbm(vec2 p){ return (vn(p) + 0.5 * vn(p * 2.03 + 7.1) + 0.25 * vn(p * 4.1 + 3.3)) / 1.75; }
`;
/** Position in the scene and within the mesh, and whether the face looks up. */
const PLACE_DECL = 'varying vec3 vWp; varying vec3 vLp; varying float vUp;';
const PLACE = `
  vLp = position; vUp = normal.y;
  vec4 wp4 = vec4(position, 1.0);
  #ifdef USE_INSTANCING
    wp4 = instanceMatrix * wp4;
  #endif
  vWp = (modelMatrix * wp4).xyz;`;
/** Things that bend east with the wind: a gentle sway when calm, gusts rolling across in a storm. */
const WIND = `
  vec4 mvPosition = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    mvPosition = instanceMatrix * mvPosition;
    vec2 at = instanceMatrix[3].xz;
    float tall = length(instanceMatrix[1].xyz);
    float ph = at.x * 1.7 + at.y * 2.3;
    float gust = sin(uTime * 2.1 - at.x * 0.55 + at.y * 0.25) * 0.5 + 0.5;
    float calm = 0.05 * sin(uTime * 1.1 - at.x * 0.4 + at.y * 0.2) + 0.03 * sin(uTime * 1.9 + ph);
    float wild = 0.16 + 0.26 * gust * gust + 0.07 * sin(uTime * 3.3 + ph) + 0.03 * sin(uTime * 9.0 + ph * 3.0);
    float lean = mix(calm, wild, uStorm) * tall * uWind;
    float bend = position.y * position.y;
    mvPosition.x += lean * bend;
    mvPosition.z += mix(0.02, 0.06, uStorm) * sin(uTime * 2.6 + ph * 1.3) * tall * bend * uWind;
    mvPosition.y -= lean * lean * 0.6 * bend;
  #endif
  mvPosition = modelViewMatrix * mvPosition;
  gl_Position = projectionMatrix * mvPosition;`;

let materialId = 0;
/**
 * Adds to a standard material's shaders. Every material here takes the
 * per-instance `aVeil`: how far the finished colour is mixed towards the
 * background (remembered ground, and unknown ground fading out).
 */
function extend(mat, uniforms, { vDecl = '', vBegin = '', vColor = '', vProject = null, fDecl = '', fColor = '', fNormal = '', glint = null }) {
  const key = `everwake-${materialId++}`;
  mat.customProgramCacheKey = () => key;
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    let v = s.vertexShader
      .replace('#include <common>', `#include <common>\nattribute float aVeil; varying float vVeil;\n${vDecl}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvVeil = aVeil;\n${vBegin}`)
      .replace('#include <color_vertex>', `#include <color_vertex>\n${vColor}`);
    if (vProject) v = v.replace('#include <project_vertex>', vProject);
    s.vertexShader = v;
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform vec3 uBg; varying float vVeil;\n${fDecl}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${fColor}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${fNormal}`)
      .replace('#include <tonemapping_fragment>', 'gl_FragColor.rgb = mix(gl_FragColor.rgb, uBg, vVeil);\n#include <tonemapping_fragment>');
    // `glint`: how much of the sun's mirror glare is kept, and its ceiling (the map can be turned to face the sun).
    if (glint) {
      const sum = 'vec3 totalSpecular = reflectedLight.directSpecular + reflectedLight.indirectSpecular;';
      s.fragmentShader = s.fragmentShader.replace(sum, `${sum}\ntotalSpecular = min(totalSpecular * ${glint[0].toFixed(3)}, vec3(${glint[1].toFixed(3)}));`);
    }
  };
  return mat;
}

/** Plain geometries merged into one, each part with a vertex colour and a `aLeaf` flag (takes the instance's tint). */
function merge(parts) {
  const pos = [];
  const nor = [];
  const col = [];
  const leaf = [];
  for (const [geo, c, isLeaf] of parts) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    pos.push(...g.attributes.position.array);
    nor.push(...g.attributes.normal.array);
    for (let i = 0; i < g.attributes.position.count; i++) { col.push(c.r, c.g, c.b); leaf.push(isLeaf ? 1 : 0); }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  out.setAttribute('aLeaf', new THREE.Float32BufferAttribute(leaf, 1));
  return out;
}

/** A broken rock peak: base radius about 1, height 1, with strata and a mask for where snow lies. */
function peakGeometry(seed) {
  const g = new THREE.ConeGeometry(1, 1, 13, 7, true).toNonIndexed();
  const a = g.attributes.position;
  const col = [];
  const snow = [];
  for (let i = 0; i < a.count; i++) {
    const x = a.getX(i);
    const y = a.getY(i) + 0.5;
    const z = a.getZ(i);
    const k = 1 + (fbm(x * 1.9 + seed * 9.1, z * 1.9 + y * 0.8, 77) - 0.5) * 0.9 * (0.45 + 0.55 * (1 - y));
    const lift = (vnoise(x * 3.3 + y + seed * 5.3, z * 3.3 - y, 91) - 0.5) * 0.3 * Math.sin(Math.PI * y);
    a.setXYZ(i, x * k, y + lift, z * k);
    const n = vnoise(x * 4.1 + seed * 3.7, z * 4.1 + y * 5.0, 93);
    const shade = 0.56 + 0.44 * n;
    col.push(shade, shade, shade);
    snow.push(y > 0.6 + (vnoise(x * 5.0 + seed, z * 5.0, 95) - 0.5) * 0.3 ? 1 : 0);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aSnowAt', new THREE.Float32BufferAttribute(snow, 1));
  g.computeVertexNormals();
  return g;
}

/**
 * One instanced mesh that is refilled each repaint: `begin`, `add` per
 * instance, `end`. Grows as needed. `extras` are further per-instance
 * attributes ({ name: item size }), written through `x[name]` after `add`.
 */
class Pool {
  constructor(scene, geo, mat, { cast = true, extras = {} } = {}) {
    this.scene = scene;
    this.geo = geo;
    this.mat = mat;
    this.cast = cast;
    this.sizes = { aVeil: 1, ...extras };
    this.n = 0;
    this.cap = 0;
    this.mesh = null;
    this.x = {};
    this.alloc(256);
  }

  alloc(cap) {
    const grown = (old, per) => {
      const next = new Float32Array(cap * per);
      if (old) next.set(old.subarray(0, this.n * per));
      return next;
    };
    this.m = grown(this.m, 16);
    this.c = grown(this.c, 3);
    for (const [name, per] of Object.entries(this.sizes)) this.x[name] = grown(this.x[name], per);
    this.cap = cap;
    this.stale = true;
  }

  begin() { this.n = 0; }

  /** Place an instance: position, scale, a turn about the upright, colour (linear), veil. Returns its index. */
  add(x, y, z, sx, sy, sz, turn, r, g, b, veil) {
    if (this.n === this.cap) this.alloc(this.cap * 2);
    const i = this.n++;
    const m = this.m;
    const o = i * 16;
    const cs = Math.cos(turn);
    const sn = Math.sin(turn);
    m[o] = cs * sx; m[o + 1] = 0; m[o + 2] = -sn * sx; m[o + 3] = 0;
    m[o + 4] = 0; m[o + 5] = sy; m[o + 6] = 0; m[o + 7] = 0;
    m[o + 8] = sn * sz; m[o + 9] = 0; m[o + 10] = cs * sz; m[o + 11] = 0;
    m[o + 12] = x; m[o + 13] = y; m[o + 14] = z; m[o + 15] = 1;
    this.c[i * 3] = r; this.c[i * 3 + 1] = g; this.c[i * 3 + 2] = b;
    this.x.aVeil[i] = veil;
    return i;
  }

  end() {
    if (this.stale) {
      if (this.mesh) { this.scene.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh.dispose(); }
      const geo = this.geo.clone();
      for (const [name, per] of Object.entries(this.sizes)) {
        geo.setAttribute(name, new THREE.InstancedBufferAttribute(this.x[name], per).setUsage(THREE.DynamicDrawUsage));
      }
      const mesh = new THREE.InstancedMesh(geo, this.mat, this.cap);
      mesh.instanceMatrix = new THREE.InstancedBufferAttribute(this.m, 16).setUsage(THREE.DynamicDrawUsage);
      mesh.instanceColor = new THREE.InstancedBufferAttribute(this.c, 3).setUsage(THREE.DynamicDrawUsage);
      mesh.castShadow = this.cast;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false; // the cells are already those in view
      this.scene.add(mesh);
      this.mesh = mesh;
      this.stale = false;
    }
    const { mesh } = this;
    mesh.count = this.n;
    mesh.visible = this.n > 0;
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor.needsUpdate = true;
    for (const name of Object.keys(this.sizes)) mesh.geometry.attributes[name].needsUpdate = true;
  }
}

/**
 * Creates the WebGL canvas under `top` (the main canvas, which keeps the
 * overlays and takes input). Throws if WebGL is not available: the caller
 * falls back to the 2D tilted view.
 * @param {HTMLCanvasElement} top
 * @param {{ motion?: boolean, onRestore?: () => void }} [opts]
 */
export function createGlTerrain(top, { motion = true, onRestore = () => {} } = {}) {
  const canvas = document.createElement('canvas');
  canvas.className = `${top.className} tilt-layer gl-layer`;
  canvas.removeAttribute('id');
  canvas.setAttribute('aria-hidden', 'true');
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch (err) {
    throw new Error(`WebGL is not available: ${err?.message ?? err}`);
  }
  top.before(canvas);
  canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
  canvas.addEventListener('webglcontextrestored', () => onRestore());

  renderer.setClearColor(0x000000, 0);
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.92;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.Camera();
  // A low sun from the west, as in the 2D art: lit west faces, shaded east faces.
  const hemi = new THREE.HemisphereLight(0x9fb4c4, 0x1c1e16, 0.6);
  const sun = new THREE.DirectionalLight(0xffdfb0, 1.75);
  const SUN_FROM = new THREE.Vector3(-17, 15, 7).normalize();
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.02;
  // A weak cool light from the other side, so faces turned from the sun (seen when the map is turned) keep their shape.
  const fillLight = new THREE.DirectionalLight(0x8fa6c0, 0.32);
  fillLight.position.set(14, 9, -8);
  scene.add(hemi, sun, sun.target, fillLight);
  const CALM = { sun: new THREE.Color(0xffdfb0), sky: new THREE.Color(0x9fb4c4), power: 1.75 };
  const STORM = { sun: new THREE.Color(0x93a4bc), sky: new THREE.Color(0x8497ae), power: 1.3 };

  const U = {
    uTime: { value: 0 },
    uWaterTime: { value: 0 },
    uStorm: { value: 0 },
    uWind: { value: motion ? 1 : 0 },
    uDetail: { value: 1 },
    uBg: { value: colour(...BG) },
    uSnow: { value: colour(206, 205, 196) },
  };

  // Land. The top takes washes of light and dark (and, on green ground, dry and lush) read at
  // map positions, so they run on across hex edges; the sides are soil under a lip of turf.
  // aGround: how much soil shows in the sides, whether the ground is green, and 1 for unknown
  // ground, which is one flat colour.
  const hexGeo = new THREE.CylinderGeometry(1, 1, 1, 6).translate(0, 0.5, 0);
  const landMat = extend(new THREE.MeshStandardMaterial({ roughness: 0.96, flatShading: true }), U, {
    vDecl: `attribute vec3 aGround; varying vec3 vGround;\n${PLACE_DECL}`,
    vBegin: `vGround = aGround;\n${PLACE}`,
    fDecl: `uniform float uDetail; varying vec3 vGround;\n${PLACE_DECL}\n${NOISE}`,
    fColor: `{
      vec2 p = vWp.xz;
      vec3 base = diffuseColor.rgb;
      vec3 c = base;
      if (vGround.z < 0.5) {
        float wash = fbm(p * 0.33);
        float hue = fbm(p * 0.21 + 17.0);
        float grain = fbm(p * 9.0) * 0.6 + vn(p * 31.0) * 0.4;
        vec3 top = base * (0.76 + 0.48 * wash);
        top = mix(top, top * vec3(1.24, 1.06, 0.68), smoothstep(0.52, 0.68, hue) * vGround.y);
        top = mix(top, top * vec3(0.76, 1.0, 0.92), smoothstep(0.46, 0.32, hue) * vGround.y);
        top *= 1.0 + (0.36 * grain - 0.18) * uDetail;
        if (vUp > 0.5) {
          vec2 a = abs(vLp.xz);
          float d = max(a.x, a.x * 0.5 + a.y * 0.866);
          c = top * (1.0 - 0.2 * smoothstep(0.815, 0.866, d));
        } else {
          float below = vWp.y / max(vLp.y, 0.001) - vWp.y;
          float strata = 0.7 + 0.6 * vn(vec2(dot(p, vec2(1.3, 0.7)) * 1.6, vWp.y * 16.0));
          vec3 soil = mix(base, vec3(0.069, 0.037, 0.018) * 1.5, min(1.0, vGround.x * 1.24)) * strata;
          float lip = smoothstep(0.075, 0.035, below + 0.03 * vn(p * 8.0)) * step(0.3, vGround.x);
          c = mix(soil, top * 0.9, lip);
        }
      } else if (vUp < 0.5) {
        c *= 0.6;
      }
      diffuseColor.rgb = c;
    }`,
  });

  // Water: coloured by depth, with moving ripples, pale shallows and foam lines along known shores.
  // aShore: a bit for each edge (0°, 60°, …) with land beyond it.
  const waterMat = extend(new THREE.MeshStandardMaterial({ roughness: 0.3, metalness: 0.05 }), U, {
    glint: [0.2, 0.1],
    vDecl: `attribute float aShore; varying float vShore;\n${PLACE_DECL}`,
    vBegin: `vShore = aShore;\n${PLACE}`,
    fDecl: `uniform float uWaterTime; uniform float uStorm; varying float vShore;\n${PLACE_DECL}\n${NOISE}`,
    fColor: `vec2 wP = vWp.xz;
    {
      float t = uWaterTime;
      vec3 c = diffuseColor.rgb;
      if (vUp > 0.5) {
        float shallow = 0.0, foam = 0.0;
        float wob = 0.05 * vn(wP * 4.0 + t * 0.25);
        for (int k = 0; k < 6; k++) {
          float bit = mod(floor(vShore / pow(2.0, float(k)) + 0.01), 2.0);
          float ang = float(k) * 1.0471976;
          float d = 0.866 - dot(vLp.xz, vec2(cos(ang), sin(ang)));
          shallow = max(shallow, bit * smoothstep(0.75, 0.0, d));
          float line = smoothstep(0.045, 0.0, abs(d - 0.04 - wob))
            + 0.45 * smoothstep(0.03, 0.0, abs(d - 0.2 - 0.05 * sin(t * 0.7 + wP.x * 2.0 + wP.y) - wob));
          foam = max(foam, bit * line);
        }
        c = mix(c, vec3(0.085, 0.26, 0.24), shallow * 0.45);
        c *= 0.8 + 0.4 * fbm(wP * 2.2 + vec2(t * 0.12, t * 0.07));
        float cap = smoothstep(0.66, 0.8, fbm(vec2(wP.x * 1.2, wP.y * 3.4) + vec2(-t * 0.3, t * 0.05))) * uStorm;
        c = mix(c, vec3(0.6, 0.67, 0.68), cap * 0.24);
        c = mix(c, vec3(0.82, 0.88, 0.84), clamp(foam, 0.0, 1.0) * (0.6 + 0.3 * uStorm));
      } else {
        c *= 0.5;
      }
      diffuseColor.rgb = c;
    }`,
    fNormal: `if (vUp > 0.5) {
      float rx = fbm(wP * 5.0 + vec2(uWaterTime * 0.35, 0.0)) - 0.5;
      float ry = fbm(wP * 5.0 + vec2(31.0, -uWaterTime * 0.3)) - 0.5;
      normal = normalize(normal + vec3(rx, ry, 0.0) * (0.5 + 0.8 * uStorm));
    }`,
  });

  // Trees and grass bend with the wind; only their leaves take the instance's tint.
  const leafy = (side) => extend(new THREE.MeshStandardMaterial({ roughness: 0.92, flatShading: true, vertexColors: true, side }), U, {
    vDecl: 'uniform float uTime; uniform float uStorm; uniform float uWind; attribute float aLeaf;',
    vColor: 'vColor.xyz = mix(color.xyz, vColor.xyz, aLeaf);',
    vProject: WIND,
  });
  const tier = (rad, h, y) => new THREE.ConeGeometry(rad, h, 7).translate(0, y + h / 2, 0);
  const TRUNK = colour(58, 42, 30);
  const grey = (k) => new THREE.Color(k, k, k);
  // A conifer: the 2D art's dark triangles, as a trunk and three faceted tiers that catch the sun on one flank.
  const pineGeo = merge([
    [new THREE.CylinderGeometry(0.03, 0.05, 0.24, 5).translate(0, 0.12, 0), TRUNK, false],
    [tier(0.3, 0.46, 0.14), grey(0.72), true],
    [tier(0.23, 0.42, 0.37), grey(0.9), true],
    [tier(0.15, 0.38, 0.62), grey(1.12), true],
  ]);
  // A broadleaf tree: a trunk and a crown of three rough masses.
  const blob = (rad, x, y, z, squash = 0.9) => new THREE.IcosahedronGeometry(rad, 0).scale(1, squash, 1).translate(x, y, z);
  const broadGeo = merge([
    [new THREE.CylinderGeometry(0.04, 0.06, 0.42, 5).translate(0, 0.21, 0), TRUNK, false],
    [blob(0.34, 0, 0.62, 0), grey(0.8), true],
    [blob(0.24, 0.2, 0.52, 0.1), grey(0.68), true],
    [blob(0.22, -0.13, 0.8, -0.05), grey(1.14), true],
  ]);
  // A clump of grass: three blades.
  const blade = (x, lean) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([x - 0.14, 0, 0, x + 0.14, 0, 0, x * 1.8 + lean, 1, 0], 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
    return g;
  };
  const tuftGeo = merge([[blade(-0.5, -0.1), grey(1), true], [blade(0, 0.05), grey(1), true], [blade(0.5, 0.15), grey(1), true]]);

  // Rock: peaks with snow where the instance asks for it (mountains), plain for boulders.
  const rockMat = extend(new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true, vertexColors: true }), U, {
    vDecl: 'uniform vec3 uSnow; attribute float aSnow; attribute float aSnowAt;',
    vColor: 'vColor.xyz = mix(vColor.xyz, uSnow * (0.92 + 0.08 * color.x), aSnow * aSnowAt);',
  });

  const pools = {
    land: new Pool(scene, hexGeo, landMat, { extras: { aGround: 3 } }),
    water: new Pool(scene, hexGeo, waterMat, { cast: false, extras: { aShore: 1 } }),
    pine: new Pool(scene, pineGeo, leafy(THREE.FrontSide)),
    broad: new Pool(scene, broadGeo, leafy(THREE.FrontSide)),
    tuft: new Pool(scene, tuftGeo, leafy(THREE.DoubleSide), { cast: false }),
    rocks: [0, 1, 2].map((seed) => new Pool(scene, peakGeometry(seed), rockMat, { extras: { aSnow: 1 } })),
  };
  const all = [pools.land, pools.water, pools.pine, pools.broad, pools.tuft, ...pools.rocks];

  const PINE = [34, 72, 44];
  const DENSE_PINE = [24, 56, 38];
  const BROAD = [50, 92, 44];
  const STONE = [118, 116, 110];
  const BOULDER = [112, 106, 94];
  const TUFTS = [[112, 150, 66], [66, 104, 46]];
  const UNKNOWN = UNKNOWN_TOP.map((v) => lin(v * 1.15));

  /** Refills every mesh from the frame's cells. Returns the cells' extent in the scene. */
  function fill(frame) {
    const { cells, tileAt, view } = frame;
    const fog = frame.fog ?? null;
    const stateAt = fog ? fog.stateAt : () => FOG.VISIBLE;
    const has = frame.has ?? (() => true);
    const storm = frame.weather === 'storm';
    const { size } = view;
    const props = size >= PROP_MIN_SIZE;
    const full = size >= FULL_PROP_SIZE;
    const rings = fog ? fogRings(cells, stateAt, UNKNOWN_FADE_RINGS) : null;
    const known = (n) => has(n) && stateAt(n) !== FOG.UNKNOWN;
    const isKnownWater = (n) => known(n) && isWaterTerrain(tileAt(n).terrain);
    const terrainAt = (n) => tileAt(n).terrain;
    const sameGround = (n, terrain) => known(n) && tileAt(n)?.terrain === terrain;
    const palette = storm ? WATER_STORM : WATER_CALM;
    const box = { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity };
    for (const pool of all) pool.begin();

    for (const h of cells) {
      const st = stateAt(h);
      const x = SQ3 * (h.q + h.r / 2);
      const z = 1.5 * h.r;
      if (x < box.minX) box.minX = x;
      if (x > box.maxX) box.maxX = x;
      if (z < box.minZ) box.minZ = z;
      if (z > box.maxZ) box.maxZ = z;

      if (st === FOG.UNKNOWN) {
        const ring = rings.get(fogKey(h.q, h.r));
        if (ring === undefined) continue;
        const i = pools.land.add(x, 0, z, 0.92, UNKNOWN_HEIGHT / BASE_HEX_SIZE, 0.92, 0, UNKNOWN[0], UNKNOWN[1], UNKNOWN[2], Math.sqrt(ring / (UNKNOWN_FADE_RINGS + 1)));
        pools.land.x.aGround.set([0, 0, 1], i * 3);
        continue;
      }
      const tile = tileAt(h);
      const { terrain } = tile;
      const remembered = st === FOG.REMEMBERED;
      const veil = remembered ? REMEMBERED_MIX : 0;

      if (isWaterTerrain(terrain)) {
        const c = palette[depthLevel(h, terrain, isKnownWater, has, terrainAt)];
        let mask = 0;
        for (let k = 0; k < 6; k++) {
          const n = { q: h.q + EDGE_NEIGHBOURS[k][0], r: h.r + EDGE_NEIGHBOURS[k][1] };
          if (known(n) && !isWaterTerrain(terrainAt(n))) mask += 1 << k;
        }
        const i = pools.water.add(x, -0.4, z, 1, 0.4, 1, 0, lin(c[0] * 0.85), lin(c[1] * 0.85), lin(c[2] * 0.85), remembered ? 0.45 : 0);
        pools.water.x.aShore[i] = mask;
        continue;
      }

      const top = terrainHeight(terrain) / BASE_HEX_SIZE;
      const tc = tileColour(tile);
      const i = pools.land.add(x, 0, z, 1, top, 1, 0, lin(tc[0] * LIFT), lin(tc[1] * LIFT), lin(tc[2] * LIFT), veil);
      pools.land.x.aGround.set([SOIL_MIX[terrain] ?? 0, GREEN.has(terrain) ? 1 : 0, 0], i * 3);
      // `frame.bare`: ground kept clear of anything standing (the battle scene's line).
      if (!props || frame.bare?.(h)) continue;
      const j = (salt) => hashCoords(h.q, h.r, salt);

      if (terrain === 'forest' || terrain === 'denseForest') {
        // A forest mixes pines and broadleaf trees; dense forest is all dark pines, and more of them.
        const dense = terrain === 'denseForest';
        const count = full ? (dense ? 9 : 6) : (dense ? 3 : 2);
        const grow = full ? 1 : 1.45;
        for (let k = 0; k < count; k++) {
          const a = j(10 + k) * TAU;
          const d = Math.sqrt(j(20 + k)) * 0.8;
          const hgt = (0.62 + 0.5 * j(30 + k)) * (dense ? 1.12 : 1) * grow;
          const wid = hgt * (0.85 + 0.3 * j(35 + k));
          const broad = !dense && j(45 + k) > 0.55;
          const tint = 0.86 + 0.28 * j(50 + k);
          const base = broad ? BROAD : dense ? DENSE_PINE : PINE;
          (broad ? pools.broad : pools.pine).add(
            x + Math.cos(a) * d, top - 0.01, z + Math.sin(a) * d, wid, broad ? hgt * 0.85 : hgt, wid, j(55 + k) * TAU,
            lin(base[0] * tint), lin(base[1] * tint), lin(base[2] * tint * 0.96), veil,
          );
        }
      } else if (terrain === 'mountains' || terrain === 'rocky' || (terrain === 'hills' && j(5) > 0.5)) {
        // As the 2D view: a peak deep in the mountains stands taller, and a lower one stands on the
        // edge to each known mountain hex to the east and in front, so they close into a range.
        const big = terrain === 'mountains';
        const stone = big ? STONE : BOULDER;
        const rocks = big ? [[-0.05, 0.05, 1.7]] : terrain === 'rocky' ? [[-0.2, -0.05, 0.85], [0.28, 0.2, 0.6]] : [[0.1, 0.05, 0.55]];
        if (big) {
          const joined = EDGE_NEIGHBOURS.map(([dq, dr]) => sameGround({ q: h.q + dq, r: h.r + dr }, 'mountains'));
          rocks[0][2] = 1.35 + 0.14 * joined.filter(Boolean).length + 0.5 * j(6);
          RIDGE_WAYS.forEach(([way, ox, oy], k) => {
            if (joined[way]) rocks.push([ox + (j(60 + k) - 0.5) * 0.3, oy + (j(63 + k) - 0.5) * 0.12, 1.0 + 0.7 * j(66 + k)]);
          });
          if (full && !joined[1] && !joined[2]) rocks.push([0.38, 0.28, 0.75]);
        }
        rocks.forEach(([ox, oy, k], n) => {
          const pool = pools.rocks[Math.floor(j(70 + n) * 3) % 3];
          const tint = 0.9 + 0.2 * j(73 + n);
          const at = pool.add(
            x + ox, top - 0.05, z + oy, 0.55 * k, (big ? 0.9 : 0.62) * k, 0.55 * k, j(76 + n) * TAU,
            lin(stone[0] * tint), lin(stone[1] * tint), lin(stone[2] * tint), veil,
          );
          pool.x.aSnow[at] = big && k > 1.2 ? 1 : 0;
        });
      } else if (terrain === 'grassland' && size >= TUFT_MIN_SIZE && st === FOG.VISIBLE) {
        for (let k = 0; k < 5; k++) {
          const c = TUFTS[k % 2];
          pools.tuft.add(
            x + (j(80 + k) - 0.5) * 1.1, top, z + (j(90 + k) - 0.5) * 0.9, 0.1, 0.11 + 0.07 * j(95 + k), 0.1, (j(97 + k) - 0.5) * 1.2,
            lin(c[0]), lin(c[1]), lin(c[2]), 0,
          );
        }
      }
    }
    for (const pool of all) pool.end();
    return box;
  }

  /** The camera as tiltView projects, placed where such an eye would be so the light and glints read right. */
  function aim(view) {
    const tx = view.cam.x / BASE_HEX_SIZE;
    const tz = view.cam.y / BASE_HEX_SIZE;
    const dist = view.P / (BASE_HEX_SIZE * view.zoom);
    const out = dist * Math.sqrt(1 - TILT_SQUASH * TILT_SQUASH);
    // The eye stands off towards the near edge of the screen, wherever the map is turned.
    camera.position.set(tx + out * view.sa, dist * TILT_SQUASH, tz + out * view.ca);
    camera.lookAt(tx, 0, tz);
    camera.updateMatrixWorld(true);
    // three multiplies projection by the inverse of the camera's place: fold that place in, and the product is the tilted view's matrix.
    camera.projectionMatrix.fromArray(glClipMatrix(view)).multiply(camera.matrixWorld);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  }

  /** The sun's shadows cover the cells in view; the box is snapped so it does not creep while panning. */
  function shade(box) {
    if (!Number.isFinite(box.minX)) return;
    const snap = (v, step) => Math.round(v / step) * step;
    const cx = snap((box.minX + box.maxX) / 2, 2);
    const cz = snap((box.minZ + box.maxZ) / 2, 2);
    const half = Math.ceil((Math.hypot(box.maxX - box.minX, box.maxZ - box.minZ) / 2 + 4) / 4) * 4;
    sun.target.position.set(cx, 0, cz);
    sun.position.copy(SUN_FROM).multiplyScalar(half + 30).add(sun.target.position);
    const sc = sun.shadow.camera;
    sc.left = -half; sc.right = half; sc.top = half; sc.bottom = -half;
    sc.near = 1; sc.far = 2 * half + 60;
    sc.updateProjectionMatrix();
  }

  let pxW = 0;
  let pxH = 0;
  let pxRatio = 0;
  let stormNow = false;
  let ready = false;

  function render(t) {
    if (!ready) return;
    const time = motion ? t : 0;
    U.uTime.value = time;
    U.uWaterTime.value = time * (stormNow ? 2.4 : 1);
    renderer.render(scene, camera);
  }

  /**
   * A full repaint: the frame is the one drawGrid and drawTiltGrid take (its view must be a TiltView).
   * @param {number} t seconds
   */
  function draw(frame, t) {
    const { width, height, view } = frame;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    if (width !== pxW || height !== pxH || ratio !== pxRatio) {
      renderer.setPixelRatio(ratio);
      renderer.setSize(width, height, false);
      pxW = width; pxH = height; pxRatio = ratio;
    }
    stormNow = frame.weather === 'storm';
    const mood = stormNow ? STORM : CALM;
    sun.color.copy(mood.sun);
    sun.intensity = mood.power;
    hemi.color.copy(mood.sky);
    U.uStorm.value = stormNow ? 1 : 0;
    U.uDetail.value = Math.max(0, Math.min(1, (view.size - 14) / 14));
    canvas.classList.toggle('gl-storm', stormNow);
    aim(view);
    shade(fill(frame));
    ready = true;
    render(t);
  }

  return { canvas, draw, render };
}
