/**
 * Screen-space WebGL weather overlay pass rendered inside glTerrain's WebGL
 * context, eliminating the extra animated full-screen 2D canvas and per-frame
 * texture upload/compositing on mobile devices.
 *
 * Uses the exact same look parameters, blend curve and lightning schedule as
 * render/weatherArt.js (weatherLook, blendLooks, lightningAt):
 *  - One full-screen shader pass combines sky darkening, Wakestorm red sky &
 *    sweeping light bands, drifting cloud shadows, far-edge mist, rolling fog
 *    banks and lightning flashes (zero multi-pass overdraw).
 *  - One instanced GPU pass draws far and near rain streaks (zero per-frame
 *    CPU drop loop or buffer upload).
 *  - One lightweight dynamic line pass draws lightning bolts during the brief
 *    0.45 s flash only.
 */
import * as THREE from '../vendor/three.module.min.js';
import { hashCoords } from '../core/hash.js';
import { weatherLook, blendLooks, lightningAt } from './weatherArt.js';

const MAX_DROPS = 520;
const RAIN_DROPS = 260;
const FALL_SPEED = 900;
const WIND = 0.32;

const ATMOS_VERT = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

/**
 * Single-pass atmospheric composite matching weatherArt.js:
 * `px` is in CSS-pixel coordinates with y = 0 at the top of the screen.
 */
const ATMOS_FRAG = `
  precision mediump float;
  varying vec2 vUv;
  uniform vec2 uRes;
  uniform float uTime;
  uniform float uMotion;
  uniform float uSky;
  uniform float uClouds;
  uniform float uMist;
  uniform float uFog;
  uniform float uRed;
  uniform float uFlash;
  uniform vec4 uCloudHash[4];
  uniform vec4 uFogHashA[7];
  uniform vec2 uFogHashB[7];

  vec4 over(vec4 dst, vec3 col, float a) {
    a = clamp(a, 0.0, 1.0);
    // Source-over in straight-alpha output (accumulated premultiplied, un-premultiplied at end).
    return vec4(col * a + dst.rgb * (1.0 - a), a + dst.a * (1.0 - a));
  }

  void main() {
    float w = uRes.x;
    float h = uRes.y;
    // Top-down CSS pixel coordinates (matching 2D canvas).
    float yNorm = 1.0 - vUv.y;
    vec2 px = vec2(vUv.x * w, yNorm * h);
    float time = uMotion > 0.5 ? uTime : 0.0;
    vec4 acc = vec4(0.0);

    // 1. Dark sky over the far side of the map.
    if (uSky > 0.001) {
      float a;
      vec3 c;
      if (yNorm < 0.4) {
        float k = yNorm / 0.4;
        c = mix(vec3(6.0, 10.0, 15.0), vec3(10.0, 16.0, 24.0), k) / 255.0;
        a = mix(0.72, 0.22, k) * uSky;
      } else {
        float k = (yNorm - 0.4) / 0.6;
        c = vec3(10.0, 16.0, 24.0) / 255.0;
        a = mix(0.22, 0.12, k) * uSky;
      }
      acc = over(acc, c, a);
    }

    // 2. Wakestorm red breathing sky + rolling bands.
    if (uRed > 0.001) {
      float breath = uMotion > 0.5 ? 0.5 + 0.5 * sin(time * 1.3) : 0.5;
      float a;
      vec3 c;
      if (yNorm < 0.45) {
        float k = yNorm / 0.45;
        c = mix(vec3(150.0, 18.0, 12.0), vec3(120.0, 20.0, 16.0), k) / 255.0;
        a = mix(0.5 + 0.15 * breath, 0.2 + 0.08 * breath, k) * uRed;
      } else {
        float k = (yNorm - 0.45) / 0.55;
        c = mix(vec3(120.0, 20.0, 16.0), vec3(90.0, 14.0, 12.0), k) / 255.0;
        a = mix(0.2 + 0.08 * breath, 0.14 + 0.05 * breath, k) * uRed;
      }
      acc = over(acc, c, a);
      if (uMotion > 0.5) {
        for (int i = 0; i < 2; i++) {
          float by = mod(time * 70.0 + float(i) * h * 0.6, h * 1.2) - h * 0.1;
          float d = abs(px.y - by) / 60.0;
          if (d < 1.0) acc = over(acc, vec3(1.0, 90.0 / 255.0, 60.0 / 255.0), (1.0 - d) * 0.08 * uRed);
        }
      }
    }

    // 3. Cloud shadows: 4 big soft dark patches drifting with the wind.
    if (uClouds > 0.001) {
      float reach = w + 600.0;
      float big = max(w, h);
      vec3 dark = vec3(4.0, 7.0, 10.0) / 255.0;
      for (int i = 0; i < 4; i++) {
        vec4 ch = uCloudHash[i];
        float r = big * (0.28 + 0.12 * ch.x);
        float cx = mod(ch.y * reach + time * (14.0 + 8.0 * float(i)), reach) - 300.0;
        float cy = h * (0.15 + 0.7 * ch.z);
        float d = length(px - vec2(cx, cy)) / r;
        if (d < 1.0) acc = over(acc, dark, (1.0 - d) * 0.32 * uClouds);
      }
    }

    // 4. Far-edge mist.
    if (uMist > 0.001 && yNorm < 0.3) {
      float a = (1.0 - yNorm / 0.3) * min(0.5, 0.16 * uMist);
      acc = over(acc, vec3(150.0, 168.0, 184.0) / 255.0, a);
    }

    // 5. Fog veil + 7 rolling soft elliptical banks (single pass, zero overdraw!).
    if (uFog > 0.001) {
      float va = yNorm < 0.55
        ? mix(0.42, 0.16, yNorm / 0.55)
        : mix(0.16, 0.10, (yNorm - 0.55) / 0.45);
      acc = over(acc, vec3(196.0, 206.0, 212.0) / 255.0, va * uFog);
      float span = w + 800.0;
      vec3 fc = vec3(214.0, 222.0, 226.0) / 255.0;
      for (int i = 0; i < 7; i++) {
        vec4 fa = uFogHashA[i];
        vec2 fb = uFogHashB[i];
        float fw = w * (0.5 + 0.4 * fa.x);
        float fh = h * (0.1 + 0.08 * fa.y);
        float fx = mod(fa.z * span + time * (6.0 + 5.0 * fa.w), span) - 400.0;
        float fy = h * (0.08 + 0.85 * fb.x) + sin(time * 0.2 + float(i)) * 6.0;
        vec2 delta = (px - vec2(fx, fy)) / vec2(fw * 0.5, fh * 0.5);
        float d = length(delta);
        if (d < 1.0) acc = over(acc, fc, (1.0 - d) * 0.3 * uFog);
      }
    }

    // 6. Lightning flash.
    if (uFlash > 0.001) {
      acc = over(acc, vec3(200.0, 214.0, 255.0) / 255.0, 0.22 * uFlash);
    }

    if (acc.a <= 0.001) discard;
    gl_FragColor = vec4(acc.rgb / acc.a, acc.a);
  }
`;

