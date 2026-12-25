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
 * repaints `render` only moves time on, for the water and the wind. Either way
 * the scene itself is drawn (`paint`) once, at the end of the display's frame
 * (core/frameTurn.js): on a walk both happen in one, and only the last is seen.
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
 *
 * The land is seven countries (data/countries.js), and how each looks is
 * countryLook.js's: its ground and water, its trees (countryProps.js), what
 * lies on the ground (countryGround.js), and the light and air of the one the
 * wanderer stands in (`mood`, countryAir.js), which eases over as a border is
 * crossed. Ground and growth run from one country into the next over a hex or
 * two, by known neighbours only: what lies past the fog does not show in it.
 */
import * as THREE from '../vendor/three.module.min.js';
import { FOG } from '../world/mapMemory.js';
import { fogRings, fogKey } from './fogArt.js';
import { dayLightAt, DEFAULT_TURN } from './dayLight.js';
import { COUNTRY_IDS } from '../data/countries.js';
import { hashCoords } from '../core/hash.js';
import { BASE_HEX_SIZE } from './camera.js';
import { terrainHeight, UNKNOWN_HEIGHT, isWaterTerrain, TILT_SQUASH } from './tiltView.js';
import { COAST_GROUND, COAST_WATER, cragColour, shoreStyle } from './coastStyle.js';
import { lightTide, reachDepth, reachSheen, reachSwell, reachLift, reachRipple, reachFoam } from './reachTide.js';
import { POOLS, poolShape } from './whirlpool.js';
import { beastUnder } from './leviathanWater.js';
import { foamTile, waveTile, seaWaves } from './seaDetail.js';
import { landLift, landDepth, landShallows } from './landWater.js';
import { shoreOf, strandAt, strandBeat, strandEdge, strandWash, strandSlope, strandCliff } from './strand.js';
import {
  tileColour, EDGE_NEIGHBOURS, SOIL_MIX, UNKNOWN_TOP, UNKNOWN_FADE_RINGS, unknownVeil,
  WATER_CALM, WATER_STORM, REMEMBERED_MIX, REMEMBERED_LAND, RIDGE_WAYS,
} from './tiltRenderer.js';
import { glClipMatrix } from './glCamera.js';
import { createSight } from './inSight.js';
import { colour, extend, lin, merge, NOISE, Pool, shadowsOf } from './glKit.js';
import { createFigures } from './glFigures.js';
import { createGlBoatWake } from './glBoatWake.js';
import { boulderGeometry, bouldersAt, sprayGeometry, sprayMaterial } from './rockyShore.js';
import { createRng } from '../core/rng.js';
import { createGlWarden, WARDEN_SKIN } from './glWarden.js';
import { createGlWeather } from './glWeather.js';
import { createInteriorAir } from './interiorAir.js';
import { ruinPlan, RUIN_ARENA } from './interiorRuins.js';
import { FLOOR_LOOKS, PLAIN_FLOOR, floorAt, floorsKey, ruinFloors } from './ruinFloors.js';
import { TERRAIN_COLORS } from './terrainStyle.js';
import { createGlCave } from './glCave.js';
import { darkCorners, DARK_INSIDE } from './insideDark.js';
import { LOOKS, countryIndex, countryBorders, lightAt, easeLight } from './countryLook.js';
import { PROPS } from './countryProps.js';
import { COUNTRY_GROUND, STREWN } from './countryGround.js';
import { createCountryAir } from './countryAir.js';
import { qualityProfile } from '../core/quality.js';
import { atFrameEnd } from '../core/frameTurn.js';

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
  // The same neighbours touch each point on every hex. Keep AROUND order for the sums.
  const touching = points.map(([x, z]) => AROUND.flatMap(([q, r], i) =>
    hexNorm(x - SQ3 * (q + r / 2), z - 1.5 * r) <= 0.8661 ? [i] : []));
  // Each shared point has a fixed matching corner or edge midpoint on its
  // neighbours. Resolve these once, without hashing projected coordinates.
  const twins = touching.map((sides, p) => sides.map((side) => {
    const [q, r] = AROUND[side];
    const x = points[p][0] - SQ3 * (q + r / 2);
    const z = points[p][1] - 1.5 * r;
    return points.findIndex(([px, pz]) => Math.abs(px - x) < 1e-6 && Math.abs(pz - z) < 1e-6);
  }));
  return { points, order, touching, twins };
})();

function waterNeighbours(w, byKey, neighbours) {
  for (let i = 0; i < 6; i++) {
    const [dq, dr] = AROUND[i];
    neighbours[i] = byKey.get((w.h.q + dq) * 65536 + w.h.r + dr);
  }
}

/** Sight moved over mapped water. Only the veil changes, including its shared edges and corners. */
export function updateWaterVeils(waters, veil) {
  const byKey = new Map();
  for (const w of waters) byKey.set(w.h.q * 65536 + w.h.r, w);
  const neighbours = [];
  let v = 0;
  for (const w of waters) {
    waterNeighbours(w, byKey, neighbours);
    for (const touching of WATER_TOP.touching) {
      let sum = w.veil, n = 1;
      for (const i of touching) {
        const other = neighbours[i];
        if (other) { sum += other.veil; n++; }
      }
      veil[v++] = sum / n;
    }
  }
}

/**
 * How a water hex looks by its country (countryLook.js `water`), as the twelve numbers a point of it carries: its
 * colour by a shore and out in the deep (linear), how frozen, misted and leaf-strewn it is, and the colour of the
 * lights in it. `mid`: how much of the second look there is (countryBorders).
 */
export function waterTone(a, b = a, mid = 0) {
  const of = (w) => [...w.near.map((v) => lin(v * 0.85)), ...w.far.map((v) => lin(v * 0.85)), w.ice, w.mist, w.litter, ...w.glow.map((v) => v / 255)];
  const from = of(a);
  if (b === a || !mid) return from;
  return of(b).map((v, i) => from[i] + (v - from[i]) * mid);
}
const TONES = 12;
const PLAIN_WATER = waterTone(LOOKS[0].water);
const COAST_TONES = Object.fromEntries(Object.entries(COAST_WATER).map(([id, style]) => [id, waterTone(style)]));

const WATER_ATTRS = { position: 3, aVeil: 1, aShoreD: 1, aDepth: 1, aShoreDir: 2, aSea: 1, aNear: 3, aFar: 3, aStill: 3, aLights: 3, aStrand: 4 };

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
    aNear: new Float32Array(points * 3), aFar: new Float32Array(points * 3), aStill: new Float32Array(points * 3), aLights: new Float32Array(points * 3),
    aStrand: new Float32Array(points * 4),
  };
}

/** A pan keeps the same ground and fog. A vertex depends only on the tiles
 * touching it, including their updated sea values. Reuse the whole tile if
 * none of these have changed. An unchanged tile keeps its object identity. */
function retainWater(out, waters, byKey, previous, stableSea) {
  const from = new Int32Array(waters.length).fill(-1);
  const changed = [];
  let last = -1;
  for (let j = 0; j < previous.length; j++) {
    const w = previous[j];
    const i = byKey.get(fogKey(w.h.q, w.h.r));
    if (i === undefined) { changed.push(w.h); continue; }
    if (waters[i] !== w || !stableSea[i]) continue;
    // Row order also settles ties between equally close shores.
    if (i <= last) return null;
    last = i;
    from[i] = j;
  }
  for (let i = 0; i < waters.length; i++) if (from[i] < 0) changed.push(waters[i].h);
  for (const h of changed) {
    for (const [dq, dr] of AROUND) {
      const i = byKey.get(fogKey(h.q + dq, h.r + dr));
      if (i !== undefined) from[i] = -1;
    }
  }

  // Source and destination are in the same order. Move towards the start
  // going forwards, then towards the end going backwards, before filling
  // gaps. No second mesh or per-tile scratch buffers are needed.
  function move(i) {
    for (const name in WATER_ATTRS) {
      const n = WATER_POINTS * WATER_ATTRS[name];
      out[name].copyWithin(i * n, from[i] * n, (from[i] + 1) * n);
    }
  }
  for (let i = 0; i < from.length; i++) if (from[i] > i) move(i);
  for (let i = from.length - 1; i >= 0; i--) if (from[i] >= 0 && from[i] < i) move(i);
  return from;
}

/**
 * The water's surface as one mesh: each water hex's top cut into 24 triangles (its six sectors, each
 * in four) over 19 points, every point given its values from where it is in the world, so the same
 * point on two hexes gets the same values and nothing shows where they meet. `waters`:
 * `[{ h, x, z, level, veil, open }]` (`open`: an open deep hex's rings to the nearest shallows or land,
 * ringsToShore; 2 if not given; each is also given `sea` here); `isLand(hex)`: known land (the foam and shallows run along it only; a
 * shore in fog is not given away; the hex it is handed is reused, so it must not keep it).
 * On a pan, `previous` is the water list still in `into`, with the same land and fog.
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
 *    (foam and waves run towards the shore);
 *  - aNear, aFar, aStill, aLights (3 each): how it looks by its country (a hex's `tone`, waterTone; the green
 *    country's if not given), averaged over the hexes the point is on;
 *  - with `shoreAt(hex)` (out of doors: a known land's shoreOf, strand.js), aStrand (4): the beach's colour and
 *    width, and the points on the land's edge are lifted to the beach's back. Without it, all 0 and flat.
 * This runs on every repaint of the terrain that has water in it, so it allocates little: typed
 * arrays throughout, and each point's values worked out once however many hexes share it.
 */
