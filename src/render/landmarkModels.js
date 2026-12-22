/**
 * The models of the landmarks (landmarkSites.js): the seven lairs, one to a
 * country, the lookouts and the waystone. Carved in code with the kit of sculpt.js, not
 * in the GLB pack, each once, the first time it is seen. figureModels.js
 * `buildModel` returns them like any other model.
 *
 * Built in hex sizes (MODEL_SCALE 1), the front to +z. What is tall stands
 * at the back of the hex, about (0, −0.7), and what spreads wide is either
 * low, or high over the heads of those round it, or set out along the edges
 * between the hexes round it (the corners of its own hex, and on outwards):
 * see landmarkSites.js, and tests/landmarks.test.js, which looks for the
 * lord past it. The very middle of the hex is left for the wanderer.
 * Stones stand deep (to about −0.4): the hexes round may be lower.
 */
import * as THREE from '../vendor/three.module.min.js';
import { block, bone, clamp01, flake, limb, mix, mix3, noise, odd, put, rock, Sculpt, smooth, stone, sway, TAU, warp } from './sculpt.js';
import { HEART, LANDMARK_KEYS, WAYSTONE_SHAPE, waystoneCorner } from './landmarkSites.js';

const PI = Math.PI;

/** Stone, weathered: `base`, mottled, with `cover` (moss, snow, ash …) on what faces up past `from`, in patches. */
const weathered = (base, { cover = null, from = 0.45, patch = 0.5, vary = 0.3, seed = 0, low = null } = {}) => (f) => {
  const n = noise(f.x * 5 + 20, f.y * 5 + 20, f.z * 5 + 20, seed);
  const m = noise(f.x * 1.9 + 20, f.y * 1.9 + 20, f.z * 1.9 + 20, seed + 7);
  let c = base.map((v) => v * (1 - vary / 2 + vary * (0.6 * n + 0.4 * odd(f.i, seed))));
  if (low) c = mix3(c, low, smooth(0.55, 0, f.y) * (0.35 + 0.5 * m)); // (damp, or soil, about its foot)
  if (cover && f.ny > from - 0.3 && m + (f.ny - from) * 0.9 > 1 - patch) c = mix3(c, cover, 0.6 + 0.4 * n);
  return c;
};

/** A cone on its base at the origin, `h` high. */
const spike = (r, h, seg = 5) => new THREE.ConeGeometry(r, h, seg).translate(0, h / 2, 0);
const ball = (r, detail = 1) => new THREE.IcosahedronGeometry(r, detail);
const boxAt = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);

/** How far apart two angles are. */
const turnOf = (a, b) => Math.abs(((((a - b + PI) % TAU) + TAU) % TAU) - PI);

/** A geometry of loose triangles, from their corners' numbers. */
function triangles(pos) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return g;
}

/** A tongue of flame, its foot at the origin. */
const flame = (h, r) => limb([[0, 0, 0], [0.03, h * 0.45, 0], [-0.02, h * 0.8, 0], [0.04, h * 1.2, 0]], (t) => r * Math.sin(PI * clamp01(0.23 + t * 0.77)), { seg: 5, steps: 5, ridge: 0 });

/** A beast's skull, its snout to +z, resting on the ground: about `s` long. With `horns`, a stag's. */
function skull(m, at, s, paint, { horns = 0, seed = 0 } = {}) {
  const set = (g) => put(g, { ...at, s });
  m.add(set(rock(0.3, 0.26, 0.36, { seed, detail: 1, rough: 0.14 }).translate(0, 0.28, -0.2)), paint);
  m.add(set(stone(0.3, 0.6, 0.24, { seed, top: 0.55, rough: 0.08, foot: 0, up: 3 }).rotateX(PI / 2 + 0.16).translate(0, 0.24, 0)), paint);
  for (const k of [-1, 1]) {
    m.add(set(ball(0.1, 0).scale(0.8, 1, 0.7).translate(k * 0.2, 0.34, 0.04)), [16, 13, 12]);
    m.add(set(spike(0.03, 0.16, 4).rotateX(PI).translate(k * 0.11, 0.16, 0.5)), paint);
    if (!horns) continue;
    m.add(set(limb([[k * 0.16, 0.48, -0.3], [k * 0.5, 0.75, -0.5], [k * 0.72, 1.15, -0.42], [k * 0.66, 1.6, -0.2]], (t) => 0.06 * (1 - 0.75 * t), { seg: 5, steps: 7 })), paint);
    for (const [x, y, z] of [[0.5, 0.75, -0.5], [0.7, 1.08, -0.43]]) m.add(set(limb([[k * x, y, z], [k * (x + 0.08), y + 0.18, z + 0.22], [k * (x + 0.02), y + 0.42, z + 0.3]], (t) => 0.04 * (1 - 0.8 * t), { seg: 4, steps: 4 })), paint);
  }
}

/** Grass, or reeds: a few thin blades from one root. */
function tuft(m, x, z, h, paint, seed, n = 5) {
  for (let i = 0; i < n; i++) {
    const blade = put(spike(h * 0.07, h * (0.6 + 0.5 * odd(seed, i)), 3), { x: x + sway(seed, i + 9) * h * 0.18, y: -0.02, z: z + sway(seed, i + 19) * h * 0.18, rx: sway(seed, i + 29) * 0.4, rz: sway(seed, i + 39) * 0.4 });
    m.add(blade, paint, { soft: (vx, vy) => (vy > h * 0.4 ? 3 : 0), flat: true });
  }
}

// ------------------------------------------------------------------ the greenwood

/** The Wolf Stones: a den under old leaning stones, the tallest two like ears, and what the pack has brought home. */
function wolfStones() {
  const m = new Sculpt();
  const grey = [128, 134, 134];
  const moss = [88, 112, 58];
  const soil = [58, 54, 40];
  const cut = [104, 206, 178];
  const boneC = (f) => [206, 198, 172].map((v) => v * (0.72 + 0.36 * odd(f.i, 3)));
  /** A stone of the ring, leaning; `marks`: claw marks cut down its face, that hold the moon. */
  const standing = (x, z, w, h, d, { ry = 0, rx = 0, rz = 0, seed, slope = 0.1, top = 0.62, marks = 0 }) => {
    const at = { x, z, rx, ry, rz };
    m.add(put(stone(w, h, d, { seed, slope, top, rough: 0.2, up: 8, worn: 0.42, belly: 0.14 }), at), weathered(grey.map((v) => v * (0.86 + 0.26 * odd(seed, 1))), { cover: moss, from: 0.3, patch: 0.62, seed, low: soil }));
    for (let i = 0; i < marks; i++) {
      const l = 0.5 + 0.08 * (i % 2);
      const g = limb([[-0.15 + i * 0.1, h * 0.66 + l * 0.5 - i * 0.05, d * 0.46], [-0.09 + i * 0.1, h * 0.66, d * 0.56], [-0.06 + i * 0.1, h * 0.66 - l * 0.6, d * 0.52]], (t) => 0.02 * Math.sin(PI * clamp01(t * 0.94 + 0.03)) + 0.002, { seg: 4, steps: 6, ridge: 0 });
      m.add(put(g, at), cut, { glow: 0.8, flat: true });
    }
  };
  // The ears, and the stone that backs them.
  standing(-0.36, -0.95, 0.6, 3.75, 0.5, { rz: 0.1, rx: 0.03, ry: 0.2, seed: 11, slope: -0.5, top: 0.5 });
  standing(0.36, -1.02, 0.66, 4.5, 0.52, { rz: -0.07, rx: 0.04, ry: -0.16, seed: 12, slope: 0.6, top: 0.46, marks: 3 });
  standing(0.02, -1.5, 0.6, 2.7, 0.44, { rx: 0.1, seed: 13, slope: 0.2 });
  // The den: a mound with a door of three stones, and the dark in it.
  m.add(rock(0.78, 0.66, 0.5, { seed: 4, detail: 3, rough: 0.2 }).translate(0, 0.06, -0.74), (f) => (f.ny > 0.15 ? mix3([74, 96, 46], [112, 124, 64], noise(f.x * 6 + 9, f.y * 6, f.z * 6 + 9, 5)) : mix3([70, 62, 46], [98, 90, 74], odd(f.i, 5))));
  m.add(put(stone(0.2, 0.66, 0.26, { seed: 21, top: 0.8 }), { x: -0.3, z: -0.3, rz: -0.12 }), weathered(grey, { cover: moss, seed: 21, low: soil }));
  m.add(put(stone(0.2, 0.62, 0.26, { seed: 22, top: 0.8 }), { x: 0.31, z: -0.3, rz: 0.14 }), weathered(grey, { cover: moss, seed: 22, low: soil }));
  m.add(put(stone(0.24, 0.98, 0.42, { seed: 23, top: 0.9, foot: 0, up: 5 }), { x: 0.48, y: 0.7, z: -0.33, rz: PI / 2 + 0.06 }), weathered(grey, { cover: moss, from: 0.2, patch: 0.75, seed: 23 }));
  m.add(put(ball(1, 1).scale(0.26, 0.34, 0.06), { y: 0.26, z: -0.3 }), [7, 8, 8], { flat: true });
  for (const k of [-1, 1]) m.add(put(ball(0.026, 0).scale(1.3, 0.8, 1), { x: 0.02 + k * 0.07, y: 0.3, z: -0.235 }), [255, 214, 110], { glow: 1, flat: true });
  // The rest of the ring: low in front, taller out on the corners.
  standing(-1.0, 0.36, 0.34, 0.66, 0.26, { rz: -0.2, ry: 0.5, seed: 14, slope: 0.2 });
  standing(1.02, 0.44, 0.36, 0.6, 0.26, { rz: 0.24, ry: -0.5, seed: 15, slope: -0.2 });
  standing(-1.02, -0.36, 0.32, 0.98, 0.27, { rz: -0.16, ry: 0.2, seed: 16, slope: 0.16 });
  standing(1.0, -0.38, 0.3, 0.9, 0.26, { rz: 0.2, ry: -0.2, seed: 17, slope: -0.16 });
  standing(-1.8, -1.0, 0.5, 2.5, 0.4, { rz: -0.15, ry: 0.5, seed: 18, slope: -0.3, top: 0.6 });
  standing(1.82, -1.0, 0.48, 2.05, 0.4, { rz: 0.18, ry: -0.5, seed: 19, slope: 0.3, top: 0.6, marks: 3 });
  standing(0.04, -2.1, 0.54, 2.9, 0.4, { rx: 0.1, seed: 20, slope: 0.3, top: 0.6 });
  m.add(put(stone(0.32, 1.0, 0.24, { seed: 24, foot: 0 }), { x: 0.42, y: 0.1, z: 1.0, rz: PI / 2 - 0.1, ry: 0.35 }), weathered(grey, { cover: moss, from: 0.2, patch: 0.8, seed: 24, low: soil }));
  // What has been brought home.
  skull(m, { x: -0.52, y: 0, z: 0.2, ry: 0.5 }, 0.34, boneC, { horns: 1, seed: 3 });
  skull(m, { x: 0.5, y: 0, z: 0.06, ry: -0.5 }, 0.22, boneC, { seed: 5 });
  for (let i = 0; i < 5; i++) {
    for (const k of [-1, 1]) m.add(put(limb([[0, 0.02, 0], [k * 0.13, 0.12 + 0.02 * odd(i, k), 0.01], [k * 0.12, 0.28 - i * 0.02, 0.02], [k * 0.03, 0.33 - i * 0.03, 0.03]], (t) => 0.017 * (1 - 0.6 * t), { seg: 4, steps: 5, ridge: 0 }), { x: 0.5 - i * 0.02, z: 0.44 + i * 0.075, ry: -0.3 }), boneC);
  }
  for (let i = 0; i < 16; i++) {
    const a = odd(i, 51) * TAU; const r = 0.36 + 0.42 * odd(i, 52);
    m.add(put(bone(0.16 + 0.14 * odd(i, 53), 0.016, i), { x: Math.cos(a) * r, y: 0.025, z: 0.12 + Math.sin(a) * r * 0.7, ry: odd(i, 54) * PI, rz: sway(i, 55) * 0.2 }), boneC);
  }
  for (let i = 0; i < 22; i++) {
    const a = odd(i, 61) * TAU; const r = 0.7 + 0.28 * odd(i, 62);
    tuft(m, Math.cos(a) * r * 0.95, Math.sin(a) * r * 0.9, 0.2 + 0.12 * odd(i, 63), [98 + 30 * odd(i, 64), 118, 60], i);
  }
  m.lamp(0, 0.3, 0.05, [150, 210, 190], 0.9, 0.25);
  return m;
}

