/**
 * The landmarks of the land: each country's lair (data/countries.js `lair`),
 * the lookouts and the waystones. What each looks like as a whole, as data: how tall it
 * stands, its light, and what moves in the air about it. Their geometry is
 * landmarkModels.js, the air landmarkAir.js; figurePlace.js places them.
 *
 * A landmark is something on the horizon to walk to, so it stands two to
 * three times as tall as any other site, and is lit. Its tall part stands at
 * the back of its hex (about `HEART` of the middle), narrow enough that
 * whoever stands on any of the six hexes round it shows beside it on an
 * unturned map (tests/landmarks.test.js); turned, the figure's outline shows
 * through, as behind a hill (glFigures.js).
 *
 * Units are hex sizes, y up, the front to +z. No three.js here.
 */
import { COUNTRIES, COUNTRY_IDS } from '../data/countries.js';

/** The middle of a landmark's tall part, from the middle of its hex. */
export const HEART = Object.freeze({ x: 0, z: -0.7 });

/**
 * What drifts about a landmark, a list of emitters (landmarkAir.js). Each:
 *  - `n`: how many; `at`: the middle of where they start, `[x, y, z]`; `over`: how far either side of it, `[x, y, z]`;
 *  - `go`: how far each goes in its life, `[x, y, z]`; `life`: how long that is, in seconds;
 *  - `size`: how large, and `grow`: how much larger by its end (a share); `sway`: how far it wanders on its way;
 *  - `colour` (0…255, as it reaches the screen) and `alpha`;
 *  - `shine`: 1 gives off light, 0 covers what is behind it (smoke, mist), or between;
 *  - `shape`: 'puff' (soft, ragged), 'spark' (a point of light), 'leaf' (a small hard flake), 'moth' (beats its wings),
 *    'halo' (a still pool of light in the air, breathing; `go` and `life` do not matter);
 *  - `night`: how much of it is left by full daylight (1: as much as by night).
 */
const emit = (shape, o) => Object.freeze({ shape, over: [0, 0, 0], go: [0, 0, 0], life: 6, grow: 0, sway: 0, alpha: 1, shine: 1, night: 1, ...o });

const list = (...emitters) => Object.freeze(emitters);

