/**
 * Models carved in code, in place of older and plainer ones: what a ruin's rooms and a cave hold: altars, pews, tombs, stores, braziers.
 *
 * `carvedRooms(kit)` returns `{ key: () => parts }`: for each model key carved here, a builder of its parts, each
 * `[geometry, colour, false, glow]` (the kit's `part(geometry, colour, glow)`), as render/figureModels.js builds
 * its own. A key listed here is drawn from here (figureModels.js CARVED). Units are hex sizes, y up, feet at
 * y = 0; a site shows its front to +z. The same numbers every time: any unevenness is hashed from a seed
 * (render/sculpt.js `odd`, `sway`, `noise`), never Math.random.
 */

/** @param { part: Function, C: Function, ico: Function, box: Function, cyl: Function, cone: Function, octa: Function, torus: Function } kit */
export function carvedRooms(kit) {
  void kit;
  return {};
}