// ------------------------------------------------------------------ the emberwood

/** The Burning Oak: a vast old oak, split and alight from the heart out, whose leaves burn and are not used up. */
function burningOak() {
  const m = new Sculpt();
  const X = 0; const Z = -0.78;
  const bark = (f) => mix3([46, 33, 27], [96, 68, 50], noise(f.x * 4 + 9, f.y * 1.6 + 9, f.z * 4 + 9, 3) * 0.8 + 0.2 * odd(f.i, 2));
  // The fire shows through the bark in seams.
  const seam = (f) => (Math.abs(noise(f.x * 5.5 + 30, f.y * 2.1 + 30, f.z * 5.5 + 30, 8) - 0.5) < 0.035 && f.y > 0.15 && f.y < 3 ? 0.95 : 0);
  const wood = (g) => m.add(g, (f) => (seam(f) ? [244, 98, 24] : bark(f)), { glow: seam });
  wood(limb([[X, -0.3, Z], [X + 0.02, 0.15, Z], [X + 0.06, 0.7, Z - 0.02], [X - 0.04, 1.5, Z + 0.02], [X + 0.02, 2.2, Z], [X + 0.04, 2.8, Z]], (t) => mix(0.6, 0.31, smooth(0, 0.5, t)) + 0.05 * smooth(0.7, 1, t), { seg: 14, steps: 16, ridge: 0.2, ridges: 5, seed: 4 }));
  // Roots, over the ground and into it.
  const ROOTS = 9;
  for (let i = 0; i < ROOTS; i++) {
    const a = (i / ROOTS) * TAU + 0.35 + sway(i, 70) * 0.2;
    const c = Math.cos(a); const s = Math.sin(a);
    const r = (s > 0.3 ? 0.62 : 0.95) + 0.22 * odd(i, 71); // (shorter in front, where the wanderer stands)
    wood(limb([[X + c * 0.2, 0.62, Z + s * 0.2], [X + c * 0.42, 0.26, Z + s * 0.42], [X + c * r * 0.75 + s * 0.12 * sway(i, 72), 0.1, Z + s * r * 0.75], [X + c * r * 1.15, -0.12, Z + s * r * 1.15]], (t) => mix(0.17, 0.035, t), { seg: 6, steps: 8, ridge: 0.2, seed: i }));
  }
  // The heart of it: a split up the trunk, with fire in it.
  m.add(put(ball(1, 2).scale(0.12, 0.56, 0.1), { x: X + 0.04, y: 0.78, z: Z + 0.31, rz: 0.06 }), (f) => mix3([255, 190, 80], [246, 92, 20], clamp01(Math.abs(f.y - 0.7) * 1.9)), { glow: 1, flat: true });
  for (const k of [-1, 1]) wood(limb([[X + k * 0.2, 0.12, Z + 0.34], [X + k * 0.2 + 0.03, 0.55, Z + 0.35], [X + k * 0.15 + 0.04, 1.05, Z + 0.3], [X + 0.03 + k * 0.02, 1.45, Z + 0.24]], (t) => 0.1 * (1 - 0.45 * t), { seg: 7, steps: 8, ridge: 0.22, seed: 20 + k }));
  // Boughs: out, then up ([which way, how far, how high]). Each carries leaves at its end and on the shoots from its middle.
  const masses = [];
  const BOUGHS = [[-0.3, 1.3, 3.35], [0.35, 1.5, 3.4], [1.35, 0.75, 4.45], [2.1, 1.2, 3.8], [2.75, 1.5, 3.3], [3.6, 1.4, 3.45], [4.5, 1.0, 4.1], [5.3, 1.25, 3.65], [1.0, 0.3, 4.85]];
  BOUGHS.forEach(([a, r, y], i) => {
    const c = Math.cos(a); const s = -Math.sin(a);
    const lift = s > 0 ? 0.32 * s : 0; // (higher in front: whoever stands behind is seen under them)
    const end = [X + c * r, y + lift, Z + s * r * 0.85];
    const bend = sway(i, 80) * 0.22;
    const mid = [X + c * r * 0.5 - s * bend, 2.45 + lift * 0.8 + 0.3 * odd(i, 81), Z + s * r * 0.45 + c * bend];
    wood(limb([[X + c * 0.08, 2.0 + 0.3 * odd(i, 82), Z + s * 0.08], mid, [mix(mid[0], end[0], 0.6) + bend * 0.3, mix(mid[1], end[1], 0.35), mix(mid[2], end[2], 0.6)], end], (t) => mix(0.19, 0.035, t ** 0.8), { seg: 7, steps: 10, ridge: 0.18, seed: 30 + i }));
    masses.push([end, 0.5 + 0.12 * odd(i, 83)]);
    for (let k = 0; k < 3; k++) {
      const a2 = a + sway(i, 90 + k) * 1.1; const r2 = r * (0.55 + 0.5 * odd(i, 93 + k));
      const e = [X + Math.cos(a2) * r2, y + lift + 0.14 + 0.6 * odd(i, 96 + k) - 0.25 * (r2 / 1.2), Z - Math.sin(a2) * r2 * 0.85];
      wood(limb([mid, [mix(mid[0], e[0], 0.6), mix(mid[1], e[1], 0.3), mix(mid[2], e[2], 0.6)], e], (t) => mix(0.06, 0.014, t), { seg: 5, steps: 5, seed: 50 + i * 3 + k }));
      masses.push([e, 0.33 + 0.16 * odd(i, 99 + k)]);
    }
  });
  masses.push([[X, 4.85, Z], 0.5], [[X - 0.42, 4.5, Z + 0.1], 0.48], [[X + 0.48, 4.4, Z + 0.05], 0.48], [[X, 4.2, Z + 0.45], 0.46]);
  // The leaves: masses of them, dark red beneath and gold where they burn, with loose ones standing out of them.
  masses.forEach(([[x, y, z], r], i) => {
    const heat = (f) => clamp01(0.42 * noise(f.x * 3.4 + 40, f.y * 3.4 + 40, f.z * 3.4 + 40, 6) + 0.34 * (f.ny * 0.5 + 0.5) + 0.32 * odd(f.i, i + 5) - 0.06);
    const leafy = (f) => {
      const h = heat(f);
      if (h < 0.45) return mix3([104, 24, 16], [186, 52, 20], h / 0.45);
      return h < 0.72 ? mix3([186, 52, 20], [238, 104, 22], (h - 0.45) / 0.27) : mix3([238, 104, 22], [255, 172, 52], (h - 0.72) / 0.28);
    };
    const burn = (f) => { const h = heat(f); return h > 0.46 ? 0.2 + 1.1 * (h - 0.46) : 0.08; };
    m.add(rock(r, r * 0.72, r * 0.92, { seed: 100 + i, detail: r > 0.46 ? 2 : 1, rough: 0.6, grain: 2.3 }).translate(x, y, z), leafy, { glow: burn, soft: 2 });
    for (let k = 0; k < 15; k++) {
      const a = odd(i, 200 + k) * TAU; const u = sway(i, 220 + k); const q = Math.sqrt(1 - u * u) * r * 1.16;
      const h = odd(i, 240 + k);
      m.add(put(flake(0.16, 0.085), { x: x + Math.cos(a) * q, y: y + u * r * 0.86, z: z + Math.sin(a) * q, rx: sway(i, 260 + k) * 1.4, rz: sway(i, 280 + k) * 1.3, ry: a }), mix3([196, 56, 20], [255, 164, 54], h), { glow: 0.25 + 0.5 * h, flat: true, soft: 6 });
    }
    // Where it burns hardest, tongues of flame stand up out of it.
    if (y > 3.5) for (let k = 0; k < 2; k++) {
      const fx = x + sway(i, 300 + k) * r * 0.6; const fz = z + sway(i, 310 + k) * r * 0.5; const h = 0.22 + 0.26 * odd(i, 320 + k);
      const y0 = y + r * 0.46;
      m.add(put(flame(h, 0.085), { x: fx, y: y0, z: fz, rz: (X - fx) * 0.12 }), (f) => mix3([255, 178, 62], [240, 84, 20], clamp01((f.y - y0) / (h * 1.1))), { glow: 0.9, flat: true, soft: (vx, vy) => (vy > y0 + h * 0.4 ? 8 : 2) });
    }
  });
  // Fallen leaves, still alight.
  for (let i = 0; i < 90; i++) {
    const a = odd(i, 400) * TAU; const r = 0.3 + 0.55 * Math.sqrt(odd(i, 401)); const h = odd(i, 402);
    m.add(put(flake(0.12, 0.07), { x: Math.cos(a) * r * 0.95, y: 0.022 + 0.02 * odd(i, 403), z: Math.sin(a) * r * 0.9, rx: sway(i, 404) * 0.35, rz: sway(i, 405) * 0.35, ry: a * 3 }), mix3([128, 34, 18], [255, 150, 50], h), { glow: h > 0.45 ? 0.7 * h : 0.05, flat: true });
  }
  m.lamp(X + 0.04, 0.75, Z + 0.62, [255, 132, 44], 1.2, 0.85);
  m.lamp(X, 3.3, Z + 0.1, [255, 126, 40], 1.9, 0.7);
  return m;
}

// ------------------------------------------------------------------ the drownmoor

