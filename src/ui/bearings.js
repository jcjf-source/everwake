/**
 * Where things are, in words: a compass bearing and a count of hexes, in
 * place of raw coordinates ("14 hexes north-east of the sanctuary"), and the
 * marks that point the Map dialog at the landmarks that give a map its
 * bearings (the sanctuary, the pass, attuned waystones). Pure.
 *
 * North is up the screen: hexes are pointy-topped, a row down is `r + 1`,
 * and a hex's centre is at (√3·(q + r/2), 1.5·r) in hex sizes (world/hex.js).
 */
import { hexDistance } from '../world/hex.js';

const SQ3 = Math.sqrt(3);

/** The eight points of the compass, clockwise from north. */
export const COMPASS = Object.freeze(['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west']);

/**
 * The compass point from `from` towards `to`, or null when they are the same hex.
 * @param {{ q: number, r: number }} from
 * @param {{ q: number, r: number }} to
 * @returns {string | null}
 */
export function bearingOf(from, to) {
  const dx = SQ3 * ((to.q - from.q) + (to.r - from.r) / 2);
  const dy = 1.5 * (to.r - from.r);
  if (dx === 0 && dy === 0) return null;
  // Clockwise from north, in eighths of a turn.
  const turn = Math.atan2(dx, -dy) / (Math.PI / 4);
  return COMPASS[((Math.round(turn) % 8) + 8) % 8];
}

const hexes = (n) => `${n} ${n === 1 ? 'hex' : 'hexes'}`;

/** "14 hexes north-east of the sanctuary", or "at the sanctuary": where `at` is, told from `place` (named `name`). */
export function whereFrom(at, place, name) {
  const d = hexDistance(at, place);
  return d === 0 ? `at ${name}` : `${hexes(d)} ${bearingOf(place, at)} of ${name}`;
}

/** "96 hexes to the north-east", or "here": the way from `at` to `place`. */
export function wayTo(at, place) {
  const d = hexDistance(at, place);
  return d === 0 ? 'here' : `${hexes(d)} to the ${bearingOf(at, place)}`;
}

/**
 * The Map dialog's summary: how much is mapped, where you are from the
 * sanctuary and in which tier, and the way to the pass.
 * @param {{
 *   known: number, total: number, position: { q: number, r: number }, sanctuary: { q: number, r: number },
 *   tier?: string | null, country?: string | null, pass?: { q: number, r: number } | null, passOpen?: boolean,
 * }} m
 */
export function mapSummary({ known, total, position, sanctuary, tier = null, country = null, pass = null, passOpen = false }) {
  const share = total > 0 ? (known / total) * 100 : 0;
  const mapped = `${share > 0 && share < 1 ? 'Under 1' : Math.floor(share)}% of the land mapped`;
  const here = `You are ${whereFrom(position, sanctuary, 'the sanctuary')}${hexDistance(position, sanctuary) > 0 && (country || tier) ? `, in ${country ? country.replace(/^The /, 'the ') : ''}${country && tier ? ` (${tier})` : tier ? `the ${tier}` : ''}` : ''}`;
  const parts = [mapped, here];
  if (pass) parts.push(`The pass ${passOpen ? 'stands open' : 'is'} ${wayTo(position, pass)}`);
  return parts.join(' · ');
}

/**
 * Where each country's name goes on the Map: the mapped hex nearest the middle of what is mapped of it.
 * @param {ReadonlyArray<{ q: number, r: number }>} known the mapped hexes
 * @param {(h: { q: number, r: number }) => string | null} countryAt
 * @param {(id: string) => boolean} isNamed the countries whose names the wanderer knows
 * @returns {Array<{ id: string, at: { q: number, r: number }, hexes: number }>}
 */
export function countryNames(known, countryAt, isNamed) {
  const by = new Map();
  for (const h of known) {
    const id = countryAt(h);
    if (!id || !isNamed(id)) continue;
    if (!by.has(id)) by.set(id, []);
    by.get(id).push(h);
  }
  return [...by].map(([id, list]) => {
    const q = list.reduce((n, h) => n + h.q, 0) / list.length;
    const r = list.reduce((n, h) => n + h.r, 0) / list.length;
    const off = (h) => (h.q - q) ** 2 + (h.r - r) ** 2 + (h.q - q) * (h.r - r);
    const at = list.reduce((best, h) => (off(h) < off(best) ? h : best));
    return { id, at: { q: at.q, r: at.r }, hexes: list.length };
  });
}

/**
 * Where each landmark goes on a map drawn with `toScreen`: on its hex when
 * that is inside the picture, else at the picture's edge on the line from
 * the middle towards it, with the way it lies (`angle`, radians, 0 = east,
 * clockwise on screen) so an arrow can be drawn. Marks keep the order given.
 * @param {Array<{ at: { q: number, r: number }, label: string, kind?: string }>} landmarks
 * @param {(h: { q: number, r: number }) => { x: number, y: number }} toScreen
 * @param {number} width
 * @param {number} height
 * @param {{ inset?: number, from?: { q: number, r: number } | null }} [opts]
 *   `inset`: how far inside the edge an off-picture mark sits; `from`: the hex distances are counted from (the player).
 * @returns {Array<{ x: number, y: number, inside: boolean, angle: number, label: string, kind: string, distance: number | null }>}
 */
export function landmarkMarks(landmarks, toScreen, width, height, { inset = 18, from = null } = {}) {
  const cx = width / 2;
  const cy = height / 2;
  return landmarks.map((l) => {
    const p = toScreen(l.at);
    const inside = p.x >= inset && p.x <= width - inset && p.y >= inset && p.y <= height - inset;
    const dx = p.x - cx;
    const dy = p.y - cy;
    const angle = Math.atan2(dy, dx);
    const base = { label: l.label, kind: l.kind ?? 'place', distance: from ? hexDistance(from, l.at) : null, angle };
    if (inside) return { ...base, x: p.x, y: p.y, inside: true };
    // Shrink the line from the middle until it fits the inset box.
    const kx = dx === 0 ? Infinity : (width / 2 - inset) / Math.abs(dx);
    const ky = dy === 0 ? Infinity : (height / 2 - inset) / Math.abs(dy);
    const k = Math.min(kx, ky);
    return { ...base, x: cx + dx * k, y: cy + dy * k, inside: false };
  });
}
