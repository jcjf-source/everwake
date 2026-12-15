/**
 * The picture over a scene (ui/sceneBanner.js shows it in the event panel):
 * the place you are at, as a dusk landscape in silhouette. Far ridges and
 * the ground are those of the terrain; the place itself stands in the
 * middle (broken columns, a tent and its fire, a cave mouth, a stele…);
 * the sky is the Wake's (green dusk when Quiet, red when Breaking), in the
 * colours of the country it is over (COUNTRY_AIR). Mist
 * drifts and a few lights move over it.
 *
 * Canvas 2D only, reads nothing but what it is given, and is seeded: the
 * same place always looks the same. `drawSceneStill` paints everything
 * that does not move (once, onto a canvas the banner keeps);
 * `drawSceneLive` paints what moves, over a copy of it, at time `t`.
 */
import { hashCoords } from '../core/hash.js';

/** The kinds of place there is a picture for; anything else is drawn as the open road. */
export const SCENE_KINDS = Object.freeze(['ruins', 'camp', 'chest', 'shrine', 'cave', 'waystone', 'anomaly', 'travel', 'spoils', 'lead', 'pass', 'passOpen', 'sanctuary', 'lair', 'lookout']);

/** Each kind's own light (the rune, the fire, the crystals), as the map colours it. */
export const SCENE_ACCENT = Object.freeze({
  ruins: [214, 200, 164], camp: [244, 162, 84], chest: [236, 196, 104], shrine: [150, 226, 214], cave: [150, 170, 190],
  waystone: [150, 178, 236], anomaly: [206, 180, 250], travel: [214, 200, 164], spoils: [226, 120, 96], lead: [236, 208, 140],
  pass: [150, 226, 214], passOpen: [214, 200, 164], sanctuary: [246, 176, 96], lair: [226, 120, 96], lookout: [236, 208, 140],
});

/** The sky by the Wake's band (0 Quiet … 4 Breaking): top, horizon, and the sun or moon. */
export const SKIES = Object.freeze([
  { top: [16, 30, 34], low: [70, 104, 92], orb: [226, 232, 206], haze: [120, 150, 132] },
  { top: [20, 30, 36], low: [104, 108, 78], orb: [236, 226, 180], haze: [146, 146, 110] },
  { top: [26, 24, 34], low: [140, 100, 62], orb: [244, 208, 150], haze: [170, 128, 88] },
  { top: [32, 18, 28], low: [164, 78, 52], orb: [250, 176, 120], haze: [180, 100, 76] },
  { top: [30, 10, 22], low: [172, 46, 58], orb: [255, 150, 130], haze: [184, 70, 84] },
]);
const DARK = [9, 14, 12];

/**
 * The air of each country (data/countries.js ids), over the Wake's sky: `low`
 * the light along the horizon, `ground` what lies on the ground and how much
 * of it shows (0…1), `mote` what hangs in the air, and `fall` which way it
 * goes (1 down, −1 up). A country not named here has the sky as it is.
 */
export const COUNTRY_AIR = Object.freeze({
  emberwood: { low: [208, 110, 38], ground: [120, 56, 22, 0.3], mote: [244, 140, 60], fall: 1 },
  drownmoor: { low: [92, 112, 70], ground: [34, 48, 34, 0.25], mote: [170, 206, 130], fall: -1 },
  barrowdowns: { low: [124, 112, 148], ground: [72, 58, 84, 0.25], mote: [206, 200, 226], fall: -1 },
  ashlands: { low: [134, 92, 88], ground: [88, 82, 80, 0.3], mote: [236, 130, 84], fall: -1 },
  palereach: { low: [164, 188, 208], ground: [186, 204, 220, 0.5], mote: [236, 244, 252], fall: 1 },
  gloamwood: { low: [66, 112, 130], ground: [38, 46, 72, 0.35], mote: [130, 236, 214], fall: -1 },
});
const airOf = (place) => (Object.hasOwn(COUNTRY_AIR, place.country ?? '') ? COUNTRY_AIR[place.country] : null);

const rgb = (c, a = 1) => (a === 1 ? `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})` : `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`);
const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const TAU = Math.PI * 2;

/** The sky over `place`: its Wake band's, leaning to its country's air. The higher the Wake, the more of it is the Wake's. */
export function skyOf(place) {
  const band = Math.max(0, Math.min(4, place.band ?? 0));
  const sky = SKIES[band];
  const air = airOf(place);
  if (!air) return sky;
  const k = 0.62 - band * 0.09;
  return { ...sky, top: mix(sky.top, mix(air.low, DARK, 0.75), k), low: mix(sky.low, air.low, k), haze: mix(sky.haze, air.low, k) };
}

/** Smooth 1D noise in 0…1, seeded. */
function wave(x, seed) {
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3 - 2 * f);
  return hashCoords(i, seed, 911) * (1 - u) + hashCoords(i + 1, seed, 911) * u;
}
const ridgeAt = (x, seed, rough) => wave(x * 3.1, seed) * 0.6 + wave(x * 7.3, seed + 1) * 0.28 * rough + wave(x * 17, seed + 2) * 0.12 * rough;

