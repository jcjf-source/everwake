/**
 * Soft fog edge: banks of cloud along the boundary between mapped and
 * unknown hexes, so the explored area fades into mist instead of ending in
 * hard hexagon edges.
 *
 * Cloud puffs are painted directly over unknown hexes that border known ones,
 * nudged toward the known side so they spill about half a hex over it. A
 * fainter second ring gives depth. Each bank fades from a pale centre to
 * a shaded, transparent rim. Coordinate hashes determine the position, size
 * and shape of each bank, so the clouds stay put as the camera moves.
 * Rendering stays on demand.
 *
 * Only *which hexes are known* decides where clouds go, so they reveal
 * nothing about hidden terrain.
 */
import { drawSoftDisc, softGradient } from './softDisc.js';
import { DIRECTIONS, inHexGrid } from '../world/hex.js';
import { SHATTERED_COAST } from '../data/reach.js';
import { hashCoords } from '../core/hash.js';
import { COUNTRY_LOOKS } from './countryLook.js';
import { hexToScreen } from './gridView.js';
import { FOG } from '../world/mapMemory.js';

/** Below this hex size clouds are skipped (they would be noise). */
export const FOG_EDGE_MIN_SIZE = 6;

/** Mist tint: cool grey-green, a little lighter than the dark background. */
const MIST = [92, 120, 125];
/** A bank is shaded as a body lit from the upper left: this pale where the light falls, this dark underneath. */
const MIST_LIT = [213, 216, 204];
const MIST_SHADE = [19, 43, 51];
/** How far the fog takes the colour of its country's own mist (countryLook.js `light.mist`), and what the night leaves of it. */
const COUNTRY_TINT = 0.62;
const NIGHT_FOG = [0.46, 0.53, 0.68];
/** Where the land itself is dark, its fog is a little darker, or it would glow. */
const FOG_DIM = Object.freeze({ ashlands: 0.74, gloamwood: 0.86 });
/** Night comes into the fog in this many steps: a set of gradients each. */
const NIGHT_STEPS = 4;

/**
 * Unknown hexes next to known ones (`edge`, with the summed direction
 * toward their known neighbours) and unknown hexes next to those (`outer`).
 * Work is driven from the known cells, so a mostly unexplored screen (the
 * usual case when zoomed out) stays cheap. Pure; unit tested.
 * @param {Array<{q:number,r:number}>} cells candidate hexes (on screen)
 * @param {(h: {q:number,r:number}) => number} stateAt FOG state
 * @param {((h: {q:number,r:number}) => boolean) | null} [has] what is on the map: past its edge is as unknown as the rest, so the banks go on round it
 * @param {Array<{q:number,r:number}> | null} [known] the known subset of cells in drawing order, if already collected
 */
export function fogFrontier(cells, stateAt, has = null, known = null) {
  const edge = [];
  const outer = [];
  if (!cells.length) return { edge, outer };
  known ??= cells.filter((h) => stateAt(h) !== FOG.UNKNOWN);
  if (!known.length) return { edge, outer };

  // A compact rectangle about the view, with two extra rows and columns on
  // each side for the banks beyond the map. Zero is off screen, -1 unknown,
  // -2 known or already in the outer ring. Positive entries index the edge.
  let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
  for (const h of cells) {
    left = Math.min(left, h.q); right = Math.max(right, h.q);
    top = Math.min(top, h.r); bottom = Math.max(bottom, h.r);
  }
  const stride = right - left + 5;
  const size = stride * (bottom - top + 5);
  const origin = (2 - top) * stride + 2 - left;
  const index = (q, r) => origin + r * stride + q;
  // Keep a sparse input (e.g. two distant islands) cheap too.
  const band = size <= 65536 ? new Int32Array(size) : Object.create(null);
  for (const h of cells) band[index(h.q, h.r)] = -1;
  for (const h of known) band[index(h.q, h.r)] = -2;
  const offsets = DIRECTIONS.map((d) => d.r * stride + d.q);
  for (const k of known) {
    const pos = index(k.q, k.r);
    for (let i = 0; i < offsets.length; i++) {
      const id = pos + offsets[i];
      const state = band[id];
      if (state === -2) continue;
      const d = DIRECTIONS[i];
      const q = k.q + d.q;
      const r = k.r + d.r;
      if (!state && (!has || has({ q, r }))) continue;
      let e;
      if (state > 0) e = edge[state - 1];
      else {
        e = { hex: { q, r }, dq: 0, dr: 0, known: 0 };
        band[id] = edge.push(e);
      }
      // Direction from the unknown hex back toward this known neighbour.
      e.dq -= d.q;
      e.dr -= d.r;
      e.known++;
    }
  }
  for (const e of edge) {
    for (const d of DIRECTIONS) {
      const q = e.hex.q + d.q;
      const r = e.hex.r + d.r;
      const id = index(q, r);
      const state = band[id];
      if (state === -2 || state > 0 || (!state && (!has || has({ q, r })))) continue;
      band[id] = -2;
      outer.push({ q, r });
    }
  }
  return { edge, outer };
}

