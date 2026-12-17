/**
 * Models carved in code for the map, including the chest, shrine, camp,
 * cave mouth, field, grave and the sanctuary's brazier.
 *
 * `carvedSites(kit)` returns `{ key: () => parts }`: for each model key carved here, a builder of its parts, each
 * `[geometry, colour, false, glow]` (the kit's `part(geometry, colour, glow)`), as render/figureModels.js builds
 * its own. A key listed here is drawn from here (figureModels.js CARVED). Units are hex sizes, y up, feet at
 * y = 0; a site shows its front to +z. The same numbers every time: any unevenness is hashed from a seed
 * (render/sculpt.js `odd`, `sway`, `noise`), never Math.random.
 *
 * Every part is flat-shaded (one normal to a face), and its detail is in its shape: planks, bands, studs, courses
 * of stone, chips and tufts, in a few tones of each material.
 */
import * as THREE from '../vendor/three.module.min.js';
import { rock, stone, warp, noise, odd, sway, TAU } from './sculpt.js';

const PI = Math.PI;

// ---------------------------------------------------------------- shapes

/** A geometry of loose triangles (9 numbers each); those with no area are left out. */
function mesh(pos) {
  const keep = [];
  for (let i = 0; i < pos.length; i += 9) {
    const ux = pos[i + 3] - pos[i]; const uy = pos[i + 4] - pos[i + 1]; const uz = pos[i + 5] - pos[i + 2];
    const vx = pos[i + 6] - pos[i]; const vy = pos[i + 7] - pos[i + 1]; const vz = pos[i + 8] - pos[i + 2];
    if (Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) > 1e-10) for (let k = 0; k < 9; k++) keep.push(pos[i + k]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(keep, 3));
  return g;
}

/** One normal to a face, nothing carried that the figure does not use, and no face without an area. */
function flat(geo) {
  const g = mesh(Array.from((geo.index ? geo.toNonIndexed() : geo).attributes.position.array));
  g.computeVertexNormals();
  return g;
}

/** A solid from its faces (each three or more points [x, y, z], in any order round the face): every face is turned to look away from `inside`. */
function solid(faces, inside) {
  const pos = [];
  const tri = (a, b, c) => {
    const ux = b[0] - a[0]; const uy = b[1] - a[1]; const uz = b[2] - a[2];
    const vx = c[0] - a[0]; const vy = c[1] - a[1]; const vz = c[2] - a[2];
    const out = (uy * vz - uz * vy) * ((a[0] + b[0] + c[0]) / 3 - inside[0]) + (uz * vx - ux * vz) * ((a[1] + b[1] + c[1]) / 3 - inside[1]) + (ux * vy - uy * vx) * ((a[2] + b[2] + c[2]) / 3 - inside[2]);
    if (out < 0) pos.push(...a, ...c, ...b); else pos.push(...a, ...b, ...c);
  };
  for (const f of faces) for (let i = 1; i < f.length - 1; i++) tri(f[0], f[i], f[i + 1]);
  return mesh(pos);
}

/** The same faces, looking the other way (the inside of a box). */
function inward(geo) {
  const p = geo.attributes.position.array;
  for (let i = 0; i < p.length; i += 9) for (let k = 0; k < 3; k++) { const t = p[i + 3 + k]; p[i + 3 + k] = p[i + 6 + k]; p[i + 6 + k] = t; }
  return geo;
}

/**
 * A shape turned round the y axis: `profile` is [radius, y] from its foot to its head, `seg` sides. `at(k)` gives
 * the angle of side k (even steps unless given); `bump(r, y, a, i, k)` → [r, y] moves a point; `top`, `bottom`
 * close its ends.
 */
function lathe(profile, seg, { turn = 0, at = null, bump = null, top = false, bottom = false } = {}) {
  const pt = (i, k0) => {
    const k = ((k0 % seg) + seg) % seg;
    const a = turn + (at ? at(k) : (k / seg) * TAU);
    let [r, y] = profile[i];
    if (bump) [r, y] = bump(r, y, a, i, k);
    return [Math.sin(a) * r, y, Math.cos(a) * r];
  };
  const pos = [];
  const n = profile.length - 1;
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < seg; k++) {
      const a = pt(i, k); const b = pt(i, k + 1); const c = pt(i + 1, k + 1); const d = pt(i + 1, k);
      pos.push(...a, ...b, ...c, ...a, ...c, ...d);
    }
  }
  const mid = (i) => { let y = 0; for (let k = 0; k < seg; k++) y += pt(i, k)[1]; return [0, y / seg, 0]; };
  if (top) for (let k = 0; k < seg; k++) pos.push(...mid(n), ...pt(n, k), ...pt(n, k + 1));
  if (bottom) for (let k = 0; k < seg; k++) pos.push(...mid(0), ...pt(0, k + 1), ...pt(0, k));
  return mesh(pos);
}

/**
 * A flat shape (`outline`: [x, y] points round it, bulging everywhere) given depth from `z0` to `z1`; `bevel` cuts
 * the edge of its front face (and of its back, with `back`).
 */
function prism(outline, z0, z1, { bevel = 0, back = false } = {}) {
  const n = outline.length;
  const cx = outline.reduce((s, p) => s + p[0], 0) / n;
  const cy = outline.reduce((s, p) => s + p[1], 0) / n;
  const inset = outline.map(([x, y]) => { const l = Math.hypot(cx - x, cy - y) || 1; return [x + ((cx - x) / l) * bevel * 1.2, y + ((cy - y) / l) * bevel * 1.2]; });
  const ring = (pts, z) => pts.map(([x, y]) => [x, y, z]);
  const front = ring(bevel ? inset : outline, z1);
  const o1 = ring(outline, z1 - bevel);
  const o0 = ring(outline, z0 + (back ? bevel : 0));
  const rear = ring(back && bevel ? inset : outline, z0);
  const faces = [front, rear];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    faces.push([o0[i], o0[j], o1[j], o1[i]]);
    if (bevel) faces.push([o1[i], o1[j], front[j], front[i]]);
    if (bevel && back) faces.push([o0[i], o0[j], rear[j], rear[i]]);
  }
  return solid(faces, [cx, cy, (z0 + z1) / 2]);
}

/** The same, lying down: `outline` is [x, z], raised from `y0` to `y1`, its upper edge cut. */
const slab = (outline, y0, y1, opts) => prism(outline.map(([x, z]) => [x, -z]), y0, y1, opts).rotateX(-PI / 2);

/** A box whose head is drawn in to `top` of its foot (its middle at x, y, z). */
const tbox = (w, h, d, x, y, z, { top = 0.8, spin = 0 } = {}) => warp(new THREE.BoxGeometry(w, h, d), (px, py, pz) => (py > 0 ? [px * top, py, pz * top] : [px, py, pz])).rotateY(spin).translate(x, y, z);

/** The four walls of a box, with no lid or floor. */
function walls(x0, x1, z0, z1, y0, y1) {
  const c = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
  return solid(c.map((p, i) => { const q = c[(i + 1) % 4]; return [[p[0], y0, p[1]], [q[0], y0, q[1]], [q[0], y1, q[1]], [p[0], y1, p[1]]]; }), [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2]);
}

