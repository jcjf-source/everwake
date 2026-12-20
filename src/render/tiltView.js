/**
 * The tilted view (prototype, `?view=tilt`): the main map seen by a camera
 * that looks down at an angle, with near rows a little larger than far ones.
 *
 * World space is the same as the flat view's (hexToPixel at BASE_HEX_SIZE,
 * see camera.js), plus a height `z` in the same units. A world point is
 * shown at
 *
 *   X = (x - cam.x) * zoom,  Y = (y - cam.y) * zoom,  s = P / (P - Y)
 *   screen = (cx + X * s,  cy + (Y * SQUASH - z * zoom) * s)
 *
 * where P is the perspective distance in CSS pixels. With a turn (`cam.angle`,
 * radians; the WebGL terrain only, see `rotateTilt`), (x - cam.x, y - cam.y) is
 * first turned about the camera centre by that angle. The camera centre is
 * shown at the viewport centre at ground level, as in the flat view, so
 * the camera itself (pan, zoom bounds, follow) is unchanged.
 *
 * A TiltView carries `toScreen`, `toHex` and `visible`, which gridView.js
 * hands calls to, so the overlay art (routes, markers, enemies, the player)
 * and the main view's hit-testing work on it unchanged, and the Map dialog
 * keeps the flat view. All functions are pure.
 */
import { hex, hexToPixel, pixelToHex, hexesInRange } from '../world/hex.js';
import { BASE_HEX_SIZE, clampCamera } from './camera.js';
import { FOG } from '../world/mapMemory.js';

/** How much the ground is flattened vertically (1 = looking straight down). */
export const TILT_SQUASH = 0.62;
/** Perspective distance as a multiple of the viewport height: larger is flatter. */
export const PERSPECTIVE = 4.5;
/** Nearest a point may come to the camera, as a fraction of P (keeps s finite). */
const MIN_DEPTH = 0.2;

/** Slab thickness in world units, and each terrain's top height in slabs. */
export const SLAB = 9;
const HEIGHTS = Object.freeze({
  deepWater: 0, shallowWater: 0,
  sand: 0.75, grassland: 1, forest: 1, denseForest: 1.05,
  hills: 1.7, rocky: 1.9, mountains: 2.6,
  // Under ground: the floor where rocky ground stands. The rock that is drawn stands as high as it may without hiding
  // floor (caveRock.js); this is only where a tap meets it, so it is low, and a tap on floor seen past it lands on the floor.
  caveFloor: 1.9, caveWall: 2.2,
  // Inside a ruin: the paving at the same height, and the ground the walls are built on a little under it: the
  // walls themselves are built on it (interiorRuins.js), so nothing raised stands between the eye and the floor.
  ruinFloor: 1.9, ruinWall: 1.8,
});
/** Unknown ground is drawn as one flat, low slab, so it gives nothing away. */
export const UNKNOWN_HEIGHT = 0.6 * SLAB;
/**
 * Under ground the unknown is the dark: nothing is drawn there (glTerrain.js), and this is where a tap into it lands.
 * One height for all of it, which a cave's rock also has at its highest (CAVE_WALL_RISE over its lowest).
 */
const CAVE_WALL_RISE = 0.1;
export const INSIDE_UNKNOWN_HEIGHT = (2.2 + CAVE_WALL_RISE) * SLAB;
/** Highest anything stands (mountain tops plus trees), for culling. */
const MAX_PROP_HEIGHT = 2.6 * SLAB + 100;

export function isWaterTerrain(terrain) {
  return terrain === 'deepWater' || terrain === 'shallowWater';
}

/**
 * Height of a tile's top in world units. When `elevation` (0..1 from worldGen) is given,
 * plains, woods and hills roll gently across their band instead of sitting dead flat.
 */
export function terrainHeight(terrain, elevation = null) {
  let h = HEIGHTS[terrain] ?? 1;
  if (typeof elevation === 'number') {
    if (terrain === 'grassland' || terrain === 'forest' || terrain === 'denseForest') {
      const t = Math.max(0, Math.min(1, (elevation - 0.36) / 0.24));
      h += (t - 0.35) * 0.3;
    } else if (terrain === 'hills') {
      const t = Math.max(0, Math.min(1, (elevation - 0.58) / 0.18));
      h += (t - 0.35) * 0.28;
    } else if (terrain === 'caveWall') {
      // Rock stands a little higher or lower from hex to hex (world/interiorGen.js: 0.75 to 0.95).
      h += Math.max(0, Math.min(1, (elevation - 0.75) / 0.2)) * CAVE_WALL_RISE;
    }
  }
  return h * SLAB;
}

