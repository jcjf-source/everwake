/**
 * The Lantern Skiff seen close to: on the deck view, in a sea battle and on her card in the shipyard.
 *
 * She is drawn in 3D onto a canvas of her own, which the sea's painted layer (voyageView.js) then lays on the
 * water. One renderer serves the page while the ship's screen is open, and is let go with it (`releaseSkiff`:
 * its shadow map and picture are some 45 MB). Her light follows the coast's sky (voyageSea.js `coastLight`), and her
 * lanterns take over as it darkens. Grain, weave and the twist of rope are worked out in the shader, so there
 * are no textures to load; the sails let the low sun through.
 *
 * What the shipyard has added shows on her: guns, harpoon, plating, silks, a shield for each refit, her banner
 * and the carving on her prow.
 */
import * as THREE from '../vendor/three.module.min.js';
import { SKIFF } from './skiffModel.js';
import { coastLight } from './voyageSea.js';
import { BANNERS } from '../data/banners.js';
import { PROW_SHAPES } from './voyageArt.js';
import { strikeStage } from './freeCanvas.js';
import { stageAhead } from './linkAhead.js';

/** Her length and height in model units, bowsprit lantern and pennant included, and where her waterline crosses the picture. */
const FRAME = Object.freeze({ width: 3.3, height: 2.75, below: 0.42 });
/** How far the bow is turned towards us, and how far above her we stand (radians). */
const TURN = 0.42;
const PITCH = 0.2;
const DISTANCE = 11;

const SURFACE = {
  vDecl: `
    attribute vec2 aGrain; attribute vec2 aWind; attribute vec2 aMat; attribute float aKind; attribute float aGlow;
    uniform float uTime; uniform float uGust;
    varying vec2 vGrain; varying vec2 vMat; varying float vKind; varying float vGlow; varying float vOpen;`,
  // Cloth streams aft from where it is held. The same move is made in the shadow's pass.
  move: `
    float loose = aWind.x;
    transformed.z += loose * uGust * (.055 * sin(uTime * 5.2 + position.x * 9.) + .03 * sin(uTime * 8.3 + position.x * 15. + position.y * 4.));
    transformed.y += loose * loose * uGust * .035 * sin(uTime * 4.1 + position.x * 7.);`,
  fDecl: `
    uniform vec3 uSun; uniform vec3 uSunColour; uniform float uLamps;
    varying vec2 vGrain; varying vec2 vMat; varying float vKind; varying float vGlow; varying float vOpen;
    float relief = 0.;
    float hash21(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
    float soft21(vec2 p) {
      vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
      return mix(mix(hash21(i), hash21(i + vec2(1., 0.)), f.x), mix(hash21(i + vec2(0., 1.)), hash21(i + vec2(1.)), f.x), f.y);
    }
    // Fine detail fades before it is smaller than a pixel.
    float seen(vec2 p) { vec2 w = fwidth(p); return 1. - smoothstep(.35, 1.1, max(w.x, w.y)); }`,
  fColor: `
    if (vKind < 1.5) {
      vec2 g = vGrain * vec2(5., 85.);
      g.y += 2.2 * soft21(vGrain * vec2(4., 13.));
      float fibre = soft21(g) - .5;
      float fine = soft21(g * vec2(2.3, 3.1)) - .5;
      float knot = smoothstep(.80, .93, soft21(vGrain * vec2(7., 24.) + 7.));
      float much = vKind < .5 ? 1. : .38;
      relief = (fibre * seen(g) + .5 * fine * seen(g * vec2(2.3, 3.1))) * much;
      diffuseColor.rgb *= 1. + much * (.36 * fibre * seen(g) + .22 * fine * seen(g * vec2(2.3, 3.1)) - .30 * knot);
      // Paint has rubbed through to pale wood here and there.
      if (vKind > .5) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.42, .27, .15), .5 * smoothstep(.82, .94, soft21(vGrain * vec2(24., 120.))) * seen(vGrain * vec2(24., 120.)));
    } else if (vKind < 2.5) {
      vec2 g = vGrain * 150.;
      float weave = sin(g.x * 3.14159) * sin(g.y * 3.14159) * seen(g);
      float crease = soft21(vGrain * vec2(9., 3.)) - .5;
      relief = .12 * weave + 1.3 * crease;
      diffuseColor.rgb *= 1. + .035 * weave + .16 * crease;
    } else if (vKind < 3.5) {
      float lay = fract(vGrain.x * 55. + vGrain.y * 40.);
      float strand = abs(lay * 2. - 1.) * seen(vec2(vGrain.x * 55.));
      relief = -1.2 * strand;
      diffuseColor.rgb *= 1.06 - .42 * strand * strand;
    } else if (vKind < 4.5) {
      relief = .28 * (soft21(vGrain * 90.) - .5) * seen(vGrain * 90.);
      diffuseColor.rgb *= .84 + .32 * soft21(vGrain * 28.);
    }`,
  fRoughness: 'roughnessFactor = clamp(vMat.x + .22 * relief, .18, 1.);',
  fMetalness: 'metalnessFactor = vMat.y;',
  fNormal: `{
      vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition);
      vec3 r1 = cross(dy, normal), r2 = cross(normal, dx);
      float det = dot(dx, r1);
      vec3 slope = sign(det) * (dFdx(relief) * r1 + dFdy(relief) * r2) * .0022;
      normal = normalize(abs(det) * normal - slope);
    }`,
  fEmissive: `
    // The flame is white at its heart and amber at the edge of the glass.
    if (vKind > 4.5) {
      float heart = pow(max(0., dot(normal, normalize(vViewPosition))), 4.);
      totalEmissiveRadiance += (vGlow > .9 ? mix(vec3(.80, .20, .018), vec3(1.35, .60, .12), heart) : vec3(.80, .27, .03)) * uLamps;
      diffuseColor.rgb *= 0.;
    }`,
  // Sun through canvas; and no light from the sky in the depths of the hull.
  fLight: `
    reflectedLight.indirectDiffuse *= .35 + .65 * vOpen;
    reflectedLight.indirectSpecular *= vOpen * vOpen;
    if (vKind > 1.5 && vKind < 2.5) {
      float through = pow(max(0., dot(-normal, uSun)), .8);
      reflectedLight.directDiffuse += diffuseColor.rgb * uSunColour * through * vec3(.40, .27, .15);
    }`,
};