/** The Sunken Tree: a giant willow gone over, its roots in the air and its crown under black water; one limb still weeps. */
function sunkenTree() {
  const m = new Sculpt();
  const wood = (f) => {
    const c = mix3([54, 50, 42], [116, 106, 86], noise(f.x * 5 + 9, f.y * 3 + 9, f.z * 5 + 9, 12) * 0.75 + 0.25 * odd(f.i, 4));
    return f.ny > 0.35 && noise(f.x * 2.6 + 4, f.y * 2 + 4, f.z * 2.6 + 4, 13) > 0.42 ? mix3(c, [84, 106, 52], 0.75) : c;
  };
  // Black water, filling the hex but for the bank it is seen from.
  const shore = (a) => 0.84 + 0.07 * Math.sin(a * 3 + 1) + 0.05 * Math.sin(a * 5 + 2);
  const water = (k, y) => warp(new THREE.CircleGeometry(1, 26).rotateX(-PI / 2), (x, _, z) => { const s = shore(Math.atan2(z, x)) * k; return [x * s, y, z * s]; });
  m.add(water(1.09, 0.012), [44, 42, 30], { flat: true });
  m.add(water(1, 0.03), [9, 15, 14], { flat: true, rough: 1 });
  m.add(rock(0.4, 0.1, 0.3, { seed: 6, detail: 2 }).translate(0.02, 0.02, 0.1), (f) => (f.ny > 0.6 ? [72 + 24 * odd(f.i, 1), 84, 44] : [58, 52, 38]));
  // The trunk lies away from you, between the hexes beyond, and down into the ground there.
  m.add(limb([[0.02, 1.15, -0.62], [0.04, 1.02, -1.05], [0, 0.72, -1.55], [0.06, 0.3, -2.05], [0.1, -0.25, -2.5]], (t) => mix(0.46, 0.24, t), { seg: 12, steps: 12, ridge: 0.17, ridges: 4, seed: 3 }), wood);
  // What faces you is the foot of it: the plate of its roots, torn up whole, with the soil and the stones still in it.
  const disc = (g) => put(g, { x: 0, y: 1.12, z: -0.56, rx: -0.1 });
  m.add(disc(rock(0.5, 0.92, 0.2, { seed: 8, detail: 3, rough: 0.4, grain: 2.6 })), (f) => mix3([40, 33, 26], [86, 71, 53], noise(f.x * 7 + 13, f.y * 7 + 3, f.z * 7 + 13, 15) * 0.7 + 0.3 * odd(f.i, 6)));
  for (let i = 0; i < 12; i++) m.add(disc(rock(0.07 + 0.06 * odd(i, 20), 0.07, 0.06, { seed: 20 + i, detail: 1 }).translate(sway(i, 21) * 0.36, sway(i, 22) * 0.7, 0.16)), [112, 112, 104]);
  // The roots: a great hand of them, spread against the sky; those below trail in the water.
  const ROOTS = 22;
  for (let i = 0; i < ROOTS; i++) {
    const a = ((i + 0.5 * odd(i, 30)) / ROOTS) * TAU;
    const c = Math.cos(a); const s = Math.sin(a); const up = Math.max(0, s);
    // (Wide only over the heads of those beyond; below, they keep close.)
    const r = s > 0.15 ? mix(0.75, 2.75, up ** 1.3) * (0.8 + 0.35 * odd(i, 31)) : 0.75 + 0.2 * odd(i, 31);
    const wide = s > 0.15 ? 0.62 : 0.55; const curl = sway(i, 33) * 0.3 + c * 0.25 * up; const out = 0.1 + 0.34 * odd(i, 34);
    const pts = [[c * 0.12, s * 0.2, -0.05], [c * 0.34, s * 0.5, 0.1], [c * r * wide * 0.72, s * r * 0.62, out], [c * r * wide + curl * 0.5, s * r * 0.9, out * 1.3], [c * r * wide * 1.1 + curl, s * r + 0.1 * sway(i, 36), out * 1.2 + 0.12 * sway(i, 35)]];
    m.add(disc(limb(pts, (t) => mix(0.16, 0.014, t ** 0.7) * (s > 0.15 ? 1 : 0.7), { seg: 7, steps: 12, ridge: 0.22, seed: 40 + i })), wood);
    for (let k = 0; k < 3; k++) {
      if (s < 0.1 && k) continue;
      const q = [0, 1, 2].map((n) => mix(pts[2 + (k % 2)][n], pts[3 + (k % 2)][n], 0.5 * odd(i, 60 + k)));
      const l = (0.22 + 0.34 * odd(i, 37 + k)) * (0.5 + up); const w = sway(i, 39 + k) * l;
      m.add(disc(limb([q, [q[0] + w * 0.6, q[1] + l * (0.1 + 0.5 * up), q[2] + 0.06], [q[0] + w * 1.2, q[1] + l * up - 0.06, q[2] + 0.04]], (t) => mix(0.04, 0.007, t), { seg: 4, steps: 5, seed: 70 + i })), wood);
    }
    // Weed and moss hang from the long ones.
    if (s > 0.35) for (let k = 0; k < 6; k++) {
      const n = i * 6 + k; const t = 0.25 + 0.75 * (k / 5);
      const p = [0, 1, 2].map((j) => mix(mix(pts[2][j], pts[3][j], Math.min(1, t * 2)), pts[4][j], Math.max(0, t * 2 - 1)));
      const l = (0.3 + 0.8 * odd(n, 1)) * (Math.abs(p[0]) > 0.45 ? 0.6 : 0.8); const dx = sway(n, 2) * 0.06;
      const down = (y) => clamp01((p[1] + 1.12 - y) / l);
      m.add(disc(limb([p, [p[0] + dx * 0.6, p[1] - l * 0.4, p[2] + 0.02], [p[0] + dx, p[1] - l, p[2] + 0.04]], (u) => 0.03 * (1 - 0.6 * u) + 0.004, { seg: 3, steps: 4, ridge: 0.4, seed: n })), (f) => mix3([58, 76, 42], [134, 152, 84], down(f.y) * 0.8 + 0.2 * odd(f.i, n)), { glow: (f) => 0.14 * down(f.y), flat: true, soft: (x, y) => 8 * down(y) * l });
    }
  }
  // A hollow in the middle of it, and something in there that gives light; the same light grows on the roots.
  m.add(disc(ball(1, 2).scale(0.17, 0.3, 0.06).translate(0.02, -0.04, 0.2)), (f) => mix3([126, 222, 130], [8, 22, 14], clamp01(Math.hypot(f.x * 5.5, (f.y - 1.02) * 3.4))), { glow: (f) => 0.9 * clamp01(1 - Math.hypot(f.x * 5.5, (f.y - 1.02) * 3.4)), flat: true });
  for (let i = 0; i < 16; i++) { const a = odd(i, 110) * TAU; const r = 0.25 + 0.62 * odd(i, 111); m.add(disc(ball(1, 0).scale(0.06 + 0.03 * odd(i, 112), 0.02, 0.05).translate(Math.cos(a) * r * 0.55, Math.sin(a) * r, 0.22)), [104, 208, 128], { glow: 0.8, flat: true }); }
  // One limb of it lived, and grew up again from where it lay, and weeps.
  m.add(limb([[0.02, 0.9, -1.2], [0.16, 1.7, -1.25], [-0.04, 2.7, -1.2], [0.1, 3.6, -1.15], [0.34, 4.15, -1.05]], (t) => mix(0.24, 0.06, t), { seg: 9, steps: 12, ridge: 0.2, seed: 5 }), wood);
  const TWIGS = [
    [[-0.03, 2.75, -1.2], [-0.45, 3.5, -1.1], [-0.95, 3.75, -0.95], [-1.4, 3.5, -0.85]],
    [[0.06, 3.35, -1.16], [-0.12, 4.05, -1.1], [-0.55, 4.35, -0.95], [-0.95, 4.2, -0.8]],
    [[0.34, 4.15, -1.05], [0.75, 4.4, -0.95], [1.2, 4.2, -0.85], [1.45, 3.85, -0.8]],
    [[0.1, 3.6, -1.15], [0.5, 3.85, -1.35], [0.95, 3.75, -1.5]],
    [[0.02, 3.1, -1.18], [0.1, 3.75, -0.75], [0.1, 3.85, -0.35]],
    [[0.3, 4.1, -1.05], [0.25, 4.6, -0.95], [0.02, 4.75, -0.75]],
  ];
  let w = 0;
  for (const pts of TWIGS) {
    m.add(limb(pts, (t) => mix(0.08, 0.018, t), { seg: 5, steps: 7, seed: 90 + w }), wood);
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
    for (let k = 0; k < 13; k++, w++) {
      const p = curve.getPoint(0.25 + (0.75 * k) / 12);
      // Withies: long and thin, hanging straight, paler at their ends.
      const l = (Math.abs(p.x) > 0.42 ? 1.35 : 1.7) * (0.55 + 0.55 * odd(w, 1));
      const dx = sway(w, 2) * 0.12; const dz = sway(w, 3) * 0.1; const salt = w;
      const down = (y) => clamp01((p.y - y) / l);
      m.add(limb([[p.x, p.y, p.z], [p.x + dx * 0.6, p.y - l * 0.3, p.z + dz * 0.6], [p.x + dx, p.y - l, p.z + dz]], (t) => 0.032 * (1 - 0.6 * t) + 0.005, { seg: 3, steps: 5, ridge: 0.3, seed: w }), (f) => mix3([74, 92, 50], [146, 164, 92], down(f.y) * 0.8 + 0.2 * odd(f.i, salt)), { glow: (f) => 0.14 * down(f.y), flat: true, soft: (vx, vy) => 8 * clamp01((p.y - vy) / 1.3) });
    }
  }
  // Reeds at the edge, and drowned trees' stumps, far out along the corners.
  for (let i = 0; i < 18; i++) {
    const a = 0.2 + odd(i, 120) * 2.7; const r = 0.74 + 0.2 * odd(i, 121);
    tuft(m, Math.cos(a) * r, Math.sin(a) * r * 0.95, 0.28 + 0.24 * odd(i, 122), [112, 118, 66], 300 + i);
  }
  for (const [x, z, h, s] of [[-1.72, -0.98, 1.5, 1], [1.78, -1.12, 0.95, 2], [-0.98, 0.5, 0.42, 3], [0.95, 0.56, 0.5, 4], [-0.05, -1.75, 1.7, 5]]) {
    const bend = sway(s, 130);
    m.add(limb([[x, -0.4, z], [x + 0.03, h * 0.4, z], [x + bend * 0.16, h * 0.8, z + 0.03], [x + bend * 0.28, h, z]], (t) => 0.13 * (1 - 0.72 * t) * (0.7 + h * 0.3), { seg: 7, steps: 7, ridge: 0.24, seed: s }), wood);
    if (h > 0.9) for (const k of [-1, 1]) m.add(limb([[x + bend * 0.1, h * (0.5 + 0.1 * k), z], [x + k * 0.2, h * 0.78, z + 0.06], [x + k * 0.3, h * (1.0 + 0.12 * k), z + 0.04]], (t) => 0.04 * (1 - 0.8 * t), { seg: 5, steps: 5, seed: s }), wood);
  }
  m.lamp(0.02, 1.08, -0.16, [104, 206, 124], 0.9, 0.7);
  m.lamp(0, 0.2, 0.1, [104, 196, 130], 0.9, 0.35);
  return m;
}

// ------------------------------------------------------------------ the barrow downs