/**
 * Height of the top of the hex as the player sees it: unknown hexes are all
 * one height, so neither drawing nor tapping reveals what is under the fog.
 * @param {(h:{q:number,r:number}) => boolean} has
 * @param {(h:{q:number,r:number}) => {terrain:string, elevation?:number}} tileAt
 * @param {{ stateAt: (h:{q:number,r:number}) => number } | null} fog
 * @param {number} [unknownHeight] how high unknown ground stands (INSIDE_UNKNOWN_HEIGHT under ground)
 */
export function makeHeightAt(has, tileAt, fog, unknownHeight = UNKNOWN_HEIGHT) {
  return (h) => {
    if (!has(h)) return 0;
    if (fog && fog.stateAt(h) === FOG.UNKNOWN) return unknownHeight;
    const tile = tileAt(h);
    return terrainHeight(tile.terrain, tile.elevation);
  };
}

/**
 * @typedef {{
 *   kind: 'tilt', cam: {x:number,y:number,zoom:number}, zoom: number,
 *   cx: number, cy: number, P: number, width: number, height: number,
 *   lens?: {foot: number, convergence: number},
 *   size: number, originX: number, originY: number,
 *   heightAt: (h:{q:number,r:number}) => number,
 *   toScreen: (h:{q:number,r:number}) => {x:number,y:number},
 *   toHex: (x:number, y:number) => {q:number,r:number},
 *   visible: Function,
 * }} TiltView
 */

/**
 * @param {{x:number,y:number,zoom:number,cy?:number,angle?:number,squash?:number,perspective?:number}} cam
 * @param {number} width
 * @param {number} height
 * @param {(h:{q:number,r:number}) => number} [heightAt] tile top height (world units)
 * @param {(h:{q:number,r:number}) => boolean} [has] which hexes exist, for hit-testing
 * @returns {TiltView}
 */
export function createTiltView(cam, width, height, heightAt = () => 0, has = () => true) {
  const view = {
    kind: 'tilt',
    cam: { x: cam.x, y: cam.y, zoom: cam.zoom },
    zoom: cam.zoom,
    cx: width / 2,
    cy: cam.cy ?? height / 2,
    // How far the map is turned about the camera centre, and its cosine and sine.
    angle: cam.angle ?? 0,
    ca: Math.cos(cam.angle ?? 0),
    sa: Math.sin(cam.angle ?? 0),
    squash: cam.squash ?? TILT_SQUASH,
    P: (cam.perspective ?? PERSPECTIVE) * Math.max(height, 320),
    width,
    height,
    // Hex size at the camera centre: the art's scale for markers and lines.
    size: BASE_HEX_SIZE * cam.zoom,
    // Kept so code that reads a GridView's origin still gets numbers.
    originX: width / 2 - cam.x * cam.zoom,
    originY: height / 2 - cam.y * cam.zoom,
    heightAt,
  };
  view.toScreen = (h) => hexTopCentre(view, h);
  view.toHex = (x, y) => pickHex(view, x, y, has);
  view.visible = (w, hgt, include, padding = 1) => tiltVisibleHexes(view, include, padding);
  return view;
}

/** Screen position and scale of a world point at height z. */
export function project(view, wx, wy, z = 0) {
  const dx = wx - view.cam.x;
  const dy = wy - view.cam.y;
  const X = (dx * view.ca - dy * view.sa) * view.zoom;
  const Y = (dx * view.sa + dy * view.ca) * view.zoom;
  const d = Math.max(view.P * MIN_DEPTH, view.P - Y);
  const s = view.P / d;
  const sq = view.squash ?? TILT_SQUASH;
  const y = view.cy + (Y * sq - z * view.zoom) * s;
  // Looking up from the floor makes the verticals converge. The line at the
  // wanderer's feet stays fixed. glCamera applies this same transform in clip space.
  if (view.lens) {
    const { foot, convergence } = view.lens;
    const k = 1 + (foot - y) * convergence;
    return { x: view.cx + X * s / k, y: foot + (y - foot) / k, s: s / k };
  }
  return { x: view.cx + X * s, y, s };
}

