/**
 * What of the land has to be drawn: the terrain is filled a good way past the screen's edge (glTerrain.js
 * `terrainPadding`), so that a pan can keep its meshes, and on a phone more than half of what is filled is then
 * never on the screen. `sees` says whether a thing could be, so that the rest is left out. It may say yes of
 * what is not seen; never no of what is.
 *
 * How: a point is on the screen where four sums of its clip coordinates (w ± x, w ± y) are none of them below 0,
 * and each is linear in the point's place. So the most one can be over an upright cylinder about the thing is got
 * by adding up, with no point of it left out; and where the most is below 0, nothing of it is on the screen.
 *
 * The answer holds while the view is the same but for a pan of up to `PAN` (`aim` says when it must be asked
 * again). Scene units: hex sizes.
 *
 * (Only for the picture itself. What throws a shadow is all drawn into the shadow map, seen or not: where a side is
 * seen so edge on that it only just touches a pixel, the place the GPU looks its shadow up at is far from where
 * it is, and can be anywhere on the map. Leaving casters out, however far off, changed such a speck here and there.)
 */
import { glClipMatrix } from './glCamera.js';
import { BASE_HEX_SIZE } from './camera.js';

/** How far the camera may pan before what is in sight is worked out again: more is worked out less often, and draws more. */
const PAN = 1.5;
/** Room for rounding. */
const SPARE = 0.1;

export function createSight(pan = PAN) {
  // (w + x, w − x, w + y, w − y): what each is at the origin, its slopes along x, y and z, and along the ground at its steepest.
  const sums = Array.from({ length: 4 }, () => ({ at: 0, x: 0, y: 0, z: 0, flat: 0 }));
  let was = null;

  return {
    /** Look from `view` (tiltView.js). True if what was worked out before no longer holds. */
    aim(view) {
      const key = [view.zoom, view.angle ?? 0, view.P, view.width, view.height, view.squash,
        view.cy, view.lens?.foot, view.lens?.convergence].join();
      const { x, y } = view.cam;
      if (was && was.key === key && Math.hypot(x - was.x, y - was.y) <= pan * BASE_HEX_SIZE) return false;
      was = { key, x, y };
      const m = glClipMatrix(view);
      sums.forEach((s, i) => {
        const row = i >> 1;
        const sign = i % 2 ? -1 : 1;
        const of = (col) => m[col * 4 + 3] + sign * m[col * 4 + row];
        s.x = of(0); s.y = of(1); s.z = of(2); s.at = of(3);
        s.flat = Math.hypot(s.x, s.z);
      });
      return true;
    },
    /** Could the upright cylinder at (x, z), `r` wide either way, from `y0` up to `y1`, be seen? */
    sees(x, z, r, y0, y1) {
      for (let i = 0; i < 4; i++) {
        const s = sums[i];
        if (s.at + s.x * x + s.z * z + Math.max(s.y * y0, s.y * y1) + s.flat * (r + pan + SPARE) < 0) return false;
      }
      return true;
    },
    /** Forget the last view: the next `aim` works it out afresh. */
    forget() { was = null; },
  };
}
