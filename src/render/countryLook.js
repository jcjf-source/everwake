/**
 * How each country of the land looks (data/countries.js says what it is):
 * the one table of the colours of its ground and water, the trees and small
 * things that grow on it, its light, and what drifts in its air. A look
 * only: nothing in play reads it.
 *
 * Read by glTerrain.js (the WebGL map and the backdrop of a fight),
 * countryGround.js (the ground's pattern, by `ground kind`), countryAir.js
 * (particles, mist, haze) and tiltRenderer.js and gridRenderer.js (the 2D
 * views, which take the colours only).
 *
 * A country's look:
 *  - `ground`: the colour (sRGB 0…255) of each terrain there; one not named
 *    is terrainStyle.js TERRAIN_COLORS'. `tint`: how far the drifts between
 *    lush and dry (terrainStyle.js TINTS) are let show, 0…1;
 *  - `water`: `near` and `far`, the colours by a shore and out in the deep;
 *    `ice` (0…1: frozen over), `mist` (lying on it, and how still it is),
 *    `glow` (the colour of the lights in it, if any), `litter` (leaves afloat);
 *  - `stone`: the colour of its rocks; `snow`: how much snow its peaks carry
 *    (1 as ever, 2 every ledge, 0 none);
 *  - `trees`: by terrain, `n` a hex (about: clearings and thickets come of
 *    themselves, glTerrain.js), and `mix`, a list of kinds (countryProps.js)
 *    with a `share` each, their colours, and their heights
 *    (`low` + `rise`·u + `giant`·u⁴, u even in 0…1) and `wide`th;
 *  - `lone`: what stands alone on open ground, and how often;
 *  - `strew`: small things on the ground: `n` a hex at most, where the
 *    country's patches (`patch`: the share of the ground they keep to) say;
 *  - `pieces`: set pieces: now and then (`chance`, of a hex of `on`) several
 *    things put together, each `[prop, x, z, width, height, depth, turn, colour]`
 *    in hex sizes and turns;
 *  - `light`: what it does to the day (glTerrain.js `mood`): the colour the
 *    sun, the sky and the light off the ground take towards (and by how much:
 *    `…K`), how strong the sun and the sky are (`power`, `hemi`), the murk
 *    ground out of sight sinks into (`bg`), the `haze` over the far land, the
 *    `mist` low over the ground and the `ray`s of the sun (countryAir.js);
 *  - `air`: two kinds of thing adrift (countryAir.js).
 */
import { COUNTRY_IDS } from '../data/countries.js';

const deep = (o) => { if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); Object.values(o).forEach(deep); } return o; };

const GREENS = [[70, 124, 46], [92, 142, 52], [54, 106, 50], [112, 146, 58]];
const PINES = [[38, 84, 48], [46, 94, 46], [32, 74, 50]];
const FIRE = [[196, 62, 24], [224, 108, 26], [232, 158, 38], [168, 38, 26], [214, 132, 30], [236, 182, 58]];
const GOLD = [[238, 186, 54], [230, 160, 40], [244, 204, 84]];
const BOG_WOOD = [[84, 80, 68], [70, 68, 58], [98, 92, 76]];
const MOSS = [[92, 112, 44], [74, 98, 42], [112, 122, 50]];
const CHAR = [[26, 23, 24], [34, 30, 30], [20, 18, 20]];
const SNOWPINE = [[46, 78, 82], [38, 68, 78], [56, 88, 88]];
const CAPS = [[74, 52, 118], [46, 80, 118], [36, 100, 108], [92, 54, 108], [56, 58, 120], [40, 92, 112]];
const SNOW = [206, 220, 236];

