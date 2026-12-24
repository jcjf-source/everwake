/**
 * Draws the terrain map under fog of war, the player and route overlays,
 * and the selection/hover/debug overlays.
 * Reads state only; never changes it.
 *
 * Fog (when `frame.fog` is given): unknown hexes are not drawn at all (the
 * dark background shows through, so hidden terrain cannot be inferred),
 * remembered hexes are drawn under a dim veil, and visible hexes in full.
 * Soft cloud banks (fogArt.js) blur the boundary between known and unknown.
 * Landmarks such as the sanctuary are drawn only once their hex is known.
 *
 * Only the cells passed in `frame.cells` (the visible subset) are drawn.
 * Terrain fills are batched into one path per palette colour, and details
 * into one path per mark type, so a frame costs a fixed number of fill calls
 * regardless of how many hexes are on screen.
 */
import { drawAnomalies } from './anomalyArt.js';
import { drawLeads, drawRemains } from './leadArt.js';
import { hexCorners, hexEquals } from '../world/hex.js';
import { hexToScreen } from './gridView.js';
import { tileFill } from './terrainStyle.js';
import { drawTerrainDetails, drawSanctuary } from './terrainArt.js';
import { drawCoastFeatures, depthWash } from './coastArt.js';
import { cragColour, shoreColour } from './coastStyle.js';
import { drawStepRim, drawRoute, drawNoWayMarker, drawPlayer } from './entityArt.js';
import { tokenPoint } from './motion.js';
import { FOG, canSee } from '../world/mapMemory.js';
import { drawFogEdge } from './fogArt.js';
import { drawHorizon } from './horizon.js';
import { drawResourceNodes, NODE_MIN_SIZE } from './resourceArt.js';
import { drawLandmarks, drawPois, drawSightedPois, POI_MIN_SIZE } from './poiArt.js';
import { drawEnemies } from './enemyArt.js';

/** The distance tier rings on the Map dialog (G10): a faint warm outline. */
export const TIER_RING_STROKE = 'rgba(226,196,128,0.55)';

/** Veil over remembered (seen before, not in sight) hexes. */
export const REMEMBERED_VEIL = 'rgba(14,20,22,0.58)';
/** The same on the Map (`frame.overview`): nearly all of it is remembered, and the countries are read by their colours. */
export const OVERVIEW_VEIL = 'rgba(14,20,22,0.2)';

/** Debug footprints on walked ground (G01, `?debug=walked` only). */
export const WALKED_DEBUG_FILL = 'rgba(236,228,206,0.32)';

/** Minimum on-screen hex size at which coordinate labels are legible. */
export const MIN_LABEL_SIZE = 15;

/** Corner offsets from a hex centre, flattened [x0,y0,x1,y1,…]. Computed once per size. */
function cornerOffsets(size) {
  const flat = new Float64Array(12);
  hexCorners(0, 0, size).forEach((p, i) => { flat[i * 2] = p.x; flat[i * 2 + 1] = p.y; });
  return flat;
}

/**
 * Add one hex to the current path. Batched terrain paths pass close=false
 * and return to the first corner with lineTo instead: closePath() on a path
 * with thousands of subpaths is slow in Chrome, and at a 1px outline the
 * missing corner join is invisible. Highlights use real closePath joins.
 */
function addHexPathFast(ctx, cx, cy, off, close = true) {
  ctx.moveTo(cx + off[0], cy + off[1]);
  ctx.lineTo(cx + off[2], cy + off[3]);
  ctx.lineTo(cx + off[4], cy + off[5]);
  ctx.lineTo(cx + off[6], cy + off[7]);
  ctx.lineTo(cx + off[8], cy + off[9]);
  ctx.lineTo(cx + off[10], cy + off[11]);
  if (close) ctx.closePath();
  else ctx.lineTo(cx + off[0], cy + off[1]);
}

function addHexPath(ctx, cx, cy, size) {
  addHexPathFast(ctx, cx, cy, cornerOffsets(size));
}

function traceHex(ctx, cx, cy, size) {
  ctx.beginPath();
  addHexPath(ctx, cx, cy, size);
}

