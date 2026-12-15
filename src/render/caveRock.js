/**
 * The rock of a cave as one worn surface (glTerrain.js draws it in place of
 * hex slabs wherever the ground is `caveFloor` or `caveWall`, and only
 * there). Pure: states of hexes in, typed arrays out; tests/caveRock.test.js.
 *
 * Each hex that is known has a patch of small triangles. Every value of a
 * vertex is worked out from where it is in the world, never from which patch
 * asked, so patches meet without a seam and the hexes do not show:
 *
 *  - the **floor** is the round-ended strips that join the middles of
 *    neighbouring floor hexes, as wide as a hex and unevenly worn (`WORN`),
 *    so a tunnel winds and a chamber is a hollow;
 *  - past its edge the **rock** climbs in broken ledges;
 *  - what has fallen in (`RUBBLE`) is a low heap;
 *  - the **dark**: the rock goes black with distance from the floor and with
 *    height, and known floor goes black towards ground not yet seen. Nothing
 *    is drawn where nothing is known.
 *
 * **Rock never hides floor.** A vertex keeps, for twelve ways round
 * (`CLEAR_WAYS`), how far off known floor lies that way. The shader reads
 * the one that points away from the eye: rock with floor behind it may stand
 * no higher than the line of sight to that floor allows, so the near wall of
 * a passage is always cut down and the far one stands, however the map is
 * turned. Only known floor counts, so a low place gives nothing away.
 */
import { hashCoords } from '../core/hash.js';
import { BASE_HEX_SIZE } from './camera.js';
import { TILT_SQUASH } from './tiltView.js';

/** What a hex is to the rock: not known, floor, rock, floor that has fallen in. */
export const DARK = 0;
export const OPEN = 1;
export const ROCK = 2;
export const RUBBLE = 3;

const SQ3 = Math.sqrt(3);
const AROUND = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
const key = (q, r) => (q + 512) * 1024 + r + 512;

/** How far from the line between two middles the floor is worn: at least, and up to this much more (a hex is 0.866 to its side). */
export const WORN = Object.freeze({ least: 0.72, more: 0.3 });
/** How many ways round a vertex knows its clearance in, and the furthest it looks (hex sizes). */
export const CLEAR_WAYS = 12;
export const CLEAR_MAX = 3.4;
/** A floor hex, to what might stand before it: a circle this wide is kept in sight. */
const CLEAR_R = 0.98;
/** How fast rock may rise to either side of the line of sight to a floor hex, and past its middle (from PAST on): clearance to each hex size. */
const SIDE_RISE = 3.6;
const PAST = 0.3;
const PAST_RISE = 6;
const WAYS = Array.from({ length: CLEAR_WAYS }, (_, k) => [Math.cos((k * Math.PI * 2) / CLEAR_WAYS), Math.sin((k * Math.PI * 2) / CLEAR_WAYS)]);
/** Where the rock has gone black: from, to, in hex sizes past the floor's edge. */
const DARK_FROM = 0.55;
const DARK_TO = 1.4;

