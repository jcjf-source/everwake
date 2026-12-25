/**
 * Draws the main map in the tilted view on 2D canvases (`?view=tilt`, and wherever there is no WebGL: glTerrain.js draws the terrain otherwise; the
 * projection is in tiltView.js). Takes the same frame as drawGrid
 * (gridRenderer.js), plus `weather` ('storm' or null). Reads state only.
 *
 * The view is four stacked canvases, so the parts that move can be redrawn
 * on their own (`drawTiltAmbient`, about 30 times a second) while the rest
 * is only redrawn when something changes, as before:
 *  1. Water (moves): one continuous surface below the land, each water hex
 *     coloured by depth (shallow by the shore, deep in open water), drawn
 *     small and scaled up so the colours blend, with drifting ripples,
 *     glints and foam lapping at every shore.
 *  2. Ground: the background, with a hole where the water is, and the land
 *     and unknown ground as slabs, row by row from the far edge: the sides
 *     facing the camera, then the tops, grass and pebbles.
 *  3. Standing things (move): trees, which sway, and rocks and peaks, back
 *     to front, so nearer ones cover farther ones.
 *  4. Overlays (the main canvas, which takes input): the sanctuary,
 *     resource nodes, sites, fog banks, routes, enemies, the player, from
 *     the existing art modules. They take this view like a flat one
 *     (gridView.js hands positions to the tilted projection), so they are
 *     drawn upright.
 *
 * Within a row everything of one colour is one fill, so a frame costs a few
 * fills per row. Unknown hexes are all drawn as the same low, dark slab, so
 * the fog still hides the terrain (as in the flat view, where they are not
 * drawn at all). Colours come from terrainStyle.js, as in the Map dialog.
 */
import { drawAnomalies } from './anomalyArt.js';
import { drawLeads, drawRemains } from './leadArt.js';
import { hexEquals, hexToPixel } from '../world/hex.js';
import { hexToScreen } from './gridView.js';
import { BASE_HEX_SIZE } from './camera.js';
import { TERRAIN_COLORS, SHADES, tilePaletteIndex, tileTint } from './terrainStyle.js';
import { drawSanctuary } from './terrainArt.js';
import { drawCoastFeatures } from './coastArt.js';
import { groundWashes, WASH_COLOURS, WASH_MIN_SIZE } from './groundWash.js';
import { drawRoute, drawNoWayMarker, drawPlayer, drawPlayerMark } from './entityArt.js';
import { countryLook, groundColour } from './countryLook.js';
import { shoreColour, COAST_WATER, cragColour } from './coastStyle.js';
import { tokenPoint } from './motion.js';
import { FOG, canSee } from '../world/mapMemory.js';
import { drawFogEdge, drawFogOverSites, fogRings, fogKey } from './fogArt.js';
import { drawResourceNodes, NODE_MIN_SIZE } from './resourceArt.js';
import { drawPois, drawSightedPois, POI_MIN_SIZE } from './poiArt.js';
import { drawEnemies } from './enemyArt.js';
import { hashCoords } from '../core/hash.js';
import { dayLightAt } from './dayLight.js';
import { drawHorizon } from './horizon.js';
import { project, hexPolygon, worldCorner, isWaterTerrain } from './tiltView.js';
import { modelsAt, siteAnchor, remainsAnchor, nodeModel, playerShape, landmarkBody, landmarkTop, ENEMY_MODEL_TOP } from './figurePlace.js';

/** Neighbour offsets in the order of the edge normals 0°, 60°, … 300° (edge i joins corners i and i+1). */
export const EDGE_NEIGHBOURS = [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]];
/** Darkening of each side face by the direction it faces (light from the upper left). */
const FACE_SHADE = { 0: 0.5, 1: 0.6, 2: 0.44, 3: 0.68 };

const BG = [14, 20, 22];
/** Bare earth: the sides of a slab of land are part ground colour, part soil. */
const SOIL = [74, 54, 36];
export const SOIL_MIX = { sand: 0.15, grassland: 0.5, forest: 0.5, denseForest: 0.45, hills: 0.4, rocky: 0.2, mountains: 0, caveFloor: 0, caveWall: 0, ruinFloor: 0, ruinWall: 0 };
const STORM_TINT = [26, 36, 48];
export const UNKNOWN_TOP = [36, 42, 54];
/** Unknown slabs are drawn this many rings past the known ground, fading into the background; none beyond. */
export const UNKNOWN_FADE_RINGS = 4;
/** Unknown ground is faded this far into the background even beside known ground, so its hexes are a hint under the fog. */
export const UNKNOWN_HAZE = 0.45;
/** How far an unknown slab `ring` rings past the known ground is mixed into the background (0…1). */
export const unknownVeil = (ring) => UNKNOWN_HAZE + (1 - UNKNOWN_HAZE) * Math.sqrt(ring / (UNKNOWN_FADE_RINGS + 1));
export const WATER_CALM = [[74, 132, 128], [58, 112, 120], [42, 88, 104], [30, 64, 82]];
export const WATER_STORM = [[70, 104, 108], [56, 90, 100], [42, 74, 88], [30, 56, 72]];
export const REMEMBERED_MIX = 0.58; // as the flat view's REMEMBERED_VEIL
/** The same out on the open land in WebGL, where a country should read across the whole screen: less, and its colour fades a little instead (glKit.js). */
export const REMEMBERED_LAND = 0.52;
/** Below this on-screen hex size, trees, rocks and grass are left out. */
const PROP_MIN_SIZE = 10;
const FULL_PROP_SIZE = 18;
/** Below this size, or with more trees than this on screen, trees hold still (too small to see sway). */
const SWAY_MIN_SIZE = 14;
const SWAY_MAX_TREES = 1800;
/** Water colours are drawn at this fraction of full resolution, then scaled up to blend. */
const WATER_BLEND = 1 / 16;
/** Frames per second for the water and trees when calm (a storm uses weatherArt's WEATHER_FPS). */
export const AMBIENT_FPS = 20;

