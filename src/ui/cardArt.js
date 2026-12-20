/**
 * Drawn card art: a small scene for each battle card, in place of the glyph
 * its kind would have (ui/cardFace.js). Each scene is SVG in a 134 × 100
 * box, the shape of a card's art panel, drawn flat and faceted like the
 * game's low-poly figures and lit from the upper left; the panel's colour
 * (css/battle.css `.battle-card--attack` and the rest) is its background.
 *
 * Scenes are put together from a kit of parts (blades, shields, the
 * wanderer, a beast, sparks, blood, flame, wards…), so a new card is a line
 * in SCENES. A card with no scene keeps its glyph. Pure strings, no DOM,
 * except `ensureCardArtDefs`, which puts the shared gradients in the page
 * once. tools/browser/card-art.html shows every card. The parts are
 * exported for ui/iconArt.js, which draws icons in the same style.
 */

// ---------------------------------------------------------------- drawing

export const f = (n) => Math.round(n * 10) / 10;
export const pts = (list) => list.map(([x, y]) => `${f(x)} ${f(y)}`).join('L');
export const poly = (list, fill, extra = '') => `<path d="M${pts(list)}Z" fill="${fill}"${extra}/>`;
export const line = (list, stroke, w, extra = '') => `<path d="M${pts(list)}" fill="none" stroke="${stroke}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"${extra}/>`;
export const circle = (x, y, r, fill, extra = '') => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${fill}"${extra}/>`;
/** `inner` placed at (x, y), turned `rot` degrees and scaled by `s`. */
export const at = (x, y, rot, s, inner, extra = '') => `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(rot)}) scale(${s})"${extra}>${inner}</g>`;
export const fade = (o, inner) => `<g opacity="${o}">${inner}</g>`;

export const STEEL = ['#eef2f3', '#a9b8bf', '#7d8e96'];
export const GOLD = ['#f2d68e', '#c9a95c', '#8f7232'];
export const WOOD = ['#b08a58', '#9a774a', '#86663e', '#6f5432'];
export const LEATHER = '#5a3a22';
export const BLOOD = ['#e2584e', '#b52d2a', '#7c1a18'];
export const FIRE = ['#fff2b8', '#f6b440', '#e46a26', '#b8401c'];
export const WARD = '#cfc6ff';
export const LEAF = ['#a8de7c', '#74b04e', '#4f8236'];

// ---------------------------------------------------------------- the kit

/** The ground's shadow under what stands there. */
const ground = (y = 92, o = 0.28, rx = 58) => `<ellipse cx="67" cy="${y}" rx="${rx}" ry="7" fill="#000" opacity="${o}"/>`;

/** A four-pointed glint with a soft glow. */
export const spark = (x, y, r = 7) => `${circle(x, y, r * 1.7, 'url(#ca-glow)')}${poly([[x, y - r], [x + r * 0.24, y - r * 0.24], [x + r, y], [x + r * 0.24, y + r * 0.24], [x, y + r], [x - r * 0.24, y + r * 0.24], [x - r, y], [x - r * 0.24, y - r * 0.24]], '#fffaf0')}`;

/** A burst: rays from (x, y). */
export function burst(x, y, r, color = '#fff2cc', n = 8, o = 0.9) {
  let s = circle(x, y, r * 0.9, 'url(#ca-glow)');
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + 0.3;
    const r0 = r * 0.35; const r1 = r * (i % 2 ? 0.8 : 1.15);
    s += line([[x + Math.cos(a) * r0, y + Math.sin(a) * r0], [x + Math.cos(a) * r1, y + Math.sin(a) * r1]], color, r * 0.11, ` opacity="${o}"`);
  }
  return s;
}

/** A crescent trail of a swing, from (x1, y1) by (cx, cy) to (x2, y2). */
function trail(x1, y1, cx, cy, x2, y2, o = 1) {
  const mx = (x1 + x2) / 2; const my = (y1 + y2) / 2;
  const ix = cx + (mx - cx) * 0.38; const iy = cy + (my - cy) * 0.38;
  return `<path d="M${f(x1)} ${f(y1)}Q${f(cx)} ${f(cy)} ${f(x2)} ${f(y2)}Q${f(ix)} ${f(iy)} ${f(x1)} ${f(y1)}Z" fill="url(#ca-trail)" opacity="${o}"/>`
    + `<path d="M${f(x1)} ${f(y1)}Q${f(cx)} ${f(cy)} ${f(x2)} ${f(y2)}" fill="none" stroke="#fff" stroke-width="1" opacity="${0.55 * o}" stroke-linecap="round"/>`;
}

/** Speed lines: `[[x1, y1, x2, y2], …]`. */
const streaks = (list, o = 0.55, w = 2.2, color = '#fff') => list.map(([a, b, c, d]) => line([[a, b], [c, d]], color, w, ` opacity="${o}"`)).join('');

/** A sword along +x from its guard at the origin, `len` long (place it with `at`). */
export function blade(len = 70, { w = 3.6, grip = 16, guard = 12, metal = STEEL } = {}) {
  return line([[0, 0], [-grip, 0]], LEATHER, 5.5)
    + line([[-3, 0], [-grip + 3, 0]], '#7a5436', 1.5, ' stroke-dasharray="2 2.4"')
    + circle(-grip - 2.6, 0, 3.8, GOLD[1]) + circle(-grip - 3.4, -1.2, 1.4, GOLD[0])
    + poly([[0, -w], [len, 0], [0, 0]], metal[0])
    + poly([[0, 0], [len, 0], [0, w]], metal[1])
    + line([[1, -0.6], [len - 2, -0.1]], '#fff', 0.6, ' opacity="0.8"')
    + poly([[-2.4, -guard], [2, -guard], [2, guard], [-2.4, guard]], GOLD[1])
    + poly([[-2.4, -guard], [2, -guard], [2, 0], [-2.4, 0]], GOLD[0]);
}
/** A sword from guard (gx, gy) pointing `rot` degrees (0: right, -90: up). */
export const sword = (gx, gy, rot, len = 70, opts) => at(gx, gy, rot, 1, blade(len, opts));
/** A dagger: short and narrow. */
export const dagger = (gx, gy, rot, len = 34) => at(gx, gy, rot, 1, blade(len, { w: 2.8, grip: 11, guard: 7 }));

/** A hatchet from its grip end at (x, y), its handle along `rot`; `s` its size. */
export function hatchet(x, y, rot, s = 1) {
  const inner = line([[0, 0], [58, 0]], '#7a5436', 5) + line([[4, 0], [16, 0]], LEATHER, 6)
    // The head: a socket round the handle's end, and a bit flaring to one side with a curved edge.
    + poly([[47, -5], [61, -5], [60, 6], [48, 6]], STEEL[2])
    + `<path d="M47 -5L61 -5L68 -24Q55 -34 40 -26Z" fill="${STEEL[1]}"/>`
    + `<path d="M47 -5L54 -5L54 -31Q47 -30 40 -26Z" fill="${STEEL[0]}"/>`
    + `<path d="M68 -24Q55 -34 40 -26" fill="none" stroke="#fff" stroke-width="1.4" stroke-linecap="round"/>`;
  return at(x, y, rot, s, inner);
}

/** A spear from (x, y) along `rot`, `len` of shaft before its head. */
export function spear(x, y, rot, len = 90, s = 1) {
  const inner = line([[0, 0], [len, 0]], '#7a5436', 4.4) + line([[len - 4, 0], [len - 13, 0]], LEATHER, 5.6)
    + poly([[len - 4, 0], [len + 4, -6.5], [len + 28, 0]], STEEL[0])
    + poly([[len - 4, 0], [len + 28, 0], [len + 4, 6.5]], STEEL[1]);
  return at(x, y, rot, s, inner);
}

/** A staff from (x, y) along `rot`, with a glow of `glow` at its head. */
export function staff(x, y, rot, len = 80, glow = '#d8c8ff') {
  const inner = line([[0, 0], [len, 0]], '#6f4f30', 4.2) + line([[len * 0.4, 0], [len * 0.4 + 8, 0]], LEATHER, 5.4)
    + poly([[len - 2, -4], [len + 8, -7], [len + 12, 0], [len + 8, 7], [len - 2, 4]], '#8a6a44')
    + circle(len + 14, 0, 11, glow, ' opacity="0.35"') + circle(len + 14, 0, 5, '#fffaf0');
  return at(x, y, rot, 1, inner);
}

/** A torch from (x, y) along `rot`, burning. */
export function torch(x, y, rot, s = 1) {
  const inner = line([[0, 0], [44, 0]], '#7a5436', 5) + poly([[40, -5], [52, -6], [52, 6], [40, 5]], '#4a3420')
    + at(56, 0, 90, 0.75, flameShape());
  return at(x, y, rot, s, inner);
}

