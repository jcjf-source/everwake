/**
 * The floors of a ruin, room by room: which kind of room each hex of floor lies in, and how that room's floor
 * is coloured and laid, so a crypt, a chapel, a store and the court between them are not one grey.
 * render/glTerrain.js paves with it. A look only: nothing here reads or makes a rule. Pure; unit tested.
 */

/** The kinds of room a floor can lie in. */
export const FLOOR_ROOMS = Object.freeze(['court', 'passage', 'crypt', 'store', 'camp', 'chapel', 'guardroom']);