const rgb = ([r, g, b]) => `rgb(${Math.round(r)},${Math.round(g)},${Math.round(b)})`;
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const scale = (a, k) => [Math.min(255, a[0] * k), Math.min(255, a[1] * k), Math.min(255, a[2] * k)];

/**
 * A tile's top colour: its flat-view colour, a touch brighter as a lit surface. `country`: as it would be in that
 * one, if not its own (countryLook.js).
 */
export function tileColour(tile, country = tile.country) {
  const shade = SHADES[tilePaletteIndex(tile) % SHADES.length] * 1.06;
  const [r, g, b] = tile.island ? shoreColour(tile) : groundColour(tile.terrain, country) ?? TERRAIN_COLORS[tile.terrain];
  const drift = countryLook(country)?.tint ?? 1;
  const [tr, tg, tb] = tileTint(tile).map((v) => 1 + (v - 1) * drift);
  return [Math.min(255, r * shade * tr), Math.min(255, g * shade * tg), Math.min(255, b * shade * tb)];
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

/**
 * Creates the water, ground and standing-things canvases under `top` (the
 * main canvas, which keeps the overlays and takes input). They take the
 * main canvas's class for sizing and let pointer events through.
 * @param {HTMLCanvasElement} top
 */
export function createTiltLayers(top) {
  const make = (name) => {
    const c = document.createElement('canvas');
    c.className = `${top.className} tilt-layer tilt-${name}`;
    c.removeAttribute('id');
    c.setAttribute('aria-hidden', 'true');
    top.before(c);
    return c;
  };
  const water = make('water');
  const ground = make('ground');
  const props = make('props');
  return { water, ground, props, blend: document.createElement('canvas') };
}

/** Matches a layer canvas to the main canvas's pixel size and returns its context in CSS pixels. */
function layerContext(layer, pxW, pxH, dpr) {
  if (layer.width !== pxW || layer.height !== pxH) { layer.width = pxW; layer.height = pxH; }
  const c = layer.getContext('2d');
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  return c;
}

/**
 * Draws a frame: ground and overlays now, water and standing things through
 * `drawTiltAmbient` at time `t`. Returns the scene `drawTiltAmbient` redraws
 * from between frames.
 * @param {CanvasRenderingContext2D} ctx the main (overlay) canvas, in CSS pixels
 * @param {object} frame as drawGrid's, with `view` a TiltView and optional `weather`
 * @param {ReturnType<typeof createTiltLayers>} layers
 * @param {number} t seconds, for the moving parts
 * @param {boolean} motion false to hold everything still (reduced motion)
 */
export function drawTiltGrid(ctx, frame, layers, t = 0, motion = true, { sway = true } = {}) {
  const { width, height, view, cells, tileAt, sanctuary, ui } = frame;
  const { size } = view;
  const fog = frame.fog ?? null;
  const storm = frame.weather === 'storm';
  const tone = storm ? (c) => mix(c, STORM_TINT, 0.36) : (c) => c;
  const stateAt = fog ? fog.stateAt : () => FOG.VISIBLE;
  const dpr = ctx.canvas.width / width;
  const pxW = ctx.canvas.width;
  const pxH = ctx.canvas.height;

  const known = [];
  const water = [];
  const slabs = [];
  // Unknown slabs fade out ring by ring past the known ground, then stop.
  const rings = fog && !frame.horizon ? fogRings(cells, stateAt, UNKNOWN_FADE_RINGS) : null;
  for (const h of cells) {
    const st = stateAt(h);
    if (st === FOG.UNKNOWN) {
      if (rings?.has(fogKey(h.q, h.r))) slabs.push(h);
      continue;
    }
    known.push(h);
    if (isWaterTerrain(tileAt(h).terrain)) water.push(h);
    else slabs.push(h);
  }
  const has = frame.has ?? (() => true);
  const isKnownWater = (h) => has(h) && stateAt(h) !== FOG.UNKNOWN && isWaterTerrain(tileAt(h).terrain);

  const scene = {
    width, height, pxW, pxH, dpr, view, storm, tone,
    waterScene: prepareWater(frame, layers, { water, known, isKnownWater, stateAt, storm, has }),
    propRows: [],
    trees: 0,
  };

  // Ground: background with a hole for the water, then the slabs.
  const g = layerContext(layers.ground, pxW, pxH, dpr);
  g.clearRect(0, 0, width, height);
  const bg = g.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, storm ? '#10161c' : '#18221f');
  bg.addColorStop(1, '#0b1011');
  g.fillStyle = bg;
  g.fillRect(0, 0, width, height);
  if (frame.horizon) drawHorizon(g, frame);
  if (scene.waterScene) {
    g.globalCompositeOperation = 'destination-out';
    g.fillStyle = '#000';
    g.fill(scene.waterScene.region);
    g.globalCompositeOperation = 'source-over';
  }
  drawSlabs(g, frame, scene, { slabs, stateAt, tone, storm, rings });
  scene.sway = motion && sway && size >= SWAY_MIN_SIZE && scene.trees <= SWAY_MAX_TREES;
  scene.motion = motion;

  drawTiltAmbient(layers, scene, t);
  drawOverlays(ctx, frame, known);
  return scene;
}

