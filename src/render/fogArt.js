/**
 * Soft fog edge: banks of cloud along the boundary between mapped and
 * unknown hexes, so the explored area fades into mist instead of ending in
 * hard hexagon edges.
 *
 * Cloud puffs are stamped from a few pre-rendered sprites (built once on an
 * offscreen canvas), placed over unknown hexes that border known ones, and
 * nudged toward the known side so they spill about half a hex over it. A
 * fainter second ring gives depth. Each bank is shaded as a body of cloud,
 * pale where the light falls on it and dark underneath. Every puff's offset, size and sprite
 * come from coordinate hashes, so the clouds are stable while panning;
 * nothing animates (rendering stays on demand).
 *
 * Only *which hexes are known* decides where clouds go, so they reveal
 * nothing about hidden terrain.
 */
import { DIRECTIONS } from '../world/hex.js';
import { hashCoords } from '../core/hash.js';
import { COUNTRY_LOOKS } from './countryLook.js';
import { hexToScreen } from './gridView.js';
import { FOG } from '../world/mapMemory.js';

/** Below this hex size clouds are skipped (they would be noise). */
export const FOG_EDGE_MIN_SIZE = 6;

const SPRITE_PX = 128;
const SPRITE_VARIANTS = 4;
/** Mist tint: cool grey-green, a little lighter than the dark background. */
const MIST = [92, 120, 125];
/** A bank is shaded as a body lit from the upper left: this pale where the light falls, this dark underneath. */
const MIST_LIT = [213, 216, 204];
const MIST_SHADE = [19, 43, 51];
const SHADING = Object.freeze({ lit: 0.23, shade: 0.26 });
/** How far the fog takes the colour of its country's own mist (countryLook.js `light.mist`), and what the night leaves of it. */
const COUNTRY_TINT = 0.62;
const NIGHT_FOG = [0.46, 0.53, 0.68];
/** Where the land itself is dark, its fog is a little darker, or it would glow. */
const FOG_DIM = Object.freeze({ ashlands: 0.74, gloamwood: 0.86 });
/** Night comes into the fog in this many steps: a set of sprites each. */
const NIGHT_STEPS = 4;
/** Sets of tinted sprites kept (the ones last used). */
const SETS_KEPT = 4;

/**
 * Unknown hexes next to known ones (`edge`, with the summed direction
 * toward their known neighbours) and unknown hexes next to those (`outer`).
 * Work is driven from the known cells, so a mostly unexplored screen (the
 * usual case when zoomed out) stays cheap. Pure; unit tested.
 * @param {Array<{q:number,r:number}>} cells candidate hexes (on screen)
 * @param {(h: {q:number,r:number}) => number} stateAt FOG state
 * @param {((h: {q:number,r:number}) => boolean) | null} [has] what is on the map: past its edge is as unknown as the rest, so the banks go on round it
 */
