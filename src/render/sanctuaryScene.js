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
 * layer of its own (`data-tool`), shown in the scene once it is built.
 *
 * The place also keeps a record of the world's long road (systems/saga.js):
 * five stones of the ring each carry a mark (`data-stone`), carved and dark
 * until its deed is done and burning gold after, and the last deed puts a
 * crown of rays round the great stone's sun. A station not yet opened lies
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
import { TOOL_IDS } from '../data/research.js';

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

/** Each tool's layer: where its label hangs (the tool itself is drawn by `TOOL_ART`). */
export const TOOL_LAYERS = Object.freeze({
  rope: Object.freeze({ label: [478, 792] }),
  lantern: Object.freeze({ label: [692, 608] }),
  mask: Object.freeze({ label: [1005, 795] }),
  raft: Object.freeze({ label: [148, 895] }),
  picks: Object.freeze({ label: [1165, 792] }),
});

/**
 * Where each stone's mark is cut (systems/saga.js SAGA_IDS): `at` its middle, `d` its lines in a box some
 * 44 units across round 0,0. The first two stand nearest the middle of the ring, so a narrow screen (which
 * shows only the middle of the scene) sees them lit first. The last deed's mark is the crown round the sun.
 */
export const STONE_MARKS = Object.freeze({
  home: Object.freeze({ at: [683, 452], d: 'M-15 16V-3L0-17L15-3V16M-5 16V5H5V16' }),
  guard: Object.freeze({ at: [921, 444], d: 'M-13-16H13V1C13 11 0 19 0 19C0 19-13 11-13 1ZM0-16V19' }),
  seal1: Object.freeze({ at: [604, 452], d: 'M0-19L13-5L0 9L-13-5ZM0 14V21' }),
  seal2: Object.freeze({ at: [1003, 418], d: 'M0-19L13-5L0 9L-13-5ZM-5 14V21M5 14V21' }),
  seal3: Object.freeze({ at: [1092, 452], d: 'M0-19L13-5L0 9L-13-5ZM-9 14V21M0 14V21M9 14V21' }),
  warden: Object.freeze({ at: [800, 365], crown: true, d: crownPath(84, 104, 16) }),
});
export const STONE_IDS = Object.freeze(Object.keys(STONE_MARKS));

/** A crown of `n` rays from radius `r0` to `r1` round 0,0, as a path. */
function crownPath(r0, r1, n) {
  let d = '';
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2;
    const long = i % 2 === 0 ? r1 : (r0 + r1) / 2;
    d += `M${(Math.cos(a) * r0).toFixed(1)} ${(Math.sin(a) * r0).toFixed(1)}L${(Math.cos(a) * long).toFixed(1)} ${(Math.sin(a) * long).toFixed(1)}`;
  }
  return d;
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

/** Each tool, once built: subtle illustrated props placed around the camp. */
const TOOL_ART = {
  rope: () => `
    <path d="M534 734c-22 0-30 22-18 32s34 8 32-10-22-22-32-8" class="ss-rope"/>
    <path d="M526 768c-8 18-6 30 2 44" class="ss-rope"/>`,
  lantern: () => `
    <circle cx="688" cy="634" r="34" class="ss-lantern-glow"/>
    <path d="M688 614v8" class="ss-post-thin"/>
    <path d="M679 622h18l2 24h-22z" class="ss-lantern"/>`,
  mask: () => `
    <path d="M982 720c8-6 24-6 32 0v12c0 10-6 16-16 16s-16-6-16-16z" class="ss-mask"/>
    <path d="M990 734h16" class="ss-mask-line"/>`,
  raft: () => `
    <g class="ss-raft">
      <path d="M88 866h170v11H88zM94 853h158v11H94zM100 840h146v11H100z"/>
      <path d="M124 836v44M222 836v44" class="ss-rope"/>
    </g>`,
  picks: () => `
    <path d="M1152 678v82M1170 680v82" class="ss-pick-shaft"/>
    <path d="M1138 684c8-6 18-6 26 0M1158 686c8-6 18-6 26 0" class="ss-pick-head"/>`,
};

/**
 * The scene's markup (the inside of an `<svg viewBox="0 0 1600 1000">`).
 * `band`: the Wake's band at its peak (0 Quiet … 4 Breaking); `tools`: the tool ids built (data/research.js);
 * `idPrefix`: makes the gradients' ids the page's own; `saga`: the stones of the ring, `[{ id, lit }]`
 * (systems/saga.js: only those given are cut); `shaded`: the stations still in shadow (`SHADES`); `fire`: how
 * tall the hearth's fire stands, 0 to 1; `candles`: the countries whose lord has a candle here, `[{ country, lit }]`
 * (`CANDLES`); `heart`: the kind of Heart set in the socket, or null.
 */