/**
 * The overlays alone, on the main canvas: for the WebGL terrain (glTerrain.js), which draws
 * the water, ground and standing things itself, and the player, enemies, sites and
 * sanctuary as 3D models (glFigures.js) once hexes are large enough (figurePlace.js
 * modelsAt). Here they keep only their marks: rings, health bars, glints. Takes the
 * same frame as drawTiltGrid.
 */
export function drawTiltOverlays(ctx, frame, known = null) {
  known ??= frame.fog ? frame.cells.filter((h) => frame.fog.stateAt(h) !== FOG.UNKNOWN) : frame.cells;
  drawOverlays(ctx, frame, known, modelsAt(frame.view.size));
}

/** Nothing is a 3D model (the 2D tilted view). */
const NO_MODELS = Object.freeze({ player: false, enemies: false, sites: false, sanctuary: false, nodes: false });

/**
 * Everything that stands up off the map, then the vignette. `known`: the cells that are not
 * unknown. `models`: which kinds are drawn as 3D models instead (figurePlace.js modelsAt).
 */
function drawOverlays(ctx, frame, known, models = NO_MODELS) {
  const { width, height, view, cells, sanctuary, ui } = frame;
  const { size } = view;
  const fog = frame.fog ?? null;
  ctx.clearRect(0, 0, width, height);
  const showSanctuary = sanctuary && (!fog || canSee(fog, { at: sanctuary, kind: 'landmark' }));
  if (frame.harbour) {
    if (!models.sanctuary) drawCoastFeatures(ctx, view, known.map(frame.tileAt),frame.boat);
  } else if (showSanctuary && isOnScreen(view, sanctuary, width, height)) drawSanctuary(ctx, view, sanctuary, { glowOnly: models.sanctuary });
  if (frame.nodeAt && size >= NODE_MIN_SIZE) {
    drawResourceNodes(ctx, view, known.map(frame.nodeAt).filter(Boolean), { modelled: models.nodes ? (n) => !!nodeModel(n) : null });
  }
  // W11: anomaly ground the player knows, and the shimmer of fields not yet understood.
  if (frame.anomalies) drawAnomalies(ctx, view, frame.anomalies);
  if (frame.poiAt && size >= POI_MIN_SIZE) {
    drawPois(ctx, view, known.map(frame.poiAt).filter(Boolean), {
      bodies: !models.sites,
      // (A great ruin's keep stands taller, further back: its marks go over it.)
      top: (h) => landmarkTop(view, h, frame.poiAt(h)) ?? (frame.poiAt(h)?.poi?.great ? siteAnchor(view, h, 1.7, true) : siteAnchor(view, h, 0.85)),
    });
  }
  // (Under ground, `frame.inside`, the unknown is the dark itself: no banks of cloud lie along it.)
  // (Deeper by night, over the WebGL terrain: dayLight.js. The 2D view has no day.)
  const night = models !== NO_MODELS && Number.isFinite(frame.turn) ? dayLightAt(frame.turn).night : 0;
  const air = { has: frame.has ?? null, country: frame.player && !frame.inside ? frame.tileAt(frame.player)?.country ?? null : null,
    night, known: known.length, knownCells: known, radius: fog?.radius, atSea: !!frame.boat,
    showAbyss: !!frame.harbour && !!frame.boat, eyeTurns: !!frame.harbour && !!frame.boat && !frame.boat.released };
  if (fog && !frame.inside) {
    ctx.save();
    if (models.sites && frame.poiAt && size >= POI_MIN_SIZE) {
      // A waystone in sight stands clear of the banks, its head over them.
      for (const h of known) {
        const body = fog.stateAt(h) === FOG.VISIBLE ? landmarkBody(view, h, frame.poiAt(h)) : null;
        if (!body) continue;
        const clear = new Path2D();
        clear.rect(0, 0, width, height);
        body.forEach((p, i) => (i ? clear.lineTo(p.x, p.y) : clear.moveTo(p.x, p.y)));
        clear.closePath();
        ctx.clip(clear, 'evenodd');
      }
    }
    drawFogEdge(ctx, view, cells, fog.stateAt, air);
    ctx.restore();
  }
  // Where sites are models, a sighted one is its model standing in the fog (figurePlace.js SIGHTED), under banks of it.
  if (frame.sighted?.length && size >= POI_MIN_SIZE) {
    const seen = frame.sighted.filter((p) => isOnScreen(view, p.at, width, height));
    if (models.sites) {
      drawFogOverSites(ctx, view, seen, (h) => {
        const p = frame.poiAt?.(h);
        const poi = p?.poi;
        const tall = landmarkTop(view, h, p);
        if (tall) return { ...siteAnchor(view, h, 0, false, true), tall };
        return siteAnchor(view, h, 0, !!poi?.great, poi?.type === 'waystone' || poi?.type === 'pass');
      }, air);
    }
    else drawSightedPois(ctx, view, seen);
  }
  // W12: open leads' search circles and revealed sites.
  if (frame.leads) drawLeads(ctx, view, frame.leads);

  // These marks are drawn over a 3D wanderer: they keep out of its shape, or their lines would show through it.
  const overWanderer = Boolean(models.player && frame.player && !frame.playerFall && isOnScreen(view, frame.player, width, height));
  const s = overWanderer ? playerShape(frame) : null;
  if (s) {
    const clear = new Path2D();
    clear.rect(0, 0, width, height);
    clear.ellipse(s.x, s.y, s.rx, s.ry, 0, 0, Math.PI * 2);
    ctx.save();
    ctx.clip(clear, 'evenodd');
  }
  if (frame.stepRim?.length && size >= 8) {
    const rim = new Path2D();
    for (const h of frame.stepRim) addPoly(rim, hexPolygon(view, h, view.heightAt(h), 0.84));
    ctx.lineWidth = Math.max(1, size * 0.035);
    ctx.strokeStyle = 'rgba(245,235,192,0.27)';
    ctx.stroke(rim);
  }

  if (ui.hovered && !(ui.selected && hexEquals(ui.hovered, ui.selected))) {
    outlineTop(ctx, view, ui.hovered, 'rgba(255,224,145,0.17)', 'rgba(255,237,177,0.89)', Math.max(1.5, size * 0.045));
  }
  if (ui.selected) {
    outlineTop(ctx, view, ui.selected, 'rgba(194,163,90,0.24)', 'rgba(214,183,110,0.95)', Math.max(1.5, size * 0.09));
  }
  if (frame.player && isOnScreen(view, frame.player, width, height)) {
    // Under a 3D wanderer: no wash and a faint rim.
    if (models.player) outlineTop(ctx, view, frame.player, 'rgba(236,214,160,0)', 'rgba(236,214,160,0.2)', Math.max(1, size * 0.06));
    else outlineTop(ctx, view, frame.player, 'rgba(236,214,160,0.16)', 'rgba(236,214,160,0.6)', Math.max(1, size * 0.06));
  }
  // Like the rims, glass and roots stay behind the wanderer and any enemy bars.
  frame.drawWonders?.();
  drawRemains(ctx, frame, models.sites ? remainsAnchor : null);
  if (frame.route && frame.player) drawRoute(ctx, view, frame.player, frame.route.path, frame.route.mode);
  if (s) ctx.restore();

  if (frame.noWay) drawNoWayMarker(ctx, view, frame.noWay);
  if (frame.enemies) drawEnemies(ctx, view, frame.enemies.filter((e) => isOnScreen(view, e.position, width, height)), { bodies: !models.enemies, barLift: (type) => (ENEMY_MODEL_TOP[type] ?? 0.8) + 0.12 });
  if (frame.player && !models.player && isOnScreen(view, frame.player, width, height)) drawPlayer(ctx, view, frame.player, playerPoint(view, frame), frame.playerFall);
  if (s && !frame.inside) drawPlayerMark(ctx, size, s.x, s.y - s.ry);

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
  vignette.addColorStop(1, `rgba(0,0,0,${(0.5 + 0.14 * night).toFixed(3)})`);
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, width, height);
}

