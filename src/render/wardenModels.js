/**
 * The cliff stair, carved in code for the fight with the Stair-warden (glWarden.js places it, wardenStage.js says
 * where things stand): the two floors and the worn steps between them, the posts of the gate, the cliff on the
 * left and the broken edge on the right; the seals (a slab that can crack across, and its mark); the thorn that
 * grows up the warden; and the shield it lets go of, cut from its own model.
 *
 * Plain geometries with a colour by vertex, faceted as the rest of the land is. In the place's own axes
 * (X right, Y up, Z towards the viewer). The same stones every time.
 */
import * as THREE from '../vendor/three.module.min.js';
import { colour } from './glKit.js';
import { limb, mix3, noise, odd, put, rock, stone, sway, warp } from './sculpt.js';
import { GATE, riseAt, STEPS, WARDEN_AT } from './wardenStage.js';

const SLATE = [92, 98, 106];
const PALE = [128, 134, 140];
const DARK = [50, 54, 60];
const LICHEN = [104, 110, 96];

/** Geometries put together, each `[geo, (x, y, z, ny, i) => rgb]`: flat faces, a colour to each. */
function gather(parts) {
  const pos = []; const col = [];
  const a = new THREE.Vector3(); const b = new THREE.Vector3(); const c = new THREE.Vector3(); const n = new THREE.Vector3(); const m = new THREE.Vector3();
  for (const [geo, paint] of parts) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i += 3) {
      a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
      m.copy(a).add(b).add(c).divideScalar(3);
      n.copy(b).sub(a).cross(c.clone().sub(a)).normalize();
      const rgb = typeof paint === 'function' ? paint(m.x, m.y, m.z, n.y, i / 3) : paint;
      const k = colour(...rgb);
      for (const v of [a, b, c]) { pos.push(v.x, v.y, v.z); col.push(k.r, k.g, k.b); }
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  out.computeVertexNormals();
  return out;
}
const times = (rgb, k) => [rgb[0] * k, rgb[1] * k, rgb[2] * k];
/** Stone of tone `k`, paler where it faces up, lichened and stained by patches. */
const weathered = (base, k = 1, seed = 0) => (x, y, z, ny, i) => {
  const v = noise(x * 1.7 + 40, y * 1.7 + 40, z * 1.7 + 40, seed);
  const up = Math.max(0, ny);
  const c = mix3(mix3(base, PALE, 0.35 * up), v > 0.62 ? LICHEN : DARK, v > 0.62 ? 0.3 : v < 0.36 ? 0.3 : 0);
  return times(c, k * (0.86 + 0.28 * odd(i, seed + 3)));
};

/** A flag or a block: `w` × `h` × `d`, its top at `y`, its corners knocked about a little. */
function flag(X, y, Z, w, h, d, seed, dip = 0) {
  const g = new THREE.BoxGeometry(w, h, d, 2, 1, 1);
  return warp(g, (x, yy, z) => {
    const top = yy > 0;
    const j = (s) => sway(Math.round(x * 53 + z * 97) + seed * 7, s) * 0.018;
    return [X + x * (top ? 0.97 : 1) + j(1), y - h / 2 + yy + (top ? j(2) * 0.6 - dip : 0), Z + z * (top ? 0.96 : 1) + j(3)];
  });
}

/** How far the floor runs to each side, and where it ends on the far side of the landing. */
const LEFT = -5.4;
const RIGHT = 7.4;
const BACK = -4.5;

