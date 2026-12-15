/**
 * The main map's terrain drawn with WebGL (three.js, vendored): lit slabs
 * with soil sides, water (one surface over all the water in view, its
 * depth and shores running on across hexes, light playing on the shallows,
 * foam lapping at known shores, the low sun glittering on its waves), trees that
 * sway, and broken rock peaks, all casting shadows.
 *
 * It replaces the tilted view's three lower canvases (water, ground,
 * standing things) with one. The camera is tiltView's projection as a
 * matrix (glCamera.js), so everything lands exactly where the 2D overlays
 * on the main canvas and the hit-testing expect (tiltRenderer.drawTiltOverlays).
 *
 * The frame may also carry `figures` and `clearings` (figurePlace.js): the
 * player, enemies, sites and sanctuary are then drawn as 3D models
 * (glFigures.js), and nothing grows where a site's model stands.
 *
 * Scene space is in hex sizes, y up (see glCamera.js). Every kind of thing
 * is one instanced mesh, filled from the frame's cells on a full repaint
 * (`draw`) when the meshes would not come out the same as they are (`terrain`:
 * the fog, the weather or the zoom's detail changed, or the view has moved
 * past what was filled); the figures are placed on every repaint. Between
 * repaints `render` only moves time on, for the water and the wind.
 *
 * The fog is kept as in the 2D view: unknown hexes are all the same low,
 * dark slab, a few rings deep and fading out; remembered ground is veiled
 * towards the background and nothing on it gives away more than its terrain.
 * Nothing here reads beyond the frame it is given.
 *
 * A frame may say it is `inside` (0 … 1: under ground, where the day's light
 * does not reach): the inside of a cave (main.js, systems/interior.js) and a
 * fight in one. Such a frame may also give `unknownHeight` (how high the
 * unknown stands, world units: under ground the dark is rock, not low ground)
 * and `lamp` (`{ reach, power }`: how far the wanderer's lantern throws its
 * light, in hexes, and how strongly, where it is the only light there is).
 * A frame inside with an `interiorScene` (figurePlace.js) also has its air
 * (interiorAir.js: motes, the floor's mist, a ruin's shaft of daylight, the
 * heart's beat), and the sky's light inside takes the place's grade
 * (interiorAir.js `AIR_SETS`: cold in a cave, warm in a ruin).
 */
import * as THREE from '../vendor/three.module.min.js';
import { FOG } from '../world/mapMemory.js';
import { fogRings, fogKey } from './fogArt.js';
import { dayLightAt, DEFAULT_TURN } from './dayLight.js';
import { hashCoords } from '../core/hash.js';
import { BASE_HEX_SIZE } from './camera.js';
import { terrainHeight, UNKNOWN_HEIGHT, isWaterTerrain, TILT_SQUASH } from './tiltView.js';
import {
  tileColour, EDGE_NEIGHBOURS, SOIL_MIX, UNKNOWN_TOP, UNKNOWN_FADE_RINGS, unknownVeil,
  WATER_CALM, WATER_STORM, REMEMBERED_MIX, RIDGE_WAYS,
} from './tiltRenderer.js';
import { glClipMatrix } from './glCamera.js';
import { colour, extend, lin, merge, Pool } from './glKit.js';
import { createFigures } from './glFigures.js';
import { createGlWeather } from './glWeather.js';
import { createInteriorAir } from './interiorAir.js';
import { ruinPlan, RUIN_ARENA } from './interiorRuins.js';
import { TERRAIN_COLORS } from './terrainStyle.js';
import { createGlCave } from './glCave.js';
import { darkCorners, DARK_INSIDE } from './insideDark.js';
import { qualityProfile } from '../core/quality.js';

/** The depth, in scene units, that each depth level (0 shallow at a shore, 1 shallow, 2 deep beside shallows or land, 3 open deep) stands for. */
const LEVEL_DEPTH = [0.25, 0.6, 1.1, 1.8];
/** The open sea's colour, calm and in a storm (beyond tiltRenderer.js WATER_CALM / WATER_STORM's deepest). */
const SEA_CALM = [15, 41, 70];
const SEA_STORM = [20, 37, 54];
/** Open water goes on deepening this many rings out from the nearest shallows or land (ringsToShore), by OPEN_STEP a ring. */
export const OPEN_RINGS = 6;
const OPEN_STEP = 0.45;
/** How open the open water within two rings must be (rings: none … all) for a point to be the sea's (aSea 0 … 1). */
const SEA_RINGS = [1, 3];
/** A water hex's depth: its level's, and open deep water (level 3) deeper with every ring it lies from shallows or land. */
const depthOf = (w) => (w.level < 3 ? LEVEL_DEPTH[w.level] : LEVEL_DEPTH[3] + OPEN_STEP * ((w.open ?? 2) - 2));
/** How far out a water hex's open water lies (rings), for the sea: none for shallows. */
const openOf = (w) => (w.level < 2 ? 0 : w.level === 2 ? 1 : w.open ?? 2);

const SQ3 = Math.sqrt(3);
const AROUND = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
// Outward unit normal for each of a hex's six edges (matching AROUND); edge distance from centre is SQ3/2.
const EDGE_NORM = [
  [1, 0], [0.5, -0.8660254], [-0.5, -0.8660254],
  [-1, 0], [-0.5, 0.8660254], [0.5, 0.8660254],
];
// A hex's three edge directions (each with its opposite): a point's distance to a hex is in the hex's own measure.
const AXES = [[1, 0], [0.5, 0.8660254], [-0.5, 0.8660254]];
/**
 * How many rings out from `h` the nearest hex that `isShore` owns lies: 1 … `max` (`max` with none nearer).
 * The hex `isShore` is handed is reused, so it must not keep it.
 */
export function ringsToShore(h, isShore, max) {
  const probe = { q: 0, r: 0 };
  for (let n = 1; n < max; n++) {
    let q = h.q + AROUND[4][0] * n;
    let r = h.r + AROUND[4][1] * n;
    for (let side = 0; side < 6; side++) {
      for (let i = 0; i < n; i++) {
        probe.q = q; probe.r = r;
        if (isShore(probe)) return n;
        q += AROUND[side][0]; r += AROUND[side][1];
      }
    }
  }
  return max;
}
const hexNorm = (dx, dz) => Math.max(Math.abs(dx), Math.abs(dx * 0.5 + dz * 0.8660254), Math.abs(-dx * 0.5 + dz * 0.8660254));

/** Points a water hex's top is cut at, and the triangles between them. */
export const WATER_POINTS = 19;
export const WATER_INDICES = 72;
/**
 * A water hex's top: its centre (0), six corners (1–6), the six points half way out to them (7–12)
 * and the six middles of its edges (13–18), as offsets from the centre; and its 24 triangles (each
 * of its six sectors cut in four) as indices into them, wound to face up.
 */
const WATER_TOP = (() => {
  const corners = Array.from({ length: 6 }, (_, k) => [Math.cos((Math.PI / 180) * (30 + 60 * k)), Math.sin((Math.PI / 180) * (30 + 60 * k))]);
  const points = [
    [0, 0],
    ...corners,
    ...corners.map(([x, z]) => [x / 2, z / 2]),
    ...corners.map(([x, z], k) => [(x + corners[(k + 1) % 6][0]) / 2, (z + corners[(k + 1) % 6][1]) / 2]),
  ];
  const order = [];
  for (let k = 0; k < 6; k++) {
    const k1 = (k + 1) % 6;
    // C, cb, ca · ca, ab, A · cb, B, ab · ca, cb, ab (counter-clockwise seen from above).
    order.push(0, 7 + k1, 7 + k, 7 + k, 13 + k, 1 + k, 7 + k1, 1 + k1, 13 + k, 7 + k, 7 + k1, 13 + k);
  }
  return { points, order };
})();

/** Buffers for the surface of up to `hexes` water hexes (waterSurfaceArrays fills them). The index never changes. */
export function waterSurfaceBuffers(hexes) {
  const points = hexes * WATER_POINTS;
  const normal = new Float32Array(points * 3);
  for (let i = 1; i < normal.length; i += 3) normal[i] = 1;
  const index = new Uint32Array(hexes * WATER_INDICES);
  for (let n = 0; n < hexes; n++) {
    for (let i = 0; i < WATER_INDICES; i++) index[n * WATER_INDICES + i] = n * WATER_POINTS + WATER_TOP.order[i];
  }
  return {
    hexes, index, normal,
    position: new Float32Array(points * 3),
    aVeil: new Float32Array(points), aShoreD: new Float32Array(points), aDepth: new Float32Array(points),
    aSea: new Float32Array(points),
    aShoreDir: new Float32Array(points * 2),
  };
}

/**
 * The water's surface as one mesh: each water hex's top cut into 24 triangles (its six sectors, each
 * in four) over 19 points, every point given its values from where it is in the world, so the same
 * point on two hexes gets the same values and nothing shows where they meet. `waters`:
 * `[{ h, x, z, level, veil, open }]` (`open`: an open deep hex's rings to the nearest shallows or land,
 * ringsToShore; 2 if not given; each is also given `sea` here); `isLand(hex)`: known land (the foam and shallows run along it only; a
 * shore in fog is not given away; the hex it is handed is reused, so it must not keep it).
 * Fills `into` (waterSurfaceBuffers, with room for every hex of `waters`) or new buffers of the
 * exact size, and returns them:
 *  - position, normal (up), index (three a triangle);
 *  - aVeil: the veil of the water hexes the point is on, averaged;
 *  - aShoreD: its distance to known land within two rings (in the hex measure, 0 at land's edge, capped at 2);
 *  - aDepth: how deep it is, for the colour (light is absorbed with depth): the depth of its hexes (depthOf:
 *    their level's, open water deeper ring by ring out to OPEN_RINGS), averaged, and within two rings of land
 *    never more than the shore allows (0.12 + 1.1 × aShoreD), so it shoals smoothly to land. A point half way
 *    out to a corner is half way between the centre's and the corner's, so depth runs on with no flat middle;
 *  - aSea: how much it is the sea's (0 a pond, a river, a narrow sound … 1 the open sea), from the most open
 *    water within two rings of its hexes (SEA_RINGS), so a sea's shallows are the sea's too: the swell runs
 *    in them and breaks on their shores, and a lake lies still;
 *  - aShoreDir (2 a point): the way to the nearest known land, a unit vector, or 0 with none near
 *    (foam and waves run towards the shore).
 * This runs on every repaint of the terrain that has water in it, so it allocates little: typed
 * arrays throughout, and each point's values worked out once however many hexes share it.
 */
