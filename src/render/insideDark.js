/**
 * The dark under ground, for caves and ruins alike: what is not known is not
 * drawn at all. The screen behind the ground is cleared with one near-black
 * (`DARK_INSIDE`), and the ground that is known fades into it on the sides
 * where nothing is known yet, so neither the grid of the unknown nor the rim
 * of the board ever shows. A cave's rock does its own fading (caveRock.js);
 * slabs (a ruin's) take it corner by corner from here. Pure.
 */

/** The dark's colour (sRGB, before tone mapping): what remembered ground is veiled towards, inside, too. */
export const DARK_INSIDE = Object.freeze([7, 10, 13]);

/** Which two neighbours meet a hex at each corner (corner k at 30 + 60k degrees, from +x towards +z). */
const CORNER_SIDES = Object.freeze([[[1, 0], [0, 1]], [[0, 1], [-1, 1]], [[-1, 1], [-1, 0]], [[-1, 0], [0, -1]], [[0, -1], [1, -1]], [[1, -1], [1, 0]]]);

/**
 * How dark each corner of the known hex `h` is, 0 or 1, as two triples: 1
 * where a hex that is not `known` meets it. (Between corner and middle the
 * surface blends, so the fade is soft.)
 */
export function darkCorners(h, known) {
  const at = CORNER_SIDES.map((sides) => (sides.every(([dq, dr]) => known({ q: h.q + dq, r: h.r + dr })) ? 0 : 1));
  return { a: at.slice(0, 3), b: at.slice(3) };
}

/**
 * How deep in the dark something standing at (x, z) is, 0 … 1 (world units of hexWorld, figurePlace.js): by how
 * much of the ground close round it is not `known`. What is built on the ground goes into the dark with it, so a
 * wall at the edge of what has been seen does not hang there lit.
 */
export function darkAt(x, z, known) {
  const r0 = Math.round(z / 1.5);
  const q0 = Math.round(x / Math.sqrt(3) - r0 / 2);
  let all = 0;
  let dark = 0;
  for (let dr = -2; dr <= 2; dr++) {
    for (let dq = -2; dq <= 2; dq++) {
      const h = { q: q0 + dq, r: r0 + dr };
      const w = Math.max(0, 1.3 - Math.hypot(Math.sqrt(3) * (h.q + h.r / 2) - x, 1.5 * h.r - z));
      if (!w) continue;
      all += w;
      if (!known(h)) dark += w;
    }
  }
  const t = Math.min(1, (dark / all) * 2.3);
  return t * t * (3 - 2 * t);
}