function surface(uniforms) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.FrontSide });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    const put = (stage, chunk, code) => {
      if (!s[stage].includes(`#include <${chunk}>`)) throw new Error(`no ${chunk} to add to`);
      s[stage] = s[stage].replace(`#include <${chunk}>`, `#include <${chunk}>\n${code}`);
    };
    put('vertexShader', 'common', SURFACE.vDecl);
    put('vertexShader', 'begin_vertex', `${SURFACE.move}\nvGrain = aGrain; vMat = aMat; vKind = aKind; vGlow = aGlow; vOpen = aWind.y;`);
    put('fragmentShader', 'common', SURFACE.fDecl);
    put('fragmentShader', 'color_fragment', SURFACE.fColor);
    put('fragmentShader', 'roughnessmap_fragment', SURFACE.fRoughness);
    put('fragmentShader', 'metalnessmap_fragment', SURFACE.fMetalness);
    put('fragmentShader', 'normal_fragment_maps', SURFACE.fNormal);
    put('fragmentShader', 'emissivemap_fragment', SURFACE.fEmissive);
    put('fragmentShader', 'lights_fragment_end', SURFACE.fLight);
  };
  return mat;
}

/** A shape drawn as `M x y L … Q …`, cut from a board. */
function carving(path) {
  const shape = new THREE.Shape();
  for (const [, op, rest] of path.matchAll(/([MLQZ])([^MLQZ]*)/g)) {
    const n = (rest.match(/-?[\d.]+/g) ?? []).map(Number);
    const step = op === 'Q' ? 4 : 2;
    for (let i = 0; i < n.length; i += step) {
      if (op === 'M' && !i) shape.moveTo(n[0], -n[1]);
      else if (op === 'Q') shape.quadraticCurveTo(n[i], -n[i + 1], n[i + 2], -n[i + 3]);
      else shape.lineTo(n[i], -n[i + 1]);
    }
  }
  return new THREE.ExtrudeGeometry(shape, { depth: 5, bevelEnabled: true, bevelSize: 1.3, bevelThickness: 1.6, bevelSegments: 2, curveSegments: 6 }).translate(0, 0, -2.5);
}