/** A maul from its grip end at (x, y), its haft along `rot`: a short haft and a heavy block of a head. */
export function maul(x, y, rot, s = 1) {
  const inner = line([[0, 0], [50, 0]], '#7a5436', 5.4) + line([[4, 0], [16, 0]], LEATHER, 6.4)
    + poly([[44, -16], [64, -16], [64, 16], [44, 16]], STEEL[2])
    + poly([[44, -16], [64, -16], [64, 0], [44, 0]], STEEL[1])
    + poly([[46, -14], [52, -14], [52, 14], [46, 14]], STEEL[0], ' opacity="0.55"')
    + line([[42, -17], [42, 17]], '#4a4640', 2.4) + line([[66, -17], [66, 17]], '#4a4640', 2.4);
  return at(x, y, rot, s, inner);
}

/** A sickle from its grip end at (x, y), its handle along `rot`: a crescent of black iron. */
export function sickle(x, y, rot, s = 1) {
  const inner = line([[0, 0], [26, 0]], '#6f4f30', 5.4) + line([[24, 0], [30, 0]], '#4a4640', 6)
    + `<path d="M28 -3C40 -44 86 -40 90 -8C76 -28 48 -28 34 4Z" fill="#6c7478"/>`
    + `<path d="M90 -8C76 -28 48 -28 34 4L38 2C50 -20 74 -22 90 -8Z" fill="#9aa4a8"/>`
    + `<path d="M28 -3C40 -44 86 -40 90 -8" fill="none" stroke="#c8d0d4" stroke-width="1" opacity="0.6"/>`;
  return at(x, y, rot, s, inner);
}

/** A pitch hook from its grip end at (x, y), along `rot`: a haft, a rag of pitch, and a hook of iron. */
export function hook(x, y, rot, s = 1) {
  const inner = line([[0, 0], [48, 0]], '#7a5436', 5) + line([[46, 0], [62, 0]], STEEL[2], 3.6)
    + poly([[38, -6], [52, -7], [52, 7], [38, 6]], '#3a2a1a') + line([[40, -6], [44, 6]], '#5a4430', 1.4) + line([[46, -7], [50, 7]], '#5a4430', 1.4)
    + `<path d="M62 0C76 0 80 -16 70 -22C64 -25 58 -20 60 -14" fill="none" stroke="${STEEL[1]}" stroke-width="3.6" stroke-linecap="round"/>`
    + poly([[58, -16], [62, -10], [56, -11]], STEEL[0]);
  return at(x, y, rot, s, inner);
}

/** A faceted round shield at (cx, cy), radius r; `face`: four tones, light to dark. */
export function shield(cx, cy, r, face = WOOD, rim = '#c9c2a8') {
  const v = (k, rr) => { const a = ((22.5 + 45 * k) * Math.PI) / 180; return [cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]; };
  const shade = [3, 3, 2, 1, 0, 0, 1, 2];
  let s = '';
  for (let k = 0; k < 8; k++) s += poly([[cx, cy], v(k, r), v(k + 1, r)], face[shade[k]]);
  s += `<path d="M${pts([0, 1, 2, 3, 4, 5, 6, 7].map((k) => v(k, r)))}Z" fill="none" stroke="${rim}" stroke-width="${f(r * 0.12)}" stroke-linejoin="round"/>`;
  s += line([v(4, r * 0.93), v(5, r * 0.93), v(6, r * 0.93)], '#f2ecd8', f(r * 0.05));
  const boss = ['#e9e3cf', '#d6cfb8', '#b9b29c', '#9c957f'];
  for (let k = 0; k < 8; k++) s += poly([[cx, cy], v(k, r * 0.27), v(k + 1, r * 0.27)], boss[shade[k]]);
  return s;
}

/** A tall shield, steel-faced, at (cx, cy); `s` its size. */
function towerShield(cx, cy, s = 1) {
  const inner = poly([[-18, -28], [0, -30], [0, 34], [-18, 10]], '#9fb6c8') + poly([[0, -30], [18, -28], [18, 10], [0, 34]], '#6f879a')
    + `<path d="M${pts([[-18, -28], [0, -30], [18, -28], [18, 10], [0, 34], [-18, 10]])}Z" fill="none" stroke="${GOLD[1]}" stroke-width="3" stroke-linejoin="round"/>`
    + poly([[0, -10], [7, 0], [0, 12], [-7, 0]], GOLD[1]) + poly([[0, -10], [0, 12], [-7, 0]], GOLD[0])
    + line([[-15, -24], [-1, -26]], '#fff', 1.2, ' opacity="0.7"');
  return at(cx, cy, 0, s, inner);
}

/** A faceted stone at (cx, cy), `s` its size; `rune`: a glowing mark on it in that colour. */
export function stone(cx, cy, s = 1, rune = null) {
  const inner = poly([[-20, 4], [-14, -12], [2, -16], [18, -8], [6, 2]], '#a8a49a') + poly([[-20, 4], [6, 2], [18, -8], [20, 8], [8, 16], [-12, 14]], '#77736b')
    + poly([[6, 2], [18, -8], [20, 8]], '#8d897f')
    + (rune ? circle(0, -2, 9, rune, ' opacity="0.3"') + line([[-4, -8], [0, 2], [4, -8]], rune, 2.4) + line([[-5, 4], [5, 4]], rune, 2.4) : '');
  return at(cx, cy, 0, s, inner);
}

/** The wanderer, hooded, as the figure on the map: `x` its middle, `o` its opacity, `ghost`: a flat lavender after-image. */
export function wanderer(x, o = 1, ghost = false, s = 0.8, y = 90) {
  const t = (list) => list.map(([a, b]) => [a + x - 86, b]);
  const c = (col) => (ghost ? '#c4bcf0' : col);
  const inner = poly(t([[76, 36], [86, 36], [84, 86], [64, 86]]), c('#4c6355'))
    + poly(t([[86, 36], [96, 36], [108, 86], [84, 86]]), c('#33463b'))
    + poly(t([[64, 86], [84, 86], [84, 90], [66, 90]]), c('#e6dcc0'))
    + poly(t([[84, 86], [108, 86], [106, 90], [84, 90]]), c('#c4b99a'))
    + poly(t([[95, 40], [104, 42], [103, 62], [94, 60]]), c('#6f4f30'))
    + poly(t([[86, 14], [72, 40], [86, 37]]), c('#5a7262'))
    + poly(t([[86, 14], [86, 37], [100, 40]]), c('#3e5347'))
    + poly(t([[81, 28], [91, 28], [89, 37], [83, 37]]), c('#101613'))
    + poly(t([[63, 22], [65, 22], [68, 92], [66, 92]]), c('#7a5436'));
  return `<g opacity="${o}" transform="translate(${f(x)} ${y}) scale(${s}) translate(${f(-x)} -90)">${inner}</g>`;
}

/** A beast (a wolf), facing left, standing at (x, y); `s` its size, `tilt` degrees it is knocked. */
export function beast(x, y, s = 1, tilt = 0, o = 1) {
  const inner = poly([[-6, -14], [18, -16], [28, -8], [24, 2], [-4, 2]], '#8b8d86')
    + poly([[-4, 2], [24, 2], [20, 6], [-2, 6]], '#5e605a')
    + poly([[-6, -14], [-20, -12], [-30, -6], [-24, -2], [-8, 0]], '#9c9e97')
    + poly([[-30, -6], [-36, -4], [-34, 0], [-24, -2]], '#6f716a')
    + poly([[-14, -13], [-12, -24], [-7, -14]], '#6f716a')
    + poly([[28, -8], [38, -14], [30, -4]], '#6f716a')
    + circle(-22, -8, 1.3, '#1a1a18')
    + line([[-2, 4], [-4, 18]], '#5e605a', 3.2) + line([[6, 4], [7, 18]], '#4c4e49', 3.2)
    + line([[16, 4], [14, 18]], '#5e605a', 3.2) + line([[22, 2], [25, 18]], '#4c4e49', 3.2);
  return at(x, y, tilt, s, inner, o < 1 ? ` opacity="${o}"` : '');
}

/** Drops of blood: `[[x, y, size], …]`. */
export const drops = (list) => list.map(([x, y, s = 4]) => `<path d="M${f(x)} ${f(y - s * 1.4)}C${f(x + s)} ${f(y - s * 0.2)} ${f(x + s)} ${f(y + s)} ${f(x)} ${f(y + s)}C${f(x - s)} ${f(y + s)} ${f(x - s)} ${f(y - s * 0.2)} ${f(x)} ${f(y - s * 1.4)}Z" fill="${BLOOD[1]}"/>${circle(x - s * 0.35, y, s * 0.28, BLOOD[0])}`).join('');

/** Claw-like cuts: three parallel red slashes centred at (x, y). */
const cuts = (x, y, s = 1) => at(x, y, -35, s, [-9, 0, 9].map((o) => `<path d="M${o - 2} -22Q${o + 3} 0 ${o - 2} 22Q${o - 0.5} 0 ${o - 2} -22Z" fill="${BLOOD[0]}"/>`).join(''));