/**
 * How many rings each unknown hex lies from the nearest known one, out to
 * `maxRings` (1 = touching a known hex). Unknown hexes further out are left
 * out. Only on-screen cells are walked, and only which hexes are known
 * matters, so this reveals nothing hidden. Pure; unit tested.
 * @param {Array<{q:number,r:number}>} cells candidate hexes (on screen)
 * @param {(h: {q:number,r:number}) => number} stateAt FOG state
 * @param {number} maxRings
 * @returns {Map<number, number>} keyed by fogKey(q, r)
 */
export function fogRings(cells, stateAt, maxRings) {
  const onScreen = new Set();
  let frontier = [];
  for (const h of cells) {
    onScreen.add(fogKey(h.q, h.r));
    if (stateAt(h) !== FOG.UNKNOWN) frontier.push(h);
  }
  const seen = new Set(frontier.map((h) => fogKey(h.q, h.r)));
  const rings = new Map();
  for (let ring = 1; ring <= maxRings && frontier.length; ring++) {
    const next = [];
    for (const h of frontier) {
      for (const d of DIRECTIONS) {
        const q = h.q + d.q;
        const r = h.r + d.r;
        const id = fogKey(q, r);
        if (seen.has(id) || !onScreen.has(id)) continue;
        seen.add(id);
        rings.set(id, ring);
        next.push({ q, r });
      }
    }
    frontier = next;
  }
  return rings;
}

/** Map key for a hex, as fogRings uses. */
export function fogKey(q, r) {
  return q * 65536 + r;
}

/**
 * The fog's three colours in a country, `night` far into the night (0…1): the mist's, where the light falls and
 * underneath. As thick and as pale as ever, so it hides as much; only its hue is the country's. Pure; unit tested.
 * (`dim`: FOG_DIM.)
 * @param {number[] | null} mist the country's mist [r, g, b] (countryLook.js), or null for the plain fog
 */
export function fogTones(mist, night = 0, dim = 1) {
  const luma = ([r, g, b]) => 0.3 * r + 0.56 * g + 0.14 * b;
  return [MIST, MIST_LIT, MIST_SHADE].map((c) => {
    const k = mist ? luma(c) / Math.max(1, luma(mist)) : 0;
    return c.map((v, i) => Math.min(235, v + (mist ? (mist[i] * k - v) * COUNTRY_TINT : 0)) * dim * (1 + (NIGHT_FOG[i] - 1) * night));
  });
}

/**
 * Four soft profiles fitted to the old cloud silhouettes. Each is drawn
 * straight onto the map as a round wash. Even the pixel-built sprites could
 * acquire white rectangular borders when copied from a canvas on Android.
 * Offsets and radii are fractions of the bank's half width and height.
 */
const CLOUDS = [
  { x:  0.09, y: -0.02, radius: 0.86, alpha: 0.87 },
  { x: -0.09, y:  0.07, radius: 0.86, alpha: 0.88 },
  { x:  0.02, y: -0.03, radius: 0.84, alpha: 0.95 },
  { x:  0.06, y:  0.10, radius: 0.90, alpha: 0.78 },
];

/** Two stops keep even a wide frontier cheap. The rim is always clear. */
export function cloudProfile(variant, [mist, light, shade] = [MIST, MIST_LIT, MIST_SHADE]) {
  const mix = (tone, k) => mist.map((c, i) => Math.round(c + (tone[i] - c) * k));
  return { ...CLOUDS[variant], lit: mix(light, 0.21), rim: mix(shade, 0.33) };
}

/** Reuse just the gradients, in local coordinates, for each map and tint. */
const brushes = new WeakMap();