export function waterSurfaceArrays(waters, isLand, into = null) {
  const out = into ?? waterSurfaceBuffers(waters.length);
  if (out.hexes < waters.length) throw new RangeError(`room for ${out.hexes} water hexes, ${waters.length} given`);
  const byKey = new Map();
  for (const w of waters) byKey.set(w.h.q * 65536 + w.h.r, w);
  // A point's values, worked out by the first hex to reach it: key → its place in `vals` (5 a point).
  const seen = new Map();
  const vals = new Float64Array(waters.length * WATER_POINTS * 6);
  // How much each hex is the sea's: the most open water within two rings of it.
  for (const w of waters) {
    let most = openOf(w);
    for (let dq = -2; dq <= 2 && most < SEA_RINGS[1]; dq++) {
      for (let dr = Math.max(-2, -dq - 2); dr <= Math.min(2, -dq + 2); dr++) {
        const n = byKey.get((w.h.q + dq) * 65536 + w.h.r + dr);
        if (n && openOf(n) > most) most = openOf(n);
      }
    }
    w.sea = Math.min(1, Math.max(0, (most - SEA_RINGS[0]) / (SEA_RINGS[1] - SEA_RINGS[0])));
  }
  // The depth and sea of the water hexes a point is on (one inside a hex, two on an edge, up to three at a corner).
  let onDepth = 0; let onSea = 0; let onVeil = 0;
  const over = (px, pz) => {
    let n = 0; onDepth = 0; onSea = 0; onVeil = 0;
    for (const t of touch) {
      if (hexNorm(px - t.x, pz - t.z) > 0.8661) continue;
      n += 1; onVeil += t.veil; onDepth += depthOf(t); onSea += t.sea;
    }
    onDepth /= n; onSea /= n; onVeil /= n;
  };
  let used = 0;
  const landX = new Float64Array(18);
  const landZ = new Float64Array(18);
  const touch = [];
  const probe = { q: 0, r: 0 };
  const { position, aVeil, aShoreD, aDepth, aShoreDir, aSea } = out;
  for (let wi = 0; wi < waters.length; wi++) {
    const w = waters[wi];
    // Known land within two rings: the shore this hex's points may be near.
    let lands = 0;
    for (let dq = -2; dq <= 2; dq++) {
      for (let dr = Math.max(-2, -dq - 2); dr <= Math.min(2, -dq + 2); dr++) {
        if (!dq && !dr) continue;
        probe.q = w.h.q + dq; probe.r = w.h.r + dr;
        if (!isLand(probe)) continue;
        landX[lands] = SQ3 * (probe.q + probe.r / 2); landZ[lands] = 1.5 * probe.r;
        lands += 1;
      }
    }
    touch.length = 0;
    touch.push(w);
    for (const [dq, dr] of AROUND) { const n = byKey.get((w.h.q + dq) * 65536 + w.h.r + dr); if (n) touch.push(n); }
    for (let p = 0; p < WATER_POINTS; p++) {
      const px = w.x + WATER_TOP.points[p][0];
      const pz = w.z + WATER_TOP.points[p][1];
      // A number, not a string: this runs for every point of every repaint. (Points fall on a 1/4 grid.)
      const key = Math.round(px * 1024) * 4194304 + Math.round(pz * 1024);
      let at = seen.get(key);
      if (at === undefined) {
        // The nearest known land, and the way to it: across the edge of that hex that faces the point.
        let d = 2; let sx = 0; let sz = 0;
        for (let i = 0; i < lands; i++) {
          const dx = px - landX[i]; const dz = pz - landZ[i];
          const e = Math.max(0, hexNorm(dx, dz) - 0.8660254);
          if (e >= d) continue;
          d = e;
          let best = 0; let bx = 0; let bz = 0;
          for (const [ax, az] of AXES) { const along = dx * ax + dz * az; if (Math.abs(along) > Math.abs(best)) { best = along; bx = ax; bz = az; } }
          const s = best > 0 ? -1 : 1;
          sx = bx * s; sz = bz * s;
        }
        over(px, pz);
        let depth = onDepth; let sea = onSea;
        const veil = onVeil;
        if (p >= 7 && p <= 12) {
          // Half way out to a corner: half way between the centre's values and the corner's.
          over(w.x + WATER_TOP.points[p - 6][0], w.z + WATER_TOP.points[p - 6][1]);
          depth = (depth + onDepth) / 2; sea = (sea + onSea) / 2;
        }
        at = used;
        used += 6;
        vals[at] = d; vals[at + 1] = veil; vals[at + 2] = d < 2 ? Math.min(depth, 0.12 + 1.1 * d) : depth; vals[at + 3] = sx; vals[at + 4] = sz;
        vals[at + 5] = sea;
        seen.set(key, at);
      }
      const v = wi * WATER_POINTS + p;
      position[v * 3] = px; position[v * 3 + 1] = 0; position[v * 3 + 2] = pz;
      aShoreD[v] = vals[at]; aVeil[v] = vals[at + 1]; aDepth[v] = vals[at + 2];
      aShoreDir[v * 2] = vals[at + 3]; aShoreDir[v * 2 + 1] = vals[at + 4];
      aSea[v] = vals[at + 5];
    }
  }
  return out;
}

/**
 * How many hexes past the screen's edge the terrain is filled, at an on-screen hex size: enough that
 * a pan or a walk goes a little way before the meshes must be rebuilt (createGlTerrain keeps them
 * meanwhile), more at small sizes, where a pan crosses hexes fastest.
 */
export const terrainPadding = (size) => Math.max(2, Math.min(6, Math.round(110 / size)));

/** Frames per second for the water and the wind between repaints. */
export const GL_AMBIENT_FPS = 30;
/**
 * The most device pixels per CSS pixel the terrain is drawn at. The scene (shadows included) is redrawn
 * 30 times a second for the water and wind, so on a touch screen, which is a phone's or a tablet's GPU
 * on a dense display, 1.5 (antialiased) is kept: about half the pixels of 2, and hard to tell apart.
 */
const MAX_RATIO = globalThis.matchMedia?.('(pointer: coarse)').matches ? 1.5 : 2;

const TAU = Math.PI * 2;
/** Below this on-screen hex size nothing stands on the ground; below FULL_PROP_SIZE there are fewer, larger trees. */
const PROP_MIN_SIZE = 10;
const FULL_PROP_SIZE = 18;
/** The game's flat fills, scaled to sit under real lighting. */
const LIFT = 0.9;
const GREEN = new Set(['grassland', 'hills', 'forest', 'denseForest']);
const BG = [14, 20, 22];
const BG_LAND = colour(...BG);
const BG_INSIDE = colour(...DARK_INSIDE);
/** How much of what is left of the sun inside reaches a cave: a trace, so the rock keeps its shape out of the lantern's light. */
const CAVE_SUN = 0.12;
/** And more of the sky's even light, in its place: what is known stays readable out of the lantern's reach. */
const CAVE_SKY = 1.7;
const NO_DARK = { a: [0, 0, 0], b: [0, 0, 0] };

