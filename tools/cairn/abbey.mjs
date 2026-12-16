import {
  PI, TAU, sin, cos, max, min, hypot, range, pick, step, cross, mix, tint, vary, arc,
  M, point, face, piece, local, tri, quad, cap, loft, box, beam, rod, lump, chip,
} from './clay.mjs';
import { sites, marks, at } from '../../src/render/cairn/plan.js';
import { rock, green } from './ground.mjs';
import { UPGRADE_IDS, maxLevel } from '../../src/data/upgrades.js';

const stone = [0x8f897a, 0x948e80, 0x878477, 0x9b9281, 0x857f73, 0x76746c];
const moss = [0x4d5527, 0x666a30, 0x818044];
const blocks = () => vary(pick(stone), .112);

/** A pair of intersecting arcs. Each voussoir narrows towards the
 * opening. A lighter bevel runs along the forward edge of each moulding. */
function arch(span, spring, r0, r1, front, depth, n, shade, damage = 0) {
  for (const sign of [-1, 1]) {
    const at = (t, dr, d) => {
      const r = span * 1.91 + dr;
      const a = t * Math.acos(.91 * span / r);
      return [sign * (r * cos(a) - .91 * span), spring + r * sin(a), d];
    };
    for (let i = 0; i < n; i++) {
      if (damage && (sign > 0 || i > n * .41)) continue;
      const a = (i + .011) / n, b = (i + .988) / n;
      const p = front + range(-.016, .016), q = front - depth;
      const bevel = min(.024, (r1 - r0) * .18);
      const cross = (h, k, t) => [at(a + t, r0 + k, h), at(a + t, r1 - k, h), at(b - t, r1 - k, h), at(b - t, r0 + k, h)];
      loft([cross(q, 0, 0), cross(p - bevel, 0, 0), cross(p, bevel, .0053)], tint(blocks(), shade));
    }
  }
}
function knot(height, w) {
  const turns = 5, n = turns * 5;
  for (const s of [-1, 1]) {
    const a = Array.from({ length: n + 1 }, (_, i) => [s * w * sin(PI * i / 5), height * i / n, .019 + .009 * s * cos(PI * i / 5)]);
    for (let i = 0; i < n; i++) beam(a[i], a[i + 1], .024, .034, vary(0xb7a98c, .067), M.rock);
  }
  for (let i = 0; i < turns; i++) chip([0, height * (i + .5) / turns, .008], w * .32, .057, .018, 0x988164);
}
function pier(side) {
  const x = 1.293 * side;
  box([x, 1.259, 0], .57, 2.67, .796, 0x595853, M.rock, .034);
  for (let i = 0; i < 7; i++) {
    const z = range(-.04, .024);
    box([x + .043 * side, .24 + i * .427, z], .646, .436, .872, blocks(), M.rock, .04);
    box([x + .292 * side, .204 + i * .412, z + .249], .169, .412, .764, blocks(), M.rock, .021);
  }
  for (let i = 0; i < 5; i++) {
    const w = 1.19 - .09 * i;
    box([x, .091 + i * .162, .106], w, .169, w, blocks(), M.rock, .025);
  }
  box([x, 1.59, .482], .494, 1.713, .166, blocks(), M.rock, .023);
  box([x, 1.59, .565], .304, 1.498, .022, 0x484438);
  local([x, .872, .576], 0, () => knot(1.43, .113));
  for (const q of [-1, 1]) {
    box([x + .191 * q, 1.586, .579], .066, 1.622, .065, 0xafa894, M.rock, .012);
    for (let j = 0; j < 3; j++) box([x, .725 + j * .04 + 1.596 * (q + 1) / 2, .517], .577, .04, .231, blocks());
  }
  box([x, 2.521, .412], .72, .165, .408, blocks(), M.rock, .031);
  box([x, 2.674, .429], .593, .149, .276, blocks(), M.rock, .024);
  for (let i = 0; i < 3; i++) box([x + (i - 1) * .213, 2.984, .032], .227, range(.22, .62), .73, blocks(), M.rock, .041);
  for (let i = 0; i < 5; i++) {
    const z = i * .136;
    const h = .823 - .102 * i;
    box([side * 1.65, h * .5, .26 + z], .266, h, .251, blocks(), M.rock, .025);
  }
  for (let j = 0; j < 11; j++) {
    const w = range(.1, .245);
    lump([x + range(-.4, .35), pick([.795, 2.595, 2.998]), range(.33, .57)], w, .086, w * .84, pick(moss), M.grass, 5, .29);
  }
}
function arcade() {
  for (const side of [-1, 1]) {
    const tall = side < 0;
    local([side * 1.57, -.21, -.126], side * .33, () => {
      for (let j = 0; j < 2; j++) {
        const x = side * (.521 + 1.026 * j);
        local([x, -.175 * j, 0], 0, () => {
          arch(.364, 1.109, 0, .186, .17, .363, 5, .95, j === 1 && !tall);
          if (j === 0 || tall) arch(.364, 1.109, -.046, .019, .203, .161, 5, 1.15);
          for (const s of [-1, 1]) {
            const h = j === 1 && !tall && s === 1 ? 3 : 5;
            for (let i = 0; i < h; i++) box([s * .459, i * .279 - .089, 0], .241, .276, .418, blocks(), M.rock, .021);
            box([s * .46, .06, .086], .368, .461, .446, blocks(), M.rock, .027);
            if (h === 5) box([s * .459, 1.088, 0], .286, .085, .502, blocks(), M.rock, .014);
          }
          for (let i = 0; i < 6; i++) lump([range(-.485, .49), range(-.07, .145), range(.07, .443)], .21, .241, .23, pick(rock), M.rock, 5);
          for (let i = 0; i < 5; i++) {
            const x = range(-.333, .335);
            const h = 1.974 - .917 * Math.abs(x);
            if (tall || !j) lump([x, h, .124], .139, .109, .134, pick(moss), M.grass, 5, .29);
          }
        });
      }
    });
  }
}
function gate() {
  local(sites.gate.at, sites.gate.yaw, () => {
    arcade();
    arch(.969, 1.629, -.09, .527, .322, .724, 9, .89);
    arch(.969, 1.629, -.218, -.079, .354, .22, 9, 1);
    arch(.969, 1.629, -.256, -.206, .373, .13, 9, 1.26);
    arch(.969, 1.629, .021, .246, .409, .205, 9, 1.13);
    arch(.969, 1.629, .291, .49, .462, .23, 9, 1);
    for (const s of [-1, 1]) {
      pier(s);
      for (let i = 0; i < 6; i++) {
        box([s * .877, (i + .5) * .273, .175], .215, .267, .47, blocks(), M.rock, .026);
        box([s * .778, (i + .5) * .273, .377], .11, .273, .122, 0xbcb09b, M.rock, .014);
      }
      for (let j = 0; j < 14; j++) {
        const t = range(.1, 1.038);
        const pt = [s * (2.355 * cos(t) - .869), 1.61 + 2.36 * sin(t), range(-.087, .423)];
        lump(pt, .144, .087, .133, pick(moss), M.grass, 5);
      }
    }
    // The faceted boss above the passage is part of the masonry.
    chip([0, 3.419, .475], .16, .323, .124, 0xbaab8c);
    chip([0, 3.419, .578], .072, .156, .064, 0x564634, M.metal);
  });
}