function cloudBrushes(ctx, air) {
  const country = air?.country;
  const sea = !!air?.atSea;
  const night = Math.round((air?.night ?? 0) * NIGHT_STEPS) / NIGHT_STEPS;
  const last = brushes.get(ctx);
  if (last && last.country === country && last.night === night && last.sea === sea) return last;
  const tones = sea ? fogTones([93, 59, 84], night)
    : fogTones(COUNTRY_LOOKS[country]?.light.mist ?? null, night, FOG_DIM[country] ?? 1);
  // Lay a single colour under the clouds at sea. Overlapping banks blend
  // into a sheet, hiding the straight edges of the last water tiles.
  const sheet = (tone) => {
    const base = tone.map((v) => Math.round(v * 0.39)).join(',');
    const fill = softGradient(ctx, `rgba(${base},.91)`, `rgba(${base},0)`);
    fill.addColorStop(0.34, `rgba(${base},.73)`);
    fill.addColorStop(0.76, `rgba(${base},.12)`);
    return fill;
  };
  const bank = sea ? sheet(tones[0]) : null;
  // Round the eye the mist is drawn in with the water, and has its colour (glAbyss.js).
  const drawn = sea ? sheet(fogTones([113, 36, 62], night)[0]) : null;
  const art = CLOUDS.map((_, i) => {
    const { x, y, radius, alpha, lit, rim } = cloudProfile(i, tones);
    const fill = softGradient(ctx, `rgba(${lit.join(',')},${alpha})`, `rgba(${rim.join(',')},0)`);
    return { x, y, radius, fill };
  });
  const style = { country, night, sea, art, bank, drawn };
  brushes.set(ctx, style);
  return style;
}

function drawCloud(ctx, cloud, x, y, rx, ry, alpha) {
  drawSoftDisc(ctx, cloud.fill, x + rx * cloud.x, y + ry * cloud.y, rx * cloud.radius, ry * cloud.radius, alpha);
}

/** A dense bank at the frontier and a lighter one in the next ring. */
const EDGE_ALPHA = 0.93;
const DEEP_ALPHA = 0.5;

/**
 * A site sighted from afar stands in the fog as a model (figurePlace.js SIGHTED): banks of fog lie
 * over it, thick at its foot and thinner higher up, so that only its top shows through.
 * `foot(hex)`: the screen point of the model's foot.
 * @param {Array<{ at: {q:number,r:number} }>} sites
 * @param {(h: {q:number,r:number}) => {x:number,y:number}} foot
 * @param {{ country?: string | null, night?: number } | null} [air] whose fog it is, and how far into the night
 */
export function drawFogOverSites(ctx, view, sites, foot, air = null) {
  const s = view.size;
  if (s < FOG_EDGE_MIN_SIZE || !sites.length) return;
  const { art } = cloudBrushes(ctx, air);
  for (const { at: h } of sites) {
    const c = foot(h);
    // Something on the horizon (a landmark) stands out of the fog; the banks lie wide about its foot.
    if (c.tall) {
      for (const [i, [up, side, wide, alpha]] of [[0.05, 0, 1.9, 0.9], [0.3, -0.9, 1.3, 0.75], [0.3, 0.9, 1.3, 0.75], [0.75, 0.1, 1.2, 0.42]].entries()) {
        const r = s * wide;
        const cloud = art[Math.floor(hashCoords(h.q, h.r, 71 + i) * art.length)];
        drawCloud(ctx, cloud, c.x + s * side, c.y - s * up, r, r, alpha);
      }
      continue;
    }
    const j = (k) => (hashCoords(h.q, h.r, k) - 0.5) * s * 0.3;
    // [how far up the model, how wide, how thick]
    for (const [i, [up, wide, alpha]] of [[0.02, 1.25, 0.9], [0.24, 1.1, 0.78], [0.5, 0.95, 0.5]].entries()) {
      const r = s * wide;
      const cloud = art[Math.floor(hashCoords(h.q, h.r, 61 + i) * art.length)];
      drawCloud(ctx, cloud, c.x + j(64 + i), c.y - s * up + j(67 + i) * 0.4, r, r, alpha);
    }
  }
}

/**
 * Draw the cloud edge for the on-screen cells.
 * @param {CanvasRenderingContext2D} ctx
 * @param {import('./gridView.js').GridView} view
 * @param {Array<{q:number,r:number}>} cells
 * @param {(h: {q:number,r:number}) => number} stateAt
 * @param {{ has?: ((h: {q:number,r:number}) => boolean) | null, country?: string | null, night?: number, known?: number, knownCells?: Array<{q:number,r:number}>, radius?: number, atSea?: boolean, showAbyss?: boolean, eyeTurns?: boolean }} [air] what is on the
 *   map (fogFrontier), whose fog it is (the country the wanderer stands in), and how far into the night
 */