/** A flame's shape, centred on its middle (used by `flame` and `torch`). */
const flameShape = () => `<path d="M0 -24C10 -10 14 -2 12 8C10 16 4 20 0 20C-4 20-10 16-12 8C-14-2-6-8 0-24Z" fill="${FIRE[2]}"/>`
  + `<path d="M0 -12C6 -4 8 2 7 9C6 14 3 16 0 16C-3 16-6 14-7 9C-8 3-4-2 0-12Z" fill="${FIRE[1]}"/>`
  + `<path d="M0 0C3 4 4 7 3 11C2 13 1 14 0 14C-1 14-2 13-3 11C-4 7-2 4 0 0Z" fill="${FIRE[0]}"/>`;
export const flame = (x, y, s = 1) => `${circle(x, y + 2, 18 * s, FIRE[1], ' opacity="0.22"')}${at(x, y, 0, s, flameShape())}`;

/** Daze: small stars round a ring over (cx, cy). */
export function stars(cx, cy, r = 12, n = 3) {
  let s = `<ellipse cx="${f(cx)}" cy="${f(cy)}" rx="${f(r)}" ry="${f(r * 0.34)}" fill="none" stroke="#ffe9a8" stroke-width="1.2" opacity="0.6"/>`;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + 0.6;
    const x = cx + Math.cos(a) * r; const y = cy + Math.sin(a) * r * 0.34; const q = 3.6;
    s += poly([[x, y - q], [x + q * 0.3, y - q * 0.3], [x + q, y], [x + q * 0.3, y + q * 0.3], [x, y + q], [x - q * 0.3, y + q * 0.3], [x - q, y], [x - q * 0.3, y - q * 0.3]], '#ffe9a8');
  }
  return s;
}

/** An eye at (cx, cy). */
export const eye = (cx, cy, s = 1, iris = '#4a7fa6') => at(cx, cy, 0, s, `<path d="M-20 0Q0 -14 20 0Q0 14 -20 0Z" fill="#f2ead2"/>`
  + circle(0, 0, 6.5, iris) + circle(0, 0, 2.8, '#111') + circle(-2, -2, 1.4, '#fff')
  + `<path d="M-20 0Q0 -14 20 0" fill="none" stroke="#2a2a26" stroke-width="2"/>`);

/** A target's rings and cross at (cx, cy). */
const target = (cx, cy, r = 20, color = '#ffd2b8') => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${color}" stroke-width="2" opacity="0.85"/>`
  + `<circle cx="${cx}" cy="${cy}" r="${f(r * 0.5)}" fill="none" stroke="${color}" stroke-width="1.6" opacity="0.7"/>`
  + line([[cx - r * 1.3, cy], [cx - r * 0.7, cy]], color, 2) + line([[cx + r * 0.7, cy], [cx + r * 1.3, cy]], color, 2)
  + line([[cx, cy - r * 1.3], [cx, cy - r * 0.7]], color, 2) + line([[cx, cy + r * 0.7], [cx, cy + r * 1.3]], color, 2)
  + circle(cx, cy, 2.2, color);

/** A jagged crack through `list` points. */
export const crack = (list) => line(list, '#1a1410', 3.4) + line(list.map(([x, y]) => [x - 0.8, y - 0.8]), '#fff6dc', 1.3);

/** Cards, fanned, at (cx, cy): `n` of them. */
function cards(cx, cy, n = 2, s = 1) {
  let inner = '';
  for (let i = 0; i < n; i++) {
    const r = (i - (n - 1) / 2) * 14;
    inner += at(i * 4 - (n - 1) * 2, 0, r, 1, `<rect x="-9" y="-13" width="18" height="26" rx="2.4" fill="#ece4cf" stroke="${GOLD[1]}" stroke-width="1.6"/><rect x="-5.5" y="-8" width="11" height="9" rx="1" fill="#7f9bb4"/>`);
  }
  return at(cx, cy, 0, s, inner);
}

/** Gold energy orbs: `n` side by side at (cx, cy). */
function orbs(cx, cy, n = 1, r = 9) {
  let s = '';
  for (let i = 0; i < n; i++) {
    const x = cx + (i - (n - 1) / 2) * r * 2.3;
    s += circle(x, cy, r * 1.6, GOLD[0], ' opacity="0.25"') + circle(x, cy, r, GOLD[1]) + `<path d="M${f(x - r)} ${f(cy)}A${f(r)} ${f(r)} 0 0 1 ${f(x + r)} ${f(cy)}Z" fill="${GOLD[0]}"/>`
      + circle(x - r * 0.35, cy - r * 0.4, r * 0.25, '#fffbe6');
  }
  return s;
}

/** A healing leaf at (cx, cy). */
export const leaf = (cx, cy, s = 1, rot = -20) => at(cx, cy, rot, s, `<path d="M0 -20C15 -10 15 10 0 20C-15 10-15-10 0-20Z" fill="${LEAF[1]}"/><path d="M0 -20C15 -10 15 10 0 20Z" fill="${LEAF[2]}"/>`
  + line([[0, -16], [0, 18]], LEAF[0], 1.6) + line([[0, -4], [6, -9]], LEAF[0], 1.2) + line([[0, 5], [-6, 0]], LEAF[0], 1.2));
/** A plus of light. */
export const plus = (x, y, r = 6, color = '#d8ffc0') => line([[x - r, y], [x + r, y]], color, r * 0.5) + line([[x, y - r], [x, y + r]], color, r * 0.5);

/** A ward: a hexagon of light with marks on it, at (cx, cy). */
export function ward(cx, cy, r = 30, color = WARD, o = 1) {
  const v = (k, rr) => { const a = ((30 + 60 * k) * Math.PI) / 180; return [cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]; };
  const hex = (rr) => `M${pts([0, 1, 2, 3, 4, 5].map((k) => v(k, rr)))}Z`;
  let s = `<path d="${hex(r)}" fill="${color}" opacity="${0.16 * o}"/><path d="${hex(r)}" fill="none" stroke="${color}" stroke-width="2.6" opacity="${0.9 * o}" stroke-linejoin="round"/>`
    + `<path d="${hex(r * 0.78)}" fill="none" stroke="${color}" stroke-width="1" opacity="${0.55 * o}"/>`;
  for (let k = 0; k < 6; k++) s += line([v(k + 0.5, r * 0.8), v(k + 0.5, r * 0.95)], color, 1.6, ` opacity="${0.8 * o}"`);
  return s;
}

/** A ring of runes at (cx, cy): a spell's circle. */
export function runes(cx, cy, r = 24, color = '#e6dcff', o = 1) {
  let s = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${color}" stroke-width="2" opacity="${0.85 * o}"/><circle cx="${cx}" cy="${cy}" r="${f(r * 0.72)}" fill="none" stroke="${color}" stroke-width="1" opacity="${0.5 * o}"/>`;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const x = cx + Math.cos(a) * r * 0.86; const y = cy + Math.sin(a) * r * 0.86;
    s += line([[x - 1.8, y - 1.8], [x + 1.8, y + 1.8]], color, 1.3, ` opacity="${0.8 * o}"`);
  }
  return s;
}

/** A crescent moon at (cx, cy), and sleep's z's beside it. */
const moon = (cx, cy, r = 14) => `${circle(cx, cy, r * 1.7, '#fff6d0', ' opacity="0.14"')}<path d="M${f(cx)} ${f(cy - r)}A${r} ${r} 0 1 0 ${f(cx)} ${f(cy + r)}A${f(r * 0.72)} ${r} 0 1 1 ${f(cx)} ${f(cy - r)}Z" fill="#f4ead0"/>`;
const zees = (x, y, s = 1) => [[0, 0, 1], [12, -12, 0.75], [21, -21, 0.55]].map(([dx, dy, k]) => line([[x + dx * s, y + dy * s], [x + (dx + 8 * k) * s, y + dy * s], [x + dx * s, y + (dy + 8 * k) * s], [x + (dx + 8 * k) * s, y + (dy + 8 * k) * s]], '#f4ead0', 2.2 * k * s)).join('');

/** Smoke: puffs about (cx, cy). */
const smoke = (cx, cy, s = 1) => at(cx, cy, 0, s, [[-18, 6, 13], [0, -4, 16], [18, 4, 13], [-6, 14, 11], [10, 14, 11]].map(([x, y, r]) => circle(x, y, r, '#b8b6c4') + circle(x - r * 0.25, y - r * 0.3, r * 0.6, '#d8d6e2')).join(''), ' opacity="0.9"');