/**
 * Which way `to` lies from `from` (hexes) on the screen, as a unit vector: the world direction
 * turned and squashed as the view draws the ground (a tilted view: by its turn, then flattened
 * top to bottom; a flat view: as it is). Null if they are the same hex. (The compass needle, main.js.)
 */
export function wayOnScreen(view, from, to) {
  const a = hexToPixel(from, 1);
  const b = hexToPixel(to, 1);
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  let x = dx;
  let y = dy;
  if (view && Number.isFinite(view.ca)) {
    x = dx * view.ca - dy * view.sa;
    y = (dx * view.sa + dy * view.ca) * TILT_SQUASH;
  }
  const n = Math.hypot(x, y);
  return n > 0 ? { x: x / n, y: y / n } : null;
}

/** Screen centre of a hex's top. */
export function hexTopCentre(view, h) {
  const p = hexToPixel(h, BASE_HEX_SIZE);
  const { x, y } = project(view, p.x, p.y, view.heightAt(h));
  return { x, y };
}

/**
 * The world point at height z that is shown at (sx, sy), or null above the
 * horizon. Inverse of `project`.
 */
export function unproject(view, sx, sy, z = 0) {
  if (view.lens) {
    const { foot, convergence } = view.lens;
    const scale = 1 + (sy - foot) * convergence;
    if (scale <= 0) return null;
    sx = view.cx + (sx - view.cx) / scale;
    sy = foot + (sy - foot) / scale;
  }
  const k = (sy - view.cy) / view.P;
  const sq = view.squash ?? TILT_SQUASH;
  if (sq + k <= 1e-6) return null;
  const Y = (k * view.P + z * view.zoom) / (sq + k);
  const d = Math.max(view.P * MIN_DEPTH, view.P - Y);
  const s = view.P / d;
  const X = (sx - view.cx) / s;
  return {
    x: view.cam.x + (X * view.ca + Y * view.sa) / view.zoom,
    y: view.cam.y + (-X * view.sa + Y * view.ca) / view.zoom,
  };
}

/** Unit corner directions (pointy-top, as hexCorners), computed once. */
const CORNERS = Array.from({ length: 6 }, (_, i) => {
  const a = (Math.PI / 180) * (60 * i - 30);
  return [Math.cos(a), Math.sin(a)];
});

/** World corner i (0…6, wrapping) of a hex, at a fraction of its size. */
export function worldCorner(h, i, scale = 1) {
  const p = hexToPixel(h, BASE_HEX_SIZE);
  const [cx, cy] = CORNERS[i % 6];
  return { x: p.x + BASE_HEX_SIZE * scale * cx, y: p.y + BASE_HEX_SIZE * scale * cy };
}

/** The six projected corners of a hex at height z and a fraction of its size. */
export function hexPolygon(view, h, z, scale = 1) {
  const p = hexToPixel(h, BASE_HEX_SIZE);
  const r = BASE_HEX_SIZE * scale;
  const out = new Array(6);
  for (let i = 0; i < 6; i++) {
    const q = project(view, p.x + r * CORNERS[i][0], p.y + r * CORNERS[i][1], z);
    out[i] = { x: q.x, y: q.y };
  }
  return out;
}

function cross(o, a, b) {
  return (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
}

/** Convex hull (monotone chain), counter-clockwise in screen space. */
function convexHull(points) {
  const pts = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
  const lower = [];
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
    lower.push(p);
  }
  const upper = [];
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
    upper.push(p);
  }
  upper.pop();
  lower.pop();
  return lower.concat(upper);
}

function insideConvex(poly, x, y) {
  let sign = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const c = (b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x);
    if (Math.abs(c) < 1e-9) continue;
    const sg = Math.sign(c);
    if (sign === 0) sign = sg;
    else if (sg !== sign) return false;
  }
  return true;
}

/**
 * Draw order of hexes in the tilted view: far rows first, and within a row
 * from the edges towards the centre (so side faces overlap correctly).
 * Later in this order means in front.
 */
