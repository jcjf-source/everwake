import {
  PI, TAU, sin, cos, max, min, hypot, random, range, pick, clamp, step, plus, mix, rgb, vary, arc,
  M, point, face, piece, local, loft, box, beam, rod, line, lump, chip,
} from './clay.mjs';
import { plots, riverX, riverWidth, waterY, ledge, at } from '../../src/render/cairn/plan.js';

const rock = [0x6f6c62, 0x858278, 0x8a8676, 0x817c6e, 0x95917e, 0x736b5d];
const green = [0x666833, 0x7e833e, 0x919044, 0x777934, 0x9d9a52, 0x62682e];
const dirt = 0xa58c6a, slate = 0x58555b;
const radius = a => 1 + (.021 * sin(a * 8 + .21) + .013 * cos(a * 21) + .012 * sin(a * 13)) * step(.22, .75, Math.abs(cos(a)) + Math.max(0, -sin(a)));
const edge = (a, t = 1) => [8.58 * cos(a) * radius(a) * t, 7.04 * sin(a) * radius(a) * t];
function ground(x, z) {
  let hillside = 1.28 * (1 - step(-4.25, -1.73, z + .29 * sin(1.55 * x))) * step(-2.65, .55, x) * (1 - step(4.17, 6.4, x));
  if (Math.abs(x - (.99 - .274 * (z + 1.53))) < 1.08 && z > -4.42) hillside = min(hillside, max(0, (-z - 1.475) * .448 - .06));
  const lodge = .67 * step(-2.1, -2.58, z + .22 * cos(x * 1.2)) * (1 - step(-3.2, -1.95, x));
  const wild = step(.68, 1, hypot(x / 8.58, z / 7.04));
  const surface = max(hillside, lodge) + .026 * sin(x * 2 + z * 1.3) * cos(z * 1.7) + .02 * sin(x * 4 - z * 2) + wild * (.065 * sin(x * 3 + z * 2) + .04 * cos(z * 3));
  const water = step(-2.56, -1.94, z) * (1 - step(.63, 1.27, Math.abs(x - riverX(z)) / riverWidth(z)));
  const bank = (1 - step(.08, 1, Math.abs(x - riverX(z)) - riverWidth(z))) * step(-3, -1.31, z);
  const lips = max(surface, waterY(z) + .06);
  return ((1 - bank) * surface + bank * lips) * (1 - water) + (waterY(z) - .18) * water;
}
function dist(x, z, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz));
  return hypot(x - a[0] - dx * t, z - a[1] - dz * t);
}
const lanes = [
  [[-6.4, 4.72], [-4.01, 4.38], [-2.95, 4.33], [-.55, 3.11], [.59, 2.55], [.4, -.23]],
  [[.46, 2.72], [2.25, 3.15], [3.32, 2.62], [4.91, 1.51], [5.56, .44]],
  [[.42, .04], [2.4, -.72], [3.83, -.38], [4.72, .4]],
  [[.42, -.22], [1.15, -1.68], [1.75, -4.61]],
  [[-.17, -.42], [-1.33, -1.36], [-2.72, -1.77], [-3.45, -3.28]],
];
function road(x, z) {
  let distance = hypot(x - .4, z + .23) - 1.43;
  for (const path of lanes) for (let i = 1; i < path.length; i++) distance = min(distance, dist(x, z, path[i - 1], path[i]));
  return distance;
}
function plot(x, z) {
  for (const p of Object.values(plots)) {
    const dx = x - p.at[0], dz = z - p.at[2];
    const u = (dx * cos(p.yaw) - dz * sin(p.yaw)) / (p.w * .535);
    const w = (dx * sin(p.yaw) + dz * cos(p.yaw)) / (p.d * .57);
    if (u ** 4 + w ** 4 < 1) return true;
  }
  return false;
}
function soil() {
  const n = 288;
  let last;
  for (let i = 0; i <= 57; i++) {
    const ring = [];
    for (let j = 0; j < n; j++) {
      const a = j * TAU / n;
      const [x, z] = edge(a, i / 57);
      const y = ground(x, z);
      const path = road(x, z) + .047 * sin(z * 5 + x * 9);
      const plotHere = plot(x, z);
      const wear = plotHere ? .86 : 1 - step(.31, .61, path);
      const turf = mix(rgb(0x464c28), rgb(0x746e3d), .5 + .26 * sin(x + z * 4) + .2 * sin(x * 6 - z));
      let col = mix(turf, rgb(dirt), wear);
      if (z > -2.1 && Math.abs(x - riverX(z)) < riverWidth(z) * 1.18) col = rgb(0x45524a);
      ring.push([point([x, y, z], vary(col, .072), M.earth), x, z]);
    }
    if (last) for (let j = 0; j < n; j++) {
      const k = (j + 1) % n;
      face(last[j][0], ring[j][0], ring[k][0]);
      face(last[j][0], ring[k][0], last[k][0]);
    }
    last = ring;
  }
  // Fill the core to let ragged basalt columns break the silhouette.
  const bands = [[1, 0], [.986, -.48], [.941, -1.21], [.87, -1.73], [.68, -2.02], [.33, -2.17], [0, -2.23]].map(([r, y]) =>
    Array.from({ length: n }, (_, i) => {
      const [x, z] = edge(i * TAU / n, r);
      return [x, r === 1 ? ground(x, z) : y * (1 + .055 * sin(i * .43)), z];
    }));
  loft(bands, 0x414148, M.rock, false);
}
function cliffs() {
  // Long jointed columns, each with its own fractured foot.
  for (let j = 0; j < 117; j++) {
    const t = (j + .5) * TAU / 117;
    const [x, z] = edge(t, 1.006);
    if (z > 6.4 && Math.abs(x - riverX(ledge)) < .68) continue;
    const y = ground(x, z) + range(-.1, .055), h = range(1.21, 2.84);
    const w = range(.26, .42), d = range(.29, .48), turn = -t + PI / 2;
    local([x, y, z], turn, () => {
      const cut = range(.09, .23);
      const facet = [[-.8, -1], [.7, -1], [1, -.4], [1, .68], [.52, 1], [-.57, 1.06], [-1, .54], [-1, -.45]];
      const line = (v, k, z) => facet.map(([a, b]) => [a * w * k + range(-.043, .043), v + range(-.07, .07), b * d * k + z + range(-.046, .046)]);
      loft([line(-h, .52, -.32), line(-h + cut, .76, -.26), line(-h * .56, 1.02, -.11), line(-.14, 1.03, .02), line(-.012, .87, .007)],
        vary(pick([0x625f5e, 0x726d66, 0x5c5960, 0x716e6e, 0x888173]), .12));
      if (random() < .6) lump([range(-.35, .35), -h * .58, d * .95], w * .36, h * .25, .1, vary(slate), M.rock, 5, .31);
      if (random() < .85) {
        lump([0, .01, 0], w * 1.2, .122, d * 1.1, vary(pick(green)), M.grass);
        for (let i = 0; i < 4; i++) {
          const a = range(-w, w), b = d * (1 - Math.abs(a) * .58);
          const l = range(.12, .64);
          rod([a, 0, b], [a + .02, -l, b - .06], range(.04, .15), .01, vary(pick(green)), M.grass, 5);
        }
      }
    });
  }
}