// Value noise for building the peak shapes (once, at start-up).
function vnoise(x, y, s) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const fx = x - xi;
  const fy = y - yi;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const a = hashCoords(xi, yi, s);
  const b = hashCoords(xi + 1, yi, s);
  const c = hashCoords(xi, yi + 1, s);
  const d = hashCoords(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const fbm = (x, y, s) => (vnoise(x, y, s) + 0.5 * vnoise(x * 2.1, y * 2.1, s + 1) + 0.25 * vnoise(x * 4.3, y * 4.3, s + 2)) / 1.75;

const NOISE = `
  float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
  float fbm(vec2 p){ return (vn(p) + 0.5 * vn(p * 2.03 + 7.1) + 0.25 * vn(p * 4.1 + 3.3)) / 1.75; }
`;
/** Inside a ruin, what a hex's `aGround.x` says it is: paving, paving within a wall's hex (interiorRuins.js), or the earth the walls stand in. */
const PAVED = -1;
const PAVED_PART = -2;
const RUIN_EARTH = -3;
/**
 * The ground inside a ruin, for the land's shader (`c` from `base`): flagstones in courses that run the way of their
 * room (`vGround.y`) and on across the hexes, no two of a tone, some cracked, some gone to the dirt under them in worn
 * patches; the hexes are a fine line let into the paving. Or the dark earth round the building, strewn with chips.
 */
const RUIN_GROUND = `
  if (vUp < 0.5) {
    // The side of the footing: rough courses.
    c = base * (0.5 + 0.3 * vn(vec2(dot(p, vec2(1.3, 0.7)) * 3.0, floor(vWp.y * 9.0) * 3.1)));
  } else if (vGround.x < -2.5) {
    float lumps = fbm(p * 2.3);
    float chips = vn(p * 13.0) * vn(p * 7.0 + 5.1);
    c = base * (0.62 + 0.6 * lumps);
    c = mix(c, base * 1.9, smoothstep(0.46, 0.62, chips) * 0.7);
    c *= 0.9 + 0.2 * vn(p * 29.0);
  } else {
    float ca = cos(vGround.y); float sa = sin(vGround.y);
    vec2 q = vec2(p.x * ca + p.y * sa, p.y * ca - p.x * sa);
    q += (vec2(vn(p * 2.6), vn(p * 2.6 + 9.0)) - 0.5) * 0.05;
    const float ROW = 0.433;
    float row = floor(q.y / ROW);
    float wide = 0.5 + 0.32 * h21(vec2(row, 3.7));
    float along = q.x / wide + h21(vec2(row, 8.1));
    float col = floor(along);
    vec2 cell = vec2(col, row);
    // How far in from the stone's four sides (hex sizes), and whether the near side is the one that takes the light.
    float fx = (along - col) * wide; float fy = q.y - row * ROW;
    float edge = min(min(fx, wide - fx), min(fy, ROW - fy));
    float aa = fwidth(q.y) * 0.9 + 0.004;
    float tone = h21(cell + 0.5);
    float wear = fbm(p * 0.55 + 4.0);
    vec3 stone = base * (0.8 + 0.34 * tone) * mix(vec3(1.04, 1.0, 0.93), vec3(0.94, 1.0, 1.04), h21(cell + 7.5));
    stone *= 0.86 + 0.28 * vn(p * 5.0 + tone * 9.0);
    stone *= 1.0 + (0.22 * vn(p * 31.0) - 0.11) * uDetail;
    // A lit arris along the far edges and a dark one along the near: the stones are worn proud of their joints.
    stone *= 1.0 + 0.16 * uDetail * (smoothstep(0.05, 0.02, min(fx, fy)) - smoothstep(0.05, 0.02, min(wide - fx, ROW - fy)));
    // Now and then a stone is cracked across.
    float crack = abs(fy - ROW * 0.5 + (vn(vec2(fx * 7.0 + tone * 40.0, row)) - 0.5) * 0.22 - (fx - wide * 0.5) * (tone - 0.5) * 1.6);
    float cracked = step(0.88, h21(cell + 2.2)) * uDetail;
    stone *= 1.0 - 0.45 * cracked * smoothstep(0.008 + aa, 0.004, crack);
    vec3 dirt = vec3(0.082, 0.068, 0.05) * (0.7 + 0.6 * vn(p * 11.0)) * (0.85 + 0.3 * vn(p * 37.0));
    float joint = 0.006 + 0.026 * wear * vn(p * 6.0 + 2.0);
    float gap = 1.0 - smoothstep(joint, joint + aa + 0.008, edge);
    // Where the floor is most worn, stones have gone, and the dirt lies over the edges of others.
    float worn = vn(vec2((col + 0.5) * wide, row * ROW) * 0.8 + 4.0);
    float gone = step(0.95 - 0.36 * smoothstep(0.55, 0.85, worn), h21(cell + 4.4));
    float drift = smoothstep(0.58, 0.78, fbm(p * 1.4 + 21.0)) * 0.65;
    c = mix(stone, dirt, max(max(gap * 0.68, gone * smoothstep(0.02, 0.05, edge + 0.03 * vn(p * 9.0)) * 0.85), drift * (0.45 + 0.55 * vn(p * 8.0))));
    if (vGround.x > -1.5) {
      // The hexes: a fine inlaid line, so a step can be judged, and no more.
      vec2 a = abs(vLp.xz);
      float d = max(a.x, a.x * 0.5 + a.y * 0.866);
      float inlay = smoothstep(0.838 - aa, 0.842, d);
      c = mix(c, base * 1.12 * (0.75 + 0.5 * vn(p * 9.0)), inlay * 0.5 * (1.0 - 0.6 * smoothstep(0.55, 0.8, vn(p * 2.1 + 31.0))));
      c *= 1.0 - 0.3 * smoothstep(0.822 - aa, 0.828, d) * (1.0 - inlay);
    }
  }`;
/** Position in the scene and within the mesh, and whether the face looks up. */
const PLACE_DECL = 'varying vec3 vWp; varying vec3 vLp; varying float vUp;';
const PLACE = `
  vLp = position; vUp = normal.y;
  vec4 wp4 = vec4(position, 1.0);
  #ifdef USE_INSTANCING
    wp4 = instanceMatrix * wp4;
  #endif
  vWp = (modelMatrix * wp4).xyz;`;
/** Things that bend east with the wind: a gentle sway when calm, gusts rolling across in a storm. */
const WIND = `
  vec4 mvPosition = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    mvPosition = instanceMatrix * mvPosition;
    vec2 at = instanceMatrix[3].xz;
    float tall = length(instanceMatrix[1].xyz);
    // Tall ancient trees bend with heavier, stiffer timber instead of whipping or collapsing in a storm.
    float sway = sqrt(tall);
    float ph = at.x * 1.7 + at.y * 2.3;
    float gust = sin(uTime * 2.1 - at.x * 0.55 + at.y * 0.25) * 0.5 + 0.5;
    float calm = 0.05 * sin(uTime * 1.1 - at.x * 0.4 + at.y * 0.2) + 0.03 * sin(uTime * 1.9 + ph);
    float wild = 0.16 + 0.26 * gust * gust + 0.07 * sin(uTime * 3.3 + ph) + 0.03 * sin(uTime * 9.0 + ph * 3.0);
    float lean = mix(calm, wild, uStorm) * sway * uWind;
    float bend = position.y * position.y;
    mvPosition.x += lean * bend;
    mvPosition.z += mix(0.02, 0.06, uStorm) * sin(uTime * 2.6 + ph * 1.3) * sway * bend * uWind;
    mvPosition.y -= lean * lean * 0.6 * bend;
  #endif
  mvPosition = modelViewMatrix * mvPosition;
  gl_Position = projectionMatrix * mvPosition;`;

/** A slab one high whose top is the triangle of `points` ([x, z], clockwise seen from above as three's z runs: facing up). */
function prismGeo(points) {
  const pos = [];
  const top = points.map(([x, z]) => [x, 1, z]);
  const foot = points.map(([x, z]) => [x, 0, z]);
  pos.push(...top[0], ...top[1], ...top[2]);
  for (let i = 0; i < 3; i++) {
    const k = (i + 1) % 3;
    pos.push(...top[i], ...foot[i], ...top[k], ...top[k], ...foot[i], ...foot[k]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/** A broken rock peak: base radius about 1, height 1, with strata and a mask for where snow lies. */
function peakGeometry(seed) {
  const g = new THREE.ConeGeometry(1, 1, 13, 7, true).toNonIndexed();
  const a = g.attributes.position;
  const col = [];
  const snow = [];
  for (let i = 0; i < a.count; i++) {
    const x = a.getX(i);
    const y = a.getY(i) + 0.5;
    const z = a.getZ(i);
    const k = 1 + (fbm(x * 1.9 + seed * 9.1, z * 1.9 + y * 0.8, 77) - 0.5) * 0.9 * (0.45 + 0.55 * (1 - y));
    const lift = (vnoise(x * 3.3 + y + seed * 5.3, z * 3.3 - y, 91) - 0.5) * 0.3 * Math.sin(Math.PI * y);
    a.setXYZ(i, x * k, y + lift, z * k);
    const n = vnoise(x * 4.1 + seed * 3.7, z * 4.1 + y * 5.0, 93);
    const shade = 0.56 + 0.44 * n;
    col.push(shade, shade, shade);
    snow.push(y > 0.6 + (vnoise(x * 5.0 + seed, z * 5.0, 95) - 0.5) * 0.3 ? 1 : 0);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aSnowAt', new THREE.Float32BufferAttribute(snow, 1));
  g.computeVertexNormals();
  return g;
}

/**
 * Creates the WebGL canvas under `top` (the main canvas, which keeps the
 * overlays and takes input). Throws if WebGL is not available: the caller
 * falls back to the 2D tilted view.
 * @param {HTMLCanvasElement} top
 * @param {{ motion?: boolean, onRestore?: () => void, quality?: ReturnType<typeof qualityProfile> | null, weather?: boolean }} [opts]
 */
export function createGlTerrain(top, { motion = true, onRestore = () => {}, quality = null, weather = false } = {}) {
  let prof = quality ?? qualityProfile('high');
  const canvas = document.createElement('canvas');
  canvas.className = `${top.className} tilt-layer gl-layer`;
  canvas.removeAttribute('id');
  canvas.setAttribute('aria-hidden', 'true');
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: prof.antialias, alpha: false, powerPreference: 'high-performance' });
  } catch (err) {
    throw new Error(`WebGL is not available: ${err?.message ?? err}`);
  }
  top.before(canvas);
  canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
  canvas.addEventListener('webglcontextrestored', () => { kept = null; onRestore(); });

  renderer.setClearColor(0x0b1011, 1);
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.92;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.enabled = prof.shadowSize > 0;
  renderer.shadowMap.type = prof.shadowSoft ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.Camera();
  // Opaque vertical sky backdrop drawn inside WebGL (smoothly darkens with uStorm, zero CSS repaints).
  const skyScene = new THREE.Scene();
  const skyCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  // A low sun from the west, as in the 2D art: lit west faces, shaded east faces. That is the afternoon:
  // the sun's place, colour and strength follow the day (dayLight.js), set by degrees in `mood`.
  const hemi = new THREE.HemisphereLight(0x9fb4c4, 0x1c1e16, 0.6);
  const sun = new THREE.DirectionalLight(0xffdfb0, 1.75);
  const SUN_FROM = new THREE.Vector3(-17, 15, 7).normalize();
  sun.castShadow = prof.shadowSize > 0;
  if (prof.shadowSize > 0) sun.shadow.mapSize.set(prof.shadowSize, prof.shadowSize);
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.02;
  // A weak cool light from the other side, so faces turned from the sun (seen when the map is turned) keep their shape.
  const fillLight = new THREE.DirectionalLight(0x8fa6c0, 0.32);
  fillLight.position.set(14, 9, -8);
  scene.add(hemi, sun, sun.target, fillLight);
  const CALM = { sun: new THREE.Color(0xffdfb0), sky: new THREE.Color(0x9fb4c4), power: 1.75 };
  const STORM = { sun: new THREE.Color(0x93a4bc), sky: new THREE.Color(0x8497ae), power: 1.3 };
  // Subtle dusk-to-ember shift as the Wake climbs from Quiet (0) through Surging/Breaking (1).
  const WAKE_HIGH = { sun: new THREE.Color(0xeb9e78), sky: new THREE.Color(0x8a7478), power: 1.55 };
  const HEMI_GROUND = hemi.groundColor.clone();
  const GRADE_SKY = new THREE.Color();

  const U = {
    uTime: { value: 0 },
    uWaterTime: { value: 0 },
    uStorm: { value: 0 },
    uWake: { value: 0 },
    // The day (dayLight.js): how far into night, the warmth of dawn and dusk, and how much of the sun's sparkle is on the water.
    uNight: { value: 0 },
    uGlow: { value: 0 },
    uDay: { value: 1 },
    uWind: { value: motion ? 1 : 0 },
    uDetail: { value: 1 },
    uLandQ: { value: prof.landQuality },
    uWaterQ: { value: prof.waterQuality },
    uBg: { value: colour(...BG) },
    uSnow: { value: colour(206, 205, 196) },
    // The water (waterMat): towards the sun, and its colours from shallow to deep, calm and in a storm (linear).
    uSunDir: { value: SUN_FROM.clone() },
    // The sky the water mirrors and the sun's colour on it: the lights' own colours, so mood() moves them.
    uSkyCol: { value: hemi.color },
    uSunCol: { value: sun.color },
    uAbsorb: { value: new THREE.Vector3(1.6, 0.55, 0.38) },
    uShallow: { value: colour(...WATER_CALM[0], 0.85) },
    uDeep: { value: colour(...WATER_CALM[3], 0.85) },
    uShallowStorm: { value: colour(...WATER_STORM[0], 0.85) },
    uDeepStorm: { value: colour(...WATER_STORM[3], 0.85) },
    // The open sea, rings out from any shore: darker and bluer than a lake's deep.
    uAbyss: { value: colour(...SEA_CALM, 0.85) },
    uAbyssStorm: { value: colour(...SEA_STORM, 0.85) },
  };

  const skyQuad = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      uniforms: { uStorm: U.uStorm, uWake: U.uWake, uNight: U.uNight, uGlow: U.uGlow },
      vertexShader: 'varying float vY; void main(){ vY = uv.y; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `
        precision mediump float;
        varying float vY;
        uniform float uStorm;
        uniform float uWake;
        uniform float uNight;
        uniform float uGlow;
        void main(){
          vec3 calmTop = mix(vec3(24.0, 34.0, 31.0), vec3(42.0, 22.0, 22.0), uWake * 0.85);
          vec3 calmBot = mix(vec3(11.0, 16.0, 17.0), vec3(24.0, 13.0, 14.0), uWake * 0.85);
          vec3 top = mix(calmTop, vec3(14.0, 20.0, 25.0), uStorm) / 255.0;
          vec3 bot = mix(calmBot, vec3(8.0, 11.0, 15.0), uStorm) / 255.0;
          // Night: darker and bluer. Dawn and dusk: a warmth along the far edge, unless a storm hides it.
          top = mix(top, vec3(9.0, 13.0, 24.0) / 255.0, uNight * 0.85);
          bot = mix(bot, vec3(4.0, 6.0, 11.0) / 255.0, uNight * 0.85);
          top = mix(top, vec3(58.0, 34.0, 30.0) / 255.0, uGlow * 0.6 * (1.0 - uStorm));
          gl_FragColor = vec4(mix(bot, top, vY), 1.0);
        }
      `,
      depthTest: false,
      depthWrite: false,
    }),
  );
  skyQuad.frustumCulled = false;
  skyScene.add(skyQuad);
  // Inside there is no sky: the dark itself (insideDark.js), through the same tone mapping as the ground that fades to it.
  const darkQuad = new THREE.Mesh(skyQuad.geometry, new THREE.ShaderMaterial({
    uniforms: { uBg: U.uBg },
    vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: 'uniform vec3 uBg; void main(){ gl_FragColor = vec4(uBg, 1.0);\n#include <tonemapping_fragment>\n#include <encodings_fragment>\n }',
    depthTest: false,
    depthWrite: false,
  }));
  darkQuad.frustumCulled = false;
  darkQuad.visible = false;
  skyScene.add(darkQuad);

  const glWeather = weather ? createGlWeather({ motion, rainScale: prof.rainScale }) : null;

  // Land. The top takes washes of light and dark (and, on green ground, dry and lush) read at
  // map positions, so they run on across hex edges; the sides are soil under a lip of turf.
  // aGround: how much soil shows in the sides, whether the ground is green, and 1 for unknown
  // ground, which is one flat colour. Inside a ruin the first is under 0 (PAVED, PAVED_PART, RUIN_EARTH)
  // and the second the way the stones run.
  const hexGeo = new THREE.CylinderGeometry(1, 1, 1, 6).translate(0, 0.5, 0);
  const landMat = extend(new THREE.MeshStandardMaterial({ roughness: 0.96, flatShading: true }), U, {
    vDecl: `attribute vec3 aGround; attribute vec3 aDarkA; attribute vec3 aDarkB; varying vec3 vGround;\n${PLACE_DECL}`,
    // (aDarkA, aDarkB: how dark each corner is, inside, towards what is not known: insideDark.js; 0 on the land.)
    vBegin: `vGround = aGround;
      if (dot(position.xz, position.xz) > 0.5) {
        float cn = mod(floor(atan(position.z, position.x) / 1.0471976) + 6.0, 6.0);
        vVeil = max(vVeil, cn < 3.0 ? (cn < 1.0 ? aDarkA.x : cn < 2.0 ? aDarkA.y : aDarkA.z) : (cn < 4.0 ? aDarkB.x : cn < 5.0 ? aDarkB.y : aDarkB.z));
      }
      ${PLACE}`,
    fDecl: `uniform float uDetail; uniform float uLandQ; varying vec3 vGround;\n${PLACE_DECL}\n${NOISE}`,
    fColor: `{
      vec2 p = vWp.xz;
      vec3 base = diffuseColor.rgb;
      vec3 c = base;
      if (vGround.x < -0.5) {
        ${RUIN_GROUND}
      } else if (vGround.z < 0.5) {
        float wash, hue, grain, meadow;
        if (uLandQ > 1.5) {
          wash = fbm(p * 0.33);
          hue = fbm(p * 0.21 + 17.0);
          meadow = fbm(p * 0.72 + 5.4);
          grain = fbm(p * 9.0) * 0.6 + vn(p * 31.0) * 0.4;
        } else if (uLandQ > 0.5) {
          wash = vn(p * 0.33);
          hue = vn(p * 0.21 + 17.0);
          meadow = vn(p * 0.72 + 5.4);
          grain = vn(p * 9.0);
        } else {
          wash = vn(p * 0.33);
          hue = 0.5;
          meadow = 0.5;
          grain = 0.5;
        }
        vec3 top = base * (0.76 + 0.48 * wash);
        if (uLandQ > 0.5) {
          top = mix(top, top * vec3(1.24, 1.06, 0.68), smoothstep(0.52, 0.68, hue) * vGround.y);
          top = mix(top, top * vec3(0.76, 1.0, 0.92), smoothstep(0.46, 0.32, hue) * vGround.y);
          top = mix(top, top * vec3(1.16, 1.12, 0.78), smoothstep(0.56, 0.76, meadow) * vGround.y * 0.55);
          top = mix(top, top * vec3(0.84, 1.04, 0.86), smoothstep(0.42, 0.24, meadow) * vGround.y * 0.45);
          top *= 1.0 + (0.36 * grain - 0.18) * uDetail;
          if (uLandQ > 1.5) {
            float fleck = vn(p * 17.0) * vn(p * 11.0 + 3.7);
            top += base * vec3(0.32, 0.36, 0.18) * smoothstep(0.58, 0.82, fleck) * smoothstep(0.44, 0.72, meadow) * vGround.y * uDetail * 0.45;
          }
        }
        if (vUp > 0.5) {
          vec2 a = abs(vLp.xz);
          float d = max(a.x, a.x * 0.5 + a.y * 0.866);
          c = top * (1.0 - 0.13 * smoothstep(0.825, 0.866, d));
        } else {
          float below = vWp.y / max(vLp.y, 0.001) - vWp.y;
          float strata = uLandQ > 0.5 ? 0.7 + 0.6 * vn(vec2(dot(p, vec2(1.3, 0.7)) * 1.6, vWp.y * 16.0)) : 0.95;
          vec3 soil = mix(base, vec3(0.069, 0.037, 0.018) * 1.5, min(1.0, vGround.x * 1.24)) * strata;
          float lip = smoothstep(0.075, 0.035, below + (uLandQ > 0.5 ? 0.03 * vn(p * 8.0) : 0.0)) * step(0.3, vGround.x);
          c = mix(soil, top * 0.9, lip);
        }
      } else if (vUp < 0.5) {
        c *= 0.6;
      }
      diffuseColor.rgb = c;
    }`,
  });

  /*
   * Water: one surface over all the water in view (buildWater, below), so it reads as one body, not a
   * floor of hexes. Each point carries how deep it is (aDepth), how far it is from known land (aShoreD)
   * and the way to that land (aShoreDir), baked by waterSurfaceArrays so they run on across hex edges.
   *  - Colour: light absorbed with depth, red fastest (uAbsorb), from the shallow colour to the deep
   *    (uShallow/uDeep, their storm forms mixed in by uStorm); kept dim so ACES has room for the glints.
   *  - Waves: four trains crossing at no simple ratio, their phases warped by noise so nothing repeats,
   *    and fine ripples; built as a world-space normal and turned into view space (so they stay on the
   *    ground when the map turns). Calmer right at the shore. A storm raises their pace and height.
   *  - The sky in it: every wave mirrors a little of the sky (uSkyCol, the hemisphere light's colour), more
   *    where its face leans away from the eye, so the water has a sheen from every side (fLight).
   *  - Glints: three's own sun specular on ruffled open water (roughness 0.17 glassy … 0.3 under a gust),
   *    so the sun lies on it as a broad path of glitter, not a hard patch; kept low under a soft ceiling
   *    (glint). Sparkles come and go in a wide band about that path.
   *  - Foam: lines that run in towards known shores and break up, a wet sheen at the edge, whitecaps on
   *    crests in a storm; foam is matte (fRoughness).
   *  - Light through the crests: a warm glow, looking towards the low western sun (fLight).
   *  - Caustics: a faint, warped shimmer where it is shallow.
   *  - The sea (aSea: water with open water near it; a pond or a river has none of this): out from every
   *    shore it darkens to uAbyss; a long swell crosses it in sets (swell), light on its crests and dark in
   *    its troughs; where the wind is on it a few crests break into white horses, many in a storm; and surf
   *    rolls in on its shores with the shoreward waves.
   * Time is uWaterTime (0 with reduced motion: the water holds still).
   */
  const waterMat = extend(new THREE.MeshStandardMaterial({ roughness: 0.2, metalness: 0.05 }), U, {
    glint: [0.07, 0.4],
    vDecl: `attribute float aShoreD; attribute float aDepth; attribute vec2 aShoreDir; attribute float aSea; varying float vShoreD; varying float vDepth; varying vec2 vShoreDir; varying float vSea;\n${PLACE_DECL}`,
    vBegin: `vShoreD = aShoreD; vDepth = aDepth; vShoreDir = aShoreDir; vSea = aSea;\n${PLACE}`,
    fDecl: `uniform float uWaterTime; uniform float uStorm; uniform float uWaterQ; uniform vec3 uSunDir; uniform float uDay; uniform vec3 uAbsorb; uniform vec3 uSkyCol; uniform vec3 uSunCol;
  uniform vec3 uShallow; uniform vec3 uDeep; uniform vec3 uShallowStorm; uniform vec3 uDeepStorm; uniform vec3 uAbyss; uniform vec3 uAbyssStorm;
  varying float vShoreD; varying float vDepth; varying vec2 vShoreDir; varying float vSea;\n${PLACE_DECL}\n${NOISE}
  // The gap between the nearest two of a field of drifting points: small along the cells' edges.
  float cellEdge(vec2 p, float t){
    vec2 i = floor(p), f = fract(p); float d1 = 8.0, d2 = 8.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(float(x), float(y));
      vec2 o = vec2(h21(i + g), h21(i + g + 19.7));
      o = 0.5 + 0.42 * sin(t + 6.2831 * o);
      float d = length(g + o - f);
      if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) { d2 = d; }
    }
    return d2 - d1;
  }
  const float SKY_GAIN = 0.5;
  const mat2 ROT = mat2(0.8, 0.6, -0.6, 0.8);
  float fbmR(vec2 p){
    float s = 0.0, a = 0.5;
    for (int i = 0; i < 3; i++) { s += a * vn(p); p = ROT * p * 2.03 + 7.1; a *= 0.5; }
    return s / 0.875;
  }
  // Where the wind is touching the water now (0 glassy … 1 rough): broad patches drifting downwind.
  float gust(vec2 p, float t){
    float n = uWaterQ > 1.5 ? fbmR(ROT * p * 0.21 + vec2(t * 0.07, t * 0.025)) : vn(ROT * p * 0.21 + vec2(t * 0.07, t * 0.025));
    return smoothstep(0.3, 0.72, n);
  }
  // The sea's swell: two long trains out of the west, coming in sets, their crests sharper than their troughs.
  // xy its slope, z its height (-1 … 1), w how near a crest that might break (0 … 1). One plain train on Low.
  const vec2 SWELL_D0 = vec2(0.9553, -0.2955);
  const vec2 SWELL_D1 = vec2(0.8253, 0.5646);
  vec4 swell(vec2 p, float t, float storm){
    float k0 = 0.8, k1 = 1.3, a = 1.0 + 0.7 * storm;
    if (uWaterQ < 0.5) {
      float ph = dot(p, SWELL_D0) * k0 - t * 0.7;
      return vec4(k0 * SWELL_D0 * cos(ph) * a, sin(ph) * a, 0.0);
    }
    vec2 q = p + 2.2 * (vec2(vn(ROT * p * 0.12 + t * 0.012), vn(ROT * p * 0.12 + vec2(23.0, -t * 0.012))) - 0.5);
    float g0 = mix(0.3, 1.3, vn(ROT * p * 0.075 - SWELL_D0 * t * 0.03));
    float g1 = mix(0.15, 1.2, vn(ROT * p * 0.1 - SWELL_D1 * t * 0.04 + 13.0));
    float ph0 = dot(q, SWELL_D0) * k0 - t * sqrt(k0) * 0.75;
    float ph1 = dot(q, SWELL_D1) * k1 - t * sqrt(k1) * 0.75;
    float s0 = 0.5 + 0.5 * sin(ph0), s1 = 0.5 + 0.5 * sin(ph1);
    float h0 = pow(s0, 1.7), h1 = pow(s1, 1.7);
    vec2 g = 0.62 * g0 * 1.7 * pow(s0, 0.7) * cos(ph0) * k0 * SWELL_D0 + 0.38 * g1 * 1.7 * pow(s1, 0.7) * cos(ph1) * k1 * SWELL_D1;
    float h = 0.62 * g0 * (2.0 * h0 - 0.8) + 0.38 * g1 * (2.0 * h1 - 0.8);
    return vec4(g * a, h * a, pow(s0, 90.0) * smoothstep(0.7, 1.05, g0 + 0.3 * g1 * h1));
  }
  // Six wave trains on High; 3 lightweight trains on Balanced; 2 simple waves on Low.
  vec4 waves(vec2 p, float t, float storm){
    float f = 1.0 + 0.45 * storm, a = 1.0 + 1.2 * storm;
    if (uWaterQ < 0.5) {
      vec2 D0 = vec2(0.8525, -0.5227), D1 = vec2(0.9211, 0.3894);
      float k0 = 2.0 * f, k1 = 4.2 * f;
      float ph0 = dot(p, D0) * k0 - t * 1.6, ph1 = dot(p, D1) * k1 - t * 2.2;
      float h = 0.48 * sin(ph0) + 0.28 * sin(ph1);
      vec2 g = 0.48 * k0 * D0 * cos(ph0) + 0.28 * k1 * D1 * cos(ph1);
      return vec4(g * a, h * a, smoothstep(0.5, 0.9, h));
    }
    if (uWaterQ < 1.5) {
      vec2 q = p + 0.8 * (vec2(vn(p * 0.35 + t * 0.03), vn(p * 0.35 + vec2(11.0, -t * 0.03))) - 0.5);
      vec2 D0 = vec2(0.8525, -0.5227), D1 = vec2(0.9987, 0.05), D2 = vec2(0.6600, 0.7513);
      float k0 = 1.9 * f, k1 = 3.6 * f, k2 = 6.2 * f;
      float ph0 = dot(q, D0) * k0 - t * sqrt(k0) * 1.1;
      float ph1 = dot(q, D1) * k1 - t * sqrt(k1) * 1.1;
      float ph2 = dot(q, D2) * k2 - t * sqrt(k2) * 1.1;
      float h = 0.45 * sin(ph0) + 0.30 * sin(ph1) + 0.16 * sin(ph2);
      vec2 g = 0.45 * k0 * D0 * cos(ph0) + 0.30 * k1 * D1 * cos(ph1) + 0.16 * k2 * D2 * cos(ph2);
      return vec4(g * a, h * a, smoothstep(0.55, 0.95, h / 0.95));
    }
    vec2 q = p + 1.1 * (vec2(fbmR(p * 0.3 + t * 0.03), fbmR(p * 0.3 + vec2(11.0, -t * 0.03))) - 0.5);
    q += 0.3 * (vec2(vn(ROT * q * 1.1), vn(ROT * q * 1.1 + 5.0)) - 0.5);
    float ANG[6]; ANG[0] = -0.55; ANG[1] = -0.2; ANG[2] = 0.05; ANG[3] = 0.4; ANG[4] = 0.85; ANG[5] = -1.0;
    float K[6]; K[0] = 1.7; K[1] = 2.6; K[2] = 3.9; K[3] = 5.3; K[4] = 7.4; K[5] = 9.8;
    float A[6]; A[0] = 0.4; A[1] = 0.3; A[2] = 0.22; A[3] = 0.15; A[4] = 0.1; A[5] = 0.07;
    vec2 g = vec2(0.0); float h = 0.0;
    for (int i = 0; i < 6; i++) {
      vec2 D = vec2(cos(ANG[i]), sin(ANG[i]));
      float k = K[i] * f;
      float grp = mix(0.15, 1.5, vn(ROT * p * 0.16 - D * t * 0.05 + float(i) * 7.3));
      float ph = dot(q, D) * k - t * sqrt(k) * 1.1;
      h += A[i] * grp * sin(ph);
      g += A[i] * grp * k * D * cos(ph);
    }
    return vec4(g * a, h * a, smoothstep(0.55, 0.95, h / 1.1));
    }`,
    fColor: `vec2 wP = vWp.xz;
    vec4 wv = waves(wP, uWaterTime, uStorm);
    float wCrest = wv.w;
    float wFoam = 0.0;
    float wRough = uWaterQ > 0.5 ? gust(wP, uWaterTime) : 0.5;
    // The sea's swell, fading out where the water is not the sea's and right at a shore.
    float wSea = vSea;
    vec4 sw = swell(wP, uWaterTime, uStorm) * wSea * smoothstep(0.0, 0.5, vShoreD);
    {
      float t = uWaterTime, d = vShoreD;
      vec3 shallow = mix(uShallow, uShallowStorm, uStorm), deep = mix(uDeep, uDeepStorm, uStorm);
      vec3 c = mix(deep, shallow, exp(-uAbsorb * vDepth * 2.6));
      // Out from every shore the sea goes on darkening, to a blue no lake has; broad patches of it lie lighter and darker.
      float open = smoothstep(1.5, 3.5, vDepth);
      c = mix(c, mix(uAbyss, uAbyssStorm, uStorm), open * 0.85);
      if (uWaterQ > 0.5) c *= 1.0 + (0.3 * vn(ROT * wP * 0.085 + t * vec2(0.012, 0.005)) - 0.15) * max(open, wSea);
      // The swell shows in the colour too: its crests thin and light, its troughs dark.
      c *= 1.0 + 0.3 * sw.z;
      if (uWaterQ > 1.5) {
        c *= 0.9 + 0.2 * fbm(wP * 2.2 + t * vec2(0.12, 0.07));
        vec2 cp = wP * 2.4 + 0.45 * vec2(vn(wP * 1.3 + t * 0.15), vn(wP * 1.3 - t * 0.15 + 9.0));
        float caustic = pow(smoothstep(0.32, 0.0, cellEdge(cp, t * 0.6)), 2.2) * (0.45 + 0.55 * vn(wP * 3.0 + t * 0.3));
        c += vec3(0.3, 0.42, 0.36) * caustic * exp(-vDepth * 3.5) * (0.07 - 0.05 * uStorm);
      } else if (uWaterQ > 0.5) {
        c *= 0.92 + 0.16 * vn(wP * 2.2 + t * vec2(0.12, 0.07));
      }
      float along = uWaterQ > 0.5 ? vn(wP * 0.8) * 6.2831 : (wP.x + wP.y) * 2.0;
      float lap = 0.04 * sin(t * 1.3 + along) + (uWaterQ > 0.5 ? 0.05 * vn(wP * 4.0 + t * 0.25) : 0.0);
      float line = smoothstep(0.05, 0.0, abs(d - 0.05 - lap)) + 0.5 * smoothstep(0.035, 0.0, abs(d - 0.22 - lap * 1.5));
      // The sea breaks on its shores: lines of surf that roll in with the shoreward waves (fNormal's phase) and die at the edge.
      float roll = -sin(d * 9.0 + t * 1.6 + (uWaterQ > 0.5 ? vn(wP * 0.8) * 6.2831 : 0.0));
      float surf = pow(max(roll, 0.0), 7.0) * smoothstep(0.06, 0.2, d) * smoothstep(1.0, 0.35, d) * min(1.0, wSea * 2.0) * (0.7 + 0.5 * uStorm);
      line += surf * (uWaterQ > 0.5 ? 0.35 + 0.9 * smoothstep(0.35, 0.65, vn(wP * 2.3 + t * vec2(0.2, -0.12))) : 0.8);
      // And out at sea its crests break where the wind is on them: white horses, drawn out along the crest, few on a calm day.
      float horses = 0.0;
      if (uWaterQ > 0.5) {
        float along = dot(wP, vec2(-SWELL_D0.y, SWELL_D0.x));
        float len = smoothstep(0.56, 0.8, vn(vec2(along * 0.9, dot(wP, SWELL_D0) * 0.35) + t * vec2(0.05, -0.12)));
        float lace = 0.35 + 0.65 * smoothstep(0.3, 0.7, vn(ROT * wP * 11.0 + t * vec2(0.3, -0.2)));
        horses = sw.w * len * lace * (0.3 + 0.4 * wRough + uStorm) * 0.8;
      }
      float wet = smoothstep(0.12, 0.0, d);
      float caps = uWaterQ > 0.5 ? wCrest * uStorm * smoothstep(0.55, 0.82, vn(vec2(wP.x * 2.4, wP.y * 6.5) + t * vec2(-0.5, 0.15))) : wCrest * uStorm * 0.5;
      float foamBreak = uWaterQ > 0.5 ? (0.5 + 0.6 * smoothstep(0.3, 0.7, vn(wP * 7.0 + t * vec2(0.4, -0.2)))) : 0.8;
      wFoam = clamp(line * foamBreak + caps * 0.6 + horses * foamBreak * 0.85, 0.0, 1.0);
      c = mix(c, c * 1.3 + 0.04, wet * 0.5);
      diffuseColor.rgb = mix(c, vec3(0.72, 0.78, 0.75), wFoam);
    }`,
    // Open water is ruffled, not a mirror: the sun spreads into a path of glitter, tighter where the water lies glassy
    // and broader under a gust; foam is matte; a storm roughens it all a little.
    fRoughness: 'roughnessFactor = mix(mix(0.17, 0.3, wRough), 0.55, wFoam) + 0.06 * uStorm;',
    // The waves' slope as a world normal, turned into view space; calmer right at the shore.
    fNormal: `vec3 wN;
    {
      float wind = max(wRough, uStorm);
      vec2 micro = uWaterQ > 1.5
        ? vec2(fbmR(wP * 7.0 + vec2(uWaterTime * 0.45, 0.0)), fbmR(ROT * wP * 7.0 + vec2(31.0, -uWaterTime * 0.4))) - 0.5
        : uWaterQ > 0.5
          ? vec2(vn(wP * 7.0 + vec2(uWaterTime * 0.45, 0.0)), vn(ROT * wP * 7.0 + vec2(31.0, -uWaterTime * 0.4))) - 0.5
          : vec2(0.0);
      vec2 grad = wv.xy * 0.11 * mix(0.55, 1.15, wind) + micro * (0.08 + 0.4 * wind + 0.2 * uStorm);
      grad += sw.xy * 0.26;
      grad *= mix(0.35, 1.0, smoothstep(0.0, 0.3, vShoreD));
      if (uWaterQ > 0.5) {
        grad += vShoreDir * cos(vShoreD * 9.0 + uWaterTime * 1.6 + vn(wP * 0.8) * 6.2831) * 0.18 * smoothstep(0.9, 0.1, vShoreD) * (1.0 + uStorm);
      }
      wN = normalize(vec3(-grad.x, 1.0, -grad.y));
      normal = normalize((viewMatrix * vec4(wN, 0.0)).xyz);
    }`,
    // Sparkles: points of the sun's light that come and go, only along its path on the water; fewer in a storm.
    fEmissive: `{
      if (uWaterQ > 0.5) {
        vec3 V = normalize(vWp - cameraPosition);
        float path = pow(max(dot(reflect(V, wN), uSunDir), 0.0), 9.0);
        float g = vn(ROT * wP * 26.0 + uWaterTime * vec2(0.9, -0.6)) * vn(wP * 19.0 - uWaterTime * vec2(0.5, 0.8));
        totalEmissiveRadiance += vec3(1.0, 0.93, 0.78) * smoothstep(0.8, 0.95, g) * path * (0.25 + 0.75 * wRough) * (1.0 - 0.8 * uStorm) * (1.0 - wFoam) * 0.45 * uDay;
      }
    }`,
    // Light through the crests: a warm glow when looking towards the low western sun, most where it is thin.
    fLight: `{
      if (uWaterQ > 0.5) {
        vec3 V = normalize(vWp - cameraPosition);
        float toward = max(dot(normalize(V.xz), normalize(uSunDir.xz)), 0.0);
        float sss = pow(toward, 4.0) * (0.4 + 0.6 * wCrest) * (0.35 + 0.65 * exp(-vDepth * 1.5)) * (1.0 - 0.6 * uStorm);
        reflectedLight.indirectDiffuse += vec3(0.55, 0.42, 0.22) * sss * 0.06 * uDay;
      }
      // The sky in the water: every wave mirrors a little of it, more where its face leans away from the eye
      // (Schlick's Fresnel, eased so it shows from the map's high eye), paler towards the horizon and warm
      // towards the sun. The sun's glitter is then the brightest part of a sheen, not a patch on flat colour.
      vec3 E = normalize(cameraPosition - vWp);
      vec3 R = reflect(-E, wN);
      float fres = 0.02 + 0.98 * pow(1.0 - max(dot(wN, E), 0.0), 4.0);
      float up = clamp(R.y, 0.0, 1.0);
      vec3 sky = uSkyCol * vec3(0.82, 1.0, 1.03) * mix(1.25, 0.55, up);
      float sunward = max(dot(R, uSunDir), 0.0);
      sky += uSunCol * (0.3 * pow(sunward, 6.0) + 0.04 * sunward * sunward) * (1.0 - 0.7 * uStorm);
      float mirror = fres * (1.0 - wFoam) * SKY_GAIN;
      reflectedLight.directDiffuse *= 1.0 - 0.5 * mirror;
      reflectedLight.indirectDiffuse = reflectedLight.indirectDiffuse * (1.0 - 0.5 * mirror) + sky * mirror;
    }`,
  });
  // The water's hexes under the surface: only their sides show, where the water meets fog or the map's edge.
  const waterSideMat = extend(new THREE.MeshStandardMaterial({ roughness: 0.3, metalness: 0.05 }), U, {
    vDecl: PLACE_DECL,
    vBegin: PLACE,
    fDecl: PLACE_DECL,
    fColor: 'diffuseColor.rgb *= 0.5;',
  });
  const waterSurface = new THREE.Mesh(new THREE.BufferGeometry(), waterMat);
  waterSurface.receiveShadow = true;
  waterSurface.frustumCulled = false; // built from the cells in view
  scene.add(waterSurface);

  const leafy = (side) => extend(new THREE.MeshStandardMaterial({ roughness: 0.92, flatShading: true, vertexColors: true, side }), U, {
    vDecl: 'uniform float uTime; uniform float uStorm; uniform float uWind; attribute float aLeaf;',
    vColor: 'vColor.xyz = mix(color.xyz, vColor.xyz, aLeaf);',
    vProject: WIND,
  });
  const tier = (rad, h, y) => new THREE.ConeGeometry(rad, h, 7).translate(0, y + h / 2, 0);
  const TRUNK = colour(58, 42, 30);
  const grey = (k) => new THREE.Color(k, k, k);
  // A conifer: the 2D art's dark triangles, as a trunk and three faceted tiers that catch the sun on one flank.
  const pineGeo = merge([
    [new THREE.CylinderGeometry(0.03, 0.05, 0.24, 5).translate(0, 0.12, 0), TRUNK, false],
    [tier(0.3, 0.46, 0.14), grey(0.72), true],
    [tier(0.23, 0.42, 0.37), grey(0.9), true],
    [tier(0.15, 0.38, 0.62), grey(1.12), true],
  ]);
  // A broadleaf tree: a trunk and a crown of three rough masses.
  const blob = (rad, x, y, z, squash = 0.9) => new THREE.IcosahedronGeometry(rad, 0).scale(1, squash, 1).translate(x, y, z);
  const broadGeo = merge([
    [new THREE.CylinderGeometry(0.04, 0.06, 0.42, 5).translate(0, 0.21, 0), TRUNK, false],
    [blob(0.34, 0, 0.62, 0), grey(0.8), true],
    [blob(0.24, 0.2, 0.52, 0.1), grey(0.68), true],
    [blob(0.22, -0.13, 0.8, -0.05), grey(1.14), true],
  ]);
  // Rock: peaks with snow where the instance asks for it (mountains), plain for boulders.
  const rockMat = extend(new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true, vertexColors: true }), U, {
    vDecl: 'uniform vec3 uSnow; attribute float aSnow; attribute float aSnowAt;',
    vColor: 'vColor.xyz = mix(vColor.xyz, uSnow * (0.92 + 0.08 * color.x), aSnow * aSnowAt);',
  });

  /** The water surface's buffers (waterSurfaceBuffers): kept, and grown when a repaint has more water than they hold. */
  let waterBuf = null;
  const WATER_ATTRS = { position: 3, aVeil: 1, aShoreD: 1, aDepth: 1, aShoreDir: 2, aSea: 1 };
  /** Refill the water's surface from this repaint's water hexes (waterSurfaceArrays). */
  function buildWater(waters, isLand) {
    const n = waters.length;
    waterSurface.visible = n > 0;
    if (!n) return;
    if (!waterBuf || waterBuf.hexes < n) {
      waterBuf = waterSurfaceBuffers(Math.max(256, Math.ceil(n * 1.5)));
      const geo = new THREE.BufferGeometry();
      geo.setIndex(new THREE.BufferAttribute(waterBuf.index, 1));
      geo.setAttribute('normal', new THREE.BufferAttribute(waterBuf.normal, 3));
      for (const [name, per] of Object.entries(WATER_ATTRS)) {
        geo.setAttribute(name, new THREE.BufferAttribute(waterBuf[name], per).setUsage(THREE.DynamicDrawUsage));
      }
      waterSurface.geometry.dispose();
      waterSurface.geometry = geo;
    }
    waterSurfaceArrays(waters, isLand, waterBuf);
    const geo = waterSurface.geometry;
    for (const [name, per] of Object.entries(WATER_ATTRS)) {
      const a = geo.attributes[name];
      // Only the part filled is sent to the GPU.
      a.updateRange.offset = 0;
      a.updateRange.count = n * WATER_POINTS * per;
      a.needsUpdate = true;
    }
    geo.setDrawRange(0, n * WATER_INDICES);
  }

  const pools = {
    // The parts of a wall's hex inside a ruin's straight-sided rooms (interiorRuins.js): a sixth, and the notch between two hexes.
    sector: new Pool(scene, prismGeo([[0, 0], [SQ3 / 2, 0.5], [SQ3 / 2, -0.5]]), landMat, { extras: { aGround: 3, aDarkA: 3, aDarkB: 3 }, cast: false }),
    ear: new Pool(scene, prismGeo([60.2, 0.2, -59.8].map((deg) => [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)])), landMat, { extras: { aGround: 3, aDarkA: 3, aDarkB: 3 }, cast: false }),
    land: new Pool(scene, hexGeo, landMat, { extras: { aGround: 3, aDarkA: 3, aDarkB: 3 } }),
    water: new Pool(scene, hexGeo, waterSideMat, { cast: false }),
    pine: new Pool(scene, pineGeo, leafy(THREE.FrontSide)),
    broad: new Pool(scene, broadGeo, leafy(THREE.FrontSide)),
    rocks: [0, 1, 2].map((seed) => new Pool(scene, peakGeometry(seed), rockMat, { extras: { aSnow: 1 } })),
  };
  const all = [pools.land, pools.sector, pools.ear, pools.water, pools.pine, pools.broad, ...pools.rocks];
  // The player, enemies, sites and sanctuary (glFigures.js), placed by the frame's `figures` (figurePlace.js).
  const figures = createFigures(scene, U);
  // The air inside (interiorAir.js): drawn only while a frame is inside a cave or a ruin.
  const air = createInteriorAir(scene, U, { motion });
  air.setScale(prof.rainScale);
  // A cave's rock (glCave.js), in place of its slabs.
  const cave = createGlCave(scene, U);
  cave.setDetail(prof.landQuality > 0 ? 7 : 4);

  const PINE = [34, 72, 44];
  const DENSE_PINE = [24, 56, 38];
  const BROAD = [50, 92, 44];
  const STONE = [118, 116, 110];
  const BOULDER = [112, 106, 94];
  const FIELD_ROCK = [94, 96, 80];
  const CHIP = [150, 144, 130];
  const COAST_ROCK = [122, 114, 96];
  const UNKNOWN = UNKNOWN_TOP.map((v) => lin(v * 1.15));

  /**
   * A hex inside a ruin: its paving; or a wall's, the earth it stands in, what of it lies inside a room
   * (`plan`, interiorRuins.js ruinPlan) paved to the floor's height, and stones strewn on the rest. A hex
   * whose floor has fallen is a heap of them. Returns the instances, for the fog's veil.
   */
  function ruinGround(h, tile, x, z, top, veil, plan, layout, known, dark) {
    const refs = [];
    const lay = (pool, i, kind, way, fade = dark) => {
      pool.x.aGround.set([kind, way, 0], i * 3);
      pool.x.aDarkA.set(fade.a, i * 3);
      pool.x.aDarkB.set(fade.b, i * 3);
      refs.push([pool, i]);
    };
    // A part of a hex is turned into its place, so its corners are told by where they end up (insideDark.js: corner k at 30 + 60k degrees).
    const corners = [...dark.a, ...dark.b];
    const cornerAt = (a) => corners[((Math.round((a - Math.PI / 6) / (Math.PI / 3)) % 6) + 6) % 6];
    const fadeOf = (p) => (p.shape === 'ear'
      ? { a: [cornerAt(-p.turn), cornerAt(-p.turn + Math.PI / 3), 0], b: [0, 0, cornerAt(-p.turn - Math.PI / 3)] }
      : { a: [cornerAt(-p.turn + Math.PI / 6), 0, 0], b: [0, 0, cornerAt(-p.turn - Math.PI / 6)] });
    const tone = (c) => c.map((v) => lin(v * LIFT * 1.06));
    const way = plan?.lay.get(`${h.q},${h.r}`) ?? 0;
    // (In a fight, with no plan, the hall is paved to its two far walls: interiorRuins.js RUIN_ARENA.)
    if (tile.terrain === 'ruinFloor' || (!plan && z > RUIN_ARENA.back && x < RUIN_ARENA.side)) {
      top = terrainHeight('ruinFloor') / BASE_HEX_SIZE;
      lay(pools.land, pools.land.add(x, 0, z, 1, top, 1, 0, ...tone(TERRAIN_COLORS.ruinFloor), veil), PAVED, way);
      return refs;
    }
    lay(pools.land, pools.land.add(x, 0, z, 1, top, 1, 0, ...tone(TERRAIN_COLORS.ruinWall), veil), RUIN_EARTH, 0);
    const high = terrainHeight('ruinFloor') / BASE_HEX_SIZE;
    const parts = (plan?.pavedBy.get(`${h.q},${h.r}`) ?? []).filter((p) => p.owners.some((o) => known(o) && layout.tileAt(o).terrain === 'ruinFloor'));
    for (const p of parts) {
      const pool = pools[p.shape];
      lay(pool, pool.add(x, 0, z, 1, high, 1, p.turn, ...tone(TERRAIN_COLORS.ruinFloor), veil), PAVED_PART, plan.lay.get(`${p.owners[0].q},${p.owners[0].r}`) ?? 0, fadeOf(p));
    }
    const j = (salt) => hashCoords(h.q, h.r, salt);
    const inside = (a, d) => parts.some((p) => {
      const b = -p.turn;
      const off = Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
      return p.shape === 'ear' ? d * Math.cos(off) > 0.3 : off < Math.PI / 6 + 0.25 / Math.max(0.2, d);
    });
    const count = tile.rubble ? 8 : 4;
    for (let k = 0; k < count; k++) {
      const a = j(10 + k) * TAU;
      const d = Math.sqrt(j(20 + k)) * 0.72;
      if (inside(a, d)) continue;
      const s = (tile.rubble ? 0.12 + 0.17 * j(30 + k) : 0.06 + 0.12 * j(30 + k) * j(35 + k));
      const pool = pools.rocks[Math.floor(j(40 + k) * 3) % 3];
      const t = 0.62 + 0.4 * j(45 + k);
      const i = pool.add(x + Math.cos(a) * d, top - 0.03, z + Math.sin(a) * d, s, s * (0.7 + 0.5 * j(50 + k)), s * (0.7 + 0.5 * j(55 + k)), j(60 + k) * TAU, lin(CHIP[0] * t), lin(CHIP[1] * t), lin(CHIP[2] * t), veil);
      pool.x.aSnow[i] = 0;
      refs.push([pool, i]);
    }
    return refs;
  }

  /**
   * Refills the terrain's meshes from `cells` (the frame's, or more: `terrain`), with nothing
   * standing in `clearings`. Returns the cells' extent and incremental fog-veil index.
   */
  function fill(frame, cells, clearings) {
    const { tileAt, view } = frame;
    const fog = frame.fog ?? null;
    const stateAt = fog ? fog.stateAt : () => FOG.VISIBLE;
    const has = frame.has ?? (() => true);
    const storm = frame.weather === 'storm';
    const { size } = view;
    const props = size >= PROP_MIN_SIZE;
    const full = size >= FULL_PROP_SIZE;
    const rings = fog ? fogRings(cells, stateAt, UNKNOWN_FADE_RINGS) : null;
    const unknownTop = (frame.unknownHeight ?? UNKNOWN_HEIGHT) / BASE_HEX_SIZE;
    const known = (n) => has(n) && stateAt(n) !== FOG.UNKNOWN;
    const terrainAt = (n) => tileAt(n).terrain;
    const isLand = (n) => known(n) && !isWaterTerrain(terrainAt(n));
    const notDeep = (n) => known(n) && terrainAt(n) !== 'deepWater';
    const sameGround = (n, terrain) => known(n) && tileAt(n)?.terrain === terrain;
    const palette = storm ? WATER_STORM : WATER_CALM;
    const inRuin = frame.interiorScene?.layout?.kind === 'ruin' ? frame.interiorScene.layout : null;
    const plan = inRuin ? ruinPlan(inRuin) : null;
    const waters = [];
    const veilMap = [];
    const box = { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity };
    for (const pool of all) pool.begin();
    // Clearings (figurePlace.js): nothing stands this close to a site's model, so it shows.
    const clearAt = new Map();
    for (const c of clearings) {
      const key = fogKey(c.at.q, c.at.r);
      if (!clearAt.has(key)) clearAt.set(key, []);
      clearAt.get(key).push(c);
    }

    for (const h of cells) {
      const st = stateAt(h);
      const x = SQ3 * (h.q + h.r / 2);
      const z = 1.5 * h.r;
      if (x < box.minX) box.minX = x;
      if (x > box.maxX) box.maxX = x;
      if (z < box.minZ) box.minZ = z;
      if (z > box.maxZ) box.maxZ = z;

      if (st === FOG.UNKNOWN) {
        // Inside, what is not known is the dark, and the dark is what the screen was cleared with: there is nothing to draw.
        if (frame.inside) continue;
        const ring = rings.get(fogKey(h.q, h.r));
        if (ring === undefined) continue;
        const i = pools.land.add(x, 0, z, 0.92, unknownTop, 0.92, 0, UNKNOWN[0], UNKNOWN[1], UNKNOWN[2], unknownVeil(ring));
        pools.land.x.aGround.set([0, 0, 1], i * 3);
        pools.land.x.aDarkA.set(NO_DARK.a, i * 3);
        pools.land.x.aDarkB.set(NO_DARK.b, i * 3);
        continue;
      }
      const tile = tileAt(h);
      const { terrain } = tile;
      const remembered = st === FOG.REMEMBERED;
      const veil = remembered ? REMEMBERED_MIX : 0;

      if (isWaterTerrain(terrain)) {
        // Its level (as tiltRenderer.js depthLevel, but fog is no shore: the sea runs on, dark, to the edge of
        // what is known), and for open deep water how many rings off the nearest known shallows or land lie.
        let level;
        let open = 0;
        if (terrain === 'deepWater') {
          open = ringsToShore(h, notDeep, OPEN_RINGS);
          level = open === 1 ? 2 : 3;
        } else {
          level = AROUND.some(([dq, dr]) => isLand({ q: h.q + dq, r: h.r + dr })) ? 0 : 1;
        }
        const c = palette[level];
        // The surface over it is built after the loop (buildWater); the hex itself, a hair lower, gives its sides.
        const wi = waters.length;
        waters.push({ h, x, z, level, open, veil: remembered ? 0.45 : 0, sea: 0 });
        const pi = pools.water.add(x, -0.42, z, 1, 0.4, 1, 0, lin(c[0] * 0.85), lin(c[1] * 0.85), lin(c[2] * 0.85), remembered ? 0.45 : 0);
        veilMap.push({ h, st, isWater: true, waterIdx: wi, refs: [[pools.water, pi]] });
        continue;
      }

      if (frame.inside && cave.owns(terrain)) continue;
      const top = terrainHeight(terrain, tile.elevation) / BASE_HEX_SIZE;
      if (terrain === 'ruinFloor' || terrain === 'ruinWall') {
        veilMap.push({ h, st, isWater: false, waterIdx: -1, refs: ruinGround(h, tile, x, z, top, veil, plan, inRuin, known, frame.inside && fog ? darkCorners(h, known) : NO_DARK) });
        continue;
      }
      const tc = tileColour(tile);
      const i = pools.land.add(x, 0, z, 1, top, 1, 0, lin(tc[0] * LIFT), lin(tc[1] * LIFT), lin(tc[2] * LIFT), veil);
      pools.land.x.aGround.set([SOIL_MIX[terrain] ?? 0, GREEN.has(terrain) ? 1 : 0, 0], i * 3);
      const dark = frame.inside && fog ? darkCorners(h, known) : NO_DARK;
      pools.land.x.aDarkA.set(dark.a, i * 3);
      pools.land.x.aDarkB.set(dark.b, i * 3);
      const refs = [[pools.land, i]];
      veilMap.push({ h, st, isWater: false, waterIdx: -1, refs });
      // `frame.bare`: ground kept clear of anything standing (the battle scene's line).
      if (!props || frame.bare?.(h)) continue;
      const j = (salt) => hashCoords(h.q, h.r, salt);
      // Whether something standing at (px, pz), `foot` across, would cover a clearing in this hex.
      const clear = clearAt.get(fogKey(h.q, h.r));
      const blocked = clear ? (px, pz, foot) => clear.some((c) => Math.hypot(px - c.x, pz - c.z) < c.radius + foot) : () => false;

      if (terrain === 'forest' || terrain === 'denseForest') {
        // A forest mixes pines and broadleaf trees; dense forest is all dark pines, and more of them.
        const dense = terrain === 'denseForest';
        const count = full ? (dense ? 9 : 6) : (dense ? 3 : 2);
        const grow = full ? 1 : 1.45;
        for (let k = 0; k < count; k++) {
          const a = j(10 + k) * TAU;
          const d = Math.sqrt(j(20 + k)) * 0.8;
          const u = j(30 + k);
          // Skewed height curve: saplings and regular canopy, with occasional ancient giants up to ~3x taller.
          const hgt = (0.52 + 0.75 * u + 1.85 * u * u * u * u) * (dense ? 1.12 : 1) * grow;
          const wid = Math.pow(hgt, 0.72) * (0.82 + 0.3 * j(35 + k));
          const broad = !dense && j(45 + k) > 0.55;
          const tint = 0.86 + 0.28 * j(50 + k);
          const base = broad ? BROAD : dense ? DENSE_PINE : PINE;
          const tx = x + Math.cos(a) * d;
          const tz = z + Math.sin(a) * d;
          if (blocked(tx, tz, wid * 0.3)) continue;
          const treePool = broad ? pools.broad : pools.pine;
          const ti = treePool.add(
            tx, top - 0.01, tz, wid, broad ? hgt * 0.85 : hgt, wid, j(55 + k) * TAU,
            lin(base[0] * tint), lin(base[1] * tint), lin(base[2] * tint * 0.96), veil,
          );
          refs.push([treePool, ti]);
        }
      } else if (terrain === 'mountains' || terrain === 'rocky' || (terrain === 'hills' && j(5) > 0.5)) {
        // As the 2D view: a peak deep in the mountains stands taller, and a lower one stands on the
        // edge to each known mountain hex to the east and in front, so they close into a range.
        const big = terrain === 'mountains';
        const stone = big ? STONE : BOULDER;
        const rocks = big ? [[-0.05, 0.05, 1.7]] : terrain === 'rocky' ? [[-0.2, -0.05, 0.85], [0.28, 0.2, 0.6]] : [[0.1, 0.05, 0.55]];
        if (big) {
          const joined = EDGE_NEIGHBOURS.map(([dq, dr]) => sameGround({ q: h.q + dq, r: h.r + dr }, 'mountains'));
          rocks[0][2] = 1.35 + 0.14 * joined.filter(Boolean).length + 0.5 * j(6);
          RIDGE_WAYS.forEach(([way, ox, oy], k) => {
            if (joined[way]) rocks.push([ox + (j(60 + k) - 0.5) * 0.3, oy + (j(63 + k) - 0.5) * 0.12, 1.0 + 0.7 * j(66 + k)]);
          });
          if (full && !joined[1] && !joined[2]) rocks.push([0.38, 0.28, 0.75]);
        }
        rocks.forEach(([ox, oy, k], n) => {
          if (blocked(x + ox, z + oy, 0.55 * k * 0.6)) return;
          const pool = pools.rocks[Math.floor(j(70 + n) * 3) % 3];
          const tint = 0.9 + 0.2 * j(73 + n);
          const at = pool.add(
            x + ox, top - 0.05, z + oy, 0.55 * k, (big ? 0.9 : 0.62) * k, 0.55 * k, j(76 + n) * TAU,
            lin(stone[0] * tint), lin(stone[1] * tint), lin(stone[2] * tint), veil,
          );
          pool.x.aSnow[at] = big && k > 1.2 ? 1 : 0;
          refs.push([pool, at]);
        });
      }

      if (terrain === 'grassland' || terrain === 'hills' || terrain === 'sand') {
        const plantTree = (tx, tz, hgt, broad, denseEdge, salt) => {
          const wid = Math.pow(hgt, 0.72) * (0.82 + 0.28 * j(salt));
          if (hexNorm(tx - x, tz - z) > 0.78 || blocked(tx, tz, wid * 0.32)) return;
          const tint = 0.88 + 0.24 * j(salt + 1);
          const base = broad ? BROAD : denseEdge ? DENSE_PINE : PINE;
          const treePool = broad ? pools.broad : pools.pine;
          const ti = treePool.add(
            tx, top - 0.01, tz, wid, broad ? hgt * 0.85 : hgt, wid, j(salt + 2) * TAU,
            lin(base[0] * tint), lin(base[1] * tint), lin(base[2] * tint * 0.96), veil,
          );
          refs.push([treePool, ti]);
        };
        const plantRock = (rx, rz, sx, sy, sz, stone, salt) => {
          if (hexNorm(rx - x, rz - z) > 0.76 || blocked(rx, rz, sx * 0.65)) return;
          const pool = pools.rocks[Math.floor(j(salt) * 3) % 3];
          const tint = 0.9 + 0.2 * j(salt + 1);
          const at = pool.add(
            rx, top - 0.04, rz, sx, sy, sz, j(salt + 2) * TAU,
            lin(stone[0] * tint), lin(stone[1] * tint), lin(stone[2] * tint), veil,
          );
          pool.x.aSnow[at] = 0;
          refs.push([pool, at]);
        };

        if (terrain === 'grassland' || terrain === 'hills') {
          // Feather forest edges: open hexes bordering woods pick up 1–2 stray trees towards the treeline.
          const woodEdges = [];
          for (let e = 0; e < 6; e++) {
            const nb = { q: h.q + AROUND[e][0], r: h.r + AROUND[e][1] };
            if (!known(nb)) continue;
            const nt = terrainAt(nb);
            if (nt === 'forest' || nt === 'denseForest') woodEdges.push([e, nt === 'denseForest']);
          }
          if (woodEdges.length > 0 && full) {
            const count = woodEdges.length >= 2 && j(141) > 0.45 ? 2 : 1;
            for (let k = 0; k < count; k++) {
              const [edge, denseEdge] = woodEdges[(Math.floor(j(142 + k) * woodEdges.length)) % woodEdges.length];
              const [nx, nz] = EDGE_NORM[edge];
              const px = -nz;
              const pz = nx;
              const along = (j(146 + k) - 0.5) * 0.55;
              const push = 0.38 + 0.34 * j(150 + k);
              const u = j(154 + k);
              const hgt = 0.52 + 0.45 * u + 0.9 * u * u * u;
              const broad = !denseEdge || j(158 + k) > 0.55;
              plantTree(x + nx * push + px * along, z + nz * push + pz * along, hgt, broad, denseEdge, 162 + k * 4);
            }
          } else if (terrain === 'grassland') {
            // Occasional lone broadleaf tree or small 2-tree copse on open plains, or a low mossy boulder.
            const roll = j(171);
            if (roll > 0.82) {
              const a = j(172) * TAU;
              const d = 0.26 + 0.38 * j(173);
              const tx = x + Math.cos(a) * d;
              const tz = z + Math.sin(a) * d;
              const u = j(174);
              const hgt = (0.56 + 0.45 * u + 1.0 * u * u * u) * (full ? 1 : 1.2);
              plantTree(tx, tz, hgt, j(175) > 0.2, false, 176);
              if (full && j(180) > 0.62) {
                const a2 = a + 1.1 + j(181) * 1.4;
                const d2 = 0.26 + 0.14 * j(182);
                plantTree(tx + Math.cos(a2) * d2, tz + Math.sin(a2) * d2, hgt * (0.62 + 0.16 * j(183)), true, false, 184);
              }
            } else if (full && roll < 0.11) {
              const a = j(190) * TAU;
              const d = 0.22 + 0.38 * j(191);
              const r = 0.22 + 0.1 * j(192);
              plantRock(x + Math.cos(a) * d, z + Math.sin(a) * d, r, r * (0.65 + 0.2 * j(193)), r * (0.85 + 0.25 * j(194)), FIELD_ROCK, 195);
            }
          } else if (terrain === 'hills' && full && j(171) > 0.88) {
            const a = j(172) * TAU;
            const d = 0.28 + 0.34 * j(173);
            plantTree(x + Math.cos(a) * d, z + Math.sin(a) * d, 0.52 + 0.22 * j(174), j(175) > 0.45, false, 176);
          }
        } else if (terrain === 'sand' && full && j(190) > 0.85) {
          const a = j(191) * TAU;
          const d = 0.2 + 0.38 * j(192);
          const r = 0.22 + 0.12 * j(193);
          plantRock(x + Math.cos(a) * d, z + Math.sin(a) * d, r, r * (0.58 + 0.2 * j(194)), r * (0.85 + 0.25 * j(195)), COAST_ROCK, 196);
        }
      }
    }
    for (const pool of all) pool.end();
    buildWater(waters, isLand);
    return { box, veilMap, waters, isLand };
  }

  /**
   * The terrain as last filled: what it was filled from and for which cells. A repaint that would
   * fill the same things again (a frame of a walk's glide, of a pan, of the camera easing) keeps
   * the meshes instead, which is most repaints: filling is by far the dearest part of one.
   * When only VISIBLE <-> REMEMBERED changed (no newly revealed hexes), `updateFogVeil` updates
   * only the per-instance `aVeil` attribute in place instead of rebuilding all meshes.
   */
  let kept = null;
  /** Everything but fog visibility transitions, cells and clearings that decides geometry. */
  function contentKey(frame) {
    const { size } = frame.view;
    return [
      frame.fog?.knownCount ?? 0, frame.weather === 'storm' ? 1 : 0,
      size >= PROP_MIN_SIZE ? 1 : 0, size >= FULL_PROP_SIZE ? 1 : 0,
    ].join('|');
  }
  const clearingKey = (c) => `${c.at.q},${c.at.r},${c.x.toFixed(2)},${c.z.toFixed(2)},${c.radius}`;

  /** Fast path: only update `aVeil` on hexes whose VISIBLE/REMEMBERED state flipped. */
  function updateFogVeil(fog) {
    const touched = new Set();
    let waterChanged = false;
    for (const entry of kept.veilMap) {
      const next = fog.stateAt(entry.h);
      if (next === entry.st) continue;
      entry.st = next;
      const veil = next === FOG.REMEMBERED ? (entry.isWater ? 0.45 : REMEMBERED_MIX) : 0;
      for (const [pool, idx] of entry.refs) {
        pool.x.aVeil[idx] = veil;
        touched.add(pool);
      }
      if (entry.isWater) {
        kept.waters[entry.waterIdx].veil = veil;
        waterChanged = true;
      }
    }
    for (const pool of touched) {
      if (pool.mesh) pool.mesh.geometry.attributes.aVeil.needsUpdate = true;
    }
    if (waterChanged) buildWater(kept.waters, kept.isLand);
  }

  /**
   * Make the terrain's meshes right for `frame`: kept if they already are, else filled again. A
   * frame may offer more than it shows (`frame.wider()`: `{ cells, clearings }` a little past the
   * screen's edge), and is then filled from that, so the frames that follow can keep the meshes.
   * A frame with `bare` ground (the battle scene) is always filled.
   */
  function terrain(frame) {
    const key = frame.bare ? null : contentKey(frame);
    const fog = frame.fog ?? null;
    const has = frame.has ?? null;
    const fogRev = fog?.revision ?? 0;
    if (kept && key !== null && kept.key === key && kept.fog === fog && kept.tileAt === frame.tileAt && kept.has === has
      && frame.cells.every((h) => kept.cells.has(fogKey(h.q, h.r)))
      && (frame.clearings ?? []).every((c) => kept.clearings.has(clearingKey(c)))) {
      if (kept.fogRev !== fogRev && fog) {
        updateFogVeil(fog);
        kept.fogRev = fogRev;
      }
      return;
    }
    const wider = key !== null ? frame.wider?.() ?? null : null;
    const cells = wider?.cells ?? frame.cells;
    const clearings = wider?.clearings ?? frame.clearings ?? [];
    const built = fill(frame, cells, clearings);
    shade(built.box);
    kept = key === null ? null : {
      key, fog, fogRev, tileAt: frame.tileAt, has,
      cells: new Set(cells.map((h) => fogKey(h.q, h.r))), clearings: new Set(clearings.map(clearingKey)),
      veilMap: built.veilMap, waters: built.waters, isLand: built.isLand,
    };
  }

  /** The camera as tiltView projects, placed where such an eye would be so the light and glints read right. */
  function aim(view) {
    const tx = view.cam.x / BASE_HEX_SIZE;
    const tz = view.cam.y / BASE_HEX_SIZE;
    const sq = view.squash ?? TILT_SQUASH;
    const dist = view.P / (BASE_HEX_SIZE * view.zoom);
    const out = dist * Math.sqrt(Math.max(0.01, 1 - sq * sq));
    // The eye stands off towards the near edge of the screen, wherever the map is turned.
    camera.position.set(tx + out * view.sa, dist * sq, tz + out * view.ca);
    camera.lookAt(tx, 0, tz);
    camera.updateMatrixWorld(true);
    // three multiplies projection by the inverse of the camera's place: fold that place in, and the product is the tilted view's matrix.
    camera.projectionMatrix.fromArray(glClipMatrix(view)).multiply(camera.matrixWorld);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  }

  /** The sun's shadows cover the cells in view; the box is snapped so it does not creep while panning. */
  function shade(box) {
    if (!Number.isFinite(box.minX)) return;
    shadeBox = box;
    const snap = (v, step) => Math.round(v / step) * step;
    const cx = snap((box.minX + box.maxX) / 2, 2);
    const cz = snap((box.minZ + box.maxZ) / 2, 2);
    const half = Math.ceil((Math.hypot(box.maxX - box.minX, box.maxZ - box.minZ) / 2 + 4) / 4) * 4;
    sun.target.position.set(cx, 0, cz);
    sun.position.copy(U.uSunDir.value).multiplyScalar(half + 30).add(sun.target.position);
    const sc = sun.shadow.camera;
    sc.left = -half; sc.right = half; sc.top = half; sc.bottom = -half;
    sc.near = 1; sc.far = 2 * half + 60;
    sc.updateProjectionMatrix();
  }

  let pxW = 0;
  let pxH = 0;
  let pxRatio = 0;
  let stormNow = false;
  let ready = false;
  let ambientTick = 0;
  let weatherState = null;
  // How far the storm's light has come in (0 calm … 1 storm): it follows `stormNow` over a couple of seconds,
  // so a storm darkens the land by degrees and lifts the same way. With reduced motion it is a cut.
  let stormK = 0;
  let stormAt = null;
  let wakeTarget = 0;
  let wakeK = 0;
  const STORM_SECONDS = 2.5;
  // The day's light follows the clock's turn the same way: `dayK` eases towards `dayTarget` (turns; a fraction
  // between two), so a step moves the sun a little, not in a jump. A long way off (a game loaded) is a cut.
  let dayTarget = DEFAULT_TURN;
  let dayK = DEFAULT_TURN;
  let dayShown = null;
  // How far under ground the frame is (`frame.inside`, 0 … 1): the sun and the sky's light are shut out by so much.
  let inside = 0;
  const DAY_EASE = 2.2; // per second
  const DAY_CUT = 8; // turns
  /** How much of the sky's light is lost fully under ground: a little is left, so the rock keeps its shape. */
  const INSIDE_SKY = 0.85;
  let shadeBox = null;
  // (The water runs faster in a storm; its clock is kept as a sum, so a change of pace never makes it jump.)
  let waterClock = 0;
  let waterAt = null;

  /** Update shadow map, shader quality and pixel-ratio cap at runtime. */
  function setQuality(next) {
    if (!next) return;
    const prevShadowOn = renderer.shadowMap.enabled;
    const prevShadowSoft = prof.shadowSoft;
    const prevShadowSize = prof.shadowSize;
    prof = next;
    U.uLandQ.value = prof.landQuality;
    U.uWaterQ.value = prof.waterQuality;
    glWeather?.setRainScale(prof.rainScale);
    air.setScale(prof.rainScale);
    cave.setDetail(prof.landQuality > 0 ? 7 : 4);

    const shadowOn = prof.shadowSize > 0;
    renderer.shadowMap.enabled = shadowOn;
    sun.castShadow = shadowOn;
    renderer.shadowMap.type = prof.shadowSoft ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    if (shadowOn && prof.shadowSize !== prevShadowSize) {
      sun.shadow.mapSize.set(prof.shadowSize, prof.shadowSize);
      if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
    } else if (!shadowOn && sun.shadow.map) {
      sun.shadow.map.dispose();
      sun.shadow.map = null;
    }
    if (shadowOn !== prevShadowOn || prof.shadowSoft !== prevShadowSoft) {
      scene.traverse((obj) => {
        if (obj.material) obj.material.needsUpdate = true;
      });
    }
    if (shadowOn) renderer.shadowMap.needsUpdate = true;

    if (pxW > 0 && pxH > 0) {
      const ratio = Math.min(window.devicePixelRatio || 1, prof.glMaxDpr ?? MAX_RATIO);
      if (ratio !== pxRatio) {
        renderer.setPixelRatio(ratio);
        renderer.setSize(pxW, pxH, false);
        pxRatio = ratio;
      }
    }
  }

  /** Set the light and the shaders' storm (`k`) and Wake mood (`wake`, 0..1). */
  function mood(k, wake) {
    const day = dayLightAt(dayK);
    // The Wake and a storm colour the day's light and scale its strength, so a night stays a night under them.
    sun.color.setRGB(day.sun[0] / 255, day.sun[1] / 255, day.sun[2] / 255).lerp(WAKE_HIGH.sun, wake * 0.72).lerp(STORM.sun, k);
    sun.intensity = day.power * (1 + (WAKE_HIGH.power / CALM.power - 1) * wake * 0.7) * (1 + (STORM.power / CALM.power - 1) * k);
    hemi.color.setRGB(day.sky[0] / 255, day.sky[1] / 255, day.sky[2] / 255).lerp(WAKE_HIGH.sky, wake * 0.75).lerp(STORM.sky, k * (1 - 0.6 * day.night));
    hemi.intensity = day.hemi * (1 - INSIDE_SKY * inside);
    // Inside, what is left of the sky's light takes the place's grade: cold in a cave, warm in a ruin.
    const grade = inside > 0 ? air.set : null;
    if (grade) {
      hemi.color.lerp(GRADE_SKY.setRGB(...grade.sky), grade.grade);
      hemi.groundColor.copy(HEMI_GROUND).lerp(GRADE_SKY.setRGB(...grade.ground), grade.grade);
    } else hemi.groundColor.copy(HEMI_GROUND);
    fillLight.intensity = day.fill * (1 - inside);
    sun.intensity *= 1 - inside;
    // (No sun finds its way into a cave: the lantern is the light.)
    if (cave.visible) { sun.intensity *= CAVE_SUN; hemi.intensity *= CAVE_SKY; }
    U.uNight.value = day.night;
    U.uGlow.value = day.glow;
    U.uDay.value = day.day;
    if (dayShown !== dayK) {
      // The sun has moved: its light on the water, and its shadows.
      dayShown = dayK;
      U.uSunDir.value.set(day.from[0], day.from[1], day.from[2]);
      if (shadeBox) shade(shadeBox);
      if (renderer.shadowMap.enabled) renderer.shadowMap.needsUpdate = true;
    }
    U.uStorm.value = k;
    U.uWake.value = wake;
    return day;
  }

  function render(t, weatherNowState = weatherState, { full = false } = {}) {
    if (!ready) return;
    if (weatherNowState !== undefined) weatherState = weatherNowState;
    const time = motion ? t : 0;
    const target = stormNow ? 1 : 0;
    if (!motion || stormAt === null) {
      stormK = target;
      wakeK = wakeTarget;
    } else {
      const step = Math.min(0.25, Math.max(0, t - stormAt)) / STORM_SECONDS;
      if (stormK !== target) stormK = target > stormK ? Math.min(target, stormK + step) : Math.max(target, stormK - step);
      if (wakeK !== wakeTarget) wakeK = wakeTarget > wakeK ? Math.min(wakeTarget, wakeK + step) : Math.max(wakeTarget, wakeK - step);
    }
    if (!motion || stormAt === null || Math.abs(dayTarget - dayK) > DAY_CUT) dayK = dayTarget;
    else if (dayK !== dayTarget) {
      const dt = Math.min(0.25, Math.max(0, t - stormAt));
      dayK += (dayTarget - dayK) * (1 - Math.exp(-dt * DAY_EASE));
      if (Math.abs(dayTarget - dayK) < 0.004) dayK = dayTarget;
    }
    stormAt = t;
    const day = mood(stormK, wakeK);
    waterClock += motion && waterAt !== null ? Math.min(0.25, Math.max(0, t - waterAt)) * (1 + 1.4 * stormK) : 0;
    waterAt = t;
    U.uTime.value = time;
    figures.tick(time);
    air.tick(time, day);
    U.uWaterTime.value = waterClock;
    if (!full && renderer.shadowMap.enabled && prof.shadowAmbientEvery > 0) {
      ambientTick += 1;
      if (ambientTick >= prof.shadowAmbientEvery) {
        ambientTick = 0;
        renderer.shadowMap.needsUpdate = true;
      }
    }
    // 1. Opaque sky gradient backdrop (no tone mapping, clears colour + depth).
    const prevAutoClear = renderer.autoClear;
    const prevTone = renderer.toneMapping;
    renderer.autoClear = false;
    renderer.clear(true, true, false);
    skyQuad.visible = !inside;
    darkQuad.visible = !!inside;
    if (!inside) renderer.toneMapping = THREE.NoToneMapping;
    renderer.render(skyScene, skyCamera);
    renderer.toneMapping = prevTone;
    // 2. 3D terrain, water, props and figures.
    renderer.render(scene, camera);
    renderer.autoClear = prevAutoClear;
    // 3. Optional GPU weather overlay pass (zero extra 2D canvas or compositor layer).
    if (glWeather && weatherState) glWeather.render(renderer, pxW, pxH, t, weatherState);
  }

  /**
   * A full repaint: the frame is the one drawGrid and drawTiltGrid take (its view must be a TiltView).
   * @param {number} t seconds
   */
  function draw(frame, t, weatherNowState = weatherState) {
    const { width, height, view } = frame;
    const ratio = Math.min(window.devicePixelRatio || 1, prof.glMaxDpr ?? MAX_RATIO);
    if (width !== pxW || height !== pxH || ratio !== pxRatio) {
      renderer.setPixelRatio(ratio);
      renderer.setSize(width, height, false);
      pxW = width; pxH = height; pxRatio = ratio;
    }
    stormNow = frame.weather === 'storm';
    wakeTarget = Math.max(0, Math.min(1, (frame.wakeBand ?? 0) / 4));
    // (A frame with no turn, the battle's, keeps the light the map last had.)
    if (Number.isFinite(frame.turn)) dayTarget = frame.turn;
    inside = Math.max(0, Math.min(1, frame.inside ?? 0));
    // (The light itself is set in render, by degrees: `mood`.)
    U.uDetail.value = Math.max(0, Math.min(1, (view.size - 14) / 14));
    aim(view);
    U.uBg.value.copy(inside ? BG_INSIDE : BG_LAND);
    terrain(frame);
    cave.fill(frame);
    figures.fill(frame.figures ?? [], frame.lamp ?? null);
    air.fill(frame, figures.lights(), renderer.getPixelRatio());
    if (renderer.shadowMap.enabled) {
      renderer.shadowMap.needsUpdate = true;
      ambientTick = 0;
    }
    ready = true;
    render(t, weatherNowState, { full: true });
  }

  return { canvas, draw, render, setQuality, hasWeather: !!glWeather };
}