/** The floors and the steps. Feet have worn them hollow along the middle of the way. */
export function stairGround() {
  const parts = [];
  const worn = (X) => 0.045 * Math.exp(-(((X - WARDEN_AT.X + 0.3) / 1.1) ** 2));
  // The lower floor: rows of flags, each a little off its neighbours.
  let Z = STEPS.at[0];
  for (let row = 0; row < 11; row++) {
    const d = 0.62 + 0.16 * odd(row, 5);
    for (let X = LEFT - odd(row, 2) * 0.7, n = 0; X < RIGHT; n++) {
      const w = 0.7 + 0.55 * odd(row * 13 + n, 1);
      parts.push([flag(X + w / 2, sway(row * 31 + n, 4) * 0.012, Z + d / 2, w - 0.02, 0.3, d - 0.02, row * 17 + n), weathered(SLATE, 0.8 + 0.2 * odd(row * 7 + n, 9), row + n)]);
      X += w;
    }
    Z += d;
  }
  // The steps: long worn blocks.
  STEPS.at.forEach((at, i) => {
    const y = STEPS.rise * (i + 1);
    const next = STEPS.at[i + 1] ?? at - 0.42;
    for (let X = LEFT - odd(i, 12) * 0.8, n = 0; X < RIGHT; n++) {
      const w = 0.8 + 0.6 * odd(i * 19 + n, 11);
      const mid = X + w / 2;
      parts.push([flag(mid, y + sway(i * 11 + n, 6) * 0.008, (at + next) / 2 - 0.02, w - 0.015, 0.34, at - next + 0.04, 200 + i * 23 + n, worn(mid)), weathered(PALE, 0.82 + 0.16 * odd(i * 5 + n, 13), 20 + i + n)]);
      X += w;
    }
  });
  // The landing.
  Z = STEPS.at[2] - 0.42;
  const top = riseAt(-9);
  for (let row = 0; Z > BACK; row++) {
    const d = 0.6 + 0.18 * odd(row, 25);
    for (let X = LEFT - odd(row, 22) * 0.7, n = 0; X < RIGHT - 0.5; n++) {
      const w = 0.75 + 0.6 * odd(row * 17 + n, 21);
      parts.push([flag(X + w / 2, top + sway(row * 37 + n, 24) * 0.012, Z - d / 2, w - 0.02, 0.6, d - 0.02, 400 + row * 17 + n), weathered(SLATE, 0.84 + 0.2 * odd(row * 7 + n, 29), 40 + row + n)]);
      X += w;
    }
    Z -= d;
  }
  return gather(parts);
}

/** The cliff on the left, the broken wall at the right edge, and fallen stone about the foot of both. */
export function stairCliff() {
  const parts = [];
  // A face of rock that leans back as it climbs, cleft by upright joints.
  const face = new THREE.PlaneGeometry(15, 9, 34, 17);
  warp(face, (x, y) => {
    const u = x + 7.5; // 0 near the viewer … 15 far
    const v = y + 4.5;
    const joint = Math.abs(((u * 0.9 + 0.3 * noise(v, 0, u, 3)) % 1) - 0.5);
    const out = 1.15 * noise(u * 0.8, v * 0.55, 2, 7) + 0.5 * noise(u * 2.1, v * 1.5, 5, 9) - 0.38 * (joint < 0.14 ? 1 : 0) - 0.2 * v - 0.12 * Math.max(0, v - 3) ** 2;
    return [LEFT + 1.5 + out - 0.06 * Math.max(0, u - 6) + (u > 12 ? (u - 12) * -0.5 : 0), v - 0.5, 8.4 - u + 0.35 * noise(u * 2, v * 2, 1, 4)];
  });
  parts.push([face, weathered([78, 83, 91], 0.84, 60)]);
  // The rock the floors are cut in, where it goes down on the right and at the back.
  const under = new THREE.PlaneGeometry(26, 5, 34, 6);
  warp(under, (x, y) => {
    const u = x + 13; const deep = 2.5 - y; // round the corner at 14
    const out = 0.5 * noise(u * 0.9, deep * 0.7, 3, 63) + 0.1 * deep;
    return u < 14 ? [RIGHT - 0.1 + out, -0.25 - deep + (u > 9.6 ? 0.3 : 0), 9 - u] : [RIGHT - 0.1 + out - (u - 14), 0.1 - deep, BACK - 0.45 - out];
  });
  parts.push([under, weathered([70, 75, 83], 0.7, 66)]);
  for (let i = 0; i < 9; i++) {
    const Z = 1.4 - i * 0.62; const r = 0.18 + 0.26 * odd(i, 61);
    parts.push([put(rock(r, r * 0.8, r * 1.1, { seed: 60 + i, detail: 1 }), { x: LEFT + 1.9 + 0.5 * odd(i, 62), y: riseAt(Z) + r * 0.25, z: Z, ry: i * 1.7 }), weathered(SLATE, 0.86, 70 + i)]);
  }
  // The edge on the right: what is left of a low wall, and nothing past it.
  for (let i = 0; i < 8; i++) {
    const Z = 1.7 - i * 0.74; const h = 0.28 + 0.5 * odd(i, 71) * (i % 3 === 1 ? 0.2 : 1);
    parts.push([put(stone(0.62, h, 0.5, { seed: 80 + i, top: 0.86, slope: sway(i, 72) * 0.2, up: 2 }), { x: RIGHT - 0.75 + sway(i, 73) * 0.1, y: riseAt(Z) - 0.02, z: Z, ry: sway(i, 74) * 0.16 + Math.PI / 2 }), weathered(SLATE, 0.9, 80 + i)]);
  }
  return gather(parts);
}