/**
 * Redraws the moving layers (water, and standing things when trees sway)
 * for time `t`, from the scene the last full frame left. Cheap enough to
 * run about 30 times a second.
 */
export function drawTiltAmbient(layers, scene, t) {
  const time = scene.motion ? t : 0;
  const w = layerContext(layers.water, scene.pxW, scene.pxH, scene.dpr);
  w.clearRect(0, 0, scene.width, scene.height);
  if (scene.waterScene) drawWater(w, scene, time);
  if (scene.sway || !scene.propsDrawn) {
    const p = layerContext(layers.props, scene.pxW, scene.pxH, scene.dpr);
    p.clearRect(0, 0, scene.width, scene.height);
    drawProps(p, scene, time);
    scene.propsDrawn = true;
  }
}

/** Whether the scene has anything that moves. */
export function tiltSceneMoves(scene) {
  return Boolean(scene && scene.motion && (scene.waterScene || scene.sway));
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
export function depthLevel(h, terrain, isKnownWater, has, terrainAt) {
  // Deep water beside shallows is a step lighter than open deep water.
  let shore = false;
  let shallow = false;
  for (const [dq, dr] of EDGE_NEIGHBOURS) {
    const n = { q: h.q + dq, r: h.r + dr };
    if (!has(n)) continue;
    if (!isKnownWater(n)) shore = true;
    else if (terrain === 'deepWater' && terrainAt(n) === 'shallowWater') shallow = true;
  }
  if (terrain === 'shallowWater') return shore ? 0 : 1;
  return shore || shallow ? 2 : 3;
}

/**
 * Everything about the water that does not change between ambient frames:
 * its outline, the blended depth colours, and where ripples, glints and
 * foam go. Null with no water in view.
 */
function prepareWater(frame, layers, { water, known, isKnownWater, stateAt, storm, has }) {
  const { view, width, height, tileAt } = frame;
  const shores = known.filter((h) => !isKnownWater(h)
    && EDGE_NEIGHBOURS.some(([dq, dr]) => isKnownWater({ q: h.q + dq, r: h.r + dr })));
  if (water.length === 0) return null;
  const palette = storm ? WATER_STORM : WATER_CALM;
  const terrainAt = (h) => tileAt(h).terrain;

  // The outline: water hexes, a little oversize so they reach under the land's inset edges.
  const region = new Path2D();
  const byColour = new Batch();
  const colourOf = (h, level) => {
    const c = COAST_WATER[tileAt(h).sea]?.colour ?? palette[level];
    return rgb(stateAt(h) === FOG.REMEMBERED ? mix(c, BG, 0.45) : c);
  };
  const levels = [];
  for (const h of water) {
    const poly = hexPolygon(view, h, 0, 1.04);
    addPoly(region, poly);
    const level = depthLevel(h, terrainAt(h), isKnownWater, has, terrainAt);
    levels.push(level);
    addPoly(byColour.get(colourOf(h, level)), poly);
  }
  // Shore land is coloured as shallows in the blend, so the water lightens towards every bank.
  for (const h of shores) addPoly(byColour.get(colourOf(h, 0)), hexPolygon(view, h, 0, 1.04));

  const lw = Math.max(1, Math.ceil(width * WATER_BLEND));
  const lh = Math.max(1, Math.ceil(height * WATER_BLEND));
  const blend = layers.blend;
  if (blend.width !== lw || blend.height !== lh) { blend.width = lw; blend.height = lh; }
  const lc = blend.getContext('2d');
  lc.setTransform(1, 0, 0, 1, 0, 0);
  lc.fillStyle = rgb(palette[1]);
  lc.fillRect(0, 0, lw, lh);
  lc.setTransform(WATER_BLEND, 0, 0, WATER_BLEND, 0, 0);
  byColour.fill(lc);

  // Ripples and glints: fixed spots per hex, animated in drawWater.
  const ripples = [];
  const glints = [];
  if (view.size >= 14) {
    const n = storm ? 3 : 2;
    water.forEach((h, i) => {
      const p = hexToPixel(h, BASE_HEX_SIZE);
      const dim = stateAt(h) === FOG.REMEMBERED ? 0.45 : 1;
      for (let j = 0; j < n; j++) {
        ripples.push({
          x: p.x + (hashCoords(h.q, h.r, 60 + j) - 0.5) * BASE_HEX_SIZE * 1.1,
          y: p.y + (hashCoords(h.q, h.r, 70 + j) - 0.5) * BASE_HEX_SIZE * 0.9,
          w: 0.22 + 0.16 * hashCoords(h.q, h.r, 80 + j),
          phase: hashCoords(h.q, h.r, 90 + j) * Math.PI * 2,
          dim,
        });
      }
      if (levels[i] >= 1 && dim === 1 && hashCoords(h.q, h.r, 95) > 0.35) {
        glints.push({
          x: p.x + (hashCoords(h.q, h.r, 96) - 0.5) * BASE_HEX_SIZE,
          y: p.y + (hashCoords(h.q, h.r, 97) - 0.5) * BASE_HEX_SIZE * 0.8,
          phase: hashCoords(h.q, h.r, 98) * Math.PI * 2,
          speed: 0.7 + 0.6 * hashCoords(h.q, h.r, 99),
        });
      }
    });
  }

  // Foam: every shore edge, in four groups that lap out of step with each other.
  const foam = [];
  for (const h of shores) {
    const dim = stateAt(h) === FOG.REMEMBERED;
    for (let i = 0; i < 6; i++) {
      const [dq, dr] = EDGE_NEIGHBOURS[i];
      if (!isKnownWater({ q: h.q + dq, r: h.r + dr })) continue;
      foam.push({ h, i, group: Math.floor(hashCoords(h.q * 7 + i, h.r, 140) * 4), dim });
    }
  }
  return { region, ripples, glints, foam, palette, blend, lw, lh };
}


function drawWater(ctx, scene, t) {
  const { view, height, storm, waterScene: ws } = scene;
  const { size } = view;
  ctx.save();
  ctx.clip(ws.region);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(ws.blend, 0, 0, ws.lw, ws.lh, 0, 0, ws.lw / WATER_BLEND, ws.lh / WATER_BLEND);

  // The sky, reflected more strongly towards the far edge.
  const sky = ctx.createLinearGradient(0, 0, 0, height * 0.6);
  sky.addColorStop(0, storm ? 'rgba(150,168,184,0.18)' : 'rgba(178,208,212,0.16)');
  sky.addColorStop(1, 'rgba(178,208,212,0)');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, scene.width, height);

  // Ripples drift back and forth and fade in and out, each on its own beat.
  if (ws.ripples.length) {
    const alphas = storm ? [0.12, 0.26, 0.42] : [0.1, 0.22, 0.36];
    const paths = [new Path2D(), new Path2D(), new Path2D(), new Path2D(), new Path2D(), new Path2D()];
    const drift = BASE_HEX_SIZE * (storm ? 0.22 : 0.12);
    const speed = storm ? 1.6 : 0.8;
    for (const r of ws.ripples) {
      const k = 0.5 + 0.5 * Math.sin(t * speed + r.phase);
      const bucket = Math.min(2, Math.floor(k * 3)) + (r.dim < 1 ? 3 : 0);
      const a = project(view, r.x + Math.sin(t * 0.4 * speed + r.phase * 1.3) * drift, r.y, 0);
      const w = r.w * size * a.s * (storm ? 1.25 : 1);
      const p = paths[bucket];
      p.moveTo(a.x - w, a.y);
      p.quadraticCurveTo(a.x, a.y - w * (storm ? 0.32 : 0.18), a.x + w, a.y);
    }
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(1, size * 0.035);
    paths.forEach((p, i) => {
      ctx.strokeStyle = `rgba(214,236,232,${alphas[i % 3] * (i >= 3 ? 0.45 : 1)})`;
      ctx.stroke(p);
    });
  }

  // Glints: brief flashes of light on open water (none under storm clouds).
  if (!storm && ws.glints.length) {
    const levels = [new Path2D(), new Path2D(), new Path2D()];
    for (const g of ws.glints) {
      const k = Math.max(0, Math.sin(t * g.speed + g.phase)) ** 10;
      if (k < 0.08) continue;
      const a = project(view, g.x, g.y, 0);
      const rx = size * a.s * (0.05 + 0.07 * k);
      const p = levels[Math.min(2, Math.floor(k * 3))];
      p.moveTo(a.x + rx, a.y);
      p.ellipse(a.x, a.y, rx, rx * 0.28, 0, 0, Math.PI * 2);
    }
    levels.forEach((p, i) => {
      ctx.fillStyle = `rgba(246,250,238,${0.3 + 0.3 * i})`;
      ctx.fill(p);
    });
  }
  ctx.restore();

  // Foam: a bright line at the water's edge, and bands that lap outwards and fade.
  ctx.lineCap = 'round';
  const edgeLine = (path, f, sc) => {
    const c1 = worldCorner(f.h, f.i, sc);
    const c2 = worldCorner(f.h, f.i + 1, sc);
    const a = project(view, c1.x, c1.y, 0);
    const b = project(view, c2.x, c2.y, 0);
    path.moveTo(a.x, a.y);
    path.lineTo(b.x, b.y);
  };
  for (let group = 0; group < 4; group++) {
    const k = 0.5 + 0.5 * Math.sin(t * (storm ? 1.7 : 1.05) + group * (Math.PI / 2));
    const sc = storm ? 1.05 + 0.13 * k : 1.03 + 0.08 * k;
    const band = new Path2D();
    for (const f of ws.foam) if (f.group === group && !f.dim) edgeLine(band, f, sc);
    ctx.lineWidth = Math.max(1, size * (0.08 + 0.1 * k) * (storm ? 1.4 : 1));
    ctx.strokeStyle = `rgba(234,244,240,${(storm ? 0.14 : 0.08) + (storm ? 0.22 : 0.16) * (1 - k)})`;
    ctx.stroke(band);
  }
  const line = new Path2D();
  const faint = new Path2D();
  for (const f of ws.foam) edgeLine(f.dim ? faint : line, f, 1.02);
  ctx.lineWidth = Math.max(1, size * (storm ? 0.08 : 0.06));
  ctx.strokeStyle = 'rgba(242,248,246,0.75)';
  ctx.stroke(line);
  ctx.strokeStyle = 'rgba(242,248,246,0.3)';
  ctx.stroke(faint);
}