/** How the land lies, by terrain: how high and rough the ridges, whether trees stand on them, whether there is water. */
function landOf(terrain) {
  switch (terrain) {
    case 'mountains': return { high: 1.7, rough: 1.5, trees: 0, water: false };
    case 'hills': case 'rocky': return { high: 1.25, rough: 1.1, trees: 0.25, water: false };
    case 'forest': return { high: 0.9, rough: 0.7, trees: 0.8, water: false };
    case 'denseForest': return { high: 1, rough: 0.7, trees: 1, water: false };
    case 'sand': return { high: 0.55, rough: 0.3, trees: 0, water: false };
    case 'shallowWater': case 'deepWater': return { high: 0.6, rough: 0.5, trees: 0.2, water: true };
    default: return { high: 0.75, rough: 0.6, trees: 0.35, water: false };
  }
}

/**
 * Where things are in a w × h picture: the horizon, the ground the place
 * stands on, the place's middle and unit (its art is drawn in units of `u`),
 * and the sun or moon.
 */
export function sceneLayout(w, h) {
  return { horizon: h * 0.6, ground: h * 0.84, cx: w * 0.46, u: h * 0.52, orbX: w * 0.78, orbY: h * 0.28, orbR: h * 0.085 };
}

/** A ridge across the picture: its top edge `base − height`, filled down to the bottom. With `trees`, a ragged treeline. */
function ridge(ctx, w, h, base, height, seed, rough, trees, fill) {
  ctx.beginPath();
  ctx.moveTo(0, h);
  const step = Math.max(2, w / 240);
  for (let x = 0; x <= w + step; x += step) {
    const k = x / w;
    let y = base - ridgeAt(k + seed * 0.37, seed, rough) * height;
    if (trees > 0) {
      const t = hashCoords(Math.floor(x / (step * 2.2)), seed, 77);
      if (t < trees) y -= (0.25 + 0.75 * hashCoords(Math.floor(x / (step * 2.2)), seed, 78)) * height * 0.22 * (1 - Math.abs(((x / (step * 2.2)) % 1) - 0.5) * 2);
    }
    ctx.lineTo(x, y);
  }
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

// ---------------------------------------------------------------- the places
// Each is drawn standing on (0, 0) in units of `u`, y up negative, in near-black with a pale rim
// towards the light; `glow` parts are left to drawSceneLive.

function rect(ctx, x, y, w, h) { ctx.rect(x, y - h, w, h); }

/** The pass's cliff and the stair climbing it from the left. */
function cliffStair(ctx) {
  ctx.moveTo(-1.7, 0);
  for (let i = 0; i < 7; i++) { ctx.lineTo(-1.5 + i * 0.26, -i * 0.16); ctx.lineTo(-1.24 + i * 0.26, -i * 0.16); }
  ctx.lineTo(0.34, -1.2); ctx.quadraticCurveTo(0.9, -1.5, 1.3, -1.3); ctx.quadraticCurveTo(1.62, -1.0, 1.7, 0); ctx.closePath();
}

const PLACES = {
  ruins(ctx) {
    rect(ctx, -1.05, 0, 2.1, 0.07);
    rect(ctx, -0.82, -0.07, 0.17, 1.02); rect(ctx, -0.87, -1.09, 0.27, 0.07);
    rect(ctx, -0.3, -0.07, 0.17, 0.46);
    rect(ctx, 0.28, -0.07, 0.17, 0.82); rect(ctx, 0.23, -0.89, 0.27, 0.07);
    rect(ctx, 0.72, -0.07, 0.16, 0.3);
    // A broken arch springing from the tall column, and a lintel fallen across the stump.
    ctx.moveTo(-0.65, -1.16); ctx.quadraticCurveTo(-0.3, -1.5, 0.02, -1.3); ctx.lineTo(-0.02, -1.2); ctx.quadraticCurveTo(-0.3, -1.36, -0.6, -1.09); ctx.closePath();
    ctx.moveTo(-0.5, -0.5); ctx.lineTo(0.2, -0.62); ctx.lineTo(0.22, -0.53); ctx.lineTo(-0.48, -0.41); ctx.closePath();
    rect(ctx, -0.02, 0, 0.2, 0.12); rect(ctx, 0.95, 0, 0.16, 0.09);
  },
  camp(ctx) {
    ctx.moveTo(-1.0, 0); ctx.lineTo(-0.38, -0.86); ctx.lineTo(-0.34, -0.96); ctx.lineTo(-0.3, -0.86); ctx.lineTo(0.3, 0); ctx.closePath();
    // A pack, a log to sit on, and the fire's stones.
    rect(ctx, -1.3, 0, 0.2, 0.22);
    ctx.moveTo(0.95, 0); ctx.ellipse(1.15, -0.06, 0.24, 0.07, 0, 0, TAU);
    for (const x of [0.46, 0.56, 0.68, 0.78]) { ctx.moveTo(x + 0.05, 0); ctx.arc(x, -0.02, 0.05, 0, TAU); }
  },
  chest(ctx) {
    // A flat rock, the chest on it, and a tree stump beside.
    ctx.moveTo(-0.9, 0); ctx.quadraticCurveTo(-0.7, -0.26, -0.2, -0.24); ctx.lineTo(0.5, -0.22); ctx.quadraticCurveTo(0.85, -0.2, 0.95, 0); ctx.closePath();
    rect(ctx, -0.28, -0.23, 0.6, 0.26);
    ctx.moveTo(-0.3, -0.49); ctx.quadraticCurveTo(0.02, -0.72, 0.34, -0.49); ctx.closePath();
    rect(ctx, 1.15, 0, 0.16, 0.3);
  },
  shrine(ctx) {
    rect(ctx, -0.55, 0, 1.1, 0.1); rect(ctx, -0.4, -0.1, 0.8, 0.1);
    ctx.moveTo(-0.2, -0.2); ctx.lineTo(-0.2, -1.18); ctx.lineTo(0, -1.36); ctx.lineTo(0.2, -1.18); ctx.lineTo(0.2, -0.2); ctx.closePath();
    // Two leaning marker stones.
    ctx.moveTo(-1.0, 0); ctx.lineTo(-0.94, -0.42); ctx.lineTo(-0.8, -0.4); ctx.lineTo(-0.78, 0); ctx.closePath();
    ctx.moveTo(0.82, 0); ctx.lineTo(0.9, -0.34); ctx.lineTo(1.02, -0.36); ctx.lineTo(1.04, 0); ctx.closePath();
  },
  cave(ctx) {
    ctx.moveTo(-1.6, 0); ctx.quadraticCurveTo(-1.4, -0.7, -0.8, -0.86); ctx.quadraticCurveTo(-0.5, -1.3, 0.1, -1.18); ctx.quadraticCurveTo(0.7, -1.24, 0.95, -0.7); ctx.quadraticCurveTo(1.5, -0.5, 1.6, 0); ctx.closePath();
  },
  // A lord's den: bones and antlers heaped before a low dark mouth, with stakes about it.
  lair(ctx) {
    ctx.moveTo(-1.35, 0); ctx.quadraticCurveTo(-1.1, -0.62, -0.5, -0.8); ctx.lineTo(-0.2, -1.12); ctx.lineTo(0.12, -0.86); ctx.quadraticCurveTo(0.9, -0.74, 1.3, 0); ctx.closePath();
    for (const [x, top, lean] of [[-1.5, 0.9, 0.2], [-1.15, 1.2, 0.12], [1.12, 1.25, -0.14], [1.5, 0.82, -0.24]]) { ctx.moveTo(x - 0.05, 0); ctx.lineTo(x + lean, -top); ctx.lineTo(x + 0.05, 0); ctx.closePath(); }
  },
  // A watch-tower, its top half open to the sky.
  lookout(ctx) {
    ctx.moveTo(-0.34, 0); ctx.lineTo(-0.25, -1.3); ctx.lineTo(-0.36, -1.36); ctx.lineTo(-0.36, -1.56); ctx.lineTo(-0.2, -1.56); ctx.lineTo(-0.2, -1.46); ctx.lineTo(-0.04, -1.46); ctx.lineTo(-0.04, -1.6); ctx.lineTo(0.12, -1.62); ctx.lineTo(0.14, -1.42); ctx.lineTo(0.3, -1.3); ctx.lineTo(0.25, -1.2); ctx.lineTo(0.34, 0); ctx.closePath();
    rect(ctx, -0.7, 0, 1.4, 0.08); rect(ctx, 0.55, 0, 0.22, 0.16);
  },
  waystone(ctx) {
    ctx.moveTo(-0.17, 0); ctx.lineTo(-0.12, -1.42); ctx.lineTo(0, -1.58); ctx.lineTo(0.12, -1.42); ctx.lineTo(0.17, 0); ctx.closePath();
    rect(ctx, -0.42, 0, 0.84, 0.07);
    for (const [x, r] of [[-0.8, 0.09], [0.72, 0.07], [1.0, 0.11], [-1.1, 0.06]]) { ctx.moveTo(x + r, 0); ctx.arc(x, -r * 0.6, r, 0, TAU); }
  },
  anomaly(ctx) {
    ctx.moveTo(-0.7, 0); ctx.quadraticCurveTo(0, -0.2, 0.7, 0); ctx.closePath();
    for (const [x, hgt, lean, wid] of [[0, 1.05, 0.04, 0.13], [-0.32, 0.66, -0.2, 0.1], [0.3, 0.74, 0.22, 0.1], [-0.55, 0.36, -0.3, 0.07], [0.56, 0.4, 0.34, 0.07]]) {
      ctx.moveTo(x - wid, -0.06); ctx.lineTo(x + lean - wid * 0.4, -hgt * 0.8); ctx.lineTo(x + lean, -hgt); ctx.lineTo(x + lean + wid * 0.5, -hgt * 0.78); ctx.lineTo(x + wid, -0.06); ctx.closePath();
    }
  },
  pass(ctx) {
    // The cliff, a stair climbing it from the left, and the warden standing on a step with its hammer head-down.
    cliffStair(ctx);
    // The warden: a hooded coat, a tall shield, a long hammer.
    ctx.moveTo(-0.66, -0.48); ctx.lineTo(-0.6, -1.02); ctx.quadraticCurveTo(-0.5, -1.22, -0.4, -1.02); ctx.lineTo(-0.3, -0.48); ctx.closePath();
    ctx.moveTo(-0.38, -0.48); ctx.lineTo(-0.38, -0.96); ctx.lineTo(-0.24, -0.96); ctx.lineTo(-0.24, -0.48); ctx.closePath();
    ctx.moveTo(-0.8, -0.32); ctx.lineTo(-0.78, -1.12); ctx.lineTo(-0.75, -1.12); ctx.lineTo(-0.73, -0.32); ctx.closePath();
    ctx.moveTo(-0.9, -0.32); ctx.lineTo(-0.9, -0.46); ctx.lineTo(-0.64, -0.46); ctx.lineTo(-0.64, -0.32); ctx.closePath();
  },
  passOpen(ctx) {
    // The same stair with nobody on it: only what is left of the warden, low on a step.
    cliffStair(ctx);
    ctx.moveTo(-0.7, -0.48); ctx.quadraticCurveTo(-0.58, -0.66, -0.46, -0.48); ctx.closePath();
  },
  sanctuary(ctx) {
    // The ring of standing stones, seen from outside it, and the hearth's stones in the middle (the report's picture).
    for (const [x, hgt, wid, lean] of [[-1.25, 0.62, 0.11, 0.03], [-0.86, 0.94, 0.13, -0.02], [-0.44, 0.74, 0.12, 0.02], [0.46, 0.8, 0.12, -0.03], [0.88, 1.02, 0.13, 0.02], [1.28, 0.58, 0.11, -0.02]]) {
      ctx.moveTo(x - wid, 0); ctx.lineTo(x - wid * 0.8 + lean, -hgt * 0.92); ctx.lineTo(x + lean, -hgt); ctx.lineTo(x + wid * 0.85 + lean, -hgt * 0.9); ctx.lineTo(x + wid, 0); ctx.closePath();
    }
    for (const x of [-0.16, -0.06, 0.06, 0.16]) { ctx.moveTo(x + 0.06, 0); ctx.arc(x, -0.025, 0.06, 0, TAU); }
    rect(ctx, -1.5, 0, 3.0, 0.05);
  },
  travel(ctx) {
    // A cairn by the way, and a leaning signpost.
    for (const [x, y, rx, ry] of [[-0.7, -0.07, 0.26, 0.09], [-0.72, -0.2, 0.19, 0.08], [-0.68, -0.32, 0.13, 0.07], [-0.7, -0.42, 0.08, 0.05]]) { ctx.moveTo(x + rx, y); ctx.ellipse(x, y, rx, ry, 0, 0, TAU); }
    ctx.moveTo(0.78, 0); ctx.lineTo(0.86, -0.92); ctx.lineTo(0.92, -0.92); ctx.lineTo(0.86, 0); ctx.closePath();
    ctx.moveTo(0.6, -0.84); ctx.lineTo(1.2, -0.76); ctx.lineTo(1.28, -0.68); ctx.lineTo(1.19, -0.62); ctx.lineTo(0.6, -0.7); ctx.closePath();
  },
  spoils(ctx) {
    // A blade driven into the ground, a broken shield against it, and a spear with a rag.
    ctx.moveTo(-0.05, 0); ctx.lineTo(-0.03, -0.74); ctx.lineTo(0, -0.84); ctx.lineTo(0.03, -0.74); ctx.lineTo(0.05, 0); ctx.closePath();
    rect(ctx, -0.17, -0.74, 0.34, 0.045); rect(ctx, -0.025, -0.78, 0.05, 0.2);
    ctx.moveTo(0.2, 0); ctx.lineTo(0.16, -0.4); ctx.quadraticCurveTo(0.45, -0.56, 0.66, -0.34); ctx.lineTo(0.5, -0.2); ctx.lineTo(0.6, 0); ctx.closePath();
    ctx.moveTo(-0.86, 0); ctx.lineTo(-0.62, -1.24); ctx.lineTo(-0.58, -1.23); ctx.lineTo(-0.8, 0); ctx.closePath();
    ctx.moveTo(-0.63, -1.16); ctx.quadraticCurveTo(-0.35, -1.12, -0.26, -0.92); ctx.quadraticCurveTo(-0.44, -1.0, -0.66, -0.94); ctx.closePath();
  },
  lead(ctx) {
    // A marker stone with a line cut in it, and a stake with a strip of cloth: someone meant this to be found.
    ctx.moveTo(-0.3, 0); ctx.lineTo(-0.24, -0.62); ctx.quadraticCurveTo(0, -0.8, 0.22, -0.6); ctx.lineTo(0.3, 0); ctx.closePath();
    ctx.moveTo(0.74, 0); ctx.lineTo(0.78, -0.98); ctx.lineTo(0.83, -0.98); ctx.lineTo(0.82, 0); ctx.closePath();
    ctx.moveTo(0.83, -0.96); ctx.quadraticCurveTo(1.1, -0.9, 1.22, -0.72); ctx.quadraticCurveTo(1.02, -0.8, 0.83, -0.78); ctx.closePath();
  },
};

/** The lights of each place, in its units: `[x, y, radius, strength]` (drawSceneLive makes them breathe). */
const LIGHTS = {
  camp: [[0.62, -0.12, 0.62, 1]],
  shrine: [[0, -0.7, 0.5, 0.75]],
  waystone: [[0, -0.8, 0.6, 0.6]],
  anomaly: [[0, -0.55, 0.85, 0.85]],
  chest: [[0.02, -0.4, 0.34, 0.5]],
  cave: [[-0.12, -0.3, 0.42, 0.28]],
  pass: [[-0.5, -0.86, 0.7, 0.55]],
  sanctuary: [[0, -0.16, 0.95, 1]],
};

/**
 * Everything that holds still.
 * @param {CanvasRenderingContext2D} ctx
 * @param {{ kind: string, terrain?: string, band?: number, seed?: number, country?: string }} place
 */
export function drawSceneStill(ctx, w, h, place) {
  const kind = SCENE_KINDS.includes(place.kind) ? place.kind : 'travel';
  const sky = skyOf(place);
  const air = airOf(place);
  const land = landOf(place.terrain);
  const seed = (place.seed ?? 1) % 9973;
  const L = sceneLayout(w, h);

  const g = ctx.createLinearGradient(0, 0, 0, L.horizon);
  g.addColorStop(0, rgb(sky.top));
  g.addColorStop(1, rgb(sky.low));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // Stars while the land is quiet.
  if ((place.band ?? 0) < 2) {
    ctx.fillStyle = 'rgba(232,236,220,0.7)';
    for (let i = 0; i < 46; i++) {
      const x = hashCoords(i, seed, 31) * w;
      const y = hashCoords(i, seed, 32) ** 1.6 * L.horizon * 0.8;
      ctx.globalAlpha = 0.25 + 0.6 * hashCoords(i, seed, 33);
      ctx.fillRect(x, y, 1.3, 1.3);
    }
    ctx.globalAlpha = 1;
  }

  // The sun or moon, low, in its own haze.
  const halo = ctx.createRadialGradient(L.orbX, L.orbY, 0, L.orbX, L.orbY, L.orbR * 7);
  halo.addColorStop(0, rgb(sky.orb, 0.5));
  halo.addColorStop(0.25, rgb(sky.orb, 0.16));
  halo.addColorStop(1, rgb(sky.orb, 0));
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, w, h);
  ctx.beginPath();
  ctx.arc(L.orbX, L.orbY, L.orbR, 0, TAU);
  ctx.fillStyle = rgb(sky.orb, 0.95);
  ctx.fill();

  // Three ridges, each nearer and darker; the nearest carries the terrain's trees.
  ridge(ctx, w, h, L.horizon + h * 0.02, h * 0.3 * land.high, seed + 11, land.rough, 0, rgb(mix(sky.low, DARK, 0.42)));
  ridge(ctx, w, h, L.horizon + h * 0.07, h * 0.2 * land.high, seed + 23, land.rough, land.trees * 0.5, rgb(mix(sky.low, DARK, 0.64)));
  if (land.water) {
    // Open water to the horizon, with the light lying on it.
    const wy = L.horizon + h * 0.06;
    const wg = ctx.createLinearGradient(0, wy, 0, L.ground);
    wg.addColorStop(0, rgb(mix(sky.low, [40, 70, 80], 0.5)));
    wg.addColorStop(1, rgb(mix(DARK, [20, 44, 52], 0.6)));
    ctx.fillStyle = wg;
    ctx.fillRect(0, wy, w, h - wy);
    for (let i = 0; i < 9; i++) {
      const y = wy + (i + 0.5) * (L.ground - wy) / 9;
      const half = L.orbR * (1.4 + i * 0.9) * (0.7 + 0.5 * hashCoords(i, seed, 51));
      ctx.fillStyle = rgb(sky.orb, 0.26 - i * 0.02);
      ctx.fillRect(L.orbX - half, y, half * 2, Math.max(1, h * 0.008));
    }
  } else {
    ridge(ctx, w, h, L.horizon + h * 0.15, h * 0.14 * land.high, seed + 37, land.rough, land.trees, rgb(mix(sky.low, DARK, 0.82)));
  }

  // The ground the place stands on: a low rise in the middle.
  ctx.beginPath();
  ctx.moveTo(0, h);
  for (let x = 0; x <= w + 4; x += 4) {
    const k = x / w;
    ctx.lineTo(x, L.ground - Math.exp(-((k - 0.5) ** 2) * 9) * h * 0.035 + (wave(k * 6, seed + 5) - 0.5) * h * 0.03);
  }
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fillStyle = rgb(air ? mix(DARK, air.ground, air.ground[3]) : mix(DARK, sky.low, 0.06));
  ctx.fill();

  // On the road, a path runs on to the horizon.
  if (kind === 'travel') {
    ctx.beginPath();
    ctx.moveTo(w * 0.42, h);
    ctx.bezierCurveTo(w * 0.5, h * 0.9, w * 0.62, L.ground + h * 0.02, w * 0.56, L.ground - h * 0.01);
    ctx.lineTo(w * 0.575, L.ground - h * 0.01);
    ctx.bezierCurveTo(w * 0.68, L.ground + h * 0.03, w * 0.6, h * 0.92, w * 0.6, h);
    ctx.closePath();
    ctx.fillStyle = rgb(mix(DARK, sky.haze, 0.2));
    ctx.fill();
  }

  // The place, in silhouette, with a pale rim towards the light.
  const groundY = L.ground - h * 0.03;
  ctx.save();
  ctx.translate(L.cx, groundY);
  ctx.scale(L.u, L.u);
  if (kind === 'lookout') ctx.scale(0.9, 0.9); // (the tallest of them, kept inside the picture)
  ctx.beginPath();
  PLACES[kind](ctx);
  ctx.fillStyle = rgb(DARK);
  ctx.fill();
  ctx.lineWidth = 1.6 / L.u;
  ctx.strokeStyle = rgb(sky.orb, 0.22);
  ctx.stroke();
  // What is dark inside it: a cave's mouth, a tent's door.
  ctx.beginPath();
  if (kind === 'cave') { ctx.moveTo(-0.5, 0); ctx.quadraticCurveTo(-0.5, -0.62, -0.12, -0.64); ctx.quadraticCurveTo(0.28, -0.62, 0.28, 0); ctx.closePath(); }
  if (kind === 'lair') { ctx.moveTo(-0.42, 0); ctx.quadraticCurveTo(-0.3, -0.52, -0.05, -0.54); ctx.quadraticCurveTo(0.3, -0.5, 0.4, 0); ctx.closePath(); }
  if (kind === 'camp') { ctx.moveTo(-0.5, 0); ctx.lineTo(-0.35, -0.5); ctx.lineTo(-0.16, 0); ctx.closePath(); }
  ctx.fillStyle = 'rgb(3,5,4)';
  ctx.fill();
  ctx.restore();

  // Grass along the near edge.
  ctx.strokeStyle = 'rgb(5,9,7)';
  ctx.lineWidth = Math.max(1, h * 0.012);
  ctx.lineCap = 'round';
  ctx.beginPath();
  const blades = Math.round(w / 9);
  for (let i = 0; i < blades; i++) {
    const x = (i + hashCoords(i, seed, 61)) * (w / blades);
    const tall = h * (0.05 + 0.1 * hashCoords(i, seed, 62) ** 2);
    const lean = (hashCoords(i, seed, 63) - 0.5) * tall * 0.8;
    ctx.moveTo(x, h);
    ctx.quadraticCurveTo(x, h - tall * 0.6, x + lean, h - tall);
  }
  ctx.stroke();
}

