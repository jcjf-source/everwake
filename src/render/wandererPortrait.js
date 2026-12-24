/**
 * The wanderer's portrait in the picker (ui/wandererPicker.js), drawn from
 * the same 3D model as on the map (figureModels.js, look `player:<cloak>:<lantern>`),
 * so the picker shows the hood, pack, staff and lantern the player will see.
 *
 * One small WebGL renderer, made the first time a portrait is drawn and
 * shared by every picker; each portrait is rendered on it and copied onto
 * the picker's own 2D canvas. Where WebGL can't be had (or its context is
 * lost), `drawWandererPortrait` returns false and the picker draws the 2D
 * figure instead.
 */
import * as THREE from '../vendor/three.module.min.js';
import { buildModel, LANTERN_AT } from './figureModels.js';
import { wandererColours } from './wandererLook.js';

let gl = null;          // { renderer, scene, camera, mesh, lamp } once made; false if WebGL failed
const geometries = new Map();
/** How long after the last portrait its picture is let go (ms): some 17 MB on a phone, out of sight. The next asks for its size again. */
const REST_MS = 4000;
let rest = null;

function setUp() {
  if (gl !== null) return gl;
  try {
    const canvas = document.createElement('canvas');
    // The canvas fallback is a supported path. Check availability before
    // asking Three to initialise, which otherwise logs a renderer failure.
    const options = { antialias: true, alpha: true, stencil: false };
    const context = canvas.getContext('webgl2', options) ?? canvas.getContext('webgl', options);
    if (!context) { gl = false; return false; }
    const renderer = new THREE.WebGLRenderer({ canvas, context, ...options });
    renderer.setClearColor(0x000000, 0);
    // As the map (glTerrain.js), so the colours match it.
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.92;
    canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());

    const scene = new THREE.Scene();
    // The map's lights: sky and ground, a warm low sun, a weak cool fill from the other side.
    const sun = new THREE.DirectionalLight(0xffdfb0, 1.75);
    sun.position.set(-1, 1.4, 1.6);
    const fill = new THREE.DirectionalLight(0x8fa6c0, 0.32);
    fill.position.set(1.4, 0.8, -1);
    scene.add(new THREE.HemisphereLight(0x9fb4c4, 0x1c1e16, 0.6), sun, fill);

    const mat = new THREE.MeshStandardMaterial({ roughness: 0.82, flatShading: true, vertexColors: true });
    // Glowing parts (the lantern) give off their own light, as on the map (glFigures.js).
    mat.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aGlow; varying float vGlow;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = aGlow;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vGlow;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vGlow * 1.5;');
    };
    mat.customProgramCacheKey = () => 'everwake-portrait';
    const mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat);
    const lamp = new THREE.PointLight(0xffc27a, 0.9, 0.9, 2);
    mesh.add(lamp);
    lamp.position.set(LANTERN_AT.x, LANTERN_AT.y + 0.05, LANTERN_AT.z);
    scene.add(mesh);

    const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 20);
    camera.position.set(0, 0.62, 1.45);
    camera.lookAt(0, 0.33, 0);
    gl = { renderer, scene, camera, mesh, lamp };
  } catch {
    gl = false;
  }
  return gl;
}

/**
 * Draws wanderer look `w` ({ cloak, lantern }) onto `ctx`, filling a box of
 * `width` × `height` (CSS px) at `dpr` device pixels each.
 * @returns {boolean} false if it couldn't (no WebGL): draw the 2D figure instead.
 */
export function drawWandererPortrait(ctx, w, width, height, dpr = 1, angle = 0) {
  const g = setUp();
  if (!g || g.renderer.getContext().isContextLost()) return false;
  const look = wandererColours(w);
  let geo = geometries.get(look.model);
  if (!geo) {
    geo = buildModel(look.model);
    // The portrait only stands. The model's poses would be kept by the graphics card for every look tried on, some 6 MB
    // each and never freed (freeCanvas.js emptyPoseBuffers).
    geo.morphAttributes = {};
    // (A few looks are kept, for going back and forth.)
    if (geometries.size >= 4) {
      const [oldest, was] = geometries.entries().next().value;
      was.dispose();
      geometries.delete(oldest);
    }
    geometries.set(look.model, geo);
  }
  g.mesh.geometry = geo;
  // Start three-quarters towards the viewer. The lantern turns with the mesh.
  g.mesh.rotation.y = -1.1 + angle;
  g.mesh.updateMorphTargets(); // (none: a mesh made before its geometry has to be told)
  g.lamp.color.setHex(look.light);
  if (g.renderer.getPixelRatio() !== dpr) g.renderer.setPixelRatio(dpr);
  const canvas = g.renderer.domElement;
  if (canvas.width !== Math.floor(width * dpr) || canvas.height !== Math.floor(height * dpr)) {
    g.renderer.setSize(width, height, false);
  }
  g.camera.aspect = width / height;
  g.camera.updateProjectionMatrix();
  g.renderer.render(g.scene, g.camera);
  ctx.drawImage(g.renderer.domElement, 0, 0, width, height);
  clearTimeout(rest);
  rest = setTimeout(() => g.renderer.setSize(1, 1, false), REST_MS);
  return true;
}
