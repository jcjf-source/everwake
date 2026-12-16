/**
 * What dresses a ruin's rooms beyond what stands in their bays: things that lie on the floor or hang on the
 * walls (carvedDressings.js builds them), and the colour of each room's own light. render/interiorRuins.js
 * `dress` asks here once for each room and each bay. A look only: nothing here reads or makes a rule.
 * Pure; unit tested.
 */

/**
 * What lies in or hangs round room `room` (interiorRuins.js ruinPlan: `{ id, kind, index, at, hexes, half, heart,
 * bays }`), beyond its bays: `[{ key, x, z, turn, owners, extra }]`. `owners` are the hexes of floor it belongs
 * to (it shows once one is seen, and while one stands); `extra` is spread into its figure (`tint`, `scale`,
 * `sx`, `sy`, `lit`, `bright`, `light: { color, power, reach, y, pulse }`).
 * @param {{ room: object, name: string | null, plan: object, set: string, done: boolean, roll: (n: number, salt: number) => number }} ctx
 *   `name`: the room's kind ('court', or interiorRuins.js ROOM_KINDS' names: crypt, store, camp, chapel, guardroom),
 *   or null for a room not yet told; `done`: its chamber has been opened; `roll`: the site's own dice, 0 to 1.
 */
export function roomDressings(ctx) {
  void ctx;
  return [];
}

/**
 * More for the figure of what stands in a bay (spread over its own `lit` and `bright`): its light, its tint.
 * @param {{ name: string | null, thing: string, done: boolean, set: string, heart: boolean }} ctx `thing`: the model key
 */
export function bayLook(ctx) {
  void ctx;
  return {};
}
