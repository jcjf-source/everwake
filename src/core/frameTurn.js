/**
 * One turn of the page's drawing: everything that moves with the display asks for its next go here
 * (`onFrame`), in place of requestAnimationFrame, and all of it runs in one callback, in the order it
 * was asked for, just as the browser would run it.
 *
 * What that buys is knowing when a frame is done. Two callers often want the same canvas in the same
 * frame (a walk's repaint, and the water's and the wind's own beat), and only what is drawn last is ever
 * shown. So a drawing that costs the GPU a whole scene is put off to the frame's end (`atFrameEnd`), where
 * it is done once however many asked; and a caller can see whether another is still to come (`comesLater`).
 *
 * As with requestAnimationFrame: what is asked for during a frame comes in the next, every callback of a
 * frame is given the same time, and one that throws does not stop the others.
 */

const asRaf = (fn) => globalThis.requestAnimationFrame(fn);
/** An error goes where one from a requestAnimationFrame callback would: the page's own `error` event (core/errorReporter.js). */
const raise = (err) => { if (globalThis.reportError) globalThis.reportError(err); else setTimeout(() => { throw err; }); };

/** A turn-taker of its own, for tests (`ask`: what calls back on the next frame). The page has one: below. */
export function createFrameTurn(ask = asRaf, fail = raise) {
  let next = [];
  let turn = null;
  let at = 0;
  let last = [];

  const run = (fn, now) => { try { fn(now); } catch (err) { fail(err); } };

  function frame(now) {
    turn = next;
    next = [];
    for (at = 0; at < turn.length; at++) run(turn[at], now);
    turn = null;
    const jobs = last;
    last = [];
    for (const job of jobs) run(job, now);
  }

  return {
    /** Call `fn(now)` on the next frame. */
    onFrame(fn) { if (next.push(fn) === 1) ask(frame); },
    /** Do `job(now)` once, when everything asked for this frame has run; at once, if no frame is under way. */
    atFrameEnd(job) { if (!turn) job(globalThis.performance?.now?.() ?? 0); else if (!last.includes(job)) last.push(job); },
    /** Is `fn` still to be called in the frame under way? */
    comesLater(fn) { return !!turn && turn.indexOf(fn, at + 1) >= 0; },
  };
}

export const { onFrame, atFrameEnd, comesLater } = createFrameTurn();