/** What hangs in a country's air (leaves, snow, ash, spores), drifting up or down the picture; thinner towards its foot, where a phone's text lies over it. */
function drawAir(ctx, w, h, air, seed, t) {
  const size = Math.min(h, w * 0.4);
  for (let i = 0; i < 18; i++) {
    const life = (t * 0.05 * (0.6 + 0.8 * hashCoords(i, seed, 91)) + hashCoords(i, seed, 92)) % 1;
    const x = hashCoords(i, seed, 93) * w + Math.sin(t * 0.7 + i * 1.9) * size * 0.06;
    const y = h * (air.fall > 0 ? life : 1 - life);
    ctx.fillStyle = rgb(air.mote, Math.sin(Math.PI * life) * (1 - 0.9 * y / h) * (0.45 + 0.5 * hashCoords(i, seed, 94)));
    ctx.beginPath();
    ctx.arc(x, y, Math.max(1, size * (0.005 + 0.007 * hashCoords(i, seed, 95))), 0, TAU);
    ctx.fill();
  }
}

/**
 * What moves, at time `t` (seconds): the place's own light breathing, mist
 * drifting along the ground, and small lights rising. `motion: false` draws
 * them once, held still.
 */
export function drawSceneLive(ctx, w, h, place, t) {
  const kind = SCENE_KINDS.includes(place.kind) ? place.kind : 'travel';
  const sky = skyOf(place);
  const air = airOf(place);
  const accent = SCENE_ACCENT[kind];
  const seed = (place.seed ?? 1) % 9973;
  const L = sceneLayout(w, h);
  const groundY = L.ground - h * 0.03;

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  // The place's light: a fire flickers, a rune breathes.
  for (const [x, y, r, power] of LIGHTS[kind] ?? []) {
    const beat = kind === 'camp' || kind === 'sanctuary'
      ? 0.78 + 0.14 * Math.sin(t * 9.1) + 0.08 * Math.sin(t * 15.7 + 1)
      : 0.8 + 0.2 * Math.sin(t * 1.4 + seed);
    const px = L.cx + x * L.u;
    const py = groundY + y * L.u;
    const pr = r * L.u * (0.92 + 0.08 * beat);
    const glow = ctx.createRadialGradient(px, py, 0, px, py, pr);
    glow.addColorStop(0, rgb(accent, 0.75 * power * beat));
    glow.addColorStop(0.35, rgb(accent, 0.24 * power * beat));
    glow.addColorStop(1, rgb(accent, 0));
    ctx.fillStyle = glow;
    ctx.fillRect(px - pr, py - pr, pr * 2, pr * 2);
  }
  // Marks that shine: a shrine's rune, a waystone's bands, a camp's flame, a chest's glint.
  ctx.fillStyle = rgb(mix(accent, [255, 255, 255], 0.35), 0.9);
  const U = (x, y, ww, hh) => ctx.fillRect(L.cx + x * L.u, groundY + y * L.u, ww * L.u, hh * L.u);
  if (kind === 'shrine') { U(-0.035, -1.0, 0.07, 0.42); U(-0.1, -0.86, 0.2, 0.05); U(-0.07, -0.5, 0.14, 0.05); }
  if (kind === 'waystone') for (const y of [-1.2, -0.95, -0.7]) U(-0.14, y, 0.28, 0.045);
  // The warden's eye-slit, and the mark on its shield.
  if (kind === 'pass') { U(-0.55, -1.08, 0.1, 0.025); U(-0.33, -0.86, 0.04, 0.22); U(-0.37, -0.78, 0.12, 0.04); }
  if (kind === 'camp' || kind === 'sanctuary') {
    const fx = L.cx + (kind === 'camp' ? 0.62 : 0) * L.u;
    const lick = 0.2 + 0.05 * Math.sin(t * 11) + 0.03 * Math.sin(t * 17.3);
    ctx.beginPath();
    ctx.moveTo(fx - 0.09 * L.u, groundY - 0.02 * L.u);
    ctx.quadraticCurveTo(fx - 0.07 * L.u, groundY - lick * 0.6 * L.u, fx + 0.02 * L.u * Math.sin(t * 7), groundY - lick * L.u);
    ctx.quadraticCurveTo(fx + 0.08 * L.u, groundY - lick * 0.5 * L.u, fx + 0.09 * L.u, groundY - 0.02 * L.u);
    ctx.closePath();
    ctx.fill();
  }
  if (kind === 'chest') {
    const tw = 0.5 + 0.5 * Math.sin(t * 2.3);
    ctx.globalAlpha = 0.4 + 0.6 * tw;
    const gx = L.cx + 0.02 * L.u;
    const gy = groundY - 0.37 * L.u;
    const r = 0.1 * L.u * (0.7 + 0.5 * tw);
    ctx.beginPath();
    ctx.moveTo(gx, gy - r); ctx.lineTo(gx + r * 0.22, gy - r * 0.22); ctx.lineTo(gx + r, gy); ctx.lineTo(gx + r * 0.22, gy + r * 0.22);
    ctx.lineTo(gx, gy + r); ctx.lineTo(gx - r * 0.22, gy + r * 0.22); ctx.lineTo(gx - r, gy); ctx.lineTo(gx - r * 0.22, gy - r * 0.22);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  // Small lights rising: sparks over a fire, motes over an anomaly, fireflies elsewhere (or what a country's air holds).
  const sparks = kind === 'camp' || kind === 'anomaly';
  if (air) drawAir(ctx, w, h, air, seed, t);
  const count = sparks ? 22 : 14;
  for (let i = 0; i < count; i++) {
    const life = (t * (sparks ? 0.22 : 0.07) * (0.6 + 0.8 * hashCoords(i, seed, 71)) + hashCoords(i, seed, 72)) % 1;
    const spread = sparks ? 0.7 * L.u : w * 0.5;
    const origin = sparks && kind === 'camp' ? L.cx + 0.62 * L.u : L.cx;
    const x = origin + (hashCoords(i, seed, 73) - 0.5) * 2 * spread + Math.sin(t * 0.9 + i * 2.1) * h * 0.03;
    const y = sparks ? groundY - life * L.u * 1.5 : h * (0.94 - hashCoords(i, seed, 74) * 0.42) - life * h * 0.1;
    const a = Math.sin(Math.PI * life) * (0.35 + 0.5 * (0.5 + 0.5 * Math.sin(t * 2.2 + i * 1.7)));
    ctx.fillStyle = rgb(sparks ? accent : air ? air.mote : [226, 220, 150], a);
    ctx.beginPath();
    ctx.arc(x, y, Math.max(1, h * (sparks ? 0.007 : 0.008)), 0, TAU);
    ctx.fill();
  }
  ctx.restore();

  // Mist along the ground, drifting.
  for (let i = 0; i < 4; i++) {
    const speed = (0.012 + 0.012 * hashCoords(i, seed, 81)) * (i % 2 ? 1 : -1);
    const x = (((hashCoords(i, seed, 82) + t * speed) % 1) + 1) % 1 * (w * 1.6) - w * 0.3;
    const y = L.ground - h * 0.02 + (hashCoords(i, seed, 83) - 0.5) * h * 0.12;
    const rx = w * (0.26 + 0.2 * hashCoords(i, seed, 84));
    const ry = h * (0.06 + 0.05 * hashCoords(i, seed, 85));
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, ry / rx);
    const m = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
    m.addColorStop(0, rgb(sky.haze, 0.2));
    m.addColorStop(1, rgb(sky.haze, 0));
    ctx.fillStyle = m;
    ctx.fillRect(-rx, -rx, rx * 2, rx * 2);
    ctx.restore();
  }

  // The edges fall away into the panel.
  const v = ctx.createRadialGradient(w / 2, h * 0.5, h * 0.4, w / 2, h * 0.5, Math.max(w * 0.62, h));
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, 'rgba(8,12,10,0.72)');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, w, h);
}

