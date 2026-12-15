/**
 * A small kit for carving large models in code (landmarkModels.js): rough
 * stone, limbs and roots, bones, and a `Sculpt` that gathers them into one
 * geometry of the kind glFigures.js draws, painted face by face and shaded
 * once as it is built:
 *
 *  - every face is darkened by how much of the model stands close round it
 *    (found on a coarse grid of the space the model fills), so joints,
 *    hollows and the undersides of things are dark;
 *  - a `lamp` put inside the model (an ember, a pool of light) falls on the
 *    faces turned to it and not hidden from it. What it gives a face is part
 *    of that face's glow, so it goes out with the model's light (`aLit`).
 *
 * Colours are 0…255 as elsewhere; units are the model's, y up. The same
 * numbers every time: all unevenness is hashed from a seed.
 */
import * as THREE from '../vendor/three.module.min.js';
import { colour } from './glKit.js';

export const TAU = Math.PI * 2;
export const clamp01 = (v) => Math.max(0, Math.min(1, v));
export const mix = (a, b, k) => a + (b - a) * k;
export const mix3 = (a, b, k) => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
export const smooth = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };

/** 0…1 from a number and a salt, the same every time. */
export const odd = (i, k = 0) => { const v = Math.sin(i * 127.1 + k * 311.7 + 4.3) * 43758.5453; return v - Math.floor(v); };
/** −1…1. */
export const sway = (i, k = 0) => odd(i, k) * 2 - 1;

function lattice(x, y, z, s) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647) ^ Math.imul(s + 11, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
/** Smooth noise in space, 0…1. */
export function noise(x, y, z, s = 0) {
  const ix = Math.floor(x); const iy = Math.floor(y); const iz = Math.floor(z);
  const f = (v) => v * v * (3 - 2 * v);
  const u = f(x - ix); const v = f(y - iy); const w = f(z - iz);
  const at = (a, b, c) => lattice(ix + a, iy + b, iz + c, s);
  const plane = (c) => mix(mix(at(0, 0, c), at(1, 0, c), u), mix(at(0, 1, c), at(1, 1, c), u), v);
  return mix(plane(0), plane(1), w);
}

/** Moves every vertex by `fn(x, y, z)` → [x, y, z]. */
export function warp(geo, fn) {
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) p.setXYZ(i, ...fn(p.getX(i), p.getY(i), p.getZ(i)));
  return geo;
}

/** Puts a geometry built at the origin in its place: turned about x, then z, then y, then moved. */
export function put(geo, { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1 } = {}) {
  if (s !== 1) geo.scale(s, s, s);
  if (rx) geo.rotateX(rx);
  if (rz) geo.rotateZ(rz);
  if (ry) geo.rotateY(ry);
  return geo.translate(x, y, z);
}

/** A rough lump, its middle at the origin. `rough`: how far its face is thrown in and out (a share of its size). */
export function rock(rx, ry, rz, { seed = 0, detail = 2, rough = 0.34, grain = 1.7 } = {}) {
  return warp(new THREE.IcosahedronGeometry(1, detail), (x, y, z) => {
    const k = 1 + (noise(x * grain + 5, y * grain + 5, z * grain + 5, seed) - 0.5) * 2 * rough + (noise(x * grain * 2.6 + 9, y * grain * 2.6 + 9, z * grain * 2.6 + 9, seed + 3) - 0.5) * rough * 0.7;
    return [x * k * rx, y * k * ry, z * k * rz];
  });
}

/**
 * A standing stone, its foot at the origin: `w` wide, `h` high, `d` deep, narrowing to `top` of that at its head,
 * its corners worn, its head sloped by `slope` (its left side higher: positive). Sunk a little (`foot`) into the ground.
 */
export function stone(w, h, d, { seed = 0, top = 0.7, slope = 0, rough = 0.16, foot = 0.3, worn = 0.3, up = 6, belly = 0.06 } = {}) {
  const g = new THREE.BoxGeometry(1, 1, 1, 3, up, 2);
  return warp(g, (x0, y0, z0) => {
    const t = y0 + 0.5;
    // Its corners drawn in, and drawn in more towards the head.
    const corner = Math.abs(x0) > 0.4 && Math.abs(z0) > 0.4;
    const in_ = corner ? 1 - worn * 0.55 : 1;
    const taper = mix(1, top, t) * (1 + belly * Math.sin(Math.PI * t)) * (t > 0.99 ? 1 - worn * 0.5 : 1);
    const n = (k) => (noise(x0 * 2.4 + 7, t * h * 1.9 + 3, z0 * 2.4 + 7, seed + k) - 0.5) * 2 * rough;
    const tilt = t > 0.99 ? -x0 * slope : t > 0.99 - 1 / up ? -x0 * slope * 0.5 : 0;
    return [(x0 * in_ * taper + n(0)) * w, t * (h + foot) - foot + tilt + (t > 0.99 ? n(5) * 0.8 * w : 0), (z0 * in_ * taper + n(9)) * d];
  });
}