function banks() {
  for (const sign of [-1, 1]) {
    let z = -2.18;
    while (z < 7.03) {
      const w = range(.155, .35), x = riverX(z) + sign * (riverWidth(z) + w * .76);
      const l = waterY(z) - .16, h = max(.02, waterY(z) + .025, ground(x, z)) + range(.01, .115);
      lump([x, (l + h) / 2, z], w, (h - l) * .61, w * 1.25, vary(pick(rock)), M.rock, 6);
      if (random() < .56) lump([x, h, z], w * .91, .063, w, vary(pick(green)), M.grass, 5);
      z += range(.23, .38);
    }
  }
  for (let j = 0; j < 100; j++) {
    const z = range(-2.1, 6.81), x = riverX(z) + range(-1, 1) * riverWidth(z);
    const r = range(.045, .165);
    lump([x, waterY(z) - r * range(.26, 1.1), z], r, r * .85, r * .82, vary(pick(rock)), M.rock, 5);
  }
  for (const z of [-.98, 1.32]) for (const side of [-1, 1]) {
    const x = riverX(z) + side * (riverWidth(z) + .14);
    lump([x, waterY(z) - .16, z], .31, .32, .26, vary(0x888674));
  }
}
function steps() {
  // Stair at the nave with separate, weathered flags on each tread.
  for (let i = 0; i < 10; i++) {
    const height = .129 * (i + 1), z = -1.53 - i * .283, x = .99 + i * .077;
    const l = x - 1.04, r = x + 1.04, split = x + range(-.59, .59);
    for (const [a, b] of [[l, split], [split, r]]) {
      const dz = range(-.033, .033), h = height + range(-.013, .013);
      box([(a + b) / 2, h - .135, z + dz], b - a - .009, .27, .353, vary(0xada492, .108), M.rock, .027);
    }
    for (const s of [-1, 1]) {
      const p = [x + s * 1.32, height - .2, z];
      lump(p, .385, .43, .37, pick(rock), M.rock, 6, .26);
      if (i % 3) lump(plus(p, [0, .34, .02]), .23, .12, .25, pick(green), M.grass, 5);
    }
  }
  // Broken apron at the rear of the landing.
  for (let i = 0; i < 6; i++) for (let j = 0; j < 5; j++) {
    box([.51 + i * .51 + (j % 2) * .16, 1.245, -4.32 - j * .47], .495, .13, .463, vary(0x999289), M.rock, .023);
  }
}
function shoulders() {
  // Basalt outcrops thin towards the sides of each terrace.
  for (const [x, z, r, h] of [
    [-1.74, -4.13, 1.13, 1.03], [-.73, -3.44, .82, 1.25], [-2.39, -3.08, .47, .76],
    [-.64, -2.4, .62, .6], [3.52, -3.48, .85, 1.37], [4.57, -3.08, 1, .91],
    [5.34, -3.29, .72, .83], [3.37, -2.13, .58, .4], [-6.91, -2.26, .91, .6],
    [-5.98, -.82, .62, .41], [-7.36, .29, .59, .38], [6.75, -2.08, .52, .39],
  ]) {
    lump([x, h * .43, z], r, h * .72, r * .78, pick(rock), M.rock, 8, .28);
    for (let i = 0; i < 6; i++) {
      const w = r * range(.22, .61), p = arc([x, 0, z], r * range(.35, .9), range(0, TAU));
      const top = max(ground(p[0], p[2]), h * range(.37, .92));
      lump([p[0], top - .49 * w, p[2]], w, w * .86, w * .87, vary(pick(rock)), M.rock, 6, .27);
      if (random() < .7) lump(plus(p, [0, top + .25 * w, 0]), w * .82, .12, w * .62, vary(pick(green)), M.grass, 5);
    }
  }
  for (let j = 0; j < 3; j++) for (let i = 0; i < 12; i++) {
    const x = -7.12 + .36 * i + .14 * (j % 2), z = -2.29 + .17 * cos(i * .69);
    if (Math.abs(x - riverX(z)) < .53) continue;
    box([x, .118 + .215 * j, z - j * .046], .351, .219, .38, vary(pick(rock)), M.rock, .036);
  }
}
function footbridge() {
  const z = 3.72, x = riverX(z);
  local([x, .03, z], .47, () => {
    const floor = q => .23 - .125 * q * q;
    for (const k of [-1, 1]) {
      beam([-1.38, -.09, k * .36], [0, .13, k * .36], .14, .2, 0x583722);
      beam([0, .13, k * .36], [1.38, -.09, k * .36], .14, .2, 0x63422c);
    }
    for (let i = -7; i <= 7; i++) {
      const x = i * .169;
      box([x, floor(x), 0], .159, .115, range(.86, 1.05), vary(0x956b43, .22), M.z, .012);
      for (const t of [-1, 1]) chip([x, floor(x) + .058, .345 * t], .02, .014, .02, 0x493d31, M.metal);
    }
    for (const k of [-1, 1]) {
      const line = q => [q, floor(q) + .48, k * .455];
      for (let i = -2; i <= 2; i++) {
        const q = i * .591;
        rod([q, floor(q) - .13, k * .455], plus(line(q), [0, .102, 0]), .058, .053, vary(0x62462c), M.y, 7);
        if (i > -2) {
          beam(line(q - .591), line(q), .068, .067, vary(0x835a32));
          if (i % 2) beam([q - .591, floor(q - .591), k * .45], line(q), .036, .048, 0x57402b);
        }
        rod(plus(line(q), [0, -.055, 0]), plus(line(q), [0, .015, 0]), .068, .07, 0xba9861, M.cloth, 7);
      }
    }
  });
}
function landscape() {
  piece('island', () => { soil(); cliffs(); });
  piece('banks', () => {
    banks();
    shoulders();
    steps();
    footbridge();
  });
}

export { landscape, ground, road, plot, edge, green, rock };
