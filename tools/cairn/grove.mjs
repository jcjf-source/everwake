import {
  PI, TAU, sin, cos, hypot, range, pick, plus, minus, scale, mix, tint, vary, arc,
  M, piece, local, tri, rod, lump, chip,
} from './clay.mjs';
import { sites, riverX, riverWidth, ledge, at } from '../../src/render/cairn/plan.js';
import { ground, edge, rock, plot, road } from './ground.mjs';

const needles = [0x324a37, 0x395440, 0x2f4235, 0x374f3d, 0x425443];
const grass = [0x5d672d, 0x606e38, 0x797d3d, 0x566136, 0x899247, 0x9c9442];
const foot = (x, z) => [x, ground(x, z), z];

function pine(x, z, h, lean, width = 1) {
  local(foot(x, z), 0, () => {
    const core = t => [lean * t * t + .032 * sin(5 * t), t * h, .067 * sin(7 * t)];
    const foliage = pick(needles);
    for (let i = 0; i < 7; i++) {
      rod(core((i - .29) / 7), core((i + 1) / 7), (.041 - i * .005) * h, (.036 - i * .005) * h, vary(0x50311f, .29), M.y, 7);
    }
    const count = h > 2.3 ? 48 : 32;
    for (let i = 0; i < count; i++) {
      const t = .194 + i * .79 / count;
      const depth = 1 - t;
      const start = core(t);
      const turn = i * 2.399 + range(-.34, .34);
      const len = h * (.046 + .265 * depth) * width * range(.81, 1.18);
      const forward = [cos(turn), 0, sin(turn)], lateral = [-sin(turn), 0, cos(turn)];
      const p = (u, v, y) => plus(start, scale(plus(plus(scale(forward, u), scale(lateral, v)), [0, y, 0]), len));
      const branchColor = tint(vary(foliage, .15), .83 + t * .54);
      const pitch = (.72 - t) * .86;
      const end = p(.887, 0, -pitch * .54);
      if (i < 14) rod(start, end, .013 * h, .004, 0x412817, M.y, 4, false);
      const tip = p(1, 0, .12 - pitch * .6);
      const crown = p(.45, 0, .197 - pitch * .27);
      for (const side of [-1, 1]) {
        const mid = p(.44, side * .26, -.126 - pitch * .52);
        tri(start, crown, mid, vary(branchColor), M.needle);
        tri(mid, crown, tip, branchColor, M.needle);
        // The terminal fans fold down on both sides of the branch.
        const k = h > 2.15 ? 5 : 3;
        for (let j = 0; j < k; j++) {
          const u = (j + .26) / k;
          const a = p(u * .87, 0, .193 - pitch * u * .59);
          const b = p(u * .87 + .13, 0, .143 - pitch * u * .65);
          const spread = range(.21, .418) * side * (1 - .53 * u);
          const base = p(u * .879 + .21, spread * .63, .015 - pitch * u * .69);
          const q = p(u * .879 + .31, spread, -.119 - pitch * u * .66);
          const r = p(u * .879 + .39, spread * .556, -.024 - pitch * u * .63);
          const c = vary(branchColor, .19);
          tri(a, base, b, c, M.needle);
          tri(a, q, base, tint(c, .78), M.needle);
          tri(q, base, r, c, M.needle);
          tri(base, b, r, tint(c, 1.15), M.needle);
        }
      }
      tri(crown, tip, p(.775, 0, .207 - pitch * .39), tint(branchColor, 1.22), M.needle);
    }
    rod(core(.88), core(1.052), .032 * h, .003, tint(foliage, 1.42), M.needle, 6);
    for (let i = 0; i < 6; i++) rod(core(.075), arc([0, -.022, 0], range(.19, .44), i * 1.047), .024 * h, .011, 0x40281a, M.y, 4);
  });
}
function trees() {
  for (const p of [
    [-7.37, -1.31, 2.18, -.15], [-6.53, -.9, 2.72, .11], [-7.64, .18, 1.7, -.13], [-6.8, 1.11, .98, .09],
    [-6.12, -4.14, 2.28, -.18], [-5.35, -5.032, 3.17, .49, 1.18], [-4.26, -5.84, 3.53, .47, 1.25],
    [-3.28, -5.85, 2.86, .27], [-2.58, -5.44, 2.016, .19], [-1.72, -6.1, 2.36, .19],
    [-2.13, -3.86, 1.434, -.098], [-1.673, -3.77, .849, .02],
    [4.554, -4.91, 2.73, -.154], [5.31, -4.291, 1.654, .12], [5.799, -3.736, 2.39, .19],
    [6.862, -2.51, 1.97, -.11], [7.208, -1.973, 2.46, .091], [7.715, -.91, 1.74, .224],
    [7.717, .223, 1.28, .084], [4.178, -2.22, 1.442, .042], [3.857, -1.943, .941, .06],
  ]) pine(p[0], p[1], p[2] * (p[2] < 2.8 ? 1.19 : 1.025), p[3], p[4]);
}