/**
 * A limb: a tube along a curve through `points` ([x, y, z] each), `radius(t)` thick (0 at its start … 1 at its end).
 * `ridge`: how deeply its bark is furrowed along its length. Its ends are closed.
 */
export function limb(points, radius, { seg = 7, steps = 10, ridge = 0.12, seed = 0, ridges = 3 } = {}) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), false, 'centripetal');
  const at = Array.from({ length: steps + 1 }, (_, i) => curve.getPoint(i / steps));
  let side = new THREE.Vector3(1, 0.13, 0.31).normalize();
  const rings = at.map((p, i) => {
    const way = new THREE.Vector3().subVectors(at[Math.min(steps, i + 1)], at[Math.max(0, i - 1)]).normalize();
    side = side.clone().addScaledVector(way, -side.dot(way));
    if (side.lengthSq() < 1e-4) side.set(way.y, way.z, way.x).addScaledVector(way, -way.dot(new THREE.Vector3(way.y, way.z, way.x)));
    side.normalize();
    const other = new THREE.Vector3().crossVectors(way, side);
    const t = i / steps;
    const r = Math.max(0.0015, radius(t));
    return Array.from({ length: seg }, (_, k) => {
      const a = (k / seg) * TAU;
      const f = 1 + ridge * (Math.sin(a * ridges + seed + t * 2) * 0.6 + (noise(Math.cos(a) * 1.6 + 5, t * 6 + seed, Math.sin(a) * 1.6 + 5, seed) - 0.5) * 2);
      return p.clone().addScaledVector(side, Math.cos(a) * r * f).addScaledVector(other, Math.sin(a) * r * f);
    });
  });
  const pos = [];
  const tri = (a, b, c) => pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
  for (let i = 0; i < steps; i++) {
    for (let k = 0; k < seg; k++) {
      const n = (k + 1) % seg;
      tri(rings[i][k], rings[i][n], rings[i + 1][k]);
      tri(rings[i][n], rings[i + 1][n], rings[i + 1][k]);
    }
  }
  for (let k = 0; k < seg; k++) {
    const n = (k + 1) % seg;
    tri(at[0], rings[0][n], rings[0][k]);
    tri(at[steps], rings[steps][k], rings[steps][n]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return g;
}

/** A long bone lying along x, its middle at the origin. */
export function bone(len, r, seed = 0) {
  const k = 0.5 * len;
  return limb([[-k, 0, 0], [-k * 0.8, 0, 0], [0, r * 0.5, 0], [k * 0.8, 0, 0], [k, 0, 0]], (t) => r * (1 + 1.1 * (smooth(0.2, 0.04, t) + smooth(0.8, 0.96, t)) * (t < 0.02 || t > 0.98 ? 0.6 : 1)), { seg: 5, steps: 10, ridge: 0.1, seed });
}

/** A flat leaf or flake, seen from both sides, its middle at the origin, lying in the plane of x and z. */
export function flake(len, wide) {
  const g = new THREE.BufferGeometry();
  const a = [-len / 2, 0, 0]; const b = [0, 0, wide / 2]; const c = [len / 2, 0, 0]; const d = [0, 0, -wide / 2];
  g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...d, ...a, ...c, ...b, ...a, ...d, ...c], 3));
  return g;
}

/**
 * A dressed stone of a round tower: part of a ring from `r0` out to `r1`, between the angles `a0` and `a1` (from +z
 * towards +x), `y0` to `y1` high. Without its inner face or its bed, which are never seen.
 */
export function block(r0, r1, a0, a1, y0, y1, cx = 0, cz = 0) {
  const p = (r, a, y) => [cx + Math.sin(a) * r, y, cz + Math.cos(a) * r];
  const [a, b, c, d] = [p(r1, a0, y0), p(r1, a1, y0), p(r1, a1, y1), p(r1, a0, y1)];
  const [e, f, g_, h] = [p(r0, a0, y0), p(r0, a1, y0), p(r0, a1, y1), p(r0, a0, y1)];
  const quads = [[a, b, c, d], [d, c, g_, h], [e, a, d, h], [b, f, g_, c], [f, e, h, g_]];
  const pos = [];
  for (const [i, j, k, l] of quads) pos.push(...i, ...j, ...k, ...i, ...k, ...l);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return g;
}

