/**
 * Draws the main map in the tilted view (prototype, `?view=tilt`; the
 * projection is in tiltView.js). Takes the same frame as drawGrid
 * (gridRenderer.js), plus `weather` ('storm' or null). Reads state only.
 *
 * Order, back to front:
 *  1. Water, as one continuous surface below the land: each water hex is
 *     coloured by depth (shallow beside land, deep in open water), drawn
 *     small and scaled up so the colours blend, then clipped to the water.
 *     Foam lines run along every shore.
 *  2. Land and unknown ground as slabs, row by row from the far edge: the
 *     sides facing the camera, then the tops, then what stands on them
 *     (trees, rocks, peaks, grass). Within a row everything of one colour
 *     is one fill, so a frame costs a few fills per row.
 *  3. Overlays that stand up off the map, from the existing art modules:
 *     the sanctuary, resource nodes, sites, fog banks, routes, enemies and
 *     the player. They take this view like a flat one (gridView.js hands
 *     positions to the tilted projection), so they are drawn upright.
 *
 * Unknown hexes are all drawn as the same low, dark slab, so the fog still
 * hides the terrain (as in the flat view, where they are not drawn at all).
 * Colours come from terrainStyle.js, the same as the Map dialog's flat view.
 */
import { hexEquals, hexToPixel } from '../world/hex.js';
import { hexToScreen } from './gridView.js';
import { BASE_HEX_SIZE } from './camera.js';
import { TERRAIN_COLORS, SHADES, tilePaletteIndex } from './terrainStyle.js';
import { drawSanctuary } from './terrainArt.js';
import { drawRoute, drawNoWayMarker, drawPlayer } from './entityArt.js';
import { FOG, canSee } from '../world/mapMemory.js';
import { drawFogEdge } from './fogArt.js';
import { drawResourceNodes, drawGatherTargets, NODE_MIN_SIZE } from './resourceArt.js';
import { drawPois, drawSightedPois, drawInteractTargets, POI_MIN_SIZE } from './poiArt.js';
import { drawEnemies } from './enemyArt.js';
import { hashCoords } from '../core/hash.js';
import { project, hexPolygon, worldCorner, isWaterTerrain } from './tiltView.js';

/** Neighbour offsets in the order of the edge normals 0°, 60°, … 300° (edge i joins corners i and i+1). */
const EDGE_NEIGHBOURS = [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]];
/** Darkening of each side face by the direction it faces (light from the upper left). */
const FACE_SHADE = { 0: 0.5, 1: 0.6, 2: 0.44, 3: 0.68 };

const BG = [14, 20, 22];
const STORM_TINT = [26, 36, 48];
const UNKNOWN_TOP = [36, 42, 54];
const WATER_CALM = [[74, 132, 128], [58, 112, 120], [42, 88, 104], [30, 64, 82]];
const WATER_STORM = [[70, 104, 108], [56, 90, 100], [42, 74, 88], [30, 56, 72]];
const REMEMBERED_MIX = 0.58; // as the flat view's REMEMBERED_VEIL
/** Below this on-screen hex size, trees, rocks and grass are left out. */
const PROP_MIN_SIZE = 10;
const FULL_PROP_SIZE = 18;

const rgb = ([r, g, b]) => `rgb(${Math.round(r)},${Math.round(g)},${Math.round(b)})`;
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const scale = (a, k) => [Math.min(255, a[0] * k), Math.min(255, a[1] * k), Math.min(255, a[2] * k)];

/** A tile's top colour: its flat-view colour, a little brighter as a lit surface. */
function tileColour(tile) {
  const shade = SHADES[tilePaletteIndex(tile) % SHADES.length];
  return scale(TERRAIN_COLORS[tile.terrain], shade * 1.14);
}

/** Paths gathered by fill colour, filled together. */
class Batch {
  constructor() { this.paths = new Map(); }
  get(colour) {
    let p = this.paths.get(colour);
    if (!p) { p = new Path2D(); this.paths.set(colour, p); }
    return p;
  }
  fill(ctx) {
    for (const [colour, p] of this.paths) { ctx.fillStyle = colour; ctx.fill(p); }
    this.paths.clear();
  }
}