export const COUNTRY_LOOKS = deep({
  greenwood: {
    ground: { grassland: [78, 122, 44], forest: [56, 94, 38], denseForest: [38, 70, 38], hills: [118, 128, 56], rocky: [116, 104, 82], sand: [170, 148, 98], mountains: [116, 116, 112] },
    tint: 1,
    water: { near: [78, 148, 142], far: [30, 70, 90], ice: 0, mist: 0, glow: [0, 0, 0], litter: 0 },
    stone: [124, 120, 108], snow: 1,
    trees: {
      forest: { n: 6, mix: [
        { kind: 'broad', share: 0.4, colours: GREENS, low: 0.52, rise: 0.75, giant: 1.1, wide: 1.05 },
        { kind: 'oak', share: 0.14, colours: GREENS, low: 0.8, rise: 0.5, giant: 0.9, wide: 1 },
        { kind: 'pine', share: 0.46, colours: PINES, low: 0.52, rise: 0.75, giant: 1.6, wide: 1 },
      ] },
      denseForest: { n: 8, mix: [
        { kind: 'pine', share: 0.9, colours: PINES, low: 0.6, rise: 0.85, giant: 2, wide: 1 },
        { kind: 'broad', share: 0.1, colours: GREENS, low: 0.5, rise: 0.5, giant: 0.5, wide: 1 },
      ] },
    },
    lone: { chance: 0.18, mix: [{ kind: 'broad', share: 0.7, colours: GREENS, low: 0.56, rise: 0.45, giant: 0.7, wide: 1 }, { kind: 'oak', share: 0.3, colours: GREENS, low: 0.8, rise: 0.4, giant: 0.6, wide: 1 }] },
    strew: [
      { prop: 'tuft', on: ['grassland', 'hills', 'forest'], n: 5, patch: 0.75, colours: [[104, 146, 54], [126, 158, 62], [82, 124, 48]], size: [0.5, 0.9] },
      { prop: 'flower', on: ['grassland', 'hills'], n: 5, patch: 0.3, colours: [[244, 232, 170], [236, 196, 70], [214, 140, 196], [240, 240, 236]], size: [0.6, 1] },
    ],
    pieces: [
      { on: ['forest', 'grassland'], chance: 0.045, parts: [['log', 0.1, 0.1, 0.95, 0.95, 0.95, 0.1, [88, 74, 48]], ['tuft', 0.4, 0.3, 0.8, 0.8, 0.8, 0, [98, 146, 54]], ['flower', -0.3, 0.35, 0.9, 0.9, 0.9, 0.3, [244, 232, 170]]] },
    ],
    light: {
      sun: [255, 226, 168], sunK: 0.3, power: 1.1, sky: [168, 200, 190], skyK: 0.35, hemi: 1.2, low: [58, 70, 36], lowK: 0.7,
      bg: [16, 25, 22], haze: [150, 186, 160], hazeK: 0.1, mist: [196, 214, 190], mistK: 0, ray: [255, 232, 160], rayK: 0.07,
    },
    air: [
      { shape: 'dot', share: 0.62, colour: [255, 236, 160], size: 0.05, glow: 1, day: 0.5, night: 0.1, drift: [0.1, 0.02], rise: 0.03, band: 2.2, swirl: 0.3, twinkle: 0.5 },
      { shape: 'glow', share: 0.38, colour: [196, 255, 96], size: 0.62, glow: 1, day: 0.12, night: 1, drift: [0.02, 0.03], rise: 0.015, band: 0.9, swirl: 0.55, twinkle: 1 },
    ],
    count: 0.5,
  },

  emberwood: {
    ground: { grassland: [158, 112, 46], forest: [140, 80, 36], denseForest: [112, 58, 32], hills: [170, 130, 56], rocky: [126, 96, 72], sand: [172, 136, 84], mountains: [122, 106, 94] },
    tint: 0.8,
    water: { near: [96, 124, 104], far: [36, 56, 62], ice: 0, mist: 0.1, glow: [0, 0, 0], litter: 0.5 },
    stone: [128, 108, 88], snow: 0.6,
    trees: {
      forest: { n: 6, mix: [
        { kind: 'broad', share: 0.5, colours: FIRE, low: 0.56, rise: 0.7, giant: 1, wide: 1.1 },
        { kind: 'oak', share: 0.22, colours: FIRE, low: 0.85, rise: 0.5, giant: 0.9, wide: 1.05 },
        { kind: 'birch', share: 0.28, colours: GOLD, low: 0.8, rise: 0.6, giant: 0.7, wide: 1 },
      ] },
      denseForest: { n: 8, mix: [
        { kind: 'oak', share: 0.4, colours: [[168, 38, 26], [196, 62, 24], [142, 34, 30]], low: 0.9, rise: 0.6, giant: 1, wide: 1 },
        { kind: 'birch', share: 0.28, colours: GOLD, low: 0.9, rise: 0.7, giant: 0.8, wide: 1 },
        { kind: 'broad', share: 0.32, colours: FIRE, low: 0.6, rise: 0.8, giant: 1, wide: 1 },
      ] },
    },
    lone: { chance: 0.24, mix: [{ kind: 'oak', share: 0.5, colours: FIRE, low: 0.8, rise: 0.5, giant: 0.8, wide: 1 }, { kind: 'birch', share: 0.5, colours: GOLD, low: 0.7, rise: 0.5, giant: 0.5, wide: 1 }] },
    strew: [
      { prop: 'tuft', on: ['grassland', 'hills', 'forest'], n: 4, patch: 0.6, colours: [[196, 150, 62], [178, 116, 48], [214, 172, 84]], size: [0.5, 0.9] },
      { prop: 'mound', on: ['forest', 'denseForest', 'grassland'], n: 2, patch: 0.35, colours: [[190, 78, 28], [216, 134, 36], [160, 52, 28]], size: [0.2, 0.36], flat: 0.55 },
    ],
    pieces: [
      { on: ['forest', 'grassland'], chance: 0.05, parts: [['log', 0, 0.15, 1, 1, 1, 0.12, [92, 64, 44]], ['mound', 0.35, -0.2, 0.42, 0.2, 0.36, 0.2, [214, 128, 34]], ['mound', -0.4, 0.1, 0.3, 0.16, 0.3, 0, [178, 54, 26]]] },
    ],
    light: {
      sun: [255, 178, 92], sunK: 0.62, power: 1.14, sky: [214, 176, 140], skyK: 0.5, hemi: 1.05, low: [104, 58, 28], lowK: 0.8,
      bg: [30, 18, 14], haze: [244, 156, 78], hazeK: 0.2, mist: [240, 180, 110], mistK: 0, ray: [255, 188, 92], rayK: 0.26,
    },
    air: [
      { shape: 'leaf', share: 0.72, colour: [232, 120, 34], colour2: [240, 188, 66], size: 0.2, glow: 0, day: 1, night: 0.5, drift: [0.5, 0.16], rise: -0.11, band: 3, swirl: 0.35, twinkle: 0 },
      { shape: 'dot', share: 0.28, colour: [255, 200, 110], size: 0.05, glow: 1, day: 0.7, night: 0.25, drift: [0.14, 0.02], rise: 0.02, band: 2, swirl: 0.3, twinkle: 0.6 },
    ],
    count: 0.5,
  },

  drownmoor: {
    ground: { grassland: [72, 84, 46], forest: [54, 66, 42], denseForest: [40, 52, 38], hills: [90, 94, 54], rocky: [78, 80, 68], sand: [76, 70, 52], mountains: [88, 94, 88] },
    tint: 0.7,
    water: { near: [34, 44, 34], far: [10, 14, 14], ice: 0, mist: 1, glow: [40, 96, 70], litter: 0 },
    stone: [86, 90, 78], snow: 0,
    trees: {
      forest: { n: 4, mix: [
        { kind: 'dead', share: 0.82, colours: BOG_WOOD, low: 0.7, rise: 0.7, giant: 1, wide: 1.1 },
        { kind: 'stump', share: 0.18, colours: BOG_WOOD, low: 0.5, rise: 0.4, giant: 0, wide: 1.2 },
      ] },
      denseForest: { n: 6, mix: [
        { kind: 'dead', share: 0.86, colours: BOG_WOOD, low: 0.9, rise: 0.9, giant: 1.1, wide: 1 },
        { kind: 'bent', share: 0.14, colours: [[58, 70, 42], [70, 80, 44]], low: 0.7, rise: 0.5, giant: 0.4, wide: 1 },
      ] },
    },
    lone: { chance: 0.2, mix: [{ kind: 'dead', share: 1, colours: BOG_WOOD, low: 0.8, rise: 0.6, giant: 0.7, wide: 1.1 }] },
    strew: [
      { prop: 'reed', on: ['grassland', 'sand', 'forest'], n: 4, patch: 0.55, colours: [[134, 132, 70], [112, 118, 62], [154, 144, 84]], size: [0.6, 1.1], shore: 3 },
      { prop: 'mound', on: ['grassland', 'forest', 'denseForest', 'hills'], n: 3, patch: 0.5, colours: MOSS, size: [0.16, 0.36], flat: 0.7 },
    ],
    pieces: [
      { on: ['grassland', 'forest'], chance: 0.06, parts: [['log', 0, 0, 1.1, 1.1, 1.1, 0.4, [72, 70, 58]], ['mound', 0.4, 0.2, 0.36, 0.24, 0.32, 0, [104, 122, 48]], ['reed', -0.42, 0.18, 1, 1, 1, 0, [140, 136, 74]], ['stump', 0.1, -0.45, 0.8, 0.7, 0.8, 0.2, [80, 76, 62]]] },
    ],
    light: {
      sun: [204, 214, 168], sunK: 0.7, power: 0.8, sky: [136, 162, 142], skyK: 0.75, hemi: 1.45, low: [40, 50, 34], lowK: 0.8,
      bg: [14, 22, 19], haze: [142, 162, 142], hazeK: 0.34, mist: [156, 176, 154], mistK: 0.42, ray: [200, 220, 170], rayK: 0.03,
    },
    air: [
      { shape: 'glow', share: 0.2, colour: [150, 255, 190], size: 1.35, glow: 1, day: 0.6, night: 1, drift: [0.03, 0.02], rise: 0.004, band: 0.8, swirl: 0.8, twinkle: 1 },
      { shape: 'dot', share: 0.8, colour: [170, 186, 140], size: 0.045, glow: 0.4, day: 0.4, night: 0.25, drift: [0.06, 0.03], rise: 0.01, band: 1.2, swirl: 0.6, twinkle: 0.3 },
    ],
    count: 0.45,
  },

  barrowdowns: {
    ground: { grassland: [128, 130, 88], forest: [98, 104, 70], denseForest: [78, 86, 66], hills: [124, 116, 96], rocky: [136, 134, 132], sand: [182, 174, 148], mountains: [134, 136, 142] },
    tint: 0.4,
    water: { near: [128, 142, 150], far: [56, 66, 78], ice: 0, mist: 0.15, glow: [0, 0, 0], litter: 0 },
    stone: [122, 124, 128], snow: 0.8,
    trees: {
      forest: { n: 3, mix: [{ kind: 'bent', share: 1, colours: [[84, 98, 62], [98, 106, 70], [74, 88, 64]], low: 0.6, rise: 0.5, giant: 0.5, wide: 1.1 }] },
      denseForest: { n: 5, mix: [{ kind: 'bent', share: 0.8, colours: [[70, 88, 62], [80, 94, 66]], low: 0.7, rise: 0.6, giant: 0.5, wide: 1.1 }, { kind: 'dead', share: 0.2, colours: [[122, 116, 106]], low: 0.7, rise: 0.5, giant: 0.3, wide: 1 }] },
    },
    lone: { chance: 0.05, mix: [{ kind: 'bent', share: 1, colours: [[86, 98, 62], [100, 104, 68]], low: 0.7, rise: 0.5, giant: 0.5, wide: 1.15 }] },
    strew: [
      { prop: 'heather', on: ['grassland', 'hills', 'forest', 'rocky'], n: 7, patch: 0.5, colours: [[122, 76, 124], [140, 92, 138], [98, 62, 106], [150, 110, 142]], size: [0.6, 1.2] },
      { prop: 'tuft', on: ['grassland', 'hills', 'forest'], n: 4, patch: 0.8, other: true, colours: [[196, 190, 140], [178, 176, 124], [210, 200, 156]], size: [0.7, 1.2] },
      { prop: 'stone', on: ['grassland', 'hills'], n: 1, patch: 0.14, colours: [[146, 148, 150], [128, 132, 134]], size: [0.5, 1.05] },
    ],
    pieces: [
      // A long mound, kerbed with stones.
      { on: ['grassland', 'hills'], chance: 0.085, parts: [['mound', 0, 0, 0.84, 0.3, 0.4, 0, [112, 120, 72]], ['stone', 0.76, -0.1, 0.62, 0.55, 0.62, 0.1, [148, 150, 152]], ['stone', 0.7, 0.2, 0.6, 0.42, 0.6, 0.3, [136, 138, 142]], ['stone', -0.6, 0.42, 0.5, 0.3, 0.5, 0.6, [140, 142, 146]], ['heather', -0.2, 0.5, 0.9, 0.9, 0.9, 0, [132, 84, 130]]] },
      // A row of standing stones.
      { on: ['grassland', 'hills'], chance: 0.05, parts: [['stone', -0.5, -0.2, 1, 1.35, 1, 0.05, [152, 154, 158]], ['stone', 0.02, -0.04, 1, 1.6, 1, 0.12, [140, 144, 148]], ['stone', 0.5, 0.16, 1, 1.1, 1, 0.02, [150, 150, 152]]] },
    ],
    light: {
      sun: [222, 232, 248], sunK: 0.75, power: 0.95, sky: [176, 194, 222], skyK: 0.75, hemi: 1.12, low: [84, 80, 88], lowK: 0.7,
      bg: [22, 24, 32], haze: [196, 208, 226], hazeK: 0.3, mist: [210, 220, 234], mistK: 0.06, ray: [220, 232, 250], rayK: 0.06,
    },
    air: [
      { shape: 'streak', share: 0.3, colour: [226, 236, 250], size: 1.5, glow: 0.7, day: 0.34, night: 0.2, drift: [2.6, 0], rise: 0, band: 1.8, swirl: 0.1, twinkle: 1 },
      { shape: 'flake', share: 0.7, colour: [226, 218, 190], colour2: [190, 130, 190], size: 0.05, glow: 0.2, day: 0.8, night: 0.4, drift: [1.5, 0.1], rise: -0.02, band: 1.6, swirl: 0.2, twinkle: 0 },
    ],
    count: 0.5,
  },

  ashlands: {
    ground: { grassland: [58, 53, 52], forest: [48, 44, 44], denseForest: [38, 35, 36], hills: [72, 64, 60], rocky: [62, 54, 52], sand: [100, 92, 86], mountains: [66, 58, 58] },
    tint: 0.2,
    water: { near: [58, 44, 42], far: [18, 15, 18], ice: 0, mist: 0.35, glow: [255, 92, 24], litter: 0 },
    stone: [66, 58, 57], snow: 0,
    trees: {
      forest: { n: 4, mix: [{ kind: 'dead', share: 0.72, colours: CHAR, low: 0.7, rise: 0.7, giant: 1, wide: 1.1 }, { kind: 'stump', share: 0.28, colours: CHAR, low: 0.6, rise: 0.5, giant: 0, wide: 1.2 }] },
      denseForest: { n: 6, mix: [{ kind: 'dead', share: 0.85, colours: CHAR, low: 0.8, rise: 0.9, giant: 1.1, wide: 1 }, { kind: 'stump', share: 0.15, colours: CHAR, low: 0.6, rise: 0.6, giant: 0, wide: 1.2 }] },
    },
    lone: { chance: 0.14, mix: [{ kind: 'dead', share: 0.6, colours: CHAR, low: 0.7, rise: 0.6, giant: 0.7, wide: 1.1 }, { kind: 'stump', share: 0.4, colours: CHAR, low: 0.6, rise: 0.4, giant: 0, wide: 1.2 }] },
    strew: [
      { prop: 'mound', on: ['grassland', 'hills', 'sand', 'forest'], n: 2, patch: 0.4, colours: [[112, 104, 100], [92, 86, 84], [130, 122, 116]], size: [0.18, 0.42], flat: 0.4 },
      { prop: 'stone', on: ['rocky', 'hills', 'grassland'], n: 2, patch: 0.22, colours: [[44, 39, 41], [54, 47, 47]], size: [0.35, 0.8] },
    ],
    pieces: [
      { on: ['grassland', 'hills', 'rocky', 'forest'], chance: 0.085, parts: [['vent', 0, 0, 0.75, 0.75, 0.75, 0.1, [52, 45, 46]], ['stone', 0.46, 0.14, 0.7, 0.6, 0.7, 0.3, [46, 40, 42]], ['stone', -0.36, 0.3, 0.6, 0.4, 0.6, 0.7, [50, 44, 45]]] },
      { on: ['grassland', 'forest'], chance: 0.05, parts: [['log', 0, 0, 1.15, 1.15, 1.15, 0.3, [28, 25, 26]], ['mound', 0.3, 0.3, 0.4, 0.14, 0.34, 0, [120, 112, 106]]] },
    ],
    light: {
      sun: [255, 120, 74], sunK: 0.66, power: 1.08, sky: [168, 112, 104], skyK: 0.7, hemi: 1.6, low: [120, 40, 18], lowK: 0.9,
      bg: [26, 13, 12], haze: [196, 72, 40], hazeK: 0.3, mist: [120, 84, 76], mistK: 0.14, ray: [255, 110, 56], rayK: 0.07,
    },
    air: [
      { shape: 'flake', share: 0.6, colour: [164, 154, 150], colour2: [104, 94, 92], size: 0.12, glow: 0, day: 0.9, night: 0.6, drift: [0.3, 0.1], rise: -0.045, band: 3, swirl: 0.4, twinkle: 0 },
      { shape: 'dot', share: 0.4, colour: [255, 122, 36], size: 0.13, glow: 1, day: 1, night: 1, drift: [0.26, 0.04], rise: 0.1, band: 2.6, swirl: 0.4, twinkle: 0.9 },
    ],
    count: 1,
  },

  palereach: {
    ground: { grassland: [196, 210, 226], forest: [180, 196, 216], denseForest: [160, 178, 204], hills: [204, 216, 230], rocky: [146, 158, 176], sand: [190, 198, 206], mountains: [136, 148, 168] },
    tint: 0.1,
    water: { near: [158, 200, 220], far: [64, 112, 148], ice: 1, mist: 0, glow: [0, 0, 0], litter: 0 },
    stone: [128, 140, 158], snow: 2,
    trees: {
      forest: { n: 5, mix: [{ kind: 'snowpine', share: 0.9, colours: SNOWPINE, low: 0.6, rise: 0.8, giant: 1.5, wide: 1.1 }, { kind: 'dead', share: 0.1, colours: [[112, 116, 126]], low: 0.6, rise: 0.5, giant: 0.4, wide: 1 }] },
      denseForest: { n: 8, mix: [{ kind: 'snowpine', share: 1, colours: SNOWPINE, low: 0.7, rise: 0.9, giant: 1.9, wide: 1.05 }] },
    },
    lone: { chance: 0.12, mix: [{ kind: 'snowpine', share: 0.8, colours: SNOWPINE, low: 0.6, rise: 0.5, giant: 0.9, wide: 1.1 }, { kind: 'dead', share: 0.2, colours: [[112, 116, 126]], low: 0.6, rise: 0.5, giant: 0.4, wide: 1 }] },
    strew: [
      { prop: 'mound', on: ['grassland', 'hills', 'forest', 'denseForest', 'sand'], n: 2, patch: 0.45, colours: [SNOW, [192, 210, 232]], size: [0.22, 0.6], flat: 0.36 },
    ],
    pieces: [
      { on: ['grassland', 'hills', 'rocky'], chance: 0.06, parts: [['ice', 0, 0, 0.9, 1, 0.9, 0, [150, 204, 236]], ['ice', 0.42, 0.2, 0.55, 0.5, 0.55, 0.3, [170, 216, 242]], ['mound', -0.3, 0.25, 0.46, 0.16, 0.4, 0, SNOW]] },
      { on: ['grassland', 'forest'], chance: 0.04, parts: [['log', 0, 0, 1, 1, 1, 0.2, [86, 84, 92]], ['mound', 0.05, -0.12, 0.6, 0.22, 0.3, 0.2, SNOW]] },
    ],
    light: {
      sun: [238, 238, 250], sunK: 0.6, power: 0.78, sky: [134, 172, 226], skyK: 0.8, hemi: 1.16, low: [120, 146, 186], lowK: 0.8,
      bg: [24, 36, 54], haze: [190, 214, 240], hazeK: 0.26, mist: [214, 230, 248], mistK: 0.12, ray: [224, 236, 255], rayK: 0.04,
    },
    air: [
      { shape: 'flake', share: 0.85, colour: [244, 249, 255], size: 0.1, glow: 0.2, day: 0.95, night: 0.7, drift: [0.42, 0.12], rise: -0.1, band: 3.2, swirl: 0.35, twinkle: 0 },
      { shape: 'dot', share: 0.15, colour: [200, 230, 255], size: 0.05, glow: 1, day: 0.8, night: 0.6, drift: [0.5, 0.1], rise: -0.04, band: 1.2, swirl: 0.3, twinkle: 1 },
    ],
    count: 1.0,
  },

  gloamwood: {
    ground: { grassland: [44, 76, 84], forest: [44, 58, 82], denseForest: [40, 44, 74], hills: [72, 70, 106], rocky: [74, 66, 96], sand: [100, 92, 124], mountains: [84, 78, 110] },
    tint: 0.5,
    water: { near: [46, 104, 128], far: [26, 24, 62], ice: 0, mist: 0.2, glow: [70, 226, 224], litter: 0 },
    stone: [82, 76, 106], snow: 0,
    trees: {
      forest: { n: 2.8, mix: [{ kind: 'shroom', share: 0.78, colours: CAPS, low: 0.3, rise: 0.75, giant: 2.2, wide: 1.1 }, { kind: 'shroomTall', share: 0.22, colours: CAPS, low: 0.8, rise: 0.8, giant: 0.9, wide: 0.9 }] },
      denseForest: { n: 4.6, mix: [{ kind: 'shroomTall', share: 0.45, colours: CAPS, low: 0.9, rise: 1, giant: 1.3, wide: 0.95 }, { kind: 'shroom', share: 0.55, colours: CAPS, low: 0.5, rise: 0.8, giant: 1.2, wide: 1.1 }] },
    },
    lone: { chance: 0.2, mix: [{ kind: 'shroom', share: 0.8, colours: CAPS, low: 0.5, rise: 0.5, giant: 1.2, wide: 1.1 }, { kind: 'shroomTall', share: 0.2, colours: CAPS, low: 0.8, rise: 0.5, giant: 0.6, wide: 1 }] },
    strew: [
      { prop: 'capling', on: ['grassland', 'forest', 'denseForest', 'hills', 'rocky'], n: 3, patch: 0.5, colours: [[84, 214, 206], [176, 120, 232], [110, 150, 240]], size: [0.6, 1.1] },
      { prop: 'tuft', on: ['grassland', 'forest', 'hills'], n: 4, patch: 0.6, colours: [[60, 116, 124], [80, 84, 144], [52, 98, 108]], size: [0.6, 1.1] },
    ],
    pieces: [
      // A ring of them.
      { on: ['grassland', 'forest'], chance: 0.06, parts: Array.from({ length: 7 }, (_, k) => ['capling', 0.56 * Math.cos((k / 7) * Math.PI * 2), 0.56 * Math.sin((k / 7) * Math.PI * 2), 1.1, 1.2, 1.1, k / 7, [[96, 226, 214], [190, 134, 240]][k % 2]]) },
    ],
    light: {
      sun: [150, 120, 226], sunK: 0.72, power: 0.5, sky: [86, 120, 190], skyK: 0.85, hemi: 1.12, low: [34, 74, 92], lowK: 0.9,
      bg: [18, 15, 36], haze: [104, 74, 176], hazeK: 0.36, mist: [84, 104, 190], mistK: 0.3, ray: [140, 130, 250], rayK: 0.05,
    },
    air: [
      { shape: 'dot', share: 0.7, colour: [110, 244, 224], size: 0.13, glow: 1, day: 0.8, night: 1, drift: [0.05, 0.03], rise: 0.035, band: 2.4, swirl: 0.45, twinkle: 0.7 },
      { shape: 'glow', share: 0.3, colour: [190, 120, 255], size: 0.5, glow: 1, day: 0.4, night: 0.6, drift: [0.04, 0.03], rise: 0.02, band: 1.8, swirl: 0.6, twinkle: 0.7 },
    ],
    count: 0.8,
  },
});

