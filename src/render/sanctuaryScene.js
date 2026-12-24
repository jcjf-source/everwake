/**
 * The sanctuary as a place (Sanctuary A, "the place itself"): a painted
 * twilight clearing among the standing stones, brought to life with
 * flickering hearth light, rising embers, drifting mist, breathing lantern
 * halos, and a Wake-tinted sky.
 *
 * Each station (`tent`, `workbench`, `stone`, `armoury`, `hearth`, `gate`)
 * has an interactive hit region (`data-station`) aligned to its landmark in
 * `assets/sanctuary/sanctuary.webp` so tapping the painting opens it and
 * the open station glows softly. Each tool researched at the workbench is a
 * layer of its own (`data-tool`). The garden, yard and writing desk are
 * separate layers (`data-building`) that stay in the clearing once built.
 *
 * The place also keeps a record of the world's long road (systems/saga.js):
 * five stones of the ring each carry a mark (`data-stone`), carved and dark
 * until its deed is done and burning gold after, and the last deed lights
 * the centre of the great stone's sun. A station not yet opened lies
 * in shadow (`data-shade`) until it is uncovered. The hearth's flame moves,
 * fireflies drift in the grass, and the fire stands taller as the Company's
 * Ledger fills (`fire`, 0 to 1). A candle burns at the foot of the great
 * stone for each country's lord that has fallen, in that country's colour
 * (`data-candle`), and the Heart set in the socket hangs as a light over the
 * armoury (`heart`).
 *
 * SVG markup in a 1600 × 1000 box (`VIEW`), shown with
 * `preserveAspectRatio="xMidYMid slice"`; the stations' buttons are placed
 * over it at `STATIONS[id].at`, in the same box (ui/sanctuaryPanel.js).
 * The sky wash follows the Wake's band at its peak (render/sceneArt.js SKIES).
 * Pure: reads only what it is given.
 */
import { SKIES } from './sceneArt.js';
import { PROJECTS, TOOL_IDS } from '../data/research.js';

/** The scene's box, in its own units. */
export const VIEW = Object.freeze({ w: 1600, h: 1000 });

/**
 * The stations, in the order they are read (left to right across the
 * scene; the hearth, then the gate, last). `at`: where the station's
 * button stands (its foot, centred); `frame`: the part of the scene that
 * is the station's own picture, for the open station's header.
 */
export const STATIONS = Object.freeze({
  tent: Object.freeze({ id: 'tent', name: 'Wanderer’s tent', at: [235, 498], frame: [20, 460, 420, 350] }),
  workbench: Object.freeze({ id: 'workbench', name: 'Workbench', at: [576, 608], frame: [435, 580, 275, 225] }),
  stone: Object.freeze({ id: 'stone', name: 'Insight stone', at: [905, 300], frame: [660, 200, 280, 380] }),
  armoury: Object.freeze({ id: 'armoury', name: 'Armoury', at: [1195, 605], frame: [1000, 520, 280, 290] }),
  hearth: Object.freeze({ id: 'hearth', name: 'Hearth', at: [800, 922], frame: [660, 665, 280, 235] }),
  gate: Object.freeze({ id: 'gate', name: 'The gate', at: [1409, 430], frame: [1270, 235, 285, 300] }),
});
export const STATION_IDS = Object.freeze(Object.keys(STATIONS));

/**
 * Each prop's source rectangle in clearing.webp and the spot where it rests
 * in the painting (centre x, foot y, width). The shadows sit below the feet.
 */
export const TOOL_LAYERS = Object.freeze({
  rope: Object.freeze({ crop: [104, 460, 232, 400], at: [477, 758, 50], hanging: true }),
  lantern: Object.freeze({ crop: [569, 476, 193, 364], at: [674, 661, 32], light: true }),
  mask: Object.freeze({ crop: [892, 513, 417, 320], at: [1034, 787, 76] }),
  raft: Object.freeze({ crop: [1336, 117, 427, 246], at: [165, 917, 216] }),
  picks: Object.freeze({ crop: [1431, 462, 262, 410], at: [1242, 792, 78] }),
});

const BUILDINGS = Object.freeze({
  herbGarden: { crop: [13, 87, 429, 292], at: [352, 849, 169], flip: true },
  stoneYard: { crop: [451, 105, 428, 276], at: [1400, 766, 198] },
  scribeDesk: { crop: [902, 33, 429, 360], at: [585, 678, 114] },
});