function growing(x, z) {
  if (plot(x, z) || road(x, z) < .397 || hypot(x / 8.56, z / 7.04) > .969) return false;
  if (z > -2.15 && Math.abs(x - riverX(z)) < riverWidth(z) * 1.27) return false;
  for (const name of ['workbench', 'armoury', 'tent', 'gate']) {
    const p = sites[name], r = minus([x, 0, z], p.at);
    const u = r[0] * cos(p.yaw) - r[2] * sin(p.yaw), w = r[0] * sin(p.yaw) + r[2] * cos(p.yaw);
    if (Math.abs(u) < (name === 'tent' ? .93 : 1.32) && Math.abs(w) < (name === 'workbench' ? 1.4 : 1.13)) return false;
  }
  return true;
}
function tuft(p, w, h, c, n = 7) {
  const bottom = plus(p, [0, -.029, 0]);
  for (let i = 0; i < n; i++) {
    const a = i * 2.4 + range(-.65, .65);
    const r = range(.34, .994) * w;
    const tip = arc(p, r, a, h * range(.37, 1.12));
    const s = arc(mix(tip, bottom, .44), w * .184, a + PI * .5, h * .234);
    const b = arc(bottom, .039, a + 1.57);
    const col = vary(c, .18);
    tri(b, s, tip, col, M.leaf);
    tri(b, tip, arc(bottom, .028, a - PI / 2), tint(col, .7), M.leaf);
  }
}
function bloom(p, r, c) {
  const stem = plus(p, [range(-.037, .038), r * 2.66, range(-.041, .04)]);
  tri(p, stem, plus(p, [.018, 0, 0]), 0x6b6e2e, M.leaf);
  for (let j = 0; j < 5; j++) {
    const a = TAU * j / 5;
    tri(arc(stem, r, a - .482, .25 * r), stem, arc(stem, r, a + .54, .28 * r), c, M.leaf);
  }
  chip(stem, r * .36, r * .455, r * .41, 0xffb124, M.leaf);
}
function cover() {
  for (let j = 0; j < 542; j++) {
    const x = range(-8.5, 8.5), z = range(-6.6, 7.03);
    if (!growing(x, z)) continue;
    const p = foot(x, z), c = pick(grass);
    const r = range(.094, .339);
    if (j % 2 === 0) lump(p, r, .077, r * .81, tint(vary(c), .89), M.grass, 6, .296);
    for (let i = 0; i < 5; i++) {
      const a = x + range(-r, r), b = z + range(-r, r);
      if (growing(a, b)) tuft(foot(a, b), range(.06, .175), range(.059, .17), c, 4);
    }
    if (j % 3 === 0 && z > -2) {
      const color = pick([0xf6ecd6, 0xeee9d4, 0xfff7e3, 0xf8e8c5, 0xbba0dd]);
      for (let k = 0; k < 10; k++) {
        const x1 = x + range(-.416, .416), z1 = z + range(-.26, .26);
        if (growing(x1, z1)) bloom(foot(x1, z1), range(.029, .068), vary(color, .08));
      }
    }
  }
  // Moss at the break of the cliff, including roots hanging below the sod.
  for (let i = 0; i < 232; i++) {
    const a = TAU * i / 232, [x, z] = edge(a, range(.949, 1.021));
    if (z > 6.2 && Math.abs(x - riverX(ledge)) < .767) continue;
    const base = plus(foot(x, z), [0, .047, 0]), c = pick(grass);
    const r = range(.184, .378);
    lump(base, r, range(.048, .096), r * .7, vary(c), M.grass, 6);
    const lip = arc(base, r * .693, a);
    for (let j = 0; j < 7; j++) {
      const root = arc(lip, range(-.164, .164), a + 1.571);
      const l = range(.116, .534), s = range(.027, .074);
      tri(arc(root, s, a + 1.56), plus(root, [0, -l, 0]), arc(root, s, a - 1.56), vary(c, .21), M.leaf);
    }
    tuft(base, .173, .13, c, 6);
  }
  // Gravel catches the light along the tracks. The plots remain clear.
  for (let i = 0; i < 3200; i++) {
    const x = range(-8.36, 8.36), z = range(-6.44, 6.934);
    const d = road(x, z);
    if (hypot(x / 8.52, z / 7.02) > .979 || d < .085 || d > 1.17 || plot(x, z)) continue;
    const f = foot(x, z);
    const r = d < .582 ? range(.016, .059) : range(.037, .157);
    const c = d < .582 ? vary(0xb9a789, .25) : pick(rock);
    chip(plus(f, [0, .008, 0]), r, r * .669, r * .791, c, M.rock);
  }
  // Wildflowers and long sedge along the sides of the stream.
  for (let i = 0; i < 107; i++) {
    const z = range(-1.8, 6.64), x = riverX(z) + pick([1, -1]) * (riverWidth(z) + range(.329, .61));
    if (road(x, z) > .23 && !plot(x, z)) tuft(foot(x, z), .189, range(.16, .34), pick(grass), 7);
  }
}
function grove() {
  piece('trees', trees);
  piece('meadow', cover);
}

export { grove, tuft, bloom, grass };
