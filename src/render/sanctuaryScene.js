/**
 * The sanctuary as a place (Sanctuary A, "the place itself"): the standing
 * stones at dusk, filling the screen, with the stations you go to between
 * expeditions standing among them. The tent, the workbench, the insight
 * stone, the armoury, the hearth and the gate are each drawn as their own
 * group (`data-station`), so the screen can light the one that is open, and
 * each tool researched at the workbench is a layer of its own
 * (`data-tool`), shown in the scene once it is built.
 *
 * SVG markup in a 1600 × 1000 box (`VIEW`), shown with
 * `preserveAspectRatio="xMidYMid slice"`; the stations' buttons are placed
 * over it at `STATIONS[id].at`, in the same box (ui/sanctuaryPanel.js).
 * The sky is the Wake's at its peak (render/sceneArt.js SKIES). Pure: reads
 * only what it is given. The art is placeholder vector until the painted
 * scene comes (docs/ROADMAP.md).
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
  tent: Object.freeze({ id: 'tent', name: 'Wanderer’s tent', at: [250, 596], frame: [110, 560, 300, 230] }),
  workbench: Object.freeze({ id: 'workbench', name: 'Workbench', at: [500, 742], frame: [350, 680, 320, 230] }),
  stone: Object.freeze({ id: 'stone', name: 'Insight stone', at: [800, 470], frame: [680, 470, 240, 270] }),
  armoury: Object.freeze({ id: 'armoury', name: 'Armoury', at: [1130, 728], frame: [990, 680, 300, 230] }),
  hearth: Object.freeze({ id: 'hearth', name: 'Hearth', at: [800, 846], frame: [690, 830, 220, 150] }),
  gate: Object.freeze({ id: 'gate', name: 'The gate', at: [1360, 478], frame: [1250, 470, 230, 250] }),
});
export const STATION_IDS = Object.freeze(Object.keys(STATIONS));

/** Each tool's layer: where its label hangs (the tool itself is drawn by `TOOL_ART`). */
export const TOOL_LAYERS = Object.freeze({
  rope: Object.freeze({ label: [356, 898] }),
  lantern: Object.freeze({ label: [596, 676] }),
  mask: Object.freeze({ label: [1022, 900] }),
  raft: Object.freeze({ label: [150, 990] }),
  picks: Object.freeze({ label: [1232, 900] }),
});

const hex = (c) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
const DARK = [9, 14, 12];

/** Stars, fixed: the same sky every time. */
const STARS = [[96, 70, 1.8], [260, 150, 1.3], [410, 56, 1.7], [560, 120, 1.1], [690, 40, 1.5], [930, 92, 1.2], [1080, 46, 1.9],
  [1210, 150, 1.2], [1350, 70, 1.6], [1490, 128, 1.3], [180, 250, 1], [1440, 260, 1], [760, 210, 0.9], [1010, 230, 1]];

/** The ring of standing stones behind the insight stone: [x of the foot, width, height, lean]. */
const RING = [[548, 46, 128, -4], [626, 52, 168, 3], [700, 44, 140, -2], [902, 48, 150, 2], [978, 54, 172, -3], [1056, 44, 124, 4]];

/** One standing stone, its foot at (x, y): a rough slab, darker on the side away from the light. */
function stone(x, y, w, h, lean) {
  const t = y - h;
  return `<path d="M${x} ${y}L${x + 3 + lean} ${t + 18}L${x + w * 0.35 + lean} ${t}L${x + w * 0.8 + lean} ${t + 8}L${x + w + lean * 0.4} ${t + 30}L${x + w} ${y}Z" class="ss-stone"/>`
    + `<path d="M${x + w * 0.55 + lean * 0.6} ${t + 4}L${x + w * 0.8 + lean} ${t + 8}L${x + w + lean * 0.4} ${t + 30}L${x + w} ${y}L${x + w * 0.62} ${y}Z" class="ss-stone-shade"/>`;
}