/** A country's number in the shaders and the tables here: its place in data/countries.js. 0 (the green one) for none. */
const INDEX = Object.freeze(Object.fromEntries(COUNTRY_IDS.map((id, i) => [id, i])));
export const countryIndex = (id) => INDEX[id] ?? 0;
/** The looks by that number. */
export const LOOKS = Object.freeze(COUNTRY_IDS.map((id) => COUNTRY_LOOKS[id]));
export const countryLook = (id) => COUNTRY_LOOKS[id] ?? null;

/** The colour of `terrain` in country `id` (sRGB 0…255), or null where the country does not change it (or there is none). */
export const groundColour = (terrain, id) => COUNTRY_LOOKS[id]?.ground[terrain] ?? null;

/**
 * How much each hex is of which country, so that one runs into the next over a hex or two (`borderOf`).
 * `countryAt(q, r)`: a hex's country number, or -1 where it must not count: ground not known (nothing of it
 * may show in what is drawn beside it) or off the map.
 *
 * `borderOf(q, r)` gives `{ a, b, mid, corners }`: two countries (a ≤ b) and how much of the second there is
 * at the hex's middle and its six corners (corner k at 30 + 60k degrees, as insideDark.js counts them), 0…1.
 * A corner's is the same from each of the hexes that meet there, so the border runs on from hex to hex.
 * With no border near, `a` and `b` are the same.
 */