/**
 * The 1920 × 1072 painting is centre-cropped. Its pixels map to scene coordinates via
 * (800 + (x - 960) * 1000 / 1072, y * 1000 / 1072). Follow each facet's slant and width.
 * The marks are the silhouettes of cuts, with tapered ends like the sun in the painting.
 */
export const STONE_MARKS = Object.freeze({
  home: Object.freeze({ at: [667, 437], face: 'skewX(2) scale(.87 1)',
    d: 'M0-32L2-17Q16-12 16 1L13 17L12 1Q12-9 0-14Q-11-8-12 2L-14 17L-16 1Q-16-11-2-17Z'
      + 'M0-9L5 4L0 11L-5 4ZM-11 12Q0 19 11 12Q8 17 1 18L0 31L-2 18Q-9 16-11 12Z' }),
  guard: Object.freeze({ at: [935, 425], face: 'skewX(-3) scale(.88 1)',
    d: 'M0-34L4-12L2 6Q11 6 18 0Q14 9 2 10L1 18L6 21L1 23L0 31L-1 23L-6 21L-1 18L-2 10Q-13 9-18 0Q-10 6-2 6L-4-12Z'
      + 'M-14-18L-8-11L-9-1ZM14-18L8-11L9-1Z' }),
  seal1: Object.freeze({ at: [548, 384], face: 'skewX(-5) skewY(-6) scale(1 1.12)', d: sealCut(1) }),
  seal2: Object.freeze({ at: [1044, 405], face: 'skewX(4) skewY(7) scale(1.07 1.18)', d: sealCut(2) }),
  seal3: Object.freeze({ at: [1127, 418], face: 'skewX(4) scale(.8 .94)', d: sealCut(3) }),
  // Complete the sun inside its painted rim. Rays outside the rim would cross onto the sky.
  warden: Object.freeze({ at: [800, 365], face: 'translate(-1 4)', crown: true,
    d: 'M0-22L3-6L14-14L6-3L23 0L6 3L14 14L3 6L0 22L-3 6L-14 14L-6 3L-23 0L-6-3L-14-14L-3-6Z' }),
});
export const STONE_IDS = Object.freeze(Object.keys(STONE_MARKS));

/** A split ring and a tally of the seals. */
function sealCut(n) {
  const tally = Array.from({ length: n }, (_, i) => {
    const x = 7 * (i - (n - 1) / 2);
    const length = 13 - Math.abs(x) * .7;
    return `M${x} 10l2 5-2 ${length}-2 -${length}Z`;
  });
  return 'M0-33L2-18Q14-14 16-4L22-3L16-2Q15 6 7 9Q13 3 12-4Q11-12 0-15Q-11-12-12-4Q-13 2-7 9Q-15 6-16-2L-22-3L-16-4Q-15-14-2-18Z'
    + 'M0-12L6-3L0 6L-6-3ZM0-7L-3-3L0 2L3-3Z' + tally.join('');
}

/**
 * A candle at the foot of the great stone for each country's lord (data/countries.js), left to right in the
 * countries' own order: `[x, y, colour]`. Unlit, a candle is not seen at all.
 */
export const CANDLES = Object.freeze({
  greenwood: Object.freeze([737, 598, '#c9f27a']),
  emberwood: Object.freeze([758, 603, '#ffb04a']),
  drownmoor: Object.freeze([779, 606, '#8ff0c0']),
  barrowdowns: Object.freeze([800, 607, '#e6eefc']),
  ashlands: Object.freeze([821, 606, '#ff6a2a']),
  palereach: Object.freeze([842, 603, '#a9dcff']),
  gloamwood: Object.freeze([863, 598, '#c79aff']),
});

/** The colour of each Heart's light over the armoury (data/anomalies.js HEARTS), and where it hangs. */
export const HEART_LIGHTS = Object.freeze({ drift: '#d6ecff', stillwater: '#6fd4ee', hollowLight: '#fff2a8', mirefog: '#a9e6a4' });
export const HEART_AT = Object.freeze([1142, 604]);

/** The shadow over a station not yet opened: an ellipse `[cx, cy, rx, ry]` over its landmark. */
export const SHADES = Object.freeze({
  workbench: Object.freeze([588, 700, 185, 135]),
  armoury: Object.freeze([1118, 668, 175, 185]),
});

