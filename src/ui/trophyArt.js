/**
 * The lords' trophies (data/trophies.js), drawn: one small picture each, in
 * the flat, faceted style of the icons (ui/iconArt.js, whose parts these
 * share). They are shown when a trophy is won (ui/spoilsPanel.js) and beside
 * it in the Pack (ui/inventoryPanel.js).
 *
 * Each is SVG markup in a 100 × 100 box (`iconSvg` in ui/iconArt.js wraps
 * it). Pure strings; the page needs ensureCardArtDefs (ui/cardArt.js) for the
 * shared glow.
 */
import { f, poly, line, circle, at, GOLD, WOOD, FIRE, LEAF, spark, flame, leaf } from './cardArt.js';
import { trophyDef } from '../data/trophies.js';

const BONE = ['#f2ead2', '#cfc4a4', '#a2977a'];
const FUR = ['#c3c7c9', '#8d9397', '#5d6267'];

/** A wolf's pelt, laid out: the head up, the four legs splayed, the tail down. */
function pelt() {
  const hide = [[50, 12], [58, 16], [62, 26], [84, 22], [88, 32], [70, 42], [72, 58], [90, 70], [84, 80], [64, 72], [56, 82], [50, 94], [44, 82], [36, 72], [16, 80], [10, 70], [28, 58], [30, 42], [12, 32], [16, 22], [38, 26], [42, 16]];
  const right = [[50, 12], [58, 16], [62, 26], [84, 22], [88, 32], [70, 42], [72, 58], [90, 70], [84, 80], [64, 72], [56, 82], [50, 94]];
  return poly(hide, FUR[1]) + poly(right, FUR[2])
    + poly([[50, 18], [57, 30], [58, 60], [50, 84], [42, 60], [43, 30]], FUR[0])
    + poly([[42, 16], [38, 6], [47, 12]], FUR[1]) + poly([[58, 16], [62, 6], [53, 12]], FUR[2])
    + line([[46, 38], [44, 46]], FUR[2], 1.6) + line([[54, 44], [56, 52]], FUR[1], 1.6) + line([[48, 58], [46, 66]], FUR[2], 1.6)
    + circle(46, 22, 1.6, '#ffba42') + circle(54, 22, 1.6, '#ffba42');
}

/** One tine of an antler, alight at its points. */
function tine() {
  return circle(50, 40, 34, FIRE[2], ' opacity="0.16"')
    + line([[34, 90], [42, 62], [50, 40], [52, 18]], BONE[2], 9) + line([[34, 90], [42, 62], [50, 40], [52, 18]], BONE[0], 5)
    + line([[44, 60], [26, 46], [22, 30]], BONE[2], 7) + line([[44, 60], [26, 46], [22, 30]], BONE[0], 3.6)
    + line([[49, 44], [68, 34], [74, 20]], BONE[2], 7) + line([[49, 44], [68, 34], [74, 20]], BONE[1], 3.6)
    + flame(52, 12, 0.62) + flame(22, 24, 0.5) + flame(75, 14, 0.5);
}

/** A heart of old wood, ringed, with one green leaf. */
function heartwood() {
  const heart = (s, fill) => at(50, 54, 0, s, `<path d="M0 30C-34 6 -30 -24 -12 -24C-4 -24 0 -17 0 -12C0 -17 4 -24 12 -24C30 -24 34 6 0 30Z" fill="${fill}"/>`);
  return heart(1.15, WOOD[3]) + heart(1, WOOD[1]) + heart(0.72, WOOD[2]) + heart(0.46, WOOD[0]) + heart(0.2, '#d2b07a')
    + line([[50, 30], [50, 16]], LEAF[2], 2.4) + leaf(58, 14, 0.5, 55)
    + line([[30, 46], [36, 58]], WOOD[3], 1.4, ' opacity="0.7"') + line([[70, 46], [64, 60]], WOOD[3], 1.4, ' opacity="0.7"');
}

/** A king's ring: a heavy gold band, a dark stone in it. */
function ring() {
  return `<ellipse cx="50" cy="60" rx="27" ry="25" fill="none" stroke="${GOLD[2]}" stroke-width="11"/>`
    + `<ellipse cx="50" cy="60" rx="27" ry="25" fill="none" stroke="${GOLD[1]}" stroke-width="7"/>`
    + `<path d="M23 60A27 25 0 0 1 77 60" fill="none" stroke="${GOLD[0]}" stroke-width="3"/>`
    + poly([[38, 32], [50, 18], [62, 32], [50, 44]], '#2a3440') + poly([[38, 32], [50, 18], [50, 44]], '#5b7d92') + poly([[44, 31], [50, 23], [50, 37]], '#bfe2f2')
    + poly([[34, 34], [38, 30], [40, 38]], GOLD[1]) + poly([[66, 34], [62, 30], [60, 38]], GOLD[2])
    + spark(70, 24, 4);
}