/** How strongly what glows does so, of what the figure shader could give: full on, a colour burns out to white. */
const GLOW = 0.62;
/** The side of the grid's cells, in hex sizes: fine enough for a joint, coarse enough to be quick. */
const CELL = 0.085;
/** The ways a face looks out for what stands round it. */
const LOOKS = (() => {
  const out = [];
  for (let i = 0; i < 22; i++) {
    const y = 1 - (2 * (i + 0.5)) / 22;
    const a = i * 2.39996;
    const r = Math.sqrt(1 - y * y);
    out.push([Math.cos(a) * r, y, Math.sin(a) * r]);
  }
  return out;
})();

export class Sculpt {
  constructor() {
    this.faces = []; // per face: 9 numbers
    this.look = []; // per face: { paint: [r, g, b], glow, rough, metal, soft, flat }
    this.lamps = [];
  }

  /**
   * Adds `geo`, painted by `paint` ([r, g, b], or a function of a face `{ x, y, z, nx, ny, nz, i }`: its middle, the way
   * it faces, its number in this part).
   * `glow` (0…1, or a function of the face): how far it gives off its own light; `rough`, `metal`: its surface;
   * `soft` (a number, or a function of a vertex x, y, z): how far it stirs in the wind (1 is 0.005 hex sizes);
   * `flat`: it takes no shading from what stands round it, and shades nothing (a flame, a leaf).
   */
  add(geo, paint, { glow = 0, rough = 0.88, metal = 0, soft = 0, flat = false } = {}) {
    const src = (geo.index ? geo.toNonIndexed() : geo).attributes.position.array;
    const n = src.length / 9;
    for (let i = 0; i < n; i++) {
      const f = Array.from(src.slice(i * 9, i * 9 + 9));
      const ux = f[3] - f[0]; const uy = f[4] - f[1]; const uz = f[5] - f[2];
      const vx = f[6] - f[0]; const vy = f[7] - f[1]; const vz = f[8] - f[2];
      let nx = uy * vz - uz * vy; let ny = uz * vx - ux * vz; let nz = ux * vy - uy * vx;
      const l = Math.hypot(nx, ny, nz);
      if (l < 1e-9) continue;
      nx /= l; ny /= l; nz /= l;
      const face = { x: (f[0] + f[3] + f[6]) / 3, y: (f[1] + f[4] + f[7]) / 3, z: (f[2] + f[5] + f[8]) / 3, nx, ny, nz, i };
      this.faces.push(f);
      this.look.push({
        at: face,
        paint: typeof paint === 'function' ? paint(face) : paint,
        glow: typeof glow === 'function' ? glow(face) : glow,
        rough, metal, flat,
        soft: typeof soft === 'function' ? [0, 3, 6].map((k) => soft(f[k], f[k + 1], f[k + 2])) : soft ? [soft, soft, soft] : null,
      });
    }
    return this;
  }

  /** A light inside the model (it is baked in): where, its colour, how far it reaches and how strong it is. */
  lamp(x, y, z, paint, reach, power = 1) {
    this.lamps.push({ x, y, z, paint, reach, power });
    return this;
  }

  /** The space the model fills, as a grid of cells: whether a point is in one that is filled. */
  space() {
    const lo = [Infinity, Infinity, Infinity];
    const hi = [-Infinity, -Infinity, -Infinity];
    for (const f of this.faces) for (let k = 0; k < 9; k++) { lo[k % 3] = Math.min(lo[k % 3], f[k]); hi[k % 3] = Math.max(hi[k % 3], f[k]); }
    const dim = lo.map((v, k) => Math.ceil((hi[k] - v) / CELL) + 3);
    const cells = new Uint8Array(dim[0] * dim[1] * dim[2]);
    const index = (x, y, z) => {
      const i = Math.floor((x - lo[0]) / CELL) + 1; const j = Math.floor((y - lo[1]) / CELL) + 1; const k = Math.floor((z - lo[2]) / CELL) + 1;
      return i < 0 || j < 0 || k < 0 || i >= dim[0] || j >= dim[1] || k >= dim[2] ? -1 : (k * dim[1] + j) * dim[0] + i;
    };
    this.faces.forEach((f, n) => {
      if (this.look[n].flat) return;
      const long = Math.max(Math.hypot(f[3] - f[0], f[4] - f[1], f[5] - f[2]), Math.hypot(f[6] - f[0], f[7] - f[1], f[8] - f[2]), Math.hypot(f[6] - f[3], f[7] - f[4], f[8] - f[5]));
      const steps = Math.max(1, Math.ceil(long / (CELL * 0.8)));
      for (let a = 0; a <= steps; a++) {
        for (let b = 0; b <= steps - a; b++) {
          const u = a / steps; const v = b / steps; const w = 1 - u - v;
          const i = index(f[0] * w + f[3] * u + f[6] * v, f[1] * w + f[4] * u + f[7] * v, f[2] * w + f[5] * u + f[8] * v);
          if (i >= 0) cells[i] = 1;
        }
      }
    });
    return (x, y, z) => { const i = index(x, y, z); return i >= 0 && cells[i] === 1; };
  }