/** Fireflies in the grass: [x, y, delaySec, durSec, driftX, driftY]. */
const FIREFLIES = [
  [118, 842, 0.0, 7.5, 36, -22], [246, 905, 2.2, 9.0, -28, -30], [402, 868, 4.1, 8.2, 22, -18],
  [506, 930, 1.3, 10.0, 30, -26], [612, 596, 5.2, 8.8, -18, -14], [958, 612, 3.0, 9.4, 20, -16],
  [1088, 902, 0.8, 8.6, -32, -24], [1232, 856, 4.6, 7.8, 26, -20], [1348, 716, 2.7, 9.8, -22, -28],
  [1466, 884, 6.0, 8.4, 18, -22], [1296, 566, 1.9, 10.4, -16, -12], [338, 640, 3.7, 9.2, 24, -18],
];

const hex = (c) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);

/** Deterministic embers rising from the hearth: [x, y, radius, delaySec, durSec, driftX]. */
const EMBERS = [
  [778, 768, 2.2, 0.0, 4.4, -14],
  [792, 756, 1.8, 0.7, 3.8, 12],
  [808, 764, 2.5, 1.3, 4.9, -10],
  [820, 772, 1.6, 2.1, 3.6, 18],
  [785, 774, 2.0, 2.8, 4.5, -20],
  [800, 752, 2.4, 0.4, 4.2, 8],
  [814, 760, 1.7, 1.8, 3.9, -12],
  [770, 776, 1.5, 3.1, 4.7, 15],
  [796, 766, 2.1, 3.6, 4.1, -8],
  [826, 774, 1.8, 1.0, 4.6, 22],
  [789, 762, 1.4, 2.4, 3.5, -16],
  [806, 770, 2.0, 3.9, 4.8, 10],
  [775, 764, 1.6, 1.5, 4.3, 14],
  [818, 758, 2.2, 2.9, 5.0, -18],
  [802, 775, 1.5, 0.2, 3.7, -6],
  [794, 750, 1.9, 3.3, 4.4, 16],
];

/**
 * Interactive hit regions and subtle ambient highlights over each painted
 * landmark so clicking the artwork opens the station and hovering/opening
 * illuminates it naturally.
 */
const STATION_ART = {
  tent: () => `
    <path d="M24 755L135 510L335 488L435 765L265 820L24 755Z" class="ss-hit"/>
    <circle cx="341" cy="560" r="54" class="ss-lantern-halo"/>`,
  workbench: () => `
    <path d="M445 648L690 638L688 772L458 782Z" class="ss-hit"/>`,
  stone: () => `
    <path d="M716 575L735 280L792 212L850 245L864 565Z" class="ss-hit"/>
    <circle cx="800" cy="365" r="92" class="ss-stone-glow"/>
    <circle cx="800" cy="365" r="36" class="ss-rune-core"/>`,
  armoury: () => `
    <path d="M1035 612L1238 595L1255 792L1028 765Z" class="ss-hit"/>`,
  hearth: () => `
    <ellipse cx="800" cy="790" rx="135" ry="96" class="ss-hit"/>
    <ellipse cx="800" cy="805" rx="345" ry="125" class="ss-fire-bounce"/>
    <circle cx="800" cy="765" r="142" class="ss-fire-glow"/>`,
  gate: () => `
    <path d="M1315 515L1330 290L1412 245L1498 300L1510 512Z" class="ss-hit"/>
    <ellipse cx="1409" cy="415" rx="76" ry="96" class="ss-gate-light"/>`,
};

const atlasImage = (id) => `<image${id ? ` id="${id}"` : ''} width="1774" height="887" href="assets/sanctuary/clearing.webp"/>`;

/** The workbench shows exactly what a project will put in the clearing. */
export function projectArt(key) {
  const layer = BUILDINGS[key] ?? TOOL_LAYERS[key];
  if (!layer) return '';
  const { crop } = layer;
  const scale = 90 / Math.max(crop[2], crop[3]);
  const w = crop[2] * scale, h = crop[3] * scale;
  return `<svg x="${(100 - w) / 2}" y="${(100 - h) / 2}" width="${w}" height="${h}" viewBox="${crop.join(' ')}" overflow="hidden">${atlasImage()}</svg>`;
}