export function waterSurfaceArrays(waters, isLand, into = null, previous = null, shoreAt = null) {
  const out = into ?? waterSurfaceBuffers(waters.length);
  if (out.hexes < waters.length) throw new RangeError(`room for ${out.hexes} water hexes, ${waters.length} given`);
  const byKey = new Map();
  for (let i = 0; i < waters.length; i++) byKey.set(fogKey(waters[i].h.q, waters[i].h.r), i);
  // How much each hex is the sea's: the most open water within two rings of it.
  const stableSea = previous && into ? new Uint8Array(waters.length) : null;
  for (let i = 0; i < waters.length; i++) {
    const w = waters[i];
    let most = openOf(w);
    for (let dq = -2; dq <= 2 && most < SEA_RINGS[1]; dq++) {
      for (let dr = Math.max(-2, -dq - 2); dr <= Math.min(2, -dq + 2); dr++) {
        const index = byKey.get(fogKey(w.h.q + dq, w.h.r + dr));
        if (index !== undefined) most = Math.max(most, openOf(waters[index]));
      }
    }
    const sea = Math.min(1, Math.max(0, (most - SEA_RINGS[0]) / (SEA_RINGS[1] - SEA_RINGS[0])));
    if (stableSea && w.sea === sea) stableSea[i] = 1;
    w.sea = sea;
  }
  const retained = stableSea && retainWater(out, waters, byKey, previous, stableSea);
  // The depth and sea of the water hexes a point is on (one inside a hex, two on an edge, up to three at a corner).
  let onDepth = 0; let onSea = 0; let onVeil = 0;
  const mixedTone = new Float64Array(TONES);
  let onTone;
  const neighbours = [];
  const over = (w, p) => {
    let n = 1; onDepth = depthOf(w); onSea = w.sea; onVeil = w.veil;
    onTone = w.tone ?? PLAIN_WATER;
    for (const j of WATER_TOP.touching[p]) {
      const index = neighbours[j];
      if (index === undefined) continue;
      const t = waters[index];
      if (n === 1) { mixedTone.set(onTone); onTone = mixedTone; }
      n += 1; onVeil += t.veil; onDepth += depthOf(t); onSea += t.sea;
      const tone = t.tone ?? PLAIN_WATER;
      for (let i = 0; i < TONES; i++) onTone[i] += tone[i];
    }
    if (n === 1) return;
    onDepth /= n; onSea /= n; onVeil /= n;
    for (let i = 0; i < TONES; i++) onTone[i] /= n;
  };
  const landX = new Float64Array(18);
  const landZ = new Float64Array(18);
  const shores = [];
  const away = new Float64Array(18);
  const beach = new Float64Array(5);
  const probe = { q: 0, r: 0 };
  const { position, aVeil, aShoreD, aDepth, aShoreDir, aSea, aStrand } = out;
  const toned = [out.aNear, out.aFar, out.aStill, out.aLights];
  for (let wi = 0; wi < waters.length; wi++) {
    if (retained && retained[wi] >= 0) continue;
    const w = waters[wi];
    // Known land within two rings: the shore this hex's points may be near.
    let lands = 0;
    for (let dq = -2; dq <= 2; dq++) {
      for (let dr = Math.max(-2, -dq - 2); dr <= Math.min(2, -dq + 2); dr++) {
        if (!dq && !dr) continue;
        probe.q = w.h.q + dq; probe.r = w.h.r + dr;
        if (!isLand(probe)) continue;
        landX[lands] = SQ3 * (probe.q + probe.r / 2); landZ[lands] = 1.5 * probe.r;
        if (shoreAt) shores[lands] = shoreAt(probe);
        lands += 1;
      }
    }
    waterNeighbours(w, byKey, neighbours);
    for (let p = 0; p < WATER_POINTS; p++) {
      const px = w.x + WATER_TOP.points[p][0];
      const pz = w.z + WATER_TOP.points[p][1];
      const v = wi * WATER_POINTS + p;
      position[v * 3] = px; position[v * 3 + 1] = 0; position[v * 3 + 2] = pz;
      // A neighbour drawn earlier has the exact values for this vertex,
      // including at three-way joins. The first to draw it still sets them.
      let at = -1;
      const sides = WATER_TOP.touching[p];
      for (let i = 0; i < sides.length; i++) {
        const other = neighbours[sides[i]];
        if (other < wi) { at = other * WATER_POINTS + WATER_TOP.twins[p][i]; break; }
      }
      if (at < 0) {
        // The nearest known land, and the way to it: across the edge of that hex that faces the point.
        let d = 2, dx = 0, dz = 0;
        for (let i = 0; i < lands; i++) {
          const x = px - landX[i], z = pz - landZ[i];
          const e = Math.max(0, hexNorm(x, z) - 0.8660254);
          if (e < d) { d = e; dx = x; dz = z; }
        }
        // Only the winning hex needs a shore direction. Test the same three
        // axes as hexNorm in order, retaining the first in case of a tie.
        let sx = 0, sz = 0;
        if (d < 2) {
          const right = dx * 0.5 + dz * 0.8660254;
          const left = -dx * 0.5 + dz * 0.8660254;
          let best = dx, bx = 1, bz = 0;
          if (Math.abs(right) > Math.abs(best)) { best = right; bx = 0.5; bz = 0.8660254; }
          if (Math.abs(left) > Math.abs(best)) { best = left; bx = -0.5; bz = 0.8660254; }
          const s = best > 0 ? -1 : 1;
          sx = bx * s; sz = bz * s;
        }
        over(w, p);
        let depth = onDepth; let sea = onSea;
        const veil = onVeil;
        if (p >= 7 && p <= 12) {
          // Half way out to a corner: half way between the centre's values and the corner's.
          over(w, p - 6);
          depth = (depth + onDepth) / 2; sea = (sea + onSea) / 2;
        }
        for (let i = 0; i < TONES; i++) toned[(i / 3) | 0][v * 3 + (i % 3)] = onTone[i];
        aShoreD[v] = d; aVeil[v] = veil; aDepth[v] = d < 2 ? Math.min(depth, 0.12 + 1.1 * d) : depth;
        aShoreDir[v * 2] = sx; aShoreDir[v * 2 + 1] = sz; aSea[v] = sea;
        if (shoreAt) {
          // (Half way out to a corner the beach is as wide as at the corner, so its edge runs straight between them.)
          const k = p >= 7 && p <= 12 ? p - 6 : p;
          const kx = w.x + WATER_TOP.points[k][0], kz = w.z + WATER_TOP.points[k][1];
          for (let i = 0; i < lands; i++) away[i] = Math.max(0, hexNorm(kx - landX[i], kz - landZ[i]) - 0.8660254);
          strandAt(beach, away, shores, lands);
          for (let i = 0; i < 4; i++) aStrand[v * 4 + i] = beach[i];
          if (k === p) position[v * 3 + 1] = beach[4];
        }
      } else {
        aShoreD[v] = aShoreD[at]; aVeil[v] = aVeil[at]; aDepth[v] = aDepth[at]; aSea[v] = aSea[at];
        aShoreDir[v * 2] = aShoreDir[at * 2]; aShoreDir[v * 2 + 1] = aShoreDir[at * 2 + 1];
        for (const a of toned) for (let i = 0; i < 3; i++) a[v * 3 + i] = a[at * 3 + i];
        if (shoreAt) {
          position[v * 3 + 1] = position[at * 3 + 1];
          for (let i = 0; i < 4; i++) aStrand[v * 4 + i] = aStrand[at * 4 + i];
        }
      }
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
/** How far remembered water is veiled: inside, and out on the land (as REMEMBERED_MIX and REMEMBERED_LAND are for ground). */
const REMEMBERED_WATER = 0.45;
const REMEMBERED_LAND_WATER = 0.4;
/** Where a fight stands in its own hexes (battleArt.js LINEUP_PLAYER). */
const HERE = Object.freeze({ q: 0, r: 0 });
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

/** Inside a ruin, what a hex's `aGround.x` says it is: paving, paving within a wall's hex (interiorRuins.js), or the earth the walls stand in. */
const PAVED = -1;
const PAVED_PART = -2;
const RUIN_EARTH = -3;
/**
 * The ground inside a ruin, for the land's shader (`c` from `base`): flagstones in courses that run the way of their
 * room (`vGround.y`) and on across the hexes, no two of a tone, some cracked, some gone to the dirt under them in worn
 * patches; the hexes are a fine line let into the paving. Each kind of room has its own floor (ruinFloors.js): which
 * is in `vGround.z`, its second colour in `vBase2`, and how marked this hex is in `vLand.x`. Or the dark earth round
 * the building, strewn with chips.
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
    // Which floor this is (ruinFloors.js FLOOR_LAYS): 0 worn flags, 1 a court's great flags gone green, 2 small dark
    // setts, 3 slate, 4 boards, 5 flags under soot, 6 a chequer of square tiles, 7 brick in herringbone. mark is its
    // second colour and stain how much of its own mark lies on this hex, let go towards the hex's sides so the
    // marks run on from hex to hex.
    int look = int(vGround.z + 0.5);
    vec3 mark = vBase2;
    vec2 ha = abs(vLp.xz);
    float stain = vGround.x > -1.5 ? mix(vLand.x, 0.2, smoothstep(0.4, 0.8, max(ha.x, ha.x * 0.5 + ha.y * 0.866))) : 0.2;
    float ca = cos(vGround.y); float sa = sin(vGround.y);
    vec2 q = vec2(p.x * ca + p.y * sa, p.y * ca - p.x * sa);
    q += (vec2(vn(p * 2.6), vn(p * 2.6 + 9.0)) - 0.5) * (look == 4 || look > 5 ? 0.016 : 0.05);
    float ROW = look == 1 ? 0.64 : look == 2 ? 0.25 : look == 3 ? 0.31 : look == 4 ? 0.21 : 0.433;
    float wide; float fx; float fy; vec2 cell;
    if (look == 7) {
      // Bricks two by one, each the next one's neighbour a step up and a step along.
      const float S = 0.15;
      vec2 u = q / S; vec2 g = floor(u); vec2 f = u - g;
      float m = mod(g.x - g.y, 4.0);
      cell = g; fx = f.x; fy = f.y; wide = 2.0; ROW = 1.0;
      if (m > 0.5 && m < 1.5) { cell.x -= 1.0; fx += 1.0; }
      else if (m > 1.5) { wide = 1.0; ROW = 2.0; if (m < 2.5) { cell.y -= 1.0; fy += 1.0; } }
      fx *= S; fy *= S; wide *= S; ROW *= S;
    } else {
      float row = floor(q.y / ROW);
      wide = look == 6 ? ROW
        : look == 1 ? 0.8 + 0.5 * h21(vec2(row, 3.7))
        : look == 2 ? 0.25 + 0.12 * h21(vec2(row, 3.7))
        : look == 3 ? 0.7 + 0.6 * h21(vec2(row, 3.7))
        : look == 4 ? 1.9 + 1.5 * h21(vec2(row, 3.7))
        : 0.5 + 0.32 * h21(vec2(row, 3.7));
      float along = q.x / wide + (look == 6 ? 0.0 : h21(vec2(row, 8.1)));
      float col = floor(along);
      cell = vec2(col, row);
      fx = (along - col) * wide; fy = q.y - row * ROW;
    }
    // How far in from the stone's four sides (hex sizes), and whether the near side is the one that takes the light.
    float edge = min(min(fx, wide - fx), min(fy, ROW - fy));
    float aa = fwidth(q.y) * 0.9 + 0.004;
    float tone = h21(cell + 0.5);
    float wear = fbm(p * 0.55 + 4.0);
    // (How far one stone's tone lies from the next: slates, tiles and bricks are more of a piece than flags.)
    float apart = look == 3 ? 0.2 : look == 6 ? 0.14 : look == 7 ? 0.26 : 0.34;
    vec3 stone = base * (0.8 + 0.59 * (0.34 - apart) + apart * tone) * mix(vec3(1.04, 1.0, 0.93), vec3(0.94, 1.0, 1.04), h21(cell + 7.5));
    if (look == 6) { if (mod(cell.x + cell.y, 2.0) > 0.5) stone = mark * (0.9 + 0.2 * tone); }
    else if (look == 7 || look == 3) stone = mix(stone, mark * (0.85 + 0.3 * tone), step(look == 7 ? 0.6 : 0.8, h21(cell + 1.3)));
    else if (look == 4) {
      // Boards: some darker, all with their grain along them, a knot here and there.
      stone = mix(stone, mark * 1.5, 0.55 * smoothstep(0.45, 0.95, h21(cell + 1.3)));
      stone *= 0.8 + 0.4 * vn(vec2(q.x * 1.7 + tone * 31.0, q.y * 62.0));
      stone *= 1.0 - 0.5 * smoothstep(0.045, 0.01, length(vec2(fx - wide * (0.2 + 0.6 * h21(cell + 5.1)), (fy - ROW * 0.5) * 1.6))) * step(0.6, h21(cell + 6.6));
    }
    stone *= 0.86 + 0.28 * vn(p * 5.0 + tone * 9.0);
    stone *= 1.0 + (0.22 * vn(p * 31.0) - 0.11) * uDetail;
    if (look == 1) {
      // Lichen and moss lie over the flags in patches, thickest where the hex is most marked.
      float lichen = fbm(p * 1.25 + 50.0) + 0.3 * (stain - 0.2);
      stone = mix(stone, mark * (0.7 + 0.5 * vn(p * 17.0)), 0.55 * smoothstep(0.56, 0.74, lichen) * (0.55 + 0.45 * vn(p * 9.0 + 3.0)));
    } else if (look == 3) {
      // Slate: split faces, a little damp.
      stone *= 0.9 + 0.2 * vn(vec2(q.x * 3.0 + tone * 20.0, q.y * 14.0));
      stone *= 1.0 - 0.2 * smoothstep(0.5, 0.75, fbm(p * 1.1 + 31.0) + 0.3 * (stain - 0.2));
      landRough = 0.62;
    } else if (look == 6) landRough = 0.78;
    // A lit arris along the far edges and a dark one along the near: the stones are worn proud of their joints.
    stone *= 1.0 + 0.16 * uDetail * (smoothstep(0.05, 0.02, min(fx, fy)) - smoothstep(0.05, 0.02, min(wide - fx, ROW - fy)));
    // Now and then a stone is cracked across (not a board).
    float crack = abs(fy - ROW * 0.5 + (vn(vec2(fx * 7.0 + tone * 40.0, cell.y)) - 0.5) * 0.22 - (fx - wide * 0.5) * (tone - 0.5) * 1.6);
    float cracked = look == 4 ? 0.0 : step(look == 7 ? 0.95 : 0.88, h21(cell + 2.2)) * uDetail;
    stone *= 1.0 - 0.45 * cracked * smoothstep(0.008 + aa, 0.004, crack);
    vec3 dirt = vec3(0.082, 0.068, 0.05) * (0.7 + 0.6 * vn(p * 11.0)) * (0.85 + 0.3 * vn(p * 37.0));
    // (A court's joints are green: moss, and blades of grass in it.)
    if (look == 1) dirt = mix(dirt, mark * (0.55 + 0.75 * vn(p * 23.0)) + mark * vec3(0.5, 0.7, 0.2) * smoothstep(0.62, 0.8, vn(p * 47.0)), 0.9);
    else if (look == 4) dirt *= 0.6;
    float joint = look == 1 ? 0.014 + 0.034 * wear * vn(p * 6.0 + 2.0) + 0.02 * stain
      : look == 4 || look == 6 ? 0.005 + 0.008 * wear
      : look == 7 || look == 2 ? 0.006 + 0.012 * wear * vn(p * 6.0 + 2.0)
      : 0.006 + 0.026 * wear * vn(p * 6.0 + 2.0);
    float gap = 1.0 - smoothstep(joint, joint + aa + 0.008, edge);
    // Where the floor is most worn, stones have gone, and the dirt lies over the edges of others.
    float worn = vn((cell + vec2(0.5, 0.0)) * vec2(wide, ROW) * 0.8 + 4.0);
    float going = look == 4 ? 0.0 : look == 3 ? 0.3 : look == 6 ? 0.5 : 1.0;
    float gone = going * step(0.95 - 0.36 * going * smoothstep(0.55, 0.85, worn), h21(cell + 4.4));
    float drift = smoothstep(0.58, 0.78, fbm(p * 1.4 + 21.0)) * (look == 4 || look == 6 ? 0.35 : look == 1 || look == 3 ? 0.4 : 0.65);
    c = mix(stone, dirt, max(max(gap * (look == 1 ? 0.85 : 0.68), gone * smoothstep(0.02, 0.05, edge + 0.03 * vn(p * 9.0)) * 0.85), drift * (0.45 + 0.55 * vn(p * 8.0))));
    if (look == 5) {
      // A camp's fires: soot in drifts over the flags, and pale ash in the soot.
      float soot = smoothstep(0.57, 0.76, fbm(p * 0.95 + 12.0) + 0.3 * (stain - 0.2));
      c = mix(c, mark * (0.7 + 0.6 * vn(p * 14.0)), soot * 0.8);
      c += base * 0.22 * soot * smoothstep(0.6, 0.85, vn(p * 19.0) * vn(p * 7.0 + 4.0) * 1.6);
    } else if (look == 2) {
      // Trodden dark along a passage.
      c *= 0.82 + 0.3 * fbm(p * 1.2 + 8.0);
    }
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
/**
 * What is behind the land (sRGB, as it reaches the screen) at `uv` of the screen: the painted country beyond the fog
 * (horizon.js) under the sky's own light, or the sky alone. For the backdrop itself, and for the feet of slabs that
 * stand at the edge of what is known, which go off into it (FOOT). `uCross`: how much of the last country's picture is
 * still there, as a border is crossed.
 */
const BACKDROP = `
  uniform sampler2D uHorizon; uniform sampler2D uHorizonWas; uniform float uCross;
  uniform float uPainted; uniform float uStorm; uniform float uWake; uniform float uNight; uniform float uGlow; uniform vec3 uMurk;
  vec3 backdrop(vec2 uv){
    vec3 calmTop = mix(vec3(24.0, 34.0, 31.0), vec3(42.0, 22.0, 22.0), uWake * 0.85);
    vec3 calmBot = mix(vec3(11.0, 16.0, 17.0), vec3(24.0, 13.0, 14.0), uWake * 0.85);
    calmTop = mix(calmTop, uMurk * 400.0, 0.6 * (1.0 - 0.5 * uWake));
    calmBot = mix(calmBot, uMurk * 200.0, 0.6 * (1.0 - 0.5 * uWake));
    vec3 top = mix(calmTop, vec3(14.0, 20.0, 25.0), uStorm) / 255.0;
    vec3 bot = mix(calmBot, vec3(8.0, 11.0, 15.0), uStorm) / 255.0;
    // Night: darker and bluer. Dawn and dusk: a warmth along the far edge, unless a storm hides it.
    top = mix(top, vec3(9.0, 13.0, 24.0) / 255.0, uNight * 0.85);
    bot = mix(bot, vec3(4.0, 6.0, 11.0) / 255.0, uNight * 0.85);
    top = mix(top, vec3(58.0, 34.0, 30.0) / 255.0, uGlow * 0.6 * (1.0 - uStorm));
    vec3 sky = mix(bot, top, uv.y);
    if (uPainted > 0.5) {
      vec3 land = texture2D(uHorizon, uv).rgb;
      if (uCross > 0.0) land = mix(land, texture2D(uHorizonWas, uv).rgb, uCross);
      land *= mix(vec3(1.0), vec3(0.34, 0.46, 0.68), uNight);
      sky = mix(land, sky, 0.12 + 0.45 * uStorm + 0.12 * uWake);
    }
    return sky;
  }`;
/**
 * The sides of a slab that face what is not known (a bit for each of its six, `openSides`) go off into the backdrop
 * towards their feet, so the known land has no cut edge hanging over the painted one.
 */
const FOOT = (mask) => `
  if (vUp < 0.5 && ${mask} > 0.5) {
    float side = mod(floor(atan(vLp.z, vLp.x) / 1.0471976 + 0.5) + 6.0, 6.0);
    if (mod(floor(${mask} / exp2(side) + 0.001), 2.0) > 0.5) gl_FragColor.rgb = mix(gl_FragColor.rgb, backdrop(gl_FragCoord.xy / uPx), smoothstep(1.0, 0.12, vLp.y));
  }`;
/** At most this many of those about (the wanderer, then the enemies in sight) have the trees before them give way. */
const PARTED = 6;
/**
 * A tree that would stand between the eye and the wanderer, or an enemy in sight, is drawn small, so neither is lost
 * in a wood: `uParted` is where each is (x, z, and how much), `uEye` where the eye stands over the ground, `uLow` how
 * far in front a tree still hides what is behind it, against the map's own tilt (more in a fight, whose eye is lower).
 */
const PARTING = `
  uniform vec3 uParted[${PARTED}]; uniform vec2 uEye; uniform float uLow;
  float parting(vec2 at, float tall, float wide) {
    float k = 0.0;
    for (int i = 0; i < ${PARTED}; i++) {
      if (uParted[i].z <= 0.0) break;
      vec2 d = at - uParted[i].xy;
      vec2 way = normalize(uEye - uParted[i].xy);
      float before = dot(d, way);
      float aside = abs(d.x * way.y - d.y * way.x) - wide * 0.34;
      k = max(k, uParted[i].z * smoothstep(0.42 * uLow, 0.14 * uLow, aside) * smoothstep(-0.5, -0.15, before) * smoothstep(1.15 * tall * uLow + 0.35, 0.7 * tall * uLow + 0.1, before));
    }
    return k;
  }`;
/** The furthest WIND moves a point sideways, for each root of how tall the thing stands and square of how high up it the point is (its gusts at their height). */
const MOST_SWAY = 0.6;
/** Things that bend east with the wind: a gentle sway when calm, gusts rolling across in a storm. */
const WIND = `
  vec4 mvPosition = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    mvPosition = instanceMatrix * mvPosition;
    vec2 at = instanceMatrix[3].xz;
    float tall = length(instanceMatrix[1].xyz);
    if (tall > 0.45) mvPosition.xyz = mix(mvPosition.xyz, instanceMatrix[3].xyz, 0.66 * parting(at, tall, length(instanceMatrix[0].xyz)));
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

/** How far out each band of a fight's far mist stands (u, 1 the end of the ground) and how thick it is. */
const FAR_MIST = Object.freeze([[0.5, 0.16], [0.62, 0.24], [0.74, 0.34], [0.86, 0.5], [0.96, 0.92]]);
/** The far mist's bands as one mesh of quads, the farthest first (`farMist`). */
function farMistBands() {
  const pos = []; const band = [];
  for (const [u, a] of [...FAR_MIST].reverse()) {
    for (const [x, y] of [[-1, 0], [1, 0], [1, 1], [-1, 0], [1, 1], [-1, 1]]) { pos.push(x, y, 0); band.push(u, a); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aBand', new THREE.Float32BufferAttribute(band, 2));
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
  // (three, which hears of it first, has made itself a new shadow map: ours has to be told of the pools' casters again.)
  canvas.addEventListener('webglcontextrestored', () => { kept = null; shadowsOf(renderer, all, figures.casters); onRestore(); });

  renderer.setClearColor(0x0b1011, 1);
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.92;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.enabled = prof.shadowSize > 0;
  renderer.shadowMap.type = prof.shadowSoft ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.Camera();
  // Opaque vertical sky backdrop drawn inside WebGL (smoothly darkens with uStorm, zero CSS repaints), the first thing in the
  // scene (a Group's `renderOrder` goes before its children's). Not a scene of its own: the shadows would then be drawn after it
  // (`paint`). (Drawn last, at the far plane, it would only be shaded where it shows; but a hex's side seen edge on can lie at
  // the far plane too, by rounding, and the sky then took a speck of it.)
  const skies = new THREE.Group();
  skies.renderOrder = -1000;
  scene.add(skies);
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
  const LAND_TINT = new THREE.Color();

  const U = {
    uTime: { value: 0 },
    uWaterTime: { value: 0 },
    uKeel: { value: new THREE.Vector4() },
    uHull: { value: new THREE.Vector2() },
    uTide: { value: new THREE.Vector4(0,0,0,0) },
    uFine: { value: 0 }, // whether the water has the sea's waves and foam (seaDetail.js): 0 under a roof, 1 in the Reach, 2 on the land above the stair (landWater.js)
    uPools: { value: Array.from({ length: POOLS }, () => new THREE.Vector4()) }, // the Reach's whirlpools in view (whirlpool.js): none anywhere else
    uBeast: { value: new THREE.Vector4() }, uWash: { value: new THREE.Vector2() }, // the Leviathan under the Reach (leviathanWater.js)
    uTideWaves: { value: null },
    uTideFoam: { value: null },
    uStrand: { value: 0 }, // whether this land has beaches (strand.js): all of it out of doors
    uStorm: { value: 0 },
    uWake: { value: 0 },
    // The day (dayLight.js): how far into night, the warmth of dawn and dusk, and how much of the sun's sparkle is on the water.
    uNight: { value: 0 },
    uGlow: { value: 0 },
    uDay: { value: 1 },
    uWind: { value: motion ? 1 : 0 },
    uParted: { value: Array.from({ length: PARTED }, () => new THREE.Vector3()) },
    uEye: { value: new THREE.Vector2(0, 10) },
    uLow: { value: 1 },
    uDetail: { value: 1 },
    uLandQ: { value: prof.landQuality },
    uWaterQ: { value: prof.waterQuality },
    uBg: { value: colour(...BG) },
    // How far ground out of sight loses its colour (glKit.js): out on the land.
    uFaded: { value: 1 },
    // The hour's grade (glKit.js HOUR).
    uWarm: { value: new THREE.Vector3(1, 1, 1) },
    uMoon: { value: 0 },
    // The murk of the country the wanderer stands in, for the sky behind the land (sRGB 0…1).
    uMurk: { value: new THREE.Vector3(BG[0] / 255, BG[1] / 255, BG[2] / 255) },
    // The painted country beyond the fog (BACKDROP), the one before it while it goes, and the canvas's size in pixels.
    uHorizon: { value: null },
    uHorizonWas: { value: null },
    uCross: { value: 0 },
    uPainted: { value: 0 },
    uPx: { value: new THREE.Vector2(1, 1) },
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

  // WebGL 2 texture storage is immutable. A phone turning on its side
  // needs a fresh allocation, even when its country has not changed.
  let landscape = null;
  let landscapeWas = null;
  const skyQuad = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      uniforms: { uStorm: U.uStorm, uWake: U.uWake, uNight: U.uNight, uGlow: U.uGlow, uMurk: U.uMurk,
        uHorizon: U.uHorizon, uHorizonWas: U.uHorizonWas, uCross: U.uCross, uPainted: U.uPainted },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `varying vec2 vUv;\n${BACKDROP}\nvoid main(){ gl_FragColor = vec4(backdrop(vUv), 1.0); }`,
      depthTest: false,
      depthWrite: false,
    }),
  );
  skyQuad.frustumCulled = false;
  skies.add(skyQuad);
  // The far mist (a fight's: `frame.bare`). The low camera sees the ground to where the clip range ends (glCamera.js,
  // Y = -P), a straight cut across the painted land. Standing bands of the painting's own colour, each at its depth, take
  // the ground by degrees before that, so the one runs into the other and what stands nearer stands clear of them.
  const farScene = new THREE.Scene();
  const farMist = new THREE.Mesh(farMistBands(), new THREE.ShaderMaterial({
    uniforms: { uStorm: U.uStorm, uWake: U.uWake, uNight: U.uNight, uGlow: U.uGlow, uMurk: U.uMurk,
      uHorizon: U.uHorizon, uHorizonWas: U.uHorizonWas, uCross: U.uCross, uPainted: U.uPainted, uFar: { value: 0 } },
    vertexShader: `attribute vec2 aBand; varying vec2 vUv; varying vec3 vMist; uniform float uFar;
      // aBand: how far out it stands (u = -Y / P) and how thick it is; position.y 0 at its foot on the ground, 1 at its top.
      void main(){
        float foot = uFar * 2.0 * aBand.x / (1.0 + aBand.x);
        float y = mix(foot, uFar + 0.3, position.y);
        vUv = vec2(position.x, y) * 0.5 + 0.5;
        vMist = vec3((y - foot) / max(0.001, uFar - foot), (y - uFar) / 0.3, aBand.y);
        gl_Position = vec4(position.x, y, (0.5 + 1.5 * aBand.x) / (1.0 + aBand.x), 1.0);
      }`,
    fragmentShader: `varying vec2 vUv; varying vec3 vMist;\n${BACKDROP}\nvoid main(){ gl_FragColor = vec4(backdrop(vUv), vMist.z * smoothstep(0.0, 0.85, vMist.x) * (1.0 - smoothstep(0.0, 1.0, vMist.y))); }`,
    transparent: true,
    depthWrite: false,
  }));
  farMist.frustumCulled = false;
  farScene.add(farMist);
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
  skies.add(darkQuad);

  const glWeather = weather ? createGlWeather({ motion, rainScale: prof.rainScale }) : null;

  // Land. The top takes washes of light and dark (and, on green ground, dry and lush) read at
  // map positions, so they run on across hex edges; the sides are soil under a lip of turf.
  // aGround: how much soil shows in the sides, whether the ground is green, and 1 for unknown
  // ground, which is one flat colour (below 0: known ground, some of whose sides face what is not: openSides). Inside a ruin the first is under 0 (PAVED, PAVED_PART, RUIN_EARTH),
  // the second the way the stones run and the third which floor it is (ruinFloors.js FLOOR_LAYS).
  const hexGeo = new THREE.CylinderGeometry(1, 1, 1, 6).translate(0, 0.5, 0);
  const landMat = extend(new THREE.MeshStandardMaterial({ roughness: 0.96, flatShading: true }), U, {
    vDecl: `attribute vec3 aGround; attribute vec3 aDarkA; attribute vec3 aDarkB; varying vec3 vGround;
      attribute vec3 aBase2; attribute vec3 aLand; attribute vec3 aMixA; attribute vec3 aMixB; varying vec3 vBase2; varying vec2 vLand; varying float vMixed;\n${PLACE_DECL}`,
    // (aDarkA, aDarkB: how dark each corner is, inside, towards what is not known: insideDark.js; 0 on the land.)
    // (aLand: the two countries the hex lies between and how much of the second at its middle; aMixA, aMixB: and at
    // its corners, counted the same way; aBase2: the ground's colour in the second.)
    vBegin: `vGround = aGround; vBase2 = aBase2; vLand = aLand.xy; vMixed = aLand.z;
      if (dot(position.xz, position.xz) > 0.5) {
        float cn = mod(floor(atan(position.z, position.x) / 1.0471976) + 6.0, 6.0);
        vVeil = max(vVeil, cn < 3.0 ? (cn < 1.0 ? aDarkA.x : cn < 2.0 ? aDarkA.y : aDarkA.z) : (cn < 4.0 ? aDarkB.x : cn < 5.0 ? aDarkB.y : aDarkB.z));
        vMixed = cn < 3.0 ? (cn < 1.0 ? aMixA.x : cn < 2.0 ? aMixA.y : aMixA.z) : (cn < 4.0 ? aMixB.x : cn < 5.0 ? aMixB.y : aMixB.z);
      }
      ${PLACE}`,
    fLast: FOOT('-vGround.z'),
    fDecl: `uniform float uDetail; uniform float uLandQ; uniform float uTime; uniform vec2 uPx; uniform float uStrand; varying vec3 vGround;\n${BACKDROP}
      varying vec3 vBase2; varying vec2 vLand; varying float vMixed;\n${PLACE_DECL}\n${NOISE}\n${STREWN}\n${COUNTRY_GROUND}`,
    fRoughness: 'roughnessFactor = landRough;',
    fEmissive: 'totalEmissiveRadiance += landGlow;',
    fColor: `vec3 landGlow = vec3(0.0); float landRough = 0.96;
    {
      vec2 p = vWp.xz;
      vec3 base = diffuseColor.rgb;
      vec3 c = base;
      if (vGround.x < -0.5) {
        ${RUIN_GROUND}
      } else if (vGround.z < 0.5) {
        // Which of two countries this is, where they meet: one runs into the other in patches.
        int kind = int(vLand.x + 0.5);
        if (vLand.y > vLand.x + 0.5) {
          float n = 0.1 + 0.8 * (0.62 * vn(p * 1.9 + 3.1) + 0.38 * vn(p * 5.3));
          float k = smoothstep(n - 0.08, n + 0.08, vMixed);
          base = mix(base, vBase2, k);
          if (k > 0.5) kind = int(vLand.y + 0.5);
        }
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
        float lush = kind == 0 ? 1.0 : kind < 4 ? 0.5 : 0.12;
        if (uLandQ > 0.5) {
          top = mix(top, top * vec3(1.24, 1.06, 0.68), smoothstep(0.52, 0.68, hue) * vGround.y * lush);
          top = mix(top, top * vec3(0.76, 1.0, 0.92), smoothstep(0.46, 0.32, hue) * vGround.y * lush);
          top = mix(top, top * vec3(1.16, 1.12, 0.78), smoothstep(0.56, 0.76, meadow) * vGround.y * lush * 0.55);
          top = mix(top, top * vec3(0.84, 1.04, 0.86), smoothstep(0.42, 0.24, meadow) * vGround.y * lush * 0.45);
          top *= 1.0 + (0.36 * grain - 0.18) * uDetail;
          if (uLandQ > 1.5) {
            float fleck = vn(p * 17.0) * vn(p * 11.0 + 3.7);
            top += base * vec3(0.32, 0.36, 0.18) * smoothstep(0.58, 0.82, fleck) * smoothstep(0.44, 0.72, meadow) * vGround.y * uDetail * 0.45 * lush;
          }
        }
        if (vUp > 0.5) {
          countryTop(kind, p, base, mix(0.4, 1.0, vGround.y), top, landGlow, landRough);
          vec2 a = abs(vLp.xz);
          float d = max(a.x, a.x * 0.5 + a.y * 0.866);
          c = top * (1.0 - 0.13 * smoothstep(0.825, 0.866, d));
        } else {
          float below = vWp.y / max(vLp.y, 0.001) - vWp.y;
          float strata = uLandQ > 0.5 ? 0.7 + 0.6 * vn(vec2(dot(p, vec2(1.3, 0.7)) * 1.6, vWp.y * 16.0)) : 0.95;
          vec3 soil = mix(base, countrySoil(kind), min(1.0, vGround.x * 1.24)) * strata;
          float lip = smoothstep(0.075, 0.035, below + (uLandQ > 0.5 ? 0.03 * vn(p * 8.0) : 0.0)) * step(0.3, vGround.x);
          c = mix(soil, top * 0.9, lip);
          ${strandCliff}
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
   *  - Its country (countryLook.js `water`): the colours by the shore and in the deep (aNear, aFar); ice over it
   *    (aStill.x: cracked and drifted with snow, breaking into floes out at sea), mist lying on it (aStill.y, which
   *    also stills its shores), leaves afloat (aStill.z), and lights in it (aLights).
   *  - The sea (aSea: water with open water near it; a pond or a river has none of this): out from every
   *    shore it darkens to uAbyss; a long swell crosses it in sets (swell), light on its crests and dark in
   *    its troughs; where the wind is on it a few crests break into white horses, many in a storm; and surf
   *    rolls in on its shores with the shoreward waves.
   * Time is uWaterTime (0 with reduced motion: the water holds still).
   * What would come to nothing at a pixel is not worked out there, for the noise under it is most of what water costs:
   * the swell on water that is not the sea's, the foam and surf out of a shore's reach, white horses and caps where no
   * crest breaks, the sun's work at night. Each test is on what the term is multiplied by, so the picture is the same.
   */
  const waterMat = extend(new THREE.MeshStandardMaterial({ roughness: 0.2, metalness: 0.05 }), U, {
    glint: [0.07, 0.4],
    vDecl: `uniform vec4 uKeel; uniform vec4 uTide; uniform float uFine; uniform float uStorm; uniform float uWaterTime;
  attribute float aShoreD; attribute float aDepth; attribute vec2 aShoreDir; attribute float aSea; varying float vShoreD; varying float vDepth; varying vec2 vShoreDir; varying float vSea;
  attribute vec3 aNear; attribute vec3 aFar; attribute vec3 aStill; attribute vec3 aLights; attribute vec4 aStrand; varying vec3 vNear; varying vec3 vFar; varying vec3 vStill; varying vec3 vLights; varying vec4 vStrand;\n${poolShape}\n${reachSwell}\n${PLACE_DECL}`,
    vBegin: `vNear = aNear; vFar = aFar; vStill = aStill; vLights = aLights; vShoreD = aShoreD; vDepth = aDepth; vShoreDir = aShoreDir; vSea = aSea; vStrand = aStrand;\n${PLACE}\n${reachLift}\n${landLift}`,
    fDecl: `uniform float uWaterTime; uniform float uStorm; uniform float uWaterQ; uniform vec3 uSunDir; uniform float uDay; uniform float uNight; uniform vec3 uAbsorb; uniform vec3 uSkyCol; uniform vec3 uSunCol;
  uniform vec4 uKeel; uniform vec2 uHull; uniform vec4 uTide; uniform vec2 uPx;
  uniform sampler2D uTideWaves; uniform sampler2D uTideFoam; uniform float uWake; uniform float uStrand; uniform float uFine;
  uniform vec3 uShallow; uniform vec3 uDeep; uniform vec3 uShallowStorm; uniform vec3 uDeepStorm; uniform vec3 uAbyss; uniform vec3 uAbyssStorm;
  varying float vShoreD; varying float vDepth; varying vec2 vShoreDir; varying float vSea;
  varying vec3 vNear; varying vec3 vFar; varying vec3 vStill; varying vec3 vLights; varying vec4 vStrand;\n${PLACE_DECL}\n${NOISE}\n${strandBeat}\n${STREWN}\n${seaWaves}\n${beastUnder}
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
  // (runs: whether there is any here; without, it lies flat, and only its noise is spared: the rest must round as it did.)
  const vec2 SWELL_D0 = vec2(0.9553, -0.2955);
  const vec2 SWELL_D1 = vec2(0.8253, 0.5646);
  vec4 swell(vec2 p, float t, float storm, bool runs){
    float k0 = 0.8, k1 = 1.3, a = 1.0 + 0.7 * storm;
    if (uWaterQ < 0.5) {
      float ph = dot(p, SWELL_D0) * k0 - t * 0.7;
      return vec4(k0 * SWELL_D0 * cos(ph) * a, sin(ph) * a, 0.0);
    }
    vec2 q = p; float g0 = 0.0, g1 = 0.0;
    if (runs) {
      q = p + 2.2 * (vec2(vn(ROT * p * 0.12 + t * 0.012), vn(ROT * p * 0.12 + vec2(23.0, -t * 0.012))) - 0.5);
      g0 = mix(0.3, 1.3, vn(ROT * p * 0.075 - SWELL_D0 * t * 0.03));
      g1 = mix(0.15, 1.2, vn(ROT * p * 0.1 - SWELL_D1 * t * 0.04 + 13.0));
    }
    float ph0 = dot(q, SWELL_D0) * k0 - t * sqrt(k0) * 0.75;
    float ph1 = dot(q, SWELL_D1) * k1 - t * sqrt(k1) * 0.75;
    float s0 = max(0.5 + 0.5 * sin(ph0), 1e-5), s1 = max(0.5 + 0.5 * sin(ph1), 1e-5);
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
    float wFoam = 0.0; vec4 beast = vec4(0.0);
    vec4 tideWaves = vec4(0.0);
    float wIce = 0.0; float wMatte = 0.0;
    float wRough = uWaterQ > 0.5 ? gust(wP, uWaterTime) : 0.5;
    // The sea's swell, fading out where the water is not the sea's and right at a shore.
    float wSea = vSea;
    vec4 sw = swell(wP, uWaterTime, uStorm, wSea > 0.0 && vShoreD > 0.0) * wSea * smoothstep(0.0, 0.5, vShoreD);
    // How far along a shore (the phase its lapping, its surf and its waves share), within a wave's reach of one.
    float wAlong = uWaterQ > 0.5 && vShoreD < 1.0 ? vn(wP * 0.8) * 6.2831 : 0.0;
    // The Reach's beaches (strand.js): how wide, the wave's time and how far up it is and will be, the way to the
    // tide's edge (under 0 on the sand); then how much of this is sand, and how wet.
    float sWide = 0.0, sPhase = 0.0, sRun = 0.0, sHigh = 0.0, sSea = 1.0, sDry = 0.0, sGloss = 0.0;
    vec4 tideLace = vec4(0.0);
    {
      float t = uWaterTime, d = vShoreD;
      ${strandEdge}
      vec3 shallow = vNear * mix(vec3(1.0), uShallowStorm / uShallow, uStorm), deep = vFar * mix(vec3(1.0), uDeepStorm / uDeep, uStorm);
      vec3 c = mix(deep, shallow, exp(-uAbsorb * vDepth * 2.6));
      // Out from every shore the sea goes on darkening, to a blue no lake has; broad patches of it lie lighter and darker.
      float open = smoothstep(1.5, 3.5, vDepth);
      c = mix(c, mix(uAbyss, uAbyssStorm, uStorm) * mix(vec3(1.0), vFar / uDeep, 0.7), open * 0.85);
      float broad = max(open, wSea);
      ${reachDepth}
      ${landDepth}
      if (uWaterQ > 0.5 && broad > 0.0) c *= 1.0 + (0.3 * vn(ROT * wP * 0.085 + t * vec2(0.012, 0.005)) - 0.15) * broad;
      // The swell shows in the colour too: its crests thin and light, its troughs dark.
      c *= 1.0 + 0.3 * sw.z;
      if (uWaterQ > 1.5) {
        c *= 0.9 + 0.2 * fbm(wP * 2.2 + t * vec2(0.12, 0.07));
        vec2 cp = wP * 2.4 + 0.45 * vec2(vn(wP * 1.3 + t * 0.15), vn(wP * 1.3 - t * 0.15 + 9.0));
        float caustic = pow(max(smoothstep(0.32, 0.0, cellEdge(cp, t * 0.6)), 1e-5), 2.2) * (0.45 + 0.55 * vn(wP * 3.0 + t * 0.3));
        c += vec3(0.3, 0.42, 0.36) * caustic * exp(-vDepth * 3.5) * (0.07 - 0.05 * uStorm) * (1.0 - vStill.y);
      } else if (uWaterQ > 0.5) {
        c *= 0.92 + 0.16 * vn(wP * 2.2 + t * vec2(0.12, 0.07));
      }
      float line = 0.0;
      // (lap is never past 0.09, so past 0.39 neither line of foam is there.)
      if (d < 0.4 && uStrand < 0.5) {
        float along = uWaterQ > 0.5 ? wAlong : (wP.x + wP.y) * 2.0;
        float lap = 0.04 * sin(t * 1.3 + along) + (uWaterQ > 0.5 ? 0.05 * vn(wP * 4.0 + t * 0.25) : 0.0);
        line = smoothstep(0.05, 0.0, abs(d - 0.05 - lap)) + 0.5 * smoothstep(0.035, 0.0, abs(d - 0.22 - lap * 1.5));
      }
      // The sea breaks on its shores: lines of surf that roll in with the shoreward waves (fNormal's phase) and die at the edge.
      if (wSea > 0.0 && d > 0.06 && d < 1.0) {
        float roll = -sin(d * 9.0 + t * 1.6 + wAlong);
        if (roll > 0.0) {
          float surf = pow(roll, 7.0) * smoothstep(0.06, 0.2, d) * smoothstep(1.0, 0.35, d) * min(1.0, wSea * 2.0) * (0.7 + 0.5 * uStorm);
          line += surf * (uWaterQ > 0.5 ? 0.35 + 0.9 * smoothstep(0.35, 0.65, vn(wP * 2.3 + t * vec2(0.2, -0.12))) : 0.8);
        }
      }
      // And out at sea its crests break where the wind is on them: white horses, drawn out along the crest, few on a calm day.
      float horses = 0.0;
      if (uWaterQ > 0.5 && sw.w > 0.0) {
        float along = dot(wP, vec2(-SWELL_D0.y, SWELL_D0.x));
        float len = smoothstep(0.56, 0.8, vn(vec2(along * 0.9, dot(wP, SWELL_D0) * 0.35) + t * vec2(0.05, -0.12)));
        float lace = 0.35 + 0.65 * smoothstep(0.3, 0.7, vn(ROT * wP * 11.0 + t * vec2(0.3, -0.2)));
        horses = sw.w * len * lace * (0.3 + 0.4 * wRough + uStorm) * 0.8;
      }
      float wet = smoothstep(0.12, 0.0, d);
      float caps = 0.0;
      if (wCrest * uStorm > 0.0) caps = uWaterQ > 0.5 ? wCrest * uStorm * smoothstep(0.55, 0.82, vn(vec2(wP.x * 2.4, wP.y * 6.5) + t * vec2(-0.5, 0.15))) : wCrest * uStorm * 0.5;
      float foamBreak = 0.8;
      if (uWaterQ > 0.5 && line + horses > 0.0) foamBreak = (0.5 + 0.6 * smoothstep(0.3, 0.7, vn(wP * 7.0 + t * vec2(0.4, -0.2))));
      line *= 1.0 - 0.85 * vStill.y;
      wFoam = clamp(line * foamBreak + caps * 0.6 + horses * foamBreak * 0.85, 0.0, 1.0);
      ${reachFoam}
      c = mix(c, c * 1.3 + 0.04, wet * 0.5);
      if (vStill.z > 0.01 && uWaterQ > 0.5) {
        // Leaves, gathered by the shore.
        vec2 q = wP + 0.05 * vec2(sin(t * 0.5 + wP.y * 3.0), cos(t * 0.4 + wP.x * 3.0));
        vec2 l = strewn(q * 6.5, vStill.z * mix(0.6, 0.16, smoothstep(0.1, 1.2, d)));
        vec3 lc = l.y < 0.4 ? vec3(0.5, 0.11, 0.02) : l.y < 0.75 ? vec3(0.64, 0.27, 0.03) : vec3(0.7, 0.45, 0.08);
        c = mix(c, lc * 0.8, l.x * 0.9); wMatte = max(wMatte, l.x);
      }
      // The passing hull darkens the water and parts a bow wave. Use the
      // rendered keel so the reflection turns and glides with the vessel.
      if (uHull.x>0.0 && distance(wP,uKeel.xy)<3.8) {
        vec2 delta=(wP-uKeel.xy)/uHull.x;
        float stern=-dot(delta,uKeel.zw);
        float beam=abs(dot(delta,vec2(-uKeel.w,uKeel.z)));
        float grain=vn(wP*13.0-uKeel.zw*uWaterTime*1.7);
        float keel=length(vec2(stern*.92,beam*1.92));
        c*=.49+.51*smoothstep(.42,1.32,keel+.075*grain);
        float ridge=abs(beam-(.36+.275*stern)+.104*(grain-.5));
        float bow=(1.-smoothstep(.014,.14,ridge))*smoothstep(-1.,-.56,stern)*(1.-smoothstep(.6,2.7,stern));
        float wash=(1.-smoothstep(.0,.30+.12*stern,beam))*smoothstep(.49,.94,stern)*(1.-smoothstep(.85,2.55,stern));
        float lap=(1.-smoothstep(.02,.15,abs(keel-.72+.10*grain)))*.28;
        wFoam=max(wFoam,(lap+uHull.y*(bow+.68*wash))*(.21+.67*grain));
      }
      ${landShallows}
      ${strandWash}
      c = mix(c, vec3(0.72, 0.78, 0.75), wFoam);
      if (vStill.x > 0.01) {
        // Ice: whole by the land, in floes out at sea.
        float apart = smoothstep(1.3, 2.4, vDepth);
        float gap = uWaterQ > 1.5 ? cellEdge(wP * 0.62 + 0.3 * vec2(vn(wP * 1.4), vn(wP * 1.4 + 5.0)), 0.0) : abs(vn(wP * 0.7) - 0.5) * 2.0;
        wIce = vStill.x * mix(1.0, smoothstep(0.1, 0.16, gap) * smoothstep(0.32, 0.46, vn(wP * 0.35 + 3.0) + 0.12), apart);
        float snowed = smoothstep(0.42, 0.66, 0.6 * vn(wP * 0.9 + 7.0) + 0.4 * vn(wP * vec2(1.6, 6.0)));
        float crack = smoothstep(0.03, 0.0, abs(vn(wP * 1.1 + 11.0) - 0.5)) + 0.6 * smoothstep(0.022, 0.0, abs(vn(wP * 2.3 + 2.0) - 0.5));
        vec3 ice = mix(vNear * vec3(0.34, 0.56, 0.72), vNear * 1.05, 0.25 + 0.35 * vn(wP * 2.0));
        ice = mix(ice, vec3(0.5, 0.66, 0.8), min(1.0, crack) * 0.6);
        ice = mix(ice, vec3(0.6, 0.7, 0.82), snowed * 0.8);
        c = mix(c, ice, wIce);
        wFoam *= 1.0 - wIce;
        wMatte = max(wMatte, wIce * mix(0.35, 0.95, snowed));
      }
      if (vStill.y > 0.01 && uWaterQ > 0.5) {
        // Mist lying on it, drifting.
        float bank = smoothstep(0.36, 0.78, 0.62 * vn(wP * vec2(0.5, 0.85) + t * vec2(0.06, 0.015)) + 0.38 * vn(wP * vec2(1.3, 2.1) - t * vec2(0.05, -0.02)));
        float m = vStill.y * bank * 0.5 * (1.0 - 0.5 * uNight);
        c = mix(c, vec3(0.07) + vNear * 2.4 + vLights * 0.03, m);
        wMatte = max(wMatte, m);
      }
      diffuseColor.rgb = c;
    }`,
    // Open water is ruffled, not a mirror: the sun spreads into a path of glitter, tighter where the water lies glassy
    // and broader under a gust; foam is matte; a storm roughens it all a little.
    fRoughness: 'roughnessFactor = mix(mix(0.17, 0.3, wRough), 0.55, wFoam) + 0.06 * uStorm; roughnessFactor = mix(roughnessFactor, 0.85, wMatte);',
    // The waves' slope as a world normal, turned into view space; calmer right at the shore.
    fNormal: `vec3 wN;
    float tideBreak=0.;
    {
      float wind = max(wRough, uStorm);
      vec2 micro = uFine > 0.5 ? vec2(0.0) : uWaterQ > 1.5
        ? vec2(fbmR(wP * 7.0 + vec2(uWaterTime * 0.45, 0.0)), fbmR(ROT * wP * 7.0 + vec2(31.0, -uWaterTime * 0.4))) - 0.5
        : uWaterQ > 0.5
          ? vec2(vn(wP * 7.0 + vec2(uWaterTime * 0.45, 0.0)), vn(ROT * wP * 7.0 + vec2(31.0, -uWaterTime * 0.4))) - 0.5
          : vec2(0.0);
      vec2 grad = wv.xy * 0.11 * mix(0.55, 1.15, wind) + micro * (0.08 + 0.4 * wind + 0.2 * uStorm);
      grad += sw.xy * 0.26;
      ${reachRipple}
      grad *= mix(0.35, 1.0, smoothstep(0.0, 0.3, vShoreD));
      if (uWaterQ > 0.5 && vShoreD < 0.9) {
        grad += vShoreDir * cos(vShoreD * 9.0 + uWaterTime * 1.6 + wAlong) * 0.18 * smoothstep(0.9, 0.1, vShoreD) * (1.0 + uStorm);
      }
      grad *= (1.0 - 0.96 * wIce) * (1.0 - 0.45 * vStill.y);
      ${strandSlope}
      wN = normalize(vec3(-grad.x, 1.0, -grad.y));
      normal = normalize((viewMatrix * vec4(wN, 0.0)).xyz);
    }`,
    // Sparkles: points of the sun's light that come and go, only along its path on the water; fewer in a storm.
    fEmissive: `{
      if (uWaterQ > 0.5) {
        vec3 V = normalize(vWp - cameraPosition);
        float sunward = uDay > 0.0 ? dot(reflect(V, wN), uSunDir) : 0.0;
        if (sunward > 0.0) {
          // (Both must be past 0.8, or their product is not: most of the time the first says no.)
          float g = vn(ROT * wP * 26.0 + uWaterTime * vec2(0.9, -0.6));
          if (g > 0.79) {
            g *= vn(wP * 19.0 - uWaterTime * vec2(0.5, 0.8));
            totalEmissiveRadiance += vec3(1.0, 0.93, 0.78) * smoothstep(0.8, 0.95, g) * pow(sunward, 9.0) * (0.25 + 0.75 * wRough) * (1.0 - 0.8 * uStorm) * (1.0 - wFoam) * (1.0 - wMatte) * 0.45 * uDay;
          }
        }
        // Lights in the water, coming and going, drawn along by it.
        if (vLights.r + vLights.g + vLights.b > 0.01) {
          vec2 q = wP * 3.4 + 0.5 * vec2(sin(uWaterTime * 0.3 + wP.y), cos(uWaterTime * 0.25 + wP.x));
          vec2 cell = floor(q); float r = h21(cell);
          float dd = length(fract(q) - 0.5 - 0.5 * (vec2(h21(cell + 1.7), h21(cell + 8.3)) - 0.5));
          totalEmissiveRadiance += vLights * (smoothstep(0.12, 0.02, dd) + 0.25 * smoothstep(0.45, 0.0, dd)) * step(0.62, h21(cell + 4.1)) * (0.5 + 0.5 * sin(uWaterTime * (0.5 + r) + r * 40.0)) * 0.8;
          totalEmissiveRadiance += vLights * 0.1 * smoothstep(0.45, 0.8, vn(wP * 0.9 + uWaterTime * 0.04)) * exp(-vShoreD * 1.4);
        }
      }
    }`,
    // Light through the crests: a warm glow when looking towards the low western sun, most where it is thin.
    fLight: `{
      if (uWaterQ > 0.5 && uDay > 0.0) {
        vec3 V = normalize(vWp - cameraPosition);
        float toward = max(dot(normalize(V.xz), normalize(uSunDir.xz)), 0.0);
        float toward2 = toward * toward;
        float sss = toward2 * toward2 * (0.4 + 0.6 * wCrest) * (0.35 + 0.65 * exp(-vDepth * 1.5)) * (1.0 - 0.6 * uStorm);
        reflectedLight.indirectDiffuse += vec3(0.55, 0.42, 0.22) * sss * 0.06 * uDay * (1.0 - sDry);
      }
      // The sky in the water: every wave mirrors a little of it, more where its face leans away from the eye
      // (Schlick's Fresnel, eased so it shows from the map's high eye), paler towards the horizon and warm
      // towards the sun. The sun's glitter is then the brightest part of a sheen, not a patch on flat colour.
      vec3 E = normalize(cameraPosition - vWp);
      vec3 R = reflect(-E, wN);
      float fresBase = 1.0 - max(dot(wN, E), 0.0);
      float fres2 = fresBase * fresBase;
      float fres = 0.02 + 0.98 * fres2 * fres2;
      float up = clamp(R.y, 0.0, 1.0);
      vec3 sky = uSkyCol * vec3(0.82, 1.0, 1.03) * mix(1.25, 0.55, up);
      float sunward = max(dot(R, uSunDir), 0.0);
      float sunward2 = sunward * sunward;
      sky += uSunCol * (0.3 * sunward2 * sunward2 * sunward2 + 0.04 * sunward2) * (1.0 - 0.7 * uStorm);
      float mirror = fres * (1.0 - wFoam) * (1.0 - wMatte) * SKY_GAIN;
      reflectedLight.directDiffuse *= 1.0 - 0.5 * mirror;
      reflectedLight.indirectDiffuse = reflectedLight.indirectDiffuse * (1.0 - 0.5 * mirror) + sky * mirror;
      ${reachSheen}
    }`,
  });
  // The water's hexes under the surface: only their sides show, where the water meets fog or the map's edge.
  const waterSideMat = extend(new THREE.MeshStandardMaterial({ roughness: 0.3, metalness: 0.05 }), U, {
    vDecl: `attribute float aOpen; varying float vOpen;\n${poolShape}\n${PLACE_DECL}`,
    // (Under a whirlpool they stand clear of the hollow. The slab is scaled, so this is in slabs.)
    vBegin: `vOpen = aOpen; if (poolPull(instanceMatrix[3].xz).x > 0.1) transformed.y -= 20.0;\n${PLACE}`,
    fDecl: `uniform vec2 uPx; varying float vOpen;\n${PLACE_DECL}\n${BACKDROP}`,
    fColor: 'diffuseColor.rgb *= 0.5;',
    fLast: FOOT('vOpen'),
  });
  const waterSurface = new THREE.Mesh(new THREE.BufferGeometry(), waterMat);
  let fillBoatWake, fillOcean;
  waterSurface.receiveShadow = true;
  waterSurface.frustumCulled = false; // built from the cells in view
  scene.add(waterSurface);

  // What grows, and the small things that lie about (countryProps.js): `sway`, it bends with the wind.
  const plantMat = (sway, side) => extend(new THREE.MeshStandardMaterial({ roughness: 0.92, flatShading: true, vertexColors: true, side }), U, {
    vDecl: 'uniform float uTime; uniform float uStorm; uniform float uWind; attribute float aLeaf; attribute float aGlow; varying float vGives;' + (sway ? PARTING : ''),
    vBegin: 'vGives = aGlow;',
    vColor: 'vColor.xyz = mix(color.xyz, vColor.xyz, aLeaf);',
    vProject: sway ? WIND : null,
    fDecl: 'uniform float uNight; varying float vGives;',
    // (What gives off its own light: gills, embers.)
    fEmissive: 'totalEmissiveRadiance += diffuseColor.rgb * vGives * (1.0 + 0.5 * uNight);',
  });
  const plantMats = new Map();
  const matOf = ({ sway = false, both = false }) => {
    const key = `${sway}|${both}`;
    if (!plantMats.has(key)) plantMats.set(key, plantMat(sway, both ? THREE.DoubleSide : THREE.FrontSide));
    return plantMats.get(key);
  };
  // Rock: peaks with snow where the instance asks for it (mountains), plain for boulders.
  const rockMat = extend(new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true, vertexColors: true }), U, {
    vDecl: 'uniform vec3 uSnow; attribute float aSnow; attribute float aSnowAt;',
    vColor: 'vColor.xyz = mix(vColor.xyz, uSnow * (0.92 + 0.08 * color.x), min(1.0, aSnow) * max(aSnowAt, step(1.5, aSnow) * smoothstep(0.2, 0.42, normal.y)));',
  });

  /** The water surface's buffers (waterSurfaceBuffers): kept, and grown when a repaint has more water than they hold. */
  let waterBuf = null;
  /** Refill the water's surface from this repaint's water hexes (waterSurfaceArrays). */
  function buildWater(waters, isLand, previous, shoreAt) {
    const n = waters.length;
    waterSurface.visible = n > 0;
    if (!n) return;
    if (!waterBuf || waterBuf.hexes < n) {
      previous = null;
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
    waterSurfaceArrays(waters, isLand, waterBuf, previous, shoreAt);
    const geo = waterSurface.geometry;
    for (const [name, per] of Object.entries(WATER_ATTRS)) {
      if (name === 'aStrand' && !shoreAt) continue;
      const a = geo.attributes[name];
      // Only the part filled is sent to the GPU.
      a.updateRange.offset = 0;
      a.updateRange.count = n * WATER_POINTS * per;
      a.needsUpdate = true;
    }
    geo.setDrawRange(0, n * WATER_INDICES);
  }

  // What stands on the land is drawn before it: the ground behind a wood is then never shaded, and the ground's is the dearest shader.
  const STANDING = -1;
  // Only what may be in sight of what is filled is drawn (`sift`).
  const LAND_POOL = { sifted: true, steady: true };
  const pools = {
    // The parts of a wall's hex inside a ruin's straight-sided rooms (interiorRuins.js): a sixth, and the notch between two hexes.
    sector: new Pool(scene, prismGeo([[0, 0], [SQ3 / 2, 0.5], [SQ3 / 2, -0.5]]), landMat, { extras: { aGround: 3, aDarkA: 3, aDarkB: 3, aBase2: 3, aLand: 3 }, cast: false, ...LAND_POOL }),
    ear: new Pool(scene, prismGeo([60.2, 0.2, -59.8].map((deg) => [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)])), landMat, { extras: { aGround: 3, aDarkA: 3, aDarkB: 3, aBase2: 3, aLand: 3 }, cast: false, ...LAND_POOL }),
    land: new Pool(scene, hexGeo, landMat, { extras: { aGround: 3, aDarkA: 3, aDarkB: 3, aBase2: 3, aLand: 3, aMixA: 3, aMixB: 3 }, ...LAND_POOL }),
    water: new Pool(scene, hexGeo.clone(), waterSideMat, { cast: false, extras: { aOpen: 1 }, ...LAND_POOL }),
    rocks: [0, 1, 2].map((seed) => new Pool(scene, peakGeometry(seed), rockMat, { extras: { aSnow: 1 }, order: STANDING, ...LAND_POOL })),
  };
  /** Everything that grows or lies on the land, by its name in countryProps.js. */
  const plants = Object.fromEntries(Object.entries(PROPS).map(([name, spec]) => [name, new Pool(scene, spec.make(), matOf(spec), { cast: !!spec.cast, order: STANDING, ...LAND_POOL, sway: spec.sway ? MOST_SWAY : 0 })]));
  /** Where the sea breaks on rock (rockyShore.js): the Reach's alone, and none while the water is held still. */
  const spray = new Pool(scene, sprayGeometry(createRng(2607).next), sprayMaterial(U, NOISE), { cast: false, ...LAND_POOL });
  const boulders = [1, 2, 3].map((seed) => new Pool(scene, boulderGeometry(createRng(seed * 911).next), rockMat, { extras: { aSnow: 1 }, order: STANDING, ...LAND_POOL }));
  const all = [...boulders, pools.land, pools.sector, pools.ear, pools.water, ...pools.rocks, ...Object.values(plants), spray];
  // The player, enemies, sites and sanctuary (glFigures.js), placed by the frame's `figures` (figurePlace.js).
  const figures = createFigures(scene, U, WARDEN_SKIN, { cpuPoses: !renderer.capabilities.isWebGL2 });
  shadowsOf(renderer, all, figures.casters);
  // The air inside (interiorAir.js): drawn only while a frame is inside a cave or a ruin.
  const air = createInteriorAir(scene, U, { motion });
  air.setScale(prof.rainScale);
  // The open land's (countryAir.js): drawn only out on it.
  const landAir = createCountryAir(scene, U, { motion });
  landAir.setScale(prof.rainScale, prof.landQuality > 0);
  // A cave's rock (glCave.js), in place of its slabs.
  const cave = createGlCave(scene, U);
  cave.setDetail(prof.landQuality > 0 ? 7 : 4);

  const CHIP = [150, 144, 130];
  const NO_MARK = [0, 0, 0];
  const UNKNOWN = UNKNOWN_TOP.map((v) => lin(v * 1.15));

  /**
   * A hex inside a ruin: its paving; or a wall's, the earth it stands in, what of it lies inside a room
   * (`plan`, interiorRuins.js ruinPlan) paved to the floor's height, and stones strewn on the rest. A hex
   * whose floor has fallen is a heap of them. Each room's paving is its kind's (`floors`, ruinFloors.js), a hex
   * a little its own. Returns the instances, for the fog's veil.
   */
  function ruinGround(h, tile, x, z, top, veil, plan, layout, known, dark, floors, site) {
    const refs = [];
    const lay = (pool, i, kind, way, fade = dark, look = 0, mark = NO_MARK, stain = 0) => {
      pool.x.aGround.set([kind, way, look], i * 3);
      pool.x.aBase2?.set(mark, i * 3);
      pool.x.aLand?.set([stain, 0, 0], i * 3);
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
      // (A fight's hall, with no plan, is the plain floor all through.)
      const kind = floors?.ofHex(h) ?? PLAIN_FLOOR;
      const of = FLOOR_LOOKS[kind];
      const own = floors ? floorAt(kind, h, site) : { stone: TERRAIN_COLORS.ruinFloor, accent: of.accent, stain: 0 };
      lay(pools.land, pools.land.add(x, 0, z, 1, top, 1, 0, ...tone(own.stone), veil), PAVED, way + of.turn, dark, of.lay, tone(own.accent), own.stain);
      return refs;
    }
    lay(pools.land, pools.land.add(x, 0, z, 1, top, 1, 0, ...tone(TERRAIN_COLORS.ruinWall), veil), RUIN_EARTH, 0);
    const high = terrainHeight('ruinFloor') / BASE_HEX_SIZE;
    const parts = (plan?.pavedBy.get(`${h.q},${h.r}`) ?? []).filter((p) => p.owners.some((o) => known(o) && layout.tileAt(o).terrain === 'ruinFloor'));
    for (const p of parts) {
      const pool = pools[p.shape];
      // (Of its room's floor, and of a tone with the first hex of floor it lies by.)
      const kind = floors?.ofPart(p) ?? PLAIN_FLOOR;
      const of = FLOOR_LOOKS[kind];
      const own = floorAt(kind, p.owners[0], site);
      lay(pool, pool.add(x, 0, z, 1, high, 1, p.turn, ...tone(own.stone), veil), PAVED_PART, (plan.lay.get(`${p.owners[0].q},${p.owners[0].r}`) ?? 0) + of.turn, fadeOf(p), of.lay, tone(own.accent), 0);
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
  function fill(frame, cells, clearings, reuse) {
    const { tileAt, view } = frame;
    const fog = frame.fog ?? null;
    const stateAt = fog ? fog.stateAt : () => FOG.VISIBLE;
    const has = frame.has ?? (() => true);
    const { size } = view;
    const props = size >= PROP_MIN_SIZE;
    const full = size >= FULL_PROP_SIZE;
    const rings = fog && !frame.horizon && !frame.inside ? fogRings(cells, stateAt, UNKNOWN_FADE_RINGS) : null;
    const unknownTop = (frame.unknownHeight ?? UNKNOWN_HEIGHT) / BASE_HEX_SIZE;
    const known = (n) => has(n) && stateAt(n) !== FOG.UNKNOWN;
    const terrainAt = (n) => tileAt(n).terrain;
    const isLand = (n) => known(n) && !isWaterTerrain(terrainAt(n));
    const notDeep = (n) => known(n) && terrainAt(n) !== 'deepWater';
    const sameGround = (n, terrain) => known(n) && tileAt(n)?.terrain === terrain;
    // Which of a hex's six sides face what is not known (FOOT): a bit each, the sides counted as their angles are. Nothing without a painted land to go off into.
    const side = { q: 0, r: 0 };
    const openSides = (h) => {
      let bits = 0;
      if (!frame.horizon) return bits;
      for (let e = 0; e < 6; e++) {
        side.q = h.q + AROUND[e][0]; side.r = h.r + AROUND[e][1];
        if (!known(side)) bits += 1 << ((6 - e) % 6);
      }
      return bits;
    };
    const inRuin = frame.interiorScene?.layout?.kind === 'ruin' ? frame.interiorScene.layout : null;
    const plan = inRuin ? ruinPlan(inRuin) : null;
    const floors = plan ? ruinFloors(plan, frame.interiorScene.chambers ?? []) : null;
    const site = frame.interiorScene?.site ?? { q: 0, r: 0 };
    // Which country a hex is of, if it is known (nothing of one past the fog may show), and how they run together.
    const spot = { q: 0, r: 0 };
    const borderOf = countryBorders((q, r) => { spot.q = q; spot.r = r; return known(spot) ? countryIndex(tileAt(spot).country) : -1; });
    const shores = new Map();
    const shoreAt = (n) => {
      const key = fogKey(n.q, n.r);
      if (!shores.has(key)) {
        const tile = tileAt(n);
        const tc = tileColour(tile, COUNTRY_IDS[borderOf(n.q, n.r).a]).map((v) => lin(v * LIFT));
        shores.set(key, shoreOf(frame.crags?.(n) ? 'rocky' : tile.terrain, tc, terrainHeight(tile.terrain, tile.elevation) / BASE_HEX_SIZE));
      }
      return shores.get(key);
    };
    const outVeil = frame.inside ? REMEMBERED_MIX : REMEMBERED_LAND;
    const outWaterVeil = frame.inside ? REMEMBERED_WATER : REMEMBERED_LAND_WATER;
    const tones = new Map();
    const waters = [];
    const veilMap = [];
    const box = { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity };
    for (const pool of all) pool.begin(!!reuse);
    // Clearings (figurePlace.js): nothing stands this close to a site's model, so it shows.
    const clearAt = new Map();
    for (const c of clearings) {
      const key = fogKey(c.at.q, c.at.r);
      if (!clearAt.has(key)) clearAt.set(key, []);
      clearAt.get(key).push(c);
    }

    const sameSpace = (a, b) => a === b || (a && b && a.length === b.length && a.every((c, i) =>
      c.radius === b[i].radius && c.x === b[i].x && c.z === b[i].z));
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
        if (frame.inside || frame.horizon) continue;
        const ring = rings.get(fogKey(h.q, h.r));
        if (ring === undefined) continue;
        const i = pools.land.add(x, 0, z, 0.92, unknownTop, 0.92, 0, UNKNOWN[0], UNKNOWN[1], UNKNOWN[2], unknownVeil(ring));
        pools.land.x.aGround.set([0, 0, 1], i * 3);
        pools.land.x.aDarkA.set(NO_DARK.a, i * 3);
        pools.land.x.aDarkB.set(NO_DARK.b, i * 3);
        continue;
      }
      // On a pan only new ground and changed clearings need planting.
      const id = fogKey(h.q, h.r);
      const old = reuse?.cells.get(id);
      if (old && old.st === st && sameSpace(reuse.clearAt.get(id), clearAt.get(id))) {
        for (const ref of old.refs) ref[1] = ref[0].repeat(ref[1]);
        if (old.isWater) {
          waters.push(reuse.waters[old.waterIdx]);
          old.waterIdx = waters.length - 1;
        }
        veilMap.push(old);
        continue;
      }
      const tile = tileAt(h);
      const { terrain } = tile;
      const remembered = st === FOG.REMEMBERED;
      const veil = remembered ? outVeil : 0;
      const border = borderOf(h.q, h.r);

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
        if (tile.sea) level = COAST_WATER[tile.sea].level;
        const toneKey = `${border.a}|${border.b}|${border.mid.toFixed(2)}`;
        let tone = tile.sea ? COAST_TONES[tile.sea] : tones.get(toneKey);
        if (!tone) { tone = waterTone(LOOKS[border.a].water, LOOKS[border.b].water, border.mid); tones.set(toneKey, tone); }
        const c = [0, 1, 2].map((i) => tone[i] + (tone[i + 3] - tone[i]) * (level / 3));
        const wet = remembered ? outWaterVeil : 0;
        // The surface over it is built after the loop (buildWater); the hex itself, a hair lower, gives its sides.
        const wi = waters.length;
        waters.push({ h, x, z, level, open, veil: wet, sea: 0, tone });
        // The Reach has vertical swell. Even the lowest storm trough
        // must clear the flat tops of the supporting water slabs.
        const pi = pools.water.add(x, frame.boat ? -0.78 : -0.42, z, 1, 0.4, 1, 0, c[0], c[1], c[2], wet);
        pools.water.x.aOpen[pi] = openSides(h);
        veilMap.push({ h, st, isWater: true, waterIdx: wi, refs: [[pools.water, pi]] });
        continue;
      }

      if (frame.inside && cave.owns(terrain)) continue;
      const top = terrainHeight(terrain, tile.elevation) / BASE_HEX_SIZE;
      if (terrain === 'ruinFloor' || terrain === 'ruinWall') {
        veilMap.push({ h, st, isWater: false, waterIdx: -1, refs: ruinGround(h, tile, x, z, top, veil, plan, inRuin, known, frame.inside && fog ? darkCorners(h, known) : NO_DARK, floors, site) });
        continue;
      }
      const crag = !!frame.crags?.(h);
      const tc = crag ? cragColour(tileColour(tile, COUNTRY_IDS[border.a])) : tileColour(tile, COUNTRY_IDS[border.a]);
      const i = pools.land.add(x, 0, z, 1, top, 1, 0, lin(tc[0] * LIFT), lin(tc[1] * LIFT), lin(tc[2] * LIFT), veil);
      pools.land.x.aLand.set([border.a, border.b, border.mid], i * 3);
      if (border.b !== border.a) {
        pools.land.x.aBase2.set(tileColour(tile, COUNTRY_IDS[border.b]).map((v) => lin(v * LIFT)), i * 3);
        pools.land.x.aMixA.set(border.corners.slice(0, 3), i * 3);
        pools.land.x.aMixB.set(border.corners.slice(3), i * 3);
      }
      pools.land.x.aGround.set([SOIL_MIX[terrain] ?? 0, GREEN.has(terrain) ? 1 : 0, -openSides(h)], i * 3);
      const dark = !fog ? NO_DARK : frame.inside ? darkCorners(h, known) : st === FOG.VISIBLE ? sightCorners(h, stateAt, has) : NO_DARK;
      pools.land.x.aDarkA.set(dark.a, i * 3);
      pools.land.x.aDarkB.set(dark.b, i * 3);
      const refs = [[pools.land, i]];
      const clear = clearAt.get(id);
      veilMap.push({ h, st, isWater: false, waterIdx: -1, refs, rimmed: st === FOG.VISIBLE });
      // `frame.bare`: ground kept clear of anything standing (the battle scene's line).
      if (!props || frame.bare?.(h)) continue;
      // Whether something standing at (px, pz), `foot` across, would cover a clearing in this hex.
      const blocked = clear ? (px, pz, foot) => clear.some((c) => Math.hypot(px - c.x, pz - c.z) < c.radius + foot) : () => false;

      if (crag && U.uStrand.value) breakers(frame, { h, tile, x, z, veil, refs, full, blocked, known });
      grow(frame, { h, terrain, x, z, top, veil, border, refs, full, blocked, clear: !!clear, known, terrainAt, sameGround, isLand, coast:shoreStyle(tile) });
    }
    for (const pool of all) pool.end();
    sight.forget();
    // A different neighbour can change the colour or depth at a shared edge.
    if (!reuse || waters.length !== reuse.waters.length || waters.some((w, i) => w !== reuse.waters[i])) {
      buildWater(waters, isLand, reuse?.waters, U.uStrand.value ? shoreAt : null);
    }
    return { box, veilMap, waters, clearAt };
  }

  /**
   * How far each corner of a hex in sight is veiled, out on the land: as remembered ground is, where it meets some, so
   * what is in sight sinks into what is remembered across the last hex, not along a cut edge (as darkCorners, inside).
   */
  function sightCorners(h, stateAt, has) {
    const { a, b } = darkCorners(h, (n) => !has(n) || stateAt(n) !== FOG.REMEMBERED);
    return { a: a.map((v) => v * REMEMBERED_LAND), b: b.map((v) => v * REMEMBERED_LAND) };
  }

  const smooth = (a, b, v) => { const k = Math.max(0, Math.min(1, (v - a) / (b - a))); return k * k * (3 - 2 * k); };

  /** A rocky shore (crags.js): boulders along each side the sea is on, and the spray off them. */
  function breakers(frame, { h, tile, x, z, veil, refs, full, blocked, known }) {
    const stone = shoreStyle(tile)?.props?.stone ?? COAST_GROUND.rocky;
    for (let e = 0; e < 6; e++) {
      const n = { q: h.q + AROUND[e][0], r: h.r + AROUND[e][1] };
      if (!known(n) || !frame.tileAt(n).sea) continue;
      const roll = (salt) => hashCoords(h.q, h.r, 900 + e * 70 + salt);
      const [nx, nz] = EDGE_NORM[e];
      const edge = SQ3 / 2;
      bouldersAt(roll).slice(0, full ? 3 + 2 * prof.landQuality : 2).forEach(({ along, out, wide, tall }, k) => {
        const px = x + nx * (edge + out) - nz * along, pz = z + nz * (edge + out) + nx * along;
        if (blocked(px, pz, wide)) return;
        const pool = boulders[Math.floor(roll(40 + k) * 3) % 3];
        const tint = 0.78 + 0.34 * roll(47 + k);
        const at = pool.add(px, tall * 0.22, pz, wide, tall, wide * (0.75 + 0.25 * roll(47 + k)), roll(54 + k) * TAU, lin(stone[0] * tint), lin(stone[1] * tint), lin(stone[2] * tint), veil);
        pool.x.aSnow[at] = 0;
        refs.push([pool, at]);
      });
      if (!motion || !full || (prof.landQuality < 1 && (h.q + h.r + e) % 2)) continue;
      refs.push([spray, spray.add(x + nx * (edge + 0.1), 0.02, z + nz * (edge + 0.1), 1, 0.75 + 0.5 * roll(62), 1, Math.atan2(-nz, nx), 1, 1, 1, veil)]);
    }
  }

  /**
   * What stands and lies on one hex of the land, by its country (countryLook.js): its woods, rocks and
   * peaks, the small things strewn on it, and now and then a set piece. Where two countries meet, each
   * thing is one's or the other's by how much of each there is. `on` is the hex as `fill` has it: `refs`
   * takes the instances (for the fog's veil), `blocked` says what would hide a site.
   */
  function grow(frame, on) {
    const { h, terrain, x, z, top, veil, border, refs, full, blocked, known, terrainAt, sameGround, isLand } = on;
    const j = (salt) => hashCoords(h.q, h.r, salt);
    /** The look of the country one thing here is of (`roll`, 0…1: its own chance). */
    const lookOf = (roll) => on.coast?.props ?? LOOKS[roll < border.mid ? border.b : border.a];
    const mine = lookOf(0.5);
    const put = (name, px, pz, sx, sy, sz, turn, c, tint) => {
      refs.push([plants[name], plants[name].add(px, top - 0.01, pz, sx, sy, sz, turn, lin(c[0] * tint), lin(c[1] * tint), lin(c[2] * tint), veil)]);
    };
    /** One of `mix` (a country's trees), growing at (tx, tz). `salt`: eight of its own from there. */
    const plant = (mix, tx, tz, salt, larger = 1) => {
      let roll = j(salt) * 0.9999;
      let t = mix[0];
      for (t of mix) { roll -= t.share; if (roll < 0) break; }
      const spec = PROPS[t.kind];
      const u = j(salt + 1);
      const hgt = (t.low + t.rise * u + t.giant * u * u * u * u) * larger;
      const wid = Math.pow(hgt, 0.72) * (0.82 + 0.3 * j(salt + 2)) * t.wide;
      if (blocked(tx, tz, wid * spec.foot)) return;
      const c = t.colours[Math.floor(j(salt + 3) * t.colours.length)];
      // (A tree the wind has bent leans the way the rest do.)
      const turn = spec.faces ? (j(salt + 4) - 0.5) * 0.7 : j(salt + 4) * TAU;
      put(t.kind, tx, tz, wid, hgt * (spec.squash ?? 1), wid, turn, c, 0.86 + 0.28 * j(salt + 5));
    };
    const rock = (px, pz, sx, sy, sz, look, salt, snowed = 0) => {
      const pool = pools.rocks[Math.floor(j(salt) * 3) % 3];
      const tint = 0.9 + 0.2 * j(salt + 1);
      const c = look.stone;
      const at = pool.add(px, top - 0.05, pz, sx, sy, sz, j(salt + 2) * TAU, lin(c[0] * tint), lin(c[1] * tint), lin(c[2] * tint), veil);
      pool.x.aSnow[at] = snowed;
      refs.push([pool, at]);
    };
    const wood = terrain === 'forest' || terrain === 'denseForest';

    // A set piece: never on a site, a thing to gather, or a border.
    let set = null;
    if (full && border.a === border.b && !on.clear && !frame.poiAt?.(h) && !frame.nodeAt?.(h)) {
      let roll = j(230);
      for (const p of mine.pieces) {
        if (!p.on.includes(terrain)) continue;
        roll -= p.chance;
        if (roll < 0) { set = p; break; }
      }
    }
    if (set) {
      const a = j(231) * TAU;
      const cs = Math.cos(a);
      const sn = Math.sin(a);
      for (const [name, px, pz, sx, sy, sz, turn, c] of set.parts) put(name, x + px * cs - pz * sn, z + px * sn + pz * cs, sx, sy, sz, turn * TAU - a, c, 1);
    }

    if (wood) {
      // Woods are thick in some places and thin in others, over several hexes.
      const thick = smooth(0.3, 0.68, vnoise(x * 0.21 + 40, z * 0.21, 411));
      const stand = mine.trees[terrain];
      const n = set ? 2 : Math.max(1, Math.round(stand.n * (terrain === 'denseForest' ? 0.75 + 0.45 * thick : 0.4 + 0.95 * thick)));
      const count = full ? n : Math.max(1, Math.round(n / 3));
      for (let k = 0; k < count; k++) {
        const a = set ? (k + j(10)) * Math.PI : j(10 + k) * TAU;
        const d = set ? 0.78 : Math.sqrt(j(20 + k)) * 0.8;
        plant(lookOf(j(30 + k)).trees[terrain].mix, x + Math.cos(a) * d, z + Math.sin(a) * d, 500 + k * 8, full ? 1 : 1.45);
      }
    } else if (terrain === 'mountains' || terrain === 'rocky' || (terrain === 'hills' && !set && j(5) > 0.5)) {
      // As the 2D view: a peak deep in the mountains stands taller, and a lower one stands on the
      // edge to each known mountain hex to the east and in front, so they close into a range.
      const big = terrain === 'mountains';
      const rocks = big ? [[-0.05, 0.05, 1.7]] : terrain === 'rocky' ? (set ? [] : [[-0.2, -0.05, 0.85], [0.28, 0.2, 0.6]]) : [[0.1, 0.05, 0.55]];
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
        const look = lookOf(j(90 + n));
        rock(x + ox, z + oy, 0.55 * k, (big ? 0.9 : 0.62) * k, 0.55 * k, look, 70 + n * 3, look.snow > 1 ? 2 : big && k > 1.2 ? look.snow : 0);
      });
    }

    if (!wood && !set && (terrain === 'grassland' || terrain === 'hills')) {
      // Open hexes beside woods take a stray tree or two towards the treeline.
      const edges = [];
      for (let e = 0; e < 6; e++) {
        const nb = { q: h.q + AROUND[e][0], r: h.r + AROUND[e][1] };
        if (!known(nb)) continue;
        const nt = terrainAt(nb);
        if (nt === 'forest' || nt === 'denseForest') edges.push(e);
      }
      const within = (tx, tz) => hexNorm(tx - x, tz - z) <= 0.78;
      if (edges.length && full && j(140) < 0.8) {
        const count = edges.length >= 2 && j(141) > 0.45 ? 2 : 1;
        for (let k = 0; k < count; k++) {
          const [nx, nz] = EDGE_NORM[edges[Math.floor(j(142 + k) * edges.length) % edges.length]];
          const along = (j(146 + k) - 0.5) * 0.55;
          const push = 0.38 + 0.34 * j(150 + k);
          const tx = x + nx * push - nz * along;
          const tz = z + nz * push + nx * along;
          if (within(tx, tz)) plant(lookOf(j(154 + k)).trees.forest.mix, tx, tz, 600 + k * 8, 0.85);
        }
      } else {
        const look = lookOf(j(171));
        const roll = j(170);
        if (roll < look.lone.chance) {
          const a = j(172) * TAU;
          const d = 0.26 + 0.38 * j(173);
          const tx = x + Math.cos(a) * d;
          const tz = z + Math.sin(a) * d;
          if (within(tx, tz)) plant(look.lone.mix, tx, tz, 620, full ? 1 : 1.2);
        } else if (full && terrain === 'grassland' && roll > 0.91) {
          const a = j(190) * TAU;
          const d = 0.22 + 0.38 * j(191);
          const s = 0.22 + 0.1 * j(192);
          const px = x + Math.cos(a) * d;
          const pz = z + Math.sin(a) * d;
          if (!blocked(px, pz, s * 0.65)) rock(px, pz, s, s * (0.65 + 0.2 * j(193)), s * (0.85 + 0.25 * j(194)), look, 195, look.snow > 1 ? 2 : 0);
        }
      }
    } else if (terrain === 'sand' && full && j(190) > 0.85) {
      const a = j(191) * TAU;
      const d = 0.2 + 0.38 * j(192);
      const s = 0.22 + 0.12 * j(193);
      const px = x + Math.cos(a) * d;
      const pz = z + Math.sin(a) * d;
      if (!blocked(px, pz, s * 0.65)) rock(px, pz, s, s * (0.58 + 0.2 * j(194)), s * (0.85 + 0.25 * j(195)), mine, 196, mine.snow > 1 ? 2 : 0);
    }

    // The small things, in the country's own patches. (None on Low, fewer on Balanced.)
    if (!full || prof.landQuality < 1) return;
    const some = prof.landQuality > 1 ? 1 : 0.6;
    mine.strew.forEach((s, n) => {
      if (!s.on.includes(terrain)) return;
      // (The noise bunches round its middle: stretched, so a patch's share is about that share of the ground.)
      const v = (vnoise(x * 0.42 + 13 * n, z * 0.42 - 7 * n, 420 + n) - 0.5) * 1.5 + 0.5;
      let much = smooth(s.patch + 0.12, s.patch - 0.12, v);
      if (s.shore && AROUND.some(([dq, dr]) => { const nb = { q: h.q + dq, r: h.r + dr }; return known(nb) && !isLand(nb); })) much += s.shore / s.n;
      const count = Math.round(s.n * much * some * (0.6 + 0.8 * j(240 + n)));
      const foot = PROPS[s.prop].foot;
      for (let k = 0; k < count; k++) {
        const salt = 700 + n * 60 + k * 6;
        const a = j(salt) * TAU;
        const d = Math.sqrt(j(salt + 1)) * 0.8;
        const size = s.size[0] + (s.size[1] - s.size[0]) * j(salt + 2);
        const px = x + Math.cos(a) * d;
        const pz = z + Math.sin(a) * d;
        if (hexNorm(px - x, pz - z) > 0.84 - (s.flat ? size * 0.8 : 0) || blocked(px, pz, size * foot)) continue;
        const c = s.colours[Math.floor(j(salt + 3) * s.colours.length)];
        if (s.flat) put(s.prop, px, pz, size, size * s.flat, size * (0.65 + 0.3 * j(salt + 4)), j(salt + 5) * TAU, c, 0.9 + 0.2 * j(salt + 4));
        else put(s.prop, px, pz, size, size * (0.8 + 0.4 * j(salt + 4)), size, j(salt + 5) * TAU, c, 0.86 + 0.28 * j(salt + 4));
      }
    });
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
      prof.landQuality, frame.inside ? 1 : 0, frame.horizon ? 1 : 0, frame.stage ? 'stair' : frame.bare ? 'bare' : 'map',
      // (Inside a ruin, what its rooms are: their floors are laid by it.)
      frame.interiorScene?.layout?.kind === 'ruin' ? floorsKey(frame.interiorScene.chambers ?? []) : '',
    ].join('|');
  }
  // Most clearings stand in exactly the same place from frame to frame.
  // Keep the old hundredth-of-a-hex precision for the ones that move.
  const samePosition = (a, b) => a === b || a.toFixed(2) === b.toFixed(2);
  const sameClearing = (a, b) => a.radius === b.radius && a.at.q === b.at.q && a.at.r === b.at.r
    && samePosition(a.x, b.x) && samePosition(a.z, b.z);
  const sameCells = (a, b) => a === b || (a.length === b.length && a.every((h, i) => h.q === b[i].q && h.r === b[i].r));
  function covers(frame) {
    const clearings = frame.clearings ?? [];
    if (frame.cells === kept.order && clearings === kept.clearings) return true;
    if (frame.bare) {
      // A fight needs exactly its ground, in order. Its camera often stays
      // fixed through an entire action, so the arrays themselves can match.
      return sameCells(frame.cells, kept.order) && (clearings === kept.clearings
        || (clearings.length === kept.clearings.length && clearings.every((c, i) => sameClearing(c, kept.clearings[i]))));
    }
    return frame.cells.every((h) => kept.cells.has(fogKey(h.q, h.r)))
      && clearings.every((c) => kept.clearAt.get(fogKey(c.at.q, c.at.r))?.some((old) => sameClearing(c, old)));
  }

  /** Fast path: only update `aVeil` on hexes whose VISIBLE/REMEMBERED state flipped. */
  function updateFogVeil(fog) {
    const touched = new Set();
    let waterChanged = false;
    for (const entry of kept.veilMap) {
      const next = fog.stateAt(entry.h);
      if (next === entry.st) continue;
      entry.st = next;
      const veil = next === FOG.REMEMBERED ? (entry.isWater ? kept.waterVeil : kept.landVeil) : 0;
      for (const [pool, idx] of entry.refs) {
        pool.x.aVeil[idx] = veil;
        touched.add(pool);
      }
      if (entry.isWater) {
        kept.waters[entry.waterIdx].veil = veil;
        waterChanged = true;
      }
    }
    for (const pool of touched) pool.resend('aVeil');
    // The rim of what is in sight has moved (sightCorners): the ground of every hex in sight, and of those just out of it.
    if (touched.size && kept.landVeil === REMEMBERED_LAND) {
      const { aDarkA, aDarkB } = pools.land.x;
      for (const entry of kept.veilMap) {
        if (entry.isWater || (entry.st !== FOG.VISIBLE && !entry.rimmed)) continue;
        const dark = entry.st === FOG.VISIBLE ? sightCorners(entry.h, fog.stateAt, kept.has ?? (() => true)) : NO_DARK;
        const [, i] = entry.refs[0];
        aDarkA.set(dark.a, i * 3);
        aDarkB.set(dark.b, i * 3);
        entry.rimmed = entry.st === FOG.VISIBLE;
      }
      pools.land.resend('aDarkA');
      pools.land.resend('aDarkB');
    }
    if (waterChanged) {
      const attr = waterSurface.geometry.attributes.aVeil;
      updateWaterVeils(kept.waters, attr.array);
      attr.updateRange.count = kept.waters.length * WATER_POINTS;
      attr.needsUpdate = true;
    }
  }

  /**
   * Make the terrain's meshes right for `frame`: kept if they already are, else filled again. A
   * frame may offer more than it shows (`frame.wider()`: `{ cells, clearings }` a little past the
   * screen's edge), and is then filled from that, so the frames that follow can keep the meshes.
   * A frame with `bare` ground (the battle scene) has no more to offer, and is filled again if it is in any way another:
   * its cells, what they are clear of, or the ground itself (its `tileAt` another function).
   */
  function terrain(frame) {
    const key = contentKey(frame);
    const fog = frame.fog ?? null;
    const has = frame.has ?? null;
    const fogRev = fog?.revision ?? 0;
    const same = kept && kept.key === key && kept.fog === fog && kept.tileAt === frame.tileAt && kept.has === has;
    if (same && covers(frame)) {
      if (kept.fogRev !== fogRev && fog) {
        updateFogVeil(fog);
        kept.fogRev = fogRev;
      }
      return;
    }
    const wider = frame.bare ? null : frame.wider?.() ?? null;
    const cells = wider?.cells ?? frame.cells;
    const clearings = wider?.clearings ?? frame.clearings ?? [];
    const reuse = same && !frame.bare && !frame.inside && !frame.interiorScene
      && kept.fogRev === fogRev && kept.turn === frame.turn ? kept : null;
    const built = fill(frame, cells, clearings, reuse);
    shade(built.box);
    const byCell = new Map();
    for (const h of cells) byCell.set(fogKey(h.q, h.r), null);
    for (const e of built.veilMap) byCell.set(fogKey(e.h.q, e.h.r), e);
    kept = {
      key, fog, fogRev, turn: frame.turn, tileAt: frame.tileAt, has,
      cells: byCell, clearAt: built.clearAt, order: cells, clearings,
      veilMap: built.veilMap, waters: built.waters,
      landVeil: frame.inside ? REMEMBERED_MIX : REMEMBERED_LAND, waterVeil: frame.inside ? REMEMBERED_WATER : REMEMBERED_LAND_WATER,
    };
  }

  /** What of the terrain may be in sight (inSight.js), and the view it is seen from. */
  const sight = createSight();
  let seenFrom = null;
  /** Leave out what cannot be seen: worked out again when the view has moved on, or the meshes were refilled. */
  function sift() {
    if (sight.aim(seenFrom)) for (const pool of all) pool.show(sight.sees);
  }

  /** The camera as tiltView projects, placed where such an eye would be so the light and glints read right. */
  function aim(view) {
    seenFrom = view;
    const tx = view.cam.x / BASE_HEX_SIZE;
    const tz = view.cam.y / BASE_HEX_SIZE;
    const sq = view.squash ?? TILT_SQUASH;
    const dist = view.P / (BASE_HEX_SIZE * view.zoom);
    const out = dist * Math.sqrt(Math.max(0.01, 1 - sq * sq));
    // The eye stands off towards the near edge of the screen, wherever the map is turned.
    camera.position.set(tx + out * view.sa, dist * sq, tz + out * view.ca);
    U.uEye.value.set(camera.position.x, camera.position.z);
    U.uLow.value = (Math.sqrt(Math.max(0.01, 1 - sq * sq)) / sq) / (Math.sqrt(1 - TILT_SQUASH * TILT_SQUASH) / TILT_SQUASH);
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
  // The light of the country the wanderer stands in (countryLook.js): `landNow` follows `landTo` the same way. Null inside.
  let landTo = null;
  let landNow = null;
  let landKey = '';
  const LAND_EASE = 1.1; // per second
  const CROSS_SECONDS = 1.8; // one painted country giving way to the next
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
    landAir.setScale(prof.rainScale, prof.landQuality > 0);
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
        // (A canvas given a new size is blank: it is not shown so till the next repaint.)
        if (ready) { renderer.getDrawingBufferSize(U.uPx.value); atFrameEnd(paint); }
      }
    }
  }

  /** Set the light and the shaders' storm (`k`) and Wake mood (`wake`, 0..1). */
  function mood(k, wake, time) {
    // (The fight at the cliff stair has a light of its own: glWarden.js. The land's is found again after it.)
    if (stair?.lights({ sun, hemi, fillLight, from: U.uSunDir.value })) {
      if (dayShown !== 'stair') { dayShown = 'stair'; shade(stair.box); if (renderer.shadowMap.enabled) renderer.shadowMap.needsUpdate = true; }
      U.uNight.value = 0; U.uGlow.value = 0; U.uDay.value = 0; U.uStorm.value = 0; U.uWake.value = 0;
      return dayLightAt(dayK);
    }
    if (dayShown === 'stair' || (dayShown === 'reach' && !U.uTide.value.x)) {
      fillLight.color.setHex(0x8fa6c0);
      fillLight.position.set(14, 9, -8);
    }
    const day = dayLightAt(dayK);
    if (U.uTide.value.x) {
      if (dayShown !== 'reach') {
        dayShown='reach';
        U.uSunDir.value.set(-17,12,-7).normalize();
        if (shadeBox) shade(shadeBox);
        if (renderer.shadowMap.enabled) renderer.shadowMap.needsUpdate=true;
      }
      return lightTide({sun,hemi,fillLight,U},k,wake,day,time);
    }
    // The Wake and a storm colour the day's light and scale its strength, so a night stays a night under them.
    // (The country's light colours the day's first; by night less of it, for the dark has its own.)
    const land = landNow;
    const dark = day.night;
    sun.color.setRGB(day.sun[0] / 255, day.sun[1] / 255, day.sun[2] / 255);
    if (land) sun.color.lerp(LAND_TINT.setRGB(land.sun[0] / 255, land.sun[1] / 255, land.sun[2] / 255), land.sunK * (1 - 0.55 * dark));
    sun.color.lerp(WAKE_HIGH.sun, wake * 0.72).lerp(STORM.sun, k);
    sun.intensity = day.power * (1 + (WAKE_HIGH.power / CALM.power - 1) * wake * 0.7) * (1 + (STORM.power / CALM.power - 1) * k);
    if (land) sun.intensity *= 1 + (land.power - 1) * (1 - 0.6 * dark);
    hemi.color.setRGB(day.sky[0] / 255, day.sky[1] / 255, day.sky[2] / 255);
    if (land) hemi.color.lerp(LAND_TINT.setRGB(land.sky[0] / 255, land.sky[1] / 255, land.sky[2] / 255), land.skyK * (1 - 0.45 * dark));
    hemi.color.lerp(WAKE_HIGH.sky, wake * 0.75).lerp(STORM.sky, k * (1 - 0.6 * day.night));
    hemi.intensity = day.hemi * (1 - INSIDE_SKY * inside) * (land ? land.hemi * (1 + 0.2 * dark) : 1);
    // Inside, what is left of the sky's light takes the place's grade: cold in a cave, warm in a ruin.
    const grade = inside > 0 ? air.set : null;
    if (grade) {
      hemi.color.lerp(GRADE_SKY.setRGB(...grade.sky), grade.grade);
      hemi.groundColor.copy(HEMI_GROUND).lerp(GRADE_SKY.setRGB(...grade.ground), grade.grade);
    } else hemi.groundColor.copy(HEMI_GROUND);
    if (land) {
      hemi.groundColor.lerp(LAND_TINT.setRGB(land.low[0] / 255, land.low[1] / 255, land.low[2] / 255), land.lowK);
      // What is out of sight sinks into the country's own murk, darker by night.
      const deepen = 1 - 0.45 * dark;
      U.uBg.value.setRGB(lin(land.bg[0] * deepen), lin(land.bg[1] * deepen), lin(land.bg[2] * deepen));
      U.uMurk.value.set(land.bg[0] / 255, land.bg[1] / 255, land.bg[2] / 255);
    }
    fillLight.intensity = day.fill * (1 - inside);
    sun.intensity *= 1 - inside;
    // (No sun finds its way into a cave: the lantern is the light.)
    if (cave.visible) { sun.intensity *= CAVE_SUN; hemi.intensity *= CAVE_SKY; }
    U.uNight.value = day.night;
    U.uGlow.value = day.glow;
    U.uDay.value = day.day;
    U.uMoon.value = day.night * day.night * (1 - inside);
    const gold = day.glow * (1 - k) * (1 - inside);
    U.uWarm.value.set(1 + 0.2 * gold, 1 + 0.015 * gold, 1 - 0.1 * gold);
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

  /** The fight at the cliff stair (glWarden.js), made the first time a frame has one (`frame.stage`). */
  let stair = null;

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
    if (landTo && landNow) easeLight(landNow, landTo, motion && stormAt !== null ? 1 - Math.exp(-Math.min(0.25, Math.max(0, t - stormAt)) * LAND_EASE) : 1);
    if (landscapeWas) {
      U.uCross.value = stormAt === null ? 0 : Math.max(0, U.uCross.value - Math.min(0.25, Math.max(0, t - stormAt)) / CROSS_SECONDS);
      if (U.uCross.value === 0) { landscapeWas.dispose(); landscapeWas = null; U.uHorizonWas.value = null; }
    }
    stormAt = t;
    stair?.tick(time);
    const day = mood(stormK, wakeK, time);
    waterClock += motion && waterAt !== null ? Math.min(0.25, Math.max(0, t - waterAt)) * (1 + 1.4 * stormK) : 0;
    waterAt = t;
    U.uTime.value = time;
    figures.tick(time);
    air.tick(time, day);
    landAir.tick(time, landNow);
    U.uWaterTime.value = waterClock;
    if (!full && renderer.shadowMap.enabled && prof.shadowAmbientEvery > 0) {
      ambientTick += 1;
      if (ambientTick >= prof.shadowAmbientEvery) {
        ambientTick = 0;
        renderer.shadowMap.needsUpdate = true;
      }
    }
    weatherT = t;
    atFrameEnd(paint);
  }

  // The time the weather is drawn at (the last `render` was given), and how long the last `paint` took (ms of script).
  let weatherT = 0;
  let paintMs = 0;
  let shadowAt = -Infinity;
  /** Draw the scene as it now stands. */
  function paint() {
    const began = performance.now();
    sift();
    // 1. The shadows, if they are due (three draws them first of all), then the canvas from a clean start: the sky or the
    // dark, terrain, water, props, figures. The shadows' own target is never turned to once the canvas is begun:
    // a phone's GPU, which draws in tiles, would have to put the half-drawn picture by and fetch it back.
    skyQuad.visible = !inside && !stair?.on;
    darkQuad.visible = !!inside;
    renderer.autoClear = true; // (the stencil too: each hidden figure's outline is laid on once, glFigures.js)
    if (renderer.shadowMap.enabled && renderer.shadowMap.needsUpdate) shadowAt = weatherT;
    renderer.render(scene, camera);
    renderer.autoClear = false;
    // 2. A fight's far mist, over it.
    if (farMist.visible && !inside) {
      const prevTone = renderer.toneMapping;
      renderer.toneMapping = THREE.NoToneMapping;
      renderer.render(farScene, skyCamera);
      renderer.toneMapping = prevTone;
    }
    // 3. Optional GPU weather overlay pass (zero extra 2D canvas or compositor layer).
    if (glWeather && weatherState && !stair?.on) glWeather.render(renderer, pxW, pxH, weatherT, weatherState);
    paintMs = performance.now() - began;
  }

  /** Who the trees give way to (`PARTING`): the wanderer, then enemies in sight, the nearest first (those drawn with a ghost; in a fight, all in it). */
  function part(list, fight) {
    const me = list.find((f) => f.key === 'player');
    const far = (f) => (me ? Math.hypot(f.x - me.x, f.z - me.z) : 0);
    const about = list.filter((f) => (f.ghost || fight) && f !== me).sort((a, b) => far(a) - far(b));
    if (me) about.unshift(me);
    U.uParted.value.forEach((p, i) => { const f = about[i]; if (f) p.set(f.x, f.z, fight || f === me ? 1.25 : 0.8); else p.set(0, 0, 0); });
  }

  let standing = null;
  /**
   * The country the wanderer stands in (in a fight, the one it is fought in), or null inside; and sets the light
   * to ease towards: worked out again when they have moved or more of the land is known.
   */
  function standsIn(frame) {
    if (inside) { landTo = null; landNow = null; landKey = ''; return null; }
    const at = frame.player ?? frame.boat?.at ?? HERE;
    const key = `${at.q},${at.r},${frame.fog?.knownCount ?? frame.tileAt(at)?.country}`;
    if (key === landKey) return standing;
    landKey = key;
    const has = frame.has ?? (() => true);
    const spot = { q: 0, r: 0 };
    const got = lightAt(at, (q, r) => {
      spot.q = q; spot.r = r;
      return has(spot) && (!frame.fog || frame.fog.stateAt(spot) !== FOG.UNKNOWN) ? countryIndex(frame.tileAt(spot).country) : -1;
    });
    if (got) { standing = got.id; landTo = got.light; landNow ??= structuredClone(got.light); }
    return standing;
  }

  /**
   * A full repaint: the frame is the one drawGrid and drawTiltGrid take (its view must be a TiltView).
   * @param {number} t seconds
   */
  function draw(frame, t, weatherNowState = weatherState) {
    const { width, height, view } = frame;
    const boat=frame.boat;
    if (frame.ocean) fillOcean ??= frame.ocean(scene,U);
    fillOcean?.(frame);
    const tide=boat ?? frame.tide;
    // Under a roof the water lies as it did: no beach, no swell.
    U.uFine.value=tide || frame.harbour ? 1 : frame.inside || frame.stage ? 0 : 2;
    U.uStrand.value=Number(U.uFine.value>0);
    if (U.uFine.value) {
      U.uTideFoam.value ||= foamTile();
      U.uTideWaves.value ||= waveTile();
    }
    U.uTide.value.set(Number(!!tide),tide?.chains??0,Number(!!tide?.released),0);
    if (frame.boatWake) fillBoatWake ??= createGlBoatWake(scene,U);
    fillBoatWake?.(frame.boatWake,view.size);
    if (boat) {
      U.uKeel.value.set(boat.x,boat.z,Math.cos(boat.turn),-Math.sin(boat.turn));
      U.uHull.value.set(boat.scale,boat.thrust);
    } else U.uHull.value.set(0,0);
    if (frame.horizon && frame.horizon !== landscape?.image) {
      landscapeWas?.dispose();
      // Into another country: the land beyond the fog changes by degrees, as the light does (not when the screen only changed its size).
      const was = landscape?.image;
      landscapeWas = motion && was && was.width === frame.horizon.width && was.height === frame.horizon.height ? landscape : null;
      if (!landscapeWas) landscape?.dispose();
      U.uHorizonWas.value = landscapeWas;
      U.uCross.value = landscapeWas ? 1 : 0;
      landscape = new THREE.CanvasTexture(frame.horizon);
      landscape.generateMipmaps = false;
      landscape.minFilter = THREE.LinearFilter;
      U.uHorizon.value = landscape;
    }
    U.uPainted.value = frame.horizon ? 1 : 0;
    // Where the ground ends on screen (up from the middle, 1 the top): past the top (a phone on its side) there is no cut to hide.
    farMist.material.uniforms.uFar.value = ((view.squash ?? TILT_SQUASH) * view.P) / height;
    farMist.visible = !!frame.bare && !!frame.horizon && farMist.material.uniforms.uFar.value < 1;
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
    renderer.getDrawingBufferSize(U.uPx.value);
    aim(view);
    U.uBg.value.copy(inside ? BG_INSIDE : BG_LAND);
    U.uFaded.value = inside ? 0 : 1;
    part(frame.figures ?? [], !!frame.bare);
    if (frame.stage) stair ??= createGlWarden(scene, skies, { motion });
    stair?.fill(frame.stage ?? null, { view, width, height, ground: frame.stageY ?? 0, ratio: renderer.getPixelRatio() });
    landAir.fill(frame.stage || tide ? null : standsIn(frame), frame, renderer.getPixelRatio());
    const previousTerrain = kept;
    terrain(frame);
    if (frame.stage) shade(stair.box);
    cave.fill(frame);
    const moved = figures.fill(frame.figures ?? [], frame.lamp ?? null, inside ? REMEMBERED_MIX : REMEMBERED_LAND, view);
    air.fill(frame, figures.lights(), renderer.getPixelRatio());
    // A camera pan alone does not move the sun or its casters. Only idle pose shadows can
    // lag (by at most a tenth of a second during a drag). The sun and quality invalidate separately.
    if (renderer.shadowMap.enabled && (previousTerrain !== kept || moved || frame.bare || inside || t - shadowAt >= 0.1)) {
      renderer.shadowMap.needsUpdate = true;
      ambientTick = 0;
    }
    ready = true;
    render(t, weatherNowState, { full: true });
  }

  return { canvas, draw, render, setQuality, hasWeather: !!glWeather, get paintMs() { return paintMs; } };
}