const LAIRS = Object.freeze({
  // Bare old stones by moonlight: cold marks cut in them, and fireflies.
  greenwood: {
    top: 4.5,
    light: { color: 0xa9d8c0, power: 2.8, reach: 2.8, y: 0.9, z: 0.4, pulse: 'breathe' },
    air: list(
      emit('halo', { n: 1, at: [0, 1.5, -0.8], size: 2.1, colour: [96, 150, 128], alpha: 0.2, night: 0.25 }),
      emit('spark', { n: 26, at: [0, 0.5, -0.2], over: [1.5, 0.45, 1.2], go: [0.1, 0.25, 0.1], life: 9, size: 0.045, sway: 0.35, colour: [214, 240, 140], night: 0.6 }),
      emit('puff', { n: 9, at: [0, 0.12, -0.3], over: [1.1, 0.05, 0.6], go: [0.7, 0.05, 0.1], life: 18, size: 0.55, grow: 0.5, colour: [168, 186, 176], alpha: 0.16, shine: 0 }),
    ),
  },
  // A tree on fire that does not burn down: sparks, leaves that fall alight, a little smoke.
  emberwood: {
    top: 5.5,
    light: { color: 0xff8a3a, power: 6, reach: 4.2, y: 1.5, z: 0.4, pulse: 'fire' },
    air: list(
      emit('halo', { n: 1, at: [0, 3.6, -0.7], size: 3.4, colour: [255, 110, 36], alpha: 0.42, night: 0.45 }),
      emit('puff', { n: 11, at: [0, 4.6, -0.9], over: [0.7, 0.2, 0.4], go: [1.1, 2.6, -0.2], life: 11, size: 0.55, grow: 1.8, sway: 0.12, colour: [74, 62, 60], alpha: 0.2, shine: 0 }),
      emit('spark', { n: 46, at: [0, 3.7, -0.75], over: [1.4, 0.9, 1.0], go: [0.7, 2.1, 0], life: 4.6, size: 0.05, sway: 0.22, colour: [255, 178, 84] }),
      emit('leaf', { n: 30, at: [0, 3.1, -0.6], over: [1.4, 0.4, 1.0], go: [0.5, -3.0, 0.35], life: 8, size: 0.06, sway: 0.4, colour: [255, 132, 44], shine: 0.55 }),
    ),
  },
  // Corpse-lights over black water, and the mist that lies on it.
  drownmoor: {
    top: 4.7,
    light: { color: 0x8fe0a8, power: 3.6, reach: 3, y: 0.9, z: 0.35, pulse: 'breathe' },
    air: list(
      emit('halo', { n: 1, at: [0, 0.7, -0.4], size: 1.9, colour: [78, 150, 104], alpha: 0.32, night: 0.3 }),
      emit('spark', { n: 9, at: [0.1, 0.65, -0.3], over: [1.1, 0.4, 0.7], go: [0.2, 0.3, 0], life: 12, size: 0.13, sway: 0.5, colour: [156, 244, 178], alpha: 0.9, night: 0.75 }),
      emit('spark', { n: 14, at: [0, 0.06, -0.35], over: [0.7, 0, 0.45], go: [0, 0.35, 0], life: 4, size: 0.03, sway: 0.05, colour: [150, 220, 170], alpha: 0.6 }),
      emit('puff', { n: 14, at: [0, 0.14, -0.35], over: [1.3, 0.05, 0.7], go: [0.8, 0.06, 0.15], life: 20, size: 0.7, grow: 0.5, colour: [142, 164, 148], alpha: 0.2, shine: 0 }),
    ),
  },
  // A grave opened from inside: cold light, and cold air that runs out along the ground.
  barrowdowns: {
    top: 4.6,
    light: { color: 0x86cfe0, power: 3.8, reach: 2.8, y: 0.8, z: 0.6, pulse: 'breathe' },
    air: list(
      emit('halo', { n: 1, at: [0, 0.75, -0.2], size: 1.6, colour: [84, 150, 176], alpha: 0.34, night: 0.35 }),
      emit('puff', { n: 13, at: [0, 0.16, -0.15], over: [0.2, 0.08, 0.05], go: [0.25, 0, 1.5], life: 9, size: 0.3, grow: 1.6, sway: 0.1, colour: [150, 188, 196], alpha: 0.2, shine: 0.12 }),
      emit('spark', { n: 14, at: [0, 0.7, 0], over: [0.8, 0.6, 0.6], go: [0, 0.8, 0.2], life: 8, size: 0.04, sway: 0.2, colour: [164, 226, 240], alpha: 0.8 }),
      emit('puff', { n: 8, at: [0, 0.9, -0.9], over: [1.2, 0.15, 0.7], go: [1.2, 0.1, 0.1], life: 16, size: 0.6, grow: 0.6, colour: [150, 160, 170], alpha: 0.13, shine: 0 }),
    ),
  },
  // A furnace nobody feeds: a column of smoke that can be seen across the country, and sparks in it.
  ashlands: {
    top: 4.3,
    light: { color: 0xff7a2c, power: 5.5, reach: 3.6, y: 0.9, z: 0.6, pulse: 'fire' },
    air: list(
      emit('halo', { n: 1, at: [0, 4.15, -0.7], size: 1.7, colour: [255, 96, 28], alpha: 0.55, night: 0.5 }),
      emit('halo', { n: 1, at: [0, 0.6, -0.1], size: 1.5, colour: [255, 96, 30], alpha: 0.42, night: 0.4 }),
      emit('puff', { n: 24, at: [0, 4.3, -0.7], over: [0.14, 0.05, 0.14], go: [1.9, 4.8, -0.3], life: 13, size: 0.38, grow: 3.2, sway: 0.16, colour: [86, 78, 76], alpha: 0.5, shine: 0 }),
      emit('spark', { n: 34, at: [0, 4.1, -0.7], over: [0.18, 0.2, 0.18], go: [0.9, 2.6, 0], life: 3.6, size: 0.05, sway: 0.2, colour: [255, 150, 62] }),
      emit('spark', { n: 12, at: [0, 0.4, 0], over: [0.5, 0.2, 0.3], go: [0.2, 1.1, 0.2], life: 4, size: 0.035, sway: 0.15, colour: [255, 140, 60] }),
    ),
  },
  // Snow that blows off the ice, and the blue of the inside of a glacier.
  palereach: {
    top: 4.3,
    light: { color: 0x8ccfff, power: 3.6, reach: 3, y: 0.9, z: 0.5, pulse: 'breathe' },
    air: list(
      emit('halo', { n: 1, at: [0, 0.8, -0.4], size: 1.9, colour: [76, 146, 200], alpha: 0.36, night: 0.35 }),
      emit('puff', { n: 12, at: [-0.3, 2.4, -0.9], over: [0.5, 1.3, 0.3], go: [1.9, -0.5, 0.5], life: 7, size: 0.34, grow: 1.5, sway: 0.1, colour: [214, 228, 240], alpha: 0.15, shine: 0.05 }),
      emit('spark', { n: 48, at: [-0.4, 1.4, -0.2], over: [1.7, 1.4, 1.2], go: [1.3, -1.2, 0.4], life: 7, size: 0.035, sway: 0.2, colour: [226, 240, 255], alpha: 0.85, night: 0.8 }),
    ),
  },
  // A lamp with things flying round it.
  gloamwood: {
    top: 4.3,
    light: { color: 0xe6f0b4, power: 5, reach: 3.8, y: 1.1, z: 0.3, pulse: 'breathe' },
    air: list(
      emit('halo', { n: 1, at: [0, 1.15, -0.45], size: 2.2, colour: [196, 196, 104], alpha: 0.3, night: 0.35 }),
      emit('spark', { n: 44, at: [0, 2.6, -0.5], over: [1.6, 0.6, 1.2], go: [0.2, -2, 0.1], life: 13, size: 0.042, sway: 0.4, colour: [196, 240, 206], alpha: 0.85, night: 0.75 }),
      emit('moth', { n: 11, at: [0, 1.4, -0.2], over: [0.8, 0.7, 0.5], go: [0.1, 0.2, 0], life: 10, size: 0.085, sway: 0.75, colour: [244, 246, 220], alpha: 0.95, shine: 0.4 }),
    ),
  },
});