/** One atlas for the whole clearing. Keep the original aspect of every prop. */
function prop(key, kind, layer, atlas, backdrop) {
  const { crop, at: [x, y, width], flip, hanging, light } = layer;
  const height = Math.round(width * crop[3] / crop[2]);
  const label = backdrop ? '' : `<title>Built: ${PROJECTS[key].name}</title>`;
  // The nested SVG's bounds include the entire atlas. Use the visible crop
  // for taps, with a little extra room for narrow objects like the lantern.
  const hit = Math.max(56, width);
  const shadow = hanging ? '' : `<ellipse cy="${-width * .075}" rx="${width * .48}" ry="${Math.max(5, width * .087)}" class="ss-contact"/>`;
  return `<g class="ss-tool${kind === 'building' ? ' ss-building' : ''}" data-${kind}="${key}" transform="translate(${x} ${y})${flip ? ' scale(-1 1)' : ''}">
    ${label}${shadow}
    ${light ? '<circle cy="-19" r="60" class="ss-lantern-halo"/>' : ''}
    <svg x="${-width / 2}" y="${-height}" width="${width}" height="${height}" viewBox="${crop.join(' ')}" overflow="hidden" class="ss-prop">
      <use href="#${atlas}"/>
    </svg>
    ${light ? '<circle cy="-19" r="27" class="ss-lantern-halo"/>' : ''}
    ${backdrop ? '' : `<rect class="ss-prop-hit" x="${-hit / 2}" y="${-height}" width="${hit}" height="${height}"/>`}
  </g>`;
}

// Only the view from the title has a foreground canopy. The two sprays of
// fir move past the edges of the clearing, well outside the ring of stones.
const BOUGHS = `
  <g class="ss-boughs" fill="var(--fjord-abyss)">
    <path d="M-50-35H32Q60 40 122 75L85 69L97 87L73 78Q129 149 219 169Q187 174 162 165L178 180L140 170L150 187Q108 179 68 144Q98 194 153 215L103 205L112 226L82 211L92 240L47 197L52 224L19 178L-50 135Z"/>
    <path d="M-50 58Q-10 182 100 242L63 235L82 255L59 249Q103 305 180 335L144 332L155 347L123 336L136 356Q77 338 38 293L57 335L24 318Q51 384 120 416L81 409L94 427L55 408L68 438L13 390L16 420L-50 337Z"/>
    <path d="M1660-40H1557Q1508 64 1420 106L1468 98L1451 115L1490 104L1482 125L1536 91Q1484 188 1387 207Q1417 211 1449 202L1430 223L1477 204L1456 237Q1514 222 1554 161L1532 215L1564 194Q1547 257 1478 289L1517 285L1497 305Q1537 292 1574 261L1559 287L1660 232Z"/>
    <path d="M-20 35Q68 157 177 165L127 150L141 165Q88 152 56 122L70 146ZM-15 195Q56 299 150 330L116 312L124 325Q54 285 39 256L43 271ZM1620 31Q1523 182 1420 203L1469 182L1462 195Q1522 163 1544 123L1537 148Z" fill="var(--frost-700)" opacity=".14"/>
  </g>`;

/**
 * The scene's markup (the inside of an `<svg viewBox="0 0 1600 1000">`).
 * `band`: the Wake's band at its peak (0 Quiet … 4 Breaking); `tools`: the tool ids built (data/research.js);
 * `buildings`: the completed sanctuary building ids;
 * `idPrefix`: makes the gradients' ids the page's own; `saga`: the stones of the ring, `[{ id, lit }]`
 * (systems/saga.js: only those given are cut); `shaded`: the stations still in shadow (`SHADES`); `fire`: how
 * tall the hearth's fire stands, 0 to 1; `candles`: the countries whose lord has a candle here, `[{ country, lit }]`
 * (`CANDLES`); `heart`: the kind of Heart set in the socket, or null. A
 * `backdrop` is the title's more distant view, with no labels or controls.
 */
