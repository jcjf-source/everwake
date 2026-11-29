/**
 * Colour within a hex: washes of lighter, darker, drier and lusher ground.
 *
 * Two fixed noise fields (the same for every world) run over the whole map.
 * Where a field is above a level, that part of the hex takes a wash; the
 * part is cut out of the hex along the level's contour. The fields are read
 * at map positions, so a contour that leaves one hex carries on in the
 * next: the ground reads as land with the grid laid over it, not as hexes
 * of one colour each. A wash never leaves its own hex, so nothing spills
 * onto other terrain or onto ground not yet seen.
 *
 * Looks only. Deterministic per tile, and worked out once for each.
 */
import { createNoise2D } from '../world/noise.js';

/** Below this on-screen hex size the washes are skipped. */
export const WASH_MIN_SIZE = 14;

/**
 * What each wash is filled with, by its index: pale and paler, dark and
 * darker (the second of each lies inside the first and adds to it), dry,
 * lush. All different strings, so each is its own fill.
 */
export const WASH_COLOURS = Object.freeze([
  'rgba(206,214,112,0.1)', 'rgba(214,220,128,0.11)',
  'rgba(6,26,12,0.15)', 'rgba(4,20,10,0.16)',
  'rgba(196,160,58,0.17)', 'rgba(8,66,40,0.2)',
]);

/** Ground that takes the light and dark washes; the green kinds also turn drier and lusher. */
const WASHED = new Set(['grassland', 'hills', 'sand', 'rocky', 'forest', 'denseForest']);
const GREEN = new Set(['grassland', 'hills', 'forest', 'denseForest']);

const SQRT3 = Math.sqrt(3);
/** The washes stop just short of the hex's edge, as its fill does. */
const REACH = 0.96;
const lightNoise = createNoise2D(7331);
const hueNoise = createNoise2D(1543);

// The hex as a mesh of 24 triangles (pointy-top, in units of hex size): each of the six
// centre-to-edge triangles split in four. Vertices are shared, so each is read once.
const VERTS = [];
const TRIS = [];
const CORNERS = [];
{
  const index = new Map();
  const vertex = (x, y) => {
    const key = `${Math.round(x * 1e4)},${Math.round(y * 1e4)}`;
    if (!index.has(key)) { index.set(key, VERTS.length); VERTS.push([x, y]); }
    return index.get(key);
  };
  const mid = (a, b) => vertex((VERTS[a][0] + VERTS[b][0]) / 2, (VERTS[a][1] + VERTS[b][1]) / 2);
  const centre = vertex(0, 0);
  for (let k = 0; k < 6; k++) {
    const a = ((60 * k - 30) * Math.PI) / 180;
    CORNERS.push(vertex(Math.cos(a) * REACH, Math.sin(a) * REACH));
  }
  for (let k = 0; k < 6; k++) {
    const [a, b, c] = [centre, CORNERS[k], CORNERS[(k + 1) % 6]];
    const [ab, bc, ca] = [mid(a, b), mid(b, c), mid(c, a)];
    TRIS.push([a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca]);
  }
}

const NONE = Object.freeze([]);
const known = new WeakMap();

/**
 * The washes on a tile: `[{ wash, points }]`, `wash` an index into
 * WASH_COLOURS and `points` a polygon's corners as `[x, y]` from the hex's
 * centre in units of hex size (pointy-top).
 */
export function groundWashes(tile) {
  if (!WASHED.has(tile.terrain)) return NONE;
  const had = known.get(tile);
  if (had) return had;
  const ox = SQRT3 * (tile.q + tile.r / 2);
  const oy = 1.5 * tile.r;
  const light = new Array(VERTS.length);
  const hue = new Array(VERTS.length);
  const green = GREEN.has(tile.terrain);
  for (let v = 0; v < VERTS.length; v++) {
    const x = ox + VERTS[v][0];
    const y = oy + VERTS[v][1];
    light[v] = lightNoise(x * 0.62, y * 0.62) + 0.45 * lightNoise(x * 1.5 + 17.3, y * 1.5 - 8.1);
    if (green) hue[v] = hueNoise(x * 0.34 + 5.2, y * 0.34 + 9.7) + 0.4 * hueNoise(x * 0.95 - 3.3, y * 0.95 + 21.9);
  }
  const out = [];
  cut(out, 0, light, 1, 0.1);
  cut(out, 1, light, 1, 0.34);
  cut(out, 2, light, -1, 0.1);
  cut(out, 3, light, -1, 0.34);
  if (green) {
    cut(out, 4, hue, 1, 0.2);
    cut(out, 5, hue, -1, 0.2);
  }
  known.set(tile, out);
  return out;
}

/** Adds to `out` the part of the hex where `sign * values` is above `level`. */
function cut(out, wash, values, sign, level) {
  const f = values.map((v) => sign * v - level);
  let above = 0;
  for (const v of f) if (v > 0) above++;
  if (above === 0) return;
  if (above === f.length) {
    out.push({ wash, points: CORNERS.map((c) => VERTS[c]) });
    return;
  }
  for (const tri of TRIS) {
    const points = [];
    for (let i = 0; i < 3; i++) {
      const a = tri[i];
      const b = tri[(i + 1) % 3];
      if (f[a] > 0) points.push(VERTS[a]);
      if ((f[a] > 0) !== (f[b] > 0)) {
        const t = f[a] / (f[a] - f[b]);
        points.push([VERTS[a][0] + (VERTS[b][0] - VERTS[a][0]) * t, VERTS[a][1] + (VERTS[b][1] - VERTS[a][1]) * t]);
      }
    }
    if (points.length >= 3) out.push({ wash, points });
  }
}
