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
import { hexToScreen } from './gridView.js';
import { FOG } from '../world/mapMemory.js';

/** Below this hex size clouds are skipped (they would be noise). */
export const FOG_EDGE_MIN_SIZE = 6;

const SPRITE_PX = 128;
const SPRITE_VARIANTS = 4;
/** Mist tint: cool grey-green, a little lighter than the dark background. */
const MIST = [108, 124, 120];
/** A bank is shaded as a body lit from the upper left: this pale where the light falls, this dark underneath. */
const MIST_LIT = [206, 216, 204];
const MIST_SHADE = [24, 32, 42];
const SHADING = Object.freeze({ lit: 0.3, shade: 0.42 });

/**
 * Unknown hexes next to known ones (`edge`, with the summed direction
 * toward their known neighbours) and unknown hexes next to those (`outer`).
 * Work is driven from the known cells, so a mostly unexplored screen (the
 * usual case when zoomed out) stays cheap. Pure; unit tested.
 * @param {Array<{q:number,r:number}>} cells candidate hexes (on screen)
 * @param {(h: {q:number,r:number}) => number} stateAt FOG state
 */
export function fogFrontier(cells, stateAt) {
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
      if (!onScreen.has(id)) continue;
      let e = edgeByKey.get(id);
      if (!e) {
        if (stateAt({ q, r }) !== FOG.UNKNOWN) continue;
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
      if (!onScreen.has(id) || edgeByKey.has(id) || outerKeys.has(id)) continue;
      if (stateAt({ q, r }) !== FOG.UNKNOWN) continue;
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

let sprites; // undefined: not built yet; null: no canvas API (Node tests)

function makeCanvas(px) {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(px, px);
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = px;
    c.height = px;
    return c;
  }
  return null;
}

/** A few cloud sprites: clusters of soft radial blobs. */
function cloudSprites() {
  if (sprites !== undefined) return sprites;
  sprites = [];
  for (let v = 0; v < SPRITE_VARIANTS; v++) {
    const canvas = makeCanvas(SPRITE_PX);
    if (!canvas) { sprites = null; return sprites; }
    const g = canvas.getContext('2d');
    const c = SPRITE_PX / 2;
    const blobs = 6;
    const lobes = [];
    for (let i = 0; i < blobs; i++) {
      // Blobs cluster near the centre; outer ones are smaller.
      const a = hashCoords(v, i, 1) * Math.PI * 2;
      const dist = (i === 0 ? 0 : 0.1 + hashCoords(v, i, 2) * 0.16) * SPRITE_PX;
      const x = c + Math.cos(a) * dist;
      const y = c + Math.sin(a) * dist * 0.75; // a little flatter than tall
      const rad = SPRITE_PX * (i === 0 ? 0.42 : 0.22 + hashCoords(v, i, 3) * 0.1);
      const alpha = i === 0 ? 0.42 : 0.24 + hashCoords(v, i, 4) * 0.14;
      const grad = g.createRadialGradient(x, y, 0, x, y, rad);
      grad.addColorStop(0, `rgba(${MIST[0]},${MIST[1]},${MIST[2]},${alpha})`);
      grad.addColorStop(0.4, `rgba(${MIST[0]},${MIST[1]},${MIST[2]},${alpha * 0.7})`);
      grad.addColorStop(1, `rgba(${MIST[0]},${MIST[1]},${MIST[2]},0)`);
      g.fillStyle = grad;
      g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
      lobes.push({ x, y, rad });
    }
    // Shading, only where there is cloud: each lobe pale on its upper left and dark on its underside.
    g.globalCompositeOperation = 'source-atop';
    const soft = (x, y, rad, [r, gr, b], alpha) => {
      const grad = g.createRadialGradient(x, y, 0, x, y, rad);
      grad.addColorStop(0, `rgba(${r},${gr},${b},${alpha})`);
      grad.addColorStop(1, `rgba(${r},${gr},${b},0)`);
      g.fillStyle = grad;
      g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    };
    for (const { x, y, rad } of lobes) soft(x + rad * 0.22, y + rad * 0.5, rad * 0.85, MIST_SHADE, SHADING.shade);
    for (const { x, y, rad } of lobes) soft(x - rad * 0.28, y - rad * 0.38, rad * 0.7, MIST_LIT, SHADING.lit);
    g.globalCompositeOperation = 'source-over';
    sprites.push(canvas);
  }
  return sprites;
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
 */
export function drawFogOverSites(ctx, view, sites, foot) {
  const s = view.size;
  const art = cloudSprites();
  if (!art || s < FOG_EDGE_MIN_SIZE) return;
  const prevAlpha = ctx.globalAlpha;
  for (const { at: h } of sites) {
    const c = foot(h);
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
 */
export function drawFogEdge(ctx, view, cells, stateAt) {
  const s = view.size;
  if (s < FOG_EDGE_MIN_SIZE) return;
  const art = cloudSprites();
  if (!art) return;
  const { edge, outer } = fogFrontier(cells, stateAt);
  const sqrt3 = Math.sqrt(3);
  const prevAlpha = ctx.globalAlpha;

  const stamp = (x, y, radius, alpha, q, r, salt) => {
    const sprite = art[Math.floor(hashCoords(q, r, salt) * art.length)];
    ctx.globalAlpha = alpha;
    ctx.drawImage(sprite, x - radius, y - radius, radius * 2, radius * 2);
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
    let vx = sqrt3 * (dq + dr / 2);
    let vy = 1.5 * dr;
    const len = Math.hypot(vx, vy);
    if (len > 1e-9) { vx /= len; vy /= len; } else { vx = 0; vy = 0; }
    const j = (k) => (hashCoords(h.q, h.r, k) - 0.5) * s * 0.35;
    // Main bank: pushed toward the mapped side so it spills over the edge.
    const push = s * (0.35 + Math.min(known, 3) * 0.05);
    stamp(c.x + vx * push + j(41), c.y + vy * push + j(42), s * (1.35 + hashCoords(h.q, h.r, 43) * 0.35), 0.62, h.q, h.r, 44);
    // A second, looser puff behind it.
    stamp(c.x - vx * s * 0.3 + j(45), c.y - vy * s * 0.3 + j(46), s * (1.5 + hashCoords(h.q, h.r, 47) * 0.3), BEHIND_ALPHA, h.q, h.r, 48);
  }

  ctx.globalAlpha = prevAlpha;
}