/** The last coal of a kiln: black, split, and still lit inside. */
function coal() {
  return circle(50, 58, 36, FIRE[2], ' opacity="0.2"')
    + poly([[22, 62], [30, 38], [52, 28], [74, 36], [82, 58], [70, 78], [40, 82]], '#2b2624')
    + poly([[30, 38], [52, 28], [74, 36], [56, 48], [38, 50]], '#48403c') + poly([[56, 48], [74, 36], [82, 58], [70, 78], [58, 62]], '#1c1817')
    + line([[38, 50], [56, 48], [58, 62], [46, 72]], FIRE[2], 4.2) + line([[38, 50], [56, 48], [58, 62], [46, 72]], FIRE[0], 1.6)
    + line([[58, 62], [70, 66]], FIRE[1], 2.6) + line([[56, 48], [62, 38]], FIRE[1], 2.2)
    + flame(52, 22, 0.5);
}

/** A great claw, pale as ice, bound at the root. */
function claw() {
  const curve = (w, col) => `<path d="M30 20C58 22 78 44 74 86C66 62 52 46 26 40Z" fill="${col}" stroke="${col}" stroke-width="${w}" stroke-linejoin="round"/>`;
  return curve(4, '#7f9fb4') + `<path d="M30 20C58 22 78 44 74 86C70 56 52 34 28 30Z" fill="#eaf4fa"/>`
    + `<path d="M28 30C52 34 70 56 74 86C66 62 52 46 26 40Z" fill="#b5cfde"/>`
    + poly([[20, 16], [34, 14], [32, 44], [18, 44]], '#5a3a22') + line([[19, 24], [33, 23]], '#b08a58', 2.2) + line([[19, 34], [33, 33]], '#b08a58', 2.2)
    + spark(66, 30, 4);
}

/** One wing of a great moth: pale, veined, an eye on it. */
function wing() {
  return circle(52, 50, 34, '#e9e2ff', ' opacity="0.14"')
    + `<path d="M18 80C14 40 40 12 86 16C84 44 66 62 44 66C40 76 30 82 18 80Z" fill="#d9d4c6"/>`
    + `<path d="M18 80C40 60 62 36 86 16C84 44 66 62 44 66C40 76 30 82 18 80Z" fill="#b3ad9e"/>`
    + line([[20, 78], [84, 18]], '#8d8778', 1.6) + line([[30, 68], [56, 22]], '#8d8778', 1.2, ' opacity="0.8"') + line([[36, 64], [78, 44]], '#8d8778', 1.2, ' opacity="0.8"')
    + circle(60, 38, 9, '#f3eeda') + circle(60, 38, 6, '#6b5a8c') + circle(60, 38, 2.6, '#1c1826') + circle(58.6, 36.4, 1, '#fff')
    + `<path d="M${f(84)} 18C86 28 84 40 78 48" fill="none" stroke="#f6f2e4" stroke-width="2" opacity="0.7"/>`;
}

/** By the lord's enemy type (data/trophies.js TROPHIES). */
const ART = Object.freeze({ greymane: pelt, redHart: tine, oldSallow: heartwood, barrowKing: ring, kilnheart: coal, oldWinter: claw, paleMoth: wing });

/** Painted Style A .webp trophy icons (`assets/icons/<file>`), by lord enemy type. */
export const TROPHY_ART_IMAGES = Object.freeze({
  greymane: 'trophyGreymane.webp',
  redHart: 'trophyRedHart.webp',
  oldSallow: 'trophyOldSallow.webp',
  barrowKing: 'trophyBarrowKing.webp',
  kilnheart: 'trophyKilnheart.webp',
  oldWinter: 'trophyOldWinter.webp',
  paleMoth: 'trophyPaleMoth.webp',
});

/** Resolved URL for trophy `id`'s painted icon, or null to fall back to SVG. */
export function trophyImage(id) {
  const file = TROPHY_ART_IMAGES[id];
  return file ? new URL(`../../assets/icons/${file}`, import.meta.url).href : null;
}

/** The trophies that have a picture of their own. */
export const TROPHY_ART_IDS = Object.freeze(Object.keys(ART));

/** The picture of the trophy `id` leaves (a lord's enemy type): SVG markup for a 100 × 100 box; a plain gold star for one with none. */
export const trophyIcon = (id) => (ART[id] ?? trophyDef(id)?.picture)?.() ?? spark(50, 50, 22);