export function drawFogEdge(ctx, view, cells, stateAt, air = {}) {
  const s = view.size;
  if (s < FOG_EDGE_MIN_SIZE) return;
  // A fully mapped view has no banks unless a cell touches the world's outer rim.
  if (air.known === 0 || (air.known === cells.length && cells.every((h) => inHexGrid(h, air.radius - 1)))) return;
  const { edge, outer } = fogFrontier(cells, stateAt, air.has, air.knownCells);
  if (!edge.length) return;
  const { art, bank, drawn } = cloudBrushes(ctx, air);
  const sqrt3 = Math.sqrt(3);

  const stamp = (x, y, radius, alpha, q, r, salt) => {
    const rx = view.kind === 'tilt' ? radius * 1.35 : radius;
    // The tilted view includes ground beyond the screen. All four cloud
    // profiles fit inside this ellipse's bounds, including their offsets.
    if (view.width && view.height && (x + rx < -2 || y + radius < -2 || x - rx > view.width + 2 || y - radius > view.height + 2)) return;
    const cloud = art[Math.floor(hashCoords(q, r, salt) * art.length)];
    drawCloud(ctx, cloud, x, y, rx, radius, alpha);
  };

  if (bank) {
    const squash = view.kind === 'tilt' ? view.squash : 1;
    const fringe = [];
    for (const { hex: h } of edge) {
      // The Reach eye is a permanent landmark rising through the fog.
      // Do not draw the moving boundary across those stones.
      if (air.showAbyss && inHexGrid(h, SHATTERED_COAST.abyssRadius)) continue;
      const { x, y } = hexToScreen(view, h);
      // Allow for the wider, offset clouds in the second pass.
      const pad = 5 * s;
      if (view.width && view.height && (x < -pad || y < -pad || x > view.width + pad || y > view.height + pad)) continue;
      const r = s * (2.56 + hashCoords(h.q, h.r, 43) * 1.72);
      const out = Math.max(Math.abs(h.q), Math.abs(h.r), Math.abs(h.q + h.r)) - SHATTERED_COAST.abyssRadius;
      const thick = air.eyeTurns ? Math.min(1, 0.1 + 0.9 * out / 11) : 1;
      if (thick < 1) drawSoftDisc(ctx, drawn, x, y, r, r * squash, 1 - thick);
      drawSoftDisc(ctx, bank, x, y, r, r * squash, thick);
      fringe.push({ x, y, h, thick });
    }
    for (const { x, y, h, thick } of fringe) {
      const shift = (k) => (hashCoords(h.q, h.r, k) - 0.5) * s * 2.64;
      stamp(x + shift(41), y + shift(42), s * (1.56 + 2*hashCoords(h.q, h.r, 33)), 0.18 * thick, h.q, h.r, 44);
    }
    return;
  }

  // Deeper fog first, so the edge banks sit on top of it.
  for (const h of outer) {
    const c = hexToScreen(view, h);
    const j = (k) => (hashCoords(h.q, h.r, k) - 0.5) * s * 0.5;
    stamp(c.x + j(31), c.y + j(32), s * (1.6 + hashCoords(h.q, h.r, 33) * 0.4), DEEP_ALPHA, h.q, h.r, 34);
  }

  for (const { hex: h, dq, dr, known } of edge) {
    const c = hexToScreen(view, h);
    // Screen direction toward the known neighbours (pointy-top axial -> pixel).
    const dx = sqrt3 * (dq + dr / 2);
    const dy = 1.5 * dr;
    let vx = view.kind === 'tilt' ? dx * view.ca - dy * view.sa : dx;
    let vy = view.kind === 'tilt' ? (dx * view.sa + dy * view.ca) * view.squash : dy;
    const len = Math.hypot(vx, vy);
    if (len > 1e-9) { vx /= len; vy /= len; } else { vx = 0; vy = 0; }
    const j = (k) => (hashCoords(h.q, h.r, k) - 0.5) * s * 0.35;
    // One broad bank covers the near edge and the mist immediately behind
    // it. Its centre leans toward known ground, a little more on the near
    // side of a tilted map where the raised slabs would show through.
    const push = s * (0.08 + Math.min(known, 3) * 0.03);
    if (view.kind === 'tilt' && vy < 0) vy *= 1.65;
    stamp(c.x + vx * push + j(41), c.y + vy * push + j(42), s * (1.64 + hashCoords(h.q, h.r, 43) * 0.29), EDGE_ALPHA, h.q, h.r, 44);
  }
}
