/**
 * Drawn icons: small pictures, in the same flat, faceted style as the card
 * art (ui/cardArt.js, whose parts they share), for the things the player
 * gathers, carries and is offered:
 *  - what a gathering spot gives (`nodeIcon`: deadfall, loose stone, an herb
 *    patch, berry bushes, a fish shoal), on the Gather buttons;
 *  - items (`itemIcon`): supplies, samples, and every base of gear (a piece
 *    built from parts shows its base);
 *  - the relics, each its own (`relicIcon`); the way on, by the room it
 *    leads to (`roomIcon`: the stair into the dark, the well with something
 *    glinting in it, eyes in a cave mouth…), or a plain arch (`ICONS.room`);
 *  - a bundle of things (`bundleIcon`): its first one or two, overlapping.
 * Each is SVG markup in a 100 × 100 box (`iconSvg` wraps it). Pure strings;
 * the page needs ensureCardArtDefs (ui/cardArt.js) for the shared glow.
 */
import {
  f, poly, line, circle, at, fade, STEEL, GOLD, WOOD, LEATHER, BLOOD, FIRE, WARD, LEAF,
  spark, sword, dagger, hatchet, spear, staff, torch, maul, sickle, hook, shield, stone, drops, flame, leaf, runes, flask, hourglass,
} from './cardArt.js';
import { baseOf } from '../data/items.js';

// ---------------------------------------------------------------- new parts

/** A log lying along `rot`, centred at (x, y): bark, and a cut end with rings. */
function log(x, y, rot, len = 62, r = 9) {
  const inner = poly([[-len / 2, -r], [len / 2, -r], [len / 2, 0], [-len / 2, 0]], '#8a6440')
    + poly([[-len / 2, 0], [len / 2, 0], [len / 2, r], [-len / 2, r]], '#6a4a2c')
    + line([[-len / 2 + 8, -r * 0.45], [len / 2 - 14, -r * 0.55]], '#5a3c22', 1.6) + line([[-len / 2 + 14, r * 0.5], [len / 2 - 8, r * 0.4]], '#4c3220', 1.6)
    + `<ellipse cx="${f(len / 2)}" cy="0" rx="${f(r * 0.55)}" ry="${r}" fill="#d2b07a"/>`
    + `<ellipse cx="${f(len / 2)}" cy="0" rx="${f(r * 0.3)}" ry="${f(r * 0.55)}" fill="none" stroke="#a7834f" stroke-width="1.2"/>`;
  return at(x, y, rot, 1, inner);
}

/** A fish, nose to the right, at (x, y). */
function fish(x, y, s = 1, rot = 0) {
  const inner = `<path d="M-24 0C-12 -13 10 -13 22 0C10 13 -12 13 -24 0Z" fill="#b9c8cf"/><path d="M-24 0C-12 13 10 13 22 0Z" fill="#7f939c"/>`
    + poly([[-22, 0], [-36, -11], [-33, 0], [-36, 11]], '#8fa2aa') + circle(13, -2.5, 2.2, '#1a2326') + line([[4, -8], [6, 8]], '#5f747c', 1.4);
  return at(x, y, rot, s, inner);
}

/** A cluster of berries, with a leaf, at (x, y). */
function berries(x, y, s = 1) {
  const inner = leaf(10, -18, 0.55, 40) + [[-8, 2, 8], [6, 4, 8], [-1, -9, 7.5], [12, -8, 6.5], [-14, -8, 6]].map(([bx, by, r]) => circle(bx, by, r, '#b0283c') + circle(bx - r * 0.35, by - r * 0.35, r * 0.3, '#f08a96')).join('');
  return at(x, y, 0, s, inner);
}

/** A parcel of rations, cloth-wrapped and tied. */
function parcel(x, y, s = 1) {
  const inner = poly([[-26, -8], [0, -20], [26, -8], [0, 4]], '#d9c49a') + poly([[-26, -8], [0, 4], [0, 24], [-26, 10]], '#b89c6a') + poly([[0, 4], [26, -8], [26, 10], [0, 24]], '#97794c')
    + line([[-13, -14], [13, -2], [13, 17]], '#6a4a2c', 2.4) + line([[13, -14], [-13, -2], [-13, 17]], '#6a4a2c', 2.4) + circle(0, -8, 3, '#6a4a2c');
  return at(x, y, 0, s, inner);
}

/** A sample vial: a narrow tube of `liquid`, stoppered; `glow` makes it shine. */
function vial(x, y, liquid, s = 1, glow = false) {
  const inner = (glow ? circle(0, 6, 26, liquid, ' opacity="0.3"') : '') + `<rect x="-9" y="-26" width="18" height="50" rx="9" fill="#dfe9ee" opacity="0.45"/>`
    + `<rect x="-9" y="-4" width="18" height="28" rx="9" fill="${liquid}"/>` + `<rect x="-10" y="-32" width="20" height="8" rx="2" fill="#8a6a44"/>`
    + `<rect x="-9" y="-26" width="18" height="50" rx="9" fill="none" stroke="#eef6f8" stroke-width="1.8"/>` + line([[-4, -20], [-4, 14]], '#fff', 2, ' opacity="0.6"');
  return at(x, y, 0, s, inner);
}

/** A garment (armor), front on: `body` light and dark tones; `hood` for a cloak; `rings` for mail. */
function garment(x, y, body, { hood = false, rings = false, s = 1 } = {}) {
  const inner = poly([[-30, -14], [-14, -24], [0, -18], [0, 30], [-22, 30], [-22, 0], [-34, -2]], body[0])
    + poly([[30, -14], [14, -24], [0, -18], [0, 30], [22, 30], [22, 0], [34, -2]], body[1])
    + (hood ? poly([[-14, -24], [0, -40], [14, -24], [0, -14]], body[0]) + poly([[0, -40], [14, -24], [0, -14]], body[1]) + poly([[-6, -24], [6, -24], [0, -16]], '#1a1a18')
      : poly([[-8, -22], [8, -22], [0, -12]], '#2a2420'))
    + (rings ? [[-12, -2], [0, 2], [12, -2], [-14, 12], [-2, 14], [10, 12], [-10, 24], [6, 24]].map(([rx, ry]) => `<circle cx="${rx}" cy="${ry}" r="4.4" fill="none" stroke="#dfe6e8" stroke-width="1.6" opacity="0.8"/>`).join('') : '')
    + line([[-20, 30], [20, 30]], '#00000055', 2.4);
  return at(x, y, 0, s, inner);
}

/** A disc on a cord: a token or seal, `metal` its tones, with a mark of `mark`. */
function disc(x, y, metal, mark = null, s = 1, hole = false) {
  const inner = line([[-14, -34], [0, -22], [14, -34]], '#5a3a22', 2)
    + circle(0, 0, 22, metal[1]) + `<path d="M-22 0A22 22 0 0 1 22 0Z" fill="${metal[0]}"/>` + `<circle cx="0" cy="0" r="17" fill="none" stroke="${metal[2]}" stroke-width="2"/>`
    + (hole ? `<rect x="-5" y="-5" width="10" height="10" fill="#14201c" transform="rotate(45)"/>` : '') + (mark ? mark : '');
  return at(x, y, 0, s, inner);
}

/** A fang, point down, at (x, y). */
const fang = (x, y, s = 1, rot = 0, col = ['#f2ead2', '#cfc4a4']) => at(x, y, rot, s, poly([[-8, -22], [0, -24], [0, 24]], col[0]) + poly([[0, -24], [8, -22], [0, 24]], col[1]));

// ---------------------------------------------------------------- the icons

