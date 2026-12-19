/**
 * 2D camera for the hex view.
 *
 * World space is hex pixel space at a fixed BASE_HEX_SIZE (hexToPixel with
 * size = BASE_HEX_SIZE). The camera stores the world point shown at the
 * centre of the viewport plus a zoom factor:
 *
 *   screen = viewportCentre + (world - camera.centre) * zoom
 *
 * `cameraToView` turns a camera into the `{ originX, originY, size }`
 * GridView that both rendering and hit-testing consume, so they cannot
 * disagree. All functions are pure and return new camera objects.
 * Units: CSS pixels (device pixel ratio is handled by the canvas surface).
 */
import { hexToPixel, hexDimensions } from '../world/hex.js';

export const BASE_HEX_SIZE = 32;
/**
 * The furthest the world view zooms out (larger-world pass: 0.6, was 0.4).
 * Held in, so the land stays bigger than the screen; the Map dialog is the overview.
 */
export const MIN_ZOOM = 0.6;

/**
 * @typedef {{
 *   x: number, y: number, zoom: number,
 *   minZoom: number, maxZoom: number,
 *   bounds: { minX: number, maxX: number, minY: number, maxY: number } | null,
 * }} Camera
 */

/** @param {Partial<Camera>} [opts] @returns {Camera} */
export function createCamera(opts = {}) {
  const cam = {
    x: 0,
    y: 0,
    zoom: 1,
    minZoom: MIN_ZOOM,
    maxZoom: 2.5,
    bounds: null,
    ...opts,
  };
  if (!(cam.minZoom > 0) || !(cam.maxZoom >= cam.minZoom)) {
    throw new RangeError(`Invalid zoom bounds ${cam.minZoom}..${cam.maxZoom}`);
  }
  return clampCamera(cam);
}

/** Keep zoom within bounds and the centre within the world bounds. */
export function clampCamera(cam) {
  const zoom = Math.min(cam.maxZoom, Math.max(cam.minZoom, cam.zoom));
  let { x, y } = cam;
  if (cam.bounds) {
    x = Math.min(cam.bounds.maxX, Math.max(cam.bounds.minX, x));
    y = Math.min(cam.bounds.maxY, Math.max(cam.bounds.minY, y));
  }
  return { ...cam, x, y, zoom };
}

/** @returns {import('./gridView.js').GridView} */
export function cameraToView(cam, width, height) {
  return {
    originX: width / 2 - cam.x * cam.zoom,
    originY: height / 2 - cam.y * cam.zoom,
    size: BASE_HEX_SIZE * cam.zoom,
  };
}

export function screenToWorld(cam, width, height, sx, sy) {
  return {
    x: cam.x + (sx - width / 2) / cam.zoom,
    y: cam.y + (sy - height / 2) / cam.zoom,
  };
}

export function worldToScreen(cam, width, height, wx, wy) {
  return {
    x: width / 2 + (wx - cam.x) * cam.zoom,
    y: height / 2 + (wy - cam.y) * cam.zoom,
  };
}

/** Move the view so content follows a drag of (dx, dy) screen pixels. */
export function panBy(cam, dx, dy) {
  return clampCamera({ ...cam, x: cam.x - dx / cam.zoom, y: cam.y - dy / cam.zoom });
}

/**
 * Multiply zoom by `factor`, keeping the world point under screen
 * position (sx, sy) fixed (cursor- or pinch-anchored zoom).
 */
export function zoomAt(cam, factor, sx, sy, width, height) {
  if (!(factor > 0) || !Number.isFinite(factor)) return cam;
  const anchor = screenToWorld(cam, width, height, sx, sy);
  const zoom = Math.min(cam.maxZoom, Math.max(cam.minZoom, cam.zoom * factor));
  // Solve for the centre that puts `anchor` back under (sx, sy) at the new zoom.
  const x = anchor.x - (sx - width / 2) / zoom;
  const y = anchor.y - (sy - height / 2) / zoom;
  return clampCamera({ ...cam, zoom, x, y });
}

/** Centre the camera on a world point (follow-ready positioning). */
export function centerOn(cam, wx, wy) {
  return clampCamera({ ...cam, x: wx, y: wy });
}

/** Centre the camera on a hex. */
export function centerOnHex(cam, h) {
  const p = hexToPixel(h, BASE_HEX_SIZE);
  return centerOn(cam, p.x, p.y);
}

/**
 * World-space bounds of a hexagon-shaped grid of `radius` around (0,0),
 * suitable for `camera.bounds`. The camera centre may reach the outermost
 * hex centres, so the edge of the map can be brought to mid-screen but the
 * map can never be lost entirely.
 */
