/**
 * Models carved in code: what lies on a ruin's floors and hangs on its walls: rugs, runners, banners, weeds, and the like (new keys: nothing older is replaced).
 *
 * `carvedDressings(kit)` returns `{ key: () => parts }`: for each model key carved here, a builder of its parts, each
 * `[geometry, colour, false, glow]` (the kit's `part(geometry, colour, glow)`), as render/figureModels.js builds
 * its own. A key listed here is drawn from here (figureModels.js CARVED). Units are hex sizes, y up, feet at
 * y = 0; front to +z. The same numbers every time: any unevenness is hashed from a seed (render/sculpt.js),
 * never Math.random.
 *
 * Three sorts, by where render/ruinDressings.js sets them (DRESSING_SORT there):
 * - what stands against a wall is built about the wall's own line (z = 0, the low course from -0.125 to 0.125),
 *   out into the room at +z, and no deeper than 0.45;
 * - what stands on a spot of floor is built about its own middle, no wider than 0.3 from it;
 * - what lies flat (at a spot, or beside a room's middle) is built about its own middle and is nowhere higher than
 *   `FLAT_TOP` (but for a tuft of grass on a patch of moss); its layers lie 6 mm and more apart, so none fights another.
 * Nothing here stands higher than 0.45 (interiorRuins.js LOW), and what stands against a wall keeps under the line
 * from a hex's middle up over it (y ≤ 0.52 × how far it is from that middle), so no hex's middle is ever hidden.
 *
 * Each kind of room has colours of its own: the court green and alive, the chapel crimson, purple and gold, the
 * guardroom azure and yellow, the camp rust, teal and cream, the crypt navy, bone and a cold blue-green light, the
 * store straw gold, plum and green. Faded and torn: a ruin's, not a fair's.
 */
import * as THREE from '../vendor/three.module.min.js';
import { odd, sway, TAU } from './sculpt.js';

/** How far above the paving the underside of what lies flat is, and the highest its cloth lies. */
const FLAT_FOOT = 0.004;
export const FLAT_TOP = 0.06;

const PI = Math.PI;

/** A geometry of loose triangles from a list of corners, flat-shaded. */
function tris(pos) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}
/** Flat-shaded: every face its own normal; faces of no size (the tip of a cone) are left out. */
function flatten(geo) {
  const p = (geo.index ? geo.toNonIndexed() : geo).attributes.position;
  const pos = [];
  for (let i = 0; i < p.count; i += 3) {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = [p.getX(i), p.getY(i), p.getZ(i), p.getX(i + 1), p.getY(i + 1), p.getZ(i + 1), p.getX(i + 2), p.getY(i + 2), p.getZ(i + 2)];
    const n = Math.hypot((by - ay) * (cz - az) - (bz - az) * (cy - ay), (bz - az) * (cx - ax) - (bx - ax) * (cz - az), (bx - ax) * (cy - ay) - (by - ay) * (cx - ax));
    if (n > 1e-9) pos.push(ax, ay, az, bx, by, bz, cx, cy, cz);
  }
  return tris(pos);
}
/** Twice the area of the outline `pts` (`[x, z]`), positive where its top would face down as listed. */
const turnOf = (pts) => pts.reduce((s, p, i) => { const q = pts[(i + 1) % pts.length]; return s + (p[0] * q[1] - q[0] * p[1]); }, 0);

/**
 * A thin solid with the outline `pts` (`[x, z]`, a shape that its own middle sees all of) from `y0` up to `y1`: its
 * top and its sides, and (`under`) its underside, for what does not lie on the floor.
 */
function plate(pts, y0, y1, { sides = true, under = false } = {}) {
  const ring = turnOf(pts) > 0 ? pts.slice().reverse() : pts;
  const n = ring.length;
  const cx = ring.reduce((s, p) => s + p[0], 0) / n;
  const cz = ring.reduce((s, p) => s + p[1], 0) / n;
  const pos = [];
  if (n <= 4) for (let i = 1; i < n - 1; i++) pos.push(ring[0][0], y1, ring[0][1], ring[i][0], y1, ring[i][1], ring[i + 1][0], y1, ring[i + 1][1]);
  else for (let i = 0; i < n; i++) { const a = ring[i]; const b = ring[(i + 1) % n]; pos.push(cx, y1, cz, a[0], y1, a[1], b[0], y1, b[1]); }
  if (under) for (let i = 1; i < n - 1; i++) pos.push(ring[0][0], y0, ring[0][1], ring[i + 1][0], y0, ring[i + 1][1], ring[i][0], y0, ring[i][1]);
  if (sides) {
    for (let i = 0; i < n; i++) {
      const a = ring[i];
      const b = ring[(i + 1) % n];
      pos.push(a[0], y1, a[1], a[0], y0, a[1], b[0], y0, b[1], a[0], y1, a[1], b[0], y0, b[1], b[0], y1, b[1]);
    }
  }
  return tris(pos);
}
/** The corners of a rectangle `w` by `d` about (x, z), turned by `spin` about y. */
function rect(w, d, x = 0, z = 0, spin = 0) {
  const c = Math.cos(spin);
  const s = Math.sin(spin);
  return [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(([px, pz]) => [x + px * c + pz * s, z - px * s + pz * c]);
}
/** A rectangle of cloth lying flat. */
const slab = (w, d, y0, y1, x = 0, z = 0, spin = 0, opts) => plate(rect(w, d, x, z, spin), y0, y1, opts);
/** An uneven round outline of `n` corners about (x, z), `r` across by half, squashed by `sx`, `sz`. */
function blob(r, n, seed, { x = 0, z = 0, rough = 0.22, sx = 1, sz = 1, spin = 0 } = {}) {
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * TAU + spin;
    const k = r * (1 + rough * sway(i, seed));
    return [x + Math.cos(a) * k * sx, z + Math.sin(a) * k * sz];
  });
}
/** A piece of a flat ring about (x, z) from `r0` out to `r1` between two angles: its top, and (`rim`) its outer side. */
function arc(r0, r1, a0, a1, y0, y1, { x = 0, z = 0, sx = 1, sz = 1, rim = false } = {}) {
  const p = (r, a) => [x + Math.cos(a) * r * sx, z + Math.sin(a) * r * sz];
  return plate([p(r0, a0), p(r1, a0), p(r1, a1), p(r0, a1)], y0, y1, { sides: rim });
}
/** A rod `len` long lying along x at (x, y, z), turned by `spin` about y. */
const rod = (r, len, x, y, z, spin = 0, seg = 5) => new THREE.CylinderGeometry(r, r, len, seg).rotateZ(PI / 2).rotateY(spin).translate(x, y, z);
/** What was built in the plane of x and z (its top to +y) stood up to face +z, leaning back by `lean`, then moved. */
function stand(geo, lean, x, y, z, spin = 0) {
  geo.rotateX(PI / 2 - lean);
  if (spin) geo.rotateY(spin);
  return geo.translate(x, y, z);
}