function drawSlabs(ctx, frame, scene, { slabs, stateAt, tone, storm, rings }) {
  const groundOf = (tile) => (frame.crags?.(tile) ? cragColour(tileColour(tile)) : tileColour(tile));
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
  const details = new Batch();
  const patches = new Batch();
  const outline = size >= 10;
  // Is the hex `n` known ground of that terrain? (Peaks join into ranges, never towards ground not yet seen.)
  const has = frame.has ?? (() => true);
  const sameGround = (n, terrain) => has(n) && stateAt(n) !== FOG.UNKNOWN && tileAt(n)?.terrain === terrain;

  for (const r of order) {
    const row = rows.get(r).sort((a, b) => b.off - a.off);
    const edges = new Path2D();
    const standing = [];
    for (const { h, left } of row) {
      const st = stateAt(h);
      const unknown = st === FOG.UNKNOWN;
      const tile = unknown ? null : tileAt(h);
      const z = view.heightAt(h);
      const ring = unknown ? rings.get(fogKey(h.q, h.r)) : 0;
      let top = unknown
        ? mix(UNKNOWN_TOP, BG, unknownVeil(ring))
        : tone(groundOf(tile));
      if (st === FOG.REMEMBERED) top = mix(top, BG, REMEMBERED_MIX);
      let side = top;
      if (!unknown) {
        side = tone(mix(groundOf(tile), SOIL, SOIL_MIX[tile.terrain] ?? 0));
        if (st === FOG.REMEMBERED) side = mix(side, BG, REMEMBERED_MIX);
      }
      const inset = unknown ? 0.92 : 0.965;
      const topPoly = hexPolygon(view, h, z, inset);
      const basePoly = hexPolygon(view, h, 0, inset);
      // Faces towards the camera: down-right and down-left always, and the side facing the centre.
      for (const i of [left ? 0 : 3, 1, 2]) {
        const j = (i + 1) % 6;
        addPoly(faces.get(rgb(scale(side, FACE_SHADE[i]))), [topPoly[i], topPoly[j], basePoly[j], basePoly[i]]);
      }
      addPoly(tops.get(rgb(top)), topPoly);
      if (outline && ring <= 2) addPoly(edges, topPoly);
      if (!unknown && size >= PROP_MIN_SIZE) {
        // (The washes are greens: only for the green country.)
        if (size >= WASH_MIN_SIZE && (tile.country ?? 'greenwood') === 'greenwood') addWashes(patches, view, h, tile, z);
        addGround(details, view, h, tile, z, st, tone, storm);
        scene.trees += addStanding(standing, view, h, tile, z, st, tone, sameGround);
      }
    }
    faces.fill(ctx);
    tops.fill(ctx);
    if (outline) {
      ctx.lineWidth = Math.max(0.6, size * 0.025);
      ctx.strokeStyle = 'rgba(236,230,212,0.08)';
      ctx.stroke(edges);
    }
    patches.fill(ctx);
    details.fill(ctx);
    if (standing.length) scene.propRows.push(standing);
  }
}