export function drawOrderKey(view, h) {
  const p = hexToPixel(h, BASE_HEX_SIZE);
  const sx = project(view, p.x, p.y, 0).x;
  if (!view.angle) return h.r * 1e6 - Math.abs(sx - view.cx);
  // Turned: rows no longer run across the screen, so order by how near the hex is, in rows.
  const depth = ((p.x - view.cam.x) * view.sa + (p.y - view.cam.y) * view.ca) / (1.5 * BASE_HEX_SIZE);
  return depth * 1e6 - Math.abs(sx - view.cx);
}

/**
 * The hex under a screen point, taking height into account: a raised hex
 * (its top and its sides) covers whatever is behind it, as drawn. Hexes not
 * in `has` are skipped; with nothing under the point the ground hex is
 * returned (callers check it exists).
 */
export function pickHex(view, sx, sy, has = () => true) {
  const ground = unproject(view, sx, sy, 0);
  if (!ground) return pixelToHex(0, -1e9, BASE_HEX_SIZE);
  const g = pixelToHex(ground.x, ground.y, BASE_HEX_SIZE);
  let best = null;
  let bestKey = -Infinity;
  // A raised top is drawn above its ground position: look a few rows nearer the camera too.
  for (const h of hexesInRange(g, 3)) {
    if (!has(h)) continue;
    const floor = hexPolygon(view, h, 0);
    // Outside a giant's converging lens, raising a point changes only its y.
    // A whole column can miss the pointer before we look up the tile height,
    // project the roof and sort twelve corners for its silhouette.
    if (!view.lens && (floor.every((p) => p.x < sx - 1e-6) || floor.every((p) => p.x > sx + 1e-6))) continue;
    const z = view.heightAt(h);
    const prism = convexHull(z === 0 ? floor : [...hexPolygon(view, h, z), ...floor]);
    if (!insideConvex(prism, sx, sy)) continue;
    const key = drawOrderKey(view, h);
    if (key > bestKey) { best = h; bestKey = key; }
  }
  return best ?? g;
}

/**
 * Every hex whose slab (or what stands on it) may show in the viewport,
 * filtered by `include`, in no particular order. Work is proportional to
 * the hexes on screen.
 */
export function tiltVisibleHexes(view, include, padding = 1) {
  if (view.angle) return turnedVisibleHexes(view, include, padding);
  const { width, height } = view;
  // Far edge: the top of the screen at ground level (above the horizon, the far limit).
  const top = unproject(view, view.cx, 0, 0);
  const farY = top ? top.y : view.cam.y - (view.P * (1 - MIN_DEPTH)) / view.zoom;
  // Near edge: tall things below the bottom of the screen can still reach into it.
  const bottom = unproject(view, view.cx, height, MAX_PROP_HEIGHT);
  const nearY = bottom ? bottom.y : view.cam.y;
  const rowH = 1.5 * BASE_HEX_SIZE;
  const hexW = Math.sqrt(3) * BASE_HEX_SIZE;
  const rMin = Math.floor((farY - BASE_HEX_SIZE) / rowH) - padding;
  const rMax = Math.ceil((nearY + BASE_HEX_SIZE) / rowH) + padding;
  const out = [];
  for (let r = rMin; r <= rMax; r++) {
    const wy = r * rowH;
    const s = project(view, view.cam.x, wy, 0).s;
    const half = (width / 2) / (s * view.zoom) + hexW;
    const qMin = Math.floor((view.cam.x - half) / hexW - r / 2) - padding;
    const qMax = Math.ceil((view.cam.x + half) / hexW - r / 2) + padding;
    for (let q = qMin; q <= qMax; q++) {
      const h = hex(q, r);
      if (include(h)) out.push(h);
    }
  }
  return out;
}

/**
 * tiltVisibleHexes for a turned view: the hexes in the box around the ground
 * the screen shows, kept if their centre is shown on or near the screen.
 */