  /** The finished geometry, as figureModels.js `buildModel` returns one. `shade`: how deep the darkening goes (0…1). */
  build({ shade = 0.78 } = {}) {
    const filled = this.space();
    const count = this.faces.length * 3;
    const pos = new Float32Array(count * 3);
    const nor = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const glow = new Float32Array(count);
    const mat = new Uint8Array(count * 2);
    const soft = new Float32Array(count * 3);
    let moves = false;
    this.faces.forEach((f, n) => {
      const { at, paint, rough, metal, flat } = this.look[n];
      const ox = at.x + at.nx * CELL * 1.5; const oy = at.y + at.ny * CELL * 1.5; const oz = at.z + at.nz * CELL * 1.5;
      let open = 1;
      if (!flat) {
        let seen = 0; let all = 0;
        for (const [dx, dy, dz] of LOOKS) {
          const toward = dx * at.nx + dy * at.ny + dz * at.nz;
          if (toward < 0.25) continue;
          all += toward;
          let free = 1;
          for (let s = 1; s <= 6; s++) {
            const d = s * CELL * 1.25;
            if (oy + dy * d < 0 || filled(ox + dx * d, oy + dy * d, oz + dz * d)) { free = (s - 1) / 7; break; }
          }
          seen += toward * free;
        }
        open = all ? seen / all : 1;
      }
      // (The sky is above: what faces it is a little lighter, what faces down a little darker, whatever the sun does.)
      const k = (1 - shade * (1 - open)) * (0.93 + 0.1 * at.ny);
      let { glow: g } = this.look[n];
      let c = colour(...paint);
      c = [c.r, c.g, c.b].map((v) => v * mix(k, 1, clamp01(g * 1.6)));
      for (const l of this.lamps) {
        const dx = l.x - at.x; const dy = l.y - at.y; const dz = l.z - at.z;
        const d = Math.hypot(dx, dy, dz) || 1e-6;
        if (d > l.reach) continue;
        const facing = flat ? 0.6 : (dx * at.nx + dy * at.ny + dz * at.nz) / d;
        if (facing <= 0) continue;
        let clear = 1;
        const steps = Math.min(16, Math.floor(d / CELL) - 2);
        for (let s = 1; s < steps; s++) { const t = (s + 1.5) / (steps + 2.5); if (filled(at.x + dx * t + at.nx * CELL, at.y + dy * t + at.ny * CELL, at.z + dz * t + at.nz * CELL)) { clear = 0; break; } }
        if (!clear) continue;
        const i = l.power * (0.35 + 0.65 * facing) * (1 - d / l.reach) ** 1.4;
        const lc = colour(...l.paint);
        // The face takes the light's colour as far as it is lit by it, and gives that much off.
        const take = clamp01(i) * 0.55;
        c = [mix(c[0], lc.r * (0.3 + c[0]), take), mix(c[1], lc.g * (0.3 + c[1]), take), mix(c[2], lc.b * (0.3 + c[2]), take)];
        g = Math.max(g, clamp01(i * 0.7));
      }
      for (let v = 0; v < 3; v++) {
        const o = n * 3 + v;
        pos.set([f[v * 3], f[v * 3 + 1], f[v * 3 + 2]], o * 3);
        nor.set([at.nx, at.ny, at.nz], o * 3);
        col.set(c.map((v) => Math.min(1, v)), o * 3);
        glow[o] = g * GLOW;
        mat[o * 2] = rough * 255; mat[o * 2 + 1] = metal * 255;
        const w = this.look[n].soft;
        if (w) { soft[o * 3] = w[v]; moves = true; }
      }
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('aGlow', new THREE.BufferAttribute(glow, 1));
    geo.setAttribute('aMat', new THREE.BufferAttribute(mat, 2, true));
    if (moves) geo.setAttribute('aSoft', new THREE.BufferAttribute(soft, 3));
    return geo;
  }
}
