import {
  PI, TAU, sin, cos, max, min, random, range, pick, plus, mix, tint, vary, arc,
  M, piece, local, tri, quad, cap, bridge, box, beam, rod, line, lump, chip,
} from './clay.mjs';
import { sites, at } from '../../src/render/cairn/plan.js';

const oak = 0x775037, birch = 0x986b42, bark = 0x493023, iron = 0x393735, bronze = 0xba884d;
const ember = 0xffaf43, flame = 0xffd47a;
const grey = [0x635e57, 0x8d8479, 0x796f62, 0x8d8370];
function cask(place, r = .22, h = .57) {
  local(place, range(0, .6), () => {
    const ring = (y, s) => Array.from({ length: 11 }, (_, i) => arc([0, y, 0], r * s, i * TAU / 11));
    const hoops = [ring(0, .88), ring(h * .5, 1), ring(h, .88)];
    for (let i = 0; i < 11; i++) {
      const j = (i + 1) % 11, c = vary(birch, .22);
      for (let k = 0; k < 2; k++) quad(hoops[k][i], hoops[k][j], hoops[k + 1][j], hoops[k + 1][i], c, M.y);
    }
    cap(hoops[2], oak, M.x);
    for (const t of [.09, .74, .93]) {
      const s = 1.04 - .25 * Math.abs(.5 - t);
      bridge(ring(h * (t - .032), s), ring(h * (t + .032), s), iron, M.metal);
    }
  });
}
function crate(p, w, yaw = 0) {
  local(p, yaw, () => {
    box([0, w * .45, 0], w, w * .88, w, vary(oak), M.y);
    for (let i = 0; i < 5; i++) box([(i - 2) * w * .19, .896 * w, 0], .18 * w, .04 * w, .98 * w, vary(birch), M.z);
    for (const k of [-1, 1]) {
      box([k * w * .45, .44 * w, 0], w * .12, w * .91, w * 1.03, vary(birch), M.y);
      for (const h of [.08, .81]) box([0, w * h, k * w * .5], w * 1.02, w * .12, w * .07, vary(birch), M.x);
    }
    beam([-.43 * w, .1 * w, .515 * w], [w * .43, .77 * w, w * .515], w * .05, w * .095, 0x92613f);
  });
}
function lamp(p, s = 1, style = M.light) {
  local(p, 0, () => {
    for (const t of [-1, 1]) {
      box([0, .106 * t, 0], .161, .031, .161, 0x52402c, M.metal);
      for (const u of [-1, 1]) box([.069 * t, 0, .069 * u], .019, .2, .019, 0x4e3320, M.metal);
    }
    box([0, 0, 0], .129, .185, .129, flame, style);
    rod([0, .118, 0], [0, .176, 0], .135, .024, 0x4f3927, M.metal, 4);
    rod([0, .173, 0], [0, .23, 0], .012, .013, 0x614739, M.metal, 5);
  }, s);
}
function windowAt(c, w, h) {
  local(c, 0, () => {
    box([0, 0, .012], w + .092, h + .09, .085, bark, M.y);
    box([0, 0, .061], w, h, .029, ember, M.light);
    for (const t of [-1, 1]) {
      box([t * (w * .5 + .019), 0, .093], .048, h + .13, .066, vary(oak), M.y);
      box([0, t * (h * .5 + .017), .093], w + .17, .068, .112, vary(birch), M.x);
    }
    box([0, 0, .089], .032, h, .048, bark, M.y);
    box([0, .024, .089], w, .032, .048, bark, M.x);
  });
}
// Four pitched faces per shingle. Shifts between courses keep the eaves irregular.
function roof(width, depth, sill, rise, turf) {
  const w = width / 2, d = depth / 2;
  for (const side of [-1, 1]) {
    const at = (t, z, y = 0) => [side * w * t, sill + rise * (1 - t) + .038 * cos(z * 3.46) + y, z];
    for (let k = 0; k < 8; k++) {
      const a = (k / 8 - .5) * depth, b = a + .124 * depth;
      quad(at(0, a), at(1, a), at(1, b), at(0, b), vary(0x533827), M.x);
    }
    for (let j = 0; j < 7; j++) {
      const t = j / 7;
      const count = turf ? 9 : 12, row = depth / count;
      for (let i = 0; i <= count; i++) {
        const lo = max(-d, -d + (i - (j % 2) * .47) * row), hi = min(d, -d + (i + 1 - (j % 2) * .47) * row - .007);
        if (hi - lo < .023) continue;
        const f = t + range(.179, .2), lift = range(.111, .143);
        const c = turf ? vary(pick([0x665c2d, 0x83813d, 0x70792c, 0x75652c]), .2) : vary(pick([0x72553e, 0x795f4e, 0x775739, 0x664735]), .2);
        const a = at(t, lo, .046), b = at(t, hi, .046), p = at(f, lo, lift), q = at(f, hi, lift), r = at(f, lo, .05), s = at(f, hi, .05);
        quad(a, p, q, b, c, turf ? M.grass : M.x);
        quad(p, r, s, q, tint(c, .66), M.z);
        tri(a, p, r, tint(c, .75), M.x);
        tri(b, q, s, tint(c, .75), M.x);
        if (turf && random() < .85) lump(at(t + .08, (lo + hi) / 2, .102), .215, .052, .227, vary(c), M.grass, 6, .16);
      }
    }
    // Eaves, overhanging rafters and visible pegs.
    box([w * side, sill - .036, 0], .143, .156, depth + .126, oak, M.z, .014);
    for (let i = 0; i < 6; i++) {
      const z = (i / 5 - .5) * depth;
      beam(at(0, z, -.026), at(1.05, z, -.046), .12, .126, vary(oak));
    }
    for (const s of [-1, 1]) {
      const a = at(-.15, s * (d + .068), .155), b = at(1.065, s * (d + .068), .047);
      beam(a, b, .164, .19, vary(turf ? 0x926641 : 0x916547));
      beam(plus(a, [0, .08, s * .052]), plus(b, [0, .082, s * .052]), .053, .046, birch);
      for (const t of [.16, .48, .89]) {
        const p = mix(a, b, t);
        rod(plus(p, [0, 0, s * .071]), plus(p, [0, 0, s * .102]), .033, .03, iron, M.metal, 6);
      }
      if (turf) {
        const p = plus(a, [s * 0, .139, 0]);
        beam(a, p, .152, .14, birch);
        beam(p, plus(p, [side * -.11, .015, s * .055]), .086, .082, birch);
        chip(plus(p, [0, .018, s * .068]), .027, .027, .023, bronze, M.metal);
      }
    }
  }
  beam([0, sill + rise + .122, -d - .08], [0, sill + rise + .122, d + .08], .15, .147, vary(birch));
}
function frame(w, d, h, rise, turf) {
  const X = w / 2, Z = d / 2;
  for (const t of [-1, 1]) {
    for (let j = 0; j < 11; j++) {
      const col = vary(turf ? 0x805535 : 0x6d452b, .21);
      box([t * X, (h + .09) / 2, (j - 5) * d / 11], .089, h - .09, d / 11 - .006, col, M.y);
    }
    for (let j = 0; j < 7; j++) box([t * X, .094, (j - 3) * d / 7], .214, .28, d / 7 - .007, pick(grey), M.rock, .036);
    for (const s of [-1, 1]) {
      if ((s < 0 || turf) && t < 0) for (let j = 0; j < 11; j++) box([(j - 5) * w / 11, h / 2, s * Z], w / 11 - .008, h, .085, vary(oak, .22), M.y);
      box([t * X, .5 * h, s * Z], .169, h + .06, .17, vary(oak), M.y, .017);
      box([t * X, .09, s * Z], .236, .219, .23, pick(grey), M.rock, .034);
    }
    box([t * X, h - .045, 0], .157, .136, d + .2, vary(birch), M.z);
    box([t * X, .26, 0], .135, .097, d + .1, vary(bark), M.z);
    const f = Z * t;
    for (let j = -5; j <= 5; j++) {
      const y = rise * (1 - Math.abs(j) / 6);
      box([w * j / 11, h + y * .49, f], w / 11 - .009, y, .108, vary(oak, .27), M.y);
    }
    box([0, h - .041, f], w + .31, .166, .23, vary(birch), M.x, .015);
    beam([0, h, f + .06], [0, h + rise, f + .06], .13, .129, oak);
    for (const sign of [-1, 1]) {
      beam([sign * X, h - .47, f + .062], [sign * (X - .46), h - .065, f + .062], .105, .124, vary(birch));
      beam([sign * X, h - .042, f + .085], [0, h + rise, f + .085], .124, .149, oak);
    }
  }
  roof(w + .48, d + .62, h - .105, rise + .14, turf);
}
function lodge() {
  const site = sites.workbench;
  local(site.at, site.yaw, () => {
    frame(2.26, 2.68, 1.41, 1.06, true);
    for (const x of [-.76, .76]) windowAt([x, .852, 1.344], .316, .444);
    for (const z of [-.64, .5]) local([-1.131, .856, z], -PI / 2, () => windowAt([0, 0, 0], .4, .475));
    box([0, .584, 1.4], .811, 1.15, .122, bark, M.z);
    for (let j = 0; j < 5; j++) box([(j - 2) * .139, .586, 1.477], .133, 1.091, .061, vary(oak, .23), M.y);
    for (const t of [-1, 1]) {
      box([.375 * t, .6, 1.522], .108, 1.19, .128, vary(birch), M.y, .013);
      box([0, .604 + t * .37, 1.526], .679, .047, .025, iron, M.metal);
    }
    box([0, 1.184, 1.493], .943, .164, .193, birch, M.x, .014);
    chip([.212, .593, 1.547], .037, .044, .033, bronze, M.metal);
    for (let j = 0; j < 8; j++) box([0, -.048 - j * .098, 1.558 + j * .211], 1.076, .263, .295, vary(0x948776), M.rock, .027);
    lamp([-.445, 1.05, 1.717], .91);
    lamp([.445, 1.05, 1.717], .91);
    windowAt([0, 1.759, 1.36], .36, .34);
    cask([-1.39, 0, .74], .219, .51);
    crate([-1.51, .02, .136], .425, -.1);
    // The bank falls away beneath the far end of the workbench. A short
    // boarded landing bridges it, with braced piles sunk into the riverbed.
    for (const z of [.73, 1.94]) {
      for (const x of [-1.91, -.69]) {
        box([x, -.383, z], .129, .64, .139, bark, M.y, .012);
        beam([x, -.408, z], [x + (x < -1 ? .34 : -.34), -.11, z], .082, .077, oak);
      }
      box([-1.3, -.12, z], 1.493, .105, .147, bark, M.x);
    }
    for (let i = 0; i < 9; i++) {
      box([-1.3, -.039, .594 + i * .174], 1.514, .066, .168, i % 3 === 0 ? 0x77543b : 0x66452e, M.x, .009);
    }
    for (const z of [.82, 1.86]) for (const x of [-1.48, -1.83]) box([x, .26, z], .083, .56, .085, oak, M.y);
    box([-1.65, .552, 1.32], .536, .094, 1.35, vary(birch), M.z, .014);
    box([-1.653, .62, 1.526], .29, .035, .426, 0xc19e70, M.y);
    box([-1.65, .424, 1.975], .364, .173, .029, 0x67341d, M.cloth, .008);
    for (const x of [-1.8, -1.5]) chip([x, .479, 1.992], .015, .015, .011, bronze, M.metal);
  });
}