/** The King's Barrow: a long mound with standing stones on it, and a great stone door that has been pushed open from inside. */
function kingsBarrow() {
  const m = new Sculpt();
  const pale = [142, 140, 132];
  const lichen = [156, 152, 96];
  const cold = [84, 196, 226];
  // The mound: broad behind its door, and running on back between the hexes beyond.
  const hump = (x, z, cx, cz, rx, rz, h) => h * Math.max(0, 1 - ((x - cx) / rx) ** 2 - ((z - cz) / rz) ** 2) ** 0.62;
  const heath = (x, z) => Math.max(hump(x, z, 0, -0.68, 0.98, 0.52, 1.12), hump(x, z, 0, -0.9, 0.55, 0.66, 1.62), hump(x, z, 0, -1.35, 0.46, 1.0, 1.15)) + (noise(x * 4 + 9, 3, z * 4 + 9, 4) - 0.5) * 0.1;
  const NX = 26; const NZ = 28;
  const point = (i, k) => {
    const x = -1.02 + (2.04 * i) / NX; const z = -2.34 + (2.22 * k) / NZ;
    const edge = i === 0 || k === 0 || i === NX || k === NZ;
    return [x, edge ? -0.35 : Math.max(-0.35, heath(x, z) - 0.07), z];
  };
  const pos = [];
  for (let i = 0; i < NX; i++) {
    for (let k = 0; k < NZ; k++) {
      const [a, b, c, d] = [point(i, k), point(i, k + 1), point(i + 1, k + 1), point(i + 1, k)];
      if (Math.max(a[1], b[1], c[1], d[1]) < -0.1) continue;
      pos.push(...a, ...b, ...c, ...a, ...c, ...d);
    }
  }
  m.add(triangles(pos), (f) => {
    // Heather, in patches, and dry grass.
    const c = noise(f.x * 4.5 + 12, f.y * 4.5, f.z * 4.5 + 12, 9) > 0.56 ? mix3([116, 78, 108], [146, 100, 132], odd(f.i, 1)) : mix3([92, 94, 58], [128, 122, 78], odd(f.i, 2));
    return f.ny < 0.35 ? mix3(c, [74, 64, 52], 0.6) : c;
  });
  // The door: two great jambs and a lintel, the leaf of it thrown out and leaning, and what is behind it.
  const st = (x, z, w, h, d, o) => m.add(put(stone(w, h, d, { rough: 0.1, worn: 0.3, ...o }), { x, z, rx: o.rx, ry: o.ry, rz: o.rz }), weathered(pale.map((v) => v * (0.85 + 0.25 * odd(o.seed, 1))), { cover: lichen, from: 0.3, patch: 0.45, seed: o.seed, low: [82, 78, 62] }));
  st(-0.4, -0.22, 0.26, 1.16, 0.34, { seed: 31, top: 0.92, rz: 0.02 });
  st(0.4, -0.22, 0.27, 1.14, 0.34, { seed: 32, top: 0.9, rz: -0.03 });
  m.add(put(stone(0.28, 1.3, 0.44, { seed: 33, top: 0.94, foot: 0, rough: 0.1, up: 7 }), { x: 0.65, y: 1.26, z: -0.22, rz: PI / 2 }), weathered(pale, { cover: lichen, from: 0.3, patch: 0.5, seed: 33 }));
  m.add(boxAt(0.6, 1.12, 0.04, 0, 0.54, -0.3), [5, 12, 16], { flat: true });
  // (The light comes up out of the ground in there: brightest at the sill.)
  for (let i = 0; i < 9; i++) { const u = i / 9; m.add(boxAt(0.56, 0.115, 0.02, 0, 0.06 + i * 0.11, -0.268), mix3([96, 206, 226], [8, 30, 42], u ** 0.7), { glow: 0.9 * (1 - u) ** 1.2 + 0.05, flat: true }); }
  for (const k of [-1, 1]) m.add(put(stone(0.14, 0.62, 0.1, { seed: 35 + k, top: 0.6, foot: 0, up: 4 }), { x: k * 0.15, z: -0.23 }), [10, 20, 26], { flat: true });
  m.add(put(stone(0.52, 1.02, 0.12, { seed: 34, top: 0.96, foot: 0.08, rough: 0.07 }), { x: 0.33, z: 0.04, ry: -1.02, rx: -0.14 }), weathered(pale.map((v) => v * 1.06), { seed: 34, low: [90, 86, 70] }));
  // The king's mark over it: a crown of three points, cut deep, with the cold light in it.
  const mark = (x0, y0, z0, s) => {
    const line = (pts) => m.add(put(limb(pts.map(([x, y]) => [x * s, y * s, 0]), () => 0.016 * (0.6 + s), { seg: 4, steps: pts.length * 2, ridge: 0 }), { x: x0, y: y0, z: z0 }), cold, { glow: 1, flat: true });
    line([[-0.3, -0.16], [-0.34, 0.2], [-0.17, 0.02], [0, 0.3], [0.17, 0.02], [0.34, 0.2], [0.3, -0.16]]);
    line([[-0.3, -0.18], [0, -0.22], [0.3, -0.18]]);
  };
  mark(0, 1.26, 0.015, 0.3);
  // The king's stone on the crown of the mound, and those that stand with him.
  st(0.0, -0.9, 0.56, 4.6, 0.4, { seed: 41, top: 0.62, slope: 0.3, rz: 0.03, rx: -0.015, up: 10, rough: 0.14 });
  mark(-0.06, 3.72, -0.66, 0.42);
  for (const [i, y] of [3.3, 3.08, 2.86, 2.64, 2.42].entries()) m.add(boxAt(0.19 - 0.03 * (i % 2), 0.028, 0.02, -0.04, y, -0.65), cold, { glow: 0.8, flat: true });
  st(-0.42, -1.02, 0.36, 3.1, 0.3, { seed: 42, top: 0.64, slope: -0.26, rz: 0.08 });
  st(0.42, -1.06, 0.34, 2.65, 0.28, { seed: 43, top: 0.62, slope: 0.26, rz: -0.11 });
  st(0.05, -1.95, 0.46, 2.8, 0.34, { seed: 44, top: 0.62, slope: 0.2, rz: -0.05 });
  // A kerb about its foot, an avenue up to it, and two more far out.
  for (let i = 0; i < 11; i++) {
    const a = mix(0.12, PI - 0.12, i / 10);
    if (Math.abs(Math.cos(a)) < 0.5) continue;
    st(Math.cos(a), -0.7 + Math.sin(a) * 0.5, 0.2, 0.2 + 0.16 * odd(i, 5), 0.16, { seed: 50 + i, rz: sway(i, 6) * 0.2, ry: a, foot: 0.2, up: 3 });
  }
  for (const [x, z, h, i] of [[-0.62, 0.34, 0.5, 1], [0.66, 0.42, 0.38, 2], [-0.6, 0.82, 0.34, 3], [0.6, 0.86, 0.46, 4]]) st(x, z, 0.2, h, 0.16, { seed: 60 + i, rz: sway(i, 7) * 0.22, slope: 0.12, foot: 0.3, up: 4 });
  st(-1.78, -1.0, 0.42, 2.3, 0.32, { seed: 71, top: 0.64, rz: 0.09, slope: 0.2 });
  st(1.78, -1.0, 0.42, 1.9, 0.32, { seed: 72, top: 0.62, rz: -0.14, slope: -0.2 });
  // Dropped on the way out: a sword, stood in the turf.
  const sword = { x: -0.5, z: 0.12, rz: 0.2, ry: 0.4 };
  m.add(put(boxAt(0.05, 0.62, 0.014, 0, 0.3, 0), sword), [128, 120, 108], { rough: 0.5, metal: 0.5 });
  m.add(put(boxAt(0.22, 0.035, 0.035, 0, 0.6, 0), sword), [150, 124, 66], { rough: 0.5, metal: 0.5 });
  m.add(put(boxAt(0.03, 0.16, 0.03, 0, 0.7, 0), sword), [84, 62, 44]);
  for (let i = 0; i < 20; i++) {
    const a = odd(i, 81) * TAU; const r = 0.66 + 0.28 * odd(i, 82);
    tuft(m, Math.cos(a) * r, 0.12 + Math.sin(a) * r * 0.7, 0.16 + 0.1 * odd(i, 83), odd(i, 84) > 0.5 ? [138, 94, 126] : [136, 130, 84], 500 + i, 4);
  }
  m.lamp(0, 0.5, 0.1, [130, 214, 236], 1.0, 0.9);
  m.lamp(0, 3.6, -0.3, [130, 210, 232], 0.8, 0.35);
  return m;
}

// ------------------------------------------------------------------ the ashen waste

/** The Kiln: a furnace as tall as a tower, broken open, with the fire nobody feeds still in it. */
function kiln() {
  const m = new Sculpt();
  const Z = -0.72;
  const H = 4.35;
  // Its outline: a wide hearth, a shoulder, a long neck, and a lip.
  const R = (y) => { const t = y / H; return 0.6 - 0.05 * smooth(0, 0.16, t) - 0.28 * smooth(0.3, 0.66, t) + 0.06 * smooth(0.86, 1, t); };
  /** The hearth's mouths: the way each faces, how wide (radians) and how high. */
  const MOUTHS = [[0, 0.46, 0.66], [2.2, 0.34, 0.5], [-2.2, 0.34, 0.5]];
  const mouth = (a, y) => MOUTHS.some(([d, w, h]) => { const u = turnOf(a, d) / w; return u < 1 && y < h * Math.sqrt(1 - (u * 0.85) ** 2) + 0.06; });
  // Where its side has fallen in, high on the front, and how its top has broken.
  const gap = (a, y) => (turnOf(a, 0.42) / 0.62) ** 2 + ((y - 2.25) / 0.78) ** 2 + (noise(a * 4 + 9, y * 4, 1, 5) - 0.5) * 0.9;
  const lip = (a) => H - 0.1 - 0.95 * smooth(1.3, 0.1, turnOf(a, -0.9)) - 0.25 * noise(Math.cos(a) * 3 + 5, Math.sin(a) * 3 + 5, 2, 6);
  const COURSES = 36;
  for (let c = 0; c < COURSES; c++) {
    const y0 = (c / COURSES) * H; const y1 = ((c + 1) / COURSES) * H; const y = (y0 + y1) / 2;
    const r = R(y);
    const n = Math.max(9, Math.round((TAU * r) / 0.17));
    for (let i = 0; i < n; i++) {
      const a0 = ((i + (c % 2) * 0.5) / n) * TAU; const a1 = a0 + TAU / n; const a = (a0 + a1) / 2;
      const open = gap(a, y);
      if (mouth(a, y) || y > lip(a) || open < 1) continue;
      const id = c * 41 + i;
      const out = r * (1 + 0.045 * sway(id, 1)) + (odd(id, 2) > 0.94 ? 0.03 : 0);
      const soot = smooth(0.4, 1, y / H) * 0.5 + (open < 1.7 ? 0.35 : 0);
      const brick = mix3([132, 74, 54], [108, 92, 84], odd(id, 4)).map((v) => v * (0.72 + 0.5 * odd(id, 3)));
      // Some of the bricks are still hot: about the break, and here and there up the wall.
      const heat = open < 1.5 ? 0.5 * odd(id, 5) : odd(id, 6) > 0.972 ? 0.6 : 0;
      const hot = heat > 0.2;
      m.add(block(r - 0.12, out, a0 + 0.012, a1 - 0.012, y0 + 0.006, y1 - 0.004, 0, Z), hot ? mix3(brick, [255, 92, 30], heat) : mix3(brick, [36, 31, 30], soot), { glow: hot ? heat : 0 });
    }
  }
  // What is in it.
  const boil = (f) => noise(f.x * 7 + 3, f.y * 5 + 3, f.z * 7 + 3, 21);
  m.add(limb([[0, 0.02, Z], [0.02, 0.8, Z], [0, 1.9, Z], [0.02, 2.9, Z], [0, 3.75, Z]], (t) => R(t * 3.7) - 0.15, { seg: 12, steps: 14, ridge: 0.16, seed: 2 }), (f) => { const n = boil(f); return n > 0.5 ? mix3([250, 110, 24], [255, 196, 84], (n - 0.5) * 2.4) : mix3([132, 26, 10], [250, 110, 24], n * 2); }, { glow: (f) => 0.5 + 0.5 * boil(f), flat: true });
  // Arches over the hearth's mouths, and iron about its belly.
  MOUTHS.forEach(([d, , h], i) => {
    const w = i ? 0.2 : 0.28; const r = R(0.3) + 0.03;
    for (let k = 0; k <= 8; k++) {
      const u = -1 + (k / 8) * 2; const y = h * Math.sqrt(Math.max(0, 1 - (u * 0.88) ** 2)) + 0.06;
      m.add(put(new THREE.BoxGeometry(0.1, 0.17, 0.16).rotateZ(-u * 1.15).translate(u * w, Math.max(0.08, y), r), { ry: d, z: Z }), [92 + 22 * odd(k, i), 76, 68]);
    }
  });
  for (const [y, t] of [[0.98, 0.026], [1.4, 0.024], [3.3, 0.022]]) m.add(new THREE.TorusGeometry(R(y) + 0.02, t, 5, 26).scale(1, 1, 2).rotateX(PI / 2).translate(0, y, Z), (f) => mix3([64, 48, 42], [104, 62, 42], odd(f.i, 9)), { rough: 0.55, metal: 0.45 });
  // Fire that has run out of it across the floor, and set, and is not cold.
  const live = (f) => noise(f.x * 9 + 12, 1, f.z * 9 + 12, 31) > 0.5;
  m.add(limb([[0, 0.08, -0.2], [-0.1, 0.08, 0.08], [-0.34, 0.08, 0.3], [-0.42, 0.06, 0.56], [-0.66, 0.0, 0.72]], (t) => 0.15 * (1 - 0.5 * t), { seg: 8, steps: 12, ridge: 0.25, seed: 4 }).scale(1, 0.35, 1), (f) => (live(f) ? [250, 120, 30] : [86, 30, 20]), { glow: (f) => (live(f) ? 0.95 : 0.12), flat: true });
  // Slag and broken wall about its foot.
  const ember = (f) => noise(f.x * 8 + 12, f.y * 8 + 12, f.z * 8 + 12, 23) > 0.73;
  for (const [x, z, r, i] of [[-0.82, -0.5, 0.24, 1], [0.84, -0.42, 0.27, 2], [0.66, 0.34, 0.15, 3], [-0.78, 0.06, 0.15, 4], [0.3, -1.45, 0.3, 5], [-0.3, -1.4, 0.26, 6], [0.5, 0.66, 0.1, 7], [-0.12, 0.82, 0.12, 8]]) {
    m.add(rock(r, r * 0.62, r, { seed: 60 + i, detail: 2, rough: 0.5 }).translate(x, r * 0.22, z), (f) => (ember(f) ? [255, 110, 36] : mix3([48, 43, 43], [92, 82, 78], noise(f.x * 6 + 9, f.y * 6, f.z * 6 + 9, 22) * 0.6 + 0.4 * odd(f.i, 8))), { glow: (f) => (ember(f) ? 0.75 : 0) });
  }
  for (let i = 0; i < 30; i++) {
    const a = odd(i, 90) * TAU; const r = 0.5 + 0.42 * odd(i, 91);
    m.add(put(new THREE.BoxGeometry(0.15, 0.075, 0.09), { x: Math.cos(a) * r, y: 0.03 + 0.03 * odd(i, 92), z: Math.sin(a) * r * 0.9, ry: odd(i, 93) * PI, rz: sway(i, 94) * 0.4, rx: sway(i, 95) * 0.4 }), [118, 72 + 20 * odd(i, 96), 56].map((v) => v * (0.5 + 0.5 * odd(i, 97))));
  }
  // The stumps of two more, out on the corners: it was one of three.
  for (const [x, z, h, i] of [[-1.76, -1.0, 2.3, 1], [1.78, -1.0, 1.45, 2]]) {
    for (let c = 0; c < Math.round(h / 0.13); c++) {
      for (let k = 0; k < 7; k++) {
        const y = c * 0.13 - 0.25; const a = ((k + (c % 2) / 2) / 7) * TAU; const id = c * 7 + k;
        if (y > h - 0.25 - 0.55 * odd(k, i)) continue;
        m.add(block(0.08, 0.29 - 0.06 * (y / 2) + 0.012 * sway(id, i), a + 0.02, a + TAU / 7 - 0.02, y, y + 0.122, x, z), mix3([112, 66, 50], [52, 46, 46], 0.3 + 0.6 * odd(id, i + 3)));
      }
    }
  }
  m.lamp(0, 0.32, 0.12, [255, 108, 32], 1.1, 0.75);
  m.lamp(0.1, 2.25, Z + 0.15, [255, 116, 36], 0.85, 1);
  m.lamp(0, 3.75, Z, [255, 112, 34], 0.7, 1);
  for (const d of [2.2, -2.2]) m.lamp(Math.sin(d) * 0.72, 0.28, Z + Math.cos(d) * 0.72, [255, 110, 36], 0.6, 0.9);
  return m;
}

