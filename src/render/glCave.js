/**
 * The cave's rock (caveRock.js) as glTerrain.js draws it: one mesh in place
 * of the hex slabs, on ground that is `caveFloor` or `caveWall`, on the map
 * inside a cave and behind a fight in one. Made the first time a frame is in
 * a cave; hidden, and costing nothing, everywhere else.
 *
 * The shader lowers rock that would stand before floor (caveRock.js "Rock
 * never hides floor"), paints strata, damp, gravel and puddles from where
 * the point is in the world, and marks each hex of floor with a faint broken
 * joint, so the steps can be counted. Everything fades to the frame's dark
 * (`uBg`), with which glTerrain.js clears the screen inside: what is not
 * known is not there.
 */
import * as THREE from '../vendor/three.module.min.js';
import { FOG } from '../world/mapMemory.js';
import { BASE_HEX_SIZE } from './camera.js';
import { colour, extend } from './glKit.js';
import { CLEAR_MAX, CLEAR_WAYS, createCaveRock, DARK, eyeOf, OPEN, ROCK, RUBBLE } from './caveRock.js';
import { REMEMBERED_MIX } from './tiltRenderer.js';

/** How much of the line of sight to the floor behind it rock may stand up to (1: its top just meets the floor's edge on screen). */
const SIGHT_LINE = 0.85;
/** How high the rock stands (hex sizes, about): on the map, and behind a fight, where the eye is low. */
const TALL = { map: 1.05, battle: 1.5 };

/** The middle of the fighters in a fight's picture (battleArt.js: the wanderer at (0, 0), the enemies along +q), hex sizes. */
const STAGE = { x: 2.6, z: 0 };
/** How much of a lamp's light comes back off the rock round it. */
const BOUNCE = '0.13';

const HEX_GLSL = `
  // The middle of the hex a point is in, and how near its edge the point is (0.866 on it).
  vec3 hexCell(vec2 p) {
    float r = p.y / 1.5; float q = p.x / 1.7320508 - r * 0.5; float s = -q - r;
    float rq = floor(q + 0.5), rr = floor(r + 0.5), rs = floor(s + 0.5);
    float dq = abs(rq - q), dr = abs(rr - r), ds = abs(rs - s);
    if (dq > dr && dq > ds) rq = -rr - rs; else if (dr > ds) rr = -rq - rs;
    vec2 c = vec2(1.7320508 * (rq + rr * 0.5), 1.5 * rr);
    vec2 d = p - c;
    return vec3(d, max(abs(d.x), max(abs(d.x * 0.5 + d.y * 0.8660254), abs(-d.x * 0.5 + d.y * 0.8660254))));
  }
  float ch21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float cvn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(ch21(i), ch21(i + vec2(1.0, 0.0)), f.x), mix(ch21(i + vec2(0.0, 1.0)), ch21(i + vec2(1.0, 1.0)), f.x), f.y); }`;

/**
 * @param {THREE.Scene} scene
 * @param {object} U glTerrain.js's shared uniforms
 */
