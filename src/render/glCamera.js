/**
 * The tilted view's projection as a clip-space matrix, for the WebGL terrain
 * (glTerrain.js). Pure, so it can be tested against tiltView.project: the
 * WebGL ground must land exactly where the 2D overlays and hit-testing
 * expect it.
 *
 * Scene space is in hex sizes (1 = BASE_HEX_SIZE world units), y up:
 *
 *   scene (x, y, z) = (world x, height, world y) / BASE_HEX_SIZE
 *
 * tiltView.project shows a world point at
 *
 *   X = (wx - cam.x) * zoom,  Y = (wy - cam.y) * zoom,  w = 1 - Y / P
 *   screen = (cx + X / w,  cy + (Y * SQUASH - height * zoom) / w)
 *
 * (with (wx - cam.x, wy - cam.y) first turned by the view's angle), which is a
 * projective map, so it is one 4x4 matrix. Depth is taken from Y
 * alone: along any line of sight a nearer point has a larger Y, so
 * depth = (0.5 - 1.5 u) / (1 - u), with u = Y / P, orders points correctly
 * and keeps u in [-1, 0.6] (well past both screen edges) inside the clip range.
 */
import { BASE_HEX_SIZE } from './camera.js';
import { TILT_SQUASH } from './tiltView.js';

/**
 * @param {import('./tiltView.js').TiltView} view
 * @returns {number[]} 16 numbers, column-major (as WebGL and three.js take them)
 */
export function glClipMatrix(view) {
  const { cam, zoom, P, width, height } = view;
  const B = BASE_HEX_SIZE * zoom;
  const c = view.ca ?? 1;
  const s = view.sa ?? 0;
  const sq = view.squash ?? TILT_SQUASH;
  // The turned camera centre: X = B (c x - s z) - X0 and Y = B (s x + c z) - Y0.
  const X0 = zoom * (c * cam.x - s * cam.y);
  const Y0 = zoom * (s * cam.x + c * cam.y);
  // Rows of the matrix, acting on (x, y, z, 1).
  const rx = [(2 * B * c) / width, 0, (-2 * B * s) / width, (-2 * X0) / width];
  const ry = [(-2 * sq * B * s) / height, (2 * B) / height, (-2 * sq * B * c) / height, (2 * sq * Y0) / height];
  const rz = [(-1.5 * B * s) / P, 0, (-1.5 * B * c) / P, (1.5 * Y0) / P + 0.5];
  const rw = [(-B * s) / P, 0, (-B * c) / P, 1 + Y0 / P];
  const out = new Array(16);
  const shift = 1 - (2 * view.cy) / height;
  const foot = view.lens ? 1 - (2 * view.lens.foot) / height : 0;
  for (let col = 0; col < 4; col++) {
    const y = ry[col] + shift * rw[col];
    // Shift the optical centre for a low camera, then converge on the vertical
    // vanishing point around the line at the player's feet (tiltView.project).
    const delta = view.lens ? view.lens.convergence * height / 2 * (y - foot * rw[col]) : 0;
    out[col * 4] = rx[col];
    out[col * 4 + 1] = y + foot * delta;
    // The chamber floor passes close beneath the eye during the drop.
    out[col * 4 + 2] = view.lens ? 0.19 * rz[col] + 0.405 * rw[col] : rz[col];
    out[col * 4 + 3] = rw[col] + delta;
  }
  return out;
}

/**
 * Where the matrix puts a scene point on screen (CSS pixels), with its clip depth (-1 near … 1 far).
 * @param {number[]} m from glClipMatrix
 */
export function glToScreen(m, view, x, y, z) {
  const cx = m[0] * x + m[4] * y + m[8] * z + m[12];
  const cy = m[1] * x + m[5] * y + m[9] * z + m[13];
  const cz = m[2] * x + m[6] * y + m[10] * z + m[14];
  const cw = m[3] * x + m[7] * y + m[11] * z + m[15];
  return { x: view.width / 2 + (cx / cw) * (view.width / 2), y: view.height / 2 - (cy / cw) * (view.height / 2), depth: cz / cw };
}