export function countryBorders(countryAt) {
  const own = new Map();
  const at = (q, r) => {
    const key = q * 65536 + r;
    let c = own.get(key);
    if (c === undefined) { c = countryAt(q, r); own.set(key, c); }
    return c;
  };
  /** How much of country `c` a hex is at its middle: its own, softened by its neighbours. */
  const share = (q, r, c) => {
    let sum = at(q, r) === c ? 4 : 0;
    let n = 4;
    for (const [dq, dr] of WAYS) {
      const o = at(q + dq, r + dr);
      if (o < 0) continue;
      n += 1;
      if (o === c) sum += 1;
    }
    return sum / n;
  };
  return (q, r) => {
    const mine = at(q, r);
    let other = -1;
    for (let i = 0; i < NEAR.length && other < 0; i++) {
      const o = at(q + NEAR[i][0], r + NEAR[i][1]);
      if (o >= 0 && o !== mine) other = o;
    }
    if (other < 0 || mine < 0) return { a: Math.max(0, mine), b: Math.max(0, mine), mid: 0, corners: NO_CORNERS };
    const a = Math.min(mine, other);
    const b = Math.max(mine, other);
    // (Where a third country meets them, what is neither's is left out of the sum.)
    const part = (x, z) => { const sb = share(x, z, b); const sa = share(x, z, a); return sa + sb > 0 ? sb / (sa + sb) : mine === b ? 1 : 0; };
    const mid = part(q, r);
    const round = WAYS.map(([dq, dr]) => (at(q + dq, r + dr) < 0 ? null : part(q + dq, r + dr)));
    const corners = round.map((v, k) => {
      const w = round[(k + 1) % 6];
      let sum = mid;
      let n = 1;
      if (v !== null) { sum += v; n += 1; }
      if (w !== null) { sum += w; n += 1; }
      return sum / n;
    });
    return { a, b, mid, corners };
  };
}
/** The six neighbours: the one between corners k − 1 and k stands at 60k degrees. */
const WAYS = [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]];
/** Every hex within two, the nearest first. */
const NEAR = [...WAYS, [2, 0], [1, 1], [0, 2], [-1, 2], [-2, 2], [-2, 1], [-2, 0], [-1, -1], [0, -2], [1, -2], [2, -2], [2, -1]];
const NO_CORNERS = Object.freeze([0, 0, 0, 0, 0, 0]);