/** The battle stage keeps her for the whole page. A crossing has a shorter
 * life and owns copies it can release when the captain closes the view. */
export function rigSkiff(swing, uniforms, waterline = null, depth = undefined) {
  const mat = surface(uniforms);
  if (waterline) mat.clippingPlanes = [waterline];
  const meshOf = key => depth ? SKIFF.get(key) : SKIFF.get(key).clone();
  const parts = {};
  function add(name, of = mat) {
    const mesh = new THREE.Mesh(meshOf(name), of);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.customDepthMaterial = depth;
    mesh.frustumCulled = false;
    swing.add(mesh);
    return mesh;
  }
  add('skiff');
  for (const id of ['Guns', 'Harpoon', 'Plates', 'Silks']) parts[id] = add('skiff' + id);
  // Banner, shields and prow are white in the file or cut here, and take a colour.
  const dyed = () => { const m = surface(uniforms); m.color = new THREE.Color(1, 1, 1); return m; };
  // (Only the cloth takes the dye: the staff keeps its own wood.)
  const bannerMat = dyed();
  const compile = bannerMat.onBeforeCompile;
  bannerMat.onBeforeCompile = (s) => { compile(s); s.fragmentShader = s.fragmentShader.replace('vec4 diffuseColor = vec4( diffuse, opacity );', 'vec4 diffuseColor = vec4( vKind > 1.5 && vKind < 2.5 ? diffuse : vec3(1.), opacity );'); };
  parts.Banner = add('skiffBanner', bannerMat);
  const shieldMats = [0x196166, 0xae482d].map((hex) => {
    const m = dyed();
    m.color.setHex(hex).convertSRGBToLinear();
    const first = m.onBeforeCompile;
    m.onBeforeCompile = (s) => { first(s); s.fragmentShader = s.fragmentShader.replace('vec4 diffuseColor = vec4( diffuse, opacity );', 'vec4 diffuseColor = vec4( vKind < 1.5 ? diffuse : vec3(1.), opacity );'); };
    return m;
  });
  const shields = Array.from({ length: 6 }, (_, i) => {
    const pair = new THREE.Group();
    for (const side of [-1, 1]) {
      const mesh = new THREE.Mesh(meshOf('skiffShield'), shieldMats[i % 2]);
      // Along the painted strake, following the sheer.
      const x = -0.50 + i * 0.125;
      mesh.position.set(x, 0.262 + 0.23 * (x + 0.02) ** 2, side * (0.392 - 0.20 * (x + 0.02) ** 2));
      mesh.rotation.y = side < 0 ? Math.PI : 0;
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.customDepthMaterial = depth;
      pair.add(mesh);
    }
    swing.add(pair);
    return pair;
  });
  const prow = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ roughness: 0.42, metalness: 0.15 }));
  prow.position.set(1.10, 0.47, 0);
  prow.scale.setScalar(0.0062);
  prow.castShadow = prow.receiveShadow = true;
  swing.add(prow);
  const stud = new THREE.SphereGeometry(0.013, 10, 8);
  const gilt = new THREE.MeshStandardMaterial({ color: 0xffc068, roughness: 0.3, metalness: 0.8 });
  const studs = Array.from({ length: 8 }, (_, i) => {
    const pair = new THREE.Group();
    for (const side of [-1, 1]) { const m = new THREE.Mesh(stud, gilt); m.position.set(0.93 - i * 0.045, 0.475 - i * 0.016, side * (0.085 + i * 0.027)); pair.add(m); }
    swing.add(pair);
    return pair;
  });
  let carved = null;

  /** Everything the shipyard has done to her. */
  function dress(s) {
    const ranks = s?.ranks ?? {};
    parts.Guns.visible = !!ranks.guns;
    parts.Harpoon.visible = !!ranks.point;
    parts.Plates.visible = !!ranks.keel;
    parts.Silks.visible = ranks.silks >= 2;
    parts.Banner.visible = s?.banner != null;
    if (parts.Banner.visible) bannerMat.color.set(BANNERS[s.banner].colour).convertSRGBToLinear();
    shields.forEach((m, i) => { m.visible = i < (s?.refits?.[0] ?? 0); });
    const figure = s?.prow ?? null;
    prow.visible = figure !== null;
    studs.forEach((m, i) => { m.visible = figure !== null && i < (s.carvings?.[figure] ?? 0); });
    if (figure !== null && figure !== carved) {
      prow.geometry.dispose();
      prow.geometry = carving(PROW_SHAPES[figure]);
      prow.material.color.set(BANNERS[figure].colour).convertSRGBToLinear();
      carved = figure;
    }
  }
  return { mat, bannerMat, dress };
}