/** Wind: a swirl at (cx, cy). */
const swirl = (cx, cy, r = 26, color = '#eef2ff') => [1, 0.72, 0.46].map((k, i) => `<path d="M${f(cx - r * k)} ${f(cy)}A${f(r * k)} ${f(r * k * 0.6)} 0 1 1 ${f(cx + r * k * 0.7)} ${f(cy + r * k * 0.42)}" fill="none" stroke="${color}" stroke-width="${2.6 - i * 0.6}" stroke-linecap="round" opacity="${0.85 - i * 0.15}"/>`).join('');

/** A glowing thread from (x1, y1) to (x2, y2), waving. */
function thread(x1, y1, x2, y2, color = '#efe2ff', wave = 8) {
  const mx = (x1 + x2) / 2; const my = (y1 + y2) / 2;
  const d = `M${f(x1)} ${f(y1)}Q${f((x1 + mx) / 2)} ${f((y1 + my) / 2 - wave)} ${f(mx)} ${f(my)}T${f(x2)} ${f(y2)}`;
  return `<path d="${d}" fill="none" stroke="${color}" stroke-width="5" opacity="0.25" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round"/>`;
}

/** Sound: arcs going out to the right from (x, y). */
const rings = (x, y, n = 3, color = '#fff0d0', dir = 1) => Array.from({ length: n }, (_, i) => {
  const r = 10 + i * 9;
  return `<path d="M${f(x + dir * r * 0.5)} ${f(y - r * 0.86)}A${r} ${r} 0 0 ${dir > 0 ? 1 : 0} ${f(x + dir * r * 0.5)} ${f(y + r * 0.86)}" fill="none" stroke="${color}" stroke-width="${2.6 - i * 0.4}" stroke-linecap="round" opacity="${0.9 - i * 0.2}"/>`;
}).join('');

/** A flask at (cx, cy), `liquid` its colour. */
export const flask = (cx, cy, liquid = '#e46a26', s = 1) => at(cx, cy, 0, s, `<rect x="-5" y="-26" width="10" height="12" fill="#d8e4e6" opacity="0.8"/><rect x="-6" y="-30" width="12" height="6" rx="1.5" fill="#8a6a44"/>`
  + circle(0, 0, 17, '#d8e4e6', ' opacity="0.45"') + `<path d="M-16 3A16 16 0 0 0 16 3Z" fill="${liquid}"/>` + `<path d="M-16 3A16 16 0 0 0 16 3Z" fill="#000" opacity="0.18" transform="translate(4 2) scale(0.7)"/>`
  + `<circle cx="0" cy="0" r="17" fill="none" stroke="#eef6f8" stroke-width="1.6" opacity="0.85"/>` + circle(-6, -7, 3.2, '#fff', ' opacity="0.7"'));

/** A roll of bandage at (cx, cy), its tail running right. */
const bandage = (cx, cy, s = 1) => at(cx, cy, 0, s, `<path d="M0 6Q20 14 40 4Q52 -2 60 8" fill="none" stroke="#efe8d8" stroke-width="8" stroke-linecap="round"/><path d="M0 6Q20 14 40 4Q52 -2 60 8" fill="none" stroke="#c9bfa6" stroke-width="1" stroke-dasharray="3 3"/>`
  + `<ellipse cx="0" cy="0" rx="13" ry="15" fill="#e6dfcd"/><ellipse cx="0" cy="0" rx="8" ry="10" fill="#f6f1e4"/><ellipse cx="0" cy="0" rx="3" ry="4" fill="#b9ae94"/>`);

/** An hourglass at (cx, cy). */
export const hourglass = (cx, cy, s = 1) => at(cx, cy, 0, s, `<rect x="-13" y="-22" width="26" height="4" rx="1.5" fill="${WOOD[1]}"/><rect x="-13" y="18" width="26" height="4" rx="1.5" fill="${WOOD[2]}"/>`
  + `<path d="M-10 -18L10 -18L2 0L10 18L-10 18L-2 0Z" fill="#dfe9ee" opacity="0.5"/>` + poly([[-6, -10], [6, -10], [0, -2]], GOLD[0]) + poly([[-9, 18], [9, 18], [0, 8]], GOLD[1])
  + line([[0, -2], [0, 12]], GOLD[0], 1.2) + `<path d="M-10 -18L10 -18L2 0L10 18L-10 18L-2 0Z" fill="none" stroke="#eef6f8" stroke-width="1.4"/>`);

/** Breath: curling wisps from (x, y), going right. */
const breath = (x, y, s = 1, color = '#eef6ff') => at(x, y, 0, s, `<path d="M0 0C10 -6 18 4 28 -2C36 -7 40 -2 46 -6" fill="none" stroke="${color}" stroke-width="2.6" stroke-linecap="round" opacity="0.85"/>`
  + `<path d="M2 10C12 6 20 14 30 9C38 5 44 10 52 6" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" opacity="0.6"/>`
  + `<path d="M-2 -10C8 -14 14 -8 22 -12" fill="none" stroke="${color}" stroke-width="1.6" stroke-linecap="round" opacity="0.5"/>`);

/** A bolt of lightning down from (x1, y1) to (x2, y2). */
function bolt(x1, y1, x2, y2, color = '#fff2b0') {
  const list = [[x1, y1]];
  for (let i = 1; i < 5; i++) list.push([x1 + ((x2 - x1) * i) / 5 + (i % 2 ? 7 : -7), y1 + ((y2 - y1) * i) / 5]);
  list.push([x2, y2]);
  return line(list, color, 6, ' opacity="0.3"') + line(list, color, 2.4);
}

/** A beam of light falling on (x, y). */
const beam = (x, y, w = 26) => `<path d="M${f(x - w * 0.5)} -4L${f(x + w * 0.5)} -4L${f(x + w)} ${f(y)}L${f(x - w)} ${f(y)}Z" fill="#fff8e0" opacity="0.28"/><path d="M${f(x - w * 0.2)} -4L${f(x + w * 0.2)} -4L${f(x + w * 0.45)} ${f(y)}L${f(x - w * 0.45)} ${f(y)}Z" fill="#fffdf2" opacity="0.55"/>${circle(x, y, w * 1.1, 'url(#ca-glow)')}`;

/** A pair of boots planted at (cx, cy). */
const boots = (cx, cy, s = 1) => at(cx, cy, 0, s, [-14, 12].map((dx) => poly([[dx - 6, -20], [dx + 4, -20], [dx + 5, 0], [dx + 14, 4], [dx + 14, 8], [dx - 7, 8]], '#5a3a22') + poly([[dx - 6, -20], [dx - 1, -20], [dx - 1, 8], [dx - 7, 8]], '#7a5436')).join(''));

/** A stake driven down at (x, y). */
const stake = (x, y, s = 1) => at(x, y, 0, s, poly([[-4, -40], [4, -40], [3, 0], [0, 8], [-3, 0]], '#9a774a') + poly([[-4, -40], [0, -40], [0, 8], [-3, 0]], '#b08a58') + `<rect x="-6" y="-44" width="12" height="6" rx="1.5" fill="${STEEL[2]}"/>`);

/** A chain of links between two points. */
function chain(x1, y1, x2, y2, n = 6) {
  let s = '';
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    s += `<ellipse cx="${f(x1 + (x2 - x1) * t)}" cy="${f(y1 + (y2 - y1) * t + Math.sin(t * Math.PI) * 6)}" rx="4.4" ry="2.6" fill="none" stroke="${STEEL[1]}" stroke-width="1.8" transform="rotate(${i % 2 ? 60 : 0} ${f(x1 + (x2 - x1) * t)} ${f(y1 + (y2 - y1) * t + Math.sin(t * Math.PI) * 6)})"/>`;
  }
  return s;
}

/** A forward arrow (a chevron) at (x, y): a follow-up. */
const chevrons = (x, y, n = 2, color = '#ffe2a0') => Array.from({ length: n }, (_, i) => line([[x + i * 10, y - 8], [x + i * 10 + 8, y], [x + i * 10, y + 8]], color, 3, ` opacity="${0.6 + 0.2 * i}"`)).join('');

/** A curved arrow round (cx, cy): a turn back. */
const turnArrow = (cx, cy, r = 16, color = '#fff0d0') => `<path d="M${f(cx + r)} ${f(cy)}A${r} ${r} 0 1 1 ${f(cx)} ${f(cy - r)}" fill="none" stroke="${color}" stroke-width="2.6" stroke-linecap="round"/>${poly([[cx - 6, cy - r - 6], [cx + 3, cy - r], [cx - 6, cy - r + 6]], color)}`;

/** A heart of red light (life drawn) at (cx, cy). */
const heart = (cx, cy, s = 1) => at(cx, cy, 0, s, `${circle(0, 2, 16, BLOOD[0], ' opacity="0.25"')}<path d="M0 12C-14 2-14-10-6-10C-3-10-1-8 0-6C1-8 3-10 6-10C14-10 14 2 0 12Z" fill="${BLOOD[0]}"/><path d="M0 12C14 2 14-10 6-10C3-10 1-8 0-6Z" fill="${BLOOD[1]}"/>`);