/** The gate's posts: the left one whole, with a place cut for each seal; the right one broken short. */
export const POST = Object.freeze({ w: 0.74, h: 3.2, d: 0.5, broken: 2.35 });
/** Where the seals are set in the left post: their middles, a little proud of its face. */
export const SEATS = Object.freeze([2.5, 1.84, 1.18].map((y) => Object.freeze({ X: GATE.X - GATE.half, y, Z: GATE.Z + POST.d / 2 + 0.05 })));
export function stairPosts() {
  const parts = [];
  const y = riseAt(GATE.Z);
  const post = (X, h, seed, slope) => {
    parts.push([put(stone(POST.w, h, POST.d, { seed, top: 0.84, slope, up: 7, rough: 0.07, worn: 0.18 }), { x: X, y, z: GATE.Z }), weathered(PALE, 0.8, seed)]);
    parts.push([put(new THREE.BoxGeometry(POST.w + 0.3, 0.24, POST.d + 0.28), { x: X, y: y + 0.08, z: GATE.Z }), weathered(SLATE, 0.82, seed + 4)]);
  };
  post(GATE.X - GATE.half, POST.h, 91, 0.06);
  post(GATE.X + GATE.half, POST.broken, 97, -0.5);
  // Bands cut round each, under and over where the seals sit.
  for (const at of [0.62, 2.98]) parts.push([new THREE.BoxGeometry(POST.w * 0.98, 0.06, POST.d + 0.05).translate(GATE.X - GATE.half, y + at, GATE.Z), times(DARK, 1.1)]);
  parts.push([new THREE.BoxGeometry(POST.w * 0.98, 0.06, POST.d + 0.05).translate(GATE.X + GATE.half, y + 0.5, GATE.Z), times(DARK, 1.1)]);
  // The head of the broken one, where it fell.
  parts.push([put(rock(0.34, 0.24, 0.28, { seed: 99, detail: 1, rough: 0.24 }), { x: GATE.X + GATE.half + 0.62, y: y + 0.14, z: GATE.Z + 0.5, ry: 0.6 }), weathered(PALE, 0.8, 99)]);
  // The sill between them.
  parts.push([new THREE.BoxGeometry(GATE.half * 2 - POST.w, 0.07, 0.3).translate(GATE.X, y + 0.03, GATE.Z), weathered(PALE, 0.7, 95)]);
  return gather(parts);
}