// ------------------------------------------------------------------ the pale reach

/** The White Den: a cave in blue ice, reached through the jaws and the ribs of something that came ashore before there was a shore. */
function whiteDen() {
  const m = new Sculpt();
  const ice = (f) => (f.ny > 0.42 ? mix3([226, 234, 242], [246, 250, 255], odd(f.i, 1)) : mix3([92, 140, 178], [172, 208, 230], noise(f.x * 3 + 8, f.y * 2 + 8, f.z * 3 + 8, 14) * 0.75 + 0.25 * odd(f.i, 2)));
  const old = (f) => mix3([196, 190, 168], [238, 234, 218], 0.6 * noise(f.x * 7 + 9, f.y * 7, f.z * 7 + 9, 3) + 0.4 * odd(f.i, 3));
  const frozen = { glow: 0.07, rough: 0.34 };
  // The ice: spires of it, the tallest behind.
  const spire = (x, z, r, h, seed, { rz = 0, rx = 0 } = {}) => {
    const g = warp(new THREE.CylinderGeometry(0.1, 1, 1, 6, 5).translate(0, 0.5, 0), (px, py, pz) => {
      const k = (0.8 + 0.75 * (noise(px * 1.8 + 5, py * 4 + 5, pz * 1.8 + 5, seed) - 0.35)) * (1 + 0.25 * Math.sin(PI * py));
      return [px * r * k, py * (h + 0.35) - 0.35, pz * r * k];
    });
    m.add(put(g, { x, z, rz, rx, ry: seed }), ice, { glow: (f) => (f.ny < 0.42 ? 0.09 : 0.02), rough: 0.34, metal: 0.05 });
  };
  spire(0.06, -1.16, 0.6, 4.3, 1, { rz: 0.03 });
  spire(-0.36, -1.0, 0.48, 3.2, 2, { rz: 0.05 });
  spire(0.42, -1.02, 0.46, 2.75, 3, { rz: 0.05 });
  spire(-0.12, -1.0, 0.36, 2.4, 9, { rx: 0.06 });
  spire(0.2, -0.95, 0.3, 1.9, 10);
  spire(-0.7, -0.7, 0.32, 0.62, 4);
  spire(0.74, -0.68, 0.32, 0.55, 5);
  spire(0.02, -1.95, 0.42, 2.6, 6);
  spire(-1.8, -1.0, 0.36, 2.1, 7, { rz: 0.08 });
  spire(-1.6, -0.92, 0.2, 1.1, 11);
  spire(1.82, -1.02, 0.36, 1.7, 8, { rz: 0.08 });
  spire(1.64, -0.98, 0.2, 0.9, 12);
  // Its mouth: a brow of ice over a blue dark, hung with icicles.
  const deep = (f) => Math.hypot(f.x * 2.3, (f.y - 0.22) * 1.45);
  m.add(put(ball(1, 2).scale(0.36, 0.56, 0.1), { y: 0.36, z: -0.6 }), (f) => mix3([84, 182, 240], [8, 28, 54], clamp01(deep(f) * 1.2)), { glow: (f) => 0.85 * clamp01(1 - deep(f)), flat: true });
  for (const k of [-1, 1]) m.add(rock(0.24, 0.56, 0.3, { seed: 20 + k, detail: 2, rough: 0.3 }).translate(k * 0.46, 0.3, -0.56), ice, frozen);
  m.add(rock(0.62, 0.22, 0.34, { seed: 23, detail: 2, rough: 0.32 }).translate(0, 0.97, -0.6), ice, frozen);
  for (let i = 0; i < 15; i++) {
    const x = -0.42 + i * 0.06;
    m.add(put(spike(0.032, 0.12 + 0.34 * odd(i, 30), 5), { x, y: 0.86 + 0.06 * Math.cos(x * 3), z: -0.38 + 0.05 * sway(i, 31), rx: PI }), [196, 228, 246], { glow: 0.3, rough: 0.2, flat: true });
  }
  // The jaws, stood on end and meeting over it, narrow below (whoever stands beyond shows beside them), the stumps of teeth along them.
  for (const k of [-1, 1]) {
    m.add(limb([[k * 0.66, -0.35, -0.3], [k * 0.5, 0.6, -0.34], [k * 0.54, 1.35, -0.38], [k * 0.94, 2.15, -0.42], [k * 0.9, 3.05, -0.45], [k * 0.5, 3.8, -0.48], [k * 0.02, 4.3, -0.5]], (t) => mix(0.17, 0.055, t) * (1 + 0.25 * Math.sin(PI * t)), { seg: 9, steps: 18, ridge: 0.1, seed: 40 + k }), old);
    for (let i = 0; i < 8; i++) { const t = i / 7; m.add(put(spike(0.032, 0.17, 4), { x: k * mix(0.86, 0.44, t ** 1.9), y: 2.1 + t * 1.6, z: -0.4 - 0.07 * t, rz: k * (1.45 - t * 0.5) }), old); }
  }
  // Ribs after them, smaller towards the front, one of them broken.
  for (const [i, [z, r, h, w]] of [[0.02, 0.82, 1.08, 0.07], [0.36, 0.76, 0.98, 0.062], [0.68, 0.64, 0.8, 0.052]].entries()) {
    for (const k of [-1, 1]) {
      const broken = i === 1 && k === 1;
      const pts = [[k * r * 0.8, -0.3, z], [k * r * 1.02, h * 0.35, z - 0.02], [k * r * 0.98, h * 0.68 * (broken ? 0.75 : 1), z - 0.05]];
      if (!broken) pts.push([k * r * 0.62, h * 0.94, z - 0.1], [k * r * 0.2, h * 1.04, z - 0.14]);
      m.add(limb(pts, (t) => w * (broken ? 1 : mix(1.15, 0.32, t)), { seg: 7, steps: 12, ridge: 0.12, seed: 50 + i * 2 + k }), old);
    }
  }
  // Its backbone, half under the snow, going away to the left; drifts over everything.
  for (let i = 0; i < 6; i++) {
    const x = -0.5 - i * 0.07; const z = 0.5 + i * 0.1; const s = 0.1 - i * 0.008;
    m.add(put(rock(s, s * 0.8, s * 0.7, { seed: 70 + i, detail: 1 }), { x, y: 0.05, z }), old);
    m.add(put(stone(s * 0.5, s * 2, s * 0.5, { seed: 80 + i, up: 2, foot: 0, top: 0.5 }), { x, y: 0.06, z, rx: -0.3 }), old);
  }
  for (const [x, z, rx, rz, h, i] of [[-0.7, -0.22, 0.36, 0.3, 0.2, 1], [0.72, -0.2, 0.36, 0.3, 0.18, 2], [0.5, 0.56, 0.3, 0.2, 0.1, 3], [-0.36, 0.72, 0.34, 0.18, 0.09, 4], [0, -1.5, 0.5, 0.3, 0.3, 5]]) {
    m.add(rock(rx, h, rz, { seed: 90 + i, detail: 2, rough: 0.18 }).translate(x, 0, z), (f) => mix3([206, 218, 232], [244, 248, 252], 0.25 + 0.25 * f.ny + 0.5 * odd(f.i, 7)));
  }
  m.lamp(0, 0.42, -0.28, [120, 206, 255], 1.1, 0.95);
  m.lamp(0, 1.7, -0.1, [120, 190, 240], 0.9, 0.25);
  return m;
}

// ------------------------------------------------------------------ the gloamwood