/** A level frame at `y` between an outer and an inner rectangle ([x0, x1, z0, z1] each), looking up. */
function frame(o, i, y) {
  const a = [[o[0], o[2]], [o[1], o[2]], [o[1], o[3]], [o[0], o[3]]];
  const b = [[i[0], i[2]], [i[1], i[2]], [i[1], i[3]], [i[0], i[3]]];
  return solid(a.map((p, k) => { const n = (k + 1) % 4; return [[p[0], y, p[1]], [a[n][0], y, a[n][1]], [b[n][0], y, b[n][1]], [b[k][0], y, b[k][1]]]; }), [0, y - 1, 0]);
}

/** A stud: a low four-sided point, its base `s` across, standing out along +z from (0, 0, 0) until turned. */
function stud(s, x, y, z, { rx = 0, ry = 0, tall = 0.42 } = {}) {
  const h = s / 2;
  const c = [[-h, -h, 0], [h, -h, 0], [h, h, 0], [-h, h, 0]];
  const tip = [0, 0, s * tall];
  const g = solid(c.map((p, i) => [p, c[(i + 1) % 4], tip]), [0, 0, -1]);
  if (rx) g.rotateX(rx);
  if (ry) g.rotateY(ry);
  return g.translate(x, y, z);
}

/** A rod from `a` to `b`, `r0` thick at `a` and `r1` at `b`. */
function rod(a, b, r0, r1 = r0, seg = 5, open = false) {
  const way = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const len = way.length();
  const g = new THREE.CylinderGeometry(r1, r0, len, seg, 1, open);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.normalize()));
  return g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
}

/** A rough lump (a stone, a tuft of moss) with broad faces, turned by its seed, nothing of it below `floor`. */
function lump(rx, ry, rz, x, y, z, seed, { detail = 0, rough = 0.3, floor = 0 } = {}) {
  const g = rock(rx, ry, rz, { seed, detail, rough, grain: 1.5 }).rotateY(seed * 1.7).translate(x, y, z);
  return warp(g, (px, py, pz) => [px, Math.max(floor, py), pz]);
}

/** A tongue of flame standing on (x, y, z): `r` wide, `h` high, leaning as it rises. */
function flame(r, h, x, y, z, seed, { seg = 5, lean = [0, 0] } = {}) {
  const g = lathe([[r * 0.5, 0], [r, h * 0.2], [r * 0.78, h * 0.48], [r * 0.4, h * 0.76], [0, h]], seg, {
    turn: seed * 0.9,
    bump: (pr, py, a, i, k) => [pr * (0.84 + 0.32 * odd(k + i * 7, seed)), py + (i > 0 && i < 4 ? sway(k * 3 + i, seed + 2) * h * 0.035 : 0)],
  });
  return warp(g, (px, py, pz) => { const t = (py / h) ** 1.6; return [px + (lean[0] + sway(seed, 5) * r * 0.35) * t + x, py + y, pz + (lean[1] + sway(seed, 6) * r * 0.35) * t + z]; });
}