/**
 * @param {CanvasRenderingContext2D} ctx context scaled to CSS pixels
 * @param {{
 *   width: number, height: number,
 *   view: import('./gridView.js').GridView,
 *   cells: Array<{q:number,r:number}>,
 *   has: (h: {q:number,r:number}) => boolean,
 *   tileAt: (h: {q:number,r:number}) => import('../world/worldGen.js').Tile,
 *   sanctuary: {q:number,r:number} | null,
 *   ui: { hovered: {q:number,r:number}|null, selected: {q:number,r:number}|null, showCoords: boolean },
 *   player?: {q:number,r:number} | null,
 *   stepRim?: Array<{q:number,r:number}>,
 *   route?: { path: Array<{q:number,r:number}>, mode: 'preview' | 'travel' } | null,
 *   noWay?: {q:number,r:number} | null,
 *   fog?: { stateAt: (h: {q:number,r:number}) => number, isKnown: Function, isVisible: Function } | null,
 *   nodeAt?: ((h: {q:number,r:number}) => object | null) | null,
 *   poiAt?: ((h: {q:number,r:number}) => object | null) | null,
 *   enemies?: Array<{ position: {q:number,r:number}, type: string, health: number, maxHealth: number, intent: string }>,
 *   walked?: ((h: {q:number,r:number}) => boolean) | null,
 *   tierRings?: Array<Array<[{q:number,r:number}, {q:number,r:number}]>> | null,
 * }} frame `fog` omitted: everything is drawn as visible. `walked`: debug
 *   only (G01): faint footprints on hexes the player has stood on. `nodeAt`: the
 *   resource node state at a hex (gathering.js nodeState), asked only for
 *   mapped hexes. `poiAt`: the same for points of interest (systems/pois.js
 *   poiState).
 *   `sighted` (W05): POI states of sites sighted from afar whose hex is not
 *   mapped, drawn as silhouettes over the fog.
 *   `enemies`: enemies to draw (the caller passes only those in sight).
 * @param {Array<{q:number,r:number}> | null} [known] mapped cells in drawing order, when already collected
 */