/** Washes of lighter, darker, drier and lusher ground within the hex (groundWash.js), on the slab's top. */
function addWashes(batch, view, h, tile, z) {
  const list = groundWashes(tile);
  if (!list.length) return;
  const p = hexToPixel(h, BASE_HEX_SIZE);
  for (const { wash, points } of list) {
    const path = batch.get(WASH_COLOURS[wash]);
    for (let i = 0; i < points.length; i++) {
      const at = project(view, p.x + points[i][0] * BASE_HEX_SIZE, p.y + points[i][1] * BASE_HEX_SIZE, z);
      if (i) path.lineTo(at.x, at.y); else path.moveTo(at.x, at.y);
    }
  }
}

/** Grass and pebbles: flat on the ground, drawn once per frame. */
function addGround(batch, view, h, tile, z, st, tone, storm) {
  const { size } = view;
  const dim = (c) => rgb(st === FOG.REMEMBERED ? mix(tone(c), BG, REMEMBERED_MIX) : tone(c));
  const p = hexToPixel(h, BASE_HEX_SIZE);
  const at = (ox, oy) => project(view, p.x + ox * BASE_HEX_SIZE, p.y + oy * BASE_HEX_SIZE, z);
  const j = (salt) => hashCoords(h.q, h.r, salt) - 0.5;
  if (tile.terrain === 'grassland' && size >= 22 && st === FOG.VISIBLE) {
    // Clumps in the light and in shade: two greens give the sward some depth.
    const green = (tile.country ?? 'greenwood') === 'greenwood';
    const blades = [batch.get(dim(green ? [112, 150, 66] : scale(tileColour(tile), 1.35))), batch.get(dim(green ? [38, 66, 30] : scale(tileColour(tile), 0.66)))];
    for (let i = 0; i < 5; i++) {
      const blade = blades[i % 2];
      const b = at(j(80 + i) * 1.1, j(90 + i) * 0.9);
      const u = size * b.s / 32;
      const L = (storm ? 0.16 : 0) * 30 * u;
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

const TREE_SLOTS = {
  forest: [[0.02, -0.34], [-0.34, 0.08], [0.32, 0.18]],
  denseForest: [[-0.18, -0.36], [0.22, -0.32], [-0.42, 0.04], [0.4, 0.06], [0.0, 0.32]],
};
const SHADOW = 'rgba(6,12,8,0.3)';
/** The six neighbours (axial): east, south-east, south-west, west, north-west, north-east. */
const RANGE_WAYS = [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]];
/** Ridge peaks stand towards the east and the two nearer neighbours: the index into RANGE_WAYS, and where (in hex sizes). */
export const RIDGE_WAYS = [[0, 0.87, 0], [2, -0.43, 0.75], [1, 0.43, 0.75]];

/**
 * The tree a country grows (countryLook.js), as near as this view can draw it: `{ round, colour }`, a round crown or
 * a spire in its colour. Null in the green country, whose trees are the ones drawn here. `a`, `b`: its chances, 0…1.
 */
function ownTree(tile, a, b) {
  if ((tile.country ?? 'greenwood') === 'greenwood') return null;
  const { mix: kinds } = countryLook(tile.country).trees[tile.terrain];
  let t = kinds[0];
  for (t of kinds) { a -= t.share; if (a < 0) break; }
  return { round: !['snowpine', 'dead', 'stump'].includes(t.kind), colour: t.kind === 'snowpine' ? [176, 194, 214] : t.colours[Math.floor(b * 0.999 * t.colours.length)] };
}

/**
 * Trees, rocks and peaks standing on a tile, as items for drawProps (which
 * draws them each ambient frame, trees swaying). Returns how many trees.
 */
function addStanding(items, view, h, tile, z, st, tone, sameGround) {
  const { size } = view;
  const full = size >= FULL_PROP_SIZE;
  const dim = (c) => rgb(st === FOG.REMEMBERED ? mix(tone(c), BG, REMEMBERED_MIX) : tone(c));
  const p = hexToPixel(h, BASE_HEX_SIZE);
  const at = (ox, oy) => project(view, p.x + ox * BASE_HEX_SIZE, p.y + oy * BASE_HEX_SIZE, z);
  const j = (salt) => hashCoords(h.q, h.r, salt) - 0.5;
  const terrain = tile.terrain;

  if (terrain === 'forest' || terrain === 'denseForest') {
    const dense = terrain === 'denseForest';
    let slots = TREE_SLOTS[terrain];
    if (!full) slots = slots.slice(0, dense ? 2 : 1);
    slots = [...slots].sort((a, b) => a[1] - b[1]);
    for (let i = 0; i < slots.length; i++) {
      const [ox, oy] = slots[i];
      const b = at(ox + j(10 + i) * 0.14, oy + j(20 + i) * 0.1);
      const u = (size * b.s * (0.85 + 0.35 * (j(30 + i) + 0.5)) / 32) * (dense ? 1.12 : 1);
      // A forest mixes pines and broadleaf trees; dense forest is all dark pines.
      const broad = !dense && full && j(45 + i) > 0.05;
      const tint = 0.9 + 0.2 * (j(50 + i) + 0.5) > 1.03 ? 1.1 : j(50 + i) < -0.2 ? 0.9 : 1;
      const own = ownTree(tile, j(45 + i) + 0.5, j(47 + i) + 0.5);
      const colours = own
        ? { dark: dim(scale(own.colour, 0.6 * tint)), lit: dim(scale(own.colour, tint)), hi: dim(scale(own.colour, 1.3 * tint)) }
        : broad
        ? { dark: dim(scale([38, 76, 38], tint)), lit: dim(scale([70, 116, 50], tint)), hi: dim(scale([104, 146, 66], tint)) }
        : dense
          ? { lit: dim(scale([36, 78, 48], tint)), dark: dim(scale([18, 44, 32], tint)) }
          : { lit: dim(scale([48, 96, 54], tint)), dark: dim(scale([24, 58, 38], tint)) };
      items.push({
        kind: (own ? own.round : broad) ? 'broad' : 'pine', x: b.x, y: b.y, u, full,
        phase: (j(40 + i) + 0.5) * Math.PI * 2, trunk: dim([58, 40, 28]), ...colours,
      });
    }
    return slots.length;
  }
  if (terrain === 'rocky' || terrain === 'mountains' || (terrain === 'hills' && j(5) > 0)) {
    const big = terrain === 'mountains';
    const stone = countryLook(tile.country)?.stone ?? (big ? [118, 116, 110] : [112, 106, 94]);
    const rocks = big ? [[-0.05, 0.05, 1.7]] : terrain === 'rocky' ? [[-0.2, -0.05, 0.85], [0.28, 0.2, 0.6]] : [[0.1, 0.05, 0.55]];
    if (big) {
      // A range, not single peaks: a peak deep in the mountains stands taller, and a lower
      // one stands on the edge to each mountain hex beside and in front, closing the gap.
      const joined = RANGE_WAYS.map(([dq, dr]) => sameGround({ q: h.q + dq, r: h.r + dr }, 'mountains'));
      const among = joined.filter(Boolean).length;
      rocks[0][2] = 1.35 + 0.14 * among + 0.5 * (j(6) + 0.5);
      RIDGE_WAYS.forEach(([way, ox, oy], i) => {
        if (joined[way]) rocks.push([ox + j(60 + i) * 0.3, oy + j(63 + i) * 0.12, 1.0 + 0.7 * (j(66 + i) + 0.5)]);
      });
      if (full && !joined[1] && !joined[2]) rocks.push([0.38, 0.28, 0.75]);
      rocks.sort((p, q) => p[1] - q[1]);
    }
    for (const [ox, oy, k] of rocks) {
      const b = at(ox + (big ? 0 : j(50) * 0.1), oy);
      items.push({
        kind: 'rock', x: b.x, y: b.y, u: size * b.s * k / 32, big,
        light: dim(scale(stone, 1.16)), mid: dim(scale(stone, 0.86)), dark: dim(scale(stone, 0.58)), snow: dim([226, 230, 232]),
      });
    }
  }
  return 0;
}

/** How far a tree's top leans at time t (in hex sizes): a gentle sway, or a gusting storm. */
function windLean(t, phase, storm) {
  if (storm) return 0.15 + 0.06 * Math.sin(t * 1.9 + phase) + 0.05 * Math.sin(t * 0.37 + phase * 0.2);
  return 0.03 * Math.sin(t * 1.25 + phase) + 0.012 * Math.sin(t * 0.5 + phase * 0.7);
}

function drawProps(ctx, scene, t) {
  const { storm, view } = scene;
  const size = view.size;
  for (const row of scene.propRows) {
    const batch = new Batch();
    batch.get(SHADOW);
    for (const it of row) {
      const { x, y, u } = it;
      if (it.kind === 'rock') {
        const w = 20 * u;
        const ht = 28 * u * (it.big ? 1.25 : 1);
        const peak = { x: x - w * 0.15, y: y - ht };
        const ridge = { x: x + w * 0.1, y: y - ht * 0.5 };
        const shoulder = { x: x + w * 0.6, y: y - ht * 0.62 };
        addPoly(batch.get(it.light), [{ x: x - w, y }, peak, ridge, { x, y: y + 2 * u }]);
        addPoly(batch.get(it.mid), [peak, shoulder, ridge]);
        addPoly(batch.get(it.dark), [{ x, y: y + 2 * u }, ridge, shoulder, { x: x + w, y }]);
        if (it.big) {
          addPoly(batch.get(it.snow), [
            { x: peak.x - w * 0.22, y: peak.y + ht * 0.24 }, peak, { x: peak.x + w * 0.24, y: peak.y + ht * 0.2 }, { x: peak.x, y: peak.y + ht * 0.3 },
          ]);
        }
        continue;
      }
      const sway = (scene.sway ? windLean(t, it.phase, storm) : storm ? 0.15 : 0) * size * (u * 32 / size);
      const shadow = batch.get(SHADOW);
      shadow.moveTo(x + 15 * u, y + 1 * u);
      shadow.ellipse(x + 3 * u, y + 1 * u, 13 * u, 4.5 * u, 0, 0, Math.PI * 2);
      addPoly(batch.get(it.trunk), [
        { x: x - 2.2 * u, y }, { x: x + 2.2 * u, y },
        { x: x + 2.2 * u + sway * 0.12, y: y - 9 * u }, { x: x - 2.2 * u + sway * 0.12, y: y - 9 * u },
      ]);
      if (it.kind === 'broad') {
        // A round crown: a dark mass, a lit side and a highlight, swaying as one.
        const cx = x + sway * 0.7;
        const cy = y - 20 * u;
        const blob = (path, ox, oy, rx, ry) => {
          path.moveTo(cx + ox + rx, cy + oy);
          path.ellipse(cx + ox, cy + oy, rx, ry, 0, 0, Math.PI * 2);
        };
        const dark = batch.get(it.dark);
        blob(dark, 0, 0, 12.5 * u, 11 * u);
        blob(dark, 6 * u, 3 * u, 8 * u, 7 * u);
        blob(batch.get(it.lit), -3 * u, -3 * u, 9 * u, 8 * u);
        blob(batch.get(it.hi), -5.5 * u, -6.5 * u, 4 * u, 3.4 * u);
        continue;
      }
      const tiers = it.full ? [[15, 5, 24], [12, 15, 34], [8.5, 25, 44]] : [[13, 5, 26], [9, 16, 38]];
      tiers.forEach(([w, y0, y1], k) => {
        const L = sway * (k + 1) / tiers.length;
        const base = y - y0 * u;
        const apex = { x: x + L, y: y - y1 * u };
        const mid = { x: x + L * 0.5, y: base + 2 * u };
        addPoly(batch.get(it.lit), [{ x: x - w * u + L * 0.5, y: base }, apex, mid]);
        addPoly(batch.get(it.dark), [mid, apex, { x: x + w * u + L * 0.5, y: base }]);
      });
    }
    batch.fill(ctx);
  }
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