export function sanctuarySceneMarkup({ band = 0, tools = [], idPrefix = 'ss', saga = [], shaded = [], fire = 0, candles = [], heart = null } = {}) {
  const clamped = Math.max(0, Math.min(SKIES.length - 1, band | 0));
  const sky = SKIES[clamped];
  const id = (s) => `${idPrefix}-${s}`;
  const built = new Set(tools.filter((t) => TOOL_IDS.includes(t)));
  const skyOpacity = (0.14 + clamped * 0.06).toFixed(2);
  const toolLayer = (t) => {
    const [lx, ly] = TOOL_LAYERS[t].label;
    return `<g class="ss-tool" data-tool="${t}">${TOOL_ART[t]()}<g class="ss-tag" transform="translate(${lx} ${ly})"><rect x="-4" y="-21" width="${toolTagWidth(t)}" height="28" rx="5"/><text x="8" y="-2">Built: ${TOOL_TAGS[t]}</text></g></g>`;
  };
  const stones = saga.filter((x) => STONE_MARKS[x?.id]).map((x) => {
    const m = STONE_MARKS[x.id];
    const [cx, cy] = m.at;
    // Each mark is cut twice (the shadow of the cut, then its line), with a soft light behind it and a ring that bursts as it is lit.
    return `<g class="ss-stone-mark${m.crown ? ' ss-stone-mark--crown' : ''}${x.lit ? ' is-lit' : ''}" data-stone="${x.id}" transform="translate(${cx} ${cy})${m.crown ? '' : ' scale(1.2)'}">`
      + `<circle r="${m.crown ? 128 : 46}" class="ss-mark-glow"/>`
      + `<path d="${m.d}" class="ss-mark-cut" transform="translate(1.5 2)"/>`
      + `<path d="${m.d}" class="ss-mark-line"/>`
      + `<circle r="${m.crown ? 96 : 26}" class="ss-mark-burst"/>`
      // (The crown is not tapped: it lies on the great stone, which is the Insight stone's own.)
      + (m.crown ? '' : '<circle r="30" class="ss-mark-hit"><title></title></circle>') + '</g>';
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
  const embers = EMBERS.map(([x, y, r, delay, dur, dx]) =>
    `<circle cx="${x}" cy="${y}" r="${r}" class="ss-ember" style="--delay:${delay}s;--dur:${dur}s;--dx:${dx}px"/>`
  ).join('');
  return `
  <defs>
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
    <linearGradient id="${id('moonbeam')}" x1="0" y1="0" x2="0.85" y2="1">
      <stop offset="0" stop-color="#d8ece8" stop-opacity="0.16"/>
      <stop offset="0.55" stop-color="#a8cbc5" stop-opacity="0.05"/>
      <stop offset="1" stop-color="#a8cbc5" stop-opacity="0"/>
    </linearGradient>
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
    <polygon points="0,0 560,0 1060,560 560,620 0,240" fill="url(#${id('moonbeam')})" class="ss-moonbeam"/>
    <g class="ss-mist-layer" aria-hidden="true">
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
    ${TOOL_IDS.filter((t) => built.has(t)).map(toolLayer).join('')}
    <rect width="1600" height="1000" fill="url(#${id('vignette')})" class="ss-vignette"/>
  </g>`;
}

/** The words on each tool's tag in the scene ("Built: Lantern"). */
const TOOL_TAGS = Object.freeze({ rope: 'Climbing rope', lantern: 'Lantern', mask: 'Filter mask', raft: 'Raft', picks: 'Climbing picks' });
/** A tag's width, from its words (the scene has no layout to measure them). */
const toolTagWidth = (t) => Math.round(24 + (`Built: ${TOOL_TAGS[t]}`).length * 9.2);

/**
 * Where a point of the scene lands on a screen `w` × `h` when the scene is
 * shown to cover it (`xMidYMid slice`), as fractions of the screen: what the
 * stations' buttons use. Pure, for tests and for any code that must agree with the CSS.
 */
export function coverPoint([x, y], w, h) {
  const k = Math.max(w / VIEW.w, h / VIEW.h);
  return [(w / 2 + (x - VIEW.w / 2) * k) / w, (h / 2 + (y - VIEW.h / 2) * k) / h];
}
