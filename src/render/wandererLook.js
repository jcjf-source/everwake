/**
 * How the wanderer looks (data/wanderer.js): the cloak and lantern chosen,
 * for every picture of them: the 2D figure (entityArt.js), the 3D model
 * (figureModels.js, glFigures.js) and the picker's portrait.
 *
 * The look is set from the game (main.js calls `setWandererLook` with
 * `game.progress.wanderer` whenever it may have changed), so the renderers,
 * which draw the player from many places, need not be handed it each frame.
 */
import { CLOAK_BY_ID, LANTERN_BY_ID, DEFAULT_WANDERER } from '../data/wanderer.js';

let current = { cloak: DEFAULT_WANDERER.cloak, lantern: DEFAULT_WANDERER.lantern };

/** Draw the wanderer from now on in `w.cloak` and `w.lantern` (unknown ids keep the default). */
export function setWandererLook(w) {
  current = {
    cloak: Object.hasOwn(CLOAK_BY_ID, w?.cloak) ? w.cloak : DEFAULT_WANDERER.cloak,
    lantern: Object.hasOwn(LANTERN_BY_ID, w?.lantern) ? w.lantern : DEFAULT_WANDERER.lantern,
  };
}

/**
 * The colours of look `w` (the current one by default): `cloak` and `lantern`
 * as [r, g, b], `light` the lantern's light (0xRRGGBB), and `model`, the key
 * of its 3D model (figureModels.js buildModel).
 */
export function wandererColours(w = current) {
  const cloak = CLOAK_BY_ID[w.cloak] ?? CLOAK_BY_ID[DEFAULT_WANDERER.cloak];
  const lantern = LANTERN_BY_ID[w.lantern] ?? LANTERN_BY_ID[DEFAULT_WANDERER.lantern];
  return { cloak: cloak.rgb, lantern: lantern.rgb, light: lantern.light, model: `player:${cloak.id}:${lantern.id}` };
}

/** `rgb(…)` / `rgba(…)` for a canvas. */
export const css = ([r, g, b], a = 1) => (a === 1 ? `rgb(${r},${g},${b})` : `rgba(${r},${g},${b},${a})`);