function turnedVisibleHexes(view, include, padding) {
  const { width, height } = view;
  const rowH = 1.5 * BASE_HEX_SIZE;
  const hexW = Math.sqrt(3) * BASE_HEX_SIZE;
  // Tall things below the bottom of the screen can still reach into it.
  const corners = [
    unproject(view, 0, 0, 0), unproject(view, width, 0, 0),
    unproject(view, 0, height, MAX_PROP_HEIGHT), unproject(view, width, height, MAX_PROP_HEIGHT),
  ];
  if (corners.some((c) => !c)) return [];
  const pad = (2 + padding) * hexW;
  const minX = Math.min(...corners.map((c) => c.x)) - pad;
  const maxX = Math.max(...corners.map((c) => c.x)) + pad;
  const minY = Math.min(...corners.map((c) => c.y)) - pad;
  const maxY = Math.max(...corners.map((c) => c.y)) + pad;
  const side = (1 + padding) * hexW * view.zoom * 1.5;
  const below = (MAX_PROP_HEIGHT + (1 + padding) * hexW) * view.zoom * 1.5;
  const out = [];
  for (let r = Math.floor(minY / rowH); r <= Math.ceil(maxY / rowH); r++) {
    const qMin = Math.floor(minX / hexW - r / 2);
    const qMax = Math.ceil(maxX / hexW - r / 2);
    for (let q = qMin; q <= qMax; q++) {
      const h = hex(q, r);
      if (!include(h)) continue;
      const p = hexToPixel(h, BASE_HEX_SIZE);
      const at = project(view, p.x, p.y, 0);
      if (at.x < -side || at.x > width + side || at.y < -side || at.y > height + below) continue;
      out.push(h);
    }
  }
  return out;
}

/**
 * Turn the map about the camera centre by `delta` radians (a positive turn is
 * clockwise on screen). Only the WebGL terrain draws a turned map: the 2D
 * layers paint row by row from the far edge and stay unturned.
 */
export function rotateTilt(cam, delta) {
  if (!Number.isFinite(delta) || delta === 0) return cam;
  const full = Math.PI * 2;
  let angle = ((cam.angle ?? 0) + delta) % full;
  if (angle > Math.PI) angle -= full;
  if (angle < -Math.PI) angle += full;
  // Close enough to square on is square on, so the unturned paths are used again.
  if (Math.abs(angle) < 1e-4) angle = 0;
  return { ...cam, angle };
}

/**
 * Zoom by `factor` keeping the ground point under (sx, sy) fixed, as
 * camera.zoomAt does for the flat view.
 */
export function zoomAtTilt(cam, factor, sx, sy, width, height) {
  if (!(factor > 0) || !Number.isFinite(factor)) return cam;
  const before = unproject(createTiltView(cam, width, height), sx, sy, 0);
  const zoom = Math.min(cam.maxZoom, Math.max(cam.minZoom, cam.zoom * factor));
  const next = { ...cam, zoom };
  const after = unproject(createTiltView(next, width, height), sx, sy, 0);
  if (!before || !after) return clampCamera(next);
  return clampCamera({ ...next, x: cam.x + before.x - after.x, y: cam.y + before.y - after.y });
}

/**
 * The camera moved so that hex `h` is shown at about the screen point (sx, sy) and not at the
 * middle of the view (where the HUD stands over the middle, as it does over a cave on a phone).
 * `heightAt`: the tops of the hexes, as the view has them.
 */
export function centerHexAt(cam, width, height, heightAt, h, sx, sy) {
  const p = hexToPixel(h, BASE_HEX_SIZE);
  const on = clampCamera({ ...cam, x: p.x, y: p.y });
  const view = createTiltView(on, width, height, heightAt);
  const here = project(view, p.x, p.y, heightAt(h));
  // The ground that would have to come to the middle for the hex to move by that much.
  const w = unproject(view, view.cx - (sx - here.x), view.cy - (sy - here.y), 0);
  return w ? clampCamera({ ...on, x: w.x, y: w.y }) : on;
}

/** A drag of (dx, dy) screen pixels, with vertical drags scaled for the tilt. */
export function panByTilt(cam, dx, dy) {
  const X = dx / cam.zoom;
  const Y = dy / (cam.zoom * (cam.squash ?? TILT_SQUASH));
  const ca = Math.cos(cam.angle ?? 0);
  const sa = Math.sin(cam.angle ?? 0);
  return clampCamera({ ...cam, x: cam.x - (X * ca + Y * sa), y: cam.y - (-X * sa + Y * ca) });
}