const RAIN_VERT = `
  attribute vec3 aSeed; // x: depth, y: ySeed, z: xSeed
  uniform vec2 uRes;
  uniform float uTime;
  uniform float uMotion;
  uniform float uSpeed;
  uniform float uWind;
  uniform float uRain;
  varying float vAlpha;
  varying float vNear;

  void main() {
    float w = uRes.x;
    float h = uRes.y;
    float time = uMotion > 0.5 ? uTime : 0.0;
    float depth = aSeed.x;
    float len = (10.0 + 22.0 * depth) * (0.4 + 0.6 * uSpeed);
    float spd = ${FALL_SPEED.toFixed(1)} * uSpeed * (0.55 + 0.45 * depth);
    float span = h + 80.0;
    float y = mod(aSeed.y * span + time * spd, span) - 40.0;
    float x = mod(aSeed.z * (w + 200.0) + (y + 40.0) * uWind, w + 200.0) - 100.0;

    float isNear = step(0.6, depth);
    float halfW = mix(0.55, 0.85, isNear);
    vec2 dir = normalize(vec2(uWind, 1.0));
    vec2 perp = vec2(-dir.y, dir.x);
    // position.x in [-1, 1] across width, position.y in [0, 1] along drop length
    vec2 p = vec2(x, y) + dir * (position.y * len) + perp * (position.x * halfW);

    vec2 ndc = vec2((p.x / w) * 2.0 - 1.0, 1.0 - (p.y / h) * 2.0);
    gl_Position = vec4(ndc, 0.0, 1.0);
    vNear = isNear;
    vAlpha = mix(0.28, 0.42, isNear) * uRain;
  }
`;

