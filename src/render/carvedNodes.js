/**
 * Models carved in code, in place of older and plainer ones: the gathering spots (loose stone, deadfall, herbs,
 * berry bushes: three arrangements of each, and each once it is spent), and two pieces of a cave (a stalagmite,
 * a cluster of crystal).
 *
 * `carvedNodes(kit)` returns `{ key: () => parts }`: for each model key carved here, a builder of its parts, each
 * `[geometry, colour, false, glow]` (the kit's `part(geometry, colour, glow)`), as render/figureModels.js builds
 * its own. A key listed here is drawn from here (figureModels.js CARVED). Units are hex sizes, y up, feet at
 * y = 0; a site shows its front to +z. The same numbers every time: any unevenness is hashed from a seed
 * (render/sculpt.js `odd`, `sway`, `noise`), never Math.random.
 *
 * Every geometry here is flat-shaded and painted face by face (its `tone` attribute: glKit.js `merge`), so one
 * stone has a lit head, a darker foot and a pale face where it split, and one log has bark, sapwood and heart.
 */
import * as THREE from '../vendor/three.module.min.js';
import { noise, odd, sway, put, warp, limb, mix, TAU } from './sculpt.js';

/** @param { part: Function, C: Function, ico: Function, box: Function, cyl: Function, cone: Function, octa: Function, torus: Function } kit */
export function carvedNodes(kit) {
  const { C, part } = kit;
  const WHITE = C(255, 255, 255);
  const lin = (c) => { const v = C(Math.max(0, Math.min(255, c[0])), Math.max(0, Math.min(255, c[1])), Math.max(0, Math.min(255, c[2]))); return [v.r, v.g, v.b]; };
  const lit = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
  const blend = (a, b, k) => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];

  /**
   * Flat-shades `geo` and paints it face by face: `paint` is a colour, or a function of a face
   * `{ x, y, z, nx, ny, nz, i, band }` (its middle, the way it faces, its number, and which stretch of a `loft` it is in).
   */
  function skin(geo, paint) {
    const band = geo.userData.band;
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.deleteAttribute('uv');
    g.computeVertexNormals();
    const p = g.attributes.position;
    const n = g.attributes.normal;
    const tone = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count / 3; i++) {
      const o = i * 3;
      const face = {
        x: (p.getX(o) + p.getX(o + 1) + p.getX(o + 2)) / 3, y: (p.getY(o) + p.getY(o + 1) + p.getY(o + 2)) / 3, z: (p.getZ(o) + p.getZ(o + 1) + p.getZ(o + 2)) / 3,
        nx: n.getX(o), ny: n.getY(o), nz: n.getZ(o), i, band: band ? band[i] : null,
      };
      const c = lin(typeof paint === 'function' ? paint(face) : paint);
      for (let v = 0; v < 3; v++) tone.set(c, (o + v) * 3);
    }
    g.setAttribute('tone', new THREE.Float32BufferAttribute(tone, 3));
    return g;
  }
  const piece = (geo, glow = 0) => part(geo, WHITE, glow);

  /**
   * A skin drawn over `rings` (each a list of points, all as many), closed at each end by a fan to `start` / `end`:
   * 'fan' (to the ring's middle), a point, or 'none'. `bands[i]` names the stretch from ring i to ring i + 1
   * ('start' and 'end': the fans), for `skin` to paint by. Wound to face outward whichever way the rings turn.
   */
  function loft(rings, { start = 'fan', end = 'fan', bands = [] } = {}) {
    const pos = [];
    const band = [];
    const tri = (a, b, c, name) => { pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]); band.push(name); };
    const mid = (ring) => ring.reduce((m, q) => [m[0] + q[0] / ring.length, m[1] + q[1] / ring.length, m[2] + q[2] / ring.length], [0, 0, 0]);
    const n = rings[0].length;
    for (let i = 0; i + 1 < rings.length; i++) {
      for (let k = 0; k < n; k++) {
        const a = rings[i][k]; const b = rings[i][(k + 1) % n]; const c = rings[i + 1][k]; const d = rings[i + 1][(k + 1) % n];
        tri(a, b, c, bands[i] ?? i);
        tri(b, d, c, bands[i] ?? i);
      }
    }
    const first = rings[0];
    const last = rings[rings.length - 1];
    if (start !== 'none') { const m = start === 'fan' ? mid(first) : start; for (let k = 0; k < n; k++) tri(m, first[(k + 1) % n], first[k], 'start'); }
    if (end !== 'none') { const m = end === 'fan' ? mid(last) : end; for (let k = 0; k < n; k++) tri(m, last[k], last[(k + 1) % n], 'end'); }
    // Which way it is wound: the space it encloses, counted with its sign.
    let vol = 0;
    for (let o = 0; o < pos.length; o += 9) {
      vol += pos[o] * (pos[o + 4] * pos[o + 8] - pos[o + 5] * pos[o + 7]) - pos[o + 1] * (pos[o + 3] * pos[o + 8] - pos[o + 5] * pos[o + 6]) + pos[o + 2] * (pos[o + 3] * pos[o + 7] - pos[o + 4] * pos[o + 6]);
    }
    if (vol < 0) for (let o = 0; o < pos.length; o += 9) for (let k = 0; k < 3; k++) { const t = pos[o + 3 + k]; pos[o + 3 + k] = pos[o + 6 + k]; pos[o + 6 + k] = t; }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.userData.band = band;
    return g;
  }

  // ------------------------------------------------------------------------------------------------ stone

  const GREY = { hi: [178, 180, 174], mid: [146, 149, 143], lo: [106, 109, 108], cut: [212, 210, 198] };
  const WARM = { hi: [184, 180, 166], mid: [152, 147, 135], lo: [112, 107, 100], cut: [216, 210, 192] };
  const COOL = { hi: [170, 175, 174], mid: [138, 144, 144], lo: [100, 106, 108], cut: [204, 208, 204] };

  /**
   * A stone, its foot at the origin: `w` and `d` its half-width and half-depth, `h` its height. Rough, and then struck:
   * `cuts` flat faces are split off it (paler, the fresh stone), `split` ([dx, dz, at]) one more, upright, at `at` from
   * its middle (of 1), so two of them make the halves of one stone.
   */
  function chunk(w, h, d, { seed = 0, detail = 1, rough = 0.2, cuts = 3, base = 0.5, split = null, tones = GREY, moss = 0 } = {}) {
    const dirs = [];
    for (let c = 0; c < cuts; c++) {
      const a = odd(seed, c * 3 + 1) * TAU;
      const up = 0.1 + odd(seed, c * 3 + 2) * 0.8;
      const r = Math.sqrt(1 - up * up);
      dirs.push([Math.cos(a) * r, up, Math.sin(a) * r, 0.58 + odd(seed, c * 3 + 3) * 0.2]);
    }
    if (split) { const l = Math.hypot(split[0], split[1]); dirs.push([split[0] / l, 0, split[1] / l, split[2]]); }
    const ky = h / (1 + base);
    const g = warp(new THREE.IcosahedronGeometry(1, detail), (x, y, z) => {
      const k = 1 + (noise(x * 1.5 + 5, y * 1.5 + 5, z * 1.5 + 5, seed) - 0.5) * 2 * rough;
      const p = [x * k, y * k, z * k];
      for (const [dx, dy, dz, at] of dirs) {
        const e = p[0] * dx + p[1] * dy + p[2] * dz - at;
        if (e > 0) { p[0] -= dx * e; p[1] -= dy * e; p[2] -= dz * e; }
      }
      return [p[0] * w, (Math.max(-base, p[1]) + base) * ky, p[2] * d];
    });
    // The split faces as they lie once the stone is squashed to its size.
    const faces = dirs.map(([dx, dy, dz]) => { const v = [dx / w, dy / ky, dz / d]; const l = Math.hypot(...v); return v.map((q) => q / l); });
    return skin(g, (f) => {
      const j = 0.94 + 0.12 * odd(seed * 13 + f.i, 5);
      if (faces.some((v) => v[0] * f.nx + v[1] * f.ny + v[2] * f.nz > 0.985)) return lit(tones.cut, 0.96 + 0.06 * odd(seed, f.i));
      if (moss && f.ny > 0.35 && noise(f.x * 14 + 3, f.y * 14 + 3, f.z * 14 + 3, seed) < moss) return lit(f.ny > 0.75 ? [118, 160, 76] : [92, 134, 64], j);
      const c = f.ny > 0.5 ? tones.hi : f.ny > -0.15 ? blend(tones.mid, tones.hi, Math.max(0, f.ny) * 0.6) : tones.lo;
      return lit(c, j * (0.9 + 0.1 * Math.min(1, f.y / (h * 0.6))));
    });
  }
  /** Stones, each `[w, h, d, x, z, spin, options, lean, lift]`, as parts. */
  const stones = (list) => list.map(([w, h, d, x, z, spin = 0, o = {}, lean = 0, lift = 0], i) => piece(put(chunk(w, h, d, { seed: 31 + i * 7, ...o }), { x, y: lift, z, ry: spin, rz: lean })));

  /**
   * Bare earth where something was taken: a low patch of turned soil, uneven at its edge, a little proud of the grass.
   * `pits`: hollows in it ([x, z, r] each), darker, where a thing sat.
   */
  function scrape(rx, rz, seed = 0, pits = []) {
    const n = 11;
    const ring = (k, y) => Array.from({ length: n }, (_, i) => {
      const a = (i / n) * TAU;
      const r = k * (1 + 0.14 * sway(seed * 5 + i, 2) * (k > 0.5 ? 1 : 0.4));
      return [Math.cos(a) * r * rx, y + (k < 0.9 ? 0.004 * odd(seed + i, k * 10) : 0), Math.sin(a) * r * rz];
    });
    const g = loft([ring(1, 0), ring(0.84, 0.011), ring(0.42, 0.009)], { start: 'none', end: [0, 0.008, 0], bands: ['rim', 'top'] });
    return piece(skin(g, (f) => {
      if (f.band === 'rim') return lit([70, 52, 36], 0.9 + 0.2 * odd(seed, f.i));
      for (const [x, z, r] of pits) if (Math.hypot(f.x - x, f.z - z) < r) return [58, 44, 32];
      return lit(odd(seed * 7 + f.i, 3) < 0.3 ? [118, 90, 60] : [96, 73, 50], 0.92 + 0.16 * odd(seed, f.i + 40));
    }));
  }

  const looseStone = () => stones([
    // One large stone tipped on its side, struck across; a split one in front of it; smaller ones round.
    [0.112, 0.15, 0.092, -0.04, -0.025, 0.4, { cuts: 4, rough: 0.24 }, 0.14],
    [0.07, 0.092, 0.062, 0.088, 0.05, 1.3, { split: [1, 0.3, 0.06], tones: WARM }],
    [0.07, 0.085, 0.062, 0.118, 0.06, 1.3, { split: [-1, -0.3, -0.2], tones: WARM, seed: 38 }, -0.3, -0.006],
    [0.06, 0.07, 0.055, -0.03, 0.115, 2.1, { tones: COOL }],
    [0.04, 0.046, 0.038, -0.135, 0.07, 0.9, { detail: 0, cuts: 1 }],
    [0.034, 0.04, 0.033, 0.12, -0.075, 2.6, { detail: 0, cuts: 1, tones: COOL }],
    [0.026, 0.03, 0.025, 0.04, -0.13, 1.7, { detail: 0, cuts: 1, tones: WARM }],
    [0.02, 0.022, 0.02, 0.035, 0.15, 0.3, { detail: 0, cuts: 0 }],
  ]);
  const looseStoneB = () => stones([
    // A tall shard stood on end, a slab leant on it, stones at its foot.
    [0.085, 0.215, 0.075, -0.02, -0.03, 0.9, { cuts: 5, rough: 0.26, seed: 101, tones: COOL }, -0.1],
    [0.075, 0.1, 0.045, 0.07, 0.035, -0.5, { cuts: 3, seed: 109, base: 0.3 }, 0.55, -0.01],
    [0.058, 0.066, 0.052, -0.1, 0.06, 0.2, { seed: 113, tones: WARM }],
    [0.045, 0.05, 0.042, 0.0, 0.11, 1.9, { detail: 0, cuts: 1, seed: 117 }],
    [0.034, 0.038, 0.032, 0.115, -0.06, 0.7, { detail: 0, cuts: 1, seed: 121, tones: WARM }],
    [0.026, 0.028, 0.026, -0.12, -0.05, 2.4, { detail: 0, cuts: 1, seed: 125 }],
    [0.022, 0.024, 0.02, 0.1, 0.115, 1.2, { detail: 0, cuts: 0, seed: 129, tones: COOL }],
  ]);
  const looseStoneC = () => stones([
    // Low and spread: flat slabs, one lying over another.
    [0.105, 0.085, 0.08, -0.065, -0.03, 0.2, { cuts: 3, seed: 201, base: 0.35, tones: WARM }],
    [0.095, 0.07, 0.07, 0.065, -0.045, -0.7, { cuts: 3, seed: 205, base: 0.35 }],
    [0.085, 0.05, 0.062, 0.0, -0.02, 1.2, { cuts: 2, seed: 211, base: 0.2, tones: COOL }, 0.22, 0.062],
    [0.062, 0.062, 0.055, -0.02, 0.095, 2.5, { cuts: 3, seed: 215 }],
    [0.046, 0.048, 0.04, 0.105, 0.07, 0.6, { detail: 0, cuts: 1, seed: 219, tones: WARM }],
    [0.034, 0.034, 0.03, -0.135, 0.075, 1.6, { detail: 0, cuts: 1, seed: 223, tones: COOL }],
    [0.024, 0.026, 0.024, 0.05, 0.14, 0.4, { detail: 0, cuts: 0, seed: 227 }],
    [0.022, 0.022, 0.02, -0.08, 0.14, 2.9, { detail: 0, cuts: 0, seed: 229, tones: WARM }],
  ]);
  /** Stone taken: the heap gone; scraped earth with the hollows the stones sat in, and the chips nobody wanted. */
  const looseStoneTaken = () => [
    scrape(0.155, 0.125, 3, [[-0.04, -0.025, 0.06], [0.08, 0.04, 0.04]]),
    ...stones([
      [0.032, 0.03, 0.028, -0.06, 0.05, 0.8, { detail: 0, cuts: 1, seed: 301 }, 0, 0.006],
      [0.026, 0.024, 0.022, 0.065, -0.03, 2.2, { detail: 0, cuts: 1, seed: 305, tones: WARM }, 0, 0.006],
      [0.02, 0.018, 0.018, 0.01, 0.08, 1.4, { detail: 0, cuts: 1, seed: 309, tones: COOL }, 0, 0.006],
      [0.016, 0.014, 0.014, 0.1, 0.045, 0.3, { detail: 0, cuts: 0, seed: 313 }, 0, 0.005],
      [0.014, 0.012, 0.012, -0.1, -0.02, 2.0, { detail: 0, cuts: 0, seed: 317, tones: WARM }, 0, 0.005],
      [0.03, 0.012, 0.02, -0.01, -0.07, 0.5, { detail: 0, cuts: 1, seed: 321, base: 0.1 }, 0, 0.006],
    ]),
  ];

  // ------------------------------------------------------------------------------------------------ wood

  const BARK = [[164, 114, 70], [136, 90, 54], [98, 62, 36]];
  const SAP = [238, 212, 158];
  const HEART = [196, 150, 96];
  const MOSS = [[88, 136, 60], [120, 166, 74]];

  /**
   * A log lying along x, its middle at the origin: `len` long, `r` thick (narrowing to `taper` of that), its bark
   * furrowed. Each end (`a` at −x, `b` at +x) is sawn ('saw': sapwood, a ring, the heart) or broken ('snap': pale splinters).
   */
  function log(len, r, { seed = 0, seg = 7, steps = 3, taper = 0.88, sag = 0, a = 'saw', b = 'saw', knot = 0.12, tones = BARK } = {}) {
    const at = (t, k = 1, dx = () => 0) => Array.from({ length: seg }, (_, i) => {
      const ang = (i / seg) * TAU + seed;
      const rr = r * mix(1, taper, t) * k * (1 + knot * sway(seed * 7 + i, Math.round(t * steps)));
      return [(t - 0.5) * len + dx(i), Math.cos(ang) * rr - sag * Math.sin(Math.PI * t), Math.sin(ang) * rr];
    });
    const rings = [];
    const bands = [];
    const cap = (t, kind, out) => {
      // (From the bark inward; turned round for the near end.)
      const jag = (i) => out * r * (0.15 + 0.75 * odd(seed * 3 + i, t + 2));
      const list = kind === 'snap' ? [[at(t, 1, jag), 'splinter'], [at(t, 0.5, () => -out * r * 0.25), 'splinter']] : [[at(t), 'rim'], [at(t, 0.86), 'sap'], [at(t, 0.5), 'ring'], [at(t, 0.36), 'sap']];
      return list;
    };
    const near = cap(0, a, -1).reverse();
    near.forEach(([ring], i) => { rings.push(ring); bands.push(near[i][1]); });
    bands[bands.length - 1] = 'bark';
    for (let s = 1; s < steps; s++) { rings.push(at(s / steps)); bands.push('bark'); }
    const far = cap(1, b, 1);
    far.forEach(([ring, name]) => { rings.push(ring); bands.push(name); });
    bands.pop();
    // (A broken end keeps its jagged ring for the bark to run out to.)
    const mid = (t, out, kind) => [(t - 0.5) * len + (kind === 'snap' ? -out * r * 0.5 : 0), -sag * Math.sin(Math.PI * t), 0];
    const g = loft(rings, { start: mid(0, -1, a), end: mid(1, 1, b), bands });
    const endTone = (kind) => (kind === 'snap' ? 'splinter' : 'sap');
    return skin(g, (f) => {
      const name = f.band === 'start' ? endTone(a) : f.band === 'end' ? endTone(b) : f.band;
      const j = 0.93 + 0.14 * odd(seed * 11 + f.i, 1);
      if (name === 'splinter') return lit(odd(seed + f.i, 4) < 0.35 ? HEART : SAP, j);
      if (name === 'sap') return lit(SAP, 1.04 + 0.05 * odd(seed, f.i));
      if (name === 'ring') return lit(HEART, j);
      if (name === 'rim') return lit(tones[2], j);
      // Bark: in strips along the log, lighter where it faces the sky.
      const strip = Math.floor(((Math.atan2(f.nz, f.ny) + Math.PI) / TAU) * seg + 0.5);
      const c = f.ny > 0.45 ? tones[0] : f.ny > -0.3 ? tones[1] : tones[2];
      return lit(blend(c, tones[odd(seed * 5 + strip, 7) < 0.4 ? 2 : 0], 0.4), j);
    });
  }
  /** A cushion of moss on a log, at (x, y, z). */
  const moss = (x, y, z, r, seed = 0) => {
    const ring = (k, h) => Array.from({ length: 7 }, (_, i) => { const q = r * k * (0.75 + 0.5 * odd(seed + i, k * 9)); const an = (i / 7) * TAU; return [Math.cos(an) * q * 1.5, h, Math.sin(an) * q * 0.9]; });
    return put(skin(loft([ring(1, -r * 0.3), ring(0.6, r * 0.22)], { start: 'none', end: [0, r * 0.34, 0] }), (f) => lit(MOSS[f.ny > 0.6 || odd(seed, f.i) < 0.25 ? 1 : 0], 0.92 + 0.16 * odd(seed, f.i))), { x, y, z, ry: 0.3 * sway(seed, 1) });
  };
  /** A bracket of fungus on a log's side: a small shelf, cream above. */
  const bracket = (x, y, z, r, turn = 0) => put(skin(new THREE.CylinderGeometry(r, r * 0.45, r * 0.42, 6), (f) => (f.ny > 0.5 ? [240, 190, 110] : f.ny < -0.2 ? [238, 226, 196] : [214, 132, 66])).scale(1, 1, 0.75), { x, y, z, ry: turn });
  /** A chip of wood lying on the ground. */
  const chip = (w, d, x, z, spin, c, y = 0.012, h = 0.011) => piece(put(skin(new THREE.BoxGeometry(w, h, d), (f) => lit(c, f.ny > 0.5 ? 1 : 0.8)), { x, y: y + h / 2, z, ry: spin, rx: 0.08 * sway(x * 91, z * 37) }));
  /** What is built about a log lying along x (itself, its stubs, its moss), set in its place. */
  const laid = (geos, at) => geos.map((g) => piece(put(g, at)));
  /** A stub of a branch on a log of radius `r`, at `x` along it, standing out at `lean` from upright towards +z. */
  const stub = (x, r, len, thick, lean, seed, snapped = false) => put(log(len, thick, { seed, seg: 5, steps: 1, taper: 0.8, a: 'saw', b: snapped ? 'snap' : 'saw' }), { x, y: Math.cos(lean) * (r * 0.8 + len / 2), z: Math.sin(lean) * (r * 0.8 + len / 2), rz: Math.PI / 2 - 0.25, rx: lean });

  const PALE_BARK = [BARK[0], [150, 102, 62], BARK[1]];
  const deadfall = () => [
    // A stack: two logs on the ground, one laid on them, a thin one fallen off in front, its sawn end to the eye.
    ...laid([log(0.29, 0.04, { seed: 1, sag: 0.004 }), moss(0.07, 0.036, 0.008, 0.026, 2), bracket(-0.06, 0.0, -0.04, 0.022, Math.PI)], { x: 0, y: 0.038, z: -0.042, ry: -0.38 }),
    ...laid([log(0.27, 0.037, { seed: 2, a: 'snap' }), bracket(-0.02, 0.004, 0.036, 0.022), bracket(0.015, -0.004, 0.036, 0.016)], { x: -0.005, y: 0.035, z: 0.04, ry: -0.2 }),
    ...laid([log(0.25, 0.034, { seed: 3, tones: PALE_BARK }), stub(-0.045, 0.034, 0.05, 0.014, -0.7, 4, true), moss(0.04, 0.031, -0.004, 0.024, 5)], { x: 0.0, y: 0.1, z: 0.0, ry: -0.5, rz: 0.03 }),
    ...laid([log(0.15, 0.022, { seed: 6, seg: 6, steps: 2, tones: PALE_BARK })], { x: 0.085, y: 0.021, z: 0.115, ry: -1.0 }),
    chip(0.04, 0.014, -0.11, 0.105, 0.6, SAP, 0),
    chip(0.03, 0.012, -0.065, 0.125, -0.4, BARK[1], 0),
  ];
  const deadfallB = () => [
    // One great trunk, snapped from its stump, a branch broken off it, moss along its back.
    ...laid([
      log(0.28, 0.055, { seed: 11, seg: 8, steps: 4, taper: 0.8, a: 'snap', sag: 0.006 }),
      stub(0.02, 0.055, 0.07, 0.018, -0.75, 12, true), stub(0.085, 0.05, 0.045, 0.014, 0.8, 13),
      moss(-0.04, 0.056, 0.004, 0.034, 14), moss(0.07, 0.048, -0.006, 0.024, 15),
      bracket(-0.07, 0.006, 0.052, 0.026), bracket(-0.03, 0.0, 0.05, 0.018),
    ], { x: 0.02, y: 0.053, z: -0.035, ry: -0.3, rz: -0.04 }),
    // The stump it broke from, splintered at its head.
    piece(put(log(0.07, 0.046, { seed: 16, seg: 8, steps: 1, taper: 1.3, a: 'snap', knot: 0.16 }), { x: -0.11, y: 0.034, z: 0.07, rz: -Math.PI / 2, ry: 0.7 })),
    piece(put(log(0.06, 0.016, { seed: 17, seg: 5, steps: 1, taper: 0.5 }), { x: -0.14, y: 0.012, z: 0.03, rz: -0.22, ry: 2.5 })),
    piece(put(log(0.11, 0.018, { seed: 18, seg: 5, steps: 2, a: 'snap', tones: PALE_BARK }), { x: 0.07, y: 0.018, z: 0.1, ry: -0.9 })),
    chip(0.036, 0.013, -0.03, 0.125, 0.9, SAP, 0),
    chip(0.028, 0.012, -0.075, 0.135, 0.2, SAP, 0),
  ];
  const deadfallC = () => [
    // Boughs thrown across each other: two on the ground, one over them, a forked branch.
    ...laid([log(0.3, 0.036, { seed: 21 }), moss(-0.09, 0.034, 0.004, 0.024, 22)], { x: -0.005, y: 0.034, z: -0.03, ry: 0.5 }),
    ...laid([log(0.28, 0.033, { seed: 23, a: 'snap', tones: PALE_BARK }), bracket(0.06, 0.004, 0.032, 0.02)], { x: 0.01, y: 0.031, z: 0.02, ry: -0.6 }),
    ...laid([log(0.26, 0.03, { seed: 24, taper: 0.8 }), stub(0.05, 0.03, 0.045, 0.013, 0.6, 25, true)], { x: 0.0, y: 0.086, z: -0.005, ry: -0.08, rz: 0.06 }),
    piece(skin(limb([[-0.13, 0.012, 0.1], [-0.06, 0.018, 0.115], [0.02, 0.03, 0.12], [0.08, 0.05, 0.135]], (t) => 0.014 * (1 - 0.5 * t), { seg: 5, steps: 4, seed: 26 }), (f) => lit(BARK[f.ny > 0.3 ? 0 : 1], 0.95 + 0.1 * odd(26, f.i)))),
    piece(skin(limb([[-0.02, 0.024, 0.118], [0.0, 0.04, 0.09], [0.03, 0.062, 0.075]], (t) => 0.009 * (1 - 0.5 * t), { seg: 4, steps: 2, seed: 27 }), (f) => lit(BARK[f.ny > 0.3 ? 0 : 1], 0.95 + 0.1 * odd(27, f.i)))),
    chip(0.035, 0.013, 0.12, 0.085, 0.3, SAP, 0),
  ];
  /** Wood cleared: scraped earth, sawdust, pale chips and strips of bark, one offcut too short to carry. */
  const deadfallCleared = () => [
    scrape(0.15, 0.125, 5, [[0.0, -0.03, 0.03]]),
    piece(put(skin(new THREE.CylinderGeometry(0.03, 0.05, 0.008, 7), (f) => lit([222, 196, 140], f.ny > 0.5 ? 1 : 0.86)).scale(1, 1, 0.7), { x: 0.035, y: 0.014, z: 0.03, ry: 0.4 })),
    piece(put(log(0.06, 0.024, { seed: 41, seg: 6, steps: 1 }), { x: -0.065, y: 0.032, z: -0.03, ry: 0.5 })),
    chip(0.07, 0.02, -0.035, 0.055, 0.45, SAP),
    chip(0.045, 0.016, 0.08, -0.035, -0.65, SAP),
    chip(0.04, 0.014, 0.02, -0.075, 1.1, SAP),
    chip(0.03, 0.012, 0.1, 0.05, 0.2, HEART),
    chip(0.055, 0.02, 0.01, 0.0, -0.3, BARK[1]),
    chip(0.04, 0.016, -0.1, 0.03, 1.4, BARK[0]),
    chip(0.024, 0.01, 0.055, 0.085, 2.0, SAP),
    piece(skin(limb([[-0.02, 0.016, 0.09], [0.02, 0.018, 0.1], [0.06, 0.016, 0.095]], () => 0.006, { seg: 4, steps: 2, seed: 42 }), BARK[1])),
  ];

  // ------------------------------------------------------------------------------------------------ herbs

  const LEAF = [[150, 200, 104], [108, 164, 78], [180, 218, 122], [126, 182, 88]];
  const STALK = [92, 140, 66];

  /**
   * A leaf, from the origin towards +z: `len` long, `wide` across, folded along its rib. It leaves the ground at
   * `rise` (radians from flat) and bends over by `droop` along its length.
   */
  function blade(len, wide, { rise = 0.8, droop = 1.0, fold = 0.32, tone = LEAF[0], seed = 0 } = {}) {
    const at = [0, 0.42, 0.78, 1];
    const half = [0.3, 1, 0.66];
    const rings = [];
    let c = [0, 0, 0];
    let tip = c;
    for (let i = 0; i < at.length; i++) {
      const a = rise - droop * at[i];
      if (i > 0) { const l = len * (at[i] - at[i - 1]); const am = rise - droop * (at[i] + at[i - 1]) / 2; c = [0, c[1] + Math.sin(am) * l, c[2] + Math.cos(am) * l]; }
      if (i === at.length - 1) { tip = c; break; }
      const w = (wide / 2) * half[i];
      const up = [0, Math.cos(a), -Math.sin(a)];
      rings.push([
        [-w, c[1] + up[1] * fold * w, c[2] + up[2] * fold * w],
        [0, c[1], c[2]],
        [w, c[1] + up[1] * fold * w, c[2] + up[2] * fold * w],
        [0, c[1] - up[1] * 0.006, c[2] - up[2] * 0.006],
      ]);
    }
    return skin(loft(rings, { end: tip }), (f) => {
      const top = f.ny > 0.05 || (rise > 1 && f.nz < 0);
      const k = top ? (f.x < 0 ? 1.06 : 0.9) : 0.66;
      return lit(tone, k * (0.95 + 0.1 * odd(seed, f.i)) * (f.band === 'end' ? 1.08 : 1));
    });
  }
  /** A clump of `n` leaves splayed round (x, z), and `inner` smaller ones standing in its middle. */
  function rosette(x, z, n, len, wide, { seed = 0, inner = 4, rise = 0.75, droop = 1.0, tones = LEAF } = {}) {
    const out = [];
    for (let i = 0; i < n; i++) {
      const k = 0.82 + 0.36 * odd(seed + i, 1);
      out.push(piece(put(blade(len * k, wide * (0.9 + 0.2 * odd(seed + i, 2)), { rise: rise + 0.25 * sway(seed + i, 3), droop: droop * (0.85 + 0.3 * odd(seed + i, 4)), tone: tones[(i + seed) % tones.length], seed: seed + i }),
        { x: x + Math.cos((i / n) * TAU) * 0.004, z, ry: (i / n) * TAU + 0.35 * sway(seed + i, 5) })));
    }
    for (let i = 0; i < inner; i++) {
      out.push(piece(put(blade(len * 0.72, wide * 0.8, { rise: 1.25 + 0.1 * sway(seed + i, 6), droop: 0.55, tone: tones[(i + 2) % tones.length], seed: seed + 20 + i }), { x, z, ry: (i / inner) * TAU + 0.6 + seed })));
    }
    return out;
  }
  /** A stalk from (x, 0, z) to `h`, leaning by (lx, lz) at its head. Returns its parts and where its head is. */
  function stalk(x, z, h, lx = 0, lz = 0, r = 0.0045) {
    const g = skin(limb([[x, 0, z], [x + lx * 0.3, h * 0.5, z + lz * 0.3], [x + lx, h, z + lz]], () => r, { seg: 4, steps: 2, ridge: 0 }), STALK);
    return [piece(g), [x + lx, h, z + lz]];
  }
  /** A flower with petals round an eye, at `at`, tipped by `tilt` towards `turn`. */
  function daisy(at, petal, eye, { r = 0.038, n = 5, tilt = 0.35, turn = 0, glow = 0.12 } = {}) {
    const out = [];
    for (let i = 0; i < n; i++) {
      const g = skin(new THREE.OctahedronGeometry(1).scale(r * 0.36, r * 0.1, r * 0.52), (f) => lit(petal, f.ny > 0 ? 1 : 0.82));
      put(g, { z: r * 0.6, y: r * 0.12, rx: -0.3 });
      g.rotateY((i / n) * TAU);
      out.push(g);
    }
    out.push(skin(new THREE.OctahedronGeometry(1).scale(r * 0.36, r * 0.3, r * 0.36).translate(0, r * 0.1, 0), (f) => lit(eye, f.ny > 0 ? 1 : 0.8)));
    return out.map((g) => piece(put(g, { x: at[0], y: at[1], z: at[2], rx: tilt, ry: turn }), glow));
  }
  /** A spike of small flowers up the head of a stalk, from `at` upward. */
  function spike(at, tones, { h = 0.08, r = 0.02, glow = 0.12, seed = 0 } = {}) {
    const out = [];
    for (let i = 0; i < 4; i++) {
      const t = i / 3;
      const k = r * (1 - 0.55 * t);
      out.push(piece(skin(new THREE.OctahedronGeometry(1).scale(k, h * 0.2, k).rotateY(i * 0.8 + seed).translate(at[0], at[1] + h * (t * 0.8 - 0.1), at[2]), (f) => lit(tones[i % 2], f.ny > 0 ? 1.04 : 0.84)), glow));
    }
    return out;
  }
  /** A flat head of many small flowers: one boss and smaller ones round it. */
  function umbel(at, tone, { r = 0.024, glow = 0.12, seed = 0 } = {}) {
    const out = [piece(skin(new THREE.IcosahedronGeometry(1, 0).scale(r, r * 0.55, r).translate(at[0], at[1], at[2]), (f) => lit(tone, f.ny > 0.2 ? 1.05 : 0.8)), glow)];
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU + seed;
      out.push(piece(skin(new THREE.OctahedronGeometry(1).scale(r * 0.55, r * 0.4, r * 0.55).translate(at[0] + Math.cos(a) * r * 0.95, at[1] - r * 0.15, at[2] + Math.sin(a) * r * 0.95), (f) => lit(tone, f.ny > 0 ? 0.98 : 0.76)), glow));
    }
    return out;
  }
  const CREAM = [244, 240, 222];
  const LILAC = [206, 178, 244];
  const GOLD = [250, 206, 84];

  const herbPatch = () => {
    // A broad clump and a small one beside it; pale daisies held above the leaves.
    const out = [...rosette(-0.02, -0.005, 9, 0.155, 0.062, { seed: 1 }), ...rosette(0.105, 0.07, 5, 0.09, 0.045, { seed: 9, inner: 2 })];
    for (const [x, z, h, lx, lz, c, turn] of [[-0.015, 0.0, 0.215, 0.01, 0.0, CREAM, 0.3], [0.045, -0.04, 0.185, 0.02, -0.01, LILAC, 1.6], [-0.05, 0.035, 0.17, -0.02, 0.02, CREAM, 4.2], [0.105, 0.07, 0.14, 0.012, 0.012, LILAC, 0.9]]) {
      const [s, head] = stalk(x, z, h, lx, lz);
      out.push(s, ...daisy(head, c, GOLD, { turn }));
    }
    return out;
  };
  const herbPatchB = () => {
    // Tall and narrow: upright leaves, and spikes of lilac flower standing well above them.
    const out = [...rosette(-0.015, 0.0, 7, 0.16, 0.05, { seed: 31, rise: 1.05, droop: 0.8, inner: 3, tones: [LEAF[1], LEAF[3], LEAF[0]] }), ...rosette(0.065, 0.05, 4, 0.085, 0.04, { seed: 37, inner: 0 })];
    for (const [x, z, h, lx, lz, i] of [[-0.02, -0.005, 0.225, 0.006, 0.0, 0], [0.03, 0.02, 0.19, 0.02, 0.01, 1], [-0.06, 0.03, 0.17, -0.025, 0.015, 2], [-0.01, -0.05, 0.16, 0.0, -0.03, 3]]) {
      const [s, head] = stalk(x, z, h, lx, lz, 0.005);
      out.push(s, ...spike(head, i % 2 ? [[226, 204, 250], [176, 140, 232]] : [[190, 156, 240], [222, 198, 250]], { seed: i }));
    }
    return out;
  };
  const herbPatchC = () => {
    // Low and spread: two clumps side by side and a third behind, with flat heads of yellow.
    const out = [...rosette(-0.085, 0.01, 7, 0.115, 0.055, { seed: 51, rise: 0.6, inner: 2, tones: [LEAF[2], LEAF[0], LEAF[3]] }), ...rosette(0.075, 0.03, 7, 0.12, 0.055, { seed: 57, rise: 0.6, inner: 2 }), ...rosette(0.0, -0.08, 4, 0.08, 0.042, { seed: 61, inner: 0 })];
    for (const [x, z, h, lx, lz, c, i] of [[-0.085, 0.01, 0.13, -0.01, 0.01, GOLD, 0], [0.075, 0.03, 0.145, 0.012, 0.0, GOLD, 1], [0.0, -0.08, 0.105, 0.0, -0.01, CREAM, 2], [-0.01, 0.07, 0.085, 0.0, 0.02, GOLD, 3]]) {
      const [s, head] = stalk(x, z, h, lx, lz);
      out.push(s, ...umbel(head, c, { seed: i, r: i === 3 ? 0.019 : 0.024 }));
    }
    return out;
  };
  /** Herbs cut: turned earth, short stalks cut square and pale at the cut, a few leaves and one flower left lying. */
  const herbPatchCut = () => {
    const out = [scrape(0.14, 0.11, 7)];
    const stubs = [[0, 0], [0.04, 0.03], [-0.04, 0.02], [0.02, -0.04], [-0.03, -0.035], [0.09, 0.05], [0.075, 0.075], [-0.075, -0.01]];
    stubs.forEach(([x, z], i) => {
      const h = 0.03 + 0.022 * odd(i, 7);
      out.push(piece(put(skin(new THREE.CylinderGeometry(0.007, 0.01, h, 5), (f) => (f.ny > 0.5 ? [214, 226, 160] : lit(i % 2 ? [126, 150, 80] : [104, 132, 70], 0.9 + 0.2 * odd(i, f.i)))), { x, y: 0.008 + h / 2, z, rz: 0.2 * sway(i, 3), rx: 0.2 * sway(i, 4) })));
    });
    for (const [x, z, turn, c] of [[-0.03, 0.06, 0.6, [128, 150, 78]], [0.05, -0.02, 2.4, [146, 160, 86]], [-0.085, 0.03, 4.0, [112, 138, 72]]]) {
      out.push(piece(put(blade(0.085, 0.04, { rise: 0.12, droop: 0.2, fold: 0.15, tone: c, seed: x * 100 }), { x, y: 0.014, z, ry: turn })));
    }
    out.push(...daisy([0.085, 0.022, -0.04], [226, 222, 204], [214, 176, 80], { tilt: 1.1, turn: 0.8, glow: 0 }));
    return out;
  };

  // ------------------------------------------------------------------------------------------------ berries

  const BUSH = { hi: [104, 156, 68], mid: [74, 124, 60], lo: [54, 96, 52], deep: [42, 76, 46], sprig: [132, 180, 78] };
  const SPENT = { hi: [86, 128, 66], mid: [62, 102, 56], lo: [44, 78, 46], deep: [36, 62, 40], sprig: [108, 146, 74] };
  const RED = [214, 52, 62];
  const WINE = [156, 30, 50];

  /**
   * One mound of a bush, its foot at (x, 0, z): `r` wide, `h` high, lumpy with leaf. `at(dx, dy, dz)` gives the
   * point of its face that way from its middle, for what grows on it.
   */
  function mound(x, z, r, h, seed, tones = BUSH) {
    const base = 0.55;
    const ky = h / (1 + base);
    const face = (dx, dy, dz) => {
      const k = 1 + (noise(dx * 1.4 + 5, dy * 1.4 + 5, dz * 1.4 + 5, seed) - 0.5) * 0.4 + (noise(dx * 3.6 + 9, dy * 3.6 + 9, dz * 3.6 + 9, seed + 3) - 0.5) * 0.36;
      return [x + dx * k * r, (Math.max(-base, dy * k) + base) * ky, z + dz * k * r];
    };
    const geo = skin(warp(new THREE.IcosahedronGeometry(1, 1), face), (f) => {
      const t = f.ny + 0.5 * (odd(seed * 9 + f.i, 2) - 0.5) + 0.5 * (f.y / h - 0.5);
      return lit(t > 0.6 ? tones.hi : t > 0.1 ? tones.mid : t > -0.35 ? tones.lo : tones.deep, 0.95 + 0.1 * odd(seed, f.i));
    });
    const at = (dx, dy, dz) => { const l = Math.hypot(dx, dy, dz); return { p: face(dx / l, dy / l, dz / l), n: [dx / l, dy / l, dz / l] }; };
    return { geo, at };
  }
  /** Ways out from the middle of a mound, over its head and sides (more of them to the front, +z), by a seed. */
  function ways(n, seed, front = 0.25) {
    const out = [];
    for (let i = 0; i < n; i++) {
      const y = 0.1 + 0.85 * ((i + 0.5) / n);
      const a = i * 2.39996 + seed;
      const r = Math.sqrt(1 - y * y);
      out.push([Math.cos(a) * r, y, Math.sin(a) * r + front]);
    }
    return out;
  }
  /** A leaf standing out of a mound at `spot`. */
  const sprig = (spot, len, seed, tone) => {
    const [nx, ny, nz] = spot.n;
    const g = skin(new THREE.OctahedronGeometry(1).scale(len * 0.42, len * 0.14, len), (f) => lit(tone, (f.ny > 0 ? 1 : 0.76) * (0.94 + 0.12 * odd(seed, f.i))));
    return put(g, { x: spot.p[0] + nx * len * 0.35, y: spot.p[1] + ny * len * 0.35, z: spot.p[2] + nz * len * 0.35, rx: -Math.asin(Math.max(-1, Math.min(1, ny))) * 0.7 + 0.25 * sway(seed, 1), ry: Math.atan2(nx, nz), rz: 0.5 * sway(seed, 2) });
  };
  const berry = (p, r, seed) => skin(new THREE.IcosahedronGeometry(r, 0).rotateY(seed).translate(p[0], p[1], p[2]), (f) => (f.ny > 0.55 ? [244, 108, 100] : lit(odd(seed, 3) < 0.3 ? WINE : RED, f.ny > -0.2 ? 1 : 0.78)));

  /**
   * Bushes: `lobes` ([x, z, r, h, berries] each), mounds of dark leaf with leaves standing out of them. With
   * `fruit`, red berries in twos and threes over their heads and fronts; without, the bare stalks they hung from.
   */
  function bushes(lobes, seed, fruit) {
    const tones = fruit ? BUSH : SPENT;
    const out = [];
    lobes.forEach(([x, z, r, h, count], li) => {
      const m = mound(x, z, r, h, seed + li * 5, tones);
      out.push(piece(m.geo));
      ways(Math.round(3 + r * 36), seed + li, 0.1).forEach((d, i) => {
        if (!fruit && i % 3 === 2) return;
        out.push(piece(sprig(m.at(d[0], d[1] * 0.8 - 0.1, d[2]), r * (0.3 + 0.12 * odd(seed + li, i)), seed + li * 17 + i, i % 3 ? tones.sprig : tones.hi)));
      });
      ways(count, seed + li + 2.2, 0.3).forEach((d, i) => {
        const spot = m.at(...d);
        const [nx, ny, nz] = spot.n;
        if (!fruit) {
          // The stalk a bunch hung from, and its empty cup.
          if (i % 2) return;
          const tip = [spot.p[0] + nx * 0.03, spot.p[1] + ny * 0.03 + 0.008, spot.p[2] + nz * 0.03];
          out.push(piece(skin(limb([[spot.p[0] - nx * 0.01, spot.p[1] - ny * 0.01, spot.p[2] - nz * 0.01], tip], () => 0.004, { seg: 3, steps: 1, ridge: 0 }), [120, 86, 56])));
          out.push(piece(skin(new THREE.OctahedronGeometry(0.008).translate(tip[0], tip[1], tip[2]), [196, 176, 120])));
          return;
        }
        const many = 1 + ((i + li) % 3 === 0 ? 0 : 1) + ((i + li) % 4 === 1 ? 1 : 0);
        // (Across the mound's face: two ways at right angles to the way out.)
        const side = [nz, 0, -nx].map((v) => v / (Math.hypot(nx, nz) || 1));
        const up = [ny * side[2], nz * side[0] - nx * side[2], -ny * side[0]];
        for (let b = 0; b < many; b++) {
          const br = 0.02 + 0.006 * odd(seed + li * 7 + i, b);
          const u = b === 0 ? 0 : (b === 1 ? 1 : -0.6) * 0.03;
          const v = b === 0 ? 0 : (b === 1 ? -0.4 : -1) * 0.028;
          out.push(piece(berry([spot.p[0] - nx * br * 0.15 + side[0] * u + up[0] * v, spot.p[1] - ny * br * 0.15 + side[1] * u + up[1] * v, spot.p[2] - nz * br * 0.15 + side[2] * u + up[2] * v], br, seed + i * 3 + b), 0.08));
        }
      });
    });
    return out;
  }
  const BUSHES_A = [[-0.04, 0.0, 0.118, 0.225, 5], [0.098, 0.05, 0.088, 0.16, 3], [-0.098, 0.082, 0.074, 0.13, 2]];
  const berryBushes = () => bushes(BUSHES_A, 1, true);
  // Tall: one bush standing high, two low at its foot.
  const berryBushesB = () => bushes([[0.015, -0.025, 0.1, 0.27, 5], [-0.092, 0.065, 0.078, 0.15, 3], [0.105, 0.06, 0.068, 0.12, 2]], 40, true);
  // A low hedge of four.
  const berryBushesC = () => bushes([[-0.1, -0.005, 0.08, 0.16, 3], [0.015, 0.02, 0.092, 0.18, 3], [0.115, -0.01, 0.068, 0.14, 2], [0.035, 0.112, 0.054, 0.1, 1]], 80, true);
  /** Picked bare: the same bushes, duller, their berries gone and the stalks left; a few fallen at their feet. */
  const berryBushesBare = () => [
    ...bushes(BUSHES_A, 1, false),
    ...[[0.02, 0.15, 0.011], [-0.03, 0.165, 0.009], [0.16, 0.12, 0.01]].map(([x, z, r], i) => piece(skin(new THREE.OctahedronGeometry(r).translate(x, r * 0.8, z), lit(WINE, 0.8 + 0.1 * i)))),
  ];

  // ------------------------------------------------------------------------------------------------ the cave

  const DRIP = { dark: [78, 72, 68], rock: [112, 102, 90], pale: [146, 132, 112], wet: [182, 170, 146] };

  /**
   * A spire of dripstone, its foot at the origin: `h` high, `r` thick at its foot, built up in rings that step in
   * as it rises, a little off true. Paler and wet towards its tip.
   */
  function spire(h, r, seed, { seg = 6, tiers = 5, lean = [0, 0] } = {}) {
    const rings = [];
    for (let i = 0; i <= tiers; i++) {
      const t = i / (tiers + 1);
      const y = h * (i === 0 ? 0 : t ** 1.15 * 0.96 + 0.02);
      const k = r * ((1 - t) ** 0.85) * (i % 2 ? 1.2 : 0.84) * (i === 0 ? 1.5 : 1);
      const off = [lean[0] * t * h + 0.1 * r * sway(seed + i, 1), lean[1] * t * h + 0.1 * r * sway(seed + i, 2)];
      rings.push(Array.from({ length: seg }, (_, s) => {
        const a = (s / seg) * TAU + seed + i * 0.25;
        const q = k * (1 + 0.14 * sway(seed * 3 + s, i));
        return [off[0] + Math.cos(a) * q, y - (i % 2 ? 0 : 0.012 * h), off[1] + Math.sin(a) * q];
      }));
    }
    const tip = [lean[0] * h + 0.05 * r * sway(seed, 8), h, lean[1] * h + 0.05 * r * sway(seed, 9)];
    return skin(loft(rings, { start: 'none', end: tip }), (f) => {
      const t = f.y / h;
      const c = t > 0.8 ? DRIP.wet : t > 0.5 ? DRIP.pale : t > 0.18 ? DRIP.rock : DRIP.dark;
      // (The underside of each ring, where the water hangs before it falls, is darker.)
      return lit(c, (f.ny < -0.05 ? 0.62 : f.ny > 0.45 ? 1.2 : 1) * (0.93 + 0.14 * odd(seed, f.i)));
    });
  }
  const CAVE_ROCK = { hi: [98, 92, 86], mid: [80, 75, 72], lo: [60, 57, 58], cut: [122, 112, 100] };
  const stalagmite = () => [
    piece(chunk(0.16, 0.06, 0.14, { seed: 401, base: 0.25, cuts: 2, tones: CAVE_ROCK, rough: 0.26 })),
    piece(put(spire(0.37, 0.07, 1, { tiers: 6, lean: [0.06, 0.02] }), { x: -0.02, z: -0.005 })),
    piece(put(spire(0.24, 0.05, 2, { lean: [-0.1, 0.04] }), { x: 0.085, z: 0.04 })),
    piece(put(spire(0.17, 0.042, 3, { tiers: 4, lean: [0.12, -0.06] }), { x: -0.085, z: -0.05 })),
    piece(put(spire(0.1, 0.03, 4, { tiers: 3, seg: 5 }), { x: -0.03, z: 0.09 })),
    piece(put(spire(0.065, 0.024, 5, { tiers: 2, seg: 5 }), { x: 0.06, z: -0.075 })),
    piece(put(chunk(0.036, 0.034, 0.03, { seed: 405, detail: 0, cuts: 1, tones: CAVE_ROCK }), { x: 0.12, z: -0.02 })),
    piece(put(chunk(0.028, 0.026, 0.026, { seed: 409, detail: 0, cuts: 1, tones: CAVE_ROCK }), { x: -0.115, z: 0.055 })),
  ];

  const SHARD = { deep: [64, 168, 190], mid: [110, 212, 216], pale: [198, 246, 248] };
  /**
   * A crystal, its foot at the origin: a six-sided shaft `h` high and `r` thick, cut to a point over its last third,
   * the point a little off its middle.
   */
  function crystal(h, r, seed, tones = SHARD) {
    const ring = (y, k) => Array.from({ length: 6 }, (_, i) => {
      const a = (i / 6) * TAU + seed;
      const q = r * k * (i % 2 ? 1 : 0.84 + 0.2 * odd(seed, i));
      return [Math.cos(a) * q, y + (y > 0 ? h * 0.07 * sway(seed + i, 3) : 0), Math.sin(a) * q];
    });
    const g = loft([ring(0, 0.8), ring(h * (0.66 + 0.1 * odd(seed, 5)), 1)], { start: 'none', end: [r * 0.3 * sway(seed, 6), h, r * 0.3 * sway(seed, 7)], bands: ['shaft'] });
    return skin(g, (f) => {
      if (f.band === 'end') return lit(tones.pale, 0.9 + 0.1 * odd(seed, f.i));
      const side = Math.floor(f.i / 2);
      return blend(side % 2 ? tones.mid : tones.deep, tones.pale, (odd(seed + side, 2) * 0.35) + 0.25 * Math.max(0, f.y / h - 0.3));
    });
  }
  const CRYSTAL_ROCK = { hi: [84, 92, 106], mid: [62, 68, 80], lo: [44, 48, 58], cut: [108, 122, 140] };
  const caveCrystal = () => [
    piece(chunk(0.155, 0.065, 0.135, { seed: 501, base: 0.25, cuts: 3, tones: CRYSTAL_ROCK, rough: 0.28 })),
    piece(put(chunk(0.05, 0.05, 0.042, { seed: 505, detail: 0, cuts: 2, tones: CRYSTAL_ROCK }), { x: 0.105, z: -0.05 })),
    piece(put(chunk(0.04, 0.04, 0.036, { seed: 509, detail: 0, cuts: 1, tones: CRYSTAL_ROCK }), { x: -0.1, z: 0.07 })),
    ...[
      // [height, thickness, x, z, lean (about z), lean (about x), glow]
      [0.35, 0.05, 0.0, -0.005, 0.08, 0.0, 0.9],
      [0.25, 0.04, 0.05, 0.03, -0.42, 0.16, 1],
      [0.23, 0.038, -0.045, -0.02, 0.44, -0.14, 0.9],
      [0.16, 0.03, -0.015, 0.06, 0.05, 0.5, 1],
      [0.13, 0.028, 0.035, -0.055, -0.2, -0.5, 0.9],
      [0.09, 0.022, -0.09, 0.03, 0.7, 0.2, 1],
      [0.08, 0.02, 0.1, 0.01, -0.75, 0.1, 0.9],
      [0.06, 0.017, 0.03, 0.1, -0.2, 0.7, 1],
      [0.05, 0.015, -0.06, -0.085, 0.5, -0.6, 0.9],
    ].map(([h, r, x, z, rz, rx, glow], i) => piece(put(crystal(h, r, i + 1), { x, y: 0.012, z, rz, rx }), glow)),
  ];

  return {
    looseStone, looseStoneB, looseStoneC, looseStoneTaken,
    deadfall, deadfallB, deadfallC, deadfallCleared,
    herbPatch, herbPatchB, herbPatchC, herbPatchCut,
    berryBushes, berryBushesB, berryBushesC, berryBushesBare,
    stalagmite, caveCrystal,
  };
}