/**
 * A mushroom's cap: domed over, gilled under (the gills give `shine`), its rim ragged; `tear`: where it is torn (an angle
 * from +z) and how wide; `spots`: how many warts it has.
 */
function cap(m, { at, r, h, seed, tear = null, seg = 14, top, gill, shine, spots = 0 }) {
  const UP = 7;
  const rim = (a) => r * (1 + 0.09 * Math.sin(a * 3 + seed) + 0.1 * (noise(Math.cos(a) * 2.5 + 5, Math.sin(a) * 2.5 + 5, seed, 7) - 0.5));
  const cut = (a) => { const u = tear ? turnOf(a, tear[0]) / tear[1] : 1; return u >= 1 ? 1 : 0.34 + 0.66 * u ** 1.5; };
  const point = (i, j, under) => {
    const a = ((j % seg) / seg) * TAU; const t = i / UP; const far = rim(a) * cut(a) * t;
    const dome = h * (1 - t ** 2.3) - 0.12 * r * smooth(0.75, 1, t);
    const y = under ? mix(-0.05 * h, dome - 0.05, t ** 1.5) + (j % 2 ? 0.05 * r * Math.sin(PI * t) : 0) : dome;
    return [Math.sin(a) * far, y + 0.05 * r * Math.sin(a * 4 + seed) * t * t, Math.cos(a) * far];
  };
  for (const under of [false, true]) {
    const pos = [];
    for (let i = 0; i < UP; i++) {
      for (let j = 0; j < seg; j++) {
        const [a, b, c, d] = [point(i, j, under), point(i + 1, j, under), point(i + 1, j + 1, under), point(i, j + 1, under)];
        if (under) pos.push(...a, ...c, ...b, ...a, ...d, ...c); else pos.push(...a, ...b, ...c, ...a, ...c, ...d);
      }
    }
    m.add(put(triangles(pos), at), under ? (f) => mix3(gill, [255, 255, 226], 0.35 * odd(f.i, seed)) : top, { glow: under ? (f) => shine * (0.6 + 0.4 * odd(f.i, seed + 1)) : 0 });
  }
  for (let i = 0; i < spots; i++) {
    const a = odd(i, seed + 60) * TAU; const t = 0.2 + 0.68 * Math.sqrt(odd(i, seed + 61));
    if (cut(a) < 0.9) continue;
    m.add(put(ball((0.045 + 0.06 * odd(i, seed + 62)) * r, r > 1 ? 1 : 0).scale(1, 0.5, 1).translate(Math.sin(a) * r * t, h * (1 - t ** 2.3), Math.cos(a) * r * t), at), [196, 216, 196], { glow: 0.3 });
  }
}

/** The Lantern Hollow: a mushroom the size of a tree, its trunk split, and the light in it that everything flies to. */
function lanternHollow() {
  const m = new Sculpt();
  const X = 0; const Z = -0.72;
  const light = [240, 244, 188];
  // The trunk: a wall round a hollow, open in front from the ground to a point.
  const R = (y) => 0.4 + 0.24 * Math.exp(-(((y + 0.1) / 0.34) ** 2)) - 0.06 * smooth(0.6, 1.9, y) + 0.24 * smooth(2.5, 3.4, y);
  const split = (y) => 0.74 * Math.sqrt(clamp01(1 - (y - 0.1) / 2.4)) * (0.86 + 0.2 * noise(1, y * 3, 1, 3));
  const UP = 22; const ROUND = 26;
  const wall = (inner) => {
    const point = (i, j) => {
      const y = -0.35 + (i / UP) * 3.75; const g = split(Math.max(0.1, y)); const a = g + (j / ROUND) * (TAU - 2 * g);
      const f = 1 + 0.07 * Math.sin(a * 9 + y * 1.3) + 0.14 * (noise(Math.cos(a) * 2 + 5, y * 1.4 + 5, Math.sin(a) * 2 + 5, 4) - 0.5);
      const r = R(y) * f - (inner ? 0.1 : 0);
      return [X + Math.sin(a) * r, y, Z + Math.cos(a) * r];
    };
    const pos = [];
    for (let i = 0; i < UP; i++) {
      for (let j = 0; j < ROUND; j++) {
        const [a, b, c, d] = [point(i, j), point(i, j + 1), point(i + 1, j + 1), point(i + 1, j)];
        if (inner) pos.push(...a, ...c, ...b, ...a, ...d, ...c); else pos.push(...a, ...b, ...c, ...a, ...c, ...d);
      }
    }
    return triangles(pos);
  };
  const flesh = (f) => mix3([96, 84, 108], [176, 164, 172], noise(Math.atan2(f.x - X, f.z - Z) * 5 + 20, f.y * 1.1 + 5, 2, 5) * 0.75 + 0.25 * odd(f.i, 1));
  m.add(wall(false), (f) => mix3(flesh(f), [70, 88, 62], smooth(0.6, 0, f.y) * noise(f.x * 4 + 13, f.y * 4, f.z * 4 + 13, 6)));
  m.add(wall(true), (f) => mix3([132, 108, 58], [188, 160, 88], odd(f.i, 2)), { glow: (f) => 0.3 * (1 - 0.5 * smooth(1.2, 2.6, f.y)) });
  // The torn lips of the split, curling out.
  for (const k of [-1, 1]) {
    const pts = [0, 0.5, 1, 1.5, 2, 2.4].map((y) => { const a = k * (split(Math.max(0.1, y)) + 0.02); const r = R(y) + 0.02; return [X + Math.sin(a) * r, y - (y === 0 ? 0.2 : 0), Z + Math.cos(a) * r]; });
    m.add(limb(pts, (t) => 0.075 * (1 - 0.5 * t), { seg: 6, steps: 12, ridge: 0.25, seed: 6 + k }), flesh);
  }
  // In it, what makes the light: a cocoon, slung in threads.
  m.add(put(rock(0.15, 0.36, 0.15, { seed: 5, detail: 2, rough: 0.2 }), { x: X, y: 1.16, z: Z + 0.14 }), (f) => mix3([236, 186, 84], [250, 224, 130], odd(f.i, 3)), { glow: 0.8, flat: true });
  for (let i = 0; i < 9; i++) {
    const a = odd(i, 40) * TAU; const y = 0.5 + 1.5 * odd(i, 41);
    m.add(limb([[X, 1.16 + sway(i, 42) * 0.2, Z + 0.14], [X + Math.sin(a) * 0.2, mix(1.16, y, 0.6) - 0.03, Z + Math.cos(a) * 0.18], [X + Math.sin(a) * 0.34, y, Z + Math.cos(a) * 0.3]], () => 0.007, { seg: 3, steps: 4, ridge: 0 }), [250, 250, 220], { glow: 0.7, flat: true });
  }
  for (let i = 0; i < 9; i++) m.add(put(rock(0.13, 0.07, 0.12, { seed: 30 + i, detail: 1 }), { x: X + sway(i, 43) * 0.3, y: 0.02, z: Z + 0.12 + sway(i, 44) * 0.24, ry: i }), (f) => mix3([78, 92, 52], [128, 132, 70], odd(f.i, i)), { glow: 0.12 });
  // Its cap, torn over the split.
  const indigo = (f) => mix3([52, 46, 92], [112, 88, 138], 0.6 * noise(f.x * 4 + 9, f.y * 4, f.z * 4 + 9, 8) + 0.4 * odd(f.i, 5));
  const teal = (f) => mix3([44, 84, 96], [96, 138, 138], odd(f.i, 6));
  cap(m, { at: { x: X, y: 3.28, z: Z, rx: -0.2, rz: 0.05 }, r: 1.42, h: 0.98, seed: 2, tear: [0.35, 0.55], seg: 40, top: indigo, gill: [186, 214, 172], shine: 0.5, spots: 22 });
  // A second, younger, out of the side of the first; and the ones about its foot, and out on the corners.
  m.add(limb([[X - 0.28, 1.6, Z], [X - 0.62, 1.9, Z + 0.02], [X - 0.76, 2.36, Z]], (t) => mix(0.1, 0.06, t), { seg: 7, steps: 7, seed: 9 }), flesh);
  cap(m, { at: { x: X - 0.77, y: 2.3, z: Z, rz: 0.16 }, r: 0.42, h: 0.32, seed: 5, seg: 18, top: indigo, gill: [186, 224, 180], shine: 0.7, spots: 7 });
  for (const [x, z, r, h, i] of [[-0.74, -0.2, 0.22, 0.42, 1], [-0.56, 0.1, 0.13, 0.22, 2], [0.72, -0.28, 0.2, 0.5, 3], [0.84, 0.02, 0.13, 0.26, 4], [0.58, 0.36, 0.1, 0.17, 5], [-0.84, 0.3, 0.1, 0.18, 6], [-1.78, -1.0, 0.44, 1.9, 7], [1.8, -1.0, 0.38, 1.4, 8], [0.1, -1.78, 0.5, 2.2, 9], [-0.3, 0.72, 0.09, 0.14, 10], [1.55, -1.12, 0.2, 0.7, 11], [-1.52, -1.1, 0.2, 0.9, 12]]) {
    const lean = sway(i, 50);
    m.add(limb([[x, -0.35, z], [x + 0.04 * lean, h * 0.5, z], [x + 0.08 * lean, h, z]], (t) => r * mix(0.3, 0.2, t), { seg: 7, steps: 5, seed: 10 + i }), flesh);
    cap(m, { at: { x: x + 0.08 * lean, y: h - r * 0.1, z, rx: 0.1 * sway(i, 51), rz: 0.14 * sway(i, 52) }, r, h: r * 0.75, seed: 10 + i, top: i % 3 ? indigo : teal, gill: [190, 232, 190], shine: 0.85, spots: 4 });
  }
  // Shelves up the trunk, and lanterns hung from the cap.
  for (let i = 0; i < 9; i++) {
    const a = 1.1 + i * 0.62; const y = 0.35 + i * 0.25; const r = R(y) + 0.04;
    m.add(put(ball(1, 1).scale(0.17, 0.035, 0.14), { x: X + Math.sin(a) * r, y, z: Z + Math.cos(a) * r, ry: a }), (f) => (f.ny > 0 ? [146, 108, 92] : [220, 236, 180]), { glow: (f) => (f.ny > 0 ? 0 : 0.7) });
  }
  for (let i = 0; i < 11; i++) {
    const a = 0.9 + (i / 11) * 4.6 + sway(i, 70) * 0.15; const r = 0.55 + 0.6 * odd(i, 71);
    const x = X + Math.sin(a) * r; const z = Z + Math.cos(a) * r;
    const y0 = 3.42; const l = (Math.abs(x) > 0.45 ? 0.6 : 1) * (0.5 + 0.7 * odd(i, 72));
    m.add(limb([[x, y0, z], [x + 0.01, y0 - l * 0.5, z], [x, y0 - l, z]], () => 0.008, { seg: 3, steps: 3, ridge: 0 }), [150, 150, 120], { flat: true, soft: (vx, vy) => 4 * (y0 - vy) });
    m.add(put(ball(0.066, 1).scale(1, 1.4, 1), { x, y: y0 - l - 0.05, z }), light, { glow: 1, flat: true, soft: 4 * l });
  }
  m.lamp(X, 1.16, Z + 0.34, [236, 206, 110], 1.0, 0.5);
  m.lamp(X, 0.6, Z + 0.8, [230, 222, 130], 1.0, 0.6);
  m.lamp(X, 2.6, Z + 0.5, [196, 222, 140], 1.3, 0.5);
  return m;
}

// ------------------------------------------------------------------ the lookouts