export function gridWorldBounds(radius) {
  const { width } = hexDimensions(BASE_HEX_SIZE);
  return {
    minX: -width * radius,
    maxX: width * radius,
    minY: -1.5 * BASE_HEX_SIZE * radius,
    maxY: 1.5 * BASE_HEX_SIZE * radius,
  };
}

/**
 * The first screen should give each visible neighbour a generous touch target.
 * A phone in portrait can spare more height than a monitor or a phone on its side.
 */
export function initialZoom(width, height, { hexesAcross = height > width * 1.25 ? 8 : 9.5, minZoom = MIN_ZOOM, maxZoom = 2.5 } = {}) {
  const { width: hexW } = hexDimensions(BASE_HEX_SIZE);
  const zoom = Math.min(width, height) / (hexW * hexesAcross);
  return Math.min(maxZoom, Math.max(minZoom, zoom));
}

/** Fit the whole clearing in the part of the map left by the controls.
 * Allow for a second ring of glass, and the chimes above the pillars.
 * On Recentre the listener can keep a zoom of their own. */
export function wonderCamera(tilt, cam, width, height, { at, country, free, heightAt, fit = true }) {
  const glass = country === 'ashlands';
  const chimes = country === 'barrowdowns';
  const wide = free.right - free.left;
  const high = free.bottom - free.top;
  const limit = initialZoom(width, height, { hexesAcross: glass ? 6.6 : 4.9, maxZoom: glass ? 1.82 : 2.12 });
  const across = wide / (glass ? 5.25 : 3.5);
  const down = high / (glass ? (tilt ? 4.15 : 4.6) : 3.15);
  const zoom = fit ? Math.min(limit, Math.max(0.72, Math.min(across, down) / hexDimensions(BASE_HEX_SIZE).width)) : cam.zoom;
  const x = (free.right + free.left) / 2;
  const y = (free.bottom + free.top) / 2 + (chimes ? 0.71 : 0.12) * BASE_HEX_SIZE * zoom;
  if (tilt) return tilt.centerHexAt({ ...cam, zoom }, width, height, heightAt, at, x, y);
  return panBy(centerOnHex({ ...cam, zoom }, at), x - width / 2, y - height / 2);
}

// ---------------------------------------------------------------- inside a cave or a ruin
//
// Out on the land the wanderer is put in the middle of the screen. Inside, the place is a small thing in the dark
// and the HUD stands round it, so the picture is composed: the part of the screen the HUD leaves (`insideFree`) is
// filled with the place (`insideZoom`, `insideSquash`), and the wanderer is put where the known ground and the way
// ahead sit in the middle of it (`insideCamera`). On a place that fits, the camera hardly moves at all; on one that
// does not, it leans the way there is to go. All of it is pure: main.js measures the HUD, and tools/browser/
// cave-walk.mjs works out the same picture from the same numbers.

/**
 * How many hexes across the free part of the screen (a tall space takes fewer and larger ones, so the place fills its
 * height too), and how many rows of them up it, the place is drawn at.
 */
export const INSIDE_FIT = Object.freeze({ across: 6.6, acrossTall: 5.4, rows: 10.5, minHex: 46, maxHex: 132 });
/** How flat the floor is seen (render/tiltView.js TILT_SQUASH is the land's): low in a wide space, steeper in a tall one, which it then fills. */
export const INSIDE_SQUASH = Object.freeze({ wide: 0.52, tall: 0.74 });

/**
 * The part of the screen the HUD leaves inside, from its boxes (canvas px, each `{ left, top, right, bottom }`
 * or null): `info` (the status panel), `pack` (Pack and Log), `zoom` (the view controls), `bar` (the Wake bar)
 * and `stack` (everything at the foot, the place card too).
 * `free`: what the picture is composed in. `safe`: the same, clear of every box (the way out's badge keeps to
 * it). `foot`: the lowest the wanderer may stand, above the whole stack.
 */
export function insideFree(width, height, { info = null, pack = null, zoom = null, bar = null, stack = null } = {}) {
  // On a phone held upright the Pack and the view controls are a row along the foot; elsewhere, columns at the sides.
  const row = !!pack && !!zoom && Math.abs(pack.bottom - zoom.bottom) < 24 && pack.top > height * 0.6 && zoom.top > height * 0.6;
  const barTop = Math.min(bar?.top ?? height, stack && !bar ? stack.top : height, row ? Math.min(pack.top, zoom.top) : height);
  const left = row ? 0 : Math.max(0, pack?.right ?? 0);
  const right = row ? width : Math.min(width, zoom?.left ?? width);
  // A status panel that takes most of the width ends the picture; one in a corner only leans on it.
  const under = info ? info.bottom : 0;
  const top = info && info.right - info.left > width * 0.55 ? under : under * 0.4;
  const free = { left, top: Math.min(top, height * 0.4), right: Math.max(right, left + 40), bottom: Math.max(barTop, height * 0.4) };
  const foot = Math.max(height * 0.3, Math.min(free.bottom, stack?.top ?? free.bottom));
  return {
    free,
    foot,
    safe: { left: left + 6, top: under + 6, right: right - 6, bottom: Math.min(free.bottom, stack?.top ?? free.bottom) - 6 },
  };
}

