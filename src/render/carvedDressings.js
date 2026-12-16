/**
 * Models carved in code: what lies on a ruin's floors and hangs on its walls: rugs, runners, banners, weeds, and the like (new keys: nothing older is replaced).
 *
 * `carvedDressings(kit)` returns `{ key: () => parts }`: for each model key carved here, a builder of its parts, each
 * `[geometry, colour, false, glow]` (the kit's `part(geometry, colour, glow)`), as render/figureModels.js builds
 * its own. A key listed here is drawn from here (figureModels.js CARVED). Units are hex sizes, y up, feet at
 * y = 0; front to +z. The same numbers every time: any unevenness is hashed from a seed (render/sculpt.js),
 * never Math.random.
 */

/** @param {{ part: Function, C: Function, ico: Function, box: Function, cyl: Function, cone: Function, octa: Function, torus: Function }} kit */
export function carvedDressings(kit) {
  void kit;
  return {};
}