/** The sky and the sea she reflects, as a room round her. */
function surroundings(renderer) {
  const scene = new THREE.Scene();
  const uniforms = { haze: { value: new THREE.Color() }, zenith: { value: new THREE.Color() }, sun: { value: new THREE.Color() }, sea: { value: new THREE.Color() } };
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(20, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, uniforms,
    vertexShader: 'varying vec3 way; void main(){ way = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec3 way; uniform vec3 haze, zenith, sun, sea;
      void main(){ vec3 d = normalize(way);
        vec3 c = d.y > 0. ? mix(haze, zenith, smoothstep(0., .6, d.y)) : mix(haze * .55, sea, smoothstep(0., .35, -d.y));
        c += sun * 5. * pow(max(0., dot(d, normalize(vec3(-.62, .26, -.74)))), 60.);
        gl_FragColor = vec4(c, 1.); }`,
  })));
  const pmrem = new THREE.PMREMGenerator(renderer);
  let made = null;
  const reflect = (light) => {
    uniforms.haze.value.copy(light.haze); uniforms.zenith.value.copy(light.zenith);
    uniforms.sun.value.copy(light.sun); uniforms.sea.value.copy(light.sea);
    const next = pmrem.fromScene(scene, 0.03);
    made?.dispose();
    made = next;
    return next.texture;
  };
  reflect.dispose = () => { made?.dispose(); pmrem.dispose(); for (const o of scene.children) { o.geometry.dispose(); o.material.dispose(); } };
  return reflect;
}

const OPTIONS = { antialias: true, alpha: true };
// A painted hull is a supported path. Three reports an error if it has to discover missing WebGL itself.
function context() {
  const canvas = document.createElement('canvas');
  return canvas.getContext('webgl2', OPTIONS) ?? canvas.getContext('webgl', OPTIONS);
}

function build(context) {
  if (!context) return null;
  const { canvas } = context;
  const renderer = new THREE.WebGLRenderer({ canvas, context, ...OPTIONS });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.outputEncoding = THREE.sRGBEncoding ?? renderer.outputEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.92;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setClearColor(0, 0);
  // What is under the water is not drawn.
  const waterline = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0.012);
  renderer.localClippingEnabled = true;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(20, FRAME.width / FRAME.height, 1, 40);
  const uniforms = { uTime: { value: 0 }, uGust: { value: 1 }, uSun: { value: new THREE.Vector3() }, uSunColour: { value: new THREE.Color() }, uLamps: { value: 1 } };
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  depth.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aWind; uniform float uTime; uniform float uGust;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${SURFACE.move}`);
  };

  // `swing` heels and pitches her; `ship` turns her on the spot.
  const ship = new THREE.Group();
  const swing = new THREE.Group();
  ship.add(swing);
  scene.add(ship);
  const { mat, bannerMat, dress } = rigSkiff(swing, uniforms, waterline, depth);

  // Water breaking along her side.
  const foamUniforms = { uTime: uniforms.uTime, uPace: { value: 0 }, uTint: { value: new THREE.Color() } };
  const foam = new THREE.Mesh(SKIFF.get('skiffFoam'), new THREE.ShaderMaterial({
    uniforms: foamUniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'attribute vec2 aGrain; varying vec2 g; varying vec3 at; void main(){ g = aGrain; at = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec2 g; varying vec3 at; uniform float uTime, uPace; uniform vec3 uTint;
      float h(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      void main(){
        vec2 p = vec2(at.x * 7. + uTime * (.5 + 3.4 * uPace), at.z * 11.);
        float froth = n(p) * .6 + n(p * 2.7 + 3.) * .4;
        float reach = mix(.46, .95, uPace * (.55 + .45 * smoothstep(-.9, .8, at.x)));
        float a = (1. - smoothstep(reach * .25, reach, g.y + (froth - .5) * .7)) * smoothstep(.28, .55, froth + .16 * uPace);
        gl_FragColor = vec4(uTint, a * .86);
        #include <encodings_fragment>
      }`,
  }));
  foam.renderOrder = 2;
  ship.add(foam);

  const sun = new THREE.DirectionalLight(0xffffff, 3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -1.9, right: 1.9, top: 1.7, bottom: -1.7, near: 1, far: 12 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.008;
  sun.shadow.radius = 2.5;
  sun.target.position.set(0, 0.8, 0);
  const fill = new THREE.DirectionalLight(0xffffff, 1);
  fill.position.set(-3.5, 3.4, 5);
  const sky = new THREE.HemisphereLight(0xffffff, 0x224455, 0.6);
  scene.add(sun, sun.target, fill, sky);
  const lamp = new THREE.PointLight(0xffa544, 1, 2.6, 2);
  lamp.position.set(1.41, 0.52, 0);
  const cabin = new THREE.PointLight(0xffa040, 1, 0.9, 2);
  cabin.position.set(-0.40, 0.42, 0.02);
  const astern = new THREE.PointLight(0xffa544, 1, 1.2, 2);
  astern.position.set(-1.055, 0.66, 0);
  swing.add(lamp, cabin, astern);

  // A soft bloom about each flame, laid on last.
  const halo = document.createElement('canvas');
  halo.width = halo.height = 128;
  const h = halo.getContext('2d');
  const g = h.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,214,140,.85)'); g.addColorStop(0.18, 'rgba(255,170,72,.40)'); g.addColorStop(0.5, 'rgba(255,130,40,.10)'); g.addColorStop(1, 'rgba(255,120,30,0)');
  h.fillStyle = g; h.fillRect(0, 0, 128, 128);
  const glowMap = new THREE.CanvasTexture(halo);
  const blooms = [[lamp.position, 0.95], [astern.position, 0.5]].map(([at, size]) => {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowMap, transparent: true, depthWrite: false, depthTest: false, toneMapped: false }));
    sprite.position.copy(at);
    sprite.renderOrder = 5;
    swing.add(sprite);
    return { sprite, size };
  });

  const around = surroundings(renderer);
  let mood = '';
  const vec = (a) => new THREE.Color(a[0], a[1], a[2]);
  function lightFor(region, storm, dark) {
    const key = [region, storm.toFixed(2), dark.toFixed(2)].join();
    if (key === mood) return;
    mood = key;
    const [haze, zenith, sunlight, crest] = coastLight(region).map(vec);
    const grey = new THREE.Color(0.40, 0.52, 0.60);
    haze.lerp(grey, storm * 0.85);
    zenith.lerp(new THREE.Color(0.05, 0.09, 0.14), storm);
    const day = 1 - 0.72 * Math.max(storm, dark);
    scene.environment = around({ haze, zenith, sun: sunlight.clone().multiplyScalar(1 - 0.94 * storm), sea: crest.clone().multiplyScalar(0.35) });
    mat.envMapIntensity = bannerMat.envMapIntensity = 0.5;
    sun.color.copy(sunlight);
    sun.intensity = 4.6 * day;
    fill.color.copy(haze).lerp(new THREE.Color(1, 1, 1), 0.45);
    fill.intensity = 0.72 * (1 - 0.45 * storm) * (1 - 0.3 * dark);
    sky.color.copy(zenith).lerp(haze, 0.4);
    sky.groundColor.copy(crest).multiplyScalar(0.6);
    sky.intensity = 0.42;
    uniforms.uSunColour.value.copy(sunlight).multiplyScalar(2.6 * day);
    foamUniforms.uTint.value.setRGB(0.80, 0.90, 0.88).multiplyScalar(1 - 0.35 * Math.max(storm, dark));
  }

  const look = new THREE.Vector3(0.14, FRAME.height / 2 - FRAME.below, 0);
  /**
   * Draw her `width` pixels across the frame. `turn`: 0 with her bow to the right, 1 to the left, between them as she
   * comes about; `angle`: how far she is turned towards us from side on. `roll` is the slope of the sea under her on the screen.
   */
  function draw({ width, t = 0, ship: s = null, turn = 0, roll = 0, pace = 0, region = 0, storm = 0, dark = 0, listing = 0, pitch = PITCH, angle = TURN }) {
    const w = Math.max(16, Math.min(2200, Math.round(width)));
    const tall = Math.round(w * FRAME.height / FRAME.width);
    if (canvas.width !== w || canvas.height !== tall) renderer.setSize(w, tall, false);
    dress(s);
    lightFor(region, storm, dark);
    uniforms.uTime.value = t;
    uniforms.uGust.value = 0.55 + 0.45 * pace + 0.7 * storm;
    foamUniforms.uPace.value = pace;
    ship.rotation.y = -(angle + (Math.PI - 2 * angle) * turn);
    // She sails on whichever tack shows us the full of her sail, and goes about as her bow comes past us.
    const tack = turn < 0.5 ? -1 : 1;
    swing.scale.z = foam.scale.z = tack;
    // Side on, the sea's slope lifts her bow or stern; she rolls a little of herself, and heels to the wind.
    const facing = Math.cos(ship.rotation.y);
    swing.rotation.set(0.035 * Math.sin(t * 1.15) - 0.035 * pace - listing * 0.17, 0, -roll * facing * 0.8 + 0.018 * Math.sin(t * 0.9 + 1) + 0.02 * pace);
    swing.position.y = 0.012 * Math.sin(t * 1.4) - listing * 0.05;
    camera.position.set(look.x, look.y + Math.sin(pitch) * DISTANCE, Math.cos(pitch) * DISTANCE);
    camera.lookAt(look);
    camera.fov = 2 * Math.atan(FRAME.height / 2 / DISTANCE) * 180 / Math.PI;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    // The sun stands low, astern and beyond her, as it does over the sea.
    sun.position.set(-3.9, 3.7, -2.6);
    uniforms.uSun.value.copy(sun.position).normalize().transformDirection(camera.matrixWorldInverse);
    const flame = 1 + (t ? 0.07 * Math.sin(t * 7.3) + 0.05 * Math.sin(t * 11.9 + 1) + 0.04 * Math.sin(t * 3.1) : 0);
    const night = Math.max(storm * 0.8, dark);
    lamp.intensity = (1.3 + 2.6 * night) * flame;
    cabin.intensity = 0.5 + 0.8 * night;
    astern.intensity = (0.5 + 0.9 * night) * flame;
    uniforms.uLamps.value = (1.15 + 0.5 * night) * flame;
    for (const { sprite, size } of blooms) {
      sprite.scale.setScalar(size * (0.8 + 0.5 * night) * flame);
      sprite.material.opacity = 0.62 + 0.3 * night;
    }
    renderer.render(scene, camera);
    return canvas;
  }
  return {
    draw,
    lost: () => renderer.getContext().isContextLost(),
    dispose: () => strikeStage({ canvas, renderer, scene, others: [around, glowMap] }),
    strike: () => strikeStage({ renderer, scene, others: [around, glowMap] }),
  };
}

let stage, coming = null;
/** The one renderer, made when she is next seen close to; null where she cannot be drawn in 3D. */
export function skiffStage() {
  if (stage === undefined) {
    try { stage = SKIFF ? build(context()) : null; } catch (err) { console.warn('Lantern Skiff: using the painted boat', err); stage = null; }
  }
  return stage?.lost() ? null : stage;
}
/** Can she be drawn now without holding up the page? (Or not at all.) */
export const skiffReady = () => stage !== undefined;
/** Make the renderer so that the page doesn't wait for it, to draw her with `options` (as drawSkiff). It need not come
 * to that: whoever draws her meanwhile, or where this can't be done, has one made at once as always. */
export function skiffAhead(options) {
  if (stage !== undefined || !SKIFF) return Promise.resolve();
  if (coming) return coming;
  const gl = context();
  if (!gl) return Promise.resolve();
  const wanted = () => coming === mine && stage === undefined;
  const mine = stageAhead(gl, () => build(gl), (made) => made.draw({ width: 16, ...options }),
    () => new Promise((r) => setTimeout(() => r(wanted()), 12))).then((made) => {
    if (wanted() && made) stage = made;
    else made?.dispose();
    if (coming === mine) coming = null;
  });
  return coming = mine;
}
/** The ship's screen is closed: give back what the renderer holds. The next look at her makes another. */
export function releaseSkiff() {
  coming = null;
  if (!stage) return; // (never made, or it can't be: that need not be found out again)
  stage.dispose();
  stage = undefined;
}

/**
 * Lay her on `c` with the middle of her waterline at (x, y), `unit` pixels to a model unit (she is about two long,
 * and two high). False if she could not be drawn: paint her instead.
 */
export function drawSkiff(c, x, y, unit, options) {
  const s = skiffStage();
  if (!s) return false;
  const { a, b } = c.getTransform();
  const image = s.draw({ ...options, width: FRAME.width * unit * Math.hypot(a, b) });
  // Her shadow and a broken reflection hold her down on the water.
  c.save();
  c.translate(x, y);
  c.save();
  c.scale(1, 0.16);
  const shade = c.createRadialGradient(0, 0, 0.2 * unit, 0, 0, 1.25 * unit);
  shade.addColorStop(0, 'rgba(0,18,30,.62)');
  shade.addColorStop(1, 'rgba(0,18,30,0)');
  c.fillStyle = shade;
  c.fillRect(-1.3 * unit, -1.3 * unit, 2.6 * unit, 2.6 * unit);
  c.restore();
  c.globalAlpha = 0.17;
  const strips = 14;
  for (let i = 0; i < strips; i++) {
    // Strips of her picture from the waterline up, laid from the waterline down and shaken by the waves.
    const from = image.height * (1 - FRAME.below / FRAME.height) * (1 - (i + 1) / strips * 0.62);
    const tall = image.height * (1 - FRAME.below / FRAME.height) * 0.62 / strips;
    const deep = 0.05 * unit;
    c.save();
    c.translate((0.02 + 0.004 * i) * unit * Math.sin((options?.t ?? 0) * 2.3 + i * 1.7), (i + 1) * deep);
    c.scale(1, -1);
    c.globalAlpha = 0.20 * (1 - i / strips);
    c.drawImage(image, 0, from, image.width, tall, -(FRAME.width / 2 + 0.14) * unit, 0, FRAME.width * unit, deep);
    c.restore();
  }
  c.restore();
  c.drawImage(image, x - (FRAME.width / 2 + 0.14) * unit, y - (FRAME.height - FRAME.below) * unit, FRAME.width * unit, FRAME.height * unit);
  return true;
}
