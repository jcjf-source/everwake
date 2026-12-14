/**
 * The fall: what is seen when the player is defeated, before the
 * expedition's end is told (main.js `showFall`, then the sanctuary screen).
 *
 * The game has already moved the player home (systems/combat.js `defeat`);
 * the map goes on drawing them where they fell (the `defeated` event's
 * `at`) while:
 *  - the figure goes down, and its lantern goes out (`fallPose`). The
 *    wanderer's model has a fall of its own (figureModels.js `STANCES.player.fall`,
 *    from Models/wanderer/death.fbx: a stagger, down on its knees, then forward
 *    onto its face), which `t` runs through, and `topple` is how long that takes:
 *    a little quicker than the clip's own 3.9 s. A stand-in with no such poses sags
 *    and topples forward over the same time (in 3D a lean and a squash,
 *    glFigures.js; in 2D a turn and a fade, entityArt.js);
 *  - the camera closes in on them (`fallCamera`), and the edges darken;
 *  - the screen goes dark (css/motion.css `.fall-veil`), and lifts on the
 *    sanctuary and the expedition's report.
 *
 * With reduced motion there is no topple, glide or zoom: the fallen figure
 * is shown, held a moment, and the screen fades.
 * All times in ms; all functions pure.
 */
import { easeIn, easeInOut, easeOut } from './motion.js';

/** The sequence: the topple, the camera's close-in, the hold, the fade to dark (css/motion.css agrees with FADE). */
export const FALL = Object.freeze({ topple: 3200, zoom: 2800, dark: 3900, fade: 700 });
/** With reduced motion: the fallen figure held, then the fade. */
export const FALL_STILL = Object.freeze({ topple: 0, zoom: 0, dark: 900, fade: 400 });

/** How long the whole sequence lasts, to the screen dark. */
export const fallLength = (timing = FALL) => timing.dark + timing.fade;

/** How far through the fall the lantern goes out: as it meets the ground. */
export const LAMP_OUT = 0.8;

/** How far the figure tips over at the end (radians from upright: not quite flat, it lies on its pack). */
export const FALL_ANGLE = 1.35;

/** How much closer the camera comes (times the zoom it had), and the closest it may come in any case. */
export const FALL_ZOOM = 1.8;
export const FALL_ZOOM_AT_LEAST = 1.9;

/**
 * The figure's pose `ms` into the fall: `t` (0…1: how far through it is, which the model's own fall takes),
 * `bright` (fading as the light goes from it) and `lamp` (the lantern still lit); and for a figure with no fall of
 * its own, `angle` from upright, as a 3D `lean` and `sy` (the height left) for glKit.js Pool.add: a stagger
 * first (a small sag back), then the topple.
 */
export function fallPose(ms, timing = FALL) {
  const t = timing.topple > 0 ? Math.min(1, Math.max(0, ms / timing.topple)) : 1;
  const sag = 0.28; // the first part of the topple: knees going
  let angle;
  let drop;
  if (t < sag) {
    const k = easeOut(t / sag);
    angle = -0.12 * Math.sin(Math.PI * k); // a sway back before the fall
    drop = 0.14 * k;
  } else {
    const k = easeIn((t - sag) / (1 - sag));
    angle = FALL_ANGLE * k;
    drop = 0.14 + 0.06 * k;
  }
  // The squash under the lean keeps the figure about its own length as it tips: its top goes
  // sin(angle) forward and cos(angle) up (Pool.add moves it `lean * sy` forward per unit of the model's height).
  const sy = Math.max(0.2, Math.cos(angle) * (1 - drop));
  const lean = (Math.sin(angle) * (1 - drop)) / sy;
  const bright = 1 - 0.35 * t;
  return { t, angle, lean, sy, bright, lamp: t < LAMP_OUT };
}

/**
 * Where the camera is `ms` into the fall: from `from` (the camera when the
 * player fell) towards a centre on `at` (world point `{x, y}`) and a closer
 * zoom (never past `from.maxZoom`). Only the centre and the zoom change.
 */
export function fallCamera(from, at, ms, timing = FALL) {
  const zoomTo = Math.min(from.maxZoom ?? Infinity, Math.max(from.zoom * FALL_ZOOM, FALL_ZOOM_AT_LEAST));
  const t = timing.zoom > 0 ? easeInOut(Math.min(1, Math.max(0, ms / timing.zoom))) : 1;
  // Zoom moves evenly in scale, not in size, so the close-in does not rush at the end.
  const zoom = Math.max(from.zoom, from.zoom * (zoomTo / from.zoom) ** t);
  return { ...from, x: from.x + (at.x - from.x) * t, y: from.y + (at.y - from.y) * t, zoom };
}

/** How dark the edges of the screen are `ms` into the fall (0..1), before the fade takes over. */
export function fallGloom(ms, timing = FALL) {
  if (timing.zoom <= 0) return 1;
  return Math.min(1, Math.max(0, ms / timing.zoom));
}