/** What a lookout is built of, and how it has fared, by country. */
const LOOKOUTS = Object.freeze({
  emberwood: { stone: [150, 118, 92], wood: [104, 72, 48], lean: 0.02, ivy: [176, 66, 26] },
  drownmoor: { stone: [104, 112, 98], wood: [78, 72, 56], lean: 0.075, ivy: [88, 108, 54] },
  barrowdowns: { stone: [152, 146, 130], wood: [112, 92, 68], lean: 0.015, banner: [112, 60, 84] },
  ashlands: { stone: [92, 82, 80], wood: [44, 37, 34], lean: 0.035, burnt: true },
  palereach: { stone: [140, 152, 166], wood: [106, 98, 92], lean: 0.02, icicles: true },
  gloamwood: { stone: [104, 98, 122], wood: [82, 72, 78], lean: 0.03, fungus: true },
});

/** A watch-tower, old and not quite fallen: a stair up the outside of it, a floor and half a roof at the top, and a fire. */
function lookout({ stone: base, wood, lean, ivy = null, banner = null, icicles = false, fungus = false, burnt = false }) {
  const m = new Sculpt();
  const Z = -0.64;
  const H = 3.25;
  const Y = H + 0.02;
  const R = (y) => 0.42 - 0.11 * smooth(0, H, y) + 0.06 * smooth(0.3, 0, y);
  // All of it leans together, from its foot.
  const tip = (y) => y * y * lean * 0.4 + y * lean * 0.5;
  const add = (g, paint, o) => m.add(warp(g, (x, y, z) => [x + tip(y), y, z]), paint, o);
  // Its wall, higher on the left; the right of it has come down at the top.
  const top = (a) => H - 0.85 * smooth(1.1, 0.2, turnOf(a, 1.9)) - 0.12 * noise(Math.cos(a) * 3 + 5, Math.sin(a) * 3 + 5, 1, 8);
  const SLITS = [[0.28, 1.42], [-0.45, 2.3], [2.6, 1.8], [-1.9, 1.3]];
  const COURSES = 26; const ROUND = 13;
  for (let c = -2; c < COURSES; c++) {
    const y0 = (c / COURSES) * H; const y1 = ((c + 1) / COURSES) * H; const y = (y0 + y1) / 2; const r = R(y);
    for (let i = 0; i < ROUND; i++) {
      const a0 = ((i + (c & 1) * 0.5) / ROUND) * TAU; const a1 = a0 + TAU / ROUND; const a = (a0 + a1) / 2;
      if (y > top(a) || (turnOf(a, 0.05) < 0.36 && y < 0.56) || SLITS.some(([sa, sy]) => turnOf(a, sa) < 0.2 && Math.abs(y - sy) < 0.135)) continue;
      const id = (c + 3) * 37 + i;
      let paint = base.map((v) => v * (0.7 + 0.46 * odd(id, 3)));
      if (burnt) paint = mix3(paint, [34, 30, 30], 0.35 + 0.4 * smooth(0.8, 2.4, y));
      if (ivy && noise(Math.sin(a) * 2.4 + 6, y * 1.4 + 3, Math.cos(a) * 2.4 + 6, 9) > 0.56) paint = mix3(paint, ivy, 0.35);
      add(block(r - 0.1, r * (1 + 0.05 * sway(id, 1)) + (odd(id, 2) > 0.9 ? 0.025 : 0), a0 + 0.016, a1 - 0.016, y0 + 0.008, y1 - 0.004, 0, Z), paint);
    }
  }
  // The dark in it, and its door.
  add(new THREE.CylinderGeometry(0.2, 0.27, H - 1, 10).translate(0, (H - 1) / 2, Z), [20, 17, 15]);
  add(boxAt(0.46, 0.1, 0.16, 0.02, 0.62, Z + 0.39), base.map((v) => v * 0.95));
  for (const k of [-1, 1]) add(boxAt(0.09, 0.6, 0.14, 0.02 + k * 0.19, 0.27, Z + 0.39), base.map((v) => v * 0.84));
  // The stair, out of the wall: up from the front to the left and round; here and there a step is gone.
  for (let i = 0; i < 32; i++) {
    if (i === 12 || i === 19 || i === 20 || i === 27) continue;
    const a = -0.55 - i * 0.235; const y = 0.1 + i * 0.096; const r = R(y);
    add(block(r - 0.05, r + 0.2 + 0.03 * sway(i, 20), a - 0.14, a + 0.14, y - 0.07, y, 0, Z), base.map((v) => v * (0.9 + 0.28 * odd(i, 21)) * (burnt ? 0.7 : 1)));
  }
  // The floor at the top, its beams standing out, and the posts and rails round it.
  const timber = (f) => wood.map((v) => v * (0.72 + 0.5 * odd(f.i, 30)));
  for (let i = 0; i < 8; i++) add(put(new THREE.BoxGeometry(1.16 - 0.14 * odd(i, 31), 0.06, 0.06), { y: Y - 0.07, z: Z, ry: (i / 8) * PI + 0.2 }), timber);
  for (let i = 0; i < 11; i++) {
    const x = -0.45 + i * 0.09;
    add(boxAt(0.08, 0.03, 2 * Math.sqrt(Math.max(0.02, 0.25 - x * x)) * (i > 8 ? 0.6 : 1) - 0.06 * odd(i, 32), x, Y - 0.02, Z + 0.04 * sway(i, 33)), timber);
  }
  const POSTS = [[-0.42, 0.22, 0.78], [-0.36, -0.28, 0.82], [0.1, -0.44, 0.8], [0.42, -0.16, 0.5], [0.36, 0.28, 0.34], [-0.04, 0.46, 0.72]];
  POSTS.forEach(([x, z, h], i) => add(limb([[x, Y - 0.12, Z + z], [x, Y + h * 0.5, Z + z], [x + 0.02 * sway(i, 35), Y + h, Z + z]], () => 0.03, { seg: 5, steps: 3, ridge: 0.2, seed: i }), timber));
  for (const [i, j, h] of [[0, 1, 0.3], [1, 2, 0.3], [2, 3, 0.27], [0, 5, 0.28], [3, 4, 0.24]]) add(limb([[POSTS[i][0], Y + h, Z + POSTS[i][1]], [POSTS[j][0], Y + h - 0.03, Z + POSTS[j][1]]], () => 0.018, { seg: 4, steps: 2, ridge: 0 }), timber);
  // Half a roof: shingles in rows on the left and the back, gone on the right.
  const PEAK = Y + 1.16;
  for (let row = 0; row < 5; row++) {
    for (let i = 0; i < 12; i++) {
      const a = ((i + (row % 2) / 2) / 12) * TAU; const id = row * 12 + i; const t = row / 5;
      if (turnOf(a, 1.35) < 1.15 - row * 0.09 + 0.25 * sway(id, 40) || (turnOf(a, 0.1) < 0.5 && row < 2)) continue;
      add(put(new THREE.BoxGeometry(0.34 * mix(1, 0.4, t), 0.028, 0.2).rotateX(0.66).translate(0, mix(Y + 0.74, PEAK - 0.06, t), mix(0.64, 0.1, t)), { ry: a, z: Z }), mix3(wood, [70, 62, 56], 0.5 * odd(id, 41)).map((v) => v * (0.62 + 0.5 * odd(id, 42))));
    }
  }
  add(limb([[0, Y + 0.95, Z], [0, PEAK + 0.16, Z]], (t) => 0.03 * (1 - 0.5 * t), { seg: 5, steps: 2 }), timber);
  // The fire: an iron basket on a foot, and what burns in it.
  add(new THREE.CylinderGeometry(0.15, 0.09, 0.14, 8, 1, true).translate(0, Y + 0.26, Z), [52, 48, 48], { rough: 0.5, metal: 0.5 });
  add(new THREE.CylinderGeometry(0.03, 0.08, 0.2, 6).translate(0, Y + 0.09, Z), [52, 48, 48], { rough: 0.5, metal: 0.5 });
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4; const h = 0.2 + 0.2 * odd(i, 50);
    add(put(flame(h, 0.075), { x: Math.cos(a) * 0.065, y: Y + 0.27, z: Z + Math.sin(a) * 0.065 }), (f) => mix3([255, 186, 70], [246, 96, 22], clamp01((f.y - Y - 0.3) / h)), { glow: 1, flat: true, soft: (vx, vy) => (vy > Y + 0.4 ? 6 : 0) });
  }
  // About its foot: what came down.
  for (let i = 0; i < 20; i++) {
    const a = 0.3 + odd(i, 60) * 2.4; const r = 0.5 + 0.42 * odd(i, 61);
    m.add(put(new THREE.BoxGeometry(0.17, 0.1, 0.12), { x: Math.sin(a) * r, y: 0.04 + 0.05 * odd(i, 62), z: Z + 0.15 + Math.cos(a) * r, ry: odd(i, 63) * PI, rx: sway(i, 64) * 0.4, rz: sway(i, 65) * 0.4 }), base.map((v) => v * (0.62 + 0.5 * odd(i, 66))));
  }
  for (const [x, z, l, r] of [[0.62, 0.1, 0.7, 0.5], [0.5, -0.1, 0.55, 1.2]]) m.add(put(new THREE.BoxGeometry(l, 0.06, 0.07), { x, y: 0.05, z, ry: r, rz: 0.06 }), timber);
  // What its country has done to it.
  if (ivy) for (let i = 0; i < 70; i++) {
    const a = -0.9 + sway(i, 70) * 1.1 + (i % 3 === 0 ? 2.2 : 0); const y = 2.8 * odd(i, 71) ** 1.2 + 0.05; const r = R(y) + 0.045;
    add(put(flake(0.16, 0.12), { rx: 1.2 + 0.5 * sway(i, 72), rz: sway(i, 73), ry: a, x: Math.sin(a) * r, y, z: Z + Math.cos(a) * r }), ivy.map((v) => v * (0.6 + 0.6 * odd(i, 74))), { flat: true, soft: 2 });
  }
  if (banner) {
    const cloth = (f) => (Math.abs(f.x + 0.02) < 0.05 && f.y > Y - 0.75 && f.y < Y - 0.3 ? [214, 190, 130] : banner.map((v) => v * (0.8 + 0.4 * odd(f.i, 80))));
    for (const back of [false, true]) {
      const g = new THREE.PlaneGeometry(0.3, 1.05, 4, 8).translate(0, -0.52, 0);
      if (back) g.rotateY(PI);
      add(warp(g, (x, y, z) => [x * (1 - 0.1 * Math.abs(y)) + 0.02 * Math.sin(y * 6), y < -1 ? y + 0.2 * odd(Math.round(x * 14), 81) : y, z + 0.05 * Math.sin(x * 9 + y * 4)]).translate(-0.02, Y - 0.1, Z + 0.56), cloth, { flat: true, soft: (vx, vy) => 10 * clamp01(Y - 0.1 - vy) });
    }
  }
  if (icicles) for (let i = 0; i < 26; i++) {
    const a = i * 2.4; const r = 0.42 + 0.18 * odd(i, 90);
    add(put(spike(0.022, 0.12 + 0.24 * odd(i, 91), 4), { rx: PI, x: Math.sin(a) * r, y: Y - 0.07, z: Z + Math.cos(a) * r }), [206, 232, 248], { glow: 0.12, rough: 0.2, flat: true });
  }
  if (fungus) for (let i = 0; i < 16; i++) {
    const a = -1.2 + i * 0.5; const y = 0.2 + 2.4 * odd(i, 95); const r = R(y) + 0.05; const s = 0.07 + 0.07 * odd(i, 96);
    add(put(ball(1, 1).scale(s, s * 0.3, s * 0.8), { ry: a, x: Math.sin(a) * r, y, z: Z + Math.cos(a) * r }), (f) => (f.ny > 0 ? [112, 92, 150] : [190, 244, 206]), { glow: (f) => (f.ny > 0 ? 0.12 : 0.95), flat: true });
  }
  m.lamp(tip(Y), Y + 0.45, Z, [255, 170, 84], 1.0, 1.0);
  return m;
}

