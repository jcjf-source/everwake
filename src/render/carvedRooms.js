/**
 * Models carved in code, in place of older and plainer ones: what a ruin's rooms and a cave hold: altars, pews, tombs, stores, braziers.
 *
 * `carvedRooms(kit)` returns `{ key: () => parts }`: for each model key carved here, a builder of its parts, each
 * `[geometry, colour, false, glow]` (the kit's `part(geometry, colour, glow)`), as render/figureModels.js builds
 * its own. A key listed here is drawn from here (figureModels.js CARVED). Units are hex sizes, y up, feet at
 * y = 0; a site shows its front to +z. The same numbers every time: any unevenness is hashed from a seed
 * (render/sculpt.js `odd`, `sway`, `noise`), never Math.random.
 *
 * Every model keeps the footprint, the height and the facing of the one it stands in place of (rooms set them in
 * bays against their walls), and what glowed still glows. They are flat-shaded and made of plain solids: bevelled
 * blocks, prisms, turned shapes, each of one colour, so that the detail is in the shape.
 */
import { ruinProps } from './ruinProps.js';
import * as THREE from '../vendor/three.module.min.js';
import { noise, odd, put, rock, sway, warp, TAU } from './sculpt.js';

/** A geometry with a normal to each face (flat-shaded), and nothing else but its positions. */
function flat(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'tone') g.deleteAttribute(name);
  g.computeVertexNormals();
  return g;
}

const fromPositions = (pos) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return g;
};

/** A convex solid from its faces (each a flat, convex ring of points [x, y, z]), each turned to face away from its middle. */
function hull(faces) {
  const c = [0, 0, 0];
  let n = 0;
  for (const f of faces) for (const p of f) { c[0] += p[0]; c[1] += p[1]; c[2] += p[2]; n++; }
  c[0] /= n; c[1] /= n; c[2] /= n;
  const pos = [];
  for (const f of faces) {
    const [a, b] = f;
    const d = f[f.length - 1];
    const ux = b[0] - a[0]; const uy = b[1] - a[1]; const uz = b[2] - a[2];
    const vx = d[0] - a[0]; const vy = d[1] - a[1]; const vz = d[2] - a[2];
    const out = (uy * vz - uz * vy) * (a[0] - c[0]) + (uz * vx - ux * vz) * (a[1] - c[1]) + (ux * vy - uy * vx) * (a[2] - c[2]);
    // (The ring as given runs a, b, … d: its normal is u × v reversed when it is fanned a, d, …, so fan it the way that faces out.)
    const ring = out < 0 ? f : [...f].reverse();
    for (let i = 1; i < ring.length - 1; i++) pos.push(...ring[0], ...ring[i + 1], ...ring[i]);
  }
  return fromPositions(pos);
}

/** A block with every edge cut (`b` wide), its middle at the origin. */
function bev(w, h, d, b = 0.004) {
  const k = Math.min(b, w * 0.45, h * 0.45, d * 0.45);
  const X = (sx, sy, sz) => [sx * w / 2, sy * (h / 2 - k), sz * (d / 2 - k)];
  const Y = (sx, sy, sz) => [sx * (w / 2 - k), sy * h / 2, sz * (d / 2 - k)];
  const Z = (sx, sy, sz) => [sx * (w / 2 - k), sy * (h / 2 - k), sz * d / 2];
  const faces = [];
  for (const s of [-1, 1]) {
    faces.push([X(s, -1, -1), X(s, 1, -1), X(s, 1, 1), X(s, -1, 1)], [Y(-1, s, -1), Y(1, s, -1), Y(1, s, 1), Y(-1, s, 1)], [Z(-1, -1, s), Z(1, -1, s), Z(1, 1, s), Z(-1, 1, s)]);
    for (const t of [-1, 1]) {
      faces.push([X(s, t, -1), X(s, t, 1), Y(s, t, 1), Y(s, t, -1)], [X(s, -1, t), X(s, 1, t), Z(s, 1, t), Z(s, -1, t)], [Y(-1, s, t), Y(1, s, t), Z(1, s, t), Z(-1, s, t)]);
      for (const u of [-1, 1]) faces.push([X(s, t, u), Y(s, t, u), Z(s, t, u)]);
    }
  }
  return hull(faces);
}

/** A bevelled block in its place: `o` turns it (sculpt.js `put`). */
const B = (w, h, d, x, y, z, b = 0.004, o = {}) => put(b < 0.0035 ? new THREE.BoxGeometry(w, h, d) : bev(w, h, d, b), { x, y, z, ...o });
/** A plain block in its place. */
const X = (w, h, d, x, y, z, o = {}) => put(new THREE.BoxGeometry(w, h, d), { x, y, z, ...o });

/**
 * A convex outline ([u, v] each) drawn out `len` long, its middle at the origin: along x (the outline is in z and y),
 * along z (in x and y) or along y (in x and z).
 */
function prism(outline, len, axis = 'x') {
  const at = (u, v, s) => (axis === 'x' ? [s * len / 2, v, u] : axis === 'z' ? [u, v, s * len / 2] : [u, s * len / 2, v]);
  const faces = [outline.map(([u, v]) => at(u, v, -1)), outline.map(([u, v]) => at(u, v, 1))];
  outline.forEach(([u, v], i) => {
    const [u2, v2] = outline[(i + 1) % outline.length];
    faces.push([at(u, v, -1), at(u2, v2, -1), at(u2, v2, 1), at(u, v, 1)]);
  });
  return hull(faces);
}

/** A block that narrows or widens as it rises: `w0` by `d0` at its foot (y = 0), `w1` by `d1` at its head (y = h). */
function frus(w0, d0, w1, d1, h, ox = 0, oz = 0) {
  const a = [[-w0 / 2, 0, -d0 / 2], [w0 / 2, 0, -d0 / 2], [w0 / 2, 0, d0 / 2], [-w0 / 2, 0, d0 / 2]];
  const b = [[-w1 / 2 + ox, h, -d1 / 2 + oz], [w1 / 2 + ox, h, -d1 / 2 + oz], [w1 / 2 + ox, h, d1 / 2 + oz], [-w1 / 2 + ox, h, d1 / 2 + oz]];
  return hull([a, b, ...[0, 1, 2, 3].map((i) => [a[i], a[(i + 1) % 4], b[(i + 1) % 4], b[i]])]);
}

/**
 * A turned shape about the upright: `profile` is [radius, y] from its foot up its outside (and back down its inside,
 * for a bowl), `seg` sides. A radius of 0 closes it.
 */
function lathe(profile, seg = 8, spin = 0) {
  const pos = [];
  const at = (r, y, k) => { const a = spin + (k / seg) * TAU; return [Math.sin(a) * r, y, Math.cos(a) * r]; };
  for (let i = 0; i < profile.length - 1; i++) {
    const [r0, y0] = profile[i];
    const [r1, y1] = profile[i + 1];
    for (let k = 0; k < seg; k++) {
      const a = at(r0, y0, k); const b = at(r0, y0, k + 1); const c = at(r1, y1, k + 1); const d = at(r1, y1, k);
      if (r0 > 1e-6) pos.push(...a, ...b, ...c);
      if (r1 > 1e-6) pos.push(...a, ...c, ...d);
    }
  }
  return fromPositions(pos);
}

/** A broken stone or a clod, sitting on the ground at (x, z): `r` across. */
const chunk = (r, x, z, seed, { y = 0, flatness = 0.7 } = {}) => warp(put(rock(r, r * flatness, r * (0.8 + 0.3 * odd(seed, 2)), { seed, detail: 0, rough: 0.3 }), { x, y: y + r * flatness * 0.62, z, ry: odd(seed, 5) * TAU }), (px, py, pz) => [px, Math.max(y, py), pz]);

/** A tongue of flame, its foot at the origin: `r` wide, `h` high, leaning as it rises. */
function flame(r, h, seed, seg = 5) {
  const g = lathe([[0, 0], [r * 0.8, h * 0.1], [r, h * 0.3], [r * 0.62, h * 0.58], [r * 0.24, h * 0.84], [0, h]], seg, odd(seed) * TAU);
  return warp(g, (x, y, z) => { const t = y / h; return [x + sway(seed, 1) * r * 0.9 * t * t, y, z + sway(seed, 2) * r * 0.9 * t * t]; });
}