export function drawGrid(ctx, frame, known = null) {
  const { width, height, view, cells, tileAt, sanctuary, ui } = frame;
  const { size } = view;

  // Background: dark slate with a soft glow at the viewport centre.
  const bg = ctx.createRadialGradient(width / 2, height / 2, 0, width / 2, height / 2, Math.max(width, height) * 0.7);
  bg.addColorStop(0, '#1e2b28');
  bg.addColorStop(1, '#0d1311');
  if (frame.chart) ctx.clearRect(0, 0, width, height);
  else {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);
  }
  if (frame.horizon) drawHorizon(ctx, frame);

  // Base cells, inset slightly so the gap reads as a subtle border.
  // (Capped so borders stay subtle up close; on the Map's tiny hexes a gap would only darken the land.)
  const inset = frame.overview && size < 8 ? 0 : Math.max(0.5, Math.min(1.5, size * 0.03));
  const cellSize = size - inset;
  const off = cornerOffsets(cellSize);
  const outline = size >= 10; // at tiny sizes an outline is just noise
  const fog = frame.fog ?? null;
  known ??= fog ? cells.filter((h) => fog.stateAt(h) !== FOG.UNKNOWN) : cells;
  const tiles = known.map(tileAt);
  const buckets = new Map();
  const water=frame.boat ? depthWash(ctx,width,height,size) : null;
  for (const t of tiles) {
    let fill = tileFill(t);
    if (water && t.sea) {
      water.add(hexToScreen(view,t),fill);
      continue;
    }
    if (water && t.terrain === 'sand') {
      if (frame.crags?.(t)) { water.crag(hexToScreen(view, t)); fill = `rgb(${cragColour(shoreColour(t)).map(Math.round)})`; }
      else water.shore(hexToScreen(view, t), fill);
    }
    const same = buckets.get(fill);
    if (same) same.push(t); else buckets.set(fill, [t]);
  }
  water?.draw();
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(10,14,12,0.16)';
  for (const [fill, same] of buckets) {
    ctx.beginPath();
    for (const h of same) {
      const c = hexToScreen(view, h);
      addHexPathFast(ctx, c.x, c.y, off, false);
    }
    ctx.fillStyle = fill;
    ctx.fill();
    if (outline) ctx.stroke();
  }

  drawTerrainDetails(ctx, view, tiles);

  const showSanctuary = sanctuary && (!fog || canSee(fog, { at: sanctuary, kind: 'landmark' }));
  if (frame.harbour) drawCoastFeatures(ctx, view, tiles, frame.boat);
  else if (showSanctuary && isOnScreen(view, sanctuary, width, height)) drawSanctuary(ctx, view, sanctuary);

  // Resource nodes are landmarks: drawn once their hex is mapped (under the
  // remembered veil when out of sight).
  if (frame.nodeAt && size >= NODE_MIN_SIZE) {
    const nodes = [];
    for (const h of known) {
      const n = frame.nodeAt(h);
      if (n) nodes.push(n);
    }
    drawResourceNodes(ctx, view, nodes);
  }
  // Points of interest are landmarks too: shown once their hex is mapped.
  // W11: anomaly ground the player knows, and the shimmer of fields not yet understood.
  if (frame.anomalies) drawAnomalies(ctx, view, frame.anomalies);
  if (frame.poiAt && size >= POI_MIN_SIZE) {
    const pois = [];
    for (const h of known) {
      const p = frame.poiAt(h);
      if (p) pois.push(p);
    }
    drawPois(ctx, view, pois);
  }

  // Remembered terrain: one batched veil over every remembered hex.
  if (fog) {
    ctx.beginPath();
    const seaOff=water ? cornerOffsets(size+.5) : null;
    let any = false;
    for (const h of known) {
      if (fog.stateAt(h) !== FOG.REMEMBERED) continue;
      const c = hexToScreen(view, h);
      addHexPathFast(ctx, c.x, c.y, water && tileAt(h).sea ? seaOff : off, false);
      any = true;
    }
    if (any) {
      ctx.fillStyle = frame.overview ? OVERVIEW_VEIL : REMEMBERED_VEIL;
      ctx.fill();
    }
    // (Under ground, `frame.inside`, the unknown is the dark itself: no banks of cloud lie along it.)
    if (!frame.inside && known.length < cells.length) drawFogEdge(ctx, view, cells, fog.stateAt,
      { knownCells: known, atSea: !!frame.boat, showAbyss: !!frame.harbour && !!frame.boat });
  }

  // W05: sites sighted from afar, pinned in the fog over unknown ground.
  if (frame.sighted?.length && size >= POI_MIN_SIZE) {
    drawSightedPois(ctx, view, frame.sighted.filter((p) => isOnScreen(view, p.at, width, height)));
  }
  // On a map of the whole land, only the lairs and lookouts: known, or sighted from afar.
  if (frame.poiAt && size < POI_MIN_SIZE) {
    drawLandmarks(ctx, view, [...known.map(frame.poiAt).filter(Boolean), ...(frame.sighted ?? []).filter((p) => isOnScreen(view, p.at, width, height))]);
  }
  // W12: open leads' search circles and revealed sites.
  if (frame.leads) drawLeads(ctx, view, frame.leads);

  if (frame.walked) drawWalkedDebug(ctx, view, known.filter(frame.walked));
  if (frame.tierRings) drawTierRings(ctx, view, frame.tierRings);

  // Hexes the player can step to with one tap.
  if (frame.stepRim) drawStepRim(ctx, view, frame.stepRim);

  // Hover.
  if (ui.hovered && !(ui.selected && hexEquals(ui.hovered, ui.selected))) {
    const c = hexToScreen(view, ui.hovered);
    traceHex(ctx, c.x, c.y, cellSize);
    ctx.fillStyle = 'rgba(228,220,198,0.10)';
    ctx.fill();
    ctx.lineWidth = Math.max(1, size * 0.05);
    ctx.strokeStyle = 'rgba(228,220,198,0.45)';
    ctx.stroke();
  }

  // Selection.
  if (ui.selected) {
    const c = hexToScreen(view, ui.selected);
    traceHex(ctx, c.x, c.y, cellSize);
    ctx.fillStyle = 'rgba(194,163,90,0.22)';
    ctx.fill();
    ctx.lineWidth = Math.max(1.5, size * 0.09);
    ctx.strokeStyle = 'rgba(214,183,110,0.95)';
    ctx.stroke();
  }

  frame.drawWonders?.();
  drawRemains(ctx, frame);
  // Route preview or the route being travelled, then a "no way" marker.
  if (frame.route && frame.player) drawRoute(ctx, view, frame.player, frame.route.path, frame.route.mode);
  if (frame.noWay) drawNoWayMarker(ctx, view, frame.noWay);
  if (frame.enemies) drawEnemies(ctx, view, frame.enemies.filter((e) => isOnScreen(view, e.position, width, height)));
  if (frame.player && isOnScreen(view, frame.player, width, height)) drawPlayer(ctx, view, frame.player, playerPoint(view, frame), frame.playerFall);

  // Coordinate debug labels (only when hexes are big enough to read).
  if (ui.showCoords && size >= MIN_LABEL_SIZE) {
    const fontPx = Math.min(14, size * 0.36);
    ctx.font = `${fontPx}px system-ui, -apple-system, "Segoe UI", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(10,14,12,0.75)'; // dark halo keeps labels legible on pale terrain
    for (const h of cells) {
      const c = hexToScreen(view, h);
      const isOrigin = h.q === 0 && h.r === 0;
      const label = `${h.q},${h.r}`;
      ctx.strokeText(label, c.x, c.y);
      ctx.fillStyle = isOrigin ? 'rgba(232,200,128,1)' : 'rgba(236,230,212,0.9)';
      ctx.fillText(label, c.x, c.y);
    }
  }

  // Soft vignette keeps the edges quiet.
  const vignette = ctx.createRadialGradient(
    width / 2, height / 2, Math.min(width, height) * 0.4,
    width / 2, height / 2, Math.max(width, height) * 0.8,
  );
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, 'rgba(0,0,0,0.45)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, width, height);
}

/**
 * The distance tier rings (G10): for each ring, one batched path of the hex
 * sides between an inside hex and its outside neighbour (world/tiers.js
 * tierBoundaries). A shared side is centred between the two centres, at
 * right angles to the line joining them, one hex side (= size) long.
 */
function drawTierRings(ctx, view, rings) {
  const half = view.size / 2;
  ctx.lineWidth = Math.max(1, Math.min(2.5, view.size * 0.22));
  ctx.lineCap = 'round';
  ctx.strokeStyle = TIER_RING_STROKE;
  for (const edges of rings) {
    if (edges.length === 0) continue;
    ctx.beginPath();
    for (const [a, b] of edges) {
      const ca = hexToScreen(view, a);
      const cb = hexToScreen(view, b);
      const dx = cb.x - ca.x;
      const dy = cb.y - ca.y;
      const len = Math.hypot(dx, dy) || 1;
      const mx = (ca.x + cb.x) / 2;
      const my = (ca.y + cb.y) / 2;
      const px = (-dy / len) * half;
      const py = (dx / len) * half;
      ctx.moveTo(mx - px, my - py);
      ctx.lineTo(mx + px, my + py);
    }
    ctx.stroke();
  }
}

/** Debug view of walked ground: a faint pair of footprints on each hex, in one batched fill. */
function drawWalkedDebug(ctx, view, hexes) {
  if (hexes.length === 0) return;
  const s = view.size;
  const rx = s * 0.09;
  const ry = s * 0.16;
  ctx.beginPath();
  for (const h of hexes) {
    const c = hexToScreen(view, h);
    for (const [dx, dy] of [[-0.16, 0.1], [0.16, -0.12]]) {
      const x = c.x + dx * s;
      const y = c.y + dy * s;
      ctx.moveTo(x + rx, y);
      ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    }
  }
  ctx.fillStyle = WALKED_DEBUG_FILL;
  ctx.fill();
}

function isOnScreen(view, h, width, height) {
  const c = hexToScreen(view, h);
  const m = view.size * 2;
  return c.x > -m && c.y > -m && c.x < width + m && c.y < height + m;
}

/**
 * Where the player's token is drawn: gliding between hexes while
 * `frame.playerMotion` `{ from, to, t, k }` is set (render/motion.js), else null
 * (the player's hex centre).
 */
function playerPoint(view, frame) {
  const m = frame.playerMotion;
  if (!m) return null;
  return tokenPoint(hexToScreen(view, m.from), hexToScreen(view, m.to), m.t, view.size, m.k, m.hop);
}