// ------------------------------------------------------------------ the waystones

/** The marks cut in a waystone: strokes, each a line through points across (−1…1) and up (0…1) its place on the face. */
const RUNES = Object.freeze([
  [[[-0.5, 0], [-0.5, 1], [0.55, 0.72], [-0.5, 0.42]]],
  [[[0.5, 1], [-0.5, 0.52], [0.5, 0]]],
  [[[0, 0], [0, 1]], [[-0.7, 1], [0, 0.55], [0.7, 1]]],
  [[[-0.6, 0], [-0.6, 0.75], [0.6, 1], [0.6, 0.25]]],
  [[[0.45, 1], [-0.45, 0.72], [0.45, 0.36], [-0.45, 0]]],
  [[[-0.5, 0], [-0.5, 1]], [[-0.5, 0.95], [0.6, 0.62]], [[-0.5, 0.55], [0.6, 0.22]]],
  [[[0, 0], [0, 1]], [[-0.6, 0.3], [0, 0.62], [0.6, 0.3]]],
]);

/**
 * A waystone: one giant stone, rough-hewn, bound with two bands and cut with marks as tall as a man, that burn once it is
 * attuned (as assets/banners/waystone.webp shows it). Cairns stand about its foot, and a ring of flags is laid where one
 * who calls on it stands.
 */
function waystone() {
  const m = new Sculpt();
  const Z = HEART.z;
  const pale = [160, 151, 137];
  const moss = [94, 112, 62];
  const soil = [74, 68, 56];
  // (Deep, so that it reads as cut and dark until the stone is attuned, and as blue, not white, once it burns.)
  const azure = [52, 128, 240];
  const N = WAYSTONE_SHAPE.corners.length;
  const ROWS = WAYSTONE_SHAPE.rows;
  const corner = waystoneCorner;
  const tris = [];
  for (let row = 0; row < ROWS.length - 1; row++) {
    for (let i = 0; i < N; i++) {
      const [a, b, c, d] = [corner(row, i), corner(row, i + 1), corner(row + 1, i + 1), corner(row + 1, i)];
      tris.push(...a, ...b, ...c, ...a, ...c, ...d);
    }
  }
  const { peak } = WAYSTONE_SHAPE;
  for (let i = 0; i < N; i++) tris.push(...corner(ROWS.length - 1, i), ...corner(ROWS.length - 1, i + 1), ...peak);
  m.add(triangles(tris), weathered(pale, { cover: moss, from: 0.35, patch: 0.4, vary: 0.26, seed: 31, low: soil }));

  /** The point of its face `i` that is `u` (0…1) across it at height `y`, `out` in front of the stone. */
  const onFace = (i, u, y, out) => {
    let row = 0;
    while (row < ROWS.length - 2 && y > ROWS[row + 1][0]) row++;
    const v = clamp01((y - ROWS[row][0]) / (ROWS[row + 1][0] - ROWS[row][0]));
    const [a, b, c, d] = [corner(row, i), corner(row, i + 1), corner(row + 1, i + 1), corner(row + 1, i)];
    const p = u >= v ? [0, 1, 2].map((k) => a[k] * (1 - u) + b[k] * (u - v) + c[k] * v) : [0, 1, 2].map((k) => a[k] * (1 - v) + d[k] * (v - u) + c[k] * u);
    const [dx, dz] = [b[0] - a[0], b[2] - a[2]];
    const l = Math.hypot(dx, dz);
    return [p[0] - (dz / l) * out, p[1], p[2] + (dx / l) * out];
  };
  const wide = (i, y) => { const a = onFace(i, 0, y, 0); const b = onFace(i, 1, y, 0); return Math.hypot(b[0] - a[0], b[2] - a[2]); };
  /** A line cut in face `i` through `points` ([across from its middle, height], in hex sizes): a dark groove, and the light in it. */
  const cut = (i, points, w) => {
    for (const [half, out, paint, glow] of [[w * 0.92, 0.012, [40, 42, 54], 0], [w * 0.56, 0.02, azure, 1.6]]) {
      const pos = [];
      for (let n = 0; n < points.length - 1; n++) {
        const [p, q] = [points[n], points[n + 1]];
        const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
        const [ex, ey] = [((q[0] - p[0]) / l) * half, ((q[1] - p[1]) / l) * half];
        const steps = Math.max(1, Math.ceil(l / 0.07));
        const at = (t, side) => {
          const x = mix(p[0] - ex, q[0] + ex, t) - ey * side; const y = mix(p[1] - ey, q[1] + ey, t) + ex * side;
          return onFace(i, 0.5 + x / wide(i, y), y, out);
        };
        for (let s = 0; s < steps; s++) {
          const [a, b, c, d] = [at(s / steps, -1), at((s + 1) / steps, -1), at((s + 1) / steps, 1), at(s / steps, 1)];
          pos.push(...a, ...b, ...c, ...a, ...c, ...d);
        }
      }
      m.add(triangles(pos), paint, { glow, flat: true });
    }
  };
  const rune = (i, which, y, h, w = h * 0.4, line = 0.066) => {
    for (const stroke of RUNES[which]) cut(i, stroke.map(([x, up]) => [x * w, y + up * h]), line);
  };
  // The great marks down its front and its back; smaller ones on the faces beside them.
  const ring = Array.from({ length: 13 }, (_, k) => [Math.sin((k / 12) * TAU) * 0.18, 3.4 + Math.cos((k / 12) * TAU) * 0.22]);
  for (const face of [0, 4]) {
    cut(face, ring, 0.062);
    cut(face, [[0, 3.36], [0, 3.44]], 0.07);
    rune(face, face ? 3 : 2, 2.42, 0.6);
    rune(face, face ? 6 : 0, 1.4, 0.66);
    rune(face, face ? 1 : 4, 0.42, 0.62);
  }
  for (const [face, a, b, c] of [[1, 5, 1, 3], [7, 1, 3, 6], [3, 0, 4, 2], [5, 4, 0, 5]]) {
    rune(face, a, 2.48, 0.46, 0.11, 0.05);
    rune(face, b, 1.46, 0.5, 0.12, 0.05);
    rune(face, c, 0.5, 0.46, 0.12, 0.05);
  }

  /** A band round it from `y0` to `y1`, standing `out` from the stone. */
  const band = (y0, y1, out, paint, how) => {
    const pos = [];
    const at = (i, y, o) => { const [x, , z] = onFace(i % N, 0, y, 0); const l = Math.hypot(x, z - Z); return [x * (1 + o / l), y, Z + (z - Z) * (1 + o / l)]; };
    for (let i = 0; i < N; i++) {
      const [a, b, c, d] = [at(i, y0, out), at(i + 1, y0, out), at(i + 1, y1, out), at(i, y1, out)];
      const [e, f] = [at(i, y1, -0.05), at(i + 1, y1, -0.05)];
      const [g, h] = [at(i, y0, -0.05), at(i + 1, y0, -0.05)];
      pos.push(...a, ...b, ...c, ...a, ...c, ...d, ...d, ...c, ...f, ...d, ...f, ...e, ...g, ...h, ...b, ...g, ...b, ...a);
    }
    m.add(triangles(pos), paint, how);
  };
  for (const y of [1.14, 2.16]) {
    band(y, y + 0.16, 0.05, (f) => [70, 88, 108].map((v) => v * (0.88 + 0.24 * odd(f.i, 5))), { rough: 0.7 });
    for (const e of [y - 0.035, y + 0.145]) band(e, e + 0.05, 0.068, [196, 160, 88], { rough: 0.45, metal: 0.5 });
  }

  // What it stands in: heaved earth and what has broken from it.
  m.add(rock(0.74, 0.2, 0.48, { seed: 6, detail: 2, rough: 0.25 }).translate(0, 0, Z), (f) => mix3([82, 92, 56], [112, 106, 84], noise(f.x * 6 + 9, f.y * 6, f.z * 6 + 9, 5)));
  for (const [i, [x, z, s]] of [[-0.62, -0.42, 0.19], [0.64, -0.5, 0.21], [-0.68, -0.92, 0.22], [0.6, -1.04, 0.19], [0.28, -0.3, 0.1], [-0.3, -0.29, 0.09]].entries()) {
    m.add(put(rock(s, s * 0.75, s * 0.85, { seed: i + 40, detail: 1, rough: 0.3 }), { x, y: s * 0.25, z, ry: i * 1.7 }), weathered(pale.map((v) => v * 0.86), { cover: moss, seed: i, low: soil }));
  }
  /** A cairn: flat stones, one on another, smaller as it goes up. */
  const cairn = (x, z, s, n, seed) => {
    let y = -0.04;
    for (let i = 0; i < n; i++) {
      const r = s * (1 - i * 0.62 / n); const h = r * 0.42;
      m.add(put(rock(r, h, r * 0.88, { seed: seed + i, detail: 1, rough: 0.22 }), { x: x + sway(seed, i) * s * 0.13, y: y + h * 0.8, z: z + sway(seed, i + 9) * s * 0.13, ry: odd(seed, i) * TAU }), weathered(pale.map((v) => v * (0.72 + 0.3 * odd(seed, i + 3))), { cover: moss, seed: seed + i, vary: 0.2 }));
      y += h * 1.5;
    }
  };
  cairn(-0.76, -0.02, 0.18, 5, 51);
  cairn(0.77, -0.08, 0.16, 4, 61);
  cairn(0.62, 0.5, 0.12, 3, 71);
  // The flags about the middle of the hex, a ring of light between them.
  for (let i = 0; i < 12; i++) {
    const a = ((i + 0.5) / 12) * TAU;
    m.add(put(block(0.4, 0.6 + 0.05 * sway(i, 81), a - 0.235, a + 0.235, -0.06, 0.035 + 0.012 * odd(i, 82)), {}), pale.map((v) => v * (0.66 + 0.26 * odd(i, 83))));
    m.add(block(0.335, 0.39, a - 0.2, a + 0.2, -0.02, 0.03), azure, { glow: 1.5, flat: true });
  }
  for (let i = 0; i < 16; i++) {
    const a = odd(i, 91) * TAU; const r = 0.68 + 0.14 * odd(i, 92);
    tuft(m, Math.sin(a) * r, Math.cos(a) * r * 0.9, 0.15 + 0.09 * odd(i, 93), [96 + 24 * odd(i, 94), 114, 60], i + 200);
  }
  return m;
}

const BUILD = Object.freeze({
  waystone,
  lair_greenwood: wolfStones,
  lair_emberwood: burningOak,
  lair_drownmoor: sunkenTree,
  lair_barrowdowns: kingsBarrow,
  lair_ashlands: kiln,
  lair_palereach: whiteDen,
  lair_gloamwood: lanternHollow,
  ...Object.fromEntries(Object.entries(LOOKOUTS).map(([id, how]) => [`lookout_${id}`, () => lookout(how)])),
});

/** The geometry of landmark `key` (landmarkSites.js LANDMARK_KEYS), as figureModels.js `buildModel` gives one. */
export function buildLandmark(key) {
  if (!LANDMARK_KEYS.includes(key) || !BUILD[key]) throw new Error(`no landmark model for ${key}`);
  return BUILD[key]().build();
}