/** What each station looks like: SVG in the scene's units. */
const STATION_ART = {
  tent: () => `
    <ellipse cx="250" cy="772" rx="150" ry="14" class="ss-shadow"/>
    <path d="M128 770L246 606L372 770Z" class="ss-canvas"/>
    <path d="M246 606L372 770H300Z" class="ss-canvas-shade"/>
    <path d="M222 770L250 684L278 770Z" class="ss-door"/>
    <path d="M246 606V586" class="ss-pole"/>
    <path d="M246 588l24 8-24 6z" class="ss-pennant"/>`,
  workbench: () => `
    <ellipse cx="500" cy="882" rx="150" ry="12" class="ss-shadow"/>
    <path d="M630 880V720" class="ss-post"/>
    <path d="M612 728h30" class="ss-post-thin"/>
    <path d="M380 806h232v14H380z" class="ss-wood"/>
    <path d="M394 820v60M598 820v60M394 856h204" class="ss-wood-dark"/>
    <circle cx="418" cy="792" r="11" class="ss-ring"/>
    <path d="M450 804l18-30 10 6-18 30z" class="ss-blade"/>
    <path d="M494 804v-22h13v22z" class="ss-vial-blue"/>
    <path d="M522 804l6-16 8 16z" class="ss-vial-green"/>
    <path d="M548 804v-12h34v12z" class="ss-book"/>`,
  stone: () => `
    <ellipse cx="800" cy="742" rx="96" ry="12" class="ss-shadow"/>
    <circle cx="800" cy="600" r="86" class="ss-stone-glow"/>
    <path d="M748 740L736 572L762 506L806 492L838 552L852 740Z" class="ss-stone ss-stone--big"/>
    <path d="M806 492L838 552L852 740H812Z" class="ss-stone-shade"/>
    <g class="ss-rune">
      <circle cx="796" cy="598" r="17"/>
      <path d="M796 564v-16M796 632v26M772 598h-12M820 598h12"/>
    </g>`,
  armoury: () => `
    <ellipse cx="1130" cy="882" rx="160" ry="12" class="ss-shadow"/>
    <path d="M1018 880V756M1242 880V756M1008 770h244" class="ss-wood-dark ss-wood-dark--thick"/>
    <circle cx="1068" cy="824" r="24" class="ss-shield"/>
    <circle cx="1068" cy="824" r="6" class="ss-shield-boss"/>
    <path d="M1112 880V744" class="ss-spear-shaft"/>
    <path d="M1112 736l8 18h-16z" class="ss-blade"/>
    <path d="M1150 790v62M1140 846h20" class="ss-sword"/>
    <path d="M1188 822h20l5 34h-30z" class="ss-leather"/>`,
  hearth: () => `
    <circle cx="800" cy="910" r="110" class="ss-fire-glow"/>
    <ellipse cx="800" cy="946" rx="66" ry="14" class="ss-hearth-stones"/>
    <path d="M760 944l80-14M760 930l80 14" class="ss-logs"/>
    <g class="ss-fire">
      <path d="M800 872c14 16 20 28 20 40a20 20 0 01-40 0c0-12 8-18 20-40z" class="ss-flame"/>
      <path d="M800 902c6 8 8 13 8 17a8 8 0 01-16 0c0-5 4-8 8-17z" class="ss-flame-core"/>
    </g>`,
  gate: () => `
    <ellipse cx="1360" cy="702" rx="120" ry="10" class="ss-shadow"/>
    <path d="M1302 700V530H1418V700Z" class="ss-gate-light"/>
    <path d="M1272 700L1278 524L1304 516L1312 700Z" class="ss-stone"/>
    <path d="M1410 700L1416 516L1444 522L1448 700Z" class="ss-stone"/>
    <path d="M1262 520L1272 490L1452 486L1462 518Z" class="ss-stone"/>
    <path d="M1410 700L1416 516L1444 522L1448 700Z" class="ss-stone-shade"/>`,
};

/** Each tool, once built: where it is kept in the scene. */
const TOOL_ART = {
  rope: () => `
    <path d="M632 760c-30 0-40 30-24 44s46 10 44-14-30-30-44-12" class="ss-rope"/>
    <path d="M622 806c-12 30-10 50 2 76" class="ss-rope"/>`,
  lantern: () => `
    <circle cx="616" cy="752" r="30" class="ss-lantern-glow"/>
    <path d="M616 728v8" class="ss-post-thin"/>
    <path d="M606 736h20l3 30h-26z" class="ss-lantern"/>`,
  mask: () => `
    <path d="M1032 780c10-8 30-8 40 0v14c0 12-8 20-20 20s-20-8-20-20z" class="ss-mask"/>
    <path d="M1042 798h20" class="ss-mask-line"/>`,
  raft: () => `
    <g class="ss-raft">
      <path d="M40 948h220v14H40zM48 932h206v14H48zM56 916h190v14H56z"/>
      <path d="M86 912v54M214 912v54" class="ss-rope"/>
    </g>`,
  picks: () => `
    <path d="M1222 772v104M1244 774v104" class="ss-pick-shaft"/>
    <path d="M1206 778c10-8 22-8 32 0M1230 780c10-8 22-8 32 0" class="ss-pick-head"/>`,
};