/** Half of a seal's slab (a disc of eight sides, one across), cut along a jagged line; `side` 1 or −1. */
export function sealHalf(side) {
  const N = 8;
  const jag = [0.1, -0.06, 0.12, -0.02, -0.1];
  const rim = [];
  for (let i = 0; i <= N / 2; i++) { const a = -Math.PI / 2 + (i * 2 * Math.PI) / N + Math.PI / N * 0; rim.push([side * Math.cos(a), Math.sin(a)]); }
  // The cut, back from the head to the foot.
  const cut = jag.map((x, i) => [x, 1 - (2 * (i + 0.5)) / jag.length]);
  const shape = new THREE.Shape();
  [...rim, ...cut].forEach(([x, y], i) => (i ? shape.lineTo(x, y) : shape.moveTo(x, y)));
  shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, { depth: 0.24, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 1 }).translate(0, 0, -0.29);
  return gather([[g, (x, y, z, ny, i) => times([86, 93, 102], (z > -0.02 ? 1 : 0.7) * (0.9 + 0.2 * odd(i, side + 5)))]]);
}

/** A seal's mark, raised on its face, about one across: an upright stone on its footing; a thorned stem; a ring with a bar through it. */
export function sealMark(id) {
  const bar = (x, y, w, h, turn = 0) => new THREE.BoxGeometry(w, h, 0.09).rotateZ(turn).translate(x, y, 0.06);
  const white = [255, 255, 255];
  const of = {
    stone: () => [bar(-0.24, 0.06, 0.13, 0.86), bar(0.24, 0.06, 0.13, 0.86), bar(0, 0.46, 0.6, 0.13), bar(0, -0.46, 1.0, 0.14)],
    thorn: () => [bar(0, 0, 0.13, 1.16), bar(0.21, 0.28, 0.48, 0.12, 0.8), bar(-0.21, 0.02, 0.48, 0.12, -0.8), bar(0.21, -0.26, 0.48, 0.12, 0.8)],
    iron: () => [new THREE.TorusGeometry(0.44, 0.075, 4, 10).translate(0, 0, 0.06), bar(0, 0, 0.14, 1.24)],
  }[id];
  return gather(of().map((g) => [g, white]));
}

/** Briars about the warden's feet and up its legs, its foot at the origin: `grow` them by their height. */
export function wardenBriar() {
  const parts = [];
  for (let s = 0; s < 7; s++) {
    const a0 = s * 0.9 + 0.4; const turn = s % 2 ? 1 : -1; const high = 1.0 + 0.95 * odd(s, 31);
    const pts = Array.from({ length: 7 }, (_, i) => {
      const t = i / 6; const a = a0 + turn * t * 2.5; const r = 0.8 - 0.34 * t + 0.07 * sway(s * 9 + i, 33);
      return [Math.cos(a) * r, high * t ** 0.9 - 0.04, Math.sin(a) * r];
    });
    parts.push([limb(pts, (t) => 0.042 * (1 - 0.75 * t), { seed: s, ridge: 0.1 }), (x, y, z, ny, i) => times([66, 78, 50], 0.8 + 0.5 * odd(i, 35))]);
    for (let i = 1; i < 6; i++) {
      const [x, y, z] = pts[i];
      const out = Math.atan2(z, x);
      parts.push([put(new THREE.ConeGeometry(0.024, 0.17, 4).translate(0, 0.07, 0), { x, y, z, rz: -1.1, ry: -out + sway(i + s, 37) * 0.8 }), [150, 152, 118]]);
    }
  }
  return gather(parts);
}

/** The warden's shield alone, cut from its model (`aSoft.y` −2) and laid on its back, its middle at the origin; null without it. `scale`: the model's. */
export function shedShield(geo, scale) {
  const soft = geo.attributes.aSoft;
  if (!soft) return null;
  const p = geo.attributes.position; const c = geo.attributes.color;
  const pos = []; const col = [];
  for (let i = 0; i < p.count; i++) if (soft.getY(i) < -1.5) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); col.push(c.getX(i), c.getY(i), c.getZ(i)); }
  if (!pos.length) return null;
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  out.center();
  // Its thinnest way is up, once it lies flat.
  out.computeBoundingBox();
  const size = out.boundingBox.getSize(new THREE.Vector3());
  if (size.x <= size.y && size.x <= size.z) out.rotateZ(Math.PI / 2); else if (size.z <= size.y) out.rotateX(-Math.PI / 2);
  out.scale(scale, scale, scale);
  out.computeVertexNormals();
  return out;
}