// Signed distances are sampled directly into the stone face, including
// the two lips of each V-cut. Only the bottoms of the cuts carry light.
function groove(id, x, y) {
  const diamond = (x, y) => Math.abs(x) + .61 * Math.abs(y);
  const ring = (r) => Math.abs(hypot(x, y) - r);
  if (id === 'warden') {
    const r = hypot(x, y), a = Math.atan2(x, y);
    const spoke = Math.abs(sin(a * 6)) * .026;
    const star = max(spoke, .111 - r, r - .139 - .03 * cos(4 * a));
    return min(ring(.089), star, Math.abs(x) + max(0, Math.abs(y) - .078));
  }
  if (id === 'home') return min(Math.abs(diamond(x, y) - .127), Math.abs(diamond(x, y) - .074), diamond(x, y));
  if (id === 'guard') return min(max(Math.abs(x), Math.abs(y) - .19), max(Math.abs(y + .058), Math.abs(x) - .124), Math.abs(diamond(x, y - .058) - .077));
  const n = Number(id.slice(-1));
  let d = ring(.128);
  for (let i = 0; i < n; i++) d = min(d, max(Math.abs(x - .064 * (i - (n - 1) * .5)), Math.abs(y) - .072));
  return d;
}
function monolith(id, [x, y, z, height, yaw]) {
  const stone = id === 'warden';
  const w = stone ? .251 : .218;
  const N = stone ? 67 : height > 1.6 ? 63 : 35, K = stone ? 87 : height > 1.6 ? 85 : 45;
  const col = stone ? 0x9e9887 : 0x8d8777;
  local([x, y - .036, z], yaw, () => {
    const rows = [], l = [], r = [];
    for (let j = 0; j <= K; j++) {
      const t = j / K;
      const low = stone ? .241 : .295, high = .801;
      const v = low + (high - low) * t;
      const row = [];
      for (let i = 0; i <= N; i++) {
        const u = (i / N - .5) * (.363 - .085 * (v - .52) + .009 * sin(v * 17));
        const distance = groove(id, u, v - .548);
        const f = 1 - step(.0015, .017, distance);
        const rough = .004 * sin(25 * u + 11 * v) * cos(19 * v - 12 * u) + .002 * sin(34 * v + 23 * u);
        const p = [u, v, .142 - .039 * v + rough - .021 * f];
        row.push(point(p, col, M.rock, Math.round(255 * f)));
        if (i === 0) l.push(p);
        if (i === N) r.push(p);
      }
      if (j > 0) for (let i = 0; i < N; i++) {
        const prev = rows[j - 1];
        face(prev[i], prev[i + 1], row[i + 1]);
        face(prev[i], row[i + 1], row[i]);
      }
      rows.push(row);
    }
    const sides = [];
    for (const [i, key] of [0, .09, stone ? .241 : .295, .565, .801, .936, 1.018].entries()) {
      const f = [1.26, 1.131, 1.065, 1.034, .963, .643, .211][i], k = key > .86 ? -.046 : 0;
      const span = w * f;
      const edge = s => [k + span * s + range(-.017, .02), key + range(-.055, .05), .055 + range(-.063, .024)];
      const slab = [edge(-1), [-.084 - span * .58, key, -.09], [k - .06, key + .041, -.151 * f], [k + span * .83, key - .028, -.106 * f], edge(1)];
      if (i > 0) for (let j = 0; j < 4; j++) {
        const a = sides.at(-1);
        quad(a[j], slab[j], slab[j + 1], a[j + 1], vary(col, .11));
      }
      sides.push(slab);
    }
    cap(sides.at(-1), col, M.rock);
    // Close both side chamfers with triangles matching the displaced edge.
    for (const [edge, k] of [[l, 0], [r, 4]]) {
      for (let j = 0; j < K; j++) {
        const a = j < K / 2 ? 2 : 3;
        tri(edge[j], edge[j + 1], sides[a][k], col);
        if (j === Math.floor(K / 2)) tri(edge[j + 1], sides[2][k], sides[3][k], col);
      }
      tri(edge[K], sides[3][k], sides[4][k], col);
    }
    for (const [idx, segments] of [[0, [2, 1, 0]], [K, [4, 5, 6]]]) {
      const a = sides[segments[0]];
      for (let i = 0; i < N; i++) face(rows[idx][i], rows[idx][i + 1], point(a[i < N / 2 ? 0 : 4], col, M.rock));
      face(rows[idx][Math.ceil(N / 2)], point(a[0], col, M.rock), point(a[4], col, M.rock));
      for (let m = 0; m < 2; m++) {
        const b = sides[segments[m]], c = sides[segments[m + 1]];
        quad(b[0], b[4], c[4], c[0], vary(col, .072));
      }
    }
    for (let i = 0; i < 9; i++) {
      const a = i * TAU / 9;
      lump([cos(a) * .249, .051, sin(a) * .148], .105, range(.07, .18), .079, vary(pick(rock)), M.rock, 6);
      if (i % 3) lump([cos(a) * .265, .084, sin(a) * .164], .084, .075, .074, pick(green), M.grass, 5);
    }
    for (let i = 0; i < 7; i++) {
      const side = pick([-1, 1]);
      lump([-.042 + side * .073, .886 + range(-.057, .014), range(-.069, .012)], .049, .032, .059, pick(moss), M.grass, 6);
    }
    if (stone) lessons();
  }, height);
}