/** Every icon, by name: SVG markup in a 100 × 100 box. */
export const ICONS = Object.freeze({
  // What gathering spots give.
  deadfall: () => log(46, 60, -18) + log(54, 44, 14, 56, 8) + leaf(80, 30, 0.45, 30),
  looseStone: () => stone(36, 62, 1.15) + stone(66, 56, 0.95) + stone(52, 34, 0.75),
  herbPatch: () => leaf(36, 52, 0.85, -35) + leaf(64, 50, 0.85, 30) + leaf(50, 42, 1, 0),
  berryBushes: () => berries(50, 54, 1.25),
  fishShoal: () => `<path d="M10 76Q30 70 50 76T90 76" fill="none" stroke="#9cc0e0" stroke-width="2.4" opacity="0.6"/>` + fish(46, 46, 1.15, -12) + fade(0.65, fish(70, 70, 0.6, 8)),
  // Supplies and samples.
  healingPotion: () => flask(50, 56, '#c8404a', 1.3),
  herbs: () => leaf(40, 52, 0.95, -25) + leaf(60, 50, 0.95, 25),
  food: () => berries(50, 54, 1.15),
  rations: () => parcel(50, 52, 1.2),
  wood: () => log(48, 56, -14) + log(52, 40, 10, 54, 8),
  stone: () => stone(40, 58, 1.1) + stone(64, 50, 0.85),
  stillwaterSample: () => vial(50, 52, '#5a9cc8', 1.15),
  driftSample: () => vial(50, 52, '#c8d6e6', 1.15) + `<path d="M40 54C46 46 56 62 60 52" fill="none" stroke="#fff" stroke-width="2" opacity="0.8"/>`,
  hollowLightSample: () => vial(50, 52, '#fff0b8', 1.15, true),
  mirefogSample: () => vial(50, 52, '#8fa58a', 1.15),
  // Gear, by its base.
  huntingKnife: () => at(50, 50, 0, 1.45, dagger(-16, 16, -45, 40)),
  shortSword: () => sword(24, 78, -45, 70),
  hatchet: () => hatchet(24, 84, -62, 1.05),
  spear: () => spear(14, 86, -45, 74, 1),
  ashStaff: () => staff(18, 88, -50, 66, '#f6e3a2'),
  maul: () => maul(20, 86, -55, 1.15),
  pitchHook: () => hook(18, 86, -52, 1.1) + spark(76, 20, 4),
  duellingBlade: () => sword(22, 80, -45, 74, { w: 2.4, guard: 9 }) + fade(0.7, runes(26, 76, 10, '#f0e4ff')),
  quarterstaff: () => line([[14, 88], [86, 12]], '#8a6440', 6) + line([[14, 88], [86, 12]], '#a8805a', 2, ' opacity="0.6"')
    + line([[14, 88], [22, 80]], STEEL[2], 7) + line([[78, 20], [86, 12]], STEEL[2], 7) + line([[46, 54], [54, 46]], LEATHER, 8),
  sickle: () => sickle(26, 84, -40, 0.95),
  bloodletter: () => at(50, 50, 0, 1.45, dagger(-16, 16, -45, 40) + line([[-12, 12], [12, -12]], BLOOD[1], 1.2)) + drops([[70, 80, 4], [80, 88, 3]]),
  wardensRod: () => staff(28, 80, -50, 44, '#e6ecff') + fade(0.75, runes(68, 30, 14, '#e6dcff')),
  javelins: () => spear(8, 80, -52, 56, 0.85) + spear(16, 88, -46, 58, 0.85) + spear(26, 92, -40, 54, 0.85),
  paddedJerkin: () => garment(50, 54, ['#9a7a50', '#7c603c']),
  wardedCloak: () => garment(50, 56, ['#6f8478', '#4e6256'], { hood: true }),
  ringMail: () => garment(50, 54, ['#9aa8b0', '#6f7e86'], { rings: true }),
  hideVest: () => garment(50, 54, ['#7a5a3c', '#5e4430']) + [[-24, -10], [-18, 4], [18, 4], [24, -10], [-10, 18], [10, 18]].map(([x, y]) => line([[50 + x, 54 + y], [50 + x - 3, 54 + y - 7]], '#2e2218', 1.6)).join(''),
  huntersLeathers: () => garment(50, 54, ['#6e7a4c', '#55603a']) + line([[30, 66], [70, 66]], LEATHER, 4) + at(64, 74, 0, 1, dagger(0, 0, 80, 18)),
  scaleCoat: () => garment(50, 54, ['#7d8e96', '#5f6c72']) + [[-14, -6], [0, -4], [14, -6], [-14, 8], [0, 10], [14, 8], [-14, 22], [0, 24], [14, 22]].map(([x, y]) => `<path d="M${50 + x - 6} ${54 + y - 4}Q${50 + x} ${54 + y + 8} ${50 + x + 6} ${54 + y - 4}" fill="${STEEL[1]}" stroke="#4a5458" stroke-width="1"/>`).join(''),
  ashenRobe: () => garment(50, 56, ['#8c8a86', '#6c6a66'], { hood: true }) + fade(0.8, runes(50, 64, 12, '#f0e4ff')),
  lanternCoat: () => garment(50, 56, ['#c89a3a', '#9c7428']) + line([[30, 32], [24, 22]], '#4a4640', 2.4) + flame(22, 18, 0.35) + line([[30, 74], [70, 74]], '#5a4420', 2),
  buckler: () => shield(50, 52, 34),
  parryingDagger: () => at(50, 50, 0, 1.4, dagger(-16, 16, -45, 38) + poly([[-24, 10], [-10, 24], [-13, 27], [-27, 13]], GOLD[1])),
  torch: () => torch(26, 86, -60, 1.15),
  emberStone: () => stone(50, 58, 1.3, '#ffb060') + spark(64, 34, 5),
  kiteShield: () => poly([[50, 10], [80, 24], [74, 62], [50, 92], [26, 62], [20, 24]], '#8a3a30') + poly([[50, 10], [80, 24], [74, 62], [50, 92]], '#6c2a24')
    + `<path d="M50 10L80 24L74 62L50 92L26 62L20 24Z" fill="none" stroke="#c9c2a8" stroke-width="3" stroke-linejoin="round"/>` + line([[50, 16], [50, 86]], GOLD[1], 3) + line([[26, 34], [74, 34]], GOLD[1], 3),
  weightedNet: () => [24, 38, 52, 66, 80].map((x) => line([[x, 18], [x - 6, 80]], '#c9b08a', 1.8)).join('') + [24, 38, 52, 66].map((y) => line([[20, y], [80, y + 4]], '#c9b08a', 1.8)).join('')
    + [[20, 84], [36, 86], [52, 86], [68, 86], [82, 84]].map(([x, y]) => circle(x, y, 4, '#6f7e86')).join(''),
  smokePot: () => [[38, 30, 12], [56, 22, 14], [48, 12, 9]].map(([x, y, r]) => circle(x, y, r, '#b8b6c4', ' opacity="0.8"')).join('')
    + poly([[28, 44], [72, 44], [78, 64], [66, 84], [34, 84], [22, 64]], '#a0603a') + poly([[50, 44], [72, 44], [78, 64], [66, 84], [50, 84]], '#7e4a2c') + line([[26, 44], [74, 44]], '#5a3a22', 4) + spark(50, 40, 4),
  bookOfMarks: () => poly([[22, 24], [50, 30], [50, 86], [22, 80]], '#6a4a7c') + poly([[50, 30], [78, 24], [78, 80], [50, 86]], '#523a62')
    + line([[26, 28], [26, 78]], '#efe4cc', 3) + line([[74, 28], [74, 78]], '#efe4cc', 3) + fade(0.85, runes(50, 56, 14, '#f0e4ff')),
  // The later charms.
  redThread: () => `<path d="M16 54C30 30 70 30 84 54C70 78 30 78 16 54Z" fill="none" stroke="${BLOOD[1]}" stroke-width="4"/>` + circle(50, 74, 6, BLOOD[0]) + line([[50, 78], [44, 92]], BLOOD[1], 3) + line([[50, 78], [58, 90]], BLOOD[1], 3),
  cinderLocket: () => disc(50, 58, ['#c8ccd0', '#8f989e', '#5f686e'], flame(0, 2, 0.45), 1.05),
  watchersBead: () => line([[50, 12], [50, 28]], LEATHER, 2) + circle(50, 56, 26, '#3c6ea8') + circle(44, 48, 9, '#9cc6f0', ' opacity="0.6"') + circle(50, 56, 14, '#f4f0e4') + circle(50, 56, 7, '#2a3c5c') + circle(47, 53, 2.4, '#fff'),
  mothWing: () => poly([[34, 18], [66, 18], [72, 84], [28, 84]], '#d8c8a0', ' opacity="0.45"')
    + `<path d="M50 74C30 70 22 40 34 30C44 24 54 40 50 74Z" fill="#a8a29a"/><path d="M50 74C60 50 70 36 62 30C56 28 50 44 50 74Z" fill="#8c867e"/>` + circle(38, 42, 4, '#5a5450') + circle(60, 40, 3, '#5a5450'),
  haresFoot: () => line([[50, 14], [50, 30]], '#5a3a22', 2) + at(50, 58, 0, 1, `<path d="M-14 -26C-4 -32 8 -30 12 -18C18 0 16 22 4 30C-8 34 -18 26 -18 12C-20 -2 -22 -18 -14 -26Z" fill="#c9b08a"/><path d="M12 -18C18 0 16 22 4 30C-2 24 0 0 -2 -24C4 -26 10 -24 12 -18Z" fill="#a88c66"/>`) + [[42, 82], [50, 86], [58, 82]].map(([x, y]) => circle(x, y, 4, '#e6d8bc')).join(''),
  bronzeToken: () => disc(50, 58, ['#e0b070', '#b07a3a', '#7a5020'], line([[-7, -8], [0, 4], [7, -8]], '#f6dcae', 2.4)),
  ironRing: () => `<ellipse cx="50" cy="56" rx="26" ry="22" fill="none" stroke="#6f7e86" stroke-width="11"/><ellipse cx="50" cy="56" rx="26" ry="22" fill="none" stroke="#b9c6cc" stroke-width="4" stroke-dasharray="30 120" transform="rotate(200 50 56)"/>`,
  boneTalisman: () => `<path d="M14 26Q50 50 86 26" fill="none" stroke="#5a3a22" stroke-width="2.4"/>` + [[28, 40, -20], [42, 46, -8], [58, 46, 8], [72, 40, 20]].map(([x, y, r]) => fang(x, y + 16, 0.75, r)).join(''),
  // The legendaries (data/items.js `legendary`), each its own.
  twinWick: () => line([[50, 12], [50, 28]], LEATHER, 2) + circle(50, 58, 22, '#e8dcc0', ' opacity="0.55"') + circle(50, 58, 16, '#fff6d8', ' opacity="0.7"')
    + flame(42, 54, 0.45) + flame(58, 54, 0.45),
  stormLantern: () => poly([[36, 30], [64, 30], [68, 80], [32, 80]], '#3a3a40') + poly([[39, 34], [61, 34], [64, 76], [36, 76]], '#f6d9a0', ' opacity="0.85"')
    + flame(50, 58, 0.5) + line([[42, 30], [50, 16], [58, 30]], '#6f7e86', 3) + line([[30, 82], [70, 82]], '#6f7e86', 5) + line([[50, 34], [50, 76]], '#3a3a40', 2.4),
  gamblersKnuckle: () => at(50, 54, -20, 1.2, `<path d="M-22 -8C-28 -16 -18 -24 -12 -16L12 -16C18 -24 28 -16 22 -8C28 0 22 10 14 6L-14 6C-22 10 -28 0 -22 -8Z" fill="#efe4cc"/>`
    + `<path d="M-14 6L14 6C22 10 28 0 22 -8L-22 -8C-28 0 -22 10 -14 6Z" fill="#cbbd9e"/>`) + spark(78, 28, 4),
  knottedCord: () => line([[14, 30], [30, 46], [44, 40], [58, 56], [72, 50], [86, 70]], '#a07a4a', 5)
    + [[30, 46], [44, 40], [58, 56], [72, 50]].map(([x, y]) => circle(x, y, 6, '#7a5a34')).join(''),
  emberblade: () => sword(24, 78, -45, 70) + flame(62, 36, 0.55) + spark(76, 22, 4),
  // What the wonders leave (data/items/landmade.js), each its own.
  hindHairCord: () => `<path d="M18 30C34 50 30 70 50 80C70 70 66 50 82 30" fill="none" stroke="#f4f0e4" stroke-width="5"/>`
    + `<path d="M18 30C34 50 30 70 50 80C70 70 66 50 82 30" fill="none" stroke="#d8c890" stroke-width="1.6" stroke-dasharray="4 5"/>` + circle(50, 80, 6, GOLD[1]),
  bellChainMail: () => garment(50, 54, ['#5f7a70', '#46605a'], { rings: true }) + [[38, 70], [50, 74], [62, 70]].map(([x, y]) => fang(x, y, 0.5, 0)).join(''),
  creakingMail: () => garment(50, 54, ['#8a8e86', '#666a62'], { rings: true }) + fade(0.6, line([[30, 30], [70, 30]], '#e6ecff', 2)),
  turnedPealToken: () => disc(50, 58, ['#c8c2b0', '#948e7c', '#625c4c'], line([[-8, -8], [-8, 8]], '#3a3428', 2.4) + line([[0, -8], [0, 8]], '#3a3428', 2.4) + line([[8, 8], [8, -2]], '#3a3428', 2.4)),
  starGlassBead: () => line([[50, 12], [50, 28]], LEATHER, 2) + circle(50, 58, 22, '#1e1c22') + circle(50, 58, 9, '#ffb060', ' opacity="0.85"') + spark(58, 50, 4),
  cinderShard: () => poly([[40, 20], [64, 34], [58, 86], [36, 70]], '#26232a') + poly([[50, 28], [62, 36], [56, 76]], '#ff9a50', ' opacity="0.55"') + spark(70, 24, 4),
  panedJerkin: () => garment(50, 54, ['#6a5844', '#4e4030']) + [[-12, -2], [8, -2], [-12, 16], [8, 16]].map(([x, y]) => poly([[50 + x, 54 + y], [50 + x + 8, 54 + y], [50 + x + 8, 54 + y + 10], [50 + x, 54 + y + 10]], '#1e1c22')).join(''),
  twoTrackBuckler: () => shield(50, 52, 34) + [[40, 40], [52, 50], [44, 62], [56, 70]].map(([x, y]) => circle(x, y, 3, '#efe4cc')).join(''),
  capLantern: () => line([[50, 88], [50, 40]], '#6a4a2c', 4) + [[34, 40], [50, 30], [66, 40], [42, 52], [58, 52]].map(([x, y]) => `<path d="M${x - 8} ${y}Q${x} ${y - 10} ${x + 8} ${y}Z" fill="#b8f0c8"/>`).join(''),
  // The relics, each its own.
  hollowCoin: () => disc(50, 54, ['#f2d68e', '#c9a95c', '#8f7232'], null, 1.15, true),
  weepingStone: () => stone(50, 52, 1.35, '#9cc6e8') + drops([[40, 82, 3.6], [58, 88, 3]]).replace(/#b52d2a/g, '#5a9cc8').replace(/#e2584e/g, '#bfe0f4'),
  thornknot: () => `<path d="M24 60C24 30 76 30 76 50S34 76 34 50 70 30 78 64" fill="none" stroke="#5a4a2a" stroke-width="7" stroke-linecap="round"/><path d="M24 60C24 30 76 30 76 50S34 76 34 50 70 30 78 64" fill="none" stroke="#8a7440" stroke-width="2.4" stroke-linecap="round"/>`
    + [[30, 36, -30], [56, 34, 20], [74, 46, 70], [44, 72, 200], [64, 62, 150], [28, 62, 240]].map(([x, y, r]) => at(x, y, r, 1, poly([[-2.6, 0], [0, -9], [2.6, 0]], '#c9b080'))).join(''),
  emberTooth: () => circle(50, 54, 30, FIRE[1], ' opacity="0.18"') + fang(50, 52, 1.5, 0, ['#ffd8a0', '#e46a26']) + spark(62, 30, 4),
  ironSeed: () => at(50, 54, 20, 1, `<path d="M0 -32C18 -14 18 14 0 32C-18 14 -18 -14 0 -32Z" fill="#8d9aa0"/><path d="M0 -32C18 -14 18 14 0 32Z" fill="#5f6c72"/>`) + line([[44, 34], [56, 74]], '#c9d4d8', 1.6, ' opacity="0.7"'),
  stillHourglass: () => hourglass(50, 52, 1.6),
  glassMoth: () => at(50, 52, 0, 1, `<path d="M0 -4C-14 -30 -40 -24 -36 -4C-32 10 -14 6 0 0Z" fill="#dff2ff" opacity="0.55"/><path d="M0 -4C14 -30 40 -24 36 -4C32 10 14 6 0 0Z" fill="#dff2ff" opacity="0.55"/><path d="M0 2C-10 12 -26 26 -16 30C-8 32 -2 18 0 8Z" fill="#cfe6f6" opacity="0.45"/><path d="M0 2C10 12 26 26 16 30C8 32 2 18 0 8Z" fill="#cfe6f6" opacity="0.45"/>`
    + `<path d="M0 -4C-14 -30 -40 -24 -36 -4C-32 10 -14 6 0 0ZM0 -4C14 -30 40 -24 36 -4C32 10 14 6 0 0Z" fill="none" stroke="#fff" stroke-width="1.4"/>` + `<ellipse cx="0" cy="4" rx="3.6" ry="14" fill="#4a3a30"/>` + line([[-2, -10], [-10, -22]], '#4a3a30', 1.2) + line([[2, -10], [10, -22]], '#4a3a30', 1.2)),
  twinFang: () => fang(38, 50, 1.3, -12) + fang(62, 50, 1.3, 12),
  coalHeart: () => circle(50, 54, 30, FIRE[2], ' opacity="0.2"') + at(50, 54, 0, 2.4, `<path d="M0 12C-14 2-14-10-6-10C-3-10-1-8 0-6C1-8 3-10 6-10C14-10 14 2 0 12Z" fill="#2a2420"/><path d="M0 12C14 2 14-10 6-10C3-10 1-8 0-6Z" fill="#1a1614"/>`) + line([[42, 46], [50, 56], [46, 64]], FIRE[1], 2.2) + line([[56, 44], [54, 54]], FIRE[2], 1.8),
  redThread: () => `<path d="M20 70C10 40 50 20 60 40S30 76 50 70 90 40 80 26" fill="none" stroke="#b0283c" stroke-width="4" stroke-linecap="round"/><path d="M20 70C10 40 50 20 60 40S30 76 50 70 90 40 80 26" fill="none" stroke="#f08a96" stroke-width="1.2" stroke-linecap="round"/>`,
  standingStone: () => `<ellipse cx="50" cy="88" rx="26" ry="5" fill="#000" opacity="0.3"/>` + poly([[34, 88], [38, 22], [52, 12], [50, 88]], '#a8a49a') + poly([[50, 88], [52, 12], [64, 24], [66, 88]], '#77736b') + line([[44, 40], [48, 50], [44, 60]], WARD, 2.4, ' opacity="0.8"'),
  crowFeather: () => at(50, 52, -35, 1, `<path d="M0 -40C14 -20 14 20 0 40C-14 20 -14 -20 0 -40Z" fill="#2a2e36"/><path d="M0 -40C14 -20 14 20 0 40Z" fill="#1a1d24"/>` + line([[0, -38], [0, 46]], '#6a7080', 1.6) + [-24, -12, 0, 12, 24].map((yy) => line([[0, yy], [-9, yy - 6]], '#3c424e', 1)).join('')),
  whettedShard: () => at(50, 50, -30, 1, poly([[-6, 36], [-10, -10], [0, -40], [4, -6]], STEEL[0]) + poly([[-6, 36], [4, -6], [0, -40], [10, -4], [6, 36]], STEEL[1]) + line([[0, -40], [-6, 36]], '#fff', 0.8)) + spark(66, 22, 5),
  cinderGlass: () => circle(50, 52, 26, FIRE[1], ' opacity="0.22"') + circle(50, 52, 20, '#2a2220', ' stroke="#e47228" stroke-width="4"') + circle(50, 52, 11, FIRE[0], ' opacity="0.7"') + spark(64, 34, 4),
  hushBell: () => `<path d="M50 20C36 20 30 34 26 62H74C70 34 64 20 50 20Z" fill="#b88452"/><path d="M50 20C64 20 70 34 74 62H50Z" fill="#8f6338"/><rect x="22" y="62" width="56" height="7" rx="3.5" fill="#d4a46e"/>` + circle(50, 74, 6, '#e6e2d8') + circle(50, 16, 4, '#d4a46e'),
  windVane: () => line([[50, 22], [50, 82]], STEEL[1], 3.2) + poly([[20, 44], [68, 44], [62, 34], [84, 46], [62, 58], [68, 48], [20, 48]], '#d8c082') + poly([[20, 40], [32, 46], [20, 52]], '#a0874a'),
  wardensSeal: () => disc(50, 56, ['#8fb0a0', '#5f8272', '#3f5a4e'], runes(0, 0, 11, '#e8fff4', 0.9), 1.1),
  // The Log button (under the Pack): a leather-bound field journal with a brass clasp and bookmark.
  log: () => `<ellipse cx="50" cy="92" rx="28" ry="4" fill="#000" opacity="0.3"/>`
    + poly([[24, 18], [76, 18], [76, 84], [24, 84]], '#8a6038')
    + poly([[50, 18], [76, 18], [76, 84], [50, 84]], '#6e4a2a')
    + poly([[24, 18], [32, 18], [32, 84], [24, 84]], '#5a3a22')
    + `<rect x="54" y="18" width="8" height="66" fill="#4e321c"/>`
    + `<rect x="52" y="45" width="12" height="9" rx="1.6" fill="none" stroke="#e0c27a" stroke-width="2.2"/>`
    + poly([[34, 84], [42, 84], [42, 95], [38, 91], [34, 95]], '#74ada5'),
  // The Pack button (left edge): a leather rucksack, its flap buckled down, a pocket on the front.
  pack: () => `<ellipse cx="50" cy="92" rx="30" ry="4" fill="#000" opacity="0.3"/>`
    + `<path d="M39 22C39 9 61 9 61 22" fill="none" stroke="#5a3a22" stroke-width="5" stroke-linecap="round"/>`
    + `<path d="M22 40C22 26 34 20 50 20S78 26 78 40V82C78 88 74 90 68 90H32C26 90 22 88 22 82Z" fill="#8a6038"/>`
    + `<path d="M50 20C66 20 78 26 78 40V82C78 88 74 90 68 90H50Z" fill="#6e4a2a"/>`
    + `<rect x="31" y="63" width="38" height="21" rx="4" fill="#7a5432"/><path d="M31 70H69" stroke="#4e321c" stroke-width="1.8"/>`
    + `<path d="M22 42C22 30 34 24 50 24S78 30 78 42V52C70 56 60 58 50 58S30 56 22 52Z" fill="#b07e4e"/>`
    + `<path d="M50 24C66 24 78 30 78 42V52C70 56 60 58 50 58Z" fill="#93683f"/>`
    + `<path d="M26 49C34 53 42 54.5 50 54.5S66 53 74 49" fill="none" stroke="#ecd6a2" stroke-width="1.1" stroke-dasharray="2.5 2.5" opacity="0.7"/>`
    + `<rect x="46" y="50" width="8" height="20" rx="1.5" fill="#4e321c"/><rect x="44" y="57" width="12" height="9" rx="1.6" fill="none" stroke="#e0c27a" stroke-width="2.2"/>`,
  // The way on: an arch of old stone, light beyond it, a step up.
  room: () => poly([[20, 90], [20, 40], [30, 40], [30, 90]], '#8d897f') + poly([[70, 90], [70, 40], [80, 40], [80, 90]], '#77736b')
    + `<path d="M20 42A30 30 0 0 1 80 42L70 42A20 20 0 0 0 30 42Z" fill="#a8a49a"/>` + `<path d="M30 90L30 42A20 20 0 0 1 70 42L70 90Z" fill="#fff4cc" opacity="0.5"/>`
    + circle(50, 60, 20, '#fff4cc', ' opacity="0.35"') + poly([[30, 90], [70, 90], [64, 82], [36, 82]], '#5f5b54'),
});

// ---------------------------------------------------------------- rooms (the way on, further in)

/** Rough stone blocks in rows from (x, y) for w × h, lit from the upper left. */
function masonry(x, y, w, h, rows = 4) {
  let s = '';
  const rh = h / rows;
  for (let r = 0; r < rows; r++) {
    const off = r % 2 ? 0 : 9;
    for (let cx = x - off; cx < x + w; cx += 18) {
      const a = Math.max(x, cx); const b = Math.min(x + w, cx + 17);
      if (b - a < 3) continue;
      s += poly([[a, y + r * rh], [b, y + r * rh], [b, y + (r + 1) * rh - 1.2], [a, y + (r + 1) * rh - 1.2]], (r + Math.round(cx / 18)) % 3 === 0 ? '#9a968c' : (r + Math.round(cx / 18)) % 3 === 1 ? '#8a867c' : '#7a766d');
    }
  }
  return s;
}

/** A rock face with a dark mouth in it, as a cave's way in. */
function caveRock(mouth = true) {
  return `<ellipse cx="50" cy="92" rx="44" ry="5" fill="#000" opacity="0.3"/>`
    + poly([[6, 92], [10, 54], [26, 28], [50, 16], [50, 92]], '#8a8378') + poly([[50, 16], [76, 26], [93, 52], [95, 92], [50, 92]], '#665f56')
    + poly([[26, 28], [50, 16], [44, 34], [30, 40]], '#a49d90') + poly([[50, 16], [76, 26], [62, 34], [44, 34]], '#857d72')
    + (mouth ? `<path d="M28 92L31 66Q50 34 69 66L72 92Z" fill="#0b0e0d"/><path d="M28 92L31 66Q50 34 69 66" fill="none" stroke="#4e4840" stroke-width="2"/>` : '');
}

/** A gateway: two stone posts and a lintel, `inner` seen through it. */
const gateway = (inner = '') => masonry(10, 20, 80, 72, 5)
  + `<path d="M32 92L32 46Q50 26 68 46L68 92Z" fill="#141a18"/>` + inner
  + `<path d="M32 92L32 46Q50 26 68 46L68 92" fill="none" stroke="#b5b0a4" stroke-width="3"/>`;

/** A skull, facing out, at (x, y). */
const skull = (x, y, s = 1) => at(x, y, 0, s, `<path d="M-9 2C-11 -10 -6 -15 0 -15C6 -15 11 -10 9 2L6 4L6 9L-6 9L-6 4Z" fill="#e8dfc6"/><path d="M0 -15C6 -15 11 -10 9 2L6 4L6 9L0 9Z" fill="#c8bea2"/>`
  + circle(-3.6, -3, 2.8, '#1a1714') + circle(3.6, -3, 2.8, '#1a1714') + poly([[-1, 1], [1, 1], [0, 4]], '#1a1714'));

/** Two eyes glinting in the dark at (x, y). */
const eyes = (x, y, s = 1, col = '#f2c94c') => at(x, y, 0, s, `<ellipse cx="-6" cy="0" rx="3.2" ry="2" fill="${col}"/><ellipse cx="6" cy="0" rx="3.2" ry="2" fill="${col}"/>` + circle(-6, 0, 6, col, ' opacity="0.25"') + circle(6, 0, 6, col, ' opacity="0.25"'));

/** A bone lying at `rot`. */
const bone = (x, y, rot, len = 26) => at(x, y, rot, 1, line([[-len / 2, 0], [len / 2, 0]], '#e2d8be', 4.4) + [-1, 1].map((k) => circle(k * len / 2, -2.4, 3, '#e2d8be') + circle(k * len / 2, 2.4, 3, '#cfc4a6')).join(''));

/** Small candle flames standing at (x, y). */
const candle = (x, y, h = 12) => `<rect x="${f(x - 2.5)}" y="${f(y - h)}" width="5" height="${h}" fill="#e8dfc6"/>` + at(x, y - h - 5, 0, 0.32, `${circle(0, 2, 16, FIRE[1], ' opacity="0.4"')}<path d="M0 -24C10 -10 14 -2 12 8C10 16 4 20 0 20C-4 20-10 16-12 8C-14-2-6-8 0-24Z" fill="${FIRE[1]}"/>`);

/** Hoofprints in a line, going up into (x, y). */
const tracks = (list) => list.map(([x, y, s]) => at(x, y, 0, s, `<ellipse cx="-3" cy="0" rx="2.6" ry="4.4" fill="#2a2118"/><ellipse cx="3" cy="0" rx="2.6" ry="4.4" fill="#2a2118"/>`)).join('');

// The same road picked out in the brass relief, the glass and the vault map.
const valley = (stone, peak, road) => poly([[9, 9], [91, 9], [91, 50], [9, 50]], stone)
  + poly([[10, 41], [27, 21], [39, 36], [55, 15], [64, 32], [72, 23], [89, 41]], peak)
  + line([[11, 34], [35, 40], [52, 33], [69, 35], [89, 21]], road, 2.7)
  + [[35, 40], [52, 33], [69, 35]].map(([x, y]) => circle(x, y, 3.6, road)).join('');

/** Rooms, by the event each leads to (data/events: ruins and caves), drawn to match what its line says. */
const ROOMS = Object.freeze({
  // "Steps vanish through a break in the floor."
  ruinsCellarStair: () => masonry(8, 14, 84, 30, 2) + poly([[8, 44], [92, 44], [92, 92], [8, 92]], '#141a18')
    + [0, 1, 2, 3, 4].map((i) => poly([[16 + i * 8, 48 + i * 9], [84 - i * 8, 48 + i * 9], [80 - i * 8, 55 + i * 9], [20 + i * 8, 55 + i * 9]], i % 2 ? '#7a766d' : '#8a867c')).join('')
    + `<rect x="8" y="44" width="84" height="48" fill="url(#ca-dark)"/>`,
  // "A spear stands upright under the arch."
  ruinsSentry: () => gateway(poly([[39, 56], [54, 56], [57, 88], [36, 88]], '#797f81') + skull(46, 49, 0.78)
    + line([[60, 87], [60, 45]], '#b2885c', 3) + poly([[56, 47], [60, 34], [64, 47], [60, 51]], '#d3dade')),
  // "Sunlight falls on a bed of herbs."
  ruinsWalledGarden: () => poly([[24, 6], [56, 6], [82, 72], [21, 72]], '#ffeea7', ' opacity="0.24"')
    + leaf(30, 40, 0.9, -30) + leaf(52, 30, 1, 10) + leaf(72, 42, 0.85, 35) + circle(42, 50, 4, '#f2a6c8') + circle(64, 36, 3.6, '#f2e08a')
    + poly([[8, 92], [8, 58], [20, 54], [28, 62], [36, 56], [36, 92]], '#8a867c') + poly([[60, 92], [60, 62], [70, 54], [80, 60], [92, 56], [92, 92]], '#7a766d')
    + masonry(36, 74, 24, 18, 2),
  // "A glint deep in a dry well."
  ruinsDryWell: () => `<ellipse cx="50" cy="44" rx="34" ry="14" fill="#8a867c"/><ellipse cx="50" cy="46" rx="26" ry="10" fill="#0b0e0d"/>`
    + poly([[16, 44], [84, 44], [84, 80], [16, 80]], '#7a766d') + `<ellipse cx="50" cy="80" rx="34" ry="12" fill="#6a665f"/>` + masonry(16, 48, 68, 30, 3).replace(/#9a968c/g, '#8a867c')
    + spark(54, 47, 5),
  // "Fresh wax runs down three candles."
  ruinsColdAltar: () => masonry(8, 10, 84, 40, 3).replace(/#9a968c|#8a867c|#7a766d/g, (m) => ({ '#9a968c': '#5e5b54', '#8a867c': '#55524c', '#7a766d': '#4c4944' }[m]))
    + poly([[22, 62], [78, 62], [74, 92], [26, 92]], '#8a867c') + poly([[18, 56], [82, 56], [78, 64], [22, 64]], '#a8a49a')
    + candle(28, 56, 15) + candle(36, 56, 23) + candle(72, 56, 14) + circle(36, 58, 2.8, '#ffe191')
    + `<path d="M40 46Q53 71 66 46Z" fill="#b17d3c"/><ellipse cx="53" cy="46" rx="13" ry="4" fill="#4e2f1c" stroke="#edc264" stroke-width="2"/>`,
  // A fallen beam pins a map to the guardroom table.
  ruinsTowerStair: () => masonry(8, 9, 84, 52, 3)
    + poly([[6, 55], [80, 48], [94, 78], [14, 89]], '#765139')
    + poly([[13, 53], [72, 47], [82, 72], [22, 82]], '#e8d5a0')
    + line([[36, 50], [47, 58], [42, 67], [55, 76]], '#567982', 2.7)
    + line([[28, 64], [36, 70], [50, 63], [71, 64]], '#a25b32', 3, ' stroke-dasharray="3 4"')
    + poly([[50, 42], [80, 8], [92, 18], [61, 57], [55, 52], [47, 58]], '#64442c')
    + poly([[47, 43], [78, 8], [88, 14], [56, 46], [44, 52]], '#a77c51'),
  // "A low growl from under a beam."
  ruinsTrappedWolf: () => masonry(7, 12, 86, 62, 4)
    + poly([[23, 27], [39, 37], [60, 37], [76, 27], [71, 58], [50, 73], [29, 58]], '#7d8387')
    + poly([[31, 45], [50, 54], [69, 45], [50, 70]], '#d6d1c4') + eyes(50, 46, 1.35) + circle(50, 59, 4, '#141718')
    + poly([[6, 75], [92, 58], [96, 73], [9, 91]], '#865734') + line([[8, 76], [91, 60]], '#be8756', 3),
  // "Fresh scratches in a lead seal."
  ruinsSealedDoor: () => masonry(8, 12, 84, 80, 5)
    + `<path d="M28 92V30H72V92" fill="#454747" stroke="#acafa9" stroke-width="4"/>`
    + [35, 45, 55].map((x) => line([[x, 69], [x + 13, 48]], '#e8d8b8', 2.4)).join(''),
  // "Gold shines under the water between the pews."
  ruinsDrownedChapel: () => valley('#16365b', '#578fc0', '#ffe382')
    + poly([[9, 50], [91, 50], [91, 92], [9, 92]], '#20586e')
    + [14, 26].map((y) => line([[9, 44 + y], [29, 46 + y]], '#513629', 6) + line([[71, 46 + y], [91, 44 + y]], '#513629', 6)).join('')
    + line([[36, 72], [61, 72]], '#93ccb8', 3) + spark(50, 64, 9),
  // "Skulls in rows, each marked with a closed eye."
  ruinsOssuary: () => masonry(6, 10, 88, 82, 5).replace(/#9a968c|#8a867c|#7a766d/g, (m) => ({ '#9a968c': '#7d796f', '#8a867c': '#716d64', '#7a766d': '#66625a' }[m]))
    + [[24, 30], [50, 30], [76, 30], [37, 56], [63, 56], [24, 80], [50, 80], [76, 80]].map(([x, y]) => circle(x, y, 11, '#1a1714') + skull(x, y + 2, 0.72)
      + line([[x - 3, y - 5], [x, y - 4], [x + 3, y - 5]], '#70553f', 1.25)).join(''),
  // "Through a gap in the rubble, shelves still full."
  ruinsCollapsedHall: () => `<ellipse cx="50" cy="90" rx="44" ry="5" fill="#000" opacity="0.3"/>`
    + [[16, 26], [40, 40], [62, 18], [84, 50]].map(([x, top]) => poly([[x - 6, 90], [x - 6, top], [x + 6, top + 6], [x + 6, 90]], '#9a968c') + poly([[x, 90], [x, top + 3], [x + 6, top + 6], [x + 6, 90]], '#7a766d')).join('')
    + poly([[22, 70], [52, 58], [56, 64], [26, 76]], '#8a867c') + poly([[30, 90], [40, 78], [52, 82], [60, 90]], '#7a766d') + poly([[60, 90], [66, 80], [78, 84], [80, 90]], '#8a867c'),
  // "A brazier beneath a valley cast in bronze."
  ruinsBeacon: () => valley('#673b23', '#ac7343', '#ffce63')
    + line([[39, 68], [34, 93]], '#807669', 5) + line([[61, 68], [66, 93]], '#807669', 5)
    + flame(50, 51, 0.8) + poly([[31, 56], [69, 56], [61, 73], [39, 73]], '#513932')
    + line([[30, 56], [70, 56]], '#d2853d', 3) + [40, 50, 60].map((x) => line([[x, 59], [x * 0.65 + 17.5, 68]], '#ffb552', 3)).join(''),
  // "A lantern burning where no one should be." (data/events/later.js)
  laterRival: () => gateway(circle(56, 70, 16, '#f2c94c', ' opacity="0.22"') + poly([[52, 66], [60, 66], [61, 78], [51, 78]], '#3a2e22')
    + poly([[53.5, 68], [58.5, 68], [59, 76], [53, 76]], '#f6d27a') + line([[56, 66], [56, 60]], '#3a2e22', 1.6)),
  // "Two sentries on the landing."
  laterRisenGuard: () => masonry(8, 8, 84, 70, 4)
    + `<path d="M21 75V33Q50 3 79 33V75Z" fill="#141a18"/>`
    + [36, 62].map((x) => poly([[x - 8, 42], [x + 8, 42], [x + 10, 69], [x - 10, 69]], '#696c71') + skull(x, 36, 0.8)).join('')
    + poly([[54, 39], [54, 28], [62, 22], [70, 28], [70, 39], [62, 45]], '#98836a') + line([[56, 33], [68, 33]], '#17171b', 3)
    + [0, 1, 2].map((i) => line([[18 - 4 * i, 71 + 8 * i], [82 + 4 * i, 71 + 8 * i]], i % 2 ? '#77746c' : '#9e9b91', 7)).join(''),
  // "Loose rock, and the dark beyond it."
  caveDarkMouth: () => caveRock(),
  // "Fresh tracks lead inside."
  // (Mud in front of the mouth, so the prints show.)
  caveSleepingBoar: () => caveRock() + `<ellipse cx="50" cy="92" rx="30" ry="7" fill="#8a6f52"/>` + tracks([[38, 95, 1.1], [52, 92, 1], [44, 88, 0.85], [56, 86, 0.75]]),
  // "Water running somewhere in the rock."
  caveSpring: () => caveRock(false) + `<path d="M36 40C38 54 34 66 40 80" fill="none" stroke="#9cd0ee" stroke-width="4" stroke-linecap="round"/><path d="M36 40C38 54 34 66 40 80" fill="none" stroke="#e8f6ff" stroke-width="1.4"/>`
    + `<ellipse cx="46" cy="84" rx="22" ry="6" fill="#4f86a8"/><ellipse cx="46" cy="84" rx="14" ry="3.4" fill="none" stroke="#bfe0f4" stroke-width="1.2"/>`,
  // "Old bones, heaped in the dark."
  caveBonePile: () => caveRock() + bone(36, 88, 12) + bone(56, 86, -20, 22) + skull(66, 82, 0.8) + bone(44, 80, 70, 20),
  // "Something glitters in the rock."
  caveCrystalVein: () => caveRock(false) + [[34, 56, -18, 1], [46, 48, 6, 1.3], [58, 58, 24, 1], [44, 66, -40, 0.8]].map(([x, y, r, s]) => at(x, y, r, s, poly([[-5, 8], [0, -14], [5, 8]], '#b9a8f0') + poly([[0, -14], [5, 8], [0, 8]], '#8a74d0'))).join('')
    + spark(48, 40, 5) + spark(62, 52, 3),
  // "A low growl from the dark."
  caveWolfDen: () => caveRock() + eyes(50, 70, 1.1) + line([[40, 56], [44, 52], [48, 56]], '#c8c2ee', 1.2, ' opacity="0.5"'),
  // "A ledge, dry and out of the wind."
  caveQuietLedge: () => `<ellipse cx="50" cy="92" rx="44" ry="5" fill="#000" opacity="0.3"/>` + poly([[4, 50], [20, 22], [60, 14], [96, 30], [96, 46], [70, 40], [30, 42]], '#8a8378')
    + poly([[60, 14], [96, 30], [96, 46], [70, 40]], '#665f56') + poly([[10, 48], [90, 44], [92, 92], [8, 92]], '#2a2622')
    + poly([[24, 84], [70, 80], [72, 88], [26, 92]], '#7a5436') + poly([[24, 84], [70, 80], [70, 82], [24, 86]], '#9a7a50') + line([[80, 58], [92, 54]], '#cfe6ff', 1.4, ' opacity="0.4"'),
  // Beside the rooms (data/events/inside.js): a wolf asleep, curled on itself; the strongbox under its raised bars.
  caveSleeperWolf: () => caveRock() + `<ellipse cx="50" cy="84" rx="22" ry="5" fill="#000" opacity="0.4"/><path d="M30 82C28 68 40 62 52 63C66 64 73 72 70 82C60 87 40 87 30 82Z" fill="#6d747c"/><path d="M30 82C28 68 40 62 52 63C44 68 40 76 42 85Z" fill="#8a929a"/>`
    + `<path d="M70 80C62 88 46 88 38 82C48 84 58 82 62 76Z" fill="#565c64"/>` + poly([[36, 80], [46, 72], [52, 76], [48, 83]], '#a3abb3') + poly([[44, 73], [46, 65], [50, 74]], '#8a929a') + line([[42, 78], [46, 77]], '#23262a', 1.4)
    + [[60, 54, 5], [68, 44, 7], [78, 31, 9]].map(([x, y, s]) => line([[x - s / 2, y - s / 2], [x + s / 2, y - s / 2], [x - s / 2, y + s / 2], [x + s / 2, y + s / 2]], '#cfe0ff', 1.6)).join(''),
  ruinsWardenDoor: () => masonry(8, 8, 84, 84, 5)
    + poly([[24, 92], [24, 26], [76, 26], [76, 92]], '#444962')
    + [35, 50, 65].map((x) => circle(x, 54, 5.5, '#2f2948', ' stroke="#c8bcff" stroke-width="2"')).join(''),
  ruinsCompanyLedger: () => masonry(8, 9, 84, 44, 3) + poly([[5, 54], [88, 48], [96, 87], [9, 91]], '#744e30')
    + poly([[12, 42], [31, 38], [50, 44], [67, 39], [84, 42], [86, 78], [67, 75], [50, 80], [29, 75], [13, 78]], '#dec38a')
    + line([[50, 45], [50, 80]], '#835f38', 2) + [51, 60, 69].map((y) => line([[18, y], [43, y + 1]], '#7b5a40', 2) + line([[55, y], [78, y - 1]], '#7b5a40', 2)).join(''),
  ruinsSealedVault: () => valley('#b0926a', '#715539', '#ffe1a2')
    + poly([[24, 58], [76, 58], [76, 88], [24, 88]], '#764832') + line([[24, 69], [76, 69]], '#b67b46', 4)
    + [34, 66].map((x) => line([[x, 58], [x, 88]], '#413e3c', 5)).join('') + circle(50, 72, 4.8, '#d0a24a'),
  ruinsStrongbox: () => masonry(8, 12, 84, 80, 5) + poly([[24, 92], [24, 26], [76, 26], [76, 92]], '#141a18')
    + [31, 40.5, 50, 59.5, 69].map((x) => line([[x, 26], [x, 40]], '#8b929c', 2.6) + poly([[x - 2.4, 39], [x + 2.4, 39], [x, 45]], '#aab2bd')).join('') + line([[24, 33], [76, 33]], '#8b929c', 2.4)
    + line([[28, 57], [72, 57]], '#bb8154', 4) + candle(38, 55, 6) + circle(57, 51, 5, '#d4a45e')
    + poly([[33, 90], [33, 72], [67, 72], [67, 90]], '#7a5436') + poly([[33, 72], [37, 64], [63, 64], [67, 72]], '#94693f') + line([[33, 72], [67, 72]], '#d9b25a', 2) + line([[42, 65], [42, 90]], '#55595f', 2.4) + line([[58, 65], [58, 90]], '#55595f', 2.4) + circle(50, 76, 3, '#f0c870') + spark(62, 60, 4),
  // The hearts (data/events.js `heart`): the last room of a ruin or a cave.
  // "An iron door stands a hand’s width open."
  ruinsHeartStrongroom: () => masonry(8, 12, 84, 80, 5) + poly([[30, 92], [30, 30], [70, 30], [70, 92]], '#4a4f55') + poly([[50, 92], [50, 30], [70, 30], [70, 92]], '#3a3e44')
    + line([[30, 46], [70, 46]], '#23262a', 3) + line([[30, 76], [70, 76]], '#23262a', 3) + circle(62, 61, 3.2, '#15171a')
    + [[36, 38], [44, 38], [56, 38], [64, 38], [36, 84], [44, 84], [56, 84], [64, 84]].map(([x, y]) => circle(x, y, 1.6, '#7d848c')).join('')
    + poly([[63, 30], [70, 30], [70, 92], [63, 92]], '#17171b') + line([[69, 32], [69, 92], [28, 92]], '#ffd580', 2.2),
  // "Three practice posts, hacked to the grain."
  ruinsHeartDrillYard: () => masonry(7, 9, 86, 60, 4) + `<ellipse cx="50" cy="88" rx="44" ry="7" fill="#6a5a44"/>`
    + [[26, 34], [50, 28], [74, 36]].map(([x, top]) => poly([[x - 5, 88], [x - 5, top], [x + 5, top], [x + 5, 88]], '#8a6a44') + poly([[x, 88], [x, top], [x + 5, top], [x + 5, 88]], '#6e5234')
      + line([[x - 5, top + 14], [x + 2, top + 20]], '#3a2a1a', 1.6) + line([[x - 3, top + 30], [x + 5, top + 26]], '#3a2a1a', 1.6) + line([[x - 5, top + 40], [x + 1, top + 46]], '#3a2a1a', 1.6)).join(''),
  // "An iron chain dips into a pool of still water."
  ruinsHeartCistern: () => masonry(6, 8, 88, 40, 3) + poly([[6, 48], [94, 48], [94, 92], [6, 92]], '#0e1a1e')
    + [[10, 48, 34], [18, 56, 26], [26, 64, 18]].map(([x, y, w]) => poly([[x, y], [x + w, y], [x + w, y + 8], [x, y + 8]], '#8a867c') + poly([[x, y + 8], [x + w, y + 8], [x + w, y + 10], [x, y + 10]], '#55524c')).join('')
    + [0, 1, 2, 3, 4, 5].map((n) => `<ellipse cx="70" cy="${16 + 10 * n}" rx="${n % 2 ? 2 : 4}" ry="7" fill="none" stroke="#bbc3cb" stroke-width="2"/>`).join('') + `<path d="M40 80Q56 76 72 80T96 80M50 88Q64 85 78 88" fill="none" stroke="#5a7a86" stroke-width="1.6" opacity="0.7"/>`,
  // "The sound of water, a long way in."
  caveHeartPool: () => caveRock(false) + `<ellipse cx="50" cy="80" rx="30" ry="9" fill="#2f6f8a"/><ellipse cx="50" cy="80" rx="20" ry="5.4" fill="#8fd6ee" opacity="0.55"/><ellipse cx="50" cy="80" rx="9" ry="2.4" fill="#e8f6ff" opacity="0.8"/>`
    + line([[50, 30], [50, 62]], '#bfe0f4', 1.2, ' opacity="0.5"'),
  // "A reek of old kills, and something that glints."
  caveHeartHoard: () => caveRock() + bone(30, 88, 10) + bone(60, 90, -24, 20) + skull(40, 82, 0.7) + poly([[52, 86], [56, 72], [72, 72], [76, 86]], '#7a5436') + poly([[52, 78], [76, 78], [76, 80], [52, 80]], '#3a2a1a')
    + spark(64, 66, 5) + eyes(50, 58, 1.2),
  // "Marks on the rock, far from the light."
  caveHeartGallery: () => caveRock(false) + [[30, 62, 0], [46, 56, 14], [62, 60, -10]].map(([x, y, r]) => at(x, y, r, 1, circle(0, -12, 3, '#c8683a')
    + line([[0, -9], [0, 4]], '#c8683a', 2) + line([[0, 4], [-5, 13]], '#c8683a', 2) + line([[0, 4], [5, 13]], '#c8683a', 2) + line([[-6, -3], [7, -8]], '#c8683a', 2) + line([[7, -8], [12, -16]], '#e0a24a', 1.4))).join(''),
});

/** The picture of the room a choice leads to (an event id); the plain way on for any other. */
export const roomIcon = (id) => (ROOMS[id] ?? ICONS.room)();

/** The rooms drawn, by event id (for tests and the gallery). */
export const ROOM_ICON_IDS = Object.freeze(Object.keys(ROOMS));

/**
 * Illustrated raster room scenes (`assets/rooms/<file>`), generated in Everwake's
 * faceted low-poly style (docs/CARD_ART_STYLE.md). Rooms listed here render as
 * full-bleed images; any others fall back to their procedural SVG scene.
 */
export const ROOM_ART_IMAGES = Object.freeze({
  caveBonePile: 'caveBonePile.webp',
  caveCrystalVein: 'caveCrystalVein.webp',
  caveDarkMouth: 'caveDarkMouth.webp',
  caveHeartGallery: 'caveHeartGallery.webp',
  caveHeartHoard: 'caveHeartHoard.webp',
  caveHeartPool: 'caveHeartPool.webp',
  caveQuietLedge: 'caveQuietLedge.webp',
  caveSleepingBoar: 'caveSleepingBoar.webp',
  caveSpring: 'caveSpring.webp',
  caveWolfDen: 'caveWolfDen.webp',
  laterRisenGuard: 'laterRisenGuard.webp',
  laterRival: 'laterRival.webp',
  ruinsBeacon: 'ruinsBeacon.webp',
  ruinsCellarStair: 'ruinsCellarStair.webp',
  ruinsColdAltar: 'ruinsColdAltar.webp',
  ruinsCollapsedHall: 'ruinsCollapsedHall.webp',
  ruinsDrownedChapel: 'ruinsDrownedChapel.webp',
  ruinsDryWell: 'ruinsDryWell.webp',
  ruinsHeartCistern: 'ruinsHeartCistern.webp',
  ruinsHeartDrillYard: 'ruinsHeartDrillYard.webp',
  ruinsHeartStrongroom: 'ruinsHeartStrongroom.webp',
  ruinsOssuary: 'ruinsOssuary.webp',
  ruinsSealedDoor: 'ruinsSealedDoor.webp',
  ruinsSentry: 'ruinsSentry.webp',
  ruinsStrongbox: 'ruinsStrongbox.webp',
  ruinsTowerStair: 'ruinsTowerStair.webp',
  ruinsTrappedWolf: 'ruinsTrappedWolf.webp',
  ruinsWalledGarden: 'ruinsWalledGarden.webp',
});

/** Resolved URL for room `id`'s illustrated raster art, or null to fall back to SVG. */
export function roomImage(id) {
  const file = ROOM_ART_IMAGES[id];
  return file ? new URL(`../../assets/rooms/${file}`, import.meta.url).href : null;
}

/**
 * Illustrated raster icons (`assets/icons/<file>`), generated in Everwake's
 * faceted low-poly style (docs/CARD_ART_STYLE.md). Icons listed here render as
 * crisp 1:1 medallions; any others fall back to their procedural SVG.
 */
export const ICON_ART_IMAGES = Object.freeze({
  ashStaff: 'ashStaff.webp',
  ashenRobe: 'ashenRobe.webp',
  berryBushes: 'berryBushes.webp',
  bloodletter: 'bloodletter.webp',
  boneTalisman: 'boneTalisman.webp',
  bookOfMarks: 'bookOfMarks.webp',
  bronzeToken: 'bronzeToken.webp',
  buckler: 'buckler.webp',
  cinderGlass: 'cinderGlass.webp',
  cinderLocket: 'cinderLocket.webp',
  coalHeart: 'coalHeart.webp',
  crowFeather: 'crowFeather.webp',
  deadfall: 'deadfall.webp',
  driftSample: 'driftSample.webp',
  duellingBlade: 'duellingBlade.webp',
  emberStone: 'emberStone.webp',
  emberTooth: 'emberTooth.webp',
  emberblade: 'emberblade.webp',
  fishShoal: 'fishShoal.webp',
  food: 'food.webp',
  gamblersKnuckle: 'gamblersKnuckle.webp',
  glassMoth: 'glassMoth.webp',
  haresFoot: 'haresFoot.webp',
  hatchet: 'hatchet.webp',
  healingPotion: 'healingPotion.webp',
  heartDrift: 'heartDrift.webp',
  heartHollowLight: 'heartHollowLight.webp',
  heartMirefog: 'heartMirefog.webp',
  heartStillwater: 'heartStillwater.webp',
  herbPatch: 'herbPatch.webp',
  herbs: 'herbs.webp',
  hideVest: 'hideVest.webp',
  hollowCoin: 'hollowCoin.webp',
  hollowLightSample: 'hollowLightSample.webp',
  huntersLeathers: 'huntersLeathers.webp',
  huntingKnife: 'huntingKnife.webp',
  hushBell: 'hushBell.webp',
  ironRing: 'ironRing.webp',
  ironSeed: 'ironSeed.webp',
  javelins: 'javelins.webp',
  kiteShield: 'kiteShield.webp',
  knottedCord: 'knottedCord.webp',
  lanternCoat: 'lanternCoat.webp',
  log: 'log.webp',
  looseStone: 'looseStone.webp',
  map: 'map.webp',
  maul: 'maul.webp',
  mirefogSample: 'mirefogSample.webp',
  mothWing: 'mothWing.webp',
  pack: 'pack.webp',
  paddedJerkin: 'paddedJerkin.webp',
  parryingDagger: 'parryingDagger.webp',
  pitchHook: 'pitchHook.webp',
  quarterstaff: 'quarterstaff.webp',
  rations: 'rations.webp',
  redThread: 'redThread.webp',
  relicCase: 'relicCase.webp',
  ringMail: 'ringMail.webp',
  room: 'room.webp',
  scaleCoat: 'scaleCoat.webp',
  shortSword: 'shortSword.webp',
  sickle: 'sickle.webp',
  smokePot: 'smokePot.webp',
  spear: 'spear.webp',
  standingStone: 'standingStone.webp',
  stillFlask: 'stillFlask.webp',
  stillHourglass: 'stillHourglass.webp',
  stillwaterSample: 'stillwaterSample.webp',
  stone: 'stone.webp',
  stormLantern: 'stormLantern.webp',
  thornknot: 'thornknot.webp',
  torch: 'torch.webp',
  twinFang: 'twinFang.webp',
  twinWick: 'twinWick.webp',
  wardCharm: 'wardCharm.webp',
  wardedCloak: 'wardedCloak.webp',
  wardensRod: 'wardensRod.webp',
  wardensSeal: 'wardensSeal.webp',
  watchersBead: 'watchersBead.webp',
  weepingStone: 'weepingStone.webp',
  weightedNet: 'weightedNet.webp',
  whettedShard: 'whettedShard.webp',
  windVane: 'windVane.webp',
  wood: 'wood.webp',
});

/** Resolved URL for icon/item/relic/node `id`'s raster art (or its gear base), or null to fall back to SVG. */
export function iconImage(id) {
  if (!id) return null;
  const file = ICON_ART_IMAGES[id] ?? ICON_ART_IMAGES[baseOf(id)];
  return file ? new URL(`../../assets/icons/${file}`, import.meta.url).href : null;
}

const HEART_ICON_KEYS = Object.freeze({
  drift: 'heartDrift',
  stillwater: 'heartStillwater',
  hollowLight: 'heartHollowLight',
  mirefog: 'heartMirefog',
});

/** Resolved URL for anomaly Heart `kind`'s painted icon, or null if unavailable. */
export const heartImage = (kind) => iconImage(HEART_ICON_KEYS[kind]);

/** Raster <img> markup when `id` has an illustrated icon, otherwise the fallback SVG element. */
export function iconMarkup(id, fallbackInner, cls = 'icon-art') {
  const url = iconImage(id);
  if (url) return `<img class="${cls} icon-art--img" src="${url}" alt="" decoding="async" draggable="false" aria-hidden="true">`;
  return fallbackInner ? iconSvg(fallbackInner, cls) : '';
}

/** The icon of an item id: its own, or its base's for a piece built from parts; null if none. */
export function itemIcon(id) {
  const name = ICONS[id] ? id : ICONS[baseOf(id)] ? baseOf(id) : null;
  return name ? ICONS[name]() : null;
}

/** The icon of a gathering spot's kind (data/resources.js NODE_KINDS); null if none. */
export const nodeIcon = (type) => (ICONS[type] ? ICONS[type]() : null);

/** The icon of a relic; a plain seal if it has none of its own. */
export const relicIcon = (id) => (ICONS[id] ?? ICONS.wardensSeal)();

/** A bundle of items (`{ id: count }`): its first one, or its first two overlapping; null if none has an icon. */
export function bundleIcon(items) {
  const ids = Object.keys(items ?? {}).filter((id) => itemIcon(id));
  if (ids.length === 0) return null;
  if (ids.length === 1) return itemIcon(ids[0]);
  return at(-14, -10, 0, 0.82, itemIcon(ids[0])) + at(32, 28, 0, 0.7, itemIcon(ids[1]));
}

/** Silver, for a pick that pays it: three coins in a pile. */
export const coinIcon = [[36, 66], [62, 72], [50, 40]].map(([x, y]) =>
  `<ellipse cx="${x}" cy="${y + 5}" rx="22" ry="15" fill="#5d6b78"/><ellipse cx="${x}" cy="${y}" rx="22" ry="15" fill="#c9d3da"/><ellipse cx="${x}" cy="${y}" rx="15" ry="9.5" fill="#98a7b3"/>`).join('');

/** An icon's markup as a whole SVG element (viewBox 0 0 100 100), for innerHTML. */
export const iconSvg = (inner, cls = 'icon-art') => `<svg class="${cls}" viewBox="0 0 100 100" aria-hidden="true">${inner}</svg>`;