/** @param {{ part: Function, C: Function, ico: Function, box: Function, cyl: Function, cone: Function, octa: Function, torus: Function }} kit */
export function carvedDressings(kit) {
  const { C, ico, box, cyl, cone, octa } = kit;
  const P = (geo, c, glow = 0) => kit.part(flatten(geo), c, glow);
  /** A colour a little uneven, by a number: sun-faded here, dusty there. */
  const worn = (rgb, n, by = 0.16) => { const t = 1 - by / 2 + by * odd(n, 3); return C(rgb[0] * t, rgb[1] * t, rgb[2] * t); };
  /** A colour faded towards dust by `k`. */
  const faded = (rgb, k) => C(rgb[0] + (150 - rgb[0]) * k, rgb[1] + (138 - rgb[1]) * k, rgb[2] + (120 - rgb[2]) * k);

  const WOOD = [78, 56, 40];
  const GOLD = [226, 178, 64];
  const CRIMSON = [168, 30, 40];
  const PURPLE = [104, 44, 142];
  const AZURE = [38, 92, 196];
  const YELLOW = [238, 196, 48];
  const RUST = [208, 92, 38];
  const TEAL = [36, 152, 142];
  const CREAM = [226, 210, 172];
  const NAVY = [50, 58, 86];
  const BONE = [226, 222, 200];
  const STRAW = [226, 186, 84];
  const PLUM = [156, 54, 122];
  const LEAF = [72, 150, 56];

  /**
   * A cloth hung from a rail on two short posts before a wall: `strips` of it side by side, each `[colour, foot]`
   * (how far above the floor it ends: a torn hem is strips of different lengths), `wide` in all; and `device`, what
   * is worked on it, as boxes `[w, h, x, y, colour, spin]` that show on both faces.
   */
  function hanging(wide, strips, device = [], { top = 0.335, z = 0.17, band = null } = {}) {
    const wood = (n) => worn(WOOD, n, 0.3);
    const out = [];
    for (const s of [-1, 1]) {
      out.push(P(cyl(0.013, 0.017, top + 0.012, s * (wide / 2 + 0.035), (top + 0.012) / 2, z, { seg: 5 }), wood(s + 2)));
      out.push(P(box(0.05, 0.02, 0.05, s * (wide / 2 + 0.035), 0.01, z, 0.3 * s), wood(s + 5)));
    }
    out.push(P(cyl(0.01, 0.01, wide + 0.13, 0, top + 0.004, z, { seg: 5, rz: PI / 2 }), wood(9)));
    const w = wide / strips.length;
    strips.forEach(([c, foot], i) => {
      const h = top - foot;
      out.push(P(box(w - 0.004, h, 0.014, -wide / 2 + w * (i + 0.5), foot + h / 2, z + 0.004 * sway(i, 21)), c));
    });
    if (band) out.push(P(box(wide + 0.004, band[1], 0.022, 0, top - band[1] / 2 - 0.004, z), band[0]));
    for (const [dw, dh, dx, dy, c, spin = 0] of device) out.push(P(box(dw, dh, 0.026, 0, 0, 0).rotateZ(spin).translate(dx, dy, z), c));
    return out;
  }
  /** A fringe along a short end of something flat: threads `[x, z]` on from the end, some lost. */
  function fringe(wide, x, z, along, c, seed, n = 9) {
    const out = [];
    for (let i = 0; i < n; i++) {
      if (odd(i, seed) < 0.22) continue;
      const len = 0.04 + 0.03 * odd(i, seed + 1);
      const px = x - wide / 2 + (wide * (i + 0.5)) / n;
      out.push(P(slab(wide / n * 0.5, len, FLAT_FOOT, 0.018, px, z + along * len / 2, 0.25 * sway(i, seed + 2), { sides: false }), c));
    }
    return out;
  }

  // ------------------------------------------------------------------ the chapel: crimson, purple and gold

  /** A long runner up the middle, 2.6 from end to end along z: crimson, edged in gold, worn through and faded in places. */
  function chapelRunner() {
    const out = [];
    const W = 0.6;
    const L = 2.6;
    const n = 8;
    for (let i = 0; i < n; i++) {
      const z = -L / 2 + (L * (i + 0.5)) / n;
      // (One length is worn to the thread, and one corner is gone.)
      const c = i === 5 ? faded(CRIMSON, 0.55) : worn(CRIMSON, i, 0.3);
      const torn = i === 2;
      out.push(P(slab(torn ? W * 0.62 : W - 0.11, L / n, FLAT_FOOT, 0.022, torn ? -W * 0.13 : 0, z), c));
      for (const s of [-1, 1]) {
        if (torn && s > 0) continue;
        if (odd(i, 40 + s) < 0.12) continue;
        out.push(P(slab(0.05, L / n - 0.006, FLAT_FOOT, 0.028, s * (W / 2 - 0.028), z), worn(GOLD, i * 2 + s, 0.25)));
      }
      if (i % 2 === 1 && !torn) out.push(P(slab(0.15, 0.15, 0.022, 0.03, 0, z, PI / 4, { sides: false }), i === 5 ? faded(GOLD, 0.4) : worn(i % 4 === 1 ? GOLD : PURPLE, i, 0.2)));
    }
    for (const s of [-1, 1]) {
      out.push(P(slab(W, 0.05, FLAT_FOOT, 0.03, 0, s * (L / 2 - 0.025)), worn(GOLD, 30 + s, 0.2)));
      out.push(...fringe(W, 0, s * L / 2, s, worn(GOLD, 33 + s, 0.3), 50 + s, 11));
    }
    return out;
  }

  /** A hanging before the wall: purple, a gold band and a gold cross on it, its hem in tatters. */
  function chapelBanner() {
    const p = (n, k = 0) => (k ? faded(PURPLE, k) : worn(PURPLE, n, 0.2));
    const gold = worn(GOLD, 3, 0.1);
    const red = worn(CRIMSON, 7, 0.1);
    return hanging(0.5, [[red, 0.1], [p(2), 0.05], [p(3, 0.3), 0.04], [p(4), 0.13], [p(5), 0.06], [red, 0.05]], [
      [0.05, 0.19, 0, 0.19, gold], [0.17, 0.045, 0, 0.225, gold],
    ], { band: [gold, 0.04] });
  }

  /** A patch of coloured light on the floor, as if through glass that is no longer there: panes of ruby, blue, amber and green, slanting. */
  function chapelGlass() {
    const out = [];
    const panes = [[214, 44, 56], [56, 92, 226], [56, 92, 226], [246, 186, 56], [214, 44, 56], [44, 176, 104]];
    const cols = 5;
    const rows = 6;
    const w = 0.1;
    const d = 0.125;
    const lean = 0.34;
    const at = (x, z) => [x + lean * z, z];
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        if (odd(i * 7 + j, 60) < 0.1) continue; // (a pane the light does not come through)
        const x0 = (i - cols / 2) * w + 0.008;
        const z0 = (j - rows / 2) * d + 0.008;
        // (A window's own design: a blue border, ruby and amber within, green at its heart.)
        const c = i === 0 || i === cols - 1 || j === 0 ? panes[1] : i === 2 && j % 2 === 1 ? panes[5] : panes[(i + j) % 2 ? 0 : 3];
        const k = 0.75 + 0.25 * odd(i * 3 + j, 62);
        out.push(P(plate([at(x0, z0), at(x0 + w - 0.016, z0), at(x0 + w - 0.016, z0 + d - 0.016), at(x0, z0 + d - 0.016)], 0, 0.02, { sides: false }), C(c[0] * k, c[1] * k, c[2] * k), 0.75));
      }
    }
    // The window's pointed head.
    const zt = (rows / 2) * d + 0.008;
    for (let i = 0; i < cols; i++) {
      const x0 = (i - cols / 2) * w + 0.008;
      const peak = (x) => zt + 0.2 * (1 - Math.abs(x) / (cols * w / 2));
      const c = i === 2 ? panes[3] : panes[1];
      out.push(P(plate([at(x0, zt), at(x0 + w - 0.016, zt), at(x0 + w - 0.016, peak(x0 + w - 0.016)), at(x0, peak(x0))], 0, 0.02, { sides: false }), C(...c), 0.75));
    }
    return out;
  }

  /** A kneeler left before the altar: a crimson cushion, gold at its corners, a prayer-cloth beside it, a candlestick fallen over. */
  function chapelKneeler() {
    const out = [P(slab(0.3, 0.2, FLAT_FOOT, 0.018, 0.03, 0.02, 0.2), worn(PURPLE, 1, 0.1))];
    out.push(P(slab(0.3, 0.035, 0.018, 0.024, 0.03, 0.02, 0.2, { sides: false }), C(...GOLD)));
    out.push(P(box(0.22, 0.05, 0.15, -0.03, 0.043, -0.02, -0.25), worn(CRIMSON, 2, 0.1)));
    out.push(P(box(0.16, 0.02, 0.09, -0.03, 0.076, -0.02, -0.25), worn(CRIMSON, 3, 0.2)));
    for (const [x, z] of [[-0.14, -0.06], [0.06, -0.11], [-0.12, 0.07], [0.08, 0.02]]) out.push(P(octa(0.018, 0.018, 0.018, x, 0.05, z), C(...GOLD)));
    out.push(P(rod(0.012, 0.2, 0.1, 0.03, 0.15, 0.5), C(...GOLD)));
    out.push(P(cyl(0.035, 0.035, 0.012, 0, 0, 0, { seg: 6, rz: PI / 2 }).rotateY(0.5).translate(0.012, 0.035, 0.198), C(...GOLD)));
    out.push(P(rod(0.014, 0.07, 0.215, 0.03, 0.087, 0.5), C(...CREAM)));
    return out;
  }

  // ------------------------------------------------------------------ the guardroom: azure and yellow

  /** A guard's kit left on the floor: a surcoat folded in the company's colours, a helm on it, a round shield lying by. */
  function guardKit() {
    const out = [P(box(0.24, 0.035, 0.18, -0.04, 0.02, -0.03, 0.3), worn(AZURE, 1, 0.1))];
    out.push(P(box(0.2, 0.03, 0.15, -0.04, 0.052, -0.03, 0.2), worn(AZURE, 2, 0.2)));
    out.push(P(box(0.205, 0.032, 0.04, -0.04, 0.052, -0.03, 0.2), C(...YELLOW)));
    out.push(P(ico(0.055, 0.05, 0.06, -0.05, 0.11, -0.03), C(116, 122, 134)));
    out.push(P(cone(0.016, 0.06, -0.05, 0.175, -0.03, { seg: 4 }), C(...YELLOW)));
    const disc = Array.from({ length: 9 }, (_, i) => [0.12 + Math.cos((i / 9) * TAU) * 0.1, 0.1 + Math.sin((i / 9) * TAU) * 0.1]);
    out.push(P(plate(disc, FLAT_FOOT, 0.03), worn(YELLOW, 4, 0.1)));
    out.push(P(slab(0.2, 0.04, 0.03, 0.036, 0.12, 0.1, 0.6, { sides: false }), C(...AZURE)));
    out.push(P(ico(0.03, 0.022, 0.03, 0.12, 0.045, 0.1), C(96, 100, 110)));
    return out;
  }

  /** The company's banner before the wall: azure, a pale stripe at its head, a yellow chevron, its hem cut in points. */
  function guardBanner() {
    const a = (n) => worn(AZURE, n, 0.18);
    const y = worn(YELLOW, 2, 0.1);
    return hanging(0.52, [[a(1), 0.09], [a(2), 0.04], [faded(AZURE, 0.35), 0.11], [a(4), 0.04], [a(5), 0.1], [a(6), 0.05]], [
      [0.2, 0.04, -0.068, 0.165, y, 0.6], [0.2, 0.04, 0.068, 0.165, y, -0.6], [0.07, 0.07, 0, 0.24, y, PI / 4],
    ], { band: [C(220, 216, 200), 0.035] });
  }

  /** Shields stood against the wall: a long one in the company's colours, a round one, a helm, a spear along the wall's foot. */
  function guardShields() {
    const out = [];
    const up = (geo, x, z = 0.32, lean = 0.3, spin = 0) => stand(geo, lean, x, 0.005, z, spin);
    // (Outlines in x and -height: `stand` turns them up.)
    const kite = [[-0.105, -0.31], [0.105, -0.31], [0.105, -0.15], [0, 0], [-0.105, -0.15]];
    out.push(P(up(plate(kite, 0, 0.022, { under: true }), -0.13), worn(AZURE, 1, 0.1)));
    out.push(P(up(plate([[-0.105, -0.25], [0.105, -0.25], [0.105, -0.2], [-0.105, -0.2]], 0.022, 0.03, { sides: false }), -0.13), C(...YELLOW)));
    out.push(P(up(plate([[-0.03, -0.31], [0.03, -0.31], [0.03, -0.25], [-0.03, -0.25]], 0.022, 0.03, { sides: false }), -0.13), C(...YELLOW)));
    out.push(P(up(plate([[-0.03, -0.2], [0.03, -0.2], [0.03, -0.09], [0, -0.05], [-0.03, -0.09]], 0.022, 0.03, { sides: false }), -0.13), C(...YELLOW)));
    // The round one: yellow, quartered in azure, an iron boss.
    const round = (r, y0, y1, cz) => Array.from({ length: 10 }, (_, i) => [Math.cos((i / 10) * TAU) * r, cz + Math.sin((i / 10) * TAU) * r]);
    out.push(P(up(plate(round(0.125, 0, 0, -0.125), 0, 0.022, { under: true }), 0.17, 0.3, 0.42, -0.25), worn(YELLOW, 4, 0.1)));
    out.push(P(up(plate([[-0.125, -0.15], [0.125, -0.15], [0.125, -0.1], [-0.125, -0.1]], 0.022, 0.029, { sides: false }), 0.17, 0.3, 0.42, -0.25), C(...AZURE)));
    out.push(P(up(plate([[-0.025, -0.25], [0.025, -0.25], [0.025, 0], [-0.025, 0]], 0.022, 0.028, { sides: false }), 0.17, 0.3, 0.42, -0.25), C(...AZURE)));
    out.push(P(up(ico(0.035, 0.03, 0.035, 0, 0.03, -0.125), 0.17, 0.3, 0.42, -0.25), C(96, 100, 110)));
    // A helm on the floor, and a spear along the wall's foot.
    out.push(P(ico(0.055, 0.05, 0.06, -0.33, 0.045, 0.27), C(112, 118, 130)));
    out.push(P(box(0.115, 0.014, 0.125, -0.33, 0.022, 0.27), C(84, 88, 98)));
    out.push(P(cone(0.016, 0.07, -0.33, 0.115, 0.27, { seg: 4 }), C(...AZURE)));
    out.push(P(rod(0.009, 0.78, 0.02, 0.014, 0.4, 0.06), worn(WOOD, 7, 0.2)));
    out.push(P(cone(0.018, 0.07, 0, 0, 0, { seg: 4, rz: -PI / 2 }).rotateY(0.06).translate(0.445, 0.014, 0.376), C(150, 156, 168)));
    return out;
  }

  /** A worn rug, 1.5 by 0.9: a deep blue field worn to the thread in places, an azure border, a yellow lozenge. */
  function guardRug() {
    const out = [];
    const W = 1.5;
    const D = 0.9;
    const FIELD = [52, 62, 128];
    for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) {
      const bare = odd(i * 3 + j, 70) < 0.2;
      out.push(P(slab((W - 0.14) / 5, (D - 0.14) / 3, FLAT_FOOT, 0.02, -(W - 0.14) / 2 + ((W - 0.14) * (i + 0.5)) / 5, -(D - 0.14) / 2 + ((D - 0.14) * (j + 0.5)) / 3, 0, { sides: false }), bare ? faded(FIELD, 0.6) : worn(FIELD, i * 3 + j, 0.24)));
    }
    for (const s of [-1, 1]) {
      out.push(P(slab(W, 0.07, FLAT_FOOT, 0.024, 0, s * (D / 2 - 0.035)), worn(AZURE, 80 + s, 0.16)));
      out.push(P(slab(0.07, D - 0.14, FLAT_FOOT, 0.024, s * (W / 2 - 0.035), 0), worn(AZURE, 83 + s, 0.16)));
      out.push(...fringe(D, 0, 0, 1, C(...CREAM), 86 + s, 11).map(([g, ...rest]) => [g.rotateY(s * PI / 2).translate(s * W / 2, 0, 0), ...rest]));
    }
    out.push(P(slab(0.34, 0.34, 0.02, 0.027, 0, 0, PI / 4, { sides: false }), worn(YELLOW, 90, 0.1)));
    for (const s of [-1, 1]) out.push(P(slab(0.13, 0.13, 0.02, 0.027, s * 0.45, 0, PI / 4, { sides: false }), worn(YELLOW, 91 + s, 0.2)));
    return out;
  }

  // ------------------------------------------------------------------ the camp: rust, teal and cream

  /** A round woven rug, 0.6 from its middle: rings of rust, cream and teal, a bite gone from its edge, half its fringe lost. */
  function campRug() {
    const out = [];
    const n = 14;
    const rings = [[0, 0.13, STRAW], [0.13, 0.21, CREAM], [0.21, 0.36, RUST], [0.36, 0.43, TEAL], [0.43, 0.54, RUST]];
    rings.forEach(([r0, r1, rgb], k) => {
      for (let i = 0; i < n; i++) {
        if (k >= 3 && (i === 3 || (k === 4 && i === 4))) continue; // (the bite)
        const c = odd(i + k * 20, 100) < 0.1 ? faded(rgb, 0.5) : worn(rgb, i + k * 20, 0.2);
        out.push(P(arc(r0, r1, (i / n) * TAU, ((i + 1) / n) * TAU, FLAT_FOOT, 0.02, { sx: 1, sz: 0.94, rim: k === 4 }), c));
      }
    });
    for (let i = 0; i < n * 2; i++) {
      if (odd(i, 101) < 0.4 || (i >= 6 && i <= 9)) continue;
      const a = ((i + 0.25) / (n * 2)) * TAU;
      out.push(P(arc(0.54, 0.58 + 0.03 * odd(i, 102), a, a + TAU / (n * 4), FLAT_FOOT, 0.016, { sz: 0.94 }), C(...CREAM)));
    }
    return out;
  }

  /** A line strung between two forked sticks before the wall, cloth drying on it: teal, rust, ochre, cream. */
  function campLine() {
    const wood = (n) => worn(WOOD, n, 0.3);
    const out = [];
    const z = 0.18;
    for (const s of [-1, 1]) {
      out.push(P(cyl(0.012, 0.018, 0.33, s * 0.43, 0.165, z, { seg: 5, rz: s * 0.06 }), wood(s + 2)));
      out.push(P(cyl(0.008, 0.01, 0.06, s * 0.452, 0.322, z, { seg: 4, rz: -s * 0.5 }), wood(s + 4)));
    }
    out.push(P(cyl(0.005, 0.005, 0.86, 0, 0.305, z, { seg: 4, rz: PI / 2 }), C(150, 130, 100)));
    const cloths = [[-0.31, 0.15, 0.19, TEAL], [-0.13, 0.17, 0.25, RUST], [0.07, 0.13, 0.15, CREAM], [0.26, 0.19, 0.22, STRAW]];
    cloths.forEach(([x, w, h, rgb], i) => {
      out.push(P(box(w, h, 0.014, x, 0.305 - h / 2, z + 0.005 * sway(i, 110)), worn(rgb, i, 0.14)));
      // (Folded over the line: a short fall behind.)
      out.push(P(box(w, h * 0.35, 0.012, x, 0.305 - h * 0.175, z - 0.016), worn(rgb, i + 5, 0.2)));
    });
    // A stripe woven into two of them, and a patch on a third.
    out.push(P(box(0.172, 0.035, 0.02, -0.13, 0.13, z), C(...CREAM)));
    out.push(P(box(0.192, 0.03, 0.02, 0.26, 0.16, z), C(...TEAL)));
    out.push(P(box(0.06, 0.05, 0.02, -0.33, 0.2, z), C(...RUST)));
    return out;
  }

  /** Bedding left where it was slept in: a striped blanket thrown back, a roll, a pillow, a bowl. */
  function campBedding() {
    const out = [];
    const stripes = [[0.12, RUST], [0.04, CREAM], [0.1, RUST], [0.05, TEAL], [0.12, RUST], [0.04, CREAM], [0.09, RUST]];
    let x = -0.28;
    stripes.forEach(([w, rgb], i) => {
      out.push(P(slab(w, 0.24 - 0.03 * odd(i, 120), FLAT_FOOT, 0.026 + 0.012 * odd(i, 121), x + w / 2, 0.01 * sway(i, 122), 0, undefined), worn(rgb, i, 0.16)));
      x += w;
    });
    // Thrown back over itself at one end: its teal underside.
    out.push(P(box(0.2, 0.03, 0.2, 0.2, 0.045, 0.03, 0.35), worn(TEAL, 9, 0.1)));
    out.push(P(cyl(0.042, 0.042, 0.27, -0.25, 0.046, 0.0, { seg: 7, rx: PI / 2 }), worn(STRAW, 3, 0.1)));
    out.push(P(cyl(0.044, 0.044, 0.04, -0.25, 0.046, 0.0, { seg: 7, rx: PI / 2 }), C(...TEAL)));
    out.push(P(ico(0.075, 0.032, 0.055, -0.12, 0.05, -0.02), C(...CREAM)));
    out.push(P(cyl(0.05, 0.03, 0.03, 0.1, 0.019, -0.19, { seg: 7 }), worn(WOOD, 4, 0.2)));
    out.push(P(cyl(0.04, 0.04, 0.006, 0.1, 0.034, -0.19, { seg: 7 }), C(184, 108, 60)));
    return out;
  }

  // ------------------------------------------------------------------ the crypt: navy, bone and a cold light

  const COLD = [118, 255, 214];
  const WITHERED = [124, 112, 52];

  /** A wreath gone dry: a ring of leaves about (x, y, z), lying, or stood up and leaning back by `lean`. */
  function wreath(r, x, y, z, lean, seed, bloom = [132, 44, 56]) {
    const out = [];
    const n = 9;
    const set = (g) => (lean == null ? g.translate(x, y, z) : stand(g, lean, x, y, z));
    out.push(P(set(kit.torus(r, 0.02 * (r / 0.12) + 0.006, 0, 0.02, lean == null ? 0 : -r)), C(70, 62, 34)));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      const c = odd(i, seed) < 0.3 ? worn(bloom, i, 0.2) : worn(i % 3 ? WITHERED : [96, 104, 58], i + seed, 0.3);
      // (Built lying in x and z; `stand` turns -z up.)
      out.push(P(set(octa(0.05 * (r / 0.12), 0.022, 0.034 * (r / 0.12), Math.cos(a) * r, 0.02, Math.sin(a) * r - (lean == null ? 0 : r))), c));
    }
    return out;
  }

  /** A low bier against the wall under a dark pall: navy, a pale stripe along and across it, its hem in rags, a dry wreath laid on it. */
  function cryptPall() {
    const out = [];
    const navy = (n) => worn(NAVY, n, 0.2);
    const pale = C(150, 206, 196);
    out.push(P(box(0.6, 0.11, 0.2, 0, 0.055, 0.29), C(150, 152, 158)));
    out.push(P(box(0.66, 0.03, 0.26, 0, 0.012, 0.29), C(120, 122, 130)));
    out.push(P(box(0.56, 0.02, 0.24, 0, 0.122, 0.29), navy(1)));
    // The falls of the pall: before, and at each end.
    const n = 6;
    for (let i = 0; i < n; i++) {
      const h = 0.05 + 0.07 * odd(i, 130);
      out.push(P(box(0.56 / n - 0.003, h, 0.014, -0.28 + (0.56 * (i + 0.5)) / n, 0.13 - h / 2, 0.412), i % 2 ? C(78, 92, 122) : navy(i + 2)));
    }
    for (const s of [-1, 1]) for (let i = 0; i < 2; i++) {
      const h = 0.05 + 0.06 * odd(i + s, 131);
      out.push(P(box(0.014, h, 0.115, s * 0.283, 0.13 - h / 2, 0.23 + 0.12 * i), navy(9 + i + s)));
    }
    out.push(P(box(0.57, 0.012, 0.016, 0, 0.128, 0.414), pale));
    out.push(P(box(0.56, 0.006, 0.04, 0, 0.135, 0.29), pale));
    out.push(P(box(0.045, 0.006, 0.24, -0.09, 0.135, 0.29), pale));
    out.push(P(box(0.045, 0.05, 0.016, -0.09, 0.105, 0.414), pale));
    out.push(...wreath(0.065, 0.12, 0.134, 0.29, null, 132));
    return out;
  }

  /** Wreaths left for the dead: one leaning on the wall, its ribbons faded, one fallen; dry petals about them. */
  function cryptWreath() {
    const out = [...wreath(0.12, -0.08, 0.012, 0.3, 0.42, 140), ...wreath(0.085, 0.24, 0.006, 0.32, null, 141, [150, 130, 160])];
    const ribbon = (n) => worn([122, 98, 164], n, 0.2);
    out.push(P(box(0.035, 0.16, 0.012, -0.11, 0.1, 0.27, 0).rotateZ(0.12), ribbon(1)));
    out.push(P(box(0.035, 0.13, 0.012, -0.04, 0.1, 0.275, 0).rotateZ(-0.16), ribbon(2)));
    out.push(P(slab(0.035, 0.12, FLAT_FOOT, 0.014, -0.15, 0.36, 0.5), ribbon(3)));
    for (let i = 0; i < 6; i++) out.push(P(slab(0.03, 0.022, FLAT_FOOT, 0.012, -0.3 + 0.62 * odd(i, 142), 0.24 + 0.18 * odd(i, 143), odd(i, 144) * 3, { sides: false }), worn([132, 44, 56], i, 0.3)));
    return out;
  }

  /** Bones on the floor in their dust: a skull, long bones crossed, ribs. */
  function cryptBones() {
    const bone = (n) => worn(BONE, n, 0.12);
    const out = [P(plate(blob(0.24, 9, 150, { sz: 0.85, rough: 0.3 }), FLAT_FOOT, 0.01), C(104, 110, 120))];
    out.push(P(ico(0.058, 0.052, 0.064, 0.02, 0.058, 0.03), bone(1)));
    out.push(P(box(0.07, 0.03, 0.05, 0.02, 0.018, 0.07, 0.2), bone(2)));
    for (const s of [-1, 1]) out.push(P(box(0.02, 0.022, 0.012, 0.02 + s * 0.024 + 0.012, 0.062, 0.088, 0.2), C(30, 34, 40)));
    [[-0.12, -0.06, 0.24, 0.5], [-0.1, -0.02, 0.22, -0.4], [0.15, -0.08, 0.18, 1.3], [0.1, 0.14, 0.16, 0.1]].forEach(([x, z, len, spin], i) => {
      out.push(P(rod(0.012, len, x, 0.022 + 0.012 * (i % 2), z, spin), bone(3 + i)));
      for (const s of [-1, 1]) out.push(P(ico(0.02, 0.017, 0.02, x + s * Math.cos(spin) * len / 2, 0.022 + 0.012 * (i % 2), z - s * Math.sin(spin) * len / 2), bone(8 + i)));
    });
    for (let i = 0; i < 4; i++) out.push(P(cyl(0.008, 0.008, 0.11, -0.14 + 0.035 * i, 0.03, 0.12, { seg: 4, rx: PI / 2 - 0.5, spin: 0.2 }), bone(12 + i)));
    return out;
  }

  /** Grave lights at the wall's foot: thin tapers in their spilt wax on a low stone, burning cold blue-green, and the pool of that light on the floor. */
  function cryptLights() {
    const Z = 0.3;
    const out = [P(plate(blob(0.17, 10, 160, { rough: 0.12, z: Z + 0.02 }), 0, 0.008, { sides: false }), C(22, 112, 98), 0.3)];
    out.push(P(box(0.26, 0.05, 0.15, 0, 0.025, Z - 0.04, 0.06), C(126, 130, 138)));
    out.push(P(plate(blob(0.09, 8, 161, { z: Z - 0.04, sz: 0.7 }), 0.05, 0.062), C(196, 226, 216)));
    [[0, -0.04, 0.15, 0.05], [-0.08, -0.03, 0.09, 0.05], [0.075, -0.05, 0.12, 0.05], [0.04, 0.08, 0.07, 0], [-0.06, 0.07, 0.1, 0]].forEach(([x, z, h, foot]) => {
      out.push(P(cyl(0.011, 0.014, h, x, foot + h / 2 + 0.008, Z + z, { seg: 5 }), C(206, 232, 222)));
      out.push(P(cone(0.014, 0.05, x, foot + h + 0.034, Z + z, { seg: 5 }), C(...COLD), 1));
    });
    return out;
  }

  // ------------------------------------------------------------------ the store: straw gold, plum and green

  const GRAIN = [244, 196, 62];
  const GLAZE = [48, 150, 104];

  /** A sack burst on its side and the grain run out of it in a heap. */
  function storeGrain() {
    const out = [P(plate(blob(0.24, 10, 170, { sz: 0.8, x: 0.03 }), FLAT_FOOT, 0.014), worn(GRAIN, 1, 0.1))];
    out.push(P(cone(0.15, 0.08, 0.05, 0.05, 0.02, { seg: 8 }), C(...GRAIN)));
    out.push(P(cone(0.08, 0.05, -0.04, 0.035, 0.09, { seg: 6 }), worn(GRAIN, 2, 0.2)));
    out.push(P(ico(0.13, 0.07, 0.085, -0.13, 0.066, -0.05), C(176, 142, 92)));
    out.push(P(cone(0.05, 0.07, -0.265, 0.07, -0.05, { seg: 5, rz: PI / 2 }), C(150, 118, 76)));
    out.push(P(cyl(0.05, 0.05, 0.016, -0.2, 0.07, -0.05, { seg: 6, rz: PI / 2 }), C(...PLUM)));
    for (let i = 0; i < 7; i++) out.push(P(box(0.02, 0.012, 0.014, 0.26 * sway(i, 171), 0.01, 0.2 * sway(i, 172) + 0.02, odd(i, 173) * 3), C(...GRAIN)));
    return out;
  }

  /** Sacks stacked against the wall, dyed and tied: ochre, green and plum. */
  function storeSacks() {
    const out = [];
    const sack = (x, y, z, k, rgb, n, band) => {
      out.push(P(ico(0.1 * k, 0.085 * k, 0.085 * k, x, y, z), worn(rgb, n, 0.12)));
      out.push(P(cone(0.04 * k, 0.06 * k, x + 0.02 * sway(n, 180), y + 0.1 * k, z, { seg: 5 }), worn(rgb, n + 1, 0.3)));
      out.push(P(cyl(0.03 * k, 0.03 * k, 0.012, x + 0.02 * sway(n, 180), y + 0.082 * k, z, { seg: 5 }), C(...band)));
    };
    sack(-0.2, 0.08, 0.26, 1, STRAW, 1, PLUM);
    sack(0, 0.08, 0.27, 1.05, [86, 142, 62], 3, CREAM);
    sack(0.21, 0.075, 0.26, 0.95, PLUM, 5, STRAW);
    sack(-0.1, 0.2, 0.25, 0.8, PLUM, 7, STRAW);
    sack(0.1, 0.2, 0.25, 0.8, STRAW, 9, PLUM);
    // One slumped before them.
    out.push(P(ico(0.1, 0.05, 0.07, 0.3, 0.045, 0.39), worn([86, 142, 62], 11, 0.12)));
    return out;
  }

  /** Bolts of dyed cloth stacked against the wall: plum, saffron and green; one run out over the floor, a folded pile beside. */
  function storeCloth() {
    const out = [];
    const bolt = (z, y, len, rgb, n, x = 0) => {
      out.push(P(cyl(0.052, 0.052, len, x, y, z, { seg: 8, rz: PI / 2 }), worn(rgb, n, 0.12)));
      for (const s of [-1, 1]) out.push(P(cyl(0.02, 0.02, 0.02, x + s * len / 2, y, z, { seg: 6, rz: PI / 2 }), worn(WOOD, n + s, 0.2)));
    };
    bolt(0.21, 0.054, 0.44, PLUM, 1);
    bolt(0.322, 0.054, 0.4, GRAIN, 3, -0.03);
    bolt(0.266, 0.146, 0.42, [56, 146, 86], 5, 0.02);
    // The saffron one has run out over the floor.
    out.push(P(slab(0.36, 0.1, FLAT_FOOT, 0.02, -0.03, 0.4), worn(GRAIN, 7, 0.1)));
    out.push(P(slab(0.3, 0.05, FLAT_FOOT, 0.02, -0.06, 0.455, 0.05), faded(GRAIN, 0.25)));
    [[CREAM, 0.03], [[56, 146, 86], 0.06], [PLUM, 0.09], [GRAIN, 0.12]].forEach(([rgb, y], i) => out.push(P(box(0.16, 0.03, 0.2, 0.36, y - 0.015, 0.27, 0.08 * sway(i, 190)), worn(rgb, 9 + i, 0.12))));
    return out;
  }

  /** Jars glazed green, yellow and plum, one on its side with its dye run out. */
  function storeJars() {
    const out = [];
    const jar = (x, z, k, rgb, n) => {
      out.push(P(cyl(0.062 * k, 0.04 * k, 0.085 * k, x, 0.0425 * k, z, { seg: 7 }), worn(rgb, n, 0.12)));
      out.push(P(cyl(0.034 * k, 0.062 * k, 0.05 * k, x, 0.11 * k, z, { seg: 7 }), worn(rgb, n + 1, 0.12)));
      out.push(P(cyl(0.044 * k, 0.034 * k, 0.022 * k, x, 0.146 * k, z, { seg: 7 }), C(...CREAM)));
    };
    jar(-0.07, -0.06, 1.25, GLAZE, 1);
    jar(0.08, -0.07, 1, GRAIN, 3);
    jar(-0.02, 0.07, 0.85, PLUM, 5);
    out.push(P(cyl(0.055, 0.036, 0.11, 0.11, 0.05, 0.08, { seg: 7, rz: 1.4, spin: -0.5 }), worn(GLAZE, 7, 0.1)));
    out.push(P(plate(blob(0.085, 7, 200, { x: 0.17, z: 0.13, sx: 1.2 }), FLAT_FOOT, 0.011), C(...PLUM)));
    return out;
  }

  /** Straw strewn over the floor, 0.6 from its middle. */
  function storeStraw() {
    const out = [];
    out.push(P(plate(blob(0.55, 14, 210, { rough: 0.24 }), FLAT_FOOT, 0.01), C(150, 122, 62)));
    for (const [x, z, r, n] of [[-0.2, -0.1, 0.2, 1], [0.18, 0.12, 0.22, 2], [0.1, -0.25, 0.12, 3], [-0.12, 0.26, 0.13, 4], [-0.38, 0.12, 0.08, 5]]) out.push(P(plate(blob(r, 8, 215 + n, { x, z, rough: 0.3 }), 0.01, 0.017, { sides: false }), worn(STRAW, n, 0.16)));
    for (let i = 0; i < 22; i++) {
      const a = odd(i, 211) * TAU;
      const r = 0.1 + 0.5 * odd(i, 212);
      out.push(P(slab(0.15 + 0.1 * odd(i, 213), 0.014, 0.017, 0.024, Math.cos(a) * r, Math.sin(a) * r, odd(i, 214) * PI, { sides: false }), worn([246, 218, 128], i, 0.2)));
    }
    return out;
  }

  // ------------------------------------------------------------------ the court: green, under the sky

  const MOSS = [56, 104, 44];
  const blade = (x, z, h, tilt, way, c) => P(cone(0.014, h, 0, h / 2, 0, { seg: 3 }).rotateZ(tilt).rotateY(way).translate(x, 0, z), c);
  /** A tuft of grass at (x, z): `n` blades leaning out. */
  function tuft(x, z, n, h, seed) {
    const out = [];
    for (let i = 0; i < n; i++) {
      const way = (i / n) * TAU + odd(i, seed);
      out.push(blade(x + Math.cos(way) * 0.012, z - Math.sin(way) * 0.012, h * (0.6 + 0.4 * odd(i, seed + 1)), -0.2 - 0.3 * odd(i, seed + 2), way, worn(i % 2 ? LEAF : [112, 178, 66], i + seed, 0.2)));
    }
    return out;
  }
  /** A flower at (x, z): a stem and a head. */
  const flower = (x, z, h, rgb) => [P(cyl(0.004, 0.005, h, x, h / 2, z, { seg: 3 }), C(...LEAF)), P(octa(0.022, 0.016, 0.022, x, h + 0.008, z), C(...rgb))];

  /** Weeds come up through the paving: tufts of grass in a little moss, flowers among them. */
  function courtWeeds() {
    return [
      P(plate(blob(0.17, 8, 220), FLAT_FOOT, 0.012), worn(MOSS, 1, 0.1)),
      ...tuft(-0.07, -0.03, 6, 0.21, 221), ...tuft(0.08, 0.02, 5, 0.17, 222), ...tuft(0, 0.1, 5, 0.14, 223), ...tuft(0.02, -0.11, 4, 0.12, 224),
      ...flower(0.12, 0.09, 0.13, [246, 212, 60]), ...flower(-0.11, 0.07, 0.1, [236, 236, 222]), ...flower(0.03, -0.04, 0.16, [206, 112, 196]), ...flower(-0.03, 0.14, 0.08, [246, 212, 60]),
    ];
  }

  /** Moss and grass spread over the paving, 0.45 from its middle, fallen leaves on it. */
  function courtMoss() {
    const out = [];
    // (One dark mat of it, lighter growth on that: a patch, not a cut-out.)
    out.push(P(plate(blob(0.4, 13, 230, { rough: 0.4, sz: 0.85 }), FLAT_FOOT, 0.009), C(42, 80, 36)));
    for (const [x, z, r, n] of [[-0.14, -0.05, 0.14, 1], [0.13, 0.07, 0.15, 2], [0.02, -0.17, 0.08, 3], [-0.05, 0.17, 0.09, 4]]) out.push(P(plate(blob(r, 7, 236 + n, { x, z, rough: 0.3 }), 0.009, 0.016, { sides: false }), worn([60, 104, 44], n, 0.2)));
    const fallen = [[204, 142, 40], [168, 84, 40], [226, 186, 60], [150, 60, 40]];
    for (let i = 0; i < 6; i++) {
      const a = odd(i, 231) * TAU;
      const r = 0.08 + 0.4 * odd(i, 232);
      out.push(P(slab(0.05, 0.03, 0.016, 0.023, Math.cos(a) * r * 0.8, Math.sin(a) * r * 0.7, odd(i, 233) * PI, { sides: false }), worn(fallen[i % 4], i, 0.2)));
    }
    out.push(...tuft(-0.16, 0.08, 4, 0.1, 234), ...tuft(0.2, -0.1, 4, 0.09, 235), ...flower(0.06, 0.16, 0.07, [236, 236, 222]));
    return out;
  }

  /** Rain standing in a hollow of the floor: the sky in it, a wet rim, moss at its edge, a leaf afloat. */
  function courtPuddle() {
    const out = [P(plate(blob(0.36, 11, 240, { sz: 0.8, rough: 0.18 }), FLAT_FOOT, 0.01), C(46, 52, 58))];
    out.push(P(plate(blob(0.29, 10, 241, { sz: 0.78, rough: 0.16 }), 0.01, 0.014, { sides: false }), C(104, 158, 196), 0.3));
    out.push(P(slab(0.07, 0.04, 0.014, 0.019, 0.08, -0.04, 0.7, { sides: false }), C(204, 142, 40)));
    out.push(P(slab(0.05, 0.03, 0.014, 0.019, -0.1, 0.07, 2, { sides: false }), C(168, 84, 40)));
    out.push(P(plate(blob(0.1, 6, 242, { x: -0.3, z: -0.1 }), FLAT_FOOT, 0.016), worn(MOSS, 2, 0.1)));
    out.push(P(plate(blob(0.08, 6, 243, { x: 0.3, z: 0.14 }), FLAT_FOOT, 0.016), worn([96, 150, 58], 3, 0.1)));
    out.push(...tuft(-0.31, -0.1, 4, 0.1, 244), ...tuft(0.31, 0.15, 3, 0.08, 245));
    return out;
  }

  /** Ivy over a length of wall: leaves along its top, down both its faces and out over the floor before it. */
  function courtIvy() {
    const out = [];
    const greens = [[52, 122, 50], [80, 152, 58], [112, 172, 68], [46, 104, 52]];
    // Where it climbs: [x, y, z, size].
    const spots = [];
    for (let i = 0; i < 8; i++) spots.push([-0.41 + 0.117 * i + 0.03 * sway(i, 250), 0.25 + 0.03 * odd(i, 251), 0.07 * sway(i, 252), 0.085]);
    for (let i = 0; i < 6; i++) spots.push([-0.4 + 0.16 * i + 0.04 * sway(i, 253), 0.07 + 0.12 * odd(i, 254), 0.14, 0.075]);
    for (let i = 0; i < 4; i++) spots.push([-0.33 + 0.22 * i + 0.04 * sway(i, 255), 0.08 + 0.12 * odd(i, 256), -0.14, 0.075]);
    for (let i = 0; i < 3; i++) spots.push([-0.28 + 0.26 * i + 0.05 * sway(i, 257), 0.02, 0.2 + 0.05 * odd(i, 258), 0.07]);
    spots.forEach(([x, y, z, k], i) => {
      const rgb = odd(i, 259) < 0.1 ? [158, 62, 40] : greens[Math.floor(odd(i, 260) * greens.length)];
      const up = Math.abs(z) > 0.1 && y > 0.04;
      out.push(P(ico(k, up ? k * 0.75 : k * 0.4, up ? k * 0.4 : k * 0.8, x, y, z), worn(rgb, i, 0.16)));
    });
    for (const [x, z] of [[-0.25, 0.14], [0.1, 0.14], [0.3, -0.14], [-0.1, -0.14]]) out.push(P(cyl(0.007, 0.01, 0.26, x, 0.13, z, { seg: 4, rz: 0.25 * sway(x * 10, 261) }), C(64, 52, 36)));
    return out;
  }

  /** A sapling that has found the gap between the stones and heaved them up: a thin crooked stem, a small crown of clear green. */
  function courtSapling() {
    const bark = (n) => worn([92, 72, 50], n, 0.2);
    const out = [P(plate(blob(0.15, 7, 270), FLAT_FOOT, 0.012), worn(MOSS, 1, 0.1))];
    out.push(P(cyl(0.016, 0.024, 0.17, 0.012, 0.085, 0, { seg: 5, rz: -0.14 }), bark(1)));
    out.push(P(cyl(0.011, 0.016, 0.14, 0.008, 0.225, 0.004, { seg: 5, rz: 0.24 }), bark(2)));
    out.push(P(cyl(0.007, 0.01, 0.1, 0.055, 0.23, -0.02, { seg: 4, rz: -0.8 }), bark(3)));
    out.push(P(cyl(0.007, 0.01, 0.09, -0.05, 0.2, 0.02, { seg: 4, rz: 0.9 }), bark(4)));
    [[-0.02, 0.345, 0, 0.085, 0.07], [0.1, 0.29, -0.03, 0.065, 0.05], [-0.09, 0.26, 0.03, 0.06, 0.048], [0.02, 0.3, 0.07, 0.055, 0.045]].forEach(([x, y, z, r, h], i) => {
      out.push(P(ico(r, h, r * 0.9, x, y, z), worn(i % 2 ? [112, 178, 66] : LEAF, i, 0.14)));
    });
    // The stones it has lifted.
    out.push(P(box(0.1, 0.02, 0.07, -0.09, 0.022, -0.04, 0.4).rotateZ(0.12), C(128, 122, 108)));
    out.push(P(box(0.08, 0.02, 0.07, 0.1, 0.02, 0.05, -0.3).rotateZ(-0.1), C(116, 110, 98)));
    out.push(...tuft(0.06, -0.08, 3, 0.08, 271), ...tuft(-0.07, 0.08, 3, 0.07, 272));
    return out;
  }

  return {
    chapelRunner, chapelBanner, chapelGlass, chapelKneeler,
    guardBanner, guardShields, guardRug, guardKit,
    campRug, campLine, campBedding,
    cryptPall, cryptWreath, cryptBones, cryptLights,
    storeGrain, storeSacks, storeCloth, storeJars, storeStraw,
    courtWeeds, courtMoss, courtPuddle, courtIvy, courtSapling,
  };
}