/** A lookout's fire at the top of it, seen from the next one. */
const BEACON = Object.freeze({
  top: 4.6,
  light: { color: 0xffb060, power: 3.2, reach: 3, y: 1.3, z: 0.6, pulse: 'fire' },
  air: list(
    emit('halo', { n: 1, at: [0.02, 3.68, -0.62], size: 1.35, colour: [255, 158, 70], alpha: 0.5, night: 0.4 }),
    emit('puff', { n: 12, at: [0.02, 3.95, -0.62], over: [0.06, 0.05, 0.06], go: [1.1, 2.5, -0.1], life: 9, size: 0.17, grow: 2.8, sway: 0.1, colour: [92, 88, 86], alpha: 0.24, shine: 0 }),
    emit('spark', { n: 16, at: [0.02, 3.75, -0.62], over: [0.08, 0.05, 0.08], go: [0.4, 1.3, 0], life: 2.8, size: 0.036, sway: 0.12, colour: [255, 190, 96] }),
  ),
});

/**
 * The shape of a waystone's one great stone, which its model is carved to (landmarkModels.js) and the fog is kept off
 * (figurePlace.js `landmarkBody`). `corners`: from its left front round by the right, across and to the front: two broad
 * faces, the rest narrow. `rows`: how high, how wide of its corners, how far it has leaned: it swells a little, then draws
 * in to its head, broken off aslant to its `peak`.
 */