function vnoise(x, y, s) {
  const xi = Math.floor(x); const yi = Math.floor(y);
  const fx = x - xi; const fy = y - yi;
  const u = fx * fx * (3 - 2 * fx); const v = fy * fy * (3 - 2 * fy);
  const a = hashCoords(xi, yi, s); const b = hashCoords(xi + 1, yi, s);
  const c = hashCoords(xi, yi + 1, s); const d = hashCoords(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hexNorm = (dx, dz) => Math.max(Math.abs(dx), Math.abs(dx * 0.5 + dz * 0.8660254), Math.abs(-dx * 0.5 + dz * 0.8660254));

/** Distance from (px, pz) to the segment (ax, az)–(bx, bz). */
function toSegment(px, pz, ax, az, bx, bz) {
  const dx = bx - ax; const dz = bz - az;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(px - ax - dx * t, pz - az - dz * t);
}

/** What lies round hex (q, r), gathered once for all the points of its patch: the floor's strips, the dark hexes, the floor's middles. */
function around(q, r, stateOf) {
  const strips = []; const dark = []; const floors = []; const heaps = [];
  for (let dq = -3; dq <= 3; dq++) {
    for (let dr = Math.max(-3, -dq - 3); dr <= Math.min(3, -dq + 3); dr++) {
      const hq = q + dq; const hr = r + dr;
      const st = stateOf(hq, hr);
      const ring = Math.max(Math.abs(dq), Math.abs(dr), Math.abs(dq + dr));
      const x = SQ3 * (hq + hr / 2); const z = 1.5 * hr;
      if (st === DARK) { if (ring <= 1) dark.push([x, z]); continue; }
      if (st === ROCK) continue;
      if (st === OPEN) floors.push([x, z]);
      if (ring > 2) continue;
      if (st === RUBBLE) heaps.push([x, z]);
      let joined = 0;
      for (let k = 0; k < 6; k++) {
        const n = stateOf(hq + AROUND[k][0], hr + AROUND[k][1]);
        const nx = x + SQ3 * (AROUND[k][0] + AROUND[k][1] / 2); const nz = z + 1.5 * AROUND[k][1];
        // (Each strip once; but one end may be past what is gathered, so both its ends put it in.)
        if (n === OPEN || n === RUBBLE) { strips.push([x, z, nx, nz]); joined++; }
        // Floor goes on into the dark: the passage does not end where the light does.
        else if (n === DARK && st === OPEN) { strips.push([x, z, x + (nx - x) * 0.75, z + (nz - z) * 0.75]); joined++; }
      }
      if (!joined) strips.push([x, z, x + 1e-3, z]);
    }
  }
  return { strips, dark, floors, heaps };
}

/** How far past the floor's edge (x, z) is: below 0 on the floor, above it in the rock. */
function edgeAt(x, z, near) {
  let d = 9;
  for (const [ax, az, bx, bz] of near.strips) d = Math.min(d, toSegment(x, z, ax, az, bx, bz));
  const worn = WORN.least + WORN.more * (0.6 * vnoise(x * 1.15 + 3.7, z * 1.15, 611) + 0.4 * vnoise(x * 2.9, z * 2.9 + 8.1, 612));
  return d - worn;
}

/**
 * The floor's edge, for what stands along it (interiorCaves.js): `edge(x, z)` as `edgeAt`; `foot(h, way)` the point
 * on the line from the middle of floor hex `h` that way (radians) where the floor ends, `out` further on:
 * `{ x, z, d }` (d: how far from the middle), or null if it does not end within `most`.
 */
export function floorEdge(stateOf) {
  const kept = new Map();
  const nearOf = (q, r) => { const k = key(q, r); let n = kept.get(k); if (!n) kept.set(k, (n = around(q, r, stateOf))); return n; };
  const edge = (x, z) => {
    const r = Math.round(z / 1.5); const q = Math.round(x / SQ3 - r / 2);
    return edgeAt(x, z, nearOf(q, r));
  };
  const foot = (h, way, out = 0, most = 1.25) => {
    const cx = SQ3 * (h.q + h.r / 2); const cz = 1.5 * h.r;
    const near = nearOf(h.q, h.r);
    const ux = Math.cos(way); const uz = Math.sin(way);
    for (let d = 0.5; d <= most; d += 0.04) {
      if (edgeAt(cx + ux * d, cz + uz * d, near) >= 0) return { x: cx + ux * (d + out), z: cz + uz * (d + out), d: d + out };
    }
    return null;
  };
  return { edge, foot };
}

/**
 * How far off known floor lies, each of the twelve ways from (x, z): 0 on it, CLEAR_MAX with none. `floors`: [x, z]
 * middles. A floor hex counts in full straight behind, less to each side of it and hardly at all once the point is
 * past its middle, so rock rises by degrees from the near side of a passage to the far one and never in teeth.
 * Writes 12 values into `out`.
 */
export function clearances(x, z, floors, out = new Float32Array(CLEAR_WAYS)) {
  out.fill(CLEAR_MAX);
  for (const [fx, fz] of floors) {
    const vx = fx - x; const vz = fz - z;
    const dist2 = vx * vx + vz * vz;
    if (dist2 > (CLEAR_MAX + CLEAR_R) ** 2) continue;
    for (let k = 0; k < CLEAR_WAYS; k++) {
      const along = vx * WAYS[k][0] + vz * WAYS[k][1];
      if (along < -PAST - CLEAR_MAX / PAST_RISE) continue;
      const off2 = Math.max(0, dist2 - along * along);
      if (off2 > 3.1) continue;
      const off = Math.sqrt(off2);
      const half = off < CLEAR_R ? Math.sqrt(CLEAR_R * CLEAR_R - off2) : 0;
      const c = Math.max(0, along - half) + SIDE_RISE * Math.max(0, off - 0.92) + PAST_RISE * Math.max(0, -along - PAST);
      if (c < out[k]) out[k] = c;
    }
  }
  return out;
}

/**
 * Where the eye of a tilted view stands over the ground (tiltView.js `project`: every line of sight meets there),
 * in hex sizes: `x`, `z`; how far before the middle of the view it is (`dist`); and how much height hides a step of
 * ground there (`sight`). Further off than that it hides more ground, nearer less.
 */
export function eyeOf(view) {
  const unit = BASE_HEX_SIZE * view.zoom;
  const dist = view.P / unit;
  const a = view.angle ?? 0;
  return { x: view.cam.x / BASE_HEX_SIZE + Math.sin(a) * dist, z: view.cam.y / BASE_HEX_SIZE + Math.cos(a) * dist, dist, sight: view.squash ?? TILT_SQUASH };
}

/** A patch's points (as offsets from the middle) and triangles, `n` to a side. */
export function patchShape(n) {
  const pts = []; const index = []; const at = new Map();
  const corner = (k) => [Math.cos((Math.PI / 180) * (30 + 60 * k)), Math.sin((Math.PI / 180) * (30 + 60 * k))];
  const put = (x, z) => {
    const k = `${Math.round(x * 4096)},${Math.round(z * 4096)}`;
    if (!at.has(k)) { at.set(k, pts.length); pts.push([x, z]); }
    return at.get(k);
  };
  for (let k = 0; k < 6; k++) {
    const a = corner(k); const b = corner((k + 1) % 6);
    const p = (i, j) => put((a[0] * i + b[0] * j) / n, (a[1] * i + b[1] * j) / n);
    for (let i = 0; i < n; i++) {
      for (let j = 0; i + j < n; j++) {
        index.push(p(i, j), p(i, j + 1), p(i + 1, j));
        if (i + j < n - 1) index.push(p(i + 1, j), p(i, j + 1), p(i + 1, j + 1));
      }
    }
  }
  return { points: pts, index };
}

/** A point of the rock: where it is pushed to, how high it stands at most, how far past the floor's edge, its heap and its dark. */
function pointAt(px, pz, near, tall, o) {
  // Nothing of it lies on a grid: every point is pushed aside a little, more in the rock than on the floor.
  const e0 = edgeAt(px, pz, near);
  const push = 0.05 + 0.07 * smooth(-0.1, 0.3, e0);
  const x = px + (hashCoords(Math.round(px * 97), Math.round(pz * 97), 631) - 0.5) * push;
  const z = pz + (hashCoords(Math.round(px * 97), Math.round(pz * 97), 632) - 0.5) * push;
  const e = edgeAt(x, z, near);
  // The floor: worn, not level.
  let y = 0.05 * (vnoise(x * 1.7, z * 1.7, 621) - 0.35);
  if (e > 0) {
    // The rock climbs in ledges: how high in all, how steeply, and where the ledges lie, all by the place.
    const top = tall * (0.75 + 0.85 * vnoise(x * 0.55 + 5.1, z * 0.55, 622));
    const raw = top * (1 - Math.exp(-e / (0.24 + 0.34 * vnoise(x * 0.9, z * 0.9 + 4.4, 623))));
    const step = 0.26 + 0.2 * vnoise(x * 0.4, z * 0.4, 624);
    const t = raw / step + 0.6 * vnoise(x * 1.3, z * 1.3, 625);
    const ledged = (Math.floor(t) + smooth(0.35, 0.75, t - Math.floor(t)) - 0.6 * vnoise(x * 1.3, z * 1.3, 625)) * step;
    y += Math.max(0, 0.25 * raw + 0.75 * ledged) + 0.3 * smooth(0.05, 0.5, e) * (vnoise(x * 2.6, z * 2.6, 633) - 0.45) * tall;
  }
  // What came down: a heap, lumped, lowest at its edges.
  let heap = 0;
  for (const [hx, hz] of near.heaps) heap = Math.max(heap, 1 - smooth(0.45, 1.15, Math.hypot(x - hx, z - hz)));
  if (heap > 0) y = Math.max(y, heap * (0.08 + 0.34 * hashCoords(Math.round(px * 97), Math.round(pz * 97), 634) * (0.4 + 0.6 * vnoise(x * 1.9, z * 1.9, 626))));
  // The dark: deep in the rock, and towards what is not known.
  let dark = smooth(DARK_FROM, DARK_TO, e + 0.35 * (vnoise(x * 1.4, z * 1.4, 627) - 0.5));
  for (const [dx, dz] of near.dark) {
    const off = hexNorm(px - dx, pz - dz) - 0.8660254;
    dark = Math.max(dark, 1 - smooth(0.02, 0.4 + 0.4 * vnoise(x * 1.6, z * 1.6, 628), off));
  }
  o.x = x; o.y = y; o.z = z; o.e = e; o.heap = heap; o.dark = dark;
  return o;
}

/** Values of a patch, for one hex: `position` (3 a point), `aRock` (edge, heap, dark; 3), `aClear` (12, each 0…1 of CLEAR_MAX as a byte). */
function buildPatch(q, r, stateOf, shape, tall) {
  const near = around(q, r, stateOf);
  const n = shape.points.length;
  const position = new Float32Array(n * 3);
  const aRock = new Float32Array(n * 3);
  const aClear = new Uint8Array(n * CLEAR_WAYS);
  const clear = new Float32Array(CLEAR_WAYS);
  const cx = SQ3 * (q + r / 2); const cz = 1.5 * r;
  const o = {};
  for (let i = 0; i < n; i++) {
    // (Rounded, so the same point asked for by two patches is the same to the last bit.)
    const px = Math.round((cx + shape.points[i][0]) * 65536) / 65536;
    const pz = Math.round((cz + shape.points[i][1]) * 65536) / 65536;
    pointAt(px, pz, near, tall, o);
    position[i * 3] = o.x; position[i * 3 + 1] = o.y; position[i * 3 + 2] = o.z;
    aRock[i * 3] = o.e; aRock[i * 3 + 1] = o.heap; aRock[i * 3 + 2] = o.dark;
    clearances(o.x, o.z, near.floors, clear);
    for (let k = 0; k < CLEAR_WAYS; k++) aClear[i * CLEAR_WAYS + k] = Math.round((clear[k] / CLEAR_MAX) * 255);
  }
  return { position, aRock, aClear };
}

/**
 * The surface, kept between repaints: `update(cells, stateOf, veilOf)` gives its arrays and whether anything
 * changed. A step shows a few more hexes, and only the patches they touch are made again.
 * `detail`: triangles to a hex's side; `tall`: how high the rock stands (hex sizes, about).
 *  - `cells`: `[{ q, r }]`, whatever may be drawn; `stateOf(q, r)`: DARK, OPEN, ROCK or RUBBLE;
 *  - `veilOf(q, r)`: how far a hex is veiled (remembered ground), 0…1. It is blended between hexes, so the
 *    light's edge is soft.
 */
export function createCaveRock({ detail = 6, tall = 1 } = {}) {
  const shape = patchShape(detail);
  const per = shape.points.length;
  const patches = new Map();
  let room = 0;
  let out = null;
  let last = '';
  /** Rock further than this from any floor is the dark: it has no patch. */
  const byFloor = (q, r, stateOf) => {
    for (let dq = -1; dq <= 1; dq++) for (let dr = Math.max(-1, -dq - 1); dr <= Math.min(1, -dq + 1); dr++) { const s = stateOf(q + dq, r + dr); if (s === OPEN || s === RUBBLE) return true; }
    return false;
  };

  function grow(n) {
    room = Math.max(24, Math.ceil(n * 1.4));
    const index = new Uint32Array(room * shape.index.length);
    for (let p = 0; p < room; p++) for (let i = 0; i < shape.index.length; i++) index[p * shape.index.length + i] = p * per + shape.index[i];
    out = { index, position: new Float32Array(room * per * 3), aRock: new Float32Array(room * per * 3), aClear: new Uint8Array(room * per * CLEAR_WAYS), aVeil: new Float32Array(room * per), grown: true };
  }

  function update(cells, stateOf, veilOf = () => 0) {
    const wanted = [];
    let sign = '';
    for (const h of cells) {
      const st = stateOf(h.q, h.r);
      if (st === DARK || (st === ROCK && !byFloor(h.q, h.r, stateOf))) continue;
      wanted.push(h);
      sign += `${h.q},${h.r}:${st}${veilOf(h.q, h.r) > 0 ? 'v' : ''};`;
    }
    if (sign === last && out) return { ...out, count: wanted.length, vertices: wanted.length * per, indices: wanted.length * shape.index.length, changed: false };
    last = sign;
    if (!out || wanted.length > room) grow(wanted.length); else out.grown = false;
    let made = 0;
    const live = new Set();
    wanted.forEach((h, p) => {
      const k = key(h.q, h.r);
      live.add(k);
      let around3 = '';
      for (let dq = -3; dq <= 3; dq++) for (let dr = Math.max(-3, -dq - 3); dr <= Math.min(3, -dq + 3); dr++) around3 += stateOf(h.q + dq, h.r + dr);
      let patch = patches.get(k);
      if (!patch || patch.sign !== around3) { patch = { sign: around3, ...buildPatch(h.q, h.r, stateOf, shape, tall) }; patches.set(k, patch); made++; }
      out.position.set(patch.position, p * per * 3);
      out.aRock.set(patch.aRock, p * per * 3);
      out.aClear.set(patch.aClear, p * per * CLEAR_WAYS);
      // The veil, blended over the hexes round each point.
      const veils = [[0, 0], ...AROUND].map(([dq, dr]) => {
        const st = stateOf(h.q + dq, h.r + dr);
        return st === DARK ? null : [SQ3 * (h.q + dq + (h.r + dr) / 2), 1.5 * (h.r + dr), veilOf(h.q + dq, h.r + dr)];
      }).filter(Boolean);
      const flat = veils.every((v) => v[2] === veils[0][2]);
      for (let i = 0; i < per; i++) {
        let veil = veils[0][2];
        if (!flat) {
          const x = patch.position[i * 3]; const z = patch.position[i * 3 + 2];
          let sum = 0; let all = 0;
          for (const [vx, vz, v] of veils) { const w = Math.max(0, 1 - ((x - vx) ** 2 + (z - vz) ** 2) / 2.9) ** 2; sum += w * v; all += w; }
          if (all > 0) veil = sum / all;
        }
        out.aVeil[p * per + i] = veil;
      }
    });
    for (const k of patches.keys()) if (!live.has(k)) patches.delete(k);
    return { ...out, count: wanted.length, vertices: wanted.length * per, indices: wanted.length * shape.index.length, changed: true, made };
  }
  return { update };
}