export function fogFrontier(cells, stateAt, has = null) {
  const key = (q, r) => q * 65536 + r;
  const onScreen = new Set();
  const known = [];
  for (const h of cells) {
    onScreen.add(key(h.q, h.r));
    if (stateAt(h) !== FOG.UNKNOWN) known.push(h);
  }
  /** @type {Map<number, { hex: {q:number,r:number}, dq: number, dr: number, known: number }>} */
  const edgeByKey = new Map();
  for (const k of known) {
    for (const d of DIRECTIONS) {
      const q = k.q + d.q;
      const r = k.r + d.r;
      const id = key(q, r);
      const off = !onScreen.has(id);
      if (off && (!has || has({ q, r }))) continue;
      let e = edgeByKey.get(id);
      if (!e) {
        if (!off && stateAt({ q, r }) !== FOG.UNKNOWN) continue;
        e = { hex: { q, r }, dq: 0, dr: 0, known: 0 };
        edgeByKey.set(id, e);
      }
      // Direction from the unknown hex back toward this known neighbour.
      e.dq -= d.q;
      e.dr -= d.r;
      e.known++;
    }
  }
  const edge = [...edgeByKey.values()];
  const outerKeys = new Set();
  const outer = [];
  for (const e of edge) {
    for (const d of DIRECTIONS) {
      const q = e.hex.q + d.q;
      const r = e.hex.r + d.r;
      const id = key(q, r);
      if (edgeByKey.has(id) || outerKeys.has(id)) continue;
      if (onScreen.has(id) ? stateAt({ q, r }) !== FOG.UNKNOWN : !has || has({ q, r })) continue;
      outerKeys.add(id);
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

/** Sprites by their tint, the last used at the end; null: no canvas API (Node tests). */
let sprites = new Map();

function makeCanvas(px) {
  // A plain canvas where there is a page: every browser draws one onto another the same way.
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = px;
    c.height = px;
    return c;
  }
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(px, px);
  return null;
}

/**
 * One cloud sprite's pixels (RGBA, not premultiplied, `px` square): a cluster of soft round blobs,
 * each pale on its upper left and dark on its underside.
 *
 * Worked out pixel by pixel, not painted with the canvas's radial gradients and `source-atop`:
 * Firefox on Android drew those as solid white squares (2026-12-13), and this way every browser
 * gets the same clouds. The sums are the ones the canvas did: blobs laid over one another, then
 * the shade and the light laid over the cloud's colour only where there is cloud. Pure; unit tested.
 * @param {number} v which sprite (0 … SPRITE_VARIANTS − 1)
 * @param {number} [px]
 * @param {number[][]} [tones] its colours (`fogTones`)
 * @returns {Uint8ClampedArray}
 */
export function cloudPixels(v, px = SPRITE_PX, [mist, litTone, shadeTone] = [MIST, MIST_LIT, MIST_SHADE]) {
  const shape = cloudShape(v, px);
  const out = new Uint8ClampedArray(shape.length);
  for (let o = 0; o < out.length; o += 4) {
    const alpha = shape[o + 3];
    if (alpha <= 0) continue;
    for (let i = 0; i < 3; i++) out[o + i] = mist[i] * shape[o] + litTone[i] * shape[o + 1] + shadeTone[i] * shape[o + 2];
    out[o + 3] = alpha * 255;
  }
  return out;
}

const shapes = new Map();
/**
 * A cloud sprite before it has its colours: for each pixel, how much there is in it of the mist's, the lit and the
 * shaded tone, and how thick it is. This is the slow part, and the same in every country, so it is worked out once.
 */
function cloudShape(v, px) {
  const key = `${v}|${px}`;
  if (shapes.has(key)) return shapes.get(key);
  const c = px / 2;
  const blobs = 6;
  const lobes = [];
  for (let i = 0; i < blobs; i++) {
    // Blobs cluster near the centre; outer ones are smaller.
    const a = hashCoords(v, i, 1) * Math.PI * 2;
    const dist = (i === 0 ? 0 : 0.1 + hashCoords(v, i, 2) * 0.16) * px;
    lobes.push({
      x: c + Math.cos(a) * dist,
      y: c + Math.sin(a) * dist * 0.75, // a little flatter than tall
      rad: px * (i === 0 ? 0.42 : 0.22 + hashCoords(v, i, 3) * 0.1),
      alpha: i === 0 ? 0.42 : 0.24 + hashCoords(v, i, 4) * 0.14,
    });
  }
  // A blob: full at its middle, 0.7 of that at 0.4 of its radius, nothing at its rim.
  const blob = (t) => (t >= 1 ? 0 : t <= 0.4 ? 1 - 0.3 * (t / 0.4) : 0.7 * (1 - (t - 0.4) / 0.6));
  const out = new Float64Array(px * px * 4);
  for (let y = 0; y < px; y++) {
    for (let x = 0; x < px; x++) {
      // (A pixel's middle, as the canvas samples it.)
      const X = x + 0.5;
      const Y = y + 0.5;
      let clear = 1;
      for (const l of lobes) clear *= 1 - l.alpha * blob(Math.hypot(X - l.x, Y - l.y) / l.rad);
      const alpha = 1 - clear;
      if (alpha <= 0) continue;
      let body = 1; let lit = 0; let shade = 0;
      const wash = (cx, cy, rad, strength) => {
        const k = strength * Math.max(0, 1 - Math.hypot(X - cx, Y - cy) / rad);
        body *= 1 - k; lit *= 1 - k; shade *= 1 - k;
        return k;
      };
      for (const l of lobes) { const k = wash(l.x + l.rad * 0.22, l.y + l.rad * 0.5, l.rad * 0.85, SHADING.shade); shade += k; }
      for (const l of lobes) { const k = wash(l.x - l.rad * 0.28, l.y - l.rad * 0.38, l.rad * 0.7, SHADING.lit); lit += k; }
      const o = (y * px + x) * 4;
      out[o] = body; out[o + 1] = lit; out[o + 2] = shade; out[o + 3] = alpha;
    }
  }
  shapes.set(key, out);
  return out;
}

/**
 * The cloud sprites (`cloudPixels`) in a country's colours, built once for each country and hour as they come up.
 * @param {{ country?: string | null, night?: number } | null} [air]
 */
function cloudSprites(air = null) {
  if (!sprites) return null;
  const night = Math.round((air?.night ?? 0) * NIGHT_STEPS) / NIGHT_STEPS;
  const key = `${air?.country ?? ''}|${night}`;
  let set = sprites.get(key);
  if (set) sprites.delete(key);
  else {
    set = [];
    const tones = fogTones(COUNTRY_LOOKS[air?.country]?.light.mist ?? null, night, FOG_DIM[air?.country] ?? 1);
    for (let v = 0; v < SPRITE_VARIANTS; v++) {
      const canvas = makeCanvas(SPRITE_PX);
      const g = canvas?.getContext('2d');
      if (!g || typeof ImageData === 'undefined') { sprites = null; return null; }
      g.putImageData(new ImageData(cloudPixels(v, SPRITE_PX, tones), SPRITE_PX, SPRITE_PX), 0, 0);
      set.push(canvas);
    }
  }
  sprites.set(key, set);
  if (sprites.size > SETS_KEPT) sprites.delete(sprites.keys().next().value);
  return set;
}

/** How thick the fog lies: the banks a hex behind the edge, and the looser puff behind each edge bank (0…1). */
const DEEP_ALPHA = 0.5;
const BEHIND_ALPHA = 0.58;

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
  const art = cloudSprites(air);
  if (!art) return;
  const prevAlpha = ctx.globalAlpha;
  for (const { at: h } of sites) {
    const c = foot(h);
    // Something on the horizon (a landmark) stands out of the fog; the banks lie wide about its foot.
    if (c.tall) {
      for (const [i, [up, side, wide, alpha]] of [[0.05, 0, 1.9, 0.9], [0.3, -0.9, 1.3, 0.75], [0.3, 0.9, 1.3, 0.75], [0.75, 0.1, 1.2, 0.42]].entries()) {
        const r = s * wide;
        ctx.globalAlpha = alpha;
        ctx.drawImage(art[Math.floor(hashCoords(h.q, h.r, 71 + i) * art.length)], c.x + s * side - r, c.y - s * up - r, r * 2, r * 2);
      }
      continue;
    }
    const j = (k) => (hashCoords(h.q, h.r, k) - 0.5) * s * 0.3;
    // [how far up the model, how wide, how thick]
    for (const [i, [up, wide, alpha]] of [[0.02, 1.25, 0.9], [0.24, 1.1, 0.78], [0.5, 0.95, 0.5]].entries()) {
      const r = s * wide;
      ctx.globalAlpha = alpha;
      ctx.drawImage(art[Math.floor(hashCoords(h.q, h.r, 61 + i) * art.length)], c.x + j(64 + i) - r, c.y - s * up + j(67 + i) * 0.4 - r, r * 2, r * 2);
    }
  }
  ctx.globalAlpha = prevAlpha;
}

/**
 * Draw the cloud edge for the on-screen cells.
 * @param {CanvasRenderingContext2D} ctx
 * @param {import('./gridView.js').GridView} view
 * @param {Array<{q:number,r:number}>} cells
 * @param {(h: {q:number,r:number}) => number} stateAt
 * @param {{ has?: ((h: {q:number,r:number}) => boolean) | null, country?: string | null, night?: number }} [air] what is on the
 *   map (fogFrontier), whose fog it is (the country the wanderer stands in), and how far into the night
 */
export function drawFogEdge(ctx, view, cells, stateAt, air = {}) {
  const s = view.size;
  if (s < FOG_EDGE_MIN_SIZE) return;
  const art = cloudSprites(air);
  if (!art) return;
  const { edge, outer } = fogFrontier(cells, stateAt, air.has ?? null);
  const sqrt3 = Math.sqrt(3);
  const prevAlpha = ctx.globalAlpha;

  const stamp = (x, y, radius, alpha, q, r, salt) => {
    const sprite = art[Math.floor(hashCoords(q, r, salt) * art.length)];
    ctx.globalAlpha = alpha;
    const rx = view.kind === 'tilt' ? radius * 1.35 : radius;
    ctx.drawImage(sprite, x - rx, y - radius, rx * 2, radius * 2);
  };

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
    // Main bank: pushed toward the mapped side so it spills over the edge.
    const push = s * (0.38 + Math.min(known, 3) * 0.05);
    // The near edge is raised above the unknown ground in the tilted view.
    if (view.kind === 'tilt' && vy < 0) vy *= 1.65;
    stamp(c.x + vx * push + j(41), c.y + vy * push + j(42), s * (1.35 + hashCoords(h.q, h.r, 43) * 0.35), 0.62, h.q, h.r, 44);
    // A second, looser puff behind it.
    stamp(c.x - vx * s * 0.3 + j(45), c.y - vy * s * 0.3 + j(46), s * (1.5 + hashCoords(h.q, h.r, 47) * 0.3), BEHIND_ALPHA, h.q, h.r, 48);
  }

  ctx.globalAlpha = prevAlpha;
}