export const WAYSTONE_SHAPE = Object.freeze({
  corners: list([-0.33, 0.37], [0.35, 0.38], [0.58, 0.13], [0.54, -0.2], [0.27, -0.4], [-0.29, -0.39], [-0.56, -0.16], [-0.57, 0.14]),
  rows: list([-0.45, 1.12, 0], [0, 1.08, 0], [0.55, 1.02, 0.005], [1.25, 1, 0.01], [2.05, 0.96, 0.02], [2.85, 0.87, 0.03], [3.5, 0.76, 0.04], [4, 0.6, 0.05]),
  peak: list(-0.06, 4.36, HEART.z - 0.03),
});
/** −1…1 from two whole numbers, the same every time. */
const uneven = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7 + 4.3) * 43758.5453; return (v - Math.floor(v)) * 2 - 1; };
/** Where corner `i` of its row `row` is: [x, y, z] from the middle of the hex, a little rough. */
export function waystoneCorner(row, i) {
  const { corners, rows } = WAYSTONE_SHAPE;
  const [y, k, lean] = rows[row];
  const n = i % corners.length;
  const [x, z] = corners[n];
  const last = row === rows.length - 1;
  const rough = row > 0 && !last ? 1 + 0.035 * uneven(n, row) : 1;
  const slant = last ? -x * 0.55 + 0.1 * uneven(n, 77) : row > 1 ? 0.05 * uneven(n, row + 20) : 0;
  return [x * k * rough + lean, y + slant, z * k * rough + HEART.z];
}

/** A waystone's own light and the sparks that climb it: only once it is attuned (its `lit` is 0 till then). */
const WAYSTONE = Object.freeze({
  top: 4.4,
  light: { color: 0x86bcff, power: 4.2, reach: 3.2, y: 1.5, z: 0.4, pulse: 'breathe', byDay: 0.5 },
  air: list(
    emit('halo', { n: 1, at: [0, 3.35, -0.36], size: 1.3, colour: [84, 150, 255], alpha: 0.42, night: 0.7 }),
    emit('halo', { n: 1, at: [0, 1.7, -0.32], size: 1.6, colour: [84, 150, 255], alpha: 0.32, night: 0.65 }),
    emit('spark', { n: 18, at: [0, 0.5, -0.36], over: [0.7, 0.4, 0.25], go: [0, 3.8, 0], life: 7, size: 0.05, sway: 0.06, colour: [170, 212, 255] }),
  ),
});

const freeze = (l) => Object.freeze({ ...l, light: Object.freeze({ byDay: 0.35, ...l.light }) });

/** Every landmark, by model key: `lair_<country>`, `lookout_<country>` and `waystone`. */
export const LANDMARKS = Object.freeze({
  ...Object.fromEntries(Object.entries(LAIRS).map(([id, l]) => [`lair_${id}`, freeze(l)])),
  ...Object.fromEntries(COUNTRIES.filter((c) => c.tier !== 'inner').map((c) => [`lookout_${c.id}`, freeze(BEACON)])),
  waystone: freeze(WAYSTONE),
});
export const LANDMARK_KEYS = Object.freeze(Object.keys(LANDMARKS));

/** Trees and rocks keep this far from the middle of a landmark's hex (hex sizes), over the hexes round it. */
export const LANDMARK_CLEARING = Object.freeze({ lair: 2.75, lookout: 1.75, waystone: 1.75 });

/**
 * A lair or a lookout's model, by its state (as figurePlace.js siteModel): its country's. Once it has been searched or
 * climbed it is still there to steer by, its light lower. A waystone is the same stone everywhere, dressed by its country
 * (`dressed`, siteDressing.js), and dark until it is attuned.
 */
export function landmarkModel(p) {
  const { type } = p.poi;
  if (type === 'waystone') return { key: type, lit: p.attuned ? 1 : 0, dim: false, centred: true, landmark: type, dressed: true };
  const id = p.poi.country;
  const key = `${type}_${id}`;
  const known = key in LANDMARKS ? key : type === 'lair' ? `lair_${COUNTRY_IDS[0]}` : `lookout_${COUNTRY_IDS[1]}`;
  const live = p.left > 0;
  return { key: known, lit: live ? 1 : 0.45, dim: false, centred: true, landmark: type, glow: live ? 1 : 0.86 };
}