/** How tall the free space is for its width: 0 for a wide one (a desktop, a phone on its side), 1 for a phone held upright. */
export const insideTall = (free) => Math.min(1, Math.max(0, ((free.bottom - free.top) / Math.max(1, free.right - free.left) - 0.7) / 0.6));

/** How steeply the floor is seen in the free space `free`: by its shape. */
export const insideSquash = (free) => INSIDE_SQUASH.wide + (INSIDE_SQUASH.tall - INSIDE_SQUASH.wide) * insideTall(free);

/** The zoom a place is first seen at in the free space `free`, its hexes never too small to tap. */
export function insideZoom(free, squash = insideSquash(free)) {
  const { width: hexW } = hexDimensions(BASE_HEX_SIZE);
  const byWidth = (free.right - free.left) / (INSIDE_FIT.across + (INSIDE_FIT.acrossTall - INSIDE_FIT.across) * insideTall(free));
  const byHeight = (free.bottom - free.top) / (INSIDE_FIT.rows * 0.866 * squash);
  return Math.min(INSIDE_FIT.maxHex, Math.max(INSIDE_FIT.minHex, Math.min(byWidth, byHeight))) / hexW;
}

/**
 * What the picture inside is composed on: `[{ h, w, near }]`, hexes and how much each counts
 * (`near`: to be in view if it can be; `hand`: a step away, well clear of the sides). The floor that is known,
 * the nearest the most; more where it runs on into the dark (the way ahead), more for a room still to open, most
 * for the heart; and `way`, the hexes of a walk under way or of the way out while the place comes down.
 * @param {{ layout: object, memory: object, at: {q:number,r:number}, opened?: Array<{ chamber: number }>, way?: Array<{q:number,r:number}>, distance: Function, neighbors: Function }} scene
 */
export function insideInterest({ layout, memory, at, opened = [], way = [], distance, neighbors }) {
  const out = [{ h: at, w: 1.5, near: true }];
  for (const h of layout.floor) {
    if (!memory.isKnown(h)) continue;
    const d = distance(at, h);
    let w = 1 / (1 + (d / 3) ** 2);
    if (neighbors(h).some((n) => layout.has(n) && !memory.isKnown(n))) w *= 2.5;
    out.push({ h, w, near: d <= 3, hand: d <= 1 });
  }
  for (const c of layout.chambers) {
    if (!memory.isKnown(c.at) || opened.some((o) => o.chamber === c.index) || !layout.isWalkable(c.at)) continue;
    out.push({ h: c.at, w: c.heart ? 3 : 1.5 });
  }
  way.forEach((h, i) => out.push({ h, w: i === way.length - 1 ? 4 : 1.5, near: true }));
  return out;
}

/**
 * Along one axis, where the wanderer is put (px): with the middle of what matters (`mean`, from the wanderer) in
 * the middle of the free space `lo`…`hi`; but never so that much of the space is empty that the place (`from`…`to`,
 * from the wanderer) could fill, nor much of the place out of a space that could hold it; with what is close at
 * hand (`near`: `[from, to]`) all in view, if it fits, and what is a step away (`hand`) first of all; and the wanderer always `inset` clear of the edges (the far
 * one is `end`).
 */
export function insideAxis({ lo, hi, end = hi, mean, from, to, near = null, hand = null, inset }) {
  const a = hi - to;
  const b = lo - from;
  const slack = (hi - lo) * 0.14;
  let p = Math.min(Math.max(a, b) + slack, Math.max(Math.min(a, b) - slack, (lo + hi) / 2 - mean));
  for (const n of [near, hand]) if (n && n[1] - n[0] <= end - lo) p = Math.min(end - n[1], Math.max(lo - n[0], p));
  const keep = Math.min(inset, (end - lo) / 2);
  p = Math.min(end - keep, Math.max(lo + keep, p));
  return p;
}