export function sanctuarySceneMarkup({ band = 0, tools = [], buildings = [], idPrefix = 'ss', saga = [], shaded = [], fire = 0, candles = [], heart = null, backdrop = false } = {}) {
  const clamped = Math.max(0, Math.min(SKIES.length - 1, band | 0));
  const sky = SKIES[clamped];
  const id = (s) => `${idPrefix}-${s}`;
  const skyOpacity = (0.14 + clamped * 0.06).toFixed(2);
  const layers = [
    ...Object.entries(BUILDINGS).filter(([key]) => buildings.includes(key)).map(([key, layer]) =>
      prop(key, 'building', layer, id('props'), backdrop)),
    ...TOOL_IDS.filter((key) => tools.includes(key)).map((key) =>
      prop(key, 'tool', TOOL_LAYERS[key], id('props'), backdrop)),
  ].join('');
  const stones = saga.filter((x) => STONE_MARKS[x?.id]).map((x) => {
    const m = STONE_MARKS[x.id];
    const [cx, cy] = m.at;
    return `<g class="ss-stone-mark${m.crown ? ' ss-stone-mark--crown' : ''}${x.lit ? ' is-lit' : ''}" data-stone="${x.id}" transform="translate(${cx} ${cy})" fill-rule="evenodd">`
      + `<g transform="${m.face}"><ellipse rx="42" ry="60" class="ss-mark-glow"/>`
      + (m.crown ? '' : `<path d="${m.d}" class="ss-mark-cut" filter="url(#${id('etch')})"/>`)
      + `<path d="${m.d}" class="ss-mark-light" fill="url(#${id('carving')})"/>`
      + `<path d="${m.d}" class="ss-mark-line" filter="url(#${id('etch')})" fill="url(#${id('carving')})"/></g>`
      + '<circle r="26" class="ss-mark-burst"/>'
      // (The crown is not tapped: it lies on the great stone, which is the Insight stone's own.)
      + (m.crown || backdrop ? '' : '<circle r="30" class="ss-mark-hit"><title></title></circle>') + '</g>';
  }).join('');
  const shades = Object.keys(SHADES).map((k) => {
    const [cx, cy, rx, ry] = SHADES[k];
    return `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" class="ss-shade${shaded.includes(k) ? ' is-down' : ''}" data-shade="${k}"/>`;
  }).join('');
  const fireflies = FIREFLIES.map(([x, y, delay, dur, dx, dy]) =>
    `<circle cx="${x}" cy="${y}" r="2.6" class="ss-firefly" style="--delay:${delay}s;--dur:${dur}s;--dx:${dx}px;--dy:${dy}px"/>`
  ).join('');
  const lights = candles.filter((c) => CANDLES[c?.country]).map((c) => {
    const [x, y, colour] = CANDLES[c.country];
    // A stub of tallow, a flame in the country's colour, and its light on the stone behind.
    return `<g class="ss-candle${c.lit ? ' is-lit' : ''}" data-candle="${c.country}" transform="translate(${x} ${y}) scale(1.5)" style="--candle:${colour}">`
      + '<circle r="15" cy="-13" class="ss-candle-glow"/><rect x="-2.6" y="-7" width="5.2" height="9" rx="1.2" class="ss-candle-wax"/>'
      + '<path d="M0-8C-4-12-3.4-17 0-23C3.4-17 4-12 0-8Z" class="ss-candle-flame"/>'
      + '<circle r="14" cy="-10" class="ss-candle-hit"><title></title></circle></g>';
  }).join('');
  const heartLight = HEART_LIGHTS[heart]
    ? `<g class="ss-heart" data-heart="${heart}" transform="translate(${HEART_AT[0]} ${HEART_AT[1]})" style="--heart:${HEART_LIGHTS[heart]}">`
      + '<circle r="26" class="ss-heart-glow"/><path d="M0-15L9 0L0 15L-9 0Z" class="ss-heart-core"/></g>'
    : '';
  const tall = Math.max(0, Math.min(1, Number(fire) || 0));
  // (Over the title's painting it lies under what moves: over it, it would be a layer the size of the scene, some 50 MB.)
  const vignette = `<rect width="1600" height="1000" fill="url(#${id('vignette')})" class="ss-vignette"/>`;
  const embers = EMBERS.map(([x, y, r, delay, dur, dx]) =>
    `<circle cx="${x}" cy="${y}" r="${r}" class="ss-ember" style="--delay:${delay}s;--dur:${dur}s;--dx:${dx}px"/>`
  ).join('');
  return `
  <defs>
    ${layers ? atlasImage(id('props')) : ''}
    <filter id="${id('etch')}" x="-15%" y="-10%" width="130%" height="120%" color-interpolation-filters="sRGB">
      <feTurbulence type="fractalNoise" baseFrequency=".16" numOctaves="2" seed="3" result="grain"/>
      <feDisplacementMap in="SourceGraphic" in2="grain" xChannelSelector="R" yChannelSelector="B" scale="1.2"/>
      <feGaussianBlur stdDeviation=".38"/>
      <feDropShadow dx=".55" dy="1.1" stdDeviation=".32" flood-color="var(--frost-100)" flood-opacity=".38"/>
    </filter>
    <linearGradient id="${id('carving')}" x1=".25" y1="0" x2=".6" y2="1">
      <stop stop-color="#d08a48"/>
      <stop offset=".24" stop-color="#f4bf78"/>
      <stop offset=".48" stop-color="#ffe4a7"/>
      <stop offset=".7" stop-color="#ffcd83"/>
      <stop offset="1" stop-color="#bd723a"/>
    </linearGradient>
    <linearGradient id="${id('sky')}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${hex(sky.top)}" stop-opacity="${skyOpacity}"/>
      <stop offset="0.55" stop-color="${hex(mix(sky.top, sky.low, 0.55))}" stop-opacity="${(Number(skyOpacity) * 0.65).toFixed(2)}"/>
      <stop offset="1" stop-color="${hex(sky.low)}" stop-opacity="0"/>
    </linearGradient>
    <radialGradient id="${id('warm')}">
      <stop offset="0" stop-color="#ffb85c" stop-opacity="0.42"/>
      <stop offset="0.45" stop-color="#e88732" stop-opacity="0.18"/>
      <stop offset="1" stop-color="#e88732" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="${id('bounce')}">
      <stop offset="0" stop-color="#f29d46" stop-opacity="0.22"/>
      <stop offset="0.6" stop-color="#d47228" stop-opacity="0.08"/>
      <stop offset="1" stop-color="#d47228" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="${id('gold')}">
      <stop offset="0" stop-color="#f7dc96" stop-opacity="0.45"/>
      <stop offset="0.48" stop-color="#d9b25f" stop-opacity="0.16"/>
      <stop offset="1" stop-color="#d9b25f" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="${id('gatelight')}">
      <stop offset="0" stop-color="#9fe0d6" stop-opacity="0.34"/>
      <stop offset="0.55" stop-color="#64b5ad" stop-opacity="0.12"/>
      <stop offset="1" stop-color="#64b5ad" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="${id('mist')}">
      <stop offset="0" stop-color="#9cc0bc" stop-opacity="0.18"/>
      <stop offset="0.6" stop-color="#7ca3a0" stop-opacity="0.07"/>
      <stop offset="1" stop-color="#7ca3a0" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="${id('moonbeam')}">
      <stop offset="0" stop-color="#d8ece8" stop-opacity="0.16"/>
      <stop offset="0.55" stop-color="#a8cbc5" stop-opacity="0.05"/>
      <stop offset="1" stop-color="#a8cbc5" stop-opacity="0"/>
    </radialGradient>
    <clipPath id="${id('valley')}">
      <path d="M0 240H400L440 355L431 472L417 530H0Z
        M493 371L522 365L514 439L508 520L500 520Z M604 382L644 384L635 410L628 523L618 523Z
        M663 270H741L727 400L717 451L715 532H707L697 441L689 401L679 385L693 379L690 350L663 343Z
        M855 262H999L992 365L982 460L983 517L972 529L964 442L957 381L944 370L921 370L913 377L904 461L893 527L885 527L874 431Z
        M1075 381L1099 379L1093 454L1096 515H1090Z M1160 278H1600V526H1175L1168 448L1156 363Z"/>
    </clipPath>
    <radialGradient id="${id('shade')}">
      <stop offset="0" stop-color="#05090b" stop-opacity="0.86"/>
      <stop offset="0.62" stop-color="#05090b" stop-opacity="0.7"/>
      <stop offset="1" stop-color="#05090b" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="${id('flame')}" cx="0.5" cy="0.8" r="0.7">
      <stop offset="0" stop-color="#fff0b8" stop-opacity="0.95"/>
      <stop offset="0.4" stop-color="#ffb347" stop-opacity="0.7"/>
      <stop offset="1" stop-color="#e2531b" stop-opacity="0"/>
    </radialGradient>
    <filter id="${id('soft')}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="5"/></filter>
    <filter id="${id('haze')}" x="-150%" y="-150%" width="400%" height="400%"><feGaussianBlur stdDeviation="13"/></filter>
    <linearGradient id="${id('vignette')}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#070d0c" stop-opacity="0.42"/>
      <stop offset="0.22" stop-color="#070d0c" stop-opacity="0"/>
      <stop offset="0.82" stop-color="#070d0c" stop-opacity="0"/>
      <stop offset="1" stop-color="#070d0c" stop-opacity="0.35"/>
    </linearGradient>
  </defs>
  <g class="ss-root" id="${id('root')}" style="--ss-warm:url(#${id('warm')});--ss-bounce:url(#${id('bounce')});--ss-gold:url(#${id('gold')});--ss-gate:url(#${id('gatelight')});--ss-mist:url(#${id('mist')});--ss-shade:url(#${id('shade')});--ss-flame:url(#${id('flame')});--ss-soft:url(#${id('soft')});--ss-haze:url(#${id('haze')});--fire:${(0.86 + tall * 0.4).toFixed(2)}">
    <image href="assets/sanctuary/sanctuary.webp" x="0" y="0" width="1600" height="1000" preserveAspectRatio="xMidYMid slice" class="ss-painting"/>
    <rect width="1600" height="640" fill="url(#${id('sky')})" class="ss-sky-wash"/>
    <ellipse cx="404" cy="95" rx="677" ry="204" transform="rotate(41 404 95)" fill="url(#${id('moonbeam')})" class="ss-moonbeam"/>
    ${backdrop ? vignette : ''}
    <g class="ss-mist-layer" aria-hidden="true">
      <g clip-path="url(#${id('valley')})">
        <ellipse cx="507" cy="415" rx="304" ry="88" class="ss-mist ss-mist--b"/>
        <ellipse cx="1020" cy="405" rx="342" ry="80" class="ss-mist ss-mist--a"/>
      </g>
      <ellipse cx="640" cy="545" rx="420" ry="76" class="ss-mist ss-mist--a"/>
      <ellipse cx="1180" cy="520" rx="360" ry="68" class="ss-mist ss-mist--b"/>
      <ellipse cx="1415" cy="490" rx="180" ry="52" class="ss-mist ss-mist--c"/>
    </g>
    <g class="ss-lanterns-ambient" aria-hidden="true">
      <circle cx="1280" cy="475" r="36" class="ss-lantern-halo ss-lantern-halo--path"/>
      <circle cx="1513" cy="540" r="40" class="ss-lantern-halo ss-lantern-halo--path2"/>
    </g>
    ${STATION_IDS.map((s) => `<g class="ss-station" data-station="${s}">${STATION_ART[s]()}</g>`).join('')}
    <g class="ss-stones">${stones}</g>
    <g class="ss-candles">${lights}</g>
    <g class="ss-hearts" aria-hidden="true">${heartLight}</g>
    <g class="ss-flames" aria-hidden="true" transform="translate(800 812)">
      <g class="ss-flames__size">
        <path d="M0 0C-34-28-30-70-6-112C-2-84 22-74 26-40C30-18 18-6 0 0Z" class="ss-flame ss-flame--a"/>
        <path d="M-10 0C-30-22-22-52-12-78C-6-58 8-50 8-28C8-12 0-4-10 0Z" class="ss-flame ss-flame--b"/>
        <path d="M12 0C0-18 4-44 18-66C20-48 32-40 30-22C28-10 22-4 12 0Z" class="ss-flame ss-flame--c"/>
      </g>
    </g>
    <g class="ss-embers" aria-hidden="true">${embers}</g>
    <g class="ss-fireflies" aria-hidden="true">${fireflies}</g>
    <g class="ss-shades" aria-hidden="true">${shades}</g>
    <g class="ss-motes" aria-hidden="true"></g>
    ${layers}
    ${backdrop ? BOUGHS : ''}
    ${backdrop ? '' : vignette}
  </g>`;
}

/**
 * Where a point of the scene lands on a screen `w` × `h` when the scene is
 * shown to cover it (`xMidYMid slice`), as fractions of the screen: what the
 * stations' buttons use. Pure, for tests and for any code that must agree with the CSS.
 */
export function coverPoint([x, y], w, h) {
  const k = Math.max(w / VIEW.w, h / VIEW.h);
  return [(w / 2 + (x - VIEW.w / 2) * k) / w, (h / 2 + (y - VIEW.h / 2) * k) / h];
}
