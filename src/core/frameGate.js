/**
 * Paces an animation that runs slower than the display (the map's water,
 * wind and weather at 20–30 frames a second; the scene banner) from a
 * requestAnimationFrame loop.
 *
 * A plain `now - last >= 1000 / fps` drops frames unevenly: display frames
 * don't land exactly on the interval (Firefox rounds its frame times to the
 * millisecond, so on a 60 Hz screen two frames are 33 ms apart against an
 * interval of 33.3 ms, and the third frame is taken instead), which turns
 * 30 frames a second into an uneven 20–30. Here a frame is due a little
 * early (`SLACK`), and the next is timed from when this one was due, not
 * from when it was drawn, so the beat stays steady. After a stall (a hidden
 * tab, a dialog) it starts afresh rather than rushing to catch up.
 */

/** How early (ms) a frame may come and still count: under a 120 Hz frame (8.3 ms), over timer rounding. */
export const SLACK = 4;

/** A gate: `due(now, fps)` is true when a frame should be drawn at `now` (ms) to keep `fps` frames a second. */
export function createFrameGate() {
  let last = -Infinity;
  return function due(now, fps) {
    const interval = 1000 / fps;
    const since = now - last;
    if (since < interval - Math.min(SLACK, interval / 4)) return false;
    last = since < interval * 2 ? last + interval : now;
    return true;
  };
}