function addPoly(path, pts) {
  path.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) path.lineTo(pts[i].x, pts[i].y);
  path.closePath();
}

let lowRes = null; // offscreen canvas for the blended water colours

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {object} frame as drawGrid's, with `view` a TiltView and optional `weather`
 */
export function drawTiltGrid(ctx, frame) {
  const { width, height, view, cells, tileAt, sanctuary, ui } = frame;
  const { size } = view;
  const fog = frame.fog ?? null;
  const storm = frame.weather === 'storm';
  const tone = storm ? (c) => mix(c, STORM_TINT, 0.36) : (c) => c;
  const stateAt = fog ? fog.stateAt : () => FOG.VISIBLE;

  // Background: dark slate, lighter towards the far edge.
  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, storm ? '#10161c' : '#18221f');
  bg.addColorStop(1, '#0b1011');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  const known = [];
  const water = [];
  const slabs = [];
  for (const h of cells) {
    const st = stateAt(h);
    if (st === FOG.UNKNOWN) { slabs.push(h); continue; }
    known.push(h);
    if (isWaterTerrain(tileAt(h).terrain)) water.push(h);
    else slabs.push(h);
  }
  const has = frame.has ?? (() => true);
  const isKnownWater = (h) => has(h) && stateAt(h) !== FOG.UNKNOWN && isWaterTerrain(tileAt(h).terrain);

  drawWater(ctx, frame, { water, known, isKnownWater, stateAt, storm, has });
  drawSlabs(ctx, frame, { slabs, stateAt, tone, storm });

  // Overlays that stand up off the map.
  const showSanctuary = sanctuary && (!fog || canSee(fog, { at: sanctuary, kind: 'landmark' }));
  if (showSanctuary && isOnScreen(view, sanctuary, width, height)) drawSanctuary(ctx, view, sanctuary);
  if (frame.nodeAt && size >= NODE_MIN_SIZE) {
    drawResourceNodes(ctx, view, known.map(frame.nodeAt).filter(Boolean));
  }
  if (frame.poiAt && size >= POI_MIN_SIZE) {
    drawPois(ctx, view, known.map(frame.poiAt).filter(Boolean));
  }
  if (fog) drawFogEdge(ctx, view, cells, fog.stateAt);
  if (frame.sighted?.length && size >= POI_MIN_SIZE) {
    drawSightedPois(ctx, view, frame.sighted.filter((p) => isOnScreen(view, p.at, width, height)));
  }

  if (frame.stepRim?.length && size >= 8) {
    const rim = new Path2D();
    for (const h of frame.stepRim) addPoly(rim, hexPolygon(view, h, view.heightAt(h), 0.84));
    ctx.lineWidth = Math.max(1, size * 0.05);
    ctx.strokeStyle = 'rgba(228,220,198,0.34)';
    ctx.stroke(rim);
  }
  if (frame.gatherable) drawGatherTargets(ctx, view, frame.gatherable);
  if (frame.usable) drawInteractTargets(ctx, view, frame.usable);

  if (ui.hovered && !(ui.selected && hexEquals(ui.hovered, ui.selected))) {
    outlineTop(ctx, view, ui.hovered, 'rgba(228,220,198,0.12)', 'rgba(228,220,198,0.5)', Math.max(1, size * 0.05));
  }
  if (ui.selected) {
    outlineTop(ctx, view, ui.selected, 'rgba(194,163,90,0.24)', 'rgba(214,183,110,0.95)', Math.max(1.5, size * 0.09));
  }
  if (frame.player && isOnScreen(view, frame.player, width, height)) {
    outlineTop(ctx, view, frame.player, 'rgba(236,214,160,0.16)', 'rgba(236,214,160,0.6)', Math.max(1, size * 0.06));
  }

  if (frame.route && frame.player) drawRoute(ctx, view, frame.player, frame.route.path, frame.route.mode);
  if (frame.noWay) drawNoWayMarker(ctx, view, frame.noWay);
  if (frame.enemies) drawEnemies(ctx, view, frame.enemies.filter((e) => isOnScreen(view, e.position, width, height)));
  if (frame.player && isOnScreen(view, frame.player, width, height)) drawPlayer(ctx, view, frame.player);

  if (ui.showCoords && size >= 15) {
    ctx.font = `${Math.min(14, size * 0.36)}px system-ui, -apple-system, "Segoe UI", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(10,14,12,0.75)';
    ctx.fillStyle = 'rgba(236,230,212,0.9)';
    for (const h of cells) {
      const c = hexToScreen(view, h);
      ctx.strokeText(`${h.q},${h.r}`, c.x, c.y);
      ctx.fillText(`${h.q},${h.r}`, c.x, c.y);
    }
  }

  const vignette = ctx.createRadialGradient(
    width / 2, height * 0.55, Math.min(width, height) * 0.4,
    width / 2, height * 0.55, Math.max(width, height) * 0.85,
  );
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, 'rgba(0,0,0,0.5)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, width, height);
}

function outlineTop(ctx, view, h, fill, stroke, lineWidth) {
  const p = new Path2D();
  addPoly(p, hexPolygon(view, h, view.heightAt(h), 0.92));
  ctx.fillStyle = fill;
  ctx.fill(p);
  ctx.lineWidth = lineWidth;
  ctx.strokeStyle = stroke;
  ctx.stroke(p);
}

/** Depth level 0 (shallows by the shore) … 3 (open deep water). */
function depthLevel(h, terrain, isKnownWater, has) {
  // Deep water beside shallows (or the fog) is a step lighter than open deep water.
  let shore = false;
  let shallow = false;
  for (const [dq, dr] of EDGE_NEIGHBOURS) {
    const n = { q: h.q + dq, r: h.r + dr };
    if (!has(n)) continue;
    if (!isKnownWater(n)) shore = true;
    else if (terrain === 'deepWater' && frameTerrain(n) === 'shallowWater') shallow = true;
  }
  if (terrain === 'shallowWater') return shore ? 0 : 1;
  return shore || shallow ? 2 : 3;
}
let frameTerrain = () => null; // set per frame by drawWater

function drawWater(ctx, frame, { water, known, isKnownWater, stateAt, storm, has }) {
  const { view, width, height, tileAt } = frame;
  const { size } = view;
  // Land beside water: the water runs under its edge, so shore gaps show water, and it gets foam.
  const shores = known.filter((h) => !isKnownWater(h)
    && EDGE_NEIGHBOURS.some(([dq, dr]) => isKnownWater({ q: h.q + dq, r: h.r + dr })));
  if (water.length === 0 && shores.length === 0) return;
  const palette = storm ? WATER_STORM : WATER_CALM;
  frameTerrain = (h) => tileAt(h).terrain;

  const region = new Path2D();
  const byColour = new Batch();
  const colourOf = (h, level) => {
    const c = palette[level];
    return rgb(stateAt(h) === FOG.REMEMBERED ? mix(c, BG, 0.45) : c);
  };
  for (const h of water) {
    const poly = hexPolygon(view, h, 0, 1.04);
    addPoly(region, poly);
    addPoly(byColour.get(colourOf(h, depthLevel(h, tileAt(h).terrain, isKnownWater, has))), poly);
  }
  for (const h of shores) {
    const poly = hexPolygon(view, h, 0, 1.04);
    addPoly(region, poly);
    addPoly(byColour.get(colourOf(h, 0)), poly);
  }

  // Blend: draw the depth colours at low resolution and scale them up, clipped to the water.
  const k = 1 / 10;
  if (typeof document !== 'undefined') {
    lowRes ??= document.createElement('canvas');
    const lw = Math.max(1, Math.ceil(width * k));
    const lh = Math.max(1, Math.ceil(height * k));
    if (lowRes.width !== lw || lowRes.height !== lh) { lowRes.width = lw; lowRes.height = lh; }
    const lc = lowRes.getContext('2d');
    lc.setTransform(1, 0, 0, 1, 0, 0);
    lc.clearRect(0, 0, lw, lh);
    lc.setTransform(k, 0, 0, k, 0, 0);
    byColour.fill(lc);
    ctx.save();
    ctx.clip(region);
    ctx.fillStyle = rgb(palette[1]);
    ctx.fillRect(0, 0, width, height);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(lowRes, 0, 0, lw, lh, 0, 0, lw / k, lh / k);
    // Ripples: a few light arcs on each water hex (more and stronger in a storm).
    if (size >= 14) {
      const ripples = new Path2D();
      const n = storm ? 3 : 1;
      for (const h of water) {
        const p = hexToPixel(h, BASE_HEX_SIZE);
        for (let j = 0; j < n; j++) {
          const ox = (hashCoords(h.q, h.r, 60 + j) - 0.5) * BASE_HEX_SIZE * 1.1;
          const oy = (hashCoords(h.q, h.r, 70 + j) - 0.5) * BASE_HEX_SIZE * 0.9;
          const a = project(view, p.x + ox, p.y + oy, 0);
          const w = (0.22 + 0.16 * hashCoords(h.q, h.r, 80 + j)) * size * a.s;
          ripples.moveTo(a.x - w, a.y);
          ripples.quadraticCurveTo(a.x, a.y - w * (storm ? 0.3 : 0.18), a.x + w, a.y);
        }
      }
      ctx.lineCap = 'round';
      ctx.lineWidth = Math.max(1, size * 0.035);
      ctx.strokeStyle = storm ? 'rgba(210,226,232,0.4)' : 'rgba(214,236,232,0.28)';
      ctx.stroke(ripples);
    }
    ctx.restore();
  } else {
    byColour.fill(ctx);
  }

  // Foam along every shore edge: a wide faint band and a bright line.
  const bands = storm
    ? [[1.14, 0.3, 'rgba(232,242,240,0.2)'], [1.07, 0.14, 'rgba(232,242,240,0.35)'], [1.02, 0.07, 'rgba(240,248,246,0.8)']]
    : [[1.1, 0.2, 'rgba(232,244,240,0.16)'], [1.02, 0.06, 'rgba(240,248,246,0.7)']];
  ctx.lineCap = 'round';
  for (const [sc, w, colour] of bands) {
    const foam = new Path2D();
    for (const h of shores) {
      if (stateAt(h) === FOG.REMEMBERED && sc > 1.05) continue;
      for (let i = 0; i < 6; i++) {
        const [dq, dr] = EDGE_NEIGHBOURS[i];
        if (!isKnownWater({ q: h.q + dq, r: h.r + dr })) continue;
        const c1 = worldCorner(h, i, sc);
        const c2 = worldCorner(h, i + 1, sc);
        const a = project(view, c1.x, c1.y, 0);
        const b = project(view, c2.x, c2.y, 0);
        foam.moveTo(a.x, a.y);
        foam.lineTo(b.x, b.y);
      }
    }
    ctx.lineWidth = Math.max(1, size * w);
    ctx.strokeStyle = colour;
    ctx.stroke(foam);
  }
}

function drawSlabs(ctx, frame, { slabs, stateAt, tone, storm }) {
  const { view, tileAt } = frame;
  const { size } = view;
  // Rows back to front; within a row from the edges in (see tiltView.drawOrderKey).
  const rows = new Map();
  for (const h of slabs) {
    const p = hexToPixel(h, BASE_HEX_SIZE);
    const sx = project(view, p.x, p.y, 0).x;
    const entry = { h, p, off: Math.abs(sx - view.cx), left: sx < view.cx };
    if (!rows.has(h.r)) rows.set(h.r, []);
    rows.get(h.r).push(entry);
  }
  const order = [...rows.keys()].sort((a, b) => a - b);
  const faces = new Batch();
  const tops = new Batch();
  const props = new Batch();
  const lean = storm ? 0.16 : 0;
  const outline = size >= 10;

  for (const r of order) {
    const row = rows.get(r).sort((a, b) => b.off - a.off);
    const edges = new Path2D();
    for (const { h, left } of row) {
      const st = stateAt(h);
      const unknown = st === FOG.UNKNOWN;
      const tile = unknown ? null : tileAt(h);
      const z = view.heightAt(h);
      let top = unknown ? UNKNOWN_TOP : tone(tileColour(tile));
      if (st === FOG.REMEMBERED) top = mix(top, BG, REMEMBERED_MIX);
      const inset = unknown ? 0.92 : 0.965;
      const topPoly = hexPolygon(view, h, z, inset);
      const basePoly = hexPolygon(view, h, 0, inset);
      // Faces towards the camera: down-right and down-left always, and the side facing the centre.
      for (const i of [left ? 0 : 3, 1, 2]) {
        const j = (i + 1) % 6;
        addPoly(faces.get(rgb(scale(top, FACE_SHADE[i]))), [topPoly[i], topPoly[j], basePoly[j], basePoly[i]]);
      }
      addPoly(tops.get(rgb(top)), topPoly);
      if (outline) addPoly(edges, topPoly);
      if (!unknown && size >= PROP_MIN_SIZE) addProps(props, view, h, tile, z, st, tone, lean);
    }
    faces.fill(ctx);
    tops.fill(ctx);
    if (outline) {
      ctx.lineWidth = Math.max(0.6, size * 0.025);
      ctx.strokeStyle = 'rgba(236,230,212,0.08)';
      ctx.stroke(edges);
    }
    props.fill(ctx);
  }
}

const TREE_SLOTS = {
  forest: [[0.02, -0.34], [-0.34, 0.08], [0.32, 0.18]],
  denseForest: [[-0.18, -0.36], [0.22, -0.32], [-0.42, 0.04], [0.4, 0.06], [0.0, 0.32]],
};

/** Trees, rocks, peaks and grass standing on a tile, added to the row's batch. */
function addProps(batch, view, h, tile, z, st, tone, lean) {
  const { size } = view;
  const full = size >= FULL_PROP_SIZE;
  const dim = (c) => rgb(st === FOG.REMEMBERED ? mix(tone(c), BG, REMEMBERED_MIX) : tone(c));
  const p = hexToPixel(h, BASE_HEX_SIZE);
  const at = (ox, oy) => project(view, p.x + ox * BASE_HEX_SIZE, p.y + oy * BASE_HEX_SIZE, z);
  const j = (salt) => hashCoords(h.q, h.r, salt) - 0.5;

  if (tile.terrain === 'forest' || tile.terrain === 'denseForest') {
    const dense = tile.terrain === 'denseForest';
    let slots = TREE_SLOTS[tile.terrain];
    if (!full) slots = slots.slice(0, dense ? 2 : 1);
    const lit = dim(dense ? [52, 92, 62] : [66, 112, 72]);
    const dark = dim(dense ? [30, 58, 44] : [40, 76, 54]);
    const trunk = dim([62, 46, 34]);
    for (let i = 0; i < slots.length; i++) {
      const [ox, oy] = slots[i];
      const b = at(ox + j(10 + i) * 0.14, oy + j(20 + i) * 0.1);
      const u = size * b.s * (0.85 + 0.35 * (j(30 + i) + 0.5)) / 32;
      const sway = lean * size * b.s * (0.8 + j(40 + i));
      addPoly(batch.get(trunk), [
        { x: b.x - 2.2 * u, y: b.y }, { x: b.x + 2.2 * u, y: b.y },
        { x: b.x + 2.2 * u + sway * 0.1, y: b.y - 8 * u }, { x: b.x - 2.2 * u + sway * 0.1, y: b.y - 8 * u },
      ]);
      const tiers = full ? [[15, 5, 24], [12, 15, 34], [8.5, 25, 44]] : [[13, 5, 26], [9, 16, 38]];
      tiers.forEach(([w, y0, y1], t) => {
        const L = sway * (t + 1) / tiers.length;
        const base = b.y - y0 * u;
        const apex = { x: b.x + L, y: b.y - y1 * u };
        const mid = { x: b.x + L * 0.5, y: base + 2 * u };
        addPoly(batch.get(lit), [{ x: b.x - w * u + L * 0.5, y: base }, apex, mid]);
        addPoly(batch.get(dark), [mid, apex, { x: b.x + w * u + L * 0.5, y: base }]);
      });
    }
  } else if (tile.terrain === 'rocky' || tile.terrain === 'mountains' || (tile.terrain === 'hills' && j(5) > 0)) {
    const big = tile.terrain === 'mountains';
    const stone = big ? [118, 116, 110] : [112, 106, 94];
    const rocks = big ? [[-0.05, 0.05, 1.7]] : tile.terrain === 'rocky' ? [[-0.2, -0.05, 0.85], [0.28, 0.2, 0.6]] : [[0.1, 0.05, 0.55]];
    if (big && full) rocks.push([0.38, 0.28, 0.75]);
    for (const [ox, oy, k] of rocks) {
      const b = at(ox + j(50) * 0.1, oy);
      const u = size * b.s * k / 32;
      const w = 20 * u;
      const ht = 28 * u * (big ? 1.25 : 1);
      const peak = { x: b.x - w * 0.15, y: b.y - ht };
      const ridge = { x: b.x + w * 0.1, y: b.y - ht * 0.5 };
      addPoly(batch.get(dim(scale(stone, 1.16))), [{ x: b.x - w, y: b.y }, peak, ridge, { x: b.x, y: b.y + 2 * u }]);
      addPoly(batch.get(dim(scale(stone, 0.86))), [peak, { x: b.x + w * 0.6, y: b.y - ht * 0.62 }, ridge]);
      addPoly(batch.get(dim(scale(stone, 0.58))), [{ x: b.x, y: b.y + 2 * u }, ridge, { x: b.x + w * 0.6, y: b.y - ht * 0.62 }, { x: b.x + w, y: b.y }]);
      if (big) {
        // Snow on the peak.
        addPoly(batch.get(dim([226, 230, 232])), [
          { x: peak.x - w * 0.22, y: peak.y + ht * 0.24 }, peak, { x: peak.x + w * 0.24, y: peak.y + ht * 0.2 }, { x: peak.x, y: peak.y + ht * 0.3 },
        ]);
      }
    }
  } else if (tile.terrain === 'grassland' && size >= 22 && st === FOG.VISIBLE) {
    const blade = batch.get(dim([128, 156, 98]));
    for (let i = 0; i < 3; i++) {
      const b = at(j(80 + i) * 1.1, j(90 + i) * 0.9);
      const u = size * b.s / 32;
      const L = lean * 30 * u;
      for (const dx of [-2.5, 0, 2.5]) {
        blade.moveTo(b.x + dx * u - 0.7 * u, b.y);
        blade.lineTo(b.x + dx * 1.8 * u + L, b.y - 7 * u);
        blade.lineTo(b.x + dx * u + 0.7 * u, b.y);
        blade.closePath();
      }
    }
  } else if (tile.terrain === 'sand' && size >= FULL_PROP_SIZE) {
    const pebble = batch.get(dim([150, 138, 106]));
    for (let i = 0; i < 3; i++) {
      const b = at(j(100 + i) * 1.1, j(110 + i) * 0.9);
      const rr = size * b.s * (0.04 + 0.03 * (j(120 + i) + 0.5));
      pebble.moveTo(b.x + rr, b.y);
      pebble.ellipse(b.x, b.y, rr, rr * 0.6, 0, 0, Math.PI * 2);
    }
  }
}

function isOnScreen(view, h, width, height) {
  const c = hexToScreen(view, h);
  const m = view.size * 2;
  return c.x > -m && c.y > -m && c.x < width + m && c.y < height + m;
}