/** @param { part: Function, C: Function, ico: Function, box: Function, cyl: Function, cone: Function, octa: Function, torus: Function } kit */
export function carvedRooms(kit) {
  const { part, C, ico, octa } = kit;
  const col = (r, g, b) => C(Math.min(255, r), Math.min(255, g), Math.min(255, b));
  /** A part, flat-shaded. */
  const P = (geo, c, glow = 0) => part(flat(geo), c, glow);
  /** Parts built about the origin, put in their place together. */
  const move = (parts, o) => { for (const p of parts) put(p[0], o); return parts; };
  const wood = (n, k = 1) => { const t = k * (0.8 + 0.36 * odd(n, 3)); return col(104 * t, 82 * t, 60 * t); };
  const stone = (n, k = 1) => { const t = k * (0.88 + 0.2 * odd(n, 7)); return col(158 * t, 152 * t, 138 * t * (0.97 + 0.05 * odd(n, 9))); };
  const IRON = col(66, 68, 74);
  const DARK = col(24, 22, 22);
  const GOLD = col(238, 208, 128);
  const BONE = col(206, 198, 176);

  /** A strongbox and a sack of what was found, a glint over them. */
  function salvageStash() {
    const band = col(236, 198, 108);
    const iron = col(52, 50, 56);
    const brass = col(214, 170, 86);
    const lid = [[-0.07, 0.079], [-0.07, 0.092], [-0.055, 0.108], [-0.025, 0.118], [0.025, 0.118], [0.055, 0.108], [0.07, 0.092], [0.07, 0.079]];
    const strap = [[-0.0745, 0.076], [-0.0745, 0.094], [-0.058, 0.1125], [-0.027, 0.123], [0.027, 0.123], [0.058, 0.1125], [0.0745, 0.094], [0.0745, 0.076]];
    const chest = [
      P(B(0.176, 0.034, 0.136, 0, 0.029, 0, 0.005), wood(1, 0.92)),
      P(B(0.172, 0.034, 0.132, 0, 0.062, 0, 0.005), wood(2, 1.1)),
      P(prism(lid, 0.18, 'x'), wood(3, 1.25)),
      // Its lid's ends, a board set in each.
      ...[-1, 1].map((s) => P(prism(lid.map(([z, y]) => [z * 0.8, 0.081 + (y - 0.079) * 0.78]), 0.006, 'x').translate(s * 0.09, 0, 0), wood(4, 0.8))),
      ...[-1, 1].flatMap((s) => [
        P(prism(strap, 0.02, 'x').translate(s * 0.052, 0, 0), brass, 0.14),
        P(B(0.02, 0.07, 0.145, s * 0.052, 0.045, 0, 0.002), brass, 0.14),
        ...[0.028, 0.06].flatMap((y) => [-1, 1].map((f) => P(B(0.011, 0.011, 0.007, s * 0.052, y, f * 0.073, 0.002), iron))),
        P(B(0.011, 0.007, 0.011, s * 0.052, 0.1235, 0, 0.002), iron),
        ...[-1, 1].map((f) => P(B(0.036, 0.016, 0.036, s * 0.074, 0.008, f * 0.054, 0.003), iron)),
        P(B(0.006, 0.07, 0.136, s * 0.0875, 0.046, 0, 0.002), wood(5, 0.72)),
        // A handle at each end.
        P(B(0.008, 0.012, 0.058, s * 0.094, 0.05, 0, 0.002), iron), ...[-1, 1].map((f) => P(B(0.012, 0.02, 0.012, s * 0.09, 0.052, f * 0.03, 0.002), iron)),
      ]),
      // Its lock.
      P(B(0.042, 0.046, 0.01, 0, 0.074, 0.069, 0.004), band, 0.5), P(B(0.011, 0.018, 0.005, 0, 0.068, 0.075, 0.001), DARK),
      P(B(0.022, 0.01, 0.012, 0, 0.094, 0.068, 0.002), iron),
    ];
    move(chest, { x: -0.04, ry: 0.22 });
    const cloth = col(146, 124, 90);
    const sack = [
      P(warp(lathe([[0, 0], [0.05, 0], [0.066, 0.02], [0.066, 0.05], [0.05, 0.078], [0.025, 0.093], [0.021, 0.1], [0.033, 0.114], [0.029, 0.119], [0, 0.112]], 8, 0.2), (x, y, z) => {
        const k = 1 + (noise(x * 22 + 3, y * 22, z * 22 + 3, 41) - 0.5) * 0.3 * (y > 0.005 && y < 0.09 ? 1 : 0);
        return [x * k - 0.16 * y * y * 6, y, z * k * 0.95];
      }), cloth),
      P(lathe([[0.02, 0.091], [0.029, 0.093], [0.029, 0.102], [0.02, 0.104]], 8, 0.2).translate(-0.009, 0, 0), col(206, 186, 140)),
      P(B(0.03, 0.03, 0.006, 0.012, 0.042, 0.062, 0.001, { rx: -0.1, ry: 0.2 }), col(110, 92, 70)),
    ];
    move(sack, { x: 0.094, z: 0.036 });
    return [
      ...chest, ...sack,
      // What has spilt of it, and its glint.
      P(lathe([[0, 0], [0.015, 0], [0.015, 0.005], [0, 0.005]], 6).translate(0.02, 0, 0.084), band, 0.6),
      P(put(lathe([[0, 0], [0.014, 0], [0.014, 0.005], [0, 0.005]], 6), { x: 0.044, y: 0.006, z: 0.09, rz: 0.5 }), band, 0.6),
      P(lathe([[0, 0], [0.013, 0], [0.013, 0.005], [0, 0.005]], 6).translate(-0.012, 0, 0.092), GOLD, 0.6),
      P(octa(0.03, 0.042, 0.03, 0.05, 0.135, 0.02), band, 0.9),
      P(octa(0.011, 0.016, 0.011, 0.085, 0.158, 0.035), GOLD, 0.9),
    ];
  }

  /** A small altar: a block on its steps, a cloth laid over it, and the light that stands in the niche at its back. */
  function interiorAltar() {
    const base = col(108, 104, 96);
    const body = col(156, 150, 136);
    const pale = col(176, 170, 152);
    const shade = col(96, 92, 86);
    const red = col(142, 58, 46);
    const arch = [[-0.052, 0.26], [-0.052, 0.365], [-0.038, 0.398], [-0.014, 0.418], [0.014, 0.418], [0.038, 0.398], [0.052, 0.365], [0.052, 0.26]];
    const out = [
      P(B(0.38, 0.028, 0.26, 0, 0.014, 0, 0.006), base), P(B(0.335, 0.026, 0.218, 0, 0.04, 0, 0.005), col(124, 119, 109)),
      P(B(0.262, 0.15, 0.162, 0, 0.128, 0, 0.002), shade),
      ...[-1, 1].flatMap((s) => [
        ...[-1, 1].map((f) => P(B(0.044, 0.152, 0.044, s * 0.122, 0.128, f * 0.072, 0.005), body)),
        // The rails of its panels, front and back, and its ends'.
        P(B(0.2, 0.024, 0.016, 0, 0.128 + s * 0.064, 0.08, 0.003), body), P(B(0.2, 0.024, 0.016, 0, 0.128 + s * 0.064, -0.08, 0.003), body),
        P(B(0.016, 0.024, 0.1, s * 0.13, 0.192, 0, 0.003), body), P(B(0.016, 0.024, 0.1, s * 0.13, 0.064, 0, 0.003), body),
        // A dish of offerings at each end of its slab.
        P(lathe([[0, 0.26], [0.02, 0.26], [0.032, 0.276], [0.035, 0.279], [0.027, 0.277], [0, 0.272]], 6).translate(s * 0.115, 0, 0.03), base),
        P(lathe([[0, 0.272], [0.024, 0.2755], [0, 0.283]], 6).translate(s * 0.115, 0, 0.03), col(226, 170, 84), 0.3),
        // The low posts beside its standing stone.
        P(put(frus(0.034, 0.034, 0.024, 0.024, 0.07), { x: s * 0.085, y: 0.26, z: -0.07 }), base), P(put(frus(0.03, 0.03, 0.002, 0.002, 0.02), { x: s * 0.085, y: 0.33, z: -0.07 }), body),
      ]),
      // What is cut in its face.
      ...[-1, 1].map((s) => P(octa(0.016, 0.03, 0.006, s * 0.076, 0.128, 0.082), pale)), P(octa(0.03, 0.036, 0.006, 0, 0.128, -0.082), pale),
      P(put(frus(0.275, 0.175, 0.32, 0.22, 0.02), { y: 0.203 }), body), P(B(0.32, 0.037, 0.22, 0, 0.2415, 0, 0.007), pale),
      // The cloth over it, hanging down its front to a point.
      P(B(0.104, 0.007, 0.226, 0, 0.2625, 0.002, 0.001), red), P(B(0.104, 0.062, 0.007, 0, 0.234, 0.114, 0.001), red),
      P(prism([[-0.052, 0.203], [0.052, 0.203], [0, 0.168]], 0.007, 'z').translate(0, 0, 0.114), red),
      P(B(0.108, 0.008, 0.009, 0, 0.207, 0.1145, 0.001), GOLD), P(B(0.108, 0.006, 0.228, 0, 0.2665, 0.002, 0.001).scale(0.16, 1, 1), GOLD),
      // The stone at its back, its niche, and the light in it.
      P(prism(arch, 0.044, 'z').translate(0, 0, -0.07), base),
      P(prism(arch.map(([x, y]) => [x * 0.66, 0.275 + (y - 0.26) * 0.8]), 0.006, 'z').translate(0, 0, -0.047), col(40, 38, 40)),
      P(new THREE.TorusGeometry(0.036, 0.0045, 4, 10).translate(0, 0.345, -0.04), GOLD, 0.5),
      P(octa(0.036, 0.06, 0.036, 0, 0.346, 0.0), GOLD, 0.95),
      P(chunk(0.022, 0.16, 0.115, 3), body), P(chunk(0.014, -0.175, 0.105, 4), base),
    ];
    return out;
  }

  /** A stone bench, its end chipped: the piece of its back that broke lies by it. */
  function pew() {
    const seat = [[-0.35, -0.1], [0.35, -0.1], [0.35, 0.03], [0.315, 0.07], [0.27, 0.098], [-0.35, 0.098]];
    const broken = [[0.01, 0.2], [0.316, 0.2], [0.316, 0.245], [0.24, 0.292], [0.11, 0.336], [0.01, 0.336]];
    const leg = (x, n, w = 0.07) => [
      P(B(w + 0.014, 0.03, 0.176, x, 0.015, 0, 0.005), stone(n, 0.8)),
      P(put(frus(w, 0.15, w - 0.012, 0.1, 0.062), { x, y: 0.03 }), stone(n + 1, 0.9)),
      P(put(frus(w - 0.012, 0.1, w + 0.006, 0.168, 0.05), { x, y: 0.092 }), stone(n + 2, 0.96)),
    ];
    return [
      ...leg(-0.27, 10), ...leg(0.25, 14), ...leg(-0.01, 18, 0.05),
      P(B(0.62, 0.016, 0.15, -0.015, 0.149, 0, 0.004), stone(22, 0.84)),
      P(prism(seat, 0.048, 'y').translate(0, 0.181, 0), stone(23, 1.06)),
      // Its back: two slabs between posts, a rail over the whole one; the other is broken off aslant.
      P(B(0.046, 0.2, 0.05, -0.327, 0.25, -0.08, 0.006), stone(24, 0.9)), P(put(frus(0.05, 0.054, 0.02, 0.02, 0.014), { x: -0.327, y: 0.336, z: -0.08 }), stone(25, 1.0)),
      P(B(0.046, 0.2, 0.05, -0.008, 0.25, -0.08, 0.006), stone(26, 0.88)), P(put(frus(0.05, 0.054, 0.02, 0.02, 0.014), { x: -0.008, y: 0.336, z: -0.08 }), stone(27, 1.0)),
      P(B(0.3, 0.115, 0.03, -0.168, 0.262, -0.083, 0.004), stone(28, 0.98)),
      P(B(0.21, 0.066, 0.008, -0.168, 0.262, -0.066, 0.002), stone(29, 0.74)),
      P(put(octa(0.022, 0.022, 0.006, -0.168, 0.262, -0.062)), stone(30, 1.05)),
      P(B(0.3, 0.024, 0.044, -0.168, 0.33, -0.081, 0.005), stone(31, 1.08)),
      P(prism(broken, 0.03, 'z').translate(0, 0, -0.083), stone(32, 0.94)),
      P(put(frus(0.046, 0.05, 0.03, 0.036, 0.07, -0.006), { x: 0.327, y: 0.205, z: -0.08 }), stone(33, 0.86)),
      P(chunk(0.05, 0.395, 0.09, 34, { flatness: 0.6 }), stone(34, 0.9)), P(chunk(0.03, 0.33, 0.115, 35), stone(35, 1.0)), P(chunk(0.022, 0.41, 0.0, 36), stone(36, 0.82)),
      P(put(bev(0.09, 0.022, 0.05, 0.004), { x: 0.36, y: 0.012, z: -0.06, ry: 0.5 }), stone(37, 0.95)),
    ];
  }

  /** A tomb chest on its steps; shut, the one who lies in it is cut on its lid; open, its lid is broken and slid aside. */
  function sarcophagus(open) {
    const out = [
      P(B(0.74, 0.03, 0.4, 0, 0.015, 0, 0.006), stone(70, 0.76)), P(B(0.68, 0.03, 0.34, 0, 0.045, 0, 0.005), stone(71, 0.86)),
      P(B(0.596, open ? 0.12 : 0.16, 0.256, 0, open ? 0.12 : 0.14, 0, 0.002), stone(72, 0.66)),
      ...[-1, 1].flatMap((s) => [
        ...[-1, 1].map((f) => P(B(0.052, 0.162, 0.052, s * 0.284, 0.141, f * 0.114, 0.006), stone(73 + s + f * 2, 0.98))),
        ...[-1, 1].flatMap((f) => [
          P(B(0.52, 0.026, 0.02, 0, 0.141 + s * 0.068, f * 0.128, 0.003), stone(80 + s + f * 2, 0.96)),
          P(B(0.03, 0.11, 0.02, s * 0.09, 0.141, f * 0.128, 0.003), stone(86 + s + f * 2, 0.92)),
          P(put(octa(0.026, 0.034, 0.006, s * 0.18, 0.141, f * 0.129)), stone(90, 0.9)),
        ]),
        P(put(octa(0.026, 0.034, 0.006, 0, 0.141, s * 0.129)), stone(90, 0.9)),
        P(B(0.02, 0.026, 0.18, s * 0.3, 0.209, 0, 0.003), stone(92 + s, 0.96)), P(B(0.02, 0.026, 0.18, s * 0.3, 0.073, 0, 0.003), stone(94 + s, 0.94)),
        P(put(octa(0.006, 0.04, 0.04, s * 0.299, 0.141, 0)), stone(90, 0.9)),
      ]),
      P(chunk(0.026, 0.335, 0.17, 96), stone(96, 0.9)),
    ];
    const lidTone = stone(75, 1.06);
    const roofTone = stone(76, 1.14);
    if (!open) {
      out.push(
        P(B(0.68, 0.04, 0.34, 0, 0.245, 0, 0.009), lidTone), P(put(frus(0.6, 0.26, 0.52, 0.19, 0.03), { y: 0.265 }), roofTone),
        // The one who lies in it: a head on its pillow, shoulders, hands folded, a sword laid down the legs, the feet.
        P(B(0.085, 0.016, 0.11, -0.2, 0.302, 0, 0.003), stone(77, 0.98)), P(ico(0.036, 0.03, 0.034, -0.2, 0.326, 0), stone(78, 1.16)),
        P(B(0.1, 0.03, 0.118, -0.115, 0.308, 0, 0.008), stone(79, 1.1)), P(B(0.12, 0.027, 0.096, -0.02, 0.3065, 0, 0.006), stone(97, 1.06)),
        P(B(0.14, 0.024, 0.086, 0.09, 0.305, 0, 0.006), stone(98, 1.02)), P(B(0.034, 0.048, 0.08, 0.165, 0.316, 0, 0.008), stone(99, 1.08)),
        P(B(0.04, 0.016, 0.05, -0.085, 0.329, 0, 0.003), stone(78, 1.16)),
        P(B(0.2, 0.008, 0.018, 0.045, 0.3225, 0, 0.002), stone(100, 1.2)), P(B(0.014, 0.01, 0.062, -0.058, 0.3235, 0, 0.002), stone(100, 1.2)),
      );
      return out;
    }
    // Its rim, the dark inside it, and who is left there.
    out.push(
      ...[-1, 1].flatMap((s) => [P(B(0.596, 0.044, 0.046, 0, 0.2, s * 0.105, 0.003), stone(72, 0.82)), P(B(0.05, 0.044, 0.164, s * 0.273, 0.2, 0, 0.003), stone(72, 0.8))]),
      P(B(0.5, 0.012, 0.166, 0, 0.186, 0, 0.001), DARK),
      P(ico(0.036, 0.034, 0.034, -0.2, 0.213, -0.01), BONE), P(B(0.03, 0.016, 0.03, -0.172, 0.199, -0.006, 0.003), BONE),
      P(B(0.008, 0.012, 0.012, -0.171, 0.216, -0.022, 0.001), DARK), P(B(0.008, 0.012, 0.012, -0.169, 0.216, 0.004, 0.001), DARK),
      ...[0, 1, 2].map((i) => P(B(0.012, 0.012, 0.09, -0.115 + i * 0.03, 0.203 - i * 0.002, -0.005, 0.003), BONE)),
      P(B(0.11, 0.012, 0.012, -0.085, 0.197, -0.005, 0.003), BONE), P(B(0.1, 0.012, 0.014, 0.0, 0.196, 0.03, 0.003, { ry: 0.3 }), BONE),
    );
    // The greater part of its lid, slid across and aslant: the rest stands where it fell against its front.
    const slid = [
      P(prism([[0.34, -0.17], [0.34, 0.17], [-0.07, 0.17], [-0.115, 0.02], [-0.04, -0.17]], 0.04, 'y'), lidTone),
      P(put(prism([[0.3, -0.13], [0.26, -0.095], [0.26, 0.095], [0.3, 0.13], [-0.055, 0.13], [-0.09, 0.015], [-0.03, -0.13]], 0.026, 'y'), { y: 0.033 }), roofTone),
      P(B(0.2, 0.012, 0.08, 0.13, 0.052, 0, 0.003), stone(98, 1.04)), P(B(0.034, 0.03, 0.078, 0.215, 0.058, 0, 0.007), stone(99, 1.08)),
    ];
    move(slid, { x: 0.105, y: 0.245, z: 0.085, ry: -0.3 });
    const fell = [
      P(prism([[-0.15, -0.17], [0.15, -0.17], [0.09, 0.0], [0.13, 0.17], [-0.15, 0.17]], 0.04, 'y'), lidTone),
      P(put(prism([[-0.11, -0.13], [0.115, -0.13], [0.06, 0.0], [0.095, 0.13], [-0.11, 0.13], [-0.07, 0.095], [-0.07, -0.095]], 0.024, 'y'), { y: 0.032 }), roofTone),
      P(B(0.08, 0.014, 0.1, -0.035, 0.05, 0, 0.003), stone(77, 0.98)),
    ];
    move(fell, { x: -0.16, y: 0.143, z: 0.268, rx: 0.86, ry: 0.07 });
    out.push(...slid, ...fell, P(chunk(0.03, 0.06, 0.3, 101), stone(101, 1.0)), P(chunk(0.02, 0.14, 0.34, 102), stone(102, 0.88)), P(chunk(0.018, -0.33, 0.26, 103), stone(103, 0.95)));
    return out;
  }

  /** A bed made up on the floor: a mat, a blanket thrown back, a roll for the head, a pack and a cup. */
  function bedroll() {
    const cloth = col(124, 98, 68);
    const wool = col(84, 98, 90);
    const under = col(128, 140, 122);
    const leather = col(104, 76, 50);
    const fold = (x, z) => 0.0065 * Math.sin(x * 34 + z * 11) + 0.011 * (noise(x * 8 + 4, 1, z * 8 + 4, 12) - 0.5);
    const mat = [
      P(warp(new THREE.BoxGeometry(0.62, 0.02, 0.26, 7, 1, 3), (x, y, z) => [x + (Math.abs(x) > 0.3 ? sway(Math.round(z * 40), 1) * 0.008 : 0), y > 0 ? 0.012 + 0.004 * Math.sin(x * 21 + z * 13) : -0.01, z + (Math.abs(z) > 0.12 ? sway(Math.round(x * 30), 2) * 0.006 : 0)]).translate(0, 0.01, 0), cloth),
      ...[-0.285, 0.285].map((x) => P(B(0.014, 0.006, 0.25, x, 0.023, 0, 0.001), col(84, 62, 44))),
    ];
    move(mat, { ry: 0.08 });
    const blanket = [
      P(warp(new THREE.BoxGeometry(0.4, 0.03, 0.272, 8, 1, 4), (x, y, z) => [x, y > 0 ? 0.03 + fold(x, z) : 0, z]), wool),
      ...[0.1, 0.145].map((x) => P(warp(new THREE.BoxGeometry(0.024, 0.004, 0.276, 1, 1, 4), (x0, y, z) => [x + x0, 0.03 + fold(x + x0, z) + (y > 0 ? 0.004 : -0.002), z]), col(196, 170, 108))),
      // Its corner, thrown back.
      P(put(prism([[-0.2, 0.136], [-0.06, 0.136], [-0.2, 0.0]], 0.012, 'y'), { y: 0.05 }), under),
    ];
    move(blanket, { x: 0.1, y: 0.021, ry: 0.11 });
    // The roll at its head, strapped twice.
    const roll = [
      P(lathe([[0, -0.13], [0.024, -0.13], [0.03, -0.122], [0.05, -0.126], [0.055, -0.1], [0.055, 0.1], [0.05, 0.126], [0.03, 0.122], [0.024, 0.13], [0, 0.13]], 8), col(140, 116, 84)),
      ...[-0.07, 0.07].map((y) => P(lathe([[0.05, y - 0.009], [0.058, y - 0.009], [0.058, y + 0.009], [0.05, y + 0.009]], 8), leather)),
      ...[-0.07, 0.07].map((y) => P(B(0.014, 0.014, 0.006, 0, y, 0.058, 0.002), col(190, 160, 96))),
    ];
    move(roll, { rx: Math.PI / 2, x: -0.262, y: 0.058, z: 0.02 });
    // The pack: its flap buckled down, a strap trailing.
    const pack = [
      P(frus(0.15, 0.1, 0.13, 0.078, 0.092), leather),
      P(B(0.134, 0.014, 0.084, 0, 0.097, 0, 0.005), col(124, 92, 60)), P(B(0.118, 0.05, 0.01, 0, 0.074, 0.043, 0.003, { rx: -0.12 }), col(124, 92, 60)),
      P(B(0.02, 0.022, 0.008, 0, 0.056, 0.051, 0.002), col(190, 160, 96)),
      P(B(0.05, 0.05, 0.03, -0.086, 0.03, 0, 0.004), col(88, 64, 42)),
      P(B(0.016, 0.008, 0.13, 0.05, 0.004, 0.1, 0.002, { ry: 0.5 }), col(88, 64, 42)),
      P(lathe([[0, -0.07], [0.022, -0.07], [0.024, 0.07], [0, 0.07]], 6).rotateZ(Math.PI / 2).translate(0, 0.112, -0.004), col(92, 104, 96)),
    ];
    move(pack, { x: 0.01, z: -0.238, ry: -0.1 });
    return [
      ...mat, ...blanket, ...roll, ...pack,
      // A cup and a plate.
      P(lathe([[0, 0], [0.027, 0], [0.034, 0.058], [0.027, 0.058], [0.025, 0.046], [0, 0.046]], 7).translate(0.2, 0, -0.22), IRON),
      P(B(0.008, 0.03, 0.02, 0.237, 0.034, -0.22, 0.002), IRON),
      P(lathe([[0, 0], [0.03, 0], [0.042, 0.01], [0.038, 0.011], [0.028, 0.005], [0, 0.005]], 7).translate(0.275, 0, -0.14), col(150, 150, 142)),
    ];
  }

  /** A jar that stands: `k` its size. Its parts: the body, the band at its neck. */
  const jar = (x, y, z, k, c, band) => [
    P(lathe([[0, 0], [0.032, 0], [0.047, 0.03], [0.047, 0.055], [0.03, 0.08], [0.027, 0.09], [0.034, 0.1], [0.028, 0.1], [0.024, 0.092], [0, 0.092]], 7).scale(k, k, k).translate(x, y, z), c),
    P(lathe([[0.028, 0.079], [0.033, 0.081], [0.033, 0.089], [0.028, 0.091]], 7).scale(k, k, k).translate(x, y, z), band),
  ];

  /** Racking gone over on itself: one shelf down at one end, a board and a jar on the floor before it. */
  function shelf() {
    const out = [];
    const clay = col(156, 100, 66);
    const tilt = { x: 0.02, y: 0.24, z: -0.08, rz: 0.2 };
    for (const s of [-1, 1]) {
      // A side: two posts and the rails the shelves lay on.
      for (const z of [-0.155, -0.005]) out.push(P(B(0.042, 0.42, 0.042, s * 0.32, 0.21, z, 0.006), wood(140 + s + z * 20, 0.86)));
      [0.085, 0.375].forEach((y, i) => out.push(P(B(0.03, 0.03, 0.118, s * 0.32, y, -0.08, 0.004), wood(144 + i + s, 1.0))));
    }
    out.push(P(B(0.03, 0.03, 0.118, 0.32, 0.288, -0.08, 0.004), wood(147, 1.0)), P(B(0.03, 0.03, 0.118, -0.32, 0.22, -0.08, 0.004, { rx: 0.2 }), wood(148, 1.0)));
    // A brace across its back.
    out.push(P(B(0.7, 0.036, 0.012, 0, 0.215, -0.172, 0.003, { rz: 0.5 }), wood(149, 0.78)));
    // The lowest shelf, whole; the top one, a single board left; the middle one down at its left end.
    [-0.14, -0.08, -0.02].forEach((z, i) => out.push(P(B(0.6 - 0.02 * i, 0.02, 0.056, 0.004 * i, 0.11, z, 0.003), wood(150 + i, 1.2 + 0.2 * (i % 2)))));
    out.push(P(B(0.6, 0.02, 0.056, 0, 0.4, -0.14, 0.003), wood(153, 1.3)), P(B(0.34, 0.02, 0.054, -0.13, 0.4, -0.08, 0.003), wood(154, 1.15)));
    [-0.14, -0.08, -0.02].forEach((z, i) => out.push(P(put(bev(i === 2 ? 0.44 : 0.62, 0.02, 0.056, 0.003), { x: i === 2 ? -0.09 : 0, z: z + 0.08 }), wood(155 + i, 1.25 + 0.2 * ((i + 1) % 2)))));
    out.slice(-3).forEach((p) => put(p[0], tilt));
    // What is left on it: a jar and a pot, books fallen flat, a box slid down the fallen shelf to its end.
    out.push(...jar(-0.2, 0.12, -0.08, 1, clay, col(206, 186, 140)), ...jar(-0.085, 0.12, -0.1, 0.72, col(96, 104, 110), col(60, 64, 70)));
    [[0.15, 0.13, col(128, 52, 44), 0.1], [0.155, 0.148, col(62, 92, 80), -0.2], [0.145, 0.164, col(150, 126, 76), 0.3]].forEach(([x, y, c, ry]) => out.push(P(B(0.1, 0.017, 0.072, x, y, -0.07, 0.003, { ry }), c)));
    out.push(P(B(0.03, 0.09, 0.07, 0.25, 0.165, -0.1, 0.003, { rz: -0.22 }), col(70, 82, 110)));
    const box = [P(bev(0.1, 0.064, 0.09, 0.004), wood(160, 1.2)), P(B(0.104, 0.012, 0.094, 0, 0.02, 0, 0.002), wood(161, 0.8)), P(B(0.104, 0.012, 0.094, 0, -0.02, 0, 0.002), wood(161, 0.8))];
    move(box, { x: -0.2, y: 0.044, z: 0.075 });
    move(box, tilt);
    out.push(...box);
    // On the floor: a shelf board split along its length, and the jar that went with it, broken.
    out.push(
      P(put(prism([[-0.2, -0.035], [0.2, -0.035], [0.17, 0.0], [0.2, 0.033], [-0.2, 0.033]], 0.02, 'y'), { x: 0.12, y: 0.01, z: 0.14, ry: 0.35 }), wood(162, 1.35)),
      P(put(prism([[-0.2, -0.03], [0.12, -0.03], [0.16, 0.0], [0.1, 0.03], [-0.2, 0.03]], 0.02, 'y'), { x: 0.1, y: 0.012, z: 0.2, ry: 0.5, rz: 0.03 }), wood(163, 1.15)),
    );
    const fallen = col(134, 116, 90);
    out.push(
      ...move(jar(0, 0, 0, 0.95, fallen, col(206, 186, 140)), { x: -0.1, y: 0.045, z: 0.13, rz: 1.5, ry: 0.5 }),
      P(B(0.04, 0.008, 0.03, -0.05, 0.005, 0.2, 0.002, { ry: 0.8, rz: 0.2 }), fallen), P(B(0.03, 0.008, 0.035, -0.2, 0.005, 0.22, 0.002, { ry: 2.0 }), fallen), P(B(0.025, 0.008, 0.025, -0.16, 0.005, 0.24, 0.002, { ry: 0.3 }), fallen),
    );
    return out;
  }

  /** A crate of side `s`, its foot at the origin: a frame of battens about its boards, braced across each side. */
  function crate(s, n, { lid = true } = {}) {
    const h = s * 0.84;
    const t = s * 0.115;
    const frame = wood(n + 1, 1.2);
    const brace = wood(n + 2, 1.05);
    const out = [P(new THREE.BoxGeometry(s * 0.94, lid ? h * 0.96 : h * 0.86, s * 0.94).translate(0, lid ? h * 0.48 : h * 0.43, 0), wood(n, 0.8))];
    const run = s - 2 * t;
    const rise = h - 2 * t;
    const slant = Math.atan2(rise, run);
    const long = Math.hypot(rise, run) * 0.96;
    for (const a of [-1, 1]) {
      for (const b of [-1, 1]) {
        out.push(P(new THREE.BoxGeometry(t, rise, t).translate(a * (s - t) / 2, h / 2, b * (s - t) / 2), frame));
        out.push(P(new THREE.BoxGeometry(s, t, t).translate(0, h / 2 + a * (h - t) / 2, b * (s - t) / 2), frame));
        out.push(P(new THREE.BoxGeometry(t, t, run).translate(b * (s - t) / 2, h / 2 + a * (h - t) / 2, 0), frame));
      }
      out.push(P(put(new THREE.BoxGeometry(long, t * 0.8, s * 0.03), { rz: a * slant, y: h / 2, z: a * s * 0.482 }), brace));
      out.push(P(put(new THREE.BoxGeometry(s * 0.03, t * 0.8, long), { rx: a * slant, x: a * s * 0.482, y: h / 2 }), brace));
    }
    if (lid) for (let i = 0; i < 3; i++) out.push(P(new THREE.BoxGeometry(run / 3 - s * 0.012, s * 0.03, run).translate((i - 1) * run / 3, h - s * 0.03, 0), wood(n + 4 + i, 0.92 + 0.16 * (i % 2))));
    return out;
  }

  /** Crates, one on another, one open with its packing showing, one stove in: its boards lie about. */
  function crates() {
    const straw = col(176, 156, 104);
    const open = crate(0.2, 124, { lid: false });
    open.push(
      P(warp(new THREE.BoxGeometry(0.17, 0.02, 0.17, 3, 1, 3), (x, y, z) => [x, y > 0 ? 0.012 + 0.014 * noise(x * 30 + 5, 2, z * 30 + 5, 7) : -0.01, z]).translate(0, 0.14, 0), straw),
      ...jar(-0.03, 0.118, 0.02, 0.62, col(156, 100, 66), col(206, 186, 140)), ...jar(0.045, 0.112, -0.035, 0.55, col(96, 104, 110), col(60, 64, 70)),
    );
    const board = (len, x, y, z, o, n) => P(put(prism([[-len / 2, -0.025], [len / 2 - 0.03, -0.025], [len / 2, -0.005], [len / 2 - 0.045, 0.025], [-len / 2, 0.025]], 0.018, 'y'), { x, y, z, ...o }), wood(n, 1.1));
    return [
      ...move(crate(0.25, 120), { x: -0.13, z: -0.08, ry: 0.15 }), ...move(open, { x: 0.14, z: -0.13, ry: -0.3 }), ...move(crate(0.17, 128), { x: -0.11, y: 0.21, z: -0.09, ry: 0.5 }),
      board(0.22, 0.1, 0.01, 0.13, { ry: 0.3 }, 131), board(0.2, 0.03, 0.03, 0.17, { ry: -0.5, rz: 0.08 }, 132), board(0.18, 0.2, 0.01, 0.06, { ry: 1.2 }, 133),
      P(B(0.05, 0.03, 0.05, -0.02, 0.015, 0.2, 0.003, { ry: 0.7 }), wood(134, 1.25)), P(B(0.2, 0.02, 0.022, 0.15, 0.03, 0.1, 0.002, { ry: -0.9, rz: 0.1 }), wood(135, 1.25)),
    ];
  }

  /** A brazier: an iron bowl of coals on its stem, on a stone foot, burning. */
  function ruinBrazier() {
    const foot = col(124, 120, 110);
    const iron = col(54, 56, 62);
    const rim = col(84, 86, 94);
    const coal = col(44, 34, 32);
    const ember = col(246, 142, 58);
    const hot = col(255, 224, 142);
    const out = [
      P(lathe([[0, 0], [0.14, 0], [0.14, 0.02], [0.128, 0.03], [0.108, 0.03], [0.108, 0.048], [0.096, 0.058], [0, 0.058]], 6), foot),
      P(lathe([[0.056, 0.058], [0.05, 0.08], [0.03, 0.098], [0.028, 0.15], [0.046, 0.16], [0.046, 0.176], [0.028, 0.186], [0.032, 0.236], [0.062, 0.262], [0, 0.262]], 6), iron),
      P(lathe([[0.048, 0.158], [0.054, 0.162], [0.054, 0.174], [0.048, 0.178]], 6), rim),
      P(lathe([[0, 0.25], [0.066, 0.256], [0.112, 0.298], [0.134, 0.338], [0.138, 0.35], [0.126, 0.35], [0.11, 0.324], [0, 0.318]], 8), iron),
      P(lathe([[0.132, 0.33], [0.143, 0.334], [0.143, 0.353], [0.124, 0.353]], 8), rim),
      P(lathe([[0, 0.322], [0.108, 0.327], [0, 0.34]], 8), ember, 0.9),
    ];
    for (let i = 0; i < 3; i++) {
      // A leg from the foot in to the stem, and a bracket out to the bowl.
      const a = (i / 3) * TAU + 0.5;
      out.push(P(put(B(0.016, 0.125, 0.02, 0, 0.115, 0.073, 0.003, { rx: -0.5 }), { ry: a }), iron), P(put(B(0.016, 0.11, 0.02, 0, 0.232, 0.066, 0.003, { rx: 0.62 }), { ry: a }), iron));
      out.push(P(put(B(0.03, 0.014, 0.03, 0, 0.064, 0.103, 0.003), { ry: a }), rim));
    }
    for (let i = 0; i < 8; i++) {
      const a = ((i + 0.5) / 8) * TAU;
      out.push(P(B(0.02, 0.012, 0.012, Math.sin(a) * 0.14, 0.343, Math.cos(a) * 0.14, 0.003, { ry: a + Math.PI / 2 }), iron));
    }
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * TAU + 0.3;
      const r = i === 6 ? 0 : 0.07 + 0.02 * odd(i, 4);
      const lit = i % 3 === 1;
      out.push(P(put(rock(0.026, 0.02, 0.024, { seed: 60 + i, detail: 0, rough: 0.3 }), { x: Math.sin(a) * r, y: 0.345, z: Math.cos(a) * r, ry: i }), lit ? col(214, 86, 40) : coal, lit ? 0.7 : 0));
    }
    out.push(
      P(flame(0.062, 0.165, 5, 6).translate(0, 0.335, 0), ember, 1), P(flame(0.036, 0.115, 7, 5).translate(0.008, 0.342, 0.012), hot, 1),
      P(flame(0.034, 0.1, 9).translate(-0.05, 0.338, 0.02), ember, 1), P(flame(0.03, 0.085, 11).translate(0.045, 0.338, -0.035), ember, 1), P(flame(0.026, 0.07, 14).translate(0.02, 0.338, 0.055), col(250, 176, 88), 1),
      P(octa(0.008, 0.013, 0.008, -0.03, 0.47, -0.01), hot, 1), P(octa(0.006, 0.01, 0.006, 0.04, 0.445, 0.03), ember, 1),
    );
    return out;
  }

  /** A timber lying along x, its middle at the origin: its edges cut, its ends split to points (`ends`: -1, 1 or both). */
  function timber(len, w, h, n, k, ends = [-1, 1]) {
    const c = Math.min(w, h) * 0.16;
    const outline = [[-w / 2 + c, -h / 2], [w / 2 - c, -h / 2], [w / 2, -h / 2 + c], [w / 2, h / 2 - c], [w / 2 - c, h / 2], [-w / 2 + c, h / 2], [-w / 2, h / 2 - c], [-w / 2, -h / 2 + c]];
    const out = [P(prism(outline, len, 'x'), wood(n, k))];
    const burnt = col(46, 36, 30);
    for (const s of ends) {
      const x = s * len / 2;
      // Where it broke: a charred length, and the splinters past it.
      out.push(P(prism(outline.map(([u, v]) => [u * 1.02, v * 1.02]), len * 0.07, 'x').translate(x - s * len * 0.03, 0, 0), burnt));
      [[-0.28, -0.22, 0.09], [0.24, -0.2, 0.06], [-0.2, 0.24, 0.07], [0.26, 0.22, 0.1], [0, 0, 0.05]].forEach(([u, v, reach], i) => {
        const a = [[x, (v - 0.26) * h, (u - 0.26) * w], [x, (v - 0.26) * h, (u + 0.26) * w], [x, (v + 0.26) * h, (u + 0.26) * w], [x, (v + 0.26) * h, (u - 0.26) * w]];
        const tip = [x + s * (reach + 0.03 * odd(n + i, s)) * len * 0.5, v * h * 1.2, u * w * 1.2];
        out.push(P(hull([a, ...[0, 1, 2, 3].map((j) => [a[j], a[(j + 1) % 4], tip])]), i % 2 ? burnt : wood(n, k * 0.8)));
      });
    }
    return out;
  }

  /** Timbers of the roof that is gone, fallen across each other, with its slates and the stones they brought down. */
  function fallenBeam() {
    const slate = col(84, 92, 108);
    const upper = [...timber(0.78, 0.095, 0.085, 190, 0.84), P(prism([[-0.052, -0.047], [0.052, -0.047], [0.052, 0.047], [-0.052, 0.047]], 0.034, 'x').translate(-0.12, 0, 0), IRON),
      P(B(0.012, 0.008, 0.012, -0.12, 0.049, 0.02, 0.002), col(110, 112, 120)), P(B(0.012, 0.008, 0.012, -0.12, 0.049, -0.02, 0.002), col(110, 112, 120)),
      P(B(0.06, 0.01, 0.04, 0.16, 0.041, 0, 0.001), col(38, 30, 26))];
    const lower = [...timber(0.62, 0.085, 0.075, 191, 1.02), P(B(0.05, 0.01, 0.036, -0.14, 0.036, 0, 0.001), col(38, 30, 26))];
    const rafter = timber(0.3, 0.05, 0.05, 195, 1.15, [1]);
    return [
      ...move(upper, { rz: 0.16, ry: 0.5, y: 0.13 }), ...move(lower, { rz: -0.05, ry: -0.65, x: 0.04, y: 0.058, z: 0.02 }),
      ...move(rafter, { rz: 0.42, ry: -2.2, x: 0.2, y: 0.09, z: 0.17 }),
      // A plank, split; rubble; slates.
      P(put(prism([[-0.15, -0.06], [0.15, -0.06], [0.11, -0.02], [0.15, 0.0], [-0.15, 0.0]], 0.026, 'y'), { x: -0.14, y: 0.014, z: 0.2, ry: 0.9 }), wood(192, 1.1)),
      P(put(prism([[-0.15, 0.004], [0.1, 0.004], [0.13, 0.03], [0.09, 0.06], [-0.15, 0.06]], 0.026, 'y'), { x: -0.15, y: 0.016, z: 0.205, ry: 1.0, rz: 0.04 }), wood(196, 0.95)),
      P(chunk(0.1, 0.22, -0.16, 193), stone(193, 0.9)), P(chunk(0.07, -0.26, -0.06, 194), stone(194, 1.0)), P(chunk(0.04, 0.3, -0.04, 197), stone(197, 0.82)), P(chunk(0.035, -0.3, 0.06, 198), stone(198, 0.94)), P(chunk(0.028, 0.06, -0.2, 199), stone(199, 1.02)),
      P(B(0.09, 0.01, 0.07, 0.02, 0.006, 0.26, 0.002, { ry: 0.4 }), slate), P(B(0.085, 0.01, 0.065, 0.07, 0.014, 0.29, 0.002, { ry: -0.5, rz: 0.12 }), col(70, 78, 94)),
      P(B(0.08, 0.01, 0.06, -0.33, 0.006, -0.17, 0.002, { ry: 1.1 }), slate), P(B(0.085, 0.01, 0.07, 0.31, 0.03, 0.1, 0.002, { ry: 0.3, rx: 0.5 }), col(70, 78, 94)),
    ];
  }

  /** A spear standing: its shaft `h` high, bound below its head. */
  const spear = (h, n) => [
    P(lathe([[0, 0], [0.012, 0], [0.011, h], [0, h]], 5), wood(n, 1.3)),
    P(lathe([[0.012, h - 0.03], [0.016, h - 0.026], [0.016, h - 0.006], [0.012, h - 0.002]], 5), col(206, 186, 140)),
    P(lathe([[0.009, h - 0.004], [0.013, h + 0.004], [0.008, h + 0.02], [0, h + 0.02]], 5), IRON),
    P(octa(0.024, 0.045, 0.007, 0, h + 0.045, 0), col(160, 164, 172)),
  ];

  /** A rack of arms: spears, an axe and a sword stood in it, a round shield left against it. */
  function weaponRack() {
    const steel = col(160, 164, 172);
    const out = [];
    for (const s of [-1, 1]) {
      out.push(
        P(B(0.046, 0.33, 0.05, s * 0.3, 0.175, -0.02, 0.006), wood(172 + s, 0.86)), P(put(frus(0.052, 0.056, 0.02, 0.022, 0.022), { x: s * 0.3, y: 0.34, z: -0.02 }), wood(172 + s, 1.05)),
        P(B(0.058, 0.03, 0.15, s * 0.3, 0.015, 0.03, 0.006), wood(176 + s, 0.78)),
        P(X(0.028, 0.1, 0.022, s * 0.3, 0.062, 0.05, { rx: -0.75 }), wood(178 + s, 1.0)),
      );
    }
    out.push(P(B(0.64, 0.036, 0.046, 0, 0.3, -0.02, 0.005), wood(174, 1.2)), P(B(0.64, 0.036, 0.046, 0, 0.1, -0.02, 0.005), wood(175, 1.1)));
    // The pegs each of them stands between.
    for (const x of [-0.235, -0.16, -0.06, 0.04]) for (const k of [-1, 1]) out.push(P(X(0.012, 0.018, 0.04, x + k * 0.024, 0.3, 0.018), wood(180, 0.8)));
    out.push(...move(spear(0.42, 181), { rz: 0.06, x: -0.16, y: 0.0, z: 0.022 }), ...move(spear(0.4, 182), { rz: -0.05, x: 0.04, y: 0.0, z: 0.022 }));
    // An axe, its head up.
    const axe = [
      P(lathe([[0, 0], [0.011, 0], [0.011, 0.34], [0, 0.34]], 5), wood(183, 1.15)),
      P(prism([[0.004, 0.275], [0.06, 0.255], [0.066, 0.3], [0.06, 0.345], [0.004, 0.325]], 0.012, 'z'), steel),
      P(X(0.03, 0.04, 0.02, 0, 0.3, 0), IRON),
    ];
    out.push(...move(axe, { rz: 0.03, x: -0.06, z: 0.022 }));
    // A sword, its point down.
    const sword = [
      P(prism([[-0.012, 0.03], [0, 0.0], [0.012, 0.03], [0.012, 0.27], [-0.012, 0.27]], 0.006, 'z'), steel),
      P(X(0.07, 0.012, 0.014, 0, 0.276, 0), col(190, 160, 96)), P(X(0.012, 0.055, 0.012, 0, 0.309, 0), col(96, 52, 42)), P(octa(0.012, 0.012, 0.012, 0, 0.345, 0), col(190, 160, 96)),
    ];
    out.push(...move(sword, { rz: -0.03, x: -0.235, z: 0.022 }));
    // The shield: its boards painted, an iron rim, a boss.
    const red = col(146, 56, 44);
    const shield = [
      P(lathe([[0, 0], [0.126, 0], [0.126, 0.012], [0.09, 0.02], [0, 0.024]], 10), red),
      P(lathe([[0.118, -0.003], [0.133, -0.003], [0.133, 0.015], [0.118, 0.019]], 10), IRON),
      P(lathe([[0.04, 0.02], [0.034, 0.036], [0.018, 0.047], [0, 0.05]], 8), steel),
      P(X(0.2, 0.005, 0.03, 0, 0.0225, 0), col(214, 196, 150)), P(X(0.03, 0.005, 0.2, 0, 0.0225, 0), col(214, 196, 150)),
    ];
    out.push(...move(shield, { rx: Math.PI / 2 - 0.35, x: 0.2, y: 0.133, z: 0.078 }));
    return out;
  }

  /** A stool of three legs, its foot at the origin. */
  const stool = (n) => [
    P(lathe([[0, 0.122], [0.066, 0.122], [0.078, 0.13], [0.078, 0.146], [0.07, 0.153], [0, 0.153]], 8), wood(n, 1.25)),
    ...[0, 1, 2].map((i) => P(put(X(0.022, 0.134, 0.022, 0, 0.064, 0.05, { rx: -0.2 }), { ry: (i / 3) * TAU + 0.4 }), wood(n + 1 + i, 0.86))),
  ];

  function tableBoards() {
    return [
      ...[-0.111, -0.037, 0.037, 0.111].map((z, i) => P(B(0.52 - 0.012 * (i % 2), 0.03, 0.071, 0.004 * (i % 2), 0.232, z, 0.004), wood(180 + i, 1.15 + 0.2 * (i % 2)))),
      ...[-1, 1].flatMap((s) => [
        P(X(0.44, 0.036, 0.016, 0, 0.2, s * 0.116), wood(185, 0.82)), P(X(0.016, 0.036, 0.216, s * 0.214, 0.2, 0), wood(186, 0.82)),
        ...[-1, 1].map((f) => P(B(0.044, 0.217, 0.044, s * 0.2, 0.1085, f * 0.1, 0.006), wood(187 + s + f * 2, 0.8))),
        P(X(0.022, 0.024, 0.16, s * 0.2, 0.06, 0), wood(192, 1.0)),
      ]),
      P(X(0.38, 0.024, 0.022, 0, 0.06, 0), wood(193, 1.0)),
    ];
  }

  /** The patrol map, the oak beam that pins it and a satchel well clear of it. */
  function patrolTable() {
    const sheet = col(233, 212, 157);
    const river = col(47, 88, 110);
    const ink = col(139, 61, 27);
    const out = tableBoards();
    const map = [
      P(B(0.366, 0.009, 0.23, 0, 0.252, 0.012, 0.002), sheet, 0.22),
      ...[-1, 1].map((s) => P(new THREE.CylinderGeometry(0.02, 0.02, 0.234, 8).rotateX(Math.PI / 2).translate(s * 0.182, 0.268, 0.012), col(239, 221, 174), 0.15)),
    ];
    for (const [x, z, n] of [[-0.095, -0.044, 0.047], [-0.051, -0.04, 0.029], [0.108, 0.073, 0.035]]) {
      map.push(P(prism([[-n, n * 0.45], [n, n * 0.45], [0, -n * 0.7]], 0.002, 'y').translate(x, 0.257, z), col(96, 79, 60)));
    }
    const bends = [[0.018, -0.101], [0.033, -0.054], [-0.018, -0.023], [-0.039, 0.023], [0.021, 0.078], [0.008, 0.125]];
    for (const [i, [x, z]] of bends.entries()) {
      if (!i) continue;
      const [a, b] = bends[i - 1];
      map.push(P(X(Math.hypot(a - x, b - z) + 0.006, 0.002, 0.013, (x + a) / 2, 0.258, (z + b) / 2, { ry: Math.atan2(z - b, a - x) }), river));
    }
    for (let i = 0; i < 10; i++) map.push(P(X(0.017, 0.002, 0.014, -0.138 + i * 0.03, 0.26, 0.026 + 0.03 * Math.sin(i * 0.54), { ry: 0.2 }), ink));
    out.push(...move(map, { ry: -0.06 }));
    const timber = [
      P(B(0.42, 0.115, 0.12, 0.21, 0, 0, 0.009), wood(219, 0.87)),
      P(X(0.41, 0.004, 0.027, 0.21, 0.056, -0.018), wood(224, 1.25)),
      P(X(0.40, 0.004, 0.008, 0.21, 0.056, 0.035), wood(226, 0.72)),
      P(B(0.039, 0.122, 0.126, 0.295, 0, 0, 0.006), IRON),
      P(B(0.014, 0.012, 0.015, 0.295, 0.063, 0), GOLD),
    ];
    // The splintered end. This edge rests on the map.
    for (let i = 0; i < 4; i++) {
      const length = [0.05, 0.09, 0.066, 0.033][i];
      timber.push(P(prism([[0.013, -0.051], [0.013, 0.051], [-length, 0.042 - 0.024 * i]], 0.028, 'z').translate(0, 0, i * 0.028 - 0.042), wood(226 + i, 1.5)));
    }
    out.push(...move(timber, { x: 0.027, y: 0.316, z: -0.039, ry: 0.59, rz: 0.08 }));
    // Leather bag with a brass buckle, hung from the near end of the table.
    const leather = col(115, 54, 25);
    out.push(
      P(B(0.128, 0.112, 0.062, -0.197, 0.125, 0.155, 0.016), leather),
      P(B(0.135, 0.059, 0.067, -0.197, 0.163, 0.16, 0.012), col(153, 79, 46)),
      ...[-1, 1].map((s) => P(X(0.014, 0.072, 0.016, -0.197 + s * 0.024, 0.206, 0.149, { rz: 0.59 * s }), leather)),
      P(B(0.042, 0.041, 0.009, -0.197, 0.14, 0.199, 0.003), GOLD),
      P(X(0.022, 0.018, 0.005, -0.197, 0.14, 0.205), leather),
    );
    out.push(...candle(-0.224, 0.247, -0.1, 0.088, 864));
    return out;
  }

  /** The guards' table: a jug and cups, bread on a plate, a knife stuck in its boards; a stool by it, another kicked over. */
  function guardTable() {
    const tin = col(150, 150, 142);
    const clay = col(152, 96, 64);
    const table = [
      ...tableBoards(),
      // What is on it.
      P(lathe([[0, 0], [0.03, 0], [0.045, 0.03], [0.041, 0.058], [0.025, 0.078], [0.031, 0.1], [0.025, 0.1], [0.021, 0.084], [0, 0.084]], 7).translate(0.1, 0.247, -0.05), clay),
      P(X(0.01, 0.012, 0.012, 0.142, 0.325, -0.05), clay), P(X(0.01, 0.05, 0.012, 0.152, 0.305, -0.05), clay), P(X(0.012, 0.012, 0.012, 0.146, 0.282, -0.05), clay),
      P(lathe([[0, 0], [0.024, 0], [0.03, 0.05], [0.025, 0.05], [0.022, 0.04], [0, 0.04]], 7).translate(-0.1, 0.247, 0.04), tin),
      P(put(lathe([[0, 0], [0.024, 0], [0.03, 0.05], [0.025, 0.05], [0.022, 0.04], [0, 0.04]], 7), { rz: 1.5, x: 0.2, y: 0.272, z: 0.07, ry: 0.6 }), tin),
      P(lathe([[0, 0], [0.034, 0], [0.047, 0.009], [0.043, 0.01], [0.032, 0.004], [0, 0.004]], 8).translate(-0.02, 0.247, -0.07), tin),
      P(warp(ico(0.032, 0.02, 0.026, -0.02, 0.268, -0.07), (x, y, z) => [x, Math.max(0.252, y), z]), col(190, 136, 70)),
      P(X(0.006, 0.05, 0.016, -0.17, 0.266, -0.06, { rz: 0.35 }), col(170, 174, 182)), P(X(0.012, 0.034, 0.02, -0.184, 0.304, -0.06, { rz: 0.35 }), col(70, 46, 34)),
      P(X(0.014, 0.014, 0.014, 0.01, 0.254, 0.07, { ry: 0.4 }), BONE), P(X(0.014, 0.014, 0.014, 0.045, 0.254, 0.085, { ry: 1.0 }), BONE),
    ];
    move(table, { ry: 0.06 });
    return [...table, ...move(stool(196), { x: -0.05, z: 0.245 }), ...move(stool(200), { rz: 1.32, ry: 0.5, x: 0.235, y: 0.082, z: 0.235 })];
  }

  /** A candle: `h` high, its foot at (x, y, z), burning. */
  const candle = (x, y, z, h, n, r = 0.022) => [
    P(lathe([[0, 0], [r * 1.1, 0], [r * 0.95, h * 0.5], [r, h], [r * 0.6, h - 0.004], [0, h - 0.006]], 6, n).translate(x, y, z), col(232, 220, 190)),
    P(X(0.009, h * (0.3 + 0.3 * odd(n, 1)), 0.009, x + Math.sin(n * 2.4) * r * 0.95, y + h * (0.72 - 0.1 * odd(n, 2)), z + Math.cos(n * 2.4) * r * 0.95), col(244, 234, 208)),
    P(X(0.004, 0.012, 0.004, x, y + h, z), DARK),
    P(flame(0.016, 0.056, n + 20, 4).translate(x, y + h + 0.002, z), col(255, 208, 120), 1),
  ];

  /** The altar of a field's heart: wide steps of set stone, the block and its slab, a cloth over it, the light in its standing stone, candles lit. */
  function heartAltar() {
    const red = col(142, 58, 46);
    const dim = col(40, 38, 40);
    const arch = (hw, y0, y1) => [[-hw, y0], [-hw, y1 - hw * 0.8], [-hw * 0.7, y1 - hw * 0.28], [-hw * 0.26, y1], [hw * 0.26, y1], [hw * 0.7, y1 - hw * 0.28], [hw, y1 - hw * 0.8], [hw, y0]];
    const out = [];
    // The lower step: three stones before, two behind; the upper: three.
    [-0.327, 0, 0.327].forEach((x, i) => out.push(P(B(0.322, 0.05 - 0.004 * (i % 2), 0.2, x, 0.025 - 0.002 * (i % 2), 0.12, 0.007), stone(210 + i, 0.8))));
    [-0.245, 0.245].forEach((x, i) => out.push(P(B(0.486, 0.05, 0.236, x, 0.025, -0.1, 0.007), stone(214 + i, 0.76))));
    [-0.273, 0, 0.273].forEach((x, i) => out.push(P(B(0.269, 0.05, 0.34, x, 0.075, -0.02, 0.006), stone(217 + i, 0.92))));
    out.push(P(X(0.55, 0.168, 0.19, 0, 0.184, -0.04), stone(212, 0.68)));
    for (const s of [-1, 1]) {
      for (const f of [-1, 1]) out.push(P(B(0.046, 0.17, 0.046, s * 0.258, 0.185, -0.04 + f * 0.08, 0.005), stone(220 + s + f * 2, 1.0)));
      out.push(
        P(X(0.47, 0.026, 0.016, 0, 0.185 + s * 0.072, 0.056), stone(225 + s, 0.98)), P(X(0.03, 0.118, 0.016, s * 0.088, 0.185, 0.056), stone(227 + s, 0.94)),
        P(X(0.016, 0.026, 0.114, s * 0.273, 0.185 + s * 0.072, -0.04), stone(229, 0.96)), P(X(0.016, 0.026, 0.114, -s * 0.273, 0.185 + s * 0.072, -0.04), stone(229, 0.96)),
        P(octa(0.026, 0.036, 0.006, s * 0.172, 0.185, 0.057), stone(231, 1.1)),
        // The stones that stand each side of its light.
        P(prism(arch(0.05, 0.316, 0.425), 0.044, 'z').translate(s * 0.15, 0, -0.118), stone(233 + s, 0.86)),
        P(octa(0.018, 0.026, 0.005, s * 0.15, 0.372, -0.095), col(206, 164, 92)),
        ...candle(s * 0.25, 0.316, -0.03, 0.1, 3 + s), ...candle(s * 0.2, 0.316, 0.02, 0.06, 6 + s),
      );
    }
    out.push(
      P(put(frus(0.57, 0.205, 0.66, 0.26, 0.018), { y: 0.268, z: -0.04 }), stone(236, 1.0)), P(B(0.66, 0.032, 0.26, 0, 0.3, -0.04, 0.007), stone(237, 1.14)),
      // The cloth.
      P(X(0.14, 0.007, 0.266, 0, 0.3195, -0.038), red), P(X(0.14, 0.076, 0.007, 0, 0.279, 0.0945), red),
      P(prism([[-0.07, 0.241], [0.07, 0.241], [0, 0.196]], 0.007, 'z').translate(0, 0, 0.0945), red),
      P(X(0.144, 0.009, 0.009, 0, 0.245, 0.095), GOLD), P(X(0.024, 0.006, 0.268, 0, 0.3235, -0.038), GOLD),
      // The standing stone, its niche, and the light.
      P(prism(arch(0.088, 0.316, 0.508), 0.05, 'z').translate(0, 0, -0.112), stone(238, 0.9)),
      P(prism(arch(0.06, 0.335, 0.485), 0.006, 'z').translate(0, 0, -0.086), dim),
      P(new THREE.TorusGeometry(0.046, 0.005, 4, 8).translate(0, 0.428, -0.078), GOLD, 0.5),
      P(octa(0.038, 0.066, 0.03, 0, 0.428, -0.05), GOLD, 1),
    );
    return out;
  }

  /** A jar for the dead or for oil, `k` its size, its foot at the origin: its body, the band painted round it. */
  const urn = (k, c, band, seg = 8) => [
    P(lathe([[0, 0], [0.046, 0], [0.05, 0.01], [0.046, 0.02], [0.078, 0.07], [0.086, 0.105], [0.075, 0.14], [0.046, 0.165], [0.04, 0.185], [0.056, 0.205], [0.058, 0.21], [0.048, 0.21], [0.036, 0.19], [0, 0.186]], seg).scale(k, k, k), c),
    P(lathe([[0.08, 0.07], [0.0885, 0.092], [0.0885, 0.116], [0.078, 0.138]], seg).scale(k, k, k), band),
  ];

  /** Jars: a great one with ears, one with its lid on, one on its side and broken, its shards about. */
  function urns() {
    const a = col(156, 108, 76);
    const b = col(120, 90, 72);
    const c = col(140, 102, 74);
    const pale = col(206, 180, 132);
    const great = [...urn(1.35, a, pale), ...[-1, 1].flatMap((s) => [P(X(0.03, 0.014, 0.02, s * 0.085, 0.262, 0), a), P(X(0.014, 0.06, 0.02, s * 0.103, 0.236, 0), a), P(X(0.022, 0.014, 0.02, s * 0.097, 0.205, 0), a)])];
    const lidded = [...urn(1.05, b, col(70, 60, 56)), P(lathe([[0.05, 0.218], [0.064, 0.222], [0.058, 0.232], [0.02, 0.24], [0.02, 0.25], [0.028, 0.258], [0, 0.262]], 8), col(96, 74, 60))];
    // The broken one: what is left of its body, its mouth gone, dark inside.
    const edge = (y, px, pz) => y + 0.03 * sway(Math.round(Math.atan2(px, pz) * 8 / TAU), 6);
    const broken = [
      P(warp(lathe([[0, 0], [0.046, 0], [0.05, 0.01], [0.046, 0.02], [0.078, 0.07], [0.086, 0.105], [0.08, 0.13], [0.07, 0.13]], 8), (x, y, z) => [x, y > 0.12 ? edge(y, x, z) : y, z]), c),
      P(warp(lathe([[0.07, 0.13], [0.074, 0.1], [0.064, 0.066], [0, 0.03]], 8), (x, y, z) => [x, y > 0.12 ? edge(y, x, z) : y, z]), col(52, 38, 32)),
      P(lathe([[0.08, 0.07], [0.0885, 0.092], [0.087, 0.11]], 8), pale),
    ];
    const shard = (x, z, ry, n, w = 0.05) => P(put(prism([[-w / 2, -w * 0.4], [w / 2, -w * 0.3], [w * 0.1, w * 0.5]], 0.012, 'y'), { x, y: 0.008, z, ry, rz: 0.15 * sway(n) }), n % 2 ? c : pale);
    return [
      ...move(great, { x: -0.12, z: -0.06, ry: 0.4 }), ...move(lidded, { x: 0.1, z: -0.12 }),
      ...move(broken, { rz: -1.42, ry: -0.7, x: 0.06, y: 0.086, z: 0.07 }),
      shard(0.0, 0.17, 0.6, 1, 0.07), shard(0.235, 0.02, 1.2, 2), shard(-0.08, 0.12, 2, 3, 0.055), shard(-0.03, 0.2, 4, 4, 0.04), shard(0.07, 0.19, 5, 5, 0.035),
    ];
  }

  /** Candles burnt down on a block, their wax run over it. */
  function candles() {
    const wax = col(232, 220, 190);
    const block = [
      P(B(0.34, 0.03, 0.24, 0, 0.015, 0, 0.006), stone(94, 0.78)), P(B(0.316, 0.09, 0.22, 0, 0.075, 0, 0.008), stone(95, 0.92)),
      P(octa(0.03, 0.03, 0.006, 0, 0.076, 0.11), stone(96, 0.74)),
      // The wax: a pool on its top, and where it ran down its faces.
      P(prism([[-0.13, -0.05], [-0.06, -0.095], [0.05, -0.09], [0.135, -0.04], [0.14, 0.05], [0.07, 0.1], [-0.07, 0.1], [-0.14, 0.04]], 0.012, 'y').translate(0, 0.125, 0), wax),
      ...[[-0.08, 0.06, 0.03], [-0.02, 0.035, 0.022], [0.07, 0.075, 0.028], [0.11, 0.04, 0.02]].map(([x, len, w]) => P(B(w, len, 0.012, x, 0.126 - len / 2, 0.112, 0.004), wax)),
      P(B(0.012, 0.05, 0.026, 0.16, 0.1, 0.02, 0.004), wax), P(B(0.012, 0.035, 0.022, -0.16, 0.108, -0.03, 0.004), wax),
    ];
    move(block, { ry: 0.1 });
    const out = [...block];
    [[-0.09, 0.02, 0.15], [0, -0.05, 0.2], [0.08, 0.03, 0.11], [0.03, 0.07, 0.07], [-0.03, 0.07, 0.1]].forEach(([x, z, h], i) => out.push(...candle(x, 0.13, z, h - 0.008, i + 1, i === 1 ? 0.026 : 0.022)));
    // Two on the floor, each in a dish.
    [[0.235, 0.08, 0.075], [-0.24, 0.04, 0.095]].forEach(([x, z, h], i) => out.push(P(lathe([[0, 0], [0.03, 0], [0.04, 0.012], [0.035, 0.013], [0.026, 0.006], [0, 0.006]], 6).translate(x, 0, z), IRON), ...candle(x, 0.005, z, h, i + 8)));
    return out;
  }

  /** A log lying along z, its middle at the origin: bark, and the pale wood of its sawn ends. */
  const log = (len, r, n) => {
    const k = len / 2;
    const w = (i) => r * (1 + 0.07 * sway(n, i));
    const pale = col(190, 150, 100);
    const heart = col(146, 104, 66);
    return [
      P(lathe([[w(1), -k], [w(2), -k / 3], [w(3), k / 3], [w(4), k]], 7, n), wood(n, 0.9)),
      P(lathe([[0, -k - 0.004], [w(1) * 0.86, -k - 0.004], [w(1), -k]], 7, n), pale), P(lathe([[w(4), k], [w(4) * 0.86, k + 0.004], [0, k + 0.004]], 7, n), pale),
      P(lathe([[0, -k - 0.007], [r * 0.38, -k - 0.007], [r * 0.38, -k - 0.004]], 6, n), heart), P(lathe([[r * 0.38, k + 0.004], [r * 0.38, k + 0.007], [0, k + 0.007]], 6, n), heart),
    ].map((p) => { p[0].rotateX(Math.PI / 2); return p; });
  };

  /** Firewood stacked, a hatchet left in the top log, kindling before it. */
  function woodStack() {
    const out = [];
    [[-0.14, 0.057], [0, 0.057], [0.14, 0.057], [-0.07, 0.142], [0.07, 0.142], [0, 0.222]].forEach(([x, y], i) => {
      out.push(...move(log(0.42 + 0.06 * odd(150 + i), 0.056, 150 + i), { x, y, z: 0.01 * sway(i, 3), ry: 0.03 * sway(i, 4) }));
    });
    // A stub of a branch on two of them.
    out.push(P(put(frus(0.03, 0.03, 0.02, 0.02, 0.03), { x: -0.14, y: 0.1, z: 0.1, rz: 0.5 }), wood(150, 0.8)), P(put(frus(0.03, 0.03, 0.02, 0.02, 0.03), { x: 0.115, y: 0.17, z: -0.08, rz: -0.6 }), wood(154, 0.8)));
    // The hatchet.
    out.push(
      P(prism([[-0.004, 0.25], [0.004, 0.25], [0.02, 0.292], [0, 0.302], [-0.02, 0.292]], 0.07, 'x').translate(0, 0, 0.09), col(96, 100, 110)),
      P(X(0.014, 0.016, 0.19, 0, 0.292, -0.01, { rx: 0.05 }), col(112, 80, 52)),
    );
    // A log split in two, and sticks.
    const split = [P(prism([[-0.05, 0], [0.05, 0], [0.036, 0.034], [0, 0.05], [-0.036, 0.034]], 0.3, 'x'), col(146, 112, 74))];
    out.push(...move([split[0]], { ry: Math.PI / 2 + 0.2, x: -0.222, z: 0.03 }));
    return out.map(([g, ...rest]) => [g.rotateY(Math.PI / 2 - 0.25), ...rest]);
  }

  return {
    ...ruinProps({ P, B, X, col, wood, stone, ico, lathe, prism, frus, move, candle, tableBoards, chunk, flame }),
    salvageStash, interiorAltar, pew, sarcophagus: () => sarcophagus(false), sarcophagusOpen: () => sarcophagus(true),
    bedroll, shelf, crates, ruinBrazier, fallenBeam, weaponRack, guardTable, patrolTable, heartAltar, urns, candles, woodStack,
  };
}