/**
 * Atmospheric overlay drawn over an illustrated banner image (`assets/banners/*`
 * or `assets/rooms/*`): a subtle Wake-band sky glaze, restrained ambient motes,
 * low drifting mist, and a soft edge vignette so the painted diorama breathes
 * and reacts to the Wake without obscuring the artwork.
 */
export function drawSceneAtmosphere(ctx, w, h, place, t) {
  const kind = SCENE_KINDS.includes(place.kind) ? place.kind : 'travel';
  const band = Math.max(0, Math.min(4, place.band ?? 0));
  const sky = skyOf(place);
  const air = airOf(place);
  const accent = SCENE_ACCENT[kind];
  const seed = (place.seed ?? 1) % 9973;

  // The country's light, thinly, from the top down: the picture is painted for anywhere.
  if (air) {
    const wash = ctx.createLinearGradient(0, 0, 0, h);
    wash.addColorStop(0, rgb(air.low, 0.24));
    wash.addColorStop(1, rgb(air.low, 0.1));
    ctx.fillStyle = wash;
    ctx.fillRect(0, 0, w, h);
  }

  // Wake sky tint: quiet stays untouched; rising Wake glazes the upper air in amber/crimson.
  if (band >= 1) {
    const strength = [0, 0.08, 0.16, 0.24, 0.34][band];
    const glaze = ctx.createLinearGradient(0, 0, 0, h * 0.78);
    glaze.addColorStop(0, rgb(sky.low, strength));
    glaze.addColorStop(0.55, rgb(sky.low, strength * 0.45));
    glaze.addColorStop(1, rgb(sky.low, 0));
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = glaze;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  // Restrained ambient motes / embers / fireflies.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const warm = kind === 'camp' || kind === 'sanctuary' || kind === 'spoils';
  const arcane = kind === 'anomaly' || kind === 'shrine' || kind === 'waystone';
  const count = warm || arcane ? 14 : 9;
  if (air) drawAir(ctx, w, h, air, seed, t);
  const moteColor = warm || arcane ? accent : [226, 220, 168];
  for (let i = 0; i < count; i++) {
    const life = (t * (warm ? 0.16 : 0.06) * (0.6 + 0.8 * hashCoords(i, seed, 71)) + hashCoords(i, seed, 72)) % 1;
    const x = (0.12 + 0.76 * hashCoords(i, seed, 73)) * w + Math.sin(t * 0.8 + i * 2.1) * h * 0.035;
    const y = h * (0.92 - hashCoords(i, seed, 74) * 0.55) - life * h * (warm ? 0.42 : 0.14);
    const a = Math.sin(Math.PI * life) * (0.22 + 0.35 * (0.5 + 0.5 * Math.sin(t * 2.0 + i * 1.7)));
    ctx.fillStyle = rgb(moteColor, a);
    ctx.beginPath();
    ctx.arc(x, y, Math.max(1, h * 0.0065), 0, TAU);
    ctx.fill();
  }
  ctx.restore();

  // Low drifting mist along the ground.
  for (let i = 0; i < 3; i++) {
    const speed = (0.01 + 0.01 * hashCoords(i, seed, 81)) * (i % 2 ? 1 : -1);
    const x = (((hashCoords(i, seed, 82) + t * speed) % 1) + 1) % 1 * (w * 1.6) - w * 0.3;
    const y = h * (0.84 + (hashCoords(i, seed, 83) - 0.5) * 0.12);
    const rx = w * (0.28 + 0.18 * hashCoords(i, seed, 84));
    const ry = h * (0.07 + 0.04 * hashCoords(i, seed, 85));
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, ry / rx);
    const m = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
    m.addColorStop(0, rgb(sky.haze, 0.14));
    m.addColorStop(1, rgb(sky.haze, 0));
    ctx.fillStyle = m;
    ctx.fillRect(-rx, -rx, rx * 2, rx * 2);
    ctx.restore();
  }

  // Soft edge vignette so the illustration nests cleanly into the carved dialog frame.
  const v = ctx.createRadialGradient(w / 2, h * 0.46, h * 0.38, w / 2, h * 0.48, Math.max(w * 0.64, h));
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, 'rgba(8,12,10,0.62)');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, w, h);
}