function forge() {
  const site = sites.armoury;
  local(site.at, site.yaw, () => {
    frame(2.37, 1.79, 1.53, .77, false);
    // Open forge. Stones sit proud of a dark firebox.
    box([.44, .974, -.39], 1.11, 2.013, 1.04, 0x42352b, M.rock);
    box([.43, .746, .173], .694, .571, .11, 0x7b3e1d, M.rock);
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) {
      box([.438 + s * .469, .48 + .163 * i, .2], .243, .166, .431, vary(0x776550), M.rock, .022);
    }
    for (let i = 0; i < 9; i++) {
      const a = i * PI / 8;
      const x = .437 + .45 * cos(a), y = .852 + .462 * sin(a);
      const l = [x + .07 * cos(a), y + .07 * sin(a), .22], e = [x - .087 * cos(a), y - .087 * sin(a), .22];
      beam(l, e, .39, .138, pick(grey), M.rock);
    }
    box([.451, .31, .23], 1.28, .618, .935, 0x50463e);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) box([.469 + (j - 1) * .411, .11 + i * .178, .718], .408, .182, .213, vary(0x887768), M.rock, .021);
    box([.449, .59, .431], 1.32, .136, 1.024, 0x8c7f6f, M.rock, .02);
    for (let i = 0; i < 29; i++) chip([range(.14, .789), .683, range(.298, .77)], .075, .082, .068, pick([0xdf4e12, 0xff7621, 0xfea939]), M.light);
    for (let i = 0; i < 8; i++) {
      const c = pick(grey);
      for (const k of [-1, 1]) {
        box([.78 + .137 * k, 1.726 + i * .169, -.364], .274, .175, .529, vary(c), M.rock, .019);
      }
    }
    box([.78, 3.045, -.364], .655, .136, .631, 0x6a5643, M.rock, .025);
    box([.78, 3.129, -.364], .418, .057, .422, 0x25201e);
    cask([-1.334, 0, 1.004], .224, .567);
    cask([1.442, 0, .92], .182, .483);
    crate([-.92, 0, .327], .502, .11);
    for (let i = 0; i < 7; i++) {
      const z = .4 - .132 * i;
      rod([1.314, .081, z], [1.514, .083, z + .013], .082, .084, vary(birch), M.x, 7);
    }
    lamp([-.965, 1.228, .92]);
    // Grindstone on its oak trestle.
    for (const s of [-1, 1]) {
      for (const q of [-1, 1]) beam([1.59 + .235 * q, .026, -.357 + .157 * s], [1.59, .555, -.357 + .157 * s], .063, .099, vary(oak));
    }
    rod([1.59, .603, -.46], [1.59, .603, -.253], .448, .448, 0xa49c8e, M.rock, 20);
    rod([1.59, .603, -.581], [1.59, .603, -.06], .07, .066, iron, M.metal, 9);
    // Anvil, set outside under the eave.
    rod([-.328, .018, 1.11], [-.328, .39, 1.11], .239, .2, bark, M.y, 12);
    box([-.328, .413, 1.11], .41, .09, .315, iron, M.metal, .017);
    box([-.328, .515, 1.11], .244, .195, .256, 0x484743, M.metal, .024);
    box([-.328, .632, 1.11], .574, .127, .266, 0x6b6863, M.metal, .014);
    rod([-.572, .621, 1.11], [-.871, .667, 1.11], .102, .012, 0x726f66, M.metal, 8);
  });
}
function tent() {
  const site = sites.tent;
  local(site.at, site.yaw, () => {
    const W = .858, H = 1.43, D = .944;
    const rope = 0xbd935a;
    for (const k of [-1, 1]) {
      rod([.076 * k, -.035, D * k], [0, H + .135, D * k], .035, .033, oak, M.y, 7);
      for (const s of [-1, 1]) {
        const head = [-.112 * s, H + .151, D * k], foot = [.902 * s, .006, D * k];
        rod(foot, head, .042, .031, vary(oak), M.y, 7);
        const peg = [1.257 * s, .085, 1.147 * k];
        rod(plus(peg, [0, -.143, 0]), plus(peg, [s * .018, .094, 0]), .023, .03, oak, M.y, 6);
        line([peg, [.573 * s, .583, .994 * k], [0, H, .978 * k]], .012, rope, M.cloth, 4);
      }
    }
    rod([0, H, -1.086], [0, H, 1.12], .045, .042, birch, M.z);
    for (const k of [-1, 1]) {
      const cloth = (u, v) => {
        const f = 1 - v * v;
        const x = k * (u * W - .061 * sin(u * PI) + .011 * sin(v * 19 + u * 3));
        return [x, .036 + H * (1 - u) - .083 * f * (1 - u) + .025 * sin(v * 12) * u, v * D];
      };
      for (let i = 0; i < 6; i++) for (let j = 0; j < 12; j++) {
        const a = i / 6, b = a + 1 / 6, c = j / 6 - 1, d = c + 1 / 6;
        quad(cloth(a, c), cloth(a, d), cloth(b, d), cloth(b, c), vary(k > 0 ? 0xae6330 : 0xd79549, .05), M.cloth);
      }
      for (const z of [-.73, .03, .73]) {
        const nodes = Array.from({ length: 7 }, (_, j) => plus(cloth(j / 6, z), [.014 * k, .012, 0]));
        line(nodes, .013, 0xb78a50, M.cloth);
        line([nodes.at(-1), [k * 1.122, .036, z * D]], .012, rope, M.cloth);
        rod([k * 1.13, 0, z * D], [k * 1.134, .127, z * D], .024, .021, bark, M.y, 4);
      }
      // Front panels are pulled back from the pole.
      for (let i = 0; i < 6; i++) {
        const p = i / 6, q = p + 1 / 6;
        const inner = t => [k * (.432 * t + .077 * sin(4 * t)), .037 + H * (1 - t), D - .083 * sin(t * 8)];
        quad(cloth(p, 1), cloth(q, 1), inner(q), inner(p), vary(0xa75f29, .085), M.cloth);
        rod(inner(p), inner(q), .023, .023, rope, M.cloth, 5);
      }
    }
    tri([0, H, -D], [-W, 0, -D], [W, 0, -D], 0x573721, M.cloth);
    box([0, .044, 0], 1.398, .066, 1.765, 0x775337, M.cloth);
    rod([-.246, .145, .28], [.289, .133, .28], .119, .117, 0x80523a, M.x, 9);
    crate([-1.114, .03, .35], .454, .15);
    cask([-1.081, .01, .993], .193, .478);
    rod([.684, 0, 1.176], [.684, 1.047, 1.176], .027, .022, bark);
    beam([.519, .995, 1.176], [.744, .995, 1.176], .035, .038, oak);
    lamp([.562, .82, 1.176], .85);
  });
}
function halls() {
  piece('workbench', lodge);
  piece('armoury', forge);
  piece('tent', tent);
}

export { halls, lamp, cask, crate, oak, birch, bark, iron, bronze, ember, flame, grey };