// Six columns of inlaid silver beneath the Warden's cut. Each rank can
// kindle without touching the deed itself, which is earned separately.
function lessons() {
  box([0, .313, .124], .358, .124, .023, 0x605741, M.metal, .007);
  box([0, .313, .133], .346, .113, .012, 0x30302a, M.rock, .005);
  UPGRADE_IDS.forEach((id, i) => piece(`rune:${id}`, () => {
    const x = .054 * (i - (UPGRADE_IDS.length - 1) / 2);
    const count = maxLevel(id);
    for (let k = 0; k < count; k++) {
      const y = .313 + .034 * (k - (count - 1) / 2);
      chip([x, y, .139], .018, .018, .005, 0x918468, M.metal);
      chip([x, y, .143], .012, .012, .004, 0x373938, M.lesson + k);
    }
  }));
}
function hearth() {
  local(sites.hearth.at, 0, () => {
    for (const [r, s, h, n] of [[.73, 1.111, .081, 14], [1.12, 1.556, .069, 21], [1.575, 1.921, .058, 27]]) {
      for (let i = 0; i < n; i++) {
        const a = i * TAU / n, b = (i + .96) * TAU / n;
        const floor = h + range(-.012, .012);
        const tile = (y, k) => [arc([0, y, 0], r + k, a + k), arc([0, y, 0], s - k, a + k),
        arc([0, y, 0], s - k, b - k), arc([0, y, 0], r + k, b - k)];
        loft([tile(-.093, 0), tile(floor - .021, 0), tile(floor, .012)], vary(0x928978, .17));
      }
    }
    rod([0, -.08, 0], [0, .105, 0], .78, .761, 0x38312c, M.rock, 23);
    for (let i = 0; i < 14; i++) local(arc([0, .161, 0], .696, i * TAU / 14), -i * TAU / 14, () => {
      box([0, 0, 0], .249, range(.231, .346), .291, blocks(), M.rock, .041);
    });
    for (let i = 0; i < 9; i++) {
      const angle = i * 2.39;
      const a = arc([0, .18, 0], .596, angle), b = arc([0, range(.41, .66), 0], .205, angle + 2);
      rod(a, b, .083, .063, pick([0x35241b, 0x462b1b, 0x553522]), M.x, 7);
      rod(mix(a, b, .25), mix(a, b, .314), .081, .076, 0x933716, M.light, 7);
      rod(mix(a, b, .59), mix(a, b, .62), .074, .071, 0xb43b09, M.light, 7);
    }
    for (let i = 0; i < 60; i++) {
      const a = arc([0, .15, 0], range(.02, .58), range(0, TAU));
      chip(a, .072, .14, .078, pick([0xf0550c, 0xfda629, 0xf07011]), M.light);
    }
  });
}
function sanctuary() {
  piece('gate', gate);
  piece('hearth', hearth);
  for (const [id, pos] of Object.entries(marks)) piece(`mark:${id}`, () => monolith(id, pos));
}

export { sanctuary };