const RAIN_FRAG = `
  precision mediump float;
  varying float vAlpha;
  varying float vNear;
  void main() {
    vec3 col = mix(vec3(196.0, 212.0, 226.0), vec3(206.0, 220.0, 232.0), vNear) / 255.0;
    gl_FragColor = vec4(col, vAlpha);
  }
`;

/** Creates the WebGL screen-space weather overlay rendered on top of the terrain scene. */
export function createGlWeather({ motion = true, rainScale = 1 } = {}) {
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const cloudHash = Array.from({ length: 4 }, (_, i) => new THREE.Vector4(
    hashCoords(i, 1, 910), hashCoords(i, 2, 911), hashCoords(i, 3, 912), 0,
  ));
  const fogHashA = Array.from({ length: 7 }, (_, i) => new THREE.Vector4(
    hashCoords(i, 1, 940), hashCoords(i, 2, 941), hashCoords(i, 3, 942), hashCoords(i, 4, 943),
  ));
  const fogHashB = Array.from({ length: 7 }, (_, i) => new THREE.Vector2(
    hashCoords(i, 5, 944), 0,
  ));

  const atmosUniforms = {
    uRes: { value: new THREE.Vector2(1, 1) },
    uTime: { value: 0 },
    uMotion: { value: motion ? 1 : 0 },
    uSky: { value: 0 },
    uClouds: { value: 0 },
    uMist: { value: 0 },
    uFog: { value: 0 },
    uRed: { value: 0 },
    uFlash: { value: 0 },
    uCloudHash: { value: cloudHash },
    uFogHashA: { value: fogHashA },
    uFogHashB: { value: fogHashB },
  };
  const atmosMat = new THREE.ShaderMaterial({
    uniforms: atmosUniforms,
    vertexShader: ATMOS_VERT,
    fragmentShader: ATMOS_FRAG,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const atmosQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), atmosMat);
  atmosQuad.frustumCulled = false;
  atmosQuad.renderOrder = 1;
  scene.add(atmosQuad);

  // Instanced rain streaks: a 2-triangle quad per drop, positions computed purely in vertex shader.
  const rainGeo = new THREE.InstancedBufferGeometry();
  rainGeo.setAttribute('position', new THREE.Float32BufferAttribute([
    -1, 0, 0, 1, 0, 0, 1, 1, 0,
    -1, 0, 0, 1, 1, 0, -1, 1, 0,
  ], 3));
  const seeds = new Float32Array(MAX_DROPS * 3);
  for (let i = 0; i < MAX_DROPS; i++) {
    seeds[i * 3] = hashCoords(i, 4, 920);
    seeds[i * 3 + 1] = hashCoords(i, 5, 921);
    seeds[i * 3 + 2] = hashCoords(i, 6, 922);
  }
  rainGeo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 3));
  rainGeo.instanceCount = 0;

  const rainUniforms = {
    uRes: atmosUniforms.uRes,
    uTime: atmosUniforms.uTime,
    uMotion: atmosUniforms.uMotion,
    uSpeed: { value: 1 },
    uWind: { value: 0 },
    uRain: { value: 0 },
  };
  const rainMat = new THREE.ShaderMaterial({
    uniforms: rainUniforms,
    vertexShader: RAIN_VERT,
    fragmentShader: RAIN_FRAG,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const rainMesh = new THREE.Mesh(rainGeo, rainMat);
  rainMesh.frustumCulled = false;
  rainMesh.visible = false;
  rainMesh.renderOrder = 2;
  scene.add(rainMesh);

  // Lightning bolt: built only when strike.period changes, rendered as a glow + core line.
  const MAX_BOLT_VERTS = 128;
  const boltPos = new Float32Array(MAX_BOLT_VERTS * 3);
  const boltGeo = new THREE.BufferGeometry();
  boltGeo.setAttribute('position', new THREE.BufferAttribute(boltPos, 3).setUsage(THREE.DynamicDrawUsage));
  boltGeo.setDrawRange(0, 0);
  const boltMat = new THREE.LineBasicMaterial({ color: 0xf4f8ff, transparent: true, opacity: 0, depthTest: false, depthWrite: false });
  const boltMesh = new THREE.LineSegments(boltGeo, boltMat);
  boltMesh.frustumCulled = false;
  boltMesh.visible = false;
  boltMesh.renderOrder = 3;
  scene.add(boltMesh);

  let lastBoltKey = '';
  let currentRainScale = rainScale;

  function updateBolt(strike, width, height) {
    const key = `${strike.period}|${Math.round(width)}x${Math.round(height)}`;
    if (key === lastBoltKey) return;
    lastBoltKey = key;
    let x = strike.x * width;
    let y = -10;
    const bottom = height * (0.22 + 0.12 * hashCoords(strike.period, 8, 930));
    let v = 0;
    const seg = (x0, y0, x1, y1) => {
      if (v + 2 > MAX_BOLT_VERTS) return;
      boltPos[v * 3] = (x0 / width) * 2 - 1;
      boltPos[v * 3 + 1] = 1 - (y0 / height) * 2;
      boltPos[v * 3 + 2] = 0;
      v++;
      boltPos[v * 3] = (x1 / width) * 2 - 1;
      boltPos[v * 3 + 1] = 1 - (y1 / height) * 2;
      boltPos[v * 3 + 2] = 0;
      v++;
    };
    for (let i = 0; y < bottom && v < MAX_BOLT_VERTS - 4; i++) {
      const nx = x + (hashCoords(strike.period, i, 931) - 0.5) * 36;
      const ny = y + 18 + 16 * hashCoords(strike.period, i, 932);
      seg(x, y, nx, ny);
      if (hashCoords(strike.period, i, 933) > 0.78) {
        seg(nx, ny, nx + (hashCoords(strike.period, i, 934) - 0.5) * 60, ny + 26);
      }
      x = nx;
      y = ny;
    }
    const attr = boltGeo.attributes.position;
    attr.updateRange.offset = 0;
    attr.updateRange.count = v * 3;
    attr.needsUpdate = true;
    boltGeo.setDrawRange(0, v);
  }

  return {
    setRainScale(scale) {
      currentRainScale = Math.max(0, scale);
    },
    /**
     * Render the weather overlay for `state`: `{ kind, from, fade }` (fade 0..1 when blending).
     * Does nothing when clear.
     */
    render(renderer, width, height, t, state) {
      if (!state || width < 1 || height < 1) return;
      const look = state.from !== null && state.fade < 1
        ? blendLooks(state.from, state.kind, state.fade)
        : weatherLook(state.kind);
      if (!look) return;

      atmosUniforms.uRes.value.set(width, height);
      atmosUniforms.uTime.value = t;
      atmosUniforms.uSky.value = look.sky;
      atmosUniforms.uClouds.value = look.clouds;
      atmosUniforms.uMist.value = look.mist;
      atmosUniforms.uFog.value = look.fog;
      atmosUniforms.uRed.value = look.red;

      const strike = motion && look.lightning > 0.01 ? lightningAt(t) : null;
      if (strike) {
        atmosUniforms.uFlash.value = strike.strength * look.lightning;
        updateBolt(strike, width, height);
        boltMat.opacity = strike.strength * look.lightning;
        boltMesh.visible = true;
      } else {
        atmosUniforms.uFlash.value = 0;
        boltMesh.visible = false;
      }

      if (look.drops > 0.001 && currentRainScale > 0) {
        const area = Math.min(2, (width * height) / (900 * 600));
        const count = Math.min(MAX_DROPS, Math.round(RAIN_DROPS * look.drops * area * currentRainScale));
        rainGeo.instanceCount = count;
        rainUniforms.uSpeed.value = look.speed;
        rainUniforms.uWind.value = WIND * look.wind;
        rainUniforms.uRain.value = look.rain;
        rainMesh.visible = count > 0;
      } else {
        rainMesh.visible = false;
      }

      const prevAutoClear = renderer.autoClear;
      const prevToneMapping = renderer.toneMapping;
      renderer.autoClear = false;
      // Weather colours are already sRGB screen-space tints; render without scene tone-mapping darkening them.
      renderer.toneMapping = THREE.NoToneMapping;
      renderer.render(scene, camera);
      renderer.toneMapping = prevToneMapping;
      renderer.autoClear = prevAutoClear;
    },
  };
}