/**
 * The scene's markup (the inside of an `<svg viewBox="0 0 1600 1000">`).
 * `band`: the Wake's band at its peak (0 Quiet … 4 Breaking); `tools`: the tool ids built (data/research.js);
 * `idPrefix`: makes the gradients' ids the page's own.
 */
export function sanctuarySceneMarkup({ band = 0, tools = [], idPrefix = 'ss' } = {}) {
  const sky = SKIES[Math.max(0, Math.min(SKIES.length - 1, band | 0))];
  const id = (s) => `${idPrefix}-${s}`;
  const far = hex(mix(sky.haze, DARK, 0.55));
  const mid = hex(mix(sky.haze, DARK, 0.75));
  const near = hex(mix(sky.haze, DARK, 0.86));
  const ground = hex(mix(sky.haze, DARK, 0.92));
  const built = new Set(tools.filter((t) => TOOL_IDS.includes(t)));
  const toolLayer = (t) => {
    const [lx, ly] = TOOL_LAYERS[t].label;
    return `<g class="ss-tool" data-tool="${t}">${TOOL_ART[t]()}<g class="ss-tag" transform="translate(${lx} ${ly})"><rect x="-4" y="-21" width="${toolTagWidth(t)}" height="28" rx="5"/><text x="8" y="-2">Built: ${TOOL_TAGS[t]}</text></g></g>`;
  };
  return `
  <defs>
    <linearGradient id="${id('sky')}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${hex(sky.top)}"/>
      <stop offset="0.55" stop-color="${hex(mix(sky.top, sky.low, 0.55))}"/>
      <stop offset="1" stop-color="${hex(sky.low)}"/>
    </linearGradient>
    <radialGradient id="${id('orb')}">
      <stop offset="0" stop-color="${hex(sky.orb)}" stop-opacity="0.85"/>
      <stop offset="0.35" stop-color="${hex(sky.orb)}" stop-opacity="0.32"/>
      <stop offset="1" stop-color="${hex(sky.orb)}" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="${id('warm')}">
      <stop offset="0" stop-color="#f0a050" stop-opacity="0.38"/>
      <stop offset="1" stop-color="#f0a050" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="${id('gold')}">
      <stop offset="0" stop-color="#ecd08c" stop-opacity="0.34"/>
      <stop offset="1" stop-color="#ecd08c" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="${id('gatelight')}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${hex(sky.orb)}" stop-opacity="0.15"/>
      <stop offset="1" stop-color="${hex(sky.orb)}" stop-opacity="0.5"/>
    </linearGradient>
  </defs>
  <g class="ss-root" id="${id('root')}" style="--ss-warm:url(#${id('warm')});--ss-gold:url(#${id('gold')})">
    <rect width="1600" height="720" fill="url(#${id('sky')})"/>
    <circle cx="840" cy="640" r="420" fill="url(#${id('orb')})" class="ss-orb"/>
    <circle cx="840" cy="626" r="38" fill="${hex(sky.orb)}" opacity="0.8"/>
    <g class="ss-stars">${STARS.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('')}</g>
    <path d="M0 610C180 560 340 600 520 584S900 520 1120 560S1440 586 1600 560V1000H0Z" fill="${far}"/>
    <path d="M0 690C260 630 560 660 800 650S1300 630 1600 676V1000H0Z" fill="${mid}"/>
    <g class="ss-ring">${RING.map(([x, w, h, lean]) => stone(x, 708, w, h, lean)).join('')}</g>
    <path d="M0 790C360 730 1100 726 1600 786V1000H0Z" fill="${near}"/>
    <path d="M0 880C420 840 1180 846 1600 892V1000H0Z" fill="${ground}"/>
    <path d="M760 1000C800 900 1040 800 1360 708" class="ss-path"/>
    ${STATION_IDS.map((s) => `<g class="ss-station" data-station="${s}">${STATION_ART[s]()}</g>`).join('')}
    ${TOOL_IDS.filter((t) => built.has(t)).map(toolLayer).join('')}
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