/** @param { part: Function, C: Function, ico: Function, box: Function, cyl: Function, cone: Function, octa: Function, torus: Function } kit */
export function carvedSites(kit) {
  const { part, C, box, cyl, cone, octa } = kit;
  const col = (rgb, k = 1) => C(Math.min(255, rgb[0] * k), Math.min(255, rgb[1] * k), Math.min(255, rgb[2] * k));
  /** A part in colour `rgb` (0…255), `k` times as light. */
  const P = (geo, rgb, glow = 0, k = 1) => part(flat(geo), col(rgb, k), glow);
  /** A part painted face by face: `fn({ x, y, z, nx, ny, nz, i })` → [r, g, b]. */
  const painted = (geo, fn, glow = 0) => {
    const g = flat(geo);
    const p = g.attributes.position; const n = g.attributes.normal;
    const tone = new Float32Array(p.count * 3);
    for (let f = 0; f < p.count / 3; f++) {
      const i = f * 3;
      const c = col(fn({ x: (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3, y: (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3, z: (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3, nx: n.getX(i), ny: n.getY(i), nz: n.getZ(i), i: f }));
      for (let v = 0; v < 3; v++) tone.set([c.r, c.g, c.b], (i + v) * 3);
    }
    g.setAttribute('tone', new THREE.BufferAttribute(tone, 3));
    return part(g, col([255, 255, 255]), glow);
  };
  const lit = (rgb, k) => [rgb[0] * k, rgb[1] * k, rgb[2] * k];

  /**
   * A course of dressed blocks round the edge of a rectangle (those in its middle are left out with `rim`: what
   * stands on the course hides them), over a dark bed that shows in the joints.
   */
  function course(out, x0, x1, z0, z1, y0, h, nx, nz, seed, rgb, { rim = true, gap = 0.006, bed = [58, 58, 54] } = {}) {
    const w = (x1 - x0) / nx; const d = (z1 - z0) / nz;
    out.push(P(box(x1 - x0 - 0.012, h * 0.86, z1 - z0 - 0.012, (x0 + x1) / 2, y0 + h * 0.43, (z0 + z1) / 2), bed));
    for (let i = 0; i < nx; i++) {
      for (let j = 0; j < nz; j++) {
        if (rim && i > 0 && i < nx - 1 && j > 0 && j < nz - 1) continue;
        const n = seed + i * 5 + j * 11;
        const hh = h * (1 + sway(n, 1) * 0.07);
        out.push(P(tbox(w - gap, hh, d - gap, x0 + (i + 0.5) * w + sway(n, 2) * 0.002, y0 + hh / 2, z0 + (j + 0.5) * d + sway(n, 3) * 0.002, { top: 0.93 }), rgb, 0, 0.88 + 0.24 * odd(n, 4)));
      }
    }
  }

  // ---------------------------------------------------------------- the chest

  const WOOD = [124, 78, 44];
  const WOOD_DARK = [58, 36, 22];
  const BRASS = [218, 178, 94];
  const BRASS_HI = [244, 208, 122];
  const BRONZE = [158, 118, 60];

  /** A field grave. The sword stands in the cairn, the lost pack at its foot. */
  function remains() {
    const bronze = [219, 157, 86];
    const ember = [255, 110, 78];
    const pieces = [];
    // Low, uneven courses of stone, leaving the sword clear from any bearing.
    for (let i = 0; i < 7; i++) {
      const a = i * TAU / 7;
      pieces.push(P(lump(0.135, 0.11, 0.125, Math.cos(a) * 0.19, 0.07, Math.sin(a) * 0.16, i + 81), [132, 129, 122], 0, 0.8 + 0.4 * odd(i, 5)));
    }
    pieces.push(
      P(lump(0.235, 0.115, 0.17, 0, 0.18, -0.015, 46, { detail: 1 }), [172, 163, 143]),
      P(lump(0.155, 0.085, 0.12, -0.02, 0.29, -0.025, 68), [204, 189, 163]),
      P(prism([[-0.04, 0.21], [0.04, 0.21], [0.065, 0.69], [-0.065, 0.69]], -0.04, 0.02, { bevel: 0.018, back: true }), [194, 213, 226], 0.26),
      P(box(0.47, 0.065, 0.095, 0, 0.69, -0.01), bronze, 0.22),
      P(cyl(0.036, 0.044, 0.20, 0, 0.80, -0.01), [91, 47, 37]),
      P(octa(0.073, 0.095, 0.075, 0, 0.915, -0.01), bronze, 0.3),
      P(octa(0.067, 0.084, 0.067, 0, 0.69, -0.01), ember, 1),
      // A strip of red cloth tied to the quillon.
      P(rod([-0.17, 0.72, 0], [-0.21, 0.48, 0.06], 0.046, 0.027), [193, 46, 36]),
      P(tbox(0.24, 0.22, 0.15, 0.13, 0.115, 0.20), [115, 57, 34]),
      P(tbox(0.25, 0.095, 0.165, 0.13, 0.20, 0.20), [178, 94, 50]),
      P(box(0.048, 0.08, 0.023, 0.13, 0.15, 0.285), bronze),
    );
    return pieces;
  }

  /**
   * A treasure chest: a planked box on feet in a brass skirt, bound by two brass straps that run on over its
   * curved, planked lid, studded, with brass at its corners, hung handles, and a lock plate that glints. `open`:
   * its lid thrown back on its hinges, its inside dark and bare, its lock dull.
   */
  function chest(open) {
    const out = [];
    const W = 0.25; const D = 0.168; const hx = W / 2; const hz = D / 2;
    const Y1 = 0.134; // (the lip of the box, where the lid sits)
    // Feet, and the brass skirt round its foot.
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) out.push(P(tbox(0.04, 0.014, 0.04, sx * (hx - 0.02), 0.007, sz * (hz - 0.02), { top: 0.85 }), WOOD_DARK));
    out.push(P(box(W + 0.008, 0.016, D + 0.008, 0, 0.02, 0), BRONZE));
    // Three courses of planks, each a little out or in of the next, dark in the joints.
    out.push(P(walls(-hx + 0.003, hx - 0.003, -hz + 0.003, hz - 0.003, 0.026, Y1 - 0.002), WOOD_DARK, 0, 0.7));
    const tones = [0.9, 1.08, 0.98];
    const step = [0.0015, 0, 0.001];
    for (let i = 0; i < 3; i++) {
      const y0 = 0.027 + i * 0.036; const y1 = y0 + 0.0335; const o = step[i];
      out.push(P(walls(-hx - o, hx + o, -hz - o, hz + o, y0, i < 2 ? y1 : Y1), WOOD, 0, tones[i]));
      if (i < 2) out.push(P(frame([-hx - o, hx + o, -hz - o, hz + o], [-hx + 0.003, hx - 0.003, -hz + 0.003, hz - 0.003], y1), WOOD, 0, tones[i] * 1.1));
    }
    // Its lip, and its inside: bare boards going down into the dark.
    const t = 0.02;
    out.push(P(frame([-hx - 0.001, hx + 0.001, -hz - 0.001, hz + 0.001], [-hx + t, hx - t, -hz + t, hz - t], Y1), WOOD, 0, 1.16));
    out.push(P(inward(walls(-hx + t, hx - t, -hz + t, hz - t, 0.036, Y1)), WOOD_DARK, 0, 0.5));
    out.push(P(solid([[[-hx + t, 0.036, -hz + t], [hx - t, 0.036, -hz + t], [hx - t, 0.036, hz - t], [-hx + t, 0.036, hz - t]]], [0, -1, 0]), [12, 8, 6]));
    // The straps, front and back, with their studs.
    for (const sx of [-1, 1]) {
      const x = sx * 0.068;
      for (const sz of [-1, 1]) {
        out.push(P(box(0.026, Y1 - 0.012, 0.007, x, (Y1 + 0.012) / 2, sz * (hz + 0.0025)), BRASS));
        for (const y of [0.05, 0.104]) out.push(P(stud(0.013, x, y, sz * (hz + 0.006), { ry: sz > 0 ? 0 : PI }), BRASS_HI));
      }
      // The hinge under each strap, at the back.
      out.push(P(cyl(0.0075, 0.0075, 0.034, x, Y1 + 0.001, -hz - 0.005, { seg: 5, rz: PI / 2 }), BRONZE));
    }
    // Brass at the eight corners of the box, a stud on each face of it.
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        for (const [cy, h, w] of [[0.03, 0.036, 0.03], [Y1 - 0.013, 0.026, 0.024]]) {
          const cx = sx * (hx + 0.0045 - w / 2); const cz = sz * (hz + 0.0045 - w / 2);
          out.push(P(box(w, h, w, cx, cy, cz), BRASS, 0, 0.92));
          out.push(P(stud(0.011, cx, cy, sz * (hz + 0.0045), { ry: sz > 0 ? 0 : PI }), BRASS_HI));
          out.push(P(stud(0.011, sx * (hx + 0.0045), cy, cz, { ry: sx * PI / 2 }), BRASS_HI));
        }
      }
      // A handle hung at each end: a plate, and a bail on two arms.
      out.push(P(box(0.005, 0.03, 0.07, sx * (hx + 0.003), 0.088, 0), BRONZE));
      out.push(P(box(0.008, 0.008, 0.058, sx * (hx + 0.014), 0.062, 0), BRONZE, 0, 0.7));
      for (const sz of [-1, 1]) out.push(P(box(0.012, 0.03, 0.008, sx * (hx + 0.01), 0.075, sz * 0.025), BRONZE, 0, 0.7));
    }
    // The lock plate, with its keyhole.
    out.push(P(prism([[-0.024, 0.13], [-0.024, 0.096], [-0.012, 0.08], [0.012, 0.08], [0.024, 0.096], [0.024, 0.13]], hz, hz + 0.0075, { bevel: 0.003 }), BRASS_HI, open ? 0 : 0.22));
    out.push(P(octa(0.006, 0.011, 0.002, 0, 0.098, hz + 0.0078), [30, 22, 14]));

    // The lid, built with its hinge along x at the origin and its front at +z, then set down shut or thrown back.
    const lid = [];
    const H = 0.06;
    const at = (a, s, x) => [x, 0.013 + s * H * Math.sin(a) ** 0.72, hz - s * (hz + 0.004) * Math.cos(a)];
    // Its frame, and what is seen under it when it is open: the dark of its hollow.
    lid.push([box(W + 0.01, 0.014, D + 0.01, 0, 0.007, hz), WOOD, 0, 0.74]);
    lid.push([solid([[[-hx + t, -0.0008, t], [hx - t, -0.0008, t], [hx - t, -0.0008, D - t], [-hx + t, -0.0008, D - t]]], [0, 1, hz]), [26, 18, 12], 0, 1]);
    // The arch under the planks (dark, in the joints between them), and its two end boards.
    const N = 7;
    const arch = Array.from({ length: N + 1 }, (_, i) => (i / N) * PI);
    const xe = hx - 0.002;
    lid.push([solid(arch.slice(0, N).map((a, i) => [at(a, 0.94, -xe), at(arch[i + 1], 0.94, -xe), at(arch[i + 1], 0.94, xe), at(a, 0.94, xe)]), [0, 0.01, hz]), WOOD_DARK, 0, 0.8]);
    for (const sx of [-1, 1]) lid.push([solid([arch.map((a) => at(a, 0.94, sx * xe))], [0, 0.03, hz]), WOOD, 0, 0.84]);
    // The planks, lying along the lid, one a little lighter or darker than the next, their ends past the end boards.
    const shade = [1.0, 0.9, 1.08, 0.95, 1.05, 0.88, 1.0];
    for (let i = 0; i < N; i++) {
      const a0 = arch[i] + (i === 0 ? 0 : 0.03); const a1 = arch[i + 1] - (i === N - 1 ? 0 : 0.03);
      const xl = hx + 0.004 + sway(i, 31) * 0.0025;
      const corners = (x) => [at(a0, 1, x), at(a1, 1, x), at(a1, 0.92, x), at(a0, 0.92, x)];
      const l = corners(-xl); const r = corners(xl);
      const mid = at((a0 + a1) / 2, 0.96, 0);
      lid.push([solid([[l[0], l[1], r[1], r[0]], l, r, [l[0], r[0], r[3], l[3]], [l[1], r[1], r[2], l[2]]], mid), WOOD, 0, shade[i]]);
    }
    // The straps run on over the lid, studded.
    for (const sx of [-1, 1]) {
      const x = sx * 0.068; const x0 = x - 0.013; const x1 = x + 0.013;
      const faces = [];
      for (let i = 0; i < N; i++) {
        const a = arch[i]; const b = arch[i + 1];
        faces.push([at(a, 1.05, x0), at(b, 1.05, x0), at(b, 1.05, x1), at(a, 1.05, x1)]);
        faces.push([at(a, 1.05, x0), at(b, 1.05, x0), at(b, 0.95, x0), at(a, 0.95, x0)]);
        faces.push([at(a, 1.05, x1), at(b, 1.05, x1), at(b, 0.95, x1), at(a, 0.95, x1)]);
      }
      lid.push([solid(faces, [x, 0.02, hz]), BRASS, 0, 1]);
      for (const k of [1.5, 3.5, 5.5]) {
        const a = (k / N) * PI;
        const p = at(a, 1.05, x); const q0 = at(a - 0.05, 1.05, x); const q1 = at(a + 0.05, 1.05, x);
        // (The stud stands out square to the lid: its way is the lid's own, turned a quarter.)
        const ny = q1[2] - q0[2]; const nz = -(q1[1] - q0[1]);
        lid.push([stud(0.013, 0, 0, 0, { rx: Math.atan2(-ny, nz) }).translate(p[0], p[1], p[2]), BRASS_HI, 0, 1]);
      }
    }
    // Brass at the four corners of the lid.
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) lid.push([box(0.032, 0.0225, 0.032, sx * (hx - 0.0085), 0.0098, hz + sz * (hz - 0.0085)), BRASS, 0, 0.92]);
    // The hasp that comes down over the lock, and the boss on it that catches the light.
    lid.push([box(0.022, 0.044, 0.006, 0, -0.004, D + 0.0085), BRASS, 0, 1.05]);
    lid.push([stud(0.016, 0, -0.012, D + 0.0115, { tall: 0.6 }), BRASS_HI, open ? 0 : 0.6, 1]);
    for (const [geo, rgb, glow, k] of lid) {
      if (open) geo.rotateX(-1.62).translate(0, Y1 + 0.005, -hz - 0.007);
      else geo.translate(0, Y1, -hz);
      out.push(P(geo, rgb, glow, k));
    }
    return out;
  }

  // ---------------------------------------------------------------- the shrine

  const SHRINE_STONE = [156, 158, 146];
  const SHRINE_BASE = [126, 130, 120];
  const MOSS = [94, 114, 76];
  const MOSS_HI = [124, 146, 84];
  const RUNE = [166, 224, 214];

  /**
   * A wayside shrine: two steps of dressed blocks, a standing stone with an arched head and a raised face that
   * bears the Warden's mark, alight; an offering bowl before it, moss in its joints.
   */
  function shrine() {
    const out = [];
    course(out, -0.18, 0.18, -0.14, 0.14, 0, 0.048, 4, 3, 3, SHRINE_BASE);
    course(out, -0.13, 0.13, -0.12, 0.075, 0.046, 0.046, 3, 2, 17, SHRINE_BASE, { rim: false });
    // The stone: worn, a chip out of one shoulder.
    const zb = -0.058; const zf = 0.02;
    const outline = [[-0.086, 0.088], [0.086, 0.088], [0.079, 0.47], [0.064, 0.548], [0.036, 0.602], [0.002, 0.628], [-0.034, 0.606], [-0.056, 0.556], [-0.07, 0.535], [-0.079, 0.47]];
    out.push(painted(prism(outline, zb, zf, { bevel: 0.01, back: true }), (f) => lit(SHRINE_STONE, (Math.abs(f.nz) > 0.9 ? 0.92 : 0.84) + 0.2 * noise(f.x * 14 + 3, f.y * 9, f.z * 14, 7))));
    // Its raised face, and a plain band cut across its foot.
    const face = [[-0.058, 0.15], [0.058, 0.15], [0.054, 0.46], [0.04, 0.53], [0.02, 0.572], [0.001, 0.588], [-0.02, 0.572], [-0.04, 0.53], [-0.054, 0.46]];
    out.push(P(prism(face, zf - 0.002, zf + 0.007, { bevel: 0.004 }), SHRINE_STONE, 0, 1.1));
    out.push(P(box(0.18, 0.03, zf - zb + 0.014, 0, 0.105, (zf + zb) / 2), SHRINE_STONE, 0, 0.8));
    // The Warden's mark: a stem, a bar across it, a point above, two strokes at its foot. It shows at the back too.
    const zr = zf + 0.0095;
    out.push(P(box(0.02, 0.2, 0.006, 0, 0.345, zr), RUNE, 1));
    out.push(P(box(0.082, 0.022, 0.006, 0, 0.42, zr), RUNE, 1));
    out.push(P(octa(0.017, 0.022, 0.004, 0, 0.512, zr), RUNE, 1));
    for (const sx of [-1, 1]) out.push(P(box(0.046, 0.016, 0.006, 0, 0, 0).rotateZ(sx * 0.7).translate(sx * 0.024, 0.262, zr), RUNE, 1));
    out.push(P(box(0.02, 0.17, 0.006, 0, 0.36, zb - 0.002), RUNE, 1));
    out.push(P(box(0.082, 0.022, 0.006, 0, 0.42, zb - 0.002), RUNE, 1));
    // Small marks cut in the upper step, alight too.
    for (const x of [-0.087, 0, 0.087]) out.push(P(octa(0.011, 0.011, 0.003, x, 0.07, 0.076), RUNE, 0.8));
    // The offering bowl, water in it.
    const bz = 0.112;
    out.push(P(lathe([[0.027, 0.046], [0.031, 0.062], [0.044, 0.09], [0.046, 0.104], [0.037, 0.104], [0.033, 0.096]], 7, { turn: 0.2 }).translate(0, 0, bz), SHRINE_STONE, 0, 0.98));
    out.push(P(lathe([[0.034, 0.097]], 7, { turn: 0.2, top: true }).translate(0, 0, bz), [96, 168, 164], 0.4));
    // Moss, in the corners and on the stone's shoulder; and stones fallen from it.
    for (const [x, y, z, r, s] of [[-0.145, 0.048, 0.1, 0.045, 1], [0.15, 0.048, -0.09, 0.04, 2], [-0.1, 0.09, -0.02, 0.034, 3], [0.11, 0.09, 0.03, 0.026, 4], [-0.06, 0.55, -0.02, 0.022, 5], [0.13, 0.004, 0.14, 0.032, 6]]) {
      out.push(P(lump(r, r * 0.5, r * 0.9, x, y + r * 0.12, z, s + 40, { floor: y }), s % 2 ? MOSS : MOSS_HI));
    }
    out.push(P(lump(0.028, 0.02, 0.024, -0.105, 0.012, 0.165, 51), SHRINE_STONE, 0, 0.9));
    out.push(P(lump(0.018, 0.014, 0.018, -0.15, 0.008, 0.15, 52), SHRINE_BASE));
    return out;
  }

  // ---------------------------------------------------------------- the camp

  const CANVAS = [182, 144, 96];
  const CAMP_WOOD = [98, 70, 44];
  const CUT_WOOD = [196, 156, 104];
  const CAMP_STONE = [124, 120, 112];
  const FLAME = [252, 146, 62];
  const FLAME_CORE = [255, 226, 142];

  /**
   * A camp: a ridge tent of sagging canvas on crossed poles, its flaps tied back on the dark inside and a bedroll
   * at its mouth; a fire burning in a ring of stones; a log to sit on with a hatchet in it; a crate of stores.
   */
  function camp() {
    const out = [];
    const tx = -0.1; const z0 = -0.215; const z1 = 0.09; const ridge = 0.325; const half = 0.185;
    const inside = [tx, 0.1, (z0 + z1) / 2];
    // The canvas: four widths a side, sagging between ridge and ground, darker at the hem.
    const COLS = 4; const ROWS = 3;
    for (const sx of [-1, 1]) {
      const at = (i, j) => {
        const u = i / COLS; const v = j / ROWS;
        const sag = 0.024 * Math.sin(PI * u) * Math.sin(PI * v) + 0.006 * Math.sin(PI * v) * (i % 2);
        return [tx + sx * (half * (1 - v) - sag * 0.8 + (j === 0 ? 0.008 : 0)), ridge * v - sag * 0.5, z0 + u * (z1 - z0)];
      };
      for (let i = 0; i < COLS; i++) {
        const faces = [];
        for (let j = 0; j < ROWS; j++) faces.push([at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]);
        out.push(painted(solid(faces, inside), (f) => lit(CANVAS, ([1.0, 0.9, 1.06, 0.94][i]) * (f.y < 0.1 ? 0.82 : f.y > 0.22 ? 1.06 : 1))));
      }
    }
    // Its back wall, sewn down the middle.
    for (const sx of [-1, 1]) out.push(P(solid([[[tx, ridge, z0], [tx + sx * (half + 0.008), 0, z0], [tx, 0, z0]]], inside), CANVAS, 0, sx > 0 ? 0.8 : 0.72));
    // Its mouth: the dark inside, and the two flaps drawn back from it.
    out.push(P(solid([[[tx, ridge - 0.012, z1 - 0.012], [tx - half + 0.01, 0, z1 - 0.012], [tx + half - 0.01, 0, z1 - 0.012]]], inside), [34, 26, 22]));
    for (const sx of [-1, 1]) out.push(P(solid([[[tx + sx * 0.004, ridge - 0.004, z1], [tx + sx * (half + 0.008), 0, z1], [tx + sx * 0.088, 0, z1 + 0.022], [tx + sx * 0.05, 0.13, z1 + 0.012]]], inside), CANVAS, 0, sx > 0 ? 1.1 : 1.02));
    // The poles: a ridge pole, and two crossed at each end of it.
    out.push(P(rod([tx, ridge + 0.004, z0 - 0.03], [tx, ridge + 0.004, z1 + 0.035], 0.009, 0.009, 5), CAMP_WOOD));
    for (const z of [z0 - 0.01, z1 + 0.014]) for (const sx of [-1, 1]) out.push(P(rod([tx + sx * (half + 0.012), 0, z], [tx - sx * 0.03, ridge + 0.055, z], 0.009, 0.007, 4), CAMP_WOOD, 0, sx > 0 ? 1 : 0.86));
    // A guy rope at the back, and its peg.
    out.push(P(rod([tx, ridge + 0.004, z0 - 0.028], [tx, 0.01, z0 - 0.09], 0.003, 0.003, 3, true), CANVAS, 0, 1.15));
    out.push(P(rod([tx, 0, z0 - 0.095], [tx, 0.035, z0 - 0.083], 0.006, 0.005, 4), CAMP_WOOD));
    // A bedroll at the tent's mouth.
    out.push(P(cyl(0.026, 0.026, 0.13, tx - 0.01, 0.026, z1 - 0.005, { seg: 6, rz: PI / 2 }), [150, 72, 58]));
    for (const dx of [-0.035, 0.035]) out.push(P(cyl(0.0275, 0.0275, 0.012, tx - 0.01 + dx, 0.026, z1 - 0.005, { seg: 6, rz: PI / 2 }), [214, 190, 140]));

    // The fire: a ring of stones, a bed of ash and embers, logs leant together, and the flames.
    const fx = 0.18; const fz = 0.12;
    out.push(P(lathe([[0.078, 0.002], [0.05, 0.012], [0, 0.016]], 8, { bump: (r, y, a, i, k) => [r * (0.9 + 0.2 * odd(k, 9)), y] }).translate(fx, 0, fz), [50, 44, 42]));
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU + 0.2; const s = 0.026 + 0.01 * odd(i, 12);
      out.push(P(lump(s, s * 0.78, s * 0.9, fx + Math.cos(a) * 0.09, s * 0.5, fz + Math.sin(a) * 0.09, i + 60, { rough: 0.26 }), CAMP_STONE, 0, 0.82 + 0.34 * odd(i, 13)));
    }
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + 0.7;
      out.push(P(rod([fx + Math.cos(a) * 0.062, 0.012, fz + Math.sin(a) * 0.062], [fx - Math.cos(a) * 0.012, 0.074, fz - Math.sin(a) * 0.012], 0.013, 0.011, 5), CAMP_WOOD, 0, i % 2 ? 0.62 : 0.8));
    }
    for (let i = 0; i < 4; i++) { const a = i * 1.7 + 0.4; out.push(P(octa(0.012, 0.008, 0.012, fx + Math.cos(a) * 0.04, 0.018, fz + Math.sin(a) * 0.04), [240, 104, 44], 0.9)); }
    out.push(P(flame(0.04, 0.17, fx, 0.03, fz, 1), FLAME, 1));
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU + 1.1;
      out.push(P(flame(0.026, 0.085 + 0.02 * odd(i, 3), fx + Math.cos(a) * 0.026, 0.026, fz + Math.sin(a) * 0.026, i + 4, { seg: 4, lean: [Math.cos(a) * 0.012, Math.sin(a) * 0.012] }), FLAME_CORE, 1));
    }
    out.push(P(octa(0.007, 0.012, 0.007, fx + 0.02, 0.235, fz - 0.01), FLAME, 1));

    // The log to sit on: bark, pale where it was sawn, a stub of a branch, a hatchet left in it.
    const log = (geo) => geo.rotateY(0.2).translate(-0.02, 0.03, 0.215);
    out.push(P(log(new THREE.CylinderGeometry(0.029, 0.031, 0.19, 7, 1, true).rotateZ(PI / 2)), CAMP_WOOD, 0, 0.9));
    for (const sx of [-1, 1]) out.push(P(log(solid([Array.from({ length: 7 }, (_, k) => [sx * 0.095, Math.cos((k / 7) * TAU) * 0.03, Math.sin((k / 7) * TAU) * 0.03])], [0, 0, 0])), CUT_WOOD, 0, sx > 0 ? 1 : 0.9));
    out.push(P(log(rod([0.05, 0.02, -0.01], [0.062, 0.05, -0.03], 0.009, 0.007, 4)), CAMP_WOOD, 0, 0.75));
    out.push(P(log(rod([-0.04, 0.022, 0], [-0.085, 0.082, 0.004], 0.005, 0.005, 4)), CUT_WOOD, 0, 0.8));
    out.push(P(log(box(0.03, 0.022, 0.007, -0.036, 0.034, 0).rotateZ(0)), [150, 154, 160]));

    // The stores: a slatted crate, a sack on it.
    const cx = 0.17; const cz = -0.15; const cs = 0.082;
    const crate = (geo) => geo.rotateY(-0.25).translate(cx, 0, cz);
    out.push(P(crate(box(cs - 0.008, cs - 0.004, cs - 0.008, 0, cs / 2, 0)), WOOD_DARK));
    for (let i = 0; i < 3; i++) out.push(P(crate(box(cs, cs / 3 - 0.004, cs, 0, (i + 0.5) * (cs / 3), 0)), CAMP_WOOD, 0, [1.08, 1.28, 1.16][i]));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) out.push(P(crate(box(0.014, cs + 0.004, 0.014, sx * (cs / 2 - 0.004), cs / 2 + 0.002, sz * (cs / 2 - 0.004))), CAMP_WOOD, 0, 0.78));
    out.push(P(lump(0.036, 0.03, 0.03, cx - 0.004, cs + 0.02, cz, 71, { rough: 0.2, floor: cs }), [186, 160, 112]));
    return out;
  }

  // ---------------------------------------------------------------- the cave mouth

  const ROCK = [134, 128, 116];
  const ROCK_DARK = [98, 94, 86];

  /** Rock painted face by face: lighter above, darker beneath, banded in its beds, mossed where it lies open to the sky. */
  const crag = (geo, seed, { moss = 0.2, k = 1 } = {}) => painted(geo, (f) => {
    const n = noise(f.x * 9 + 1, f.y * 9 + 2, f.z * 9 + 3, seed);
    if (f.ny > 0.62 && f.y > moss && n > 0.52) return n > 0.68 ? MOSS_HI : MOSS;
    const bed = Math.sin(f.y * 46 + n * 3) > 0.55 ? 0.84 : 1;
    return lit(n > 0.7 ? ROCK_DARK : ROCK, k * bed * (0.86 + 0.2 * f.ny + 0.16 * n));
  });

  /**
   * A cave mouth: a crag of bedded rock with a split head, two leaning stones and a slab across them framing the
   * way in, black behind, teeth of stone hanging in it; moss over its top, a worn sill and fallen stones before it.
   */
  function cave() {
    const out = [];
    const sink = -0.03;
    // The crag behind, and the shoulders either side of the mouth.
    out.push(crag(lump(0.25, 0.27, 0.21, 0, 0.13, -0.09, 21, { detail: 2, rough: 0.3, floor: sink }), 1));
    out.push(crag(lump(0.15, 0.14, 0.13, 0.13, 0.29, -0.13, 22, { detail: 1, rough: 0.32, floor: sink }), 2, { k: 0.9 }));
    out.push(crag(lump(0.115, 0.19, 0.115, -0.22, 0.12, 0.08, 24, { detail: 1, floor: sink }), 3));
    out.push(crag(lump(0.115, 0.18, 0.115, 0.22, 0.11, 0.08, 25, { detail: 1, floor: sink }), 4, { k: 0.88 }));
    // Its head: two splinters of rock standing up out of it.
    out.push(crag(stone(0.15, 0.27, 0.11, { seed: 5, top: 0.32, slope: 0.07, up: 3, rough: 0.14, foot: 0.02 }).rotateZ(0.16).rotateY(0.3).translate(-0.12, 0.17, -0.12), 5, { moss: 9 }));
    out.push(crag(stone(0.09, 0.2, 0.08, { seed: 6, top: 0.35, slope: -0.05, up: 3, rough: 0.14, foot: 0.02 }).rotateZ(-0.2).rotateY(-0.2).translate(0.03, 0.24, -0.17), 6, { moss: 9, k: 0.9 }));
    // The way in: black, and blacker further in.
    const arch = (w, h) => [[-w, 0], [w, 0], [w * 0.96, h * 0.6], [w * 0.62, h * 0.9], [0, h], [-w * 0.62, h * 0.9], [-w * 0.96, h * 0.6]];
    out.push(P(prism(arch(0.15, 0.31), 0.06, 0.2), [34, 30, 32]));
    out.push(P(prism(arch(0.112, 0.27), 0.19, 0.204), [8, 6, 8]));
    // The stones that frame it: two jambs leaning in, and the slab laid over them.
    out.push(crag(stone(0.085, 0.3, 0.1, { seed: 31, top: 0.8, slope: 0.03, up: 3, rough: 0.12, foot: 0.03 }).rotateZ(-0.08).translate(-0.158, 0, 0.215), 7, { moss: 9, k: 1.2 }));
    out.push(crag(stone(0.085, 0.29, 0.1, { seed: 32, top: 0.82, slope: -0.03, up: 3, rough: 0.12, foot: 0.03 }).rotateZ(0.08).translate(0.158, 0, 0.215), 8, { moss: 9, k: 1.12 }));
    out.push(crag(warp(new THREE.BoxGeometry(0.4, 0.07, 0.12, 4, 1, 2), (x, y, z) => [x + sway(Math.round(x * 40), 1) * 0.008, y + (noise(x * 9, 0, z * 9, 33) - 0.5) * 0.04 - Math.abs(x) * 0.08, z + (noise(x * 7, y * 7, 3, 34) - 0.5) * 0.03]).rotateY(0.05).rotateZ(0.03).translate(0, 0.335, 0.2), 9, { moss: 0.3, k: 1.05 }));
    // Teeth of stone hanging in the mouth.
    for (const [x, l, r] of [[-0.06, 0.07, 0.02], [0.005, 0.045, 0.016], [0.06, 0.085, 0.022]]) out.push(P(cone(r, l, x, 0.3 - l / 2, 0.215, { seg: 4, rx: PI, spin: x * 9 }), ROCK_DARK, 0, 0.8));
    // Moss over the slab, and hanging from its edge.
    for (const [x, y, z, r, s] of [[0.03, 0.372, 0.18, 0.08, 1], [-0.13, 0.36, 0.19, 0.05, 2], [0.14, 0.4, -0.13, 0.07, 3], [-0.04, 0.39, -0.08, 0.075, 4], [-0.24, 0.27, 0.06, 0.045, 5]]) {
      out.push(P(lump(r, r * 0.36, r * 0.72, x, y, z, s + 80, { floor: -1 }), s % 2 ? MOSS : MOSS_HI));
    }
    for (const [x, l] of [[-0.02, 0.07], [0.045, 0.045], [0.1, 0.06], [-0.1, 0.04]]) out.push(P(solid([[[x - 0.018, 0.365, 0.262], [x + 0.018, 0.365, 0.262], [x + 0.004, 0.365 - l * 0.7, 0.268]], [[x - 0.018, 0.365, 0.262], [x + 0.018, 0.365, 0.262], [x, 0.38, 0.23]]], [x, 0.35, 0.15]), MOSS, 0, 0.84));
    // A worn sill, and stones fallen before it.
    out.push(P(slab([[-0.1, 0.2], [0.1, 0.2], [0.12, 0.28], [0.05, 0.325], [-0.07, 0.315], [-0.12, 0.27]], 0, 0.016, { bevel: 0.006 }), [150, 140, 120]));
    out.push(crag(lump(0.055, 0.045, 0.05, 0.23, 0.025, 0.29, 27, { rough: 0.24 }), 11, { moss: 0.02 }));
    out.push(crag(lump(0.045, 0.034, 0.042, -0.22, 0.02, 0.3, 28, { rough: 0.24 }), 12, { moss: 0.5, k: 0.88 }));
    out.push(P(lump(0.024, 0.018, 0.022, 0.14, 0.012, 0.335, 29), ROCK_DARK));
    return out;
  }

  // ---------------------------------------------------------------- a field with its heart gone

  const CRATER = [76, 70, 98];
  const PIT = [26, 24, 34];
  const STUB = [100, 96, 122];
  const MOTE = [176, 152, 236];

  /**
   * A field's heart with its Heart gone: the ground heaved up in broken plates round a dark pit, black in the
   * cracks between them, the snapped stubs of what stood round it, shards lying where they fell, and a last few
   * motes of its light dying in the pit.
   */
  function anomaly() {
    const out = [];
    // What shows in the cracks and the pit.
    out.push(P(lathe([[0.205, 0.004]], 9, { top: true, bump: (r, y, a, i, k) => [r * (0.92 + 0.12 * odd(k, 3)), y] }), PIT, 0, 1.1));
    // The plates: seven, each heaved to its own height, tilted up towards the pit.
    const N = 7;
    const edge = Array.from({ length: N + 1 }, (_, j) => (j / N) * TAU + (j % N === 0 ? 0 : sway(j, 41) * 0.16));
    const rings = [[0.225, 0.0], [0.19, 0.03], [0.142, 0.054], [0.1, 0.04], [0.078, 0.012]];
    for (let j = 0; j < N; j++) {
      const a0 = edge[j] + 0.055; const a1 = edge[j + 1] - 0.055; const am = (a0 + a1) / 2;
      const lift = 0.72 + 0.6 * odd(j, 42); const reach = 0.92 + 0.14 * odd(j, 43);
      const tip = sway(j, 44) * 0.012;
      const at = (i, a, s) => {
        const [r, y] = rings[i];
        const rr = r * (i < 2 ? reach : 1) * (a === am ? 1.04 : 1);
        return [Math.sin(a) * rr, i === 0 ? 0 : y * lift + s * tip + (a === am && i === 2 ? 0.008 : 0), Math.cos(a) * rr];
      };
      const faces = [];
      for (let i = 0; i < rings.length - 1; i++) {
        faces.push([at(i, a0, -1), at(i, am, 0), at(i + 1, am, 0), at(i + 1, a0, -1)]);
        faces.push([at(i, am, 0), at(i, a1, 1), at(i + 1, a1, 1), at(i + 1, am, 0)]);
      }
      // (Its broken sides, going down into the cracks, and its inner end, into the pit.)
      const down = (p) => [p[0], 0.002, p[2]];
      for (const [a, s] of [[a0, -1], [a1, 1]]) for (let i = 0; i < rings.length - 1; i++) faces.push([at(i, a, s), at(i + 1, a, s), down(at(i + 1, a, s)), down(at(i, a, s))]);
      const last = rings.length - 1;
      faces.push([at(last, a0, -1), at(last, am, 0), down(at(last, am, 0)), down(at(last, a0, -1))], [at(last, am, 0), at(last, a1, 1), down(at(last, a1, 1)), down(at(last, am, 0))]);
      const inside = [Math.sin(am) * 0.15, -0.02, Math.cos(am) * 0.15];
      const k = 0.86 + 0.3 * odd(j, 45);
      out.push(painted(solid(faces, inside), (f) => (f.ny < 0.35 ? lit(PIT, 1.5) : lit(CRATER, k * (0.9 + 0.22 * noise(f.x * 16, f.y * 16, f.z * 16, 46)) * (Math.hypot(f.x, f.z) < 0.11 ? 0.74 : 1)))));
    }
    // The pit, and the last of the light in it.
    out.push(P(lathe([[0.084, 0.012], [0.05, 0.006], [0, 0.009]], 7, { turn: 0.3 }), PIT));
    for (const [a, r, s] of [[0.4, 0.03, 0.011], [2.3, 0.045, 0.008], [4.1, 0.022, 0.009], [5.3, 0.05, 0.007]]) out.push(P(octa(s, s * 1.3, s, Math.sin(a) * r, 0.016 + s, Math.cos(a) * r, { tz: a }), MOTE, 0.45));
    for (const a of [1.2, 3.3, 5.0]) out.push(P(solid([[[Math.sin(a) * 0.012, 0.0125, Math.cos(a) * 0.012], [Math.sin(a + 0.16) * 0.06, 0.0105, Math.cos(a + 0.16) * 0.06], [Math.sin(a - 0.1) * 0.074, 0.0125, Math.cos(a - 0.1) * 0.074]]], [0, -1, 0]), MOTE, 0.3, 0.7));
    // The stubs of what stood round the heart: snapped off short, each to its own slant.
    const up = new THREE.Vector3(0, 1, 0);
    for (const [x, z, dx, dy, dz, len, r, s] of [[0.1, 0.05, 0.5, 0.8, 0.2, 0.105, 0.034, 1], [-0.1, -0.03, -0.5, 0.75, -0.15, 0.09, 0.032, 2], [0.02, -0.11, 0.1, 0.7, -0.6, 0.08, 0.028, 3], [-0.05, 0.11, -0.3, 0.7, 0.6, 0.07, 0.027, 4]]) {
      const q = new THREE.Quaternion().setFromUnitVectors(up, new THREE.Vector3(dx, dy, dz).normalize());
      const slant = (px) => px * (0.5 + 0.5 * odd(s, 47)) * (s % 2 ? 1 : -1);
      const shaft = lathe([[r, -0.02], [r * 0.82, len]], 5, { turn: s, bump: (pr, py, a, i) => [pr, i ? py + slant(Math.sin(a + s) * pr) : py] });
      const head = lathe([[r * 0.82, len]], 5, { turn: s, top: true, bump: (pr, py, a) => [pr, py + slant(Math.sin(a + s) * pr)] });
      out.push(painted(shaft.applyQuaternion(q).translate(x, 0.03, z), (f) => lit(STUB, 0.8 + 0.34 * odd(f.i >> 1, s + 48))));
      out.push(P(head.applyQuaternion(q).translate(x, 0.03, z), STUB, 0, 1.36));
    }
    // Shards lying where they fell, and rubble thrown out to the rim.
    for (const [x, z, s, t] of [[0.16, -0.06, 0.03, 0.4], [-0.15, 0.07, 0.026, 1.9], [0.05, 0.165, 0.024, 3.0], [-0.07, -0.16, 0.028, 4.4], [0.13, 0.12, 0.02, 5.2]]) {
      out.push(P(octa(s * 0.36, s * 0.3, s, x, 0.036 + s * 0.2, z, { tz: 0.3 }).translate(-x, 0, -z).rotateY(t).translate(x, 0, z), STUB, 0, 0.92 + 0.3 * odd(t, 49)));
    }
    for (let i = 0; i < 6; i++) {
      const a = i * 1.05 + 0.5; const r = 0.19 + 0.03 * odd(i, 50); const s = 0.014 + 0.012 * odd(i, 51);
      out.push(P(lump(s, s * 0.7, s, Math.sin(a) * r, s * 0.4, Math.cos(a) * r, i + 90), CRATER, 0, 0.8 + 0.4 * odd(i, 52)));
    }
    return out;
  }

  // ---------------------------------------------------------------- the sanctuary's brazier

  const WARD_STONE = [176, 170, 150];
  const WARD_DARK = [112, 106, 96];
  const WARD_BRONZE = [180, 148, 88];
  const WARD_FLAME = [244, 168, 82];
  const WARD_CORE = [255, 232, 158];

  /**
   * The sanctuary's ward-brazier: a stepped plinth of six-sided courses, an eight-sided pillar banded at its foot,
   * waist and neck, a ward-mark alight on its waist, a bronze collar, and a flared, lugged bowl of coals with the
   * beacon fire standing in it.
   */
  function sanctuaryBrazier() {
    const out = [];
    // The plinth: six blocks round a darker core, and a second, lighter step on them.
    out.push(P(lathe([[0.15, 0], [0.15, 0.05]], 6, { turn: PI / 6, top: true }), WARD_DARK, 0, 0.62));
    for (let i = 0; i < 6; i++) {
      const a0 = (i / 6) * TAU + PI / 6 + 0.035; const a1 = ((i + 1) / 6) * TAU + PI / 6 - 0.035;
      const h = 0.052 + sway(i, 61) * 0.004;
      const p = (r, a, y) => [Math.sin(a) * r, y, Math.cos(a) * r];
      const o = 0.165; const n = 0.1;
      out.push(P(solid([[p(o, a0, 0), p(o, a1, 0), p(o * 0.97, a1, h), p(o * 0.97, a0, h)], [p(o * 0.97, a0, h), p(o * 0.97, a1, h), p(n, a1, h), p(n, a0, h)], [p(o, a0, 0), p(o * 0.97, a0, h), p(n, a0, h), p(n, a0, 0)], [p(o, a1, 0), p(o * 0.97, a1, h), p(n, a1, h), p(n, a1, 0)]], p(0.13, (a0 + a1) / 2, 0.02)), WARD_DARK, 0, 1.02 + 0.3 * odd(i, 62)));
    }
    out.push(P(lathe([[0.126, 0.05], [0.126, 0.088], [0.112, 0.1]], 6, { turn: PI / 6, top: true }), WARD_STONE, 0, 0.9));
    // The pillar, banded at foot, waist and neck.
    const shaft = [[0.102, 0.098], [0.102, 0.126], [0.086, 0.14], [0.081, 0.282], [0.092, 0.288], [0.092, 0.326], [0.08, 0.332], [0.074, 0.492], [0.087, 0.504], [0.087, 0.526]];
    out.push(painted(lathe(shaft, 8, { turn: PI / 8 }), (f) => {
      const band = (f.y < 0.14) || (f.y > 0.284 && f.y < 0.33) || f.y > 0.494;
      return lit(WARD_STONE, (band ? 0.84 : 1) * (0.93 + 0.14 * odd(Math.round(Math.atan2(f.x, f.z) * 4 / PI), Math.round(f.y * 5) + 63)));
    }));
    // The ward-mark on its waist, on four of its eight sides, alight.
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU;
      out.push(P(octa(0.014, 0.016, 0.004, 0, 0.307, 0.0865).rotateY(a), WARD_CORE, 0.75));
    }
    // The bronze collar, and the bowl: dark, flared, four lugs on its rim.
    out.push(P(lathe([[0.087, 0.52], [0.116, 0.532], [0.13, 0.566], [0.118, 0.58], [0.1, 0.58]], 8, { turn: PI / 8 }), WARD_BRONZE));
    out.push(P(lathe([[0.098, 0.574], [0.134, 0.628], [0.146, 0.65], [0.134, 0.656], [0.118, 0.64]], 8, { turn: PI / 8 }), WARD_DARK, 0, 0.86));
    for (let i = 0; i < 4; i++) out.push(P(tbox(0.03, 0.03, 0.022, 0, 0.652, 0.142, { top: 0.6 }).rotateY((i / 4) * TAU + PI / 4), WARD_BRONZE, 0, 1.1));
    // The coals, and the beacon fire: a tall tongue, and its bright heart round its foot.
    out.push(P(lathe([[0.12, 0.641], [0.07, 0.652], [0, 0.656]], 8, { turn: PI / 8, bump: (r, y, a, i, k) => [r, y + (i === 1 ? sway(k, 64) * 0.006 : 0)] }), [236, 120, 50], 0.85));
    for (let i = 0; i < 5; i++) { const a = i * 1.3 + 0.3; out.push(P(lump(0.016, 0.012, 0.015, Math.sin(a) * 0.092, 0.65, Math.cos(a) * 0.092, i + 100, { floor: 0.64 }), [206, 86, 38], 0.5)); }
    out.push(P(flame(0.062, 0.2, 0, 0.652, 0, 2, { seg: 6 }), WARD_FLAME, 1));
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU + 0.5;
      out.push(P(flame(0.038, 0.1 + 0.025 * odd(i, 65), Math.sin(a) * 0.045, 0.65, Math.cos(a) * 0.045, i + 7, { seg: 4, lean: [Math.sin(a) * 0.014, Math.cos(a) * 0.014] }), WARD_CORE, 1));
    }
    // Moss at its foot.
    out.push(P(lump(0.036, 0.016, 0.03, 0.13, 0.008, 0.07, 110), MOSS));
    out.push(P(lump(0.026, 0.012, 0.024, -0.1, 0.056, -0.075, 111, { floor: 0.05 }), MOSS_HI));
    return out;
  }

  return {
    remains,
    chest: () => chest(false),
    chestOpen: () => chest(true),
    shrine,
    camp,
    cave,
    anomaly,
    sanctuaryBrazier,
  };
}