/**
 * The camera `cam` composed on the inside (its zoom, turn and squash kept).
 * @param {object | null} tilt render/tiltView.js (handed in: it is built on this module), or null for the flat view
 * @param {object} cam
 * @param {number} width
 * @param {number} height
 * @param {{ at: {q:number,r:number}, radius: number, points: Array<{ h: {q:number,r:number}, w: number }>, free: object, foot: number,
 *   heightAt: Function }} scene `radius`: the place's; `points`: insideInterest; `free`, `foot`: insideFree
 */
export function insideCamera(tilt, cam, width, height, { at, radius, points, free, foot, heightAt }) {
  const c = hexToPixel(at, BASE_HEX_SIZE);
  const on = { ...cam, x: c.x, y: c.y };
  const size = BASE_HEX_SIZE * cam.zoom;
  const view = tilt ? tilt.createTiltView(on, width, height, heightAt) : null;
  const z = heightAt(at);
  const show = (x, y) => (view ? tilt.project(view, x, y, z) : worldToScreen(on, width, height, x, y));
  const here = show(c.x, c.y);
  // The place's six corners, less its outermost ring (which is rock, and may run off the edge).
  const R = Math.max(1, radius - 0.5);
  const grown = (b, dx, dy) => (b ? { l: Math.min(b.l, dx), r: Math.max(b.r, dx), t: Math.min(b.t, dy), b: Math.max(b.b, dy) } : { l: dx, r: dx, t: dy, b: dy });
  let box = null;
  for (const [q, r] of [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]]) {
    const p = hexToPixel({ q: q * R, r: r * R }, BASE_HEX_SIZE);
    const s = show(p.x, p.y);
    const dx = s.x - here.x;
    const dy = s.y - here.y;
    box = grown(box, dx, dy);
  }
  let sum = 0;
  let mx = 0;
  let my = 0;
  let close = null;
  let by = null;
  for (const { h, w, near, hand } of points) {
    const p = hexToPixel(h, BASE_HEX_SIZE);
    const s = show(p.x, p.y);
    sum += w;
    mx += (s.x - here.x) * w;
    my += (s.y - here.y) * w;
    if (near) close = grown(close, s.x - here.x, s.y - here.y);
    if (hand) by = grown(by, s.x - here.x, s.y - here.y);
  }
  if (sum > 0) { mx /= sum; my /= sum; }
  const x = insideAxis({ lo: free.left, hi: free.right, mean: mx, from: box.l, to: box.r, near: close && [close.l - size * 0.85, close.r + size * 0.85], hand: by && [by.l - size * 1.5, by.r + size * 1.5], inset: size * 1.6 });
  // (A figure stands over its hex: more room is kept above it than under.)
  const y = insideAxis({ lo: free.top + size * 0.7, hi: free.bottom, end: foot, mean: my, from: box.t, to: box.b, near: close && [close.t - size * 0.8, close.b + size * 0.75], hand: by && [by.t - size * 0.8, by.b + size * 0.75], inset: size * 0.95 });
  if (tilt) return tilt.centerHexAt(cam, width, height, heightAt, at, x, y);
  return clampCamera({ ...on, x: on.x - (x - width / 2) / on.zoom, y: on.y - (y - height / 2) / on.zoom });
}

/** The time the camera inside takes to come round to a new picture (s). */
export const INSIDE_EASE = Object.freeze({ time: 0.55 });

/**
 * One frame of a critically damped follow along an axis: `cur` goes to `to` with speed `vel`, starting and
 * stopping softly and never past it. `dt` in seconds. Returns `{ value, vel }`.
 */
export function dampTo(cur, to, vel, dt, time = INSIDE_EASE.time) {
  const omega = 2 / time;
  const x = omega * dt;
  const k = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const change = cur - to;
  const temp = (vel + omega * change) * dt;
  return { value: to + (change + temp) * k, vel: (vel - omega * temp) * k };
}

/** Arriving inside: how much wider the place is first seen, and how long the camera takes to settle (ms). */
export const ARRIVE = Object.freeze({ wide: 0.6, ms: 1150 });

/** The camera `ms` into an arrival that ends at `to`: from a wide view of the dark about the wanderer's light, in to them. */
export function arriveCamera(from, to, ms, total = ARRIVE.ms) {
  const t = Math.min(1, Math.max(0, ms / total));
  const k = 1 - (1 - t) ** 3;
  const zoom = from.zoom * (to.zoom / from.zoom) ** k;
  // The centre moves in step with the zoom, so the view closes on one point and does not drift across it.
  const s = from.zoom === to.zoom ? k : (1 / from.zoom - 1 / zoom) / (1 / from.zoom - 1 / to.zoom);
  return { ...to, zoom, x: from.x + (to.x - from.x) * s, y: from.y + (to.y - from.y) * s };
}