/** Mix `[light, share]`s (a country's `light`) into one: every number and colour, by its share. */
export function mixLights(list) {
  let total = 0;
  for (const [, w] of list) total += w;
  const out = {};
  for (const key of Object.keys(list[0][0])) {
    out[key] = Array.isArray(list[0][0][key])
      ? [0, 1, 2].map((i) => list.reduce((s, [l, w]) => s + l[key][i] * w, 0) / total)
      : list.reduce((s, [l, w]) => s + l[key] * w, 0) / total;
  }
  return out;
}

/** Move the light `now` towards `to` by `k` (0…1), in place. */
export function easeLight(now, to, k) {
  for (const key of Object.keys(now)) {
    if (Array.isArray(now[key])) for (let i = 0; i < 3; i++) now[key][i] += (to[key][i] - now[key][i]) * k;
    else now[key] += (to[key] - now[key]) * k;
  }
  return now;
}

/** How far round the wanderer the land has a say in the light they stand in. */
const LIGHT_REACH = 3;
/**
 * The light where the wanderer stands (`at`): of the countries of the known ground round them, by how much of
 * it is each's, so it turns over a few hexes at a border; and `id`, the country they stand in. Null with none.
 */
export function lightAt(at, countryAt) {
  const seen = new Map();
  for (let dq = -LIGHT_REACH; dq <= LIGHT_REACH; dq++) {
    for (let dr = Math.max(-LIGHT_REACH, -dq - LIGHT_REACH); dr <= Math.min(LIGHT_REACH, -dq + LIGHT_REACH); dr++) {
      const c = countryAt(at.q + dq, at.r + dr);
      if (c >= 0) seen.set(c, (seen.get(c) ?? 0) + (dq || dr ? 1 : 6));
    }
  }
  const own = countryAt(at.q, at.r);
  if (own < 0 || !seen.size) return null;
  return { id: COUNTRY_IDS[own], light: mixLights([...seen].map(([c, w]) => [LOOKS[c].light, w])) };
}