// ---------------------------------------------------------------- the scenes

/** Each card's scene: SVG drawn in a 134 × 100 box. */
const SCENES = {
  // ---- gear cards
  slash: () => ground() + trail(8, 30, 62, -2, 124, 52, 0.55) + trail(18, 26, 68, 6, 120, 50) + sword(56, 72, -38, 80) + spark(121, 23, 6),
  lunge: () => ground() + streaks([[2, 30, 40, 30], [8, 62, 44, 62], [58, 36, 92, 34], [64, 58, 98, 56]]) + fade(0.9, shield(14, 84, 26)) + sword(52, 50, -4, 74) + spark(127, 44, 7),
  // Two cuts crossing, the knife still in the second.
  doubleCut: () => ground() + trail(14, 18, 78, 14, 118, 74, 0.6) + trail(120, 16, 56, 16, 20, 78) + dagger(52, 66, 142, 36) + cuts(92, 46, 0.8) + spark(118, 74, 5) + spark(20, 78, 6),
  cleave: () => ground() + trail(4, 74, 67, -4, 130, 74) + sword(98, 66, -48, 46) + spark(20, 62, 5) + spark(67, 22, 7) + spark(116, 62, 5),
  brace: () => ground(94, 0.35) + shield(62, 52, 36) + streaks([[132, 30, 110, 41], [134, 53, 112, 53], [132, 76, 110, 64]], 0.85, 3, '#ffeec8') + spark(99, 52, 9),
  holdFast: () => ground(94, 0.35) + towerShield(67, 50, 1.25) + streaks([[128, 32, 104, 42], [130, 60, 106, 58], [6, 36, 28, 44], [4, 64, 28, 60]], 0.8, 3, '#ffeec8') + spark(91, 48, 7) + spark(42, 52, 6),
  dodge: () => ground(92, 0.22) + wanderer(30, 0.18, true) + wanderer(62, 0.36, true) + streaks([[44, 34, 84, 34], [40, 52, 86, 52], [46, 70, 88, 70]], 0.45, 1.6, '#c8c2ee') + wanderer(108) + line([[0, 56], [80, 56]], '#fff', 3, ' opacity="0.75"') + poly([[82, 56], [71, 50.5], [73.5, 56], [71, 61.5]], '#f2e6e0') + line([[4, 56], [18, 56]], '#d6604e', 4),
  hack: () => ground() + trail(40, 12, 92, 18, 104, 70, 0.8) + hatchet(30, 84, -58, 1.1) + drops([[100, 74, 4], [110, 66, 3], [92, 84, 3]]),
  fell: () => ground(94, 0.4) + trail(20, 10, 80, -6, 108, 60) + hatchet(36, 90, -68, 1.3) + burst(96, 80, 20) + crack([[70, 92], [86, 86], [96, 90], [112, 84], [124, 90]]),
  thrust: () => ground() + streaks([[0, 38, 34, 38], [6, 62, 40, 62], [20, 52, 50, 52]], 0.5) + spear(-4, 50, -3, 92) + spark(122, 44, 7),
  setSpear: () => ground(94, 0.35) + spear(26, 92, -42, 84) + crack([[14, 92], [26, 88], [36, 93]]) + fade(0.8, ward(100, 30, 14, '#b9d6ef')) + spark(103, 24, 6),
  spark: () => staff(10, 84, -40, 60, '#d8c8ff') + bolt(62, 40, 112, 30, '#f3e6ff') + burst(112, 30, 22, '#f6eeff') + spark(112, 30, 9),
  // The staff levelled: a bolt of ash and ember straight from its head, and the smoke of it.
  ashbolt: () => ground(94, 0.25) + fade(0.55, smoke(52, 30, 0.6)) + staff(-2, 66, -12, 44, FIRE[1]) + streaks([[60, 44, 96, 40], [62, 62, 98, 60]], 0.5, 2, '#d8d2c8') + line([[58, 53], [112, 49]], FIRE[0], 5, ' opacity="0.9"') + line([[58, 53], [112, 49]], '#fff', 1.6) + burst(116, 49, 22, FIRE[1]) + circle(116, 49, 7, '#4a4640') + spark(116, 49, 6),
  attune: () => ground(94, 0.3) + staff(67, 96, -90, 62, '#f6e3a2') + runes(67, 22, 20, '#fff0c0') + spark(67, 22, 6),
  veil: () => ground() + wanderer(67, 1, false, 0.78) + ward(67, 54, 36, WARD),
  bash: () => ground() + streaks([[4, 34, 30, 34], [2, 58, 28, 58]], 0.5) + shield(54, 48, 26) + beast(112, 70, 0.75, 14) + stars(106, 40, 12) + spark(82, 48, 8),
  stab: () => ground() + streaks([[10, 46, 44, 46], [16, 58, 46, 58]], 0.45) + dagger(54, 54, -10, 48) + spark(106, 46, 6),
  brand: () => ground() + trail(24, 20, 72, 6, 112, 46, 0.7) + torch(34, 84, -42, 1.2) + flame(102, 62, 0.7) + spark(108, 40, 6),
  // The later weapons' cards (data/items.js).
  ringBell: () => ground(94, 0.4) + maul(24, 88, -52, 1.15) + burst(94, 70, 18) + rings(94, 56, 3, '#fff0d0') + stars(40, 24, 10) + stars(112, 24, 10),
  douse: () => ground() + hook(18, 86, -46, 1.1) + burst(98, 56, 26, '#ffd890') + flame(98, 58, 1.2) + spark(112, 30, 4),
  throughGap: () => ground() + runes(96, 46, 28, '#f0e4ff', 0.6) + target(96, 46, 18, '#ffd2b8') + sword(8, 62, -8, 72, { w: 2.6, guard: 9 }) + spark(96, 46, 7),
  probe: () => ground() + target(100, 46, 16) + streaks([[4, 44, 26, 44], [6, 58, 26, 58]], 0.45) + sword(18, 54, -4, 64, { w: 2.6, guard: 9 }) + spark(100, 46, 5),
  turningStaff: () => ground() + staff(4, 74, -22, 104, '#ffe8c0') + fade(0.7, ward(94, 48, 24, '#ffeec8')) + stars(106, 26, 10),
  harvest: () => ground() + trail(4, 62, 67, -4, 130, 62, 0.6) + fade(0.6, runes(67, 44, 30, '#e0d0ff')) + sickle(26, 84, -34, 1) + drops([[24, 74, 4], [67, 80, 4], [110, 74, 4]]),
  drinkDeep: () => beast(104, 80, 0.75) + thread(92, 56, 40, 64, '#ff9a8a', 10) + heart(28, 62, 0.9) + dagger(30, 26, 20, 36),
  letBlood: () => dagger(16, 22, 38, 44) + drops([[66, 56, 6], [80, 70, 5], [58, 78, 4]]) + runes(98, 40, 18, '#f0e4ff', 0.8) + spark(98, 40, 5),
  stillWord: () => ward(67, 50, 40, WARD, 0.55) + runes(67, 50, 28, '#e6dcff', 0.75) + circle(67, 50, 7, '#fffaf0') + circle(67, 50, 14, '#fffaf0', ' opacity="0.25"'),
  stillingSign: () => runes(54, 52, 26, '#e6dcff', 0.7) + moon(54, 52, 12) + zees(84, 42, 0.9),
  volley: () => streaks([[0, 22, 20, 26], [0, 48, 20, 50], [0, 72, 20, 70]], 0.45) + spear(6, 26, 6, 56, 0.75) + spear(10, 50, 1, 60, 0.75) + spear(4, 72, -4, 56, 0.75) + spark(120, 34, 5) + spark(124, 52, 5) + spark(118, 66, 5),

  // ---- techniques of the body
  rend: () => ground() + cuts(74, 46, 1.2) + sword(16, 86, -50, 50) + drops([[96, 78, 4], [86, 86, 3], [104, 66, 3]]),
  feint: () => ground() + fade(0.35, sword(30, 74, -30, 72)) + sword(30, 74, -58, 66) + turnArrow(96, 50, 14) + stars(96, 28, 12),
  findGap: () => ground() + target(96, 46, 20) + sword(10, 62, -8, 68) + spark(96, 46, 5),
  flick: () => ground() + trail(30, 30, 66, 18, 98, 40, 0.8) + dagger(46, 68, -40, 42) + spark(90, 36, 5),
  steadyBreath: () => ground() + shield(46, 56, 26) + breath(66, 34, 0.9) + cards(104, 70, 1),
  riposte: () => ground() + shield(38, 56, 26) + sword(46, 74, -32, 72) + turnArrow(100, 54, 13) + spark(104, 32, 6),
  shieldBash: () => ground() + streaks([[2, 34, 26, 34], [0, 54, 24, 54], [2, 74, 26, 74]], 0.5) + shield(56, 54, 30) + burst(92, 54, 22) + spark(92, 54, 8),
  flurry: () => ground() + trail(10, 16, 60, 4, 110, 26, 0.8) + trail(10, 42, 62, 30, 116, 52, 0.8) + trail(12, 70, 64, 58, 118, 80, 0.8) + spark(110, 26, 5) + spark(116, 52, 5) + spark(118, 78, 5),
  hamstring: () => ground() + beast(96, 74, 0.95) + trail(30, 70, 72, 96, 106, 84, 0.9) + sword(24, 60, 18, 56) + stars(78, 40, 14),
  bulwark: () => ground(94, 0.4) + fade(0.55, shield(34, 52, 26)) + towerShield(76, 50, 1.3) + spark(52, 34, 5),
  lowGuard: () => ground() + shield(38, 50, 22) + sword(20, 76, -4, 78) + beast(106, 70, 0.7, 10) + stars(104, 42, 10),
  surge: () => orbs(67, 52, 2, 13) + bolt(30, 10, 46, 40) + bolt(104, 10, 88, 40) + streaks([[20, 86, 20, 70], [114, 86, 114, 70], [67, 96, 67, 80]], 0.6, 2.4, GOLD[0]),
  twistBlade: () => ground() + swirl(84, 48, 22, '#ffd8c8') + sword(18, 72, -20, 76) + drops([[98, 76, 4], [110, 68, 3]]),
  finisher: () => ground(94, 0.45) + trail(40, 4, 82, 8, 74, 80, 0.9) + sword(67, 6, 90, 74, { w: 5, guard: 15, grip: 16 }) + burst(67, 86, 28) + crack([[40, 92], [56, 86], [67, 92], [80, 86], [96, 92]]),
  reapingArc: () => ground() + trail(4, 72, 67, -6, 130, 72) + sword(100, 64, -46, 46) + drops([[20, 74, 4], [67, 30, 4], [114, 74, 4], [40, 50, 3], [96, 50, 3]]),
  crossCut: () => ground() + trail(14, 12, 74, 30, 120, 88, 0.85) + trail(14, 88, 70, 64, 120, 12, 0.85) + spark(67, 50, 10),
  guardBreak: () => ground() + shield(80, 50, 30) + crack([[64, 26], [74, 40], [70, 52], [84, 62], [80, 78]]) + sword(10, 70, -16, 52) + burst(66, 50, 16),
  pressTheGap: () => ground() + target(94, 48, 22, '#ffb8a0') + streaks([[4, 40, 30, 40], [4, 58, 30, 58]], 0.5) + sword(26, 50, 0, 66) + spark(94, 48, 8),
  warCry: () => ground() + wanderer(42, 1, false, 0.8) + rings(60, 42, 4, '#ffe2a0') + circle(42, 40, 30, GOLD[0], ' opacity="0.12"'),
  catchBreath: () => ground() + breath(14, 40, 1.1) + orbs(100, 50, 2, 10) + hourglass(100, 80, 0.5),
  bideTime: () => ground() + hourglass(40, 54, 1.2) + shield(88, 44, 18) + cards(98, 76, 2, 0.8),
  bindWounds: () => ground() + bandage(40, 54, 1.1) + drops([[30, 24, 4]]) + fade(0.85, shield(104, 44, 16)),
  slip: () => ground(92, 0.22) + wanderer(44, 0.3, true) + streaks([[52, 40, 82, 40], [50, 60, 86, 60]], 0.4, 1.6, '#c8c2ee') + wanderer(98) + cards(24, 30, 1, 0.8),
  trip: () => ground() + beast(82, 66, 1, -24) + stars(84, 30, 14) + target(48, 82, 9, '#ffd2b8') + streaks([[8, 84, 34, 84]], 0.6),
  harry: () => ground() + trail(24, 20, 70, 10, 104, 44, 0.8) + dagger(40, 70, -40, 44) + cards(106, 70, 1),
  pressOn: () => ground() + sword(8, 56, -10, 74) + chevrons(96, 50, 3) + spark(86, 44, 5),
  momentum: () => ground() + dagger(22, 66, -14, 44) + turnArrow(88, 50, 14, '#ffe2a0') + orbs(88, 50, 1, 6),
  entrench: () => ground(94, 0.4) + fade(0.4, shield(48, 52, 28)) + shield(84, 52, 30) + stone(24, 86, 0.6) + stone(112, 88, 0.55),
  plantFeet: () => ground(94, 0.4) + boots(60, 76, 1.2) + crack([[20, 92], [36, 88], [48, 93]]) + crack([[82, 93], [96, 88], [112, 92]]) + fade(0.8, ward(100, 30, 14, '#b9d6ef')),
  openVein: () => dagger(14, 30, 30, 46) + drops([[78, 52, 7], [96, 66, 5], [64, 76, 5], [88, 84, 4]]),
  rupture: () => burst(67, 50, 34, '#ffb0a0') + drops([[67, 50, 8], [38, 30, 4], [98, 28, 4], [34, 72, 4], [102, 74, 4], [67, 88, 3]]),
  overhead: () => ground(94, 0.4) + trail(14, 54, 30, -6, 96, 10, 0.85) + sword(56, 80, -70, 72, { w: 4.4, guard: 14 }) + burst(80, 90, 16),
  scatter: () => ground() + trail(2, 70, 67, -8, 132, 70) + stars(20, 52, 9, 2) + stars(67, 18, 11, 3) + stars(114, 52, 9, 2),
  grit: () => heart(40, 48, 1.4) + line([[64, 50], [80, 50]], '#fff', 3) + poly([[80, 44], [88, 50], [80, 56]], '#fff') + orbs(108, 50, 2, 8),
  setTheEdge: () => ground() + sword(14, 64, -6, 104) + stone(70, 46, 0.7) + spark(60, 60, 5) + spark(84, 58, 4) + spark(74, 64, 3),
  readTheBeast: () => beast(84, 82, 0.9) + eye(48, 30, 1.1) + cards(16, 72, 2, 0.8),
  pinDown: () => ground() + beast(70, 76, 1.05) + stake(104, 92, 0.8) + chain(72, 66, 104, 70, 5) + stars(56, 36, 14),
  longReach: () => ground() + streaks([[0, 44, 30, 44], [0, 56, 26, 56]], 0.5) + sword(18, 50, -2, 104, { w: 3.4 }) + spark(126, 46, 6),
  flowingCut: () => ground() + `<path d="M8 70C34 10 64 90 96 30S126 20 130 14" fill="none" stroke="#ffe8c8" stroke-width="7" opacity="0.3" stroke-linecap="round"/><path d="M8 70C34 10 64 90 96 30S126 20 130 14" fill="none" stroke="#fff4e0" stroke-width="2" stroke-linecap="round"/>` + sword(22, 82, -54, 46) + cards(112, 76, 1, 0.8),
  stepBack: () => ground(92, 0.22) + wanderer(96, 0.3, true) + streaks([[64, 40, 88, 40], [62, 60, 90, 60]], 0.4, 1.6, '#c8c2ee') + wanderer(52) + fade(0.8, sword(70, 70, -24, 46)),
  killingRhythm: () => ground() + trail(10, 14, 70, 28, 122, 86, 0.9) + trail(10, 86, 70, 62, 122, 14, 0.9) + chevrons(18, 50, 2, GOLD[0]) + spark(67, 50, 11) + spark(110, 22, 5) + spark(110, 78, 5),
  breakTheLine: () => ground() + [26, 67, 108].map((x) => shield(x, 58, 17)).join('') + crack([[16, 46], [28, 58], [22, 70]]) + crack([[58, 46], [70, 58], [62, 70]]) + crack([[100, 46], [112, 58], [104, 70]]) + trail(0, 40, 67, 14, 134, 40, 0.8),
  bloodFrenzy: () => circle(67, 50, 44, BLOOD[0], ' opacity="0.2"') + sword(36, 88, -62, 74) + drops([[96, 30, 5], [104, 50, 4], [28, 34, 4], [20, 56, 3]]) + rings(96, 70, 2, '#ffd0c0'),
  standLikeStone: () => ground(94, 0.4) + ward(67, 50, 42, WARD, 0.8) + stone(67, 64, 1.5) + shield(67, 36, 14),
  thousandCuts: () => ground() + [[6, 14, 120, 34], [4, 36, 124, 30], [8, 58, 126, 50], [6, 80, 120, 64], [20, 92, 126, 84]].map(([a, b, c, d]) => trail(a, b, (a + c) / 2, Math.min(b, d) - 14, c, d, 0.7)).join('') + spark(120, 34, 4) + spark(124, 30, 4) + spark(126, 50, 4) + spark(120, 64, 4) + spark(126, 84, 4),
  secondWind: () => ground() + circle(50, 50, 40, GOLD[0], ' opacity="0.12"') + wanderer(44, 1, false, 0.8) + breath(62, 30, 0.9, '#fff4c8') + orbs(104, 72, 2, 7) + leaf(110, 36, 0.6) + cards(78, 80, 2, 0.6),
  lastStand: () => ground(94, 0.4) + wanderer(46, 1, false, 0.75) + ward(86, 50, 40, '#ffe2a0', 0.7) + towerShield(86, 54, 1.1),
  deepBreath: () => ground() + wanderer(42, 1, false, 0.8) + breath(60, 30, 0.95) + leaf(104, 62, 0.8) + plus(92, 30, 5) + cards(112, 30, 1, 0.7),
  bleedOut: () => ground() + sword(14, 80, -36, 72) + burst(88, 40, 30, '#ffb0a0') + drops([[88, 40, 8], [110, 22, 4], [112, 58, 4], [70, 66, 4], [104, 78, 3]]),

  // ---- the wardens' craft
  cinder: () => staff(8, 88, -44, 50) + streaks([[54, 52, 80, 40], [56, 62, 82, 52]], 0.4, 2, FIRE[1]) + flame(98, 40, 1.1) + spark(110, 22, 4),
  stoneSign: () => ground(94, 0.35) + ward(67, 48, 40, WARD) + stone(67, 56, 1.2, '#e8dcff'),
  watchSign: () => runes(67, 50, 34, '#f0e4ff') + eye(67, 50, 1.2, '#9a6ad0'),
  pullTheThread: () => runes(30, 40, 18) + thread(42, 46, 116, 60, '#f3e6ff', 12) + cards(112, 30, 1, 0.8) + spark(116, 60, 5),
  stillMind: () => runes(67, 50, 34, '#fff0c0', 0.8) + runes(67, 50, 20, '#fff0c0') + circle(67, 50, 8, '#fff6d8') + circle(67, 50, 16, '#fff6d8', ' opacity="0.25"'),
  hush: () => ward(67, 52, 34, WARD, 0.85) + shield(67, 52, 15) + line([[18, 20], [116, 84]], '#f0e4ff', 2.2, ' opacity="0.55"'),
  sparkShower: () => [[20, 20], [44, 40], [68, 16], [92, 44], [116, 22], [30, 64], [80, 70], [108, 66]].map(([x, y], i) => streaks([[x - 6, y - 14, x, y]], 0.5, 1.6, '#f3e6ff') + spark(x, y, i % 2 ? 4 : 6)).join(''),
  firstVerse: () => runes(52, 54, 26, '#f0e4ff', 0.7) + moon(52, 54, 14) + zees(80, 40, 1),
  hollowLight: () => ground(94, 0.3) + beam(67, 82, 26) + circle(67, 82, 10, '#fffdf2'),
  kindle: () => ground(94, 0.3) + flame(67, 54, 1.9) + spark(98, 24, 4) + spark(38, 30, 3),
  flare: () => burst(67, 50, 40, '#ffd890') + flame(67, 52, 1.3) + [0, 1, 2, 3, 4, 5].map((i) => { const a = i * 1.05; return spark(67 + Math.cos(a) * 40, 50 + Math.sin(a) * 30, 3.5); }).join(''),
  siphon: () => beast(104, 78, 0.8) + thread(92, 54, 34, 44, '#ff9a8a', 10) + heart(26, 44, 1),
  cairn: () => ground(94, 0.4) + ward(67, 50, 44, WARD, 0.75) + stone(67, 80, 1.3) + stone(64, 56, 1) + stone(70, 36, 0.7, '#e8dcff'),
  songOfEdges: () => runes(67, 50, 36, '#fff0c0', 0.75) + sword(30, 82, -48, 72) + rings(94, 50, 2, '#f0e4ff'),
  threadOfSparks: () => runes(18, 50, 12) + thread(28, 50, 124, 46, '#f3e6ff', 14) + spark(60, 40, 6) + spark(88, 56, 6) + spark(116, 44, 6),
  unravel: () => runes(80, 50, 30, '#f0e4ff', 0.7) + shield(80, 50, 20) + crack([[66, 34], [78, 46], [72, 56], [88, 66]]) + thread(16, 20, 64, 40, '#f3e6ff', 10) + thread(14, 80, 64, 60, '#f3e6ff', -10),
  foresee: () => eye(46, 44, 1.3, '#9a6ad0') + runes(46, 44, 30, '#f0e4ff', 0.6) + cards(102, 66, 2, 0.8) + orbs(104, 26, 1, 7),
  searingBrand: () => runes(67, 54, 34, '#ffd8a0', 0.75) + flame(67, 54, 1.4) + spark(67, 20, 6),
  resound: () => runes(30, 50, 16, '#f0e4ff') + rings(42, 50, 4, '#f0e4ff') + spark(30, 50, 6),
  echo: () => rings(20, 50, 3, '#f0e4ff') + fade(0.45, rings(64, 50, 3, '#f0e4ff')) + spark(20, 50, 6) + chevrons(104, 50, 2, '#f0e4ff'),
  wildfire: () => ground(94, 0.3) + [[22, 66, 0.8], [52, 56, 1.1], [84, 60, 1], [112, 68, 0.8]].map(([x, y, s]) => flame(x, y, s)).join('') + spark(38, 20, 4) + spark(100, 24, 4),
  longSleep: () => moon(44, 50, 22) + zees(74, 46, 1.4) + stars(44, 18, 14, 3),
  hollowOut: () => beam(80, 70, 22) + eye(80, 70, 0.8, '#9a6ad0') + heart(24, 40, 0.8) + thread(70, 64, 34, 44, '#ff9a8a', 8),
  stormOfThreads: () => [[4, 16, 130, 30, 10], [0, 40, 134, 52, -12], [4, 64, 130, 74, 10], [10, 88, 124, 90, -8]].map(([a, b, c, d, w]) => thread(a, b, c, d, '#f3e6ff', w)).join('') + spark(40, 28, 5) + spark(96, 46, 6) + spark(60, 72, 5) + spark(112, 82, 4) + spark(20, 50, 4),
  listen: () => rings(67, 50, 3, '#f0e4ff', -1) + rings(67, 50, 3, '#f0e4ff', 1) + circle(67, 50, 9, '#fff6d8') + circle(67, 50, 18, '#fff6d8', ' opacity="0.22"'),
  bloodPrice: () => heart(34, 54, 1.2) + thread(48, 50, 100, 40, '#ff9a8a', 10) + burst(104, 40, 26, '#f3e6ff') + spark(104, 40, 8),
  theVow: () => ward(67, 50, 42, '#ffe2a0', 0.8) + runes(67, 50, 28, '#f0e4ff', 0.8) + sword(67, 86, -90, 66) + spark(67, 20, 6),
  emberStorm: () => swirl(67, 50, 40, FIRE[1]) + flame(67, 54, 1.2) + [[24, 30], [110, 34], [36, 78], [102, 76], [67, 12]].map(([x, y]) => circle(x, y, 2.6, FIRE[1]) + circle(x, y, 5, FIRE[1], ' opacity="0.3"')).join(''),
  unmaking: () => beam(67, 60, 30) + runes(67, 60, 30, '#f0e4ff', 0.6) + crack([[40, 20], [56, 40], [50, 56], [72, 66], [66, 84], [92, 96]]) + burst(67, 60, 26, '#fff'),

  // ---- the pouch's charged cards
  herbalSurge: () => ground() + flask(46, 54, '#74b04e', 1.1) + leaf(92, 40, 0.9) + fade(0.85, shield(104, 72, 12)) + plus(82, 70, 5),
  smokeBomb: () => ground(92, 0.2) + smoke(60, 54, 1.4) + wanderer(108, 0.45, true) + streaks([[86, 40, 102, 40], [84, 60, 104, 60]], 0.4, 1.6, '#c8c2ee'),
  piercingThrust: () => ground() + shield(80, 50, 24) + crack([[68, 34], [80, 50], [72, 66]]) + spear(2, 52, -2, 98) + burst(80, 50, 14),
  whirlwind: () => ground() + swirl(67, 50, 44, '#fff') + swirl(67, 50, 30, '#ffe8c8') + sword(67, 50, -20, 50) + spark(112, 36, 5) + spark(22, 64, 5),
  fireFlask: () => ground() + flask(34, 40, FIRE[2], 0.9) + streaks([[52, 40, 76, 44]], 0.5, 2, FIRE[1]) + burst(98, 62, 26, '#ffd890') + flame(98, 62, 1),
  bandage: () => ground() + bandage(36, 48, 1.3) + leaf(102, 64, 0.8) + plus(96, 26, 7),
  throwingAxe: () => ground() + `<path d="M14 70A54 40 0 0 1 104 30" fill="none" stroke="#fff" stroke-width="2" stroke-dasharray="4 5" opacity="0.6"/>` + hatchet(76, 54, -110, 0.8) + spark(112, 26, 5),
  wardStone: () => ground(94, 0.35) + ward(67, 48, 40, WARD) + stone(67, 52, 1.3, '#e8dcff'),
  keenOil: () => ground() + sword(10, 70, -16, 104) + drops([[84, 26, 6], [100, 40, 4]]).replace(/#b52d2a/g, GOLD[1]).replace(/#e2584e/g, GOLD[0]) + spark(108, 44, 6),
  lampOil: () => ground() + flask(36, 46, '#c9a95c', 1) + flame(94, 56, 1.4) + streaks([[56, 50, 74, 54]], 0.5, 2, FIRE[1]),
  sleepDust: () => [[30, 40], [48, 24], [60, 52], [76, 34], [40, 70], [88, 60]].map(([x, y], i) => spark(x, y, i % 2 ? 3 : 4.5)).join('') + moon(104, 40, 14) + zees(96, 76, 0.8),
  thunderstone: () => ground(94, 0.35) + stone(67, 72, 1.2, '#fff2b0') + bolt(30, 0, 48, 50) + bolt(104, 0, 88, 50) + burst(67, 60, 26, '#fff2b0'),
  // ---- Kindled techniques: drawn with their base card's scene (the card's frame marks it lit).
  kindledRend: () => SCENES.rend(),
  kindledBulwark: () => SCENES.bulwark(),
  kindledCinder: () => SCENES.cinder(),
};

/** The drawn scene of card `id` (SVG markup in a 134 × 100 box), or null if it has none. */
export function cardScene(id) {
  const draw = SCENES[id];
  return draw ? draw() : null;
}

/** The ids of every card with a drawn scene. */
export const DRAWN_CARD_IDS = Object.freeze(Object.keys(SCENES));

/**
 * Illustrated raster card art (`assets/cards/<file>`), generated in Everwake's
 * faceted low-poly style (docs/CARD_ART_STYLE.md). Cards listed here render as
 * full-bleed images; all other cards fall back to their procedural SVG scene.
 */
export const CARD_ART_IMAGES = Object.freeze({
  ashbolt: 'ashbolt.webp',
  attune: 'attune.webp',
  bandage: 'bandage.webp',
  bash: 'bash.webp',
  bideTime: 'bideTime.webp',
  bindWounds: 'bindWounds.webp',
  bleedOut: 'bleedOut.webp',
  bloodFrenzy: 'bloodFrenzy.webp',
  bloodPrice: 'bloodPrice.webp',
  brace: 'brace.webp',
  brand: 'brand.webp',
  breakTheLine: 'breakTheLine.webp',
  bulwark: 'bulwark.webp',
  cairn: 'cairn.webp',
  catchBreath: 'catchBreath.webp',
  cinder: 'cinder.webp',
  cleave: 'cleave.webp',
  crossCut: 'crossCut.webp',
  deepBreath: 'deepBreath.webp',
  dodge: 'dodge.webp',
  doubleCut: 'doubleCut.webp',
  douse: 'douse.webp',
  drinkDeep: 'drinkDeep.webp',
  echo: 'echo.webp',
  emberStorm: 'emberStorm.webp',
  entrench: 'entrench.webp',
  feint: 'feint.webp',
  fell: 'fell.webp',
  findGap: 'findGap.webp',
  finisher: 'finisher.webp',
  fireFlask: 'fireFlask.webp',
  firstVerse: 'firstVerse.webp',
  flare: 'flare.webp',
  flick: 'flick.webp',
  flowingCut: 'flowingCut.webp',
  flurry: 'flurry.webp',
  foresee: 'foresee.webp',
  grit: 'grit.webp',
  guardBreak: 'guardBreak.webp',
  hack: 'hack.webp',
  hamstring: 'hamstring.webp',
  harry: 'harry.webp',
  harvest: 'harvest.webp',
  herbalSurge: 'herbalSurge.webp',
  holdFast: 'holdFast.webp',
  hollowLight: 'hollowLight.webp',
  hollowOut: 'hollowOut.webp',
  hush: 'hush.webp',
  keenOil: 'keenOil.webp',
  killingRhythm: 'killingRhythm.webp',
  kindle: 'kindle.webp',
  kindledBulwark: 'kindledBulwark.webp',
  kindledCinder: 'kindledCinder.webp',
  kindledRend: 'kindledRend.webp',
  lampOil: 'lampOil.webp',
  lastStand: 'lastStand.webp',
  letBlood: 'letBlood.webp',
  listen: 'listen.webp',
  longReach: 'longReach.webp',
  longSleep: 'longSleep.webp',
  lowGuard: 'lowGuard.webp',
  lunge: 'lunge.webp',
  momentum: 'momentum.webp',
  openVein: 'openVein.webp',
  overhead: 'overhead.webp',
  piercingThrust: 'piercingThrust.webp',
  pinDown: 'pinDown.webp',
  plantFeet: 'plantFeet.webp',
  pressOn: 'pressOn.webp',
  pressTheGap: 'pressTheGap.webp',
  probe: 'probe.webp',
  pullTheThread: 'pullTheThread.webp',
  readTheBeast: 'readTheBeast.webp',
  reapingArc: 'reapingArc.webp',
  rend: 'rend.webp',
  resound: 'resound.webp',
  ringBell: 'ringBell.webp',
  riposte: 'riposte.webp',
  rupture: 'rupture.webp',
  scatter: 'scatter.webp',
  searingBrand: 'searingBrand.webp',
  secondWind: 'secondWind.webp',
  setSpear: 'setSpear.webp',
  setTheEdge: 'setTheEdge.webp',
  shieldBash: 'shieldBash.webp',
  siphon: 'siphon.webp',
  slash: 'slash.webp',
  sleepDust: 'sleepDust.webp',
  slip: 'slip.webp',
  smokeBomb: 'smokeBomb.webp',
  songOfEdges: 'songOfEdges.webp',
  spark: 'spark.webp',
  sparkShower: 'sparkShower.webp',
  stab: 'stab.webp',
  standLikeStone: 'standLikeStone.webp',
  steadyBreath: 'steadyBreath.webp',
  stepBack: 'stepBack.webp',
  stillMind: 'stillMind.webp',
  stillWord: 'stillWord.webp',
  stillingSign: 'stillingSign.webp',
  stoneSign: 'stoneSign.webp',
  stormOfThreads: 'stormOfThreads.webp',
  surge: 'surge.webp',
  theVow: 'theVow.webp',
  thousandCuts: 'thousandCuts.webp',
  threadOfSparks: 'threadOfSparks.webp',
  throughGap: 'throughGap.webp',
  throwingAxe: 'throwingAxe.webp',
  thrust: 'thrust.webp',
  thunderstone: 'thunderstone.webp',
  trip: 'trip.webp',
  turningStaff: 'turningStaff.webp',
  twistBlade: 'twistBlade.webp',
  unmaking: 'unmaking.webp',
  unravel: 'unravel.webp',
  veil: 'veil.webp',
  volley: 'volley.webp',
  warCry: 'warCry.webp',
  wardStone: 'wardStone.webp',
  watchSign: 'watchSign.webp',
  whirlwind: 'whirlwind.webp',
  wildfire: 'wildfire.webp',
});

/**
 * Illustrated wide-screen art for weapons that share another weapon's skill card
 * (kept separate from CARD_ART_IMAGES so generate-cards.mjs --sync-manifest preserves it).
 */
export const WEAPON_ART_IMAGES = Object.freeze({
  emberblade: 'emberblade.webp',
});

/** Resolved URL for card or weapon `id`'s illustrated raster art, or null to fall back to SVG. */
export function cardImage(id) {
  const file = CARD_ART_IMAGES[id] ?? WEAPON_ART_IMAGES[id];
  return file ? new URL(`../../assets/cards/${file}`, import.meta.url).href : null;
}

/** The gradients the scenes share (`#ca-glow`, `#ca-trail`, `#ca-dark`), put in the page once. */
export function ensureCardArtDefs(doc = globalThis.document) {
  if (!doc || doc.getElementById('card-art-defs')) return;
  const holder = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
  holder.id = 'card-art-defs';
  holder.setAttribute('aria-hidden', 'true');
  // Not display: none: a gradient in a hidden SVG is not drawn where it is used.
  holder.setAttribute('style', 'position:absolute;width:0;height:0;overflow:hidden');
  holder.innerHTML = `<defs>
    <radialGradient id="ca-glow" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#fff6d8" stop-opacity="0.95"/><stop offset="1" stop-color="#fff6d8" stop-opacity="0"/></radialGradient>
    <linearGradient id="ca-dark" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.92"/></linearGradient>
    <linearGradient id="ca-trail" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffe8c8" stop-opacity="0"/><stop offset="0.65" stop-color="#ffe8c8" stop-opacity="0.55"/><stop offset="1" stop-color="#fff4e0" stop-opacity="0.9"/></linearGradient>
  </defs>`;
  doc.body.append(holder);
}