export function createGlCave(scene, U) {
  const own = {
    uEye: { value: new THREE.Vector4(0, 10, 1, 0) }, uAway: { value: new THREE.Vector2(0, -1) }, uStage: { value: -100 },
    uTop: { value: 1.2 },
    uStone: { value: colour(104, 95, 85) }, uRockA: { value: colour(94, 87, 82) }, uRockB: { value: colour(66, 65, 69) }, uOchre: { value: colour(116, 92, 70) },
  };
  const mat = extend(new THREE.MeshStandardMaterial({ roughness: 0.95, flatShading: true }), { ...U, ...own }, {
    vDecl: `attribute vec3 aRock; attribute vec4 aClear0; attribute vec4 aClear1; attribute vec4 aClear2;
      uniform vec4 uEye; uniform vec2 uAway; uniform float uStage;
      float clearAt(float k) { int i = int(mod(k, 12.0)); return i < 4 ? aClear0[i] : i < 8 ? aClear1[i - 4] : aClear2[i - 8]; }
      varying vec3 vRock; varying vec3 vCp; varying float vSlope;`,
    vBegin: `
      // Straight away from the eye, from here (caveRock.js eyeOf): of the two ways either side of it the nearer floor
      // counts, less so the further its way is off; and how steeply the eye looks down here.
      vec2 off = transformed.xz - uEye.xy;
      float way = atan(off.y, off.x) * 1.9098593 + 12.0;
      float wi = floor(way); float wf = way - wi;
      float clear = ${CLEAR_MAX.toFixed(2)} * min(clearAt(wi) + 0.2 * wf, clearAt(wi + 1.0) + 0.2 * (1.0 - wf));
      float sight = uEye.w * uEye.z / max(dot(off, uAway), 0.2 * uEye.z);
      // Close before the floor it lies low, so its top is seen and not its edge; further off it may stand up to the line of sight.
      float most = 0.04 + clear * sight * mix(0.34, 0.7, smoothstep(0.6, 2.6, clear)) + 8.0 * smoothstep(${(CLEAR_MAX - 0.35).toFixed(2)}, ${CLEAR_MAX.toFixed(2)}, clear);
      // (Behind a fight the eye is low and near: nothing at all stands tall before the fighters.)
      most = min(most, mix(0.22, 9.0, smoothstep(uStage - 1.6, uStage + 0.4, dot(off, uAway))));
      transformed.y = min(transformed.y, most);
      // Where the rock climbs from the cut wall before a passage to the standing one behind, its top goes dark: no horns against the black.
      vSlope = smoothstep(0.4, 1.0, transformed.y) * (1.0 - smoothstep(2.2, 2.9, clear));
      vRock = aRock; vCp = vec3(transformed.x, transformed.y, transformed.z);`,
    fDecl: `uniform float uLandQ; uniform float uTop; uniform vec3 uStone; uniform vec3 uRockA; uniform vec3 uRockB; uniform vec3 uOchre;
      varying vec3 vRock; varying vec3 vCp; varying float vSlope;${HEX_GLSL}`,
    fColor: `
      vec2 cp = vCp.xz;
      vec3 cell = hexCell(cp);
      float wash = cvn(cp * 0.9 + 3.0);
      float grain = uLandQ > 0.5 ? cvn(cp * 9.0) * 0.6 + cvn(cp * 27.0) * 0.4 : 0.5;
      float rockK = smoothstep(-0.04, 0.1, vRock.x + 0.1 * (grain - 0.5));
      // Damp gathers off the middle of the hexes, where nobody stands; the wettest of it is standing water.
      float wetN = cvn(cp * 1.15 + 41.0) * 0.7 + cvn(cp * 2.7 + 9.0) * 0.3;
      // (On a face of rock the noise runs up it as well as along: no streaks.)
      vec2 rp = cp * 1.1 + vCp.y * vec2(1.7, -1.3);
      float rgrain = uLandQ > 0.5 ? cvn(rp * 5.0) * 0.5 + cvn(rp * 14.0) * 0.5 : 0.5;
      float damp = smoothstep(0.52, 0.72, wetN) * (1.0 - rockK) * (1.0 - vRock.y);
      float pool = smoothstep(0.72, 0.8, wetN + 0.04 * (grain - 0.5) - 0.5 * smoothstep(0.55, 0.3, length(cell.xy))) * (1.0 - smoothstep(-0.12, 0.0, vRock.x)) * (1.0 - step(0.02, vRock.y));
      vec3 ground = uStone * (0.72 + 0.5 * wash) * (0.8 + 0.4 * grain);
      if (uLandQ > 0.5) {
        // Gravel: small stones, thickest along the foot of the rock.
        vec2 gp = cp * 13.0 + 1.5 * cvn(cp * 4.0); vec2 gi = floor(gp); vec2 gf = fract(gp) - 0.5;
        float gh = ch21(gi);
        float stone = smoothstep(0.42, 0.26, length(gf + 0.3 * (vec2(gh, fract(gh * 7.3)) - 0.5))) * step(1.0 - (0.1 + 0.55 * smoothstep(-0.42, -0.02, vRock.x)), fract(gh * 13.7));
        ground *= 1.0 + stone * (fract(gh * 3.1) * 0.7 - 0.2);
      }
      // A hex's edge: a joint in the stone, broken here and there.
      float jw = 0.866 - cell.z + 0.02 * (cvn(cp * 6.0) - 0.5);
      ground *= 1.0 - 0.42 * smoothstep(0.034, 0.008, jw) * (0.45 + 0.55 * smoothstep(0.3, 0.6, cvn(cp * 3.1 + 17.0)));
      ground *= 1.0 - 0.42 * damp;
      ground = mix(ground, ground * vec3(0.4, 0.48, 0.5), pool);
      // The foot of the rock keeps the light off the floor a little.
      ground *= mix(0.55, 1.0, smoothstep(0.02, -0.34, vRock.x));
      // Strata: bands that dip and wander, pale and dark, with now and then a rusty one.
      float bed = vCp.y * 7.5 + 1.6 * cvn(cp * 0.55) + 0.5 * cvn(cp * 2.1);
      float band = cvn(vec2(bed, 3.7 + 0.2 * cp.x));
      vec3 rock = mix(uRockB, uRockA, smoothstep(0.25, 0.7, band));
      rock = mix(rock, uOchre, 0.4 * smoothstep(0.72, 0.9, cvn(vec2(bed * 0.6 + 9.0, 0.2 * cp.y))));
      rock *= (0.62 + 0.7 * rgrain) * (0.85 + 0.3 * wash);
      if (uLandQ > 0.5) {
        // Cracks: thin dark lines that run up and along.
        float cr = abs(cvn(rp * 2.3 + 31.0) - 0.5); rock *= 1.0 - 0.5 * smoothstep(0.05, 0.0, cr) * smoothstep(0.5, 0.75, cvn(rp * 1.7 + 3.0));
      }
      // Broken stone where the roof came in.
      ground = mix(ground, uRockA * (0.55 + 0.6 * grain), smoothstep(0.1, 0.5, vRock.y));
      diffuseColor.rgb = mix(ground, rock, rockK);
      // Into the dark: with distance and with height.
      float gone = max(max(vRock.z, vSlope * rockK), smoothstep(0.45 * uTop, uTop, vCp.y) * rockK);
      diffuseColor.rgb *= 1.0 - gone;`,
    fRoughness: 'roughnessFactor = mix(mix(0.97, 0.78, damp), 0.32, pool); roughnessFactor = mix(roughnessFactor, 0.7, rockK * smoothstep(0.55, 0.75, wetN));',
    // (Still water lies level, whatever the stone under it does.)
    fNormal: `
      vec3 up = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
      normal = normalize(mix(normal, up, (1.0 - rockK) * mix(0.85, 1.0, pool)));
      // Chips and pits: the rock breaks in flat pieces, the floor is only rough.
      if (uLandQ > 0.5) {
        vec3 q3 = vCp * vec3(3.4, 5.2, 3.4);
        q3 += 0.9 * vec3(cvn(q3.zy * 0.8), cvn(q3.xz * 0.8 + 5.0), cvn(q3.xy * 0.8 + 9.0));
        vec3 id = floor(q3); float hh = ch21(id.xy + id.z * 7.13);
        vec3 hewn = vec3(hh, fract(hh * 17.3), fract(hh * 41.7)) - 0.5;
        float b0 = cvn(cp * 8.0) - 0.5; float b1 = cvn(cp * 8.0 + 19.0) - 0.5;
        vec3 chip = mix(vec3(b0, 0.0, b1) * 0.3 * (1.0 - pool) * (1.0 - 0.6 * damp), hewn * 0.95 + vec3(b0, 0.0, b1) * 0.3, rockK);
        normal = normalize(normal + (viewMatrix * vec4(chip, 0.0)).xyz);
      }`,
    // Light in a cave comes back off every wall: what the lamps light also lights, a little, what is turned from them.
    fLight: `
      #if NUM_POINT_LIGHTS > 0
        PointLight lampAt;
        #pragma unroll_loop_start
        for (int i = 0; i < NUM_POINT_LIGHTS; i++) {
          lampAt = pointLights[i];
          { float near = max(0.0, 1.0 - distance(geometry.position, lampAt.position) / max(lampAt.distance, 0.01));
            reflectedLight.indirectDiffuse += diffuseColor.rgb * lampAt.color * near * near * ${BOUNCE}; }
        }
        #pragma unroll_loop_end
      #endif
      reflectedLight.directSpecular *= mix(0.4, 0.14, pool) * (1.0 - gone); reflectedLight.indirectSpecular *= 1.0 - gone; gl_FragColorDark = gone;`,
  });
  // The last of the fade is of the finished colour, to the frame's own dark (glKit.js `extend` mixes the veil there).
  const compile = mat.onBeforeCompile;
  mat.onBeforeCompile = (s) => {
    compile(s);
    s.fragmentShader = s.fragmentShader
      .replace('gl_FragColorDark = gone;', '')
      .replace('gl_FragColor.rgb = mix(gl_FragColor.rgb, uBg, vVeil);', 'gl_FragColor.rgb = mix(gl_FragColor.rgb, uBg, max(vVeil, gone));');
  };
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat);
  mesh.frustumCulled = false;
  mesh.visible = false;
  scene.add(mesh);

  let rock = null;
  let rockKey = '';
  let detail = 6;
  let kept = null;

  /** Is this ground the cave's (and so drawn here, not as slabs)? */
  const owns = (terrain) => terrain === 'caveFloor' || terrain === 'caveWall';

  function upload(got) {
    let geo = mesh.geometry;
    if (got.grown) {
      geo.dispose();
      geo = mesh.geometry = new THREE.BufferGeometry();
      const put = (name, array, per, norm = false) => geo.setAttribute(name, new THREE.BufferAttribute(array, per, norm).setUsage(THREE.DynamicDrawUsage));
      put('position', got.position, 3);
      put('aRock', got.aRock, 3);
      put('aVeil', got.aVeil, 1);
      const clear = new THREE.InterleavedBuffer(got.aClear, CLEAR_WAYS).setUsage(THREE.DynamicDrawUsage);
      for (let k = 0; k < 3; k++) geo.setAttribute(`aClear${k}`, new THREE.InterleavedBufferAttribute(clear, 4, k * 4, true));
      geo.userData.clear = clear;
      // (The lights need a normal to be there; flat shading works its own out.)
      const up = new Int8Array(got.position.length); for (let i = 1; i < up.length; i += 3) up[i] = 127;
      geo.setAttribute('normal', new THREE.BufferAttribute(up, 3, true));
      geo.setIndex(new THREE.BufferAttribute(got.index, 1));
    } else {
      for (const name of ['position', 'aRock', 'aVeil']) { const a = geo.attributes[name]; a.updateRange.offset = 0; a.updateRange.count = got.vertices * a.itemSize; a.needsUpdate = true; }
      const c = geo.userData.clear; c.updateRange.offset = 0; c.updateRange.count = got.vertices * CLEAR_WAYS; c.needsUpdate = true;
    }
    geo.setDrawRange(0, got.indices);
  }

  /** On a full repaint: the rock for a frame in a cave, or none. */
  function fill(frame) {
    const layout = frame.interiorScene?.layout;
    const first = layout ? layout.tileAt(layout.mouth) : frame.inside && frame.bare ? frame.tileAt({ q: 0, r: 0 }) : null;
    if (!frame.inside || !first || !owns(first.terrain)) { mesh.visible = false; kept = null; return; }
    const battle = !layout;
    const { view } = frame;
    const k = `${detail}|${battle}`;
    if (!rock || rockKey !== k) { rock = createCaveRock({ detail, tall: battle ? TALL.battle : TALL.map }); rockKey = k; kept = null; mesh.geometry.userData.clear = null; }
    const fog = frame.fog ?? null;
    if (!kept || kept.tileAt !== frame.tileAt || kept.fog !== fog || kept.rev !== (fog?.revision ?? 0) || (battle && kept.cells !== frame.cells)) {
      kept = { tileAt: frame.tileAt, fog, rev: fog?.revision ?? 0, cells: frame.cells };
      const cells = layout ? layout.cells : frame.cells;
      const states = new Map();
      for (const h of cells) {
        const t = fog && fog.stateAt(h) === FOG.UNKNOWN ? null : frame.tileAt(h);
        states.set(h.q * 4096 + h.r, !t ? DARK : t.terrain === 'caveFloor' ? OPEN : t.rubble ? RUBBLE : ROCK);
      }
      const stateOf = (q, r) => states.get(q * 4096 + r) ?? DARK;
      const probe = { q: 0, r: 0 };
      const veilOf = fog ? (q, r) => { probe.q = q; probe.r = r; return fog.stateAt(probe) === FOG.REMEMBERED ? REMEMBERED_MIX : 0; } : () => 0;
      const got = rock.update(cells, stateOf, veilOf);
      if (got.changed) upload(got);
      kept.y = view.heightAt(layout ? layout.mouth : { q: 0, r: 0 }) / BASE_HEX_SIZE;
    }
    mesh.position.y = kept.y;
    const eye = eyeOf(view);
    own.uEye.value.set(eye.x, eye.z, eye.dist, eye.sight * SIGHT_LINE);
    own.uAway.value.set(-Math.sin(view.angle ?? 0), -Math.cos(view.angle ?? 0));
    own.uStage.value = battle ? (STAGE.x - eye.x) * own.uAway.value.x + (STAGE.z - eye.z) * own.uAway.value.y : -100;
    own.uTop.value = battle ? 2.1 : 1.35;
    mesh.visible = true;
  }

  return { fill, owns, setDetail: (n) => { detail = n; }, get visible() { return mesh.visible; } };
}
