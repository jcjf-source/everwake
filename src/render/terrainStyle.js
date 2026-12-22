/**
 * Terrain presentation: base colours and shading. Gameplay properties live
 * in src/data/terrain.js; this file is purely visual.
 */
import { TERRAIN_IDS, INTERIOR_TERRAIN_IDS } from '../data/terrain.js';
import { hashCoords } from '../core/hash.js';
import { createNoise2D } from '../world/noise.js';
import { countryLook, groundColour } from './countryLook.js';
import { shoreColour, COAST_WATER } from './coastStyle.js';

/** Base colour per terrain id: deep greens, warm earth and stone, dark water. */
export const TERRAIN_COLORS = Object.freeze({
  deepWater: [30, 48, 60],
  shallowWater: [52, 78, 86],
  sand: [146, 126, 84],
  grassland: [62, 94, 46],
  forest: [40, 70, 40],
  denseForest: [24, 48, 32],
  hills: [92, 98, 52],
  rocky: [102, 90, 74],
  mountains: [104, 104, 102],
  // Under ground (data/terrain.js INTERIOR_TERRAIN): damp stone underfoot, and rock that is nearly the dark itself.
  caveFloor: [96, 90, 84],
  caveWall: [44, 46, 54],
  // Inside a ruin: worn flagstones, and the dark earth and fallen stone its walls stand in.
  ruinFloor: [132, 125, 111],
  ruinWall: [66, 60, 52],
});

/** Every terrain drawn: the land's, then the ones under ground. */
const DRAWN_IDS = Object.freeze([...TERRAIN_IDS, ...INTERIOR_TERRAIN_IDS]);

/** Brightness steps; the middle one is the base colour. */
export const SHADES = Object.freeze([0.8, 0.9, 1, 1.09, 1.18]);

/**
 * Tints, as red, green and blue factors: a cooler, lusher cast, the base
 * colour, and a drier, yellower one. The middle one is the base colour.
 */
export const TINTS = Object.freeze([[0.9, 1.01, 1.02], [1, 1, 1], [1.08, 1.02, 0.9]]);

/** Terrains whose colour does not drift between lush and dry. */
const UNTINTED = new Set(['deepWater', 'shallowWater', 'mountains', 'caveFloor', 'caveWall', 'ruinFloor', 'ruinWall']);

/** One CSS colour per (terrain, tint, shade) bucket, in TERRAIN_IDS order and then INTERIOR_TERRAIN_IDS; the shade is the index modulo SHADES.length. */
export const TERRAIN_PALETTE = Object.freeze(
  DRAWN_IDS.flatMap((id) => {
    const [r, g, b] = TERRAIN_COLORS[id];
    const channel = (v) => Math.min(255, Math.round(v));
    return TINTS.flatMap(([tr, tg, tb]) => SHADES.map((s) => `rgb(${channel(r * s * tr)},${channel(g * s * tg)},${channel(b * s * tb)})`));
  }),
);

const TERRAIN_INDEX = Object.freeze(Object.fromEntries(DRAWN_IDS.map((id, i) => [id, i])));

// Looks only: the same for every world. Patches of light and dark a few hexes across, and wider drifts between lush and dry.
const patchNoise = createNoise2D(4021);
const dryNoise = createNoise2D(977);
const SQRT3 = Math.sqrt(3);
/** Tiles of a world are kept, so each one's bucket is worked out once. */
const known = new WeakMap();

/**
 * Palette bucket for a tile: terrain colour, shaded by elevation (relief)
 * and by soft patches that run across several hexes, with a little per-hex
 * variation; and tinted lusher or drier in wider drifts. Neighbouring hexes
 * mostly differ by a step, so the ground reads as land and not as a
 * chequerboard. Deterministic per tile.
 */
export function tilePaletteIndex(tile) {
  const had = known.get(tile);
  if (had !== undefined) return had;
  const x = SQRT3 * (tile.q + tile.r / 2);
  const y = 1.5 * tile.r;
  const relief = (tile.elevation - 0.5) * 5; // roughly -2.5..2.5
  const patches = patchNoise(x * 0.17, y * 0.17) + 0.5 * patchNoise(x * 0.43 + 31.7, y * 0.43 - 12.3);
  const jitter = (hashCoords(tile.q, tile.r, 3) - 0.5) * 0.3;
  const shade = Math.max(0, Math.min(SHADES.length - 1, Math.round(2 + relief * 0.6 + patches * 1.1 + jitter)));
  const dry = dryNoise(x * 0.09 + 40.2, y * 0.09 - 17.6) + (hashCoords(tile.q, tile.r, 4) - 0.5) * 0.12;
  const tint = UNTINTED.has(tile.terrain) ? 1 : dry < -0.2 ? 0 : dry > 0.2 ? 2 : 1;
  const index = (TERRAIN_INDEX[tile.terrain] * TINTS.length + tint) * SHADES.length + shade;
  if (Object.isFrozen(tile)) known.set(tile, index);
  return index;
}

/**
 * The CSS colour a tile is filled with in the flat view and on the Map dialog: its bucket's in TERRAIN_PALETTE, or in
 * a country that colours its ground otherwise (countryLook.js), the same shade and drift of that. Each worked out once.
 */
export function tileFill(tile) {
  if (tile.sea) return `rgb(${COAST_WATER[tile.sea].colour.join(',')})`;
  const index = tilePaletteIndex(tile);
  const base = tile.island ? shoreColour(tile) : groundColour(tile.terrain, tile.country);
  if (!base) return TERRAIN_PALETTE[index];
  const key = `${tile.island ? 'coast:'+tile.island : tile.country}|${index}`;
  let fill = countryFills.get(key);
  if (!fill) {
    const shade = SHADES[index % SHADES.length];
    const drift = tile.island ? 0.65 : countryLook(tile.country).tint;
    fill = `rgb(${base.map((v, i) => Math.min(255, Math.round(v * shade * (1 + (tileTint(tile)[i] - 1) * drift)))).join(',')})`;
    countryFills.set(key, fill);
  }
  return fill;
}
const countryFills = new Map();

/** A tile's tint (TINTS), as red, green and blue factors: lusher, plain or drier. */
export const tileTint = (tile) => TINTS[Math.floor(tilePaletteIndex(tile) / SHADES.length) % TINTS.length];
