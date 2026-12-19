/**
 * The four thresholds and their inner halls. Both use the Warden’s actual
 * seal shapes. The marks in the stonework change with the expedition.
 * Coordinates are in hex radii. +z leads out through the door.
 */
import * as T from '../vendor/three.module.min.js';
import { Sculpt, odd, sway, rock, block, limb, stone, put, TAU } from './sculpt.js';
import { sealMark, sealHalf } from './wardenModels.js';

const marks = { stone: [214, 226, 234], thorn: [160, 194, 120], iron: [240, 132, 84] };
const ashlar = { stone: [131, 137, 119], thorn: [145, 159, 158], iron: [86, 80, 83], stair: [88, 106, 107] };
const shade = (c, v) => c.map(n => n * v);
const gold = [185, 144, 86], soot = [28, 31, 35], iron = [67, 64, 65];
const sides = [-1, 1];

export function keeperArchitecture(key) {
  const [kind, id, state, ...cracked] = key.split(':');
  const keep = new Sculpt();
  const stair = id === 'stair';
  const base = ashlar[id];
  const cap = shade(base, 1.29);
  const joint = shade(base, 0.51);
  const ward = stair ? [102, 220, 202] : marks[id];
  const metal = { metal: 0.53, rough: 0.51 };
  let seed = 53;
  const add = (g, c, o) => keep.add(g, c, o);
  const box = (w, h, d, x, y, z, col, opt = {}, rz = 0, ry = 0) => add(put(new T.BoxGeometry(w, h, d), { x, y, z, rz, ry }), col, opt);
  const stroke = (pts, r, col, opt = {}) => add(limb(pts, typeof r === 'number' ? () => r : r, { seg: 5, steps: Math.max(2, pts.length * 2), ridge: 0.04, seed: seed++ }), col, opt);
  const mote = (x, y, z, r, col, g = 0) => add(new T.IcosahedronGeometry(r, 0).translate(x, y, z), col, { glow: g });
  const worn = (c, degree = 0.11) => {
    const k = seed++;
    return f => shade(c, (1 + degree * sway(k, 11) + 0.09 * sway(f.i, k)) * (f.ny > 0.85 ? 1.08 : 1));
  };
  // Course with small bevels. Top and bottom are both drawn.
  const brick = (x, y, z, w, h, d, col = base, turn = 0) => {
    const g = stone(w, h, d, { seed: seed++, worn: 0.139, rough: 0.017, belly: 0.002, up: 2, foot: 0, top: 0.986 });
    add(put(g, { x, y, z, ry: turn }), worn(col));
  };
  function seal(mark, x, y, z, r, broken = false) {
    const c = marks[mark];
    const fit = (g, scale = 1, depth = 0, dx = 0) => put(g, { x: x + r * dx, y, z: z + depth, s: r * scale });
    add(fit(new T.CylinderGeometry(1.17, 1.24, 0.29, 8).rotateX(Math.PI / 2), 1, -r * 0.25), soot, metal);
    for (const side of sides) add(fit(sealHalf(side), 1, 0, broken ? side * 0.13 : 0), broken ? [91, 90, 86] : [42, 48, 48]);
    if (!broken) {
      for (const [R, w, k] of [[1.12, 0.059, 0.17], [0.93, 0.03, 0.5]]) add(fit(new T.TorusGeometry(R, w, 5, 8)), k < 0.2 ? gold : c, { ...metal, glow: k });
      add(fit(sealMark(mark), 1.14, 0.006), c, { glow: 0.98 });
      keep.lamp(x, y, z + 0.11, c, r * 3, 0.7);
    } else {
      add(fit(sealMark(mark), 1.06, 0.002), [144, 146, 138]);
      stroke([[x + r * 0.12, y + r, z + 0.02], [x - r * 0.3, y + 0.26 * r, z + 0.056], [x + 0.22 * r, y - 0.08 * r, z + 0.056], [x - r * 0.24, y - r, z + 0.021]], 0.063 * r, [20, 19, 17]);
    }
  }

  return kind === 'hall' ? hall() : gate();

  function gate() {
    const gone = state === 'open';
    const spring = stair ? 1.66 : 1.43;
    const R = stair ? 0.916 : 0.828;
    // The map needs one mesh. In the close view, separate the moving stone,
    // woven branches and chains from the masonry that stays put.
    const separate = state === 'frame';
    const leaf = state === 'left' ? -1 : state === 'right' ? 1 : 0;
    const bark = [73, 64, 50], sap = [137, 148, 55], berry = [185, 40, 37];
    function branch(p, radius, life = 1) {
      stroke(p, t => radius * Math.max(0.015, 1 - t ** 1.5), worn(bark, 0.24));
      const curve = new T.CatmullRomCurve3(p.map(v => new T.Vector3(...v)));
      for (let i = 0; i < 8; i++) {
        const t = 0.11 + i * 0.12;
        const q = curve.getPoint(t);
        const sign = i % 2 === 0 ? 1 : -1;
        const n = new T.Vector3(0.8 * sign, sway(i, seed) * 0.24, 0.48).normalize();
        const len = radius * (1 - t * 0.4) * 1.57 + 0.065;
        const v = q.clone().addScaledVector(n, len);
        const end = v.clone().add(new T.Vector3(0.054 * sign, 0.157, 0.032));
        stroke([q.toArray(), v.toArray(), end.toArray()], t => 0.035 * (1 - t * 0.985), [97, 85, 65]);
        if (life && i % 3 !== 1 && odd(i, seed + 106) > 0.21) {
          add(rock(0.067, 0.112, 0.03, { seed: seed++, detail: 0 }).rotateZ(sign * 0.861).translate(...v.toArray()), worn(sap, 0.39));
          if (i % 2 === 0 && odd(seed + i, 195) > 0.38) for (let j = 0; j < 3; j++) mote(v.x + 0.044 * sway(j, 9), v.y + 0.041 * sway(j, 11), v.z + 0.06 + 0.031 * sway(j, 8), 0.029, berry, 0.136);
        }
      }
    }
    const chain = (x1, y1, z1, x2, y2, z2, n, sag = 0) => {
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const ring = new T.TorusGeometry(0.061, 0.017, 5, 9).scale(0.72, 1.29, 1);
        const dx = x2 - x1, dy = y2 - y1 - (1 - 2 * t) * sag * 4;
        ring.rotateY((i % 2) * 1.28).rotateZ(Math.atan2(-dx, dy)).translate(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t - sag * 4 * t * (1 - t), z1 + (z2 - z1) * t);
        add(ring, worn([146, 106, 71]), metal);
      }
    };

    function slab(side) {
      const back = [18, 24, 26];
      for (let i = -5; i <= 5; i++) {
        if (side && (i <= 0 ? -1 : 1) !== side) continue;
        const x = i * R * 0.181;
        const top = spring + Math.sqrt(R * R - x * x);
        const col = id === 'stone' ? [76, 82, 74] : id === 'thorn' ? [49, 46, 39] : id === 'iron' ? [105, 49, 30] : [32, 55, 58];
        box(R * 0.188, top, 0.104, x, top / 2, 0.007, worn(col, 0.21));
        if (id === 'iron') {
          box(i % 2 === 0 ? 0.086 : 0.053, top, 0.13, x, top / 2, 0.086, i % 2 === 0 ? iron : soot, metal);
          for (const y of [0.45, 0.74, 1.38]) mote(x, y, 0.221, 0.035, gold);
          if (i % 2 !== 0) box(0.049, 0.52 + Math.cos(i) * 0.41, 0.014, x + 0.071, 0.692, 0.071, [239, 97, 44], { glow: 0.73 });
        }
      }
      if (id === 'iron') {
        for (const y of [0.45, 1.38]) box(R * 2, 0.086, 0.135, 0, y, 0.123, iron, metal);
        box(0.068, spring + 0.817, 0.084, 0, (spring + 0.817) / 2, 0.212, gold, metal);
        box(0.023, spring + 0.812, 0.034, 0, (spring + 0.812) / 2, 0.265, ward, { glow: 0.916 });
        add(new T.TorusGeometry(0.371, 0.044, 5, 12).translate(0, 1.064, 0.26), gold, metal);
        for (let i = 0; i < 8; i++) box(0.068, 0.061, 0.088, Math.sin(i * TAU / 8) * 0.375, 1.064 + Math.cos(i * TAU / 8) * 0.375, 0.28, ward, { glow: 0.82 }, 0.79);
        for (const s of sides) box(0.246, 0.047, 0.039, 0.09 * s, 1.064, 0.332, gold, metal, s * 0.72);
      }
      if (id === 'stone') {
        for (const s of sides) {
          brick(0.382 * s, 0.225, 0.137, 0.784, 1.414, 0.145, shade(base, 0.73));
          brick(0.316 * s, 1.645, 0.131, 0.625, 0.373, 0.146, shade(base, 0.79));
        }
        const x = -0.149, y = 1.103;
        for (let i = 0; i < 8; i++) {
          const a = i * TAU / 8 + 0.307 * sway(i, 61);
          const p = (r, k) => [x + Math.cos(a + k) * r, y + Math.sin(a + k) * r, 0.241];
          const len = 0.443 + odd(i, 483) * 0.318;
          const m = p(0.258, 0.309 * sway(i, 5)), n = p(0.393, 0.259 * sway(i, 7));
          stroke([p(0.084, 0), m, n, p(len, 0.241 * sway(i, 11))], t => 0.024 * (1 - 0.869 * t), back);
          if (i % 3 !== 0) stroke([m, p(0.457, 0.422 * sway(i, 14)), p(len * 0.916, 0.559 * sway(i, 15))], t => 0.014 * (1 - 0.99 * t), [62, 61, 53]);
        }
        add(rock(0.202, 0.199, 0.051, { rough: 0.29 }).translate(x, y, 0.22), joint);
        add(rock(0.138, 0.135, 0.04, { rough: 0.44 }).translate(x, y, 0.262), soot);
        for (let i = 0; i < 11; i++) mote(x + 0.169 * sway(i, 91), y + 0.141 * sway(i, 93), 0.293, 0.065 * odd(i, 8), shade(cap, 0.85));
      }
      if (id === 'iron') for (const s of sides) chain(0.778 * s, 1.48, 0.329, -0.656 * s, 0.627, 0.333, 15, 0.127);
      if (id === 'thorn') for (const s of sides) {
        if (side && side !== s) continue;
        for (let i = 0; i < 3; i++) {
          const v = 0.61 - i * 0.444;
          branch([[s * 0.752, 0.25 + i * 0.128, 0.181], [s * (v - 0.23), 0.756, 0.254], [s * (v - 0.77), 1.411, 0.25 + s * 0.03], [s * (v - 0.551), 1.645, 0.205], [s * (v - 0.371), 1.918, 0.071]], 0.083);
        }
      }
    }
    // The ward is made of slate. Only after enough seals break can the
    // leaves draw apart. While sealed, the player watches through the seam.
    function slate(s, lead) {
      for (let i = 0; i < 5; i++) {
        const x = 0.1 + i * 0.187;
        const h = spring + Math.sqrt(Math.max(0, R * R - x * x)) - 0.156;
        box(0.194, h, 0.238, s * (x + lead), 0.138 + h / 2, -0.035, worn([36, 60, 62], 0.279));
        if (i === 0) box(0.026, h, 0.127, s * (0.035 + lead), 0.138 + h / 2, 0.112, ward, { glow: 0.784 });
      }
      for (const [radius, thick, color, glow] of [[0.657, 0.036, gold, 0.115], [0.581, 0.011, ward, 0.636], [0.416, 0.031, cap, 0]]) {
        const ring = new T.TorusGeometry(radius, thick, 4, 14, Math.PI).rotateZ(-s * Math.PI * 0.5);
        add(ring.translate(s * (0.018 + lead), 1.234, 0.14), color, { glow });
      }
      for (let j = 0; j < 7; j++) {
        const a = 0.38 * j - 1.142;
        const x = lead + Math.cos(a) * 0.74;
        box(0.096, 0.072, 0.103, s * x, 1.234 + Math.sin(a) * 0.74, 0.146, j % 3 ? gold : ward, { glow: j % 3 ? 0.094 : 0.881 }, s * a);
      }
    }
    if (state === 'slab' || leaf) {
      if (stair) slate(leaf, 0.381);
      else slab(leaf);
      return keep.build({ shade: 0.78 });
    }

    // Raise the threshold just enough to see the light escaping under the door.
    box(2.44, 0.48, 1.46, 0, gone ? -0.296 : -0.08, -0.22, joint);
    if (!gone) brick(0, 0.085, -0.29, 2.34, 0.15, 1.4, cap);
    for (let i = 0; i < 3; i++) {
      const w = 1.43 + i * 0.12;
      const z = 0.465 + i * 0.172;
      const h = 0.239 - i * 0.039;
      brick(0, -0.21, z, w, h + 0.21, 0.24, cap);
      if (!gone && i === 0) box(w * 0.79, 0.016, 0.027, 0, h - 0.016, z + 0.119, ward, { glow: 0.85 });
    }
    // Darkness beyond the arch and a second, lower run of stones.
    box(1.817, 2.23, 0.153, 0, 0.782, -0.712, [11, 14, 18]);
    if (gone) {
      for (let i = 0; i < 6; i++) box(1.733, 0.044, 0.181, 0, 0.026, -0.587 + i * 0.164, [15, 17, 20]);
    }
    add(new T.CylinderGeometry(0.955, 0.955, 0.16, 16).rotateX(Math.PI / 2).translate(0, stair ? 1.66 : 1.446, -0.72), [11, 14, 18]);
    for (let i = -2; i <= 2; i++) for (let n = 0; n < 2; n++) brick(i * 0.436, -0.281, 0.998 + 0.382 * n, 0.435, 0.347 - 0.033 * n, 0.384, shade(base, 1.042));
    if (!gone) for (let i = 0; i < 4; i++) brick(0, 0.197 + i * 0.046, -0.29 - i * 0.125, 1.46, 0.056, 0.147, shade(base, 0.46 - i * 0.085));
    // Archstones set deep into the jambs.
    // Narrow courses of stone fading down out of sight.
    if (gone) {
      for (let i = 0; i < 7; i++) {
        const t = i / 7;
        const tone = shade(base, 0.91 * (1 - t) ** 1.48);
        box(1.48 - t * 0.35, 0.112, 0.123, 0, 0.199 - i * 0.018, 0.33 - i * 0.111, tone);
        box(1.41 - t * 0.34, 0.013, 0.028, 0, 0.254 - i * 0.018, 0.39 - i * 0.111, shade(tone, 1.28));
      }
    }
    for (const s of sides) {
      box(0.5, spring + 0.28, 0.92, s * (R + 0.231), spring / 2 - 0.12, -0.249, joint);
      for (let i = 0; i < 6; i++) brick(s * (R + 0.23), -0.11 + i * (spring + 0.11) / 6, -0.21, 0.48, (spring + 0.11) / 6 - 0.003, 1.055, base);
      for (const [y, w, h] of [[-0.05, 0.69, 0.32], [0.257, 0.59, 0.106], [spring - 0.136, 0.59, 0.107], [spring - 0.046, 0.67, 0.12]]) brick(s * (R + 0.222), y, -0.174, w, h, 1.19, cap);
      box(0.047, 0.921, 0.022, s * (R + 0.233), 0.845, 0.346, gold, metal);
      box(0.123, 0.12, 0.038, s * (R + 0.233), 0.842, 0.383, gold, metal, 0.785);
      box(0.066, 0.066, 0.042, s * (R + 0.233), 0.842, 0.411, gone ? joint : ward, { glow: gone ? 0 : 0.76 }, 0.785);
    }
    function arc(start, end, inset, depth, radius, wide, count, color, opt) {
      for (let i = 0; i < count; i++) {
        const a = start + (end - start) * i / count;
        const b = start + (end - start) * (i + 1) / count;
        const g = block(radius, radius + wide, a + 0.003, b - 0.003, -depth, 0).rotateX(Math.PI / 2).rotateZ(Math.PI).translate(0, spring, inset);
        // The top of a ring block faces out of the arch.
        add(g, worn(color), opt);
      }
    }
    const arch = (z, d, r, w, n, c, opt = {}) => arc(-Math.PI / 2, Math.PI / 2, z, d, r, w, n, c, opt);
    arch(0.342, 1.123, R, 0.36, 13, base);
    arch(0.425, 0.119, R - 0.013, 0.081, 15, cap);
    arch(0.39, 0.164, R + 0.298, 0.107, 17, cap);
    arch(0.431, 0.035, R + 0.24, 0.029, 15, gone ? joint : gold, metal);
    if (!gone) arch(0.436, 0.032, R + 0.055, 0.017, 13, ward, { glow: 0.39 });
    if (stair) {
      for (const [i, mark] of Object.keys(marks).entries()) {
        seal(mark, (i - 1) * 0.628, spring + 1.08 - Math.abs(i - 1) * 0.164, 0.496, 0.254, cracked.includes(mark));
      }
    } else seal(id, 0, spring + R + 0.18, 0.548, 0.306, gone);
    if (!gone && !stair && !separate) slab(0);
    for (const s of sides) {
      // Fallen walls frame the door without filling the two approach hexes.
      for (let i = 0; i < 3; i++) {
        for (let j = 0; j < 2 + (s > 0 ? 0 : 1) - i * 0.53; j++) brick(s * (1.37 + i * 0.391), j * 0.192 - 0.11, -0.539 + i * 0.402, 0.641, 0.195, 0.441, shade(base, 0.839), s * 0.593);
      }
      for (let i = 0; i < 27; i++) {
        const x = 1.283 + odd(i, s + 12) * 0.828, z = sway(i, s + 62) * 0.92;
        const r = 0.037 + 0.114 * odd(i, 2 + s);
        add(rock(r * 1.371, r * 0.78, r, { seed: seed++, detail: 0 }).translate(s * x, 0.029, z), worn(base, 0.3));
      }
    }
    if (id === 'stone') {
      // A collar of chipped ashlar, almost a whole drum on one side.
      const drum = (x, z, r, rows, ragged) => {
        for (let n = 0; n < rows; n++) {
          const t = n / rows;
          const flared = n === 0 || n === rows - 2 || n === 3;
          const radius = r * (flared ? 1.08 : 1 - 0.09 * t);
          for (let j = 0; j < 12; j++) {
            const a = (j + 0.5 * (n % 2)) * Math.PI / 6;
            if (n === rows - 1 && j % 2) continue;
            if (n >= rows - 4 && ragged && Math.cos(a - 0.26) > 0.36) continue;
            if (t > 0.48 && t < 0.825 && !flared && (j === 0 || j === 9)) continue;
            add(block(radius * 0.62, radius + 0.019 * sway(j, n), a + 0.006, a + Math.PI / 6 - 0.006, n * 0.221 - 0.16, (n + 1) * 0.221 - 0.168, x, z), worn(flared ? cap : base));
          }
        }
        add(new T.CylinderGeometry(r * 0.68, r * 0.7, (rows - 3) * 0.221, 12).translate(x, (rows - 3) * 0.11 - 0.14, z), joint);
      };
      drum(-1.37, -0.729, 0.669, 13, true);
      drum(1.37, -0.671, 0.644, 9, true);
      for (const s of sides) {
        brick(s * 1.36, 0.29, 0.051, 0.352, 1.09, 0.629, shade(base, 0.93));
        brick(s * 1.36, 1.32, 0.051, 0.42, 0.15, 0.744, cap);
        brick(s * 1.54, 0.124, 0.21, 0.234, 0.555, 0.673);
        brick(s * 1.54, 0.66, 0.21, 0.255, 0.106, 0.709, cap);
      }
      for (let i = -2; i < 3; i++) {
        const k = odd(i, 5);
        brick(i * 0.341, 1.48, -1.153, 0.354, 1.07 + 0.13 * k, 0.624);
        if (i !== 1) brick(i * 0.345, 2.54, -0.66, 0.325, 0.14 + 0.365 * k, 0.578);
      }
      for (let i = 0; i < 28; i++) {
        const x = sway(i, 17) * 1.27;
        const a = Math.asin(x / 1.27);
        const y = spring + Math.cos(a) * (R + 0.36);
        const l = 0.066 + 0.143 * odd(i, 58);
        add(rock(l, l * 0.44, l * 0.64, { seed: seed++, detail: 1 }).translate(x, y, 0.196 + 0.21 * sway(i, 16)), worn([92, 114, 53], 0.28));
      }
      for (const side of sides) for (let i = 0; i < 5; i++) {
        const x = side * (1.2 + odd(i, 9) * 0.178);
        const height = 1.54 - i * 0.116;
        stroke([[x, 1.585, 0.21], [x - 0.031, 1.49, 0.38], [x + 0.026, height - 0.17, 0.376], [x + 0.061, height - 0.31, 0.398]], t => 0.033 * (1 - t), [86, 112, 53]);
      }
    }
    if (id === 'thorn') {
      // The crown is awake even in winter. Cut back only the woven door.
      for (const s of sides) {
        const x = s * 1.355;
        branch([[1.79 * s, -0.16, 0.34], [x, 0.51, 0.073], [x - 0.174 * s, 1.376, 0.244], [x + 0.18 * s, 2.08, -0.321], [1.106 * s, 2.641, -0.458], [0.481 * s, 2.934, -0.492], [0.27 * s, 3.228, -0.448]], 0.236);
        branch([[1.511 * s, 1.912, -0.24], [1.954 * s, 2.33, -0.166], [2.071 * s, 2.657, -0.262], [1.978 * s, 3.019, -0.364]], 0.138);
        branch([[1.568 * s, 1.51, -0.28], [1.989 * s, 1.689, -0.35], [2.31 * s, 1.979, -0.27], [2.56 * s, 2.019, -0.286]], 0.104);
        branch([[1.342 * s, 2.49, -0.359], [1.315 * s, 2.847, -0.273], [1.46 * s, 3.287, -0.17]], 0.093, 0);
        branch([[1.466 * s, 0.683, 0.159], [1.756 * s, 0.174, 0.424], [1.87 * s, 0.022, 0.82], [2.48 * s, 0.042, 1.045]], 0.138);
        branch([[1.3 * s, 0.144, 0.421], [1.116 * s, 0.718, 0.443], [1.334 * s, 1.181, 0.376], [1.127 * s, 1.77, 0.399], [0.75 * s, 2.18, 0.428], [0.42 * s, 2.119, 0.477]], 0.106);
        branch([[1.24 * s, 1.45, 0.46], [1.406 * s, 1.93, 0.136], [1.247 * s, 2.31, 0.031], [0.627 * s, 2.551, 0.091], [0.467 * s, 2.872, 0.115]], 0.078);
      }
    }
    if (id === 'iron') {
      const fire = gone ? [51, 36, 35] : [255, 97, 34];
      const coal = { glow: gone ? 0 : 0.91 };
      for (const s of sides) {
        const x = 1.455 * s;
        const high = s < 0 ? 2.49 : 2.855;
        const z = -0.654;
        brick(x, -0.158, z, 0.833, high + 0.158, 0.89, shade(base, 0.769));
        brick(x, 0.079, z, 0.93, 0.294, 1.03, cap);
        for (let i = 0; i < 4; i++) brick(x, 0.475 + i * (high - 0.375) / 4, z, 0.864, 0.118, 0.971, base);
        for (const edge of sides) box(0.071, high, 0.11, x + edge * 0.343, high * 0.5, z + 0.446, soot, metal);
        for (let i = -1; i <= 1; i++) {
          box(0.099, 0.611, 0.069, x + i * 0.183, high - 0.76, z + 0.494, soot, metal);
          box(0.058, 0.528, 0.034, x + i * 0.183, high - 0.777, z + 0.543, fire, coal);
        }
        for (const [l, w, c] of [[-0.22, 0.9, iron], [-0.08, 0.946, base], [0.041, 0.84, soot], [0.134, 0.811, gold]]) brick(x, high + l, z, w, 0.107, w, c);
        box(0.793, 0.027, 0.713, x, high + 0.236, z, fire, coal);
        for (let i = -1; i <= 1; i++) {
          box(0.113, 0.423, 0.709, x + i * 0.261, high + 0.349, z, iron, metal);
          box(0.071, 0.154, 0.667, x + i * 0.261, high + 0.524, z, base, metal);
        }
        for (const f of [1, -1]) box(0.812, 0.328, 0.069, x, high + 0.343, z + 0.364 * f, iron, metal);
        chain(x, high - 0.31, z + 0.535, 1.174 * s, 1.262, 0.362, 13, 0.143);
        chain(x + 0.132 * s, high - 0.145, z + 0.239, 2.04 * s, 0.322, 0.037, 21, 0.297);
        if (!gone) keep.lamp(x, high - 0.82, 0.136, fire, 1.403, 0.642);
        for (let i = 0; i < 4; i++) {
          const a = (0.513 + i * 0.316) * s;
          box(0.111, 0.232, 0.139, Math.sin(a) * (R + 0.188), spring + Math.cos(a) * (R + 0.188), 0.416, iron, metal, -a);
          mote(Math.sin(a) * (R + 0.188), spring + Math.cos(a) * (R + 0.188), 0.496, 0.038, gold);
        }
        chain(s * 0.942, 1.581, 0.373, s * 0.927, 0.457, 0.424, 10, 0.041);
      }
    }
    if (stair) {
      // The mountain has been cut away to make a landing. Two tapered pillars survive.
      for (const s of sides) {
        for (let i = 0; i < 14; i++) {
          const x = s * (1.24 + i * 0.086 + odd(i, 2) * 0.36);
          const z = -1.075 + sway(i, 53) * 0.773;
          const h = (1.55 + 1.334 * odd(i, s * 19)) * (1 - i * 0.047);
          add(put(stone(0.829, h, 0.913, { seed: seed++, slope: 0.382, rough: 0.216, up: 4, top: 0.306 }), { x, y: -0.22, z, rz: -s * 0.107 }), worn([78, 70, 69], 0.32));
        }
        const x = s * 1.414;
        const h = s === 1 ? 2.519 : 3.067;
        const g = stone(0.619, h, 0.776, { seed: seed++, up: 4, rough: 0.045, worn: 0.199, top: 0.742, slope: s * 0.19 });
        add(put(g, { x, z: -0.03 }), worn(base));
        for (const [level, w] of [[0.085, 0.815], [0.315, 0.743], [h - 0.503, 0.648], [h - 0.245, 0.62]]) brick(x, level, -0.046, w, 0.148, w + 0.223, cap);
        box(0.116, h - 1.096, 0.059, x, h / 2 - 0.011, 0.317, soot);
        box(0.034, h - 1.204, 0.047, x, h / 2, 0.362, gone ? joint : ward, { glow: gone ? 0 : 0.718 });
        box(0.088, 0.129, 0.132, x, h - 0.834, 0.37, gold, metal, 0.785);
        if (!gone) for (let j = 0; j < 3; j++) {
          const y = h + 0.216 + j * 0.176;
          const a = x + sway(j, s) * 0.252;
          add(new T.OctahedronGeometry(0.112 - j * 0.018).scale(0.933, 1.618, 0.931).rotateZ(s * j * 0.263).translate(a, y, -0.027), worn(j === 1 ? cap : base));
          mote(a, y, 0.037, 0.041, ward, 0.83);
        }
      }
      if (!gone) {
        const open = state === 'ajar' || separate;
        if (!separate) for (const s of sides) slate(s, open ? 0.381 : 0);
        if (!open) for (let i = 0; i < 3; i++) {
          box(0.403 - i * 0.094, 0.041, 0.058, 0, 1.123 + i * 0.104, 0.239, ward, { glow: 0.899 });
        }
        else for (let i = 0; i < 7; i++) {
          box(0.79, 0.071, 0.147, 0, 0.282 - i * 0.012, 0.381 - i * 0.149, shade([104, 162, 169], 1 - i * 0.145));
          box(0.79, 0.017, 0.022, 0, 0.317 - i * 0.012, 0.434 - i * 0.149, shade(ward, 1 - i * 0.117), { glow: 0.379 - i * 0.056 });
        }
      }
      if (gone) {
        // The hammer left on the landing.
        box(0.081, 0.068, 0.895, 0.345, 0.329, 0.539, [121, 93, 76], {}, 0, 0.982);
        box(0.481, 0.275, 0.287, 0.714, 0.341, 0.785, iron, metal, -0.098, 1.017);
        for (const i of sides) box(0.046, 0.29, 0.301, 0.714 + i * 0.086, 0.341, 0.785 - i * 0.142, gold, metal, -0.089, 1.017);
      }
    }
    return keep.build({ shade: 0.78 });
  }

  function hall() {
    if (stair) {
      // A tongue of stone over a void. The stair goes down as it recedes.
      for (let i = 0; i < 21; i++) {
        const z = 4.74 - i * 0.494;
        const y = i <= 5 ? 1.08 : i <= 11 ? 1.08 - (i - 5) * 0.16 : i < 16 ? 0.12 : 0.12 - (i - 15) * 0.241;
        const r = i < 6 ? 1.936 : i < 12 ? 1.35 : i < 16 ? 2.11 : 1.17;
        for (const s of sides) {
          brick(s * r * 0.5, y - 0.39, z, r, 0.39, 0.514, shade(base, i < 16 ? 1.064 : 0.689));
          brick((r - 0.09) * s, y - 0.127, z, 0.191, 0.166, 0.532, shade(cap, 0.894));
          box(0.039, 0.028, 0.502, (r - 0.224) * s, y + 0.017, z, ward, { glow: 0.361 });
        }
        if (i > 5 && i < 12) box(r * 1.48, 0.019, 0.072, 0, y + 0.012, z + 0.203, ward, { glow: 0.352 });
        box(r * 1.96, 1.87, 0.521, 0, y - 1.317, z, joint);
        if (i === 3) for (const [j, key] of Object.keys(marks).entries()) {
          const x = 1.063 * (j - 1);
          const whole = !cracked.includes(key);
          const color = whole ? marks[key] : [63, 67, 68];
          add(new T.TorusGeometry(0.358, 0.031, 5, 8).rotateX(-Math.PI / 2).translate(x, y + 0.047, z + 0.181), color, { glow: whole ? 0.617 : 0 });
          add(sealMark(key).scale(0.392, 0.392, 0.084).rotateX(-Math.PI / 2).translate(x, y + 0.041, z + 0.181), color, { glow: whole ? 0.831 : 0 });
        }
      }
      for (const s of sides) {
        for (let i = 0; i < 7; i++) {
          const z = 4.319 - i * 1.625;
          const x = s * (3.574 + sway(i, s * 9) * 0.513);
          const h = s < 0 && z > -0.42 ? -0.717 + odd(i, s * 53) * 1.267 : 1.084 + odd(i, s * 53) * 3.197;
          const c = shade(base, 0.47);
          add(put(stone(1.452, h + 4, 1.34, { up: 7, top: 0.64, slope: 1.38 * sway(i, 5), worn: 0.251, seed: seed++ }), { x, y: -4, z }), worn(c));
          if (i % 2 === 0 && h > 1) for (let j = 0; j < 3; j++) {
            const y = h + 0.35 + odd(i + j, s) * 0.307;
            add(new T.OctahedronGeometry(0.146).scale(0.921, 1.561, 0.852).translate(x + 0.43 * sway(i, 3 + j), y, z + 0.35 * sway(j, i)), worn(base));
          }
        }
        for (let i = 0; i < 11; i++) {
          const t = odd(i, s + 72), a = TAU * odd(i, s);
          const x = s * (4.923 + t * 3.61), z = 5 * sway(i, s * 3);
          const g = rock(0.78, 2.77, 0.932, { seed: seed++, detail: 1 });
          add(put(g, { x, z, y: -2.854 + 2 * sway(i, s * 4), ry: a }), worn([41, 51, 63]));
        }
        const z = -2.702;
        const x = s * 1.702;
        const h = s > 0 ? 3.464 : 2.721;
        add(put(stone(0.74, h, 0.714, { seed: seed++, slope: s * 0.408, worn: 0.15, top: 0.81, rough: 0.059 }), { x, z }), worn(base));
        for (const y of [0.13, 0.418, h - 0.462]) brick(x, y, z, 0.862, 0.202, 0.851, cap);
        box(0.056, h - 1, 0.058, x, h / 2, z + 0.411, ward, { glow: 0.888 });
        for (let i = 0; i < 169; i++) {
          const x = s * (1.716 + odd(i, 63) * 5.28), z = sway(i, 47) * 6.11;
          mote(x, 1.76 + sway(i, 19) * 4.32, z, 0.003 + 0.028 * odd(i, 36), ward, 0.73);
        }
        keep.lamp(x, 2.991, z, ward, 3.23, 1.198);
        for (const step of [0, 1, 2]) {
          const x = 1.364 * s, z = 1.623 - step * 0.942;
          brick(x, 0.658 - 0.319 * step, z, 0.252, 0.452, 0.232);
          box(0.173, 0.069, 0.162, x, 1.121 - 0.319 * step, z, ward, { glow: 0.924 });
        }
      }
      for (const [i, m] of Object.keys(marks).entries()) seal(m, 1.78, 2.66 - i * 0.764, -2.197, 0.29, cracked.includes(m));
      return keep.build();
    }
    // A raised apse over the ordinary ruin floor, still within sight of the door.
    const rear = -1.503;
    for (const [r, y, h, col] of [[2.016, -0.127, 0.231, joint], [1.866, 0.052, 0.139, base], [1.662, 0.159, 0.162, cap]]) {
      add(new T.CylinderGeometry(r, r + 0.064, h, 12).translate(0, y + h / 2, rear), worn(col));
    }
    for (let i = 0; i < 24; i++) {
      const a = TAU * i / 24;
      add(block(1.292, 1.48, a + 0.009, a + 0.245, 0.301, 0.346, 0, rear), worn(i % 3 === 0 ? gold : base), { glow: i % 3 === 0 ? 0.36 : 0.069 });
      if (i % 3 === 0) mote(Math.sin(a + 0.1247) * 1.391, 0.361, rear + Math.cos(a + 0.1247) * 1.391, 0.042, ward, 0.811);
    }
    for (const s of sides) {
      const x = s * 1.3;
      for (let i = 0; i < 7; i++) brick(x, 0.285 * i, -3.065, 0.493, 0.307, 0.65, base);
      for (const level of [0, 0.264, 1.893]) brick(x, level, -3.071, 0.647, 0.194, 0.759, cap);
      box(0.136, 1.41, 0.113, x, 1.25, -2.736, joint);
      box(0.041, 1.296, 0.047, x, 1.249, -2.668, ward, { glow: 0.679 });
      box(0.131, 0.146, 0.068, x, 1.208, -2.632, gold, metal, 0.787);
      for (const [i, z] of [1.301, 2.49, 3.51].entries()) {
        const x = s * 0.89;
        box(0.036, 0.018, 1.086, x, 0.018, z, gold, { glow: 0.07 });
        box(0.121, 0.023, 0.111, x, 0.022, z - 0.526, ward, { glow: 0.366 }, 0, 0.785);
      }
    }
    // Retain the silhouette and mark from the outside, looking back over the keeper.
    for (let i = 0; i < 15; i++) {
      const a = -Math.PI / 2 + Math.PI * i / 15;
      const b = a + Math.PI / 15;
      const g = block(1.126, 1.56, a + 0.005, b - 0.005, -0.511, 0).rotateX(Math.PI / 2).rotateZ(Math.PI).translate(0, 1.996, -2.734);
      add(g, worn(base));
    }
    seal(id, 0, 3.259, -2.614, 0.34);
    box(2.346, 2.1, 0.106, 0, 1.014, -3.411, soot);
    add(new T.CylinderGeometry(1.137, 1.115, 0.13, 18).rotateX(Math.PI / 2).translate(0, 1.992, -3.442), soot);
    keep.lamp(0, 1.792, -2.91, ward, 2.51, 0.713);
    for (let i = 0; i < 42; i++) {
      const x = 4.4 * sway(i, 71);
      const z = 3.662 * sway(i, 93);
      mote(x, 0.138 + odd(i, 211) * 2.907, z, 0.012 + 0.014 * odd(i, 54), ward, 0.39);
    }
    // A seal on the flagstone where the decision is made.
    const spot = 1.209;
    for (const [r, w, c] of [[0.624, 0.031, gold], [0.559, 0.014, ward]]) add(new T.TorusGeometry(r, w, 4, 12).rotateX(-Math.PI / 2).translate(0, 0.038, spot), c, { glow: 0.389 });
    add(sealMark(id).scale(0.616, 0.616, 0.11).rotateX(-Math.PI / 2).translate(0, 0.033, spot), ward, { glow: 0.58 });
    function chain(x, y, z, X, Y, Z, n, sag) {
      for (let i = 0; i <= n; i++) {
        const t = i / n, k = t * (1 - t) * 4;
        const ring = new T.TorusGeometry(0.077, 0.022, 5, 8).scale(0.749, 1.322, 1);
        ring.rotateY(i % 2 ? 1.197 : 0.392).rotateZ(Math.atan2(x - X, Y - y + (8 * t - 4) * sag));
        add(ring.translate(x + (X - x) * t, y + (Y - y) * t - k * sag, z + (Z - z) * t), worn([138, 113, 76]), metal);
      }
    }
    if (id === 'stone') {
      // A siege ram, still hanging by the counterweight. The floor shows where it struck.
      const wood = [99, 65, 42];
      const x = -2.07, z = 1.39;
      for (const s of sides) {
        const p = x + s * 0.562;
        for (const j of sides) {
          const q = z + 0.982 * j;
          box(0.172, 1.842, 0.181, p, 0.905, q, worn(wood));
          for (const v of [0.401, 1.36, 1.631]) box(0.208, 0.089, 0.217, p, v, q, iron, metal);
        }
        box(0.17, 0.167, 2.657, p, 1.763, z, worn(wood));
      }
      for (const s of sides) {
        const q = z + 0.982 * s;
        box(1.54, 0.228, 0.211, x, 1.923, q, worn(wood));
        for (const k of sides) chain(x + k * 0.278, 0.835, q, x + k * 0.168, 1.817, q, 8, 0.098);
      }
      add(new T.CylinderGeometry(0.253, 0.264, 3.288, 11).rotateX(Math.PI / 2).translate(x, 0.751, z - 0.271), worn(wood));
      for (const p of [-1.778, -1.391, -0.856, 0.241, 0.799, 1.269]) {
        add(new T.CylinderGeometry(0.283, 0.282, 0.126, 10).rotateX(Math.PI / 2).translate(x, 0.751, z + p), worn([97, 99, 99]), metal);
        for (let j = 0; j < 8; j++) mote(x + 0.287 * Math.cos(j * TAU / 8), 0.751 + 0.287 * Math.sin(j * TAU / 8), z + p, 0.041, gold);
      }
      add(new T.CylinderGeometry(0.237, 0.319, 0.342, 8).rotateX(-Math.PI / 2).translate(x, 0.751, z - 1.914), [89, 91, 89], metal);
      for (let i = 0; i < 38; i++) {
        const r = 0.09 + 0.225 * odd(i, 93);
        const z = -2.531 + 1.427 * sway(i, 85);
        const x = 3.349 * sway(i, 68) + 0.757 * Math.sign(sway(i, 68));
        add(rock(r, 0.79 * r, r, { seed: seed++, detail: 0 }).translate(x, 0.074, z), worn(base, 0.312));
      }
      for (let i = 0; i < 9; i++) {
        const a = TAU * i / 9;
        const p = (r, b, y) => [Math.sin(a + b) * r, y, rear + Math.cos(a + b) * r];
        stroke([p(0.22, 0.1, 0.332), p(0.767, 0.273 * sway(i, 31), 0.332), p(1.122, 0.062, 0.332), p(1.33, 0.106, 0.322)], t => 0.038 * (1 - 0.878 * t), [55, 51, 43]);
      }
      for (const s of sides) {
        for (let i = 0; i < 3; i++) brick(2.418 * s, 0.192 * i, -3.42, 1.13, 0.21, 0.851);
        add(put(stone(0.99, 2.689, 0.73, { worn: 0.21, rough: 0.043, seed: seed++, slope: s * 0.408 }), { x: 2.712 * s, z: -3.673 }), worn(base));
      }
    }
    if (id === 'iron') {
      // Mounts for the ranks of mail. Vents in the forge, and a flue carried by chains.
      for (const s of sides) {
        for (let i = 0; i < 3; i++) {
          const x = s * 4.221, z = i * 1.336 - 1.481;
          add(new T.CylinderGeometry(0.461, 0.551, 0.124, 8).translate(x, 0.063, z), worn([97, 84, 73]));
          add(new T.TorusGeometry(0.406, 0.026, 5, 8).rotateX(Math.PI / 2).translate(x, 0.131, z), gold, metal);
        }
        chain(s * 1.329, 2.318, -2.669, s * 4.341, 1.913, -2.569, 25, 1.078);
        chain(s * 1.319, 2.487, -2.691, s * 2.967, 2.42, -3.562, 16, 0.674);
        brick(2.933 * s, -0.114, -3.518, 0.744, 2.586, 0.857, shade(base, 0.77));
        for (let i = -1; i <= 1; i++) box(0.08, 0.737, 0.054, 2.933 * s + i * 0.147, 1.716, -3.047, [253, 82, 23], { glow: 0.952 });
        for (const y of [0.374, 1.147, 2.164, 2.465]) brick(2.933 * s, y, -3.522, 0.917, 0.147, 1.053, iron);
        for (let i = 0; i < 19; i++) mote(2.933 * s + 0.313 * sway(i, s), 2.559 + odd(i, s + 7) * 0.718, -3.173 + 0.19 * sway(i, 23), 0.018 * odd(i, 9), [255, 126, 48], 0.937);
      }
      for (let i = -5; i <= 5; i++) {
        const x = i * 0.2;
        const h = 2.018 + Math.sqrt(1.276 - x * x);
        const high = 1.06 + odd(i, 38) * 1.089;
        box(0.166, h, 0.246, x, h / 2, -3.137, soot);
        box(0.083, high, 0.135, x, high / 2, -2.983, [255, 96, 37], { glow: 0.713 });
        for (let j = 0; j < 6; j++) mote(x + 0.076 * sway(j, i), high + odd(i, j) * 0.787, -2.934, 0.026 * odd(j, i), marks.iron, 0.807);
      }
      keep.lamp(0, 1.762, -2.168, marks.iron, 3.713, 1.551);
    }
    if (id === 'thorn') {
      const branch = (points, r, vital = false) => {
        const line = new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p)));
        stroke(points, t => r * (1 - 0.943 * t), worn([90, 69, 53], 0.24));
        for (let i = 0; i < 16; i++) {
          const t = 0.06 + 0.058 * i, at = line.getPoint(t), dir = new T.Vector3(sway(i, seed), 0.37 + odd(seed, i), sway(i, seed + 37)).normalize();
          const point = at.clone().addScaledVector(dir, r * (1 - t) + 0.24);
          stroke([at.toArray(), point.toArray()], t => 0.065 * (1 - 0.983 * t), [127, 112, 72]);
          if (i % 3 === 0) {
            for (let n = 0; n < 4; n++) add(rock(0.148, 0.06, 0.101, { detail: 0, seed: seed++ }).rotateZ(sway(i, n) * 2.54).translate(point.x + sway(n, i) * 0.129, point.y + 0.065 * sway(i, n), point.z + 0.116 * sway(i, n)), worn([94, 128, 48], 0.329));
          }
          if (vital && i % 4 === 1) for (let n = 0; n < 3; n++) mote(point.x + 0.089 * sway(i, n), point.y + 0.06 * sway(n, i), point.z + 0.144, 0.058, [194, 36, 52], 0.476);
        }
      };
      for (const s of sides) {
        const b = (a, r, g) => branch(a.map(([x, y, z]) => [x * s, y, z]), r, g);
        b([[3.98, -0.345, -3.24], [3.76, 1.288, -3.001], [2.914, 2.272, -3.484], [1.51, 2.293, -3.121], [0.756, 2.902, -3.082], [0.116, 3.88, -3.438]], 0.364, true);
        b([[3.843, 1.18, -3.2], [4.717, 2.124, -2.861], [4.868, 2.42, -1.378], [4.737, 2.19, 0.711]], 0.263);
        b([[4.1, 0.197, -2.81], [3.479, 0.141, -1.87], [2.535, 0.179, -1.791], [1.955, 0.472, -1.516], [1.046, 0.409, -1.244], [0.3, 0.354, -1.219]], 0.247, true);
        b([[3.944, 0.136, -2.627], [3.08, 0.221, -0.729], [2.552, 0.167, 0.28], [2.76, 0.192, 1.43], [1.84, 0.109, 1.994], [1.113, 0.06, 1.708]], 0.22, true);
        b([[1.393, 0.327, -2.655], [1.014, 1.395, -2.813], [1.426, 2.352, -2.687], [0.713, 3.192, -2.612], [0.468, 3.829, -2.327]], 0.142);
        for (let i = 0; i < 7; i++) {
          const x = s * (1.419 + odd(i, s + 45) * 2.143);
          const h = 2.277 - drop(i, s);
          stroke([[x, 2.236, -2.952], [x + 0.07, h + 0.31, -2.728], [x, h, -2.67]], 0.021, [87, 103, 51]);
          mote(x, h - 0.062, -2.67, 0.056, [247, 81, 61], 0.823);
        }
      }
      function drop(i, s) { return 0.464 + 0.881 * odd(i, s + 62); }
      keep.lamp(1.211, 0.472, -1.203, marks.thorn, 3.813, 1.831);
    }
    return keep.build();
  }
}
