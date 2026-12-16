/**
 * The colours of the stone a ruin is built of inside: what each set's walls, posts, sills, piers and standing
 * pieces are tinted with, so the walls stand apart from the floor and one ruin from another.
 * render/interiorRuins.js dresses the building with it. A look only. Pure; unit tested.
 */

/** Each set's own look for the pieces built for inside (figureModels.js): multiplied into their colours. */
export const SET_TINT = Object.freeze({ ashlar: Object.freeze([0.98, 0.97, 0.86]), cloister: Object.freeze([1.08, 1.07, 1.04]) });
