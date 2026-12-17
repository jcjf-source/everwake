import { comesLater, onFrame } from '../core/frameTurn.js';

/**
 * Keeps a canvas sized to its CSS box at the device pixel ratio and calls
 * `draw(ctx, width, height)` (CSS-pixel units) whenever it needs repainting.
 * Repaints happen on size changes and on explicit `requestRepaint()` calls
 * (coalesced to one per animation frame); there is no continuous loop.
 * Returns `{ requestRepaint, paintNow, getSize }`; `getSize()` gives the canvas
 * box in CSS pixels, the same units `draw` receives. `paintNow()` draws
 * immediately on the current animation frame (used by the ambient loop so
 * stacked canvases paint in the same frame instead of alternating); it does
 * nothing if a repaint already asked for is still to come in that frame.
 * @param {HTMLCanvasElement} canvas
 * @param {(ctx: CanvasRenderingContext2D, width: number, height: number) => void} draw
 * @param {(err: unknown, context?: string) => void} report
 * @param {{ maxDpr?: number | (() => number) }} [options] `maxDpr`: the most device pixels per CSS pixel (3 by default), or a getter.
 */
export function attachCanvasSurface(canvas, draw, report, { maxDpr = 3 } = {}) {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context is not available in this browser.');

  let pending = false;

  function getSize() {
    const rect = canvas.getBoundingClientRect();
    return { width: Math.max(1, rect.width), height: Math.max(1, rect.height) };
  }

  function repaint() {
    pending = false;
    try {
      const { width, height } = getSize();
      const cap = typeof maxDpr === 'function' ? maxDpr() : maxDpr;
      const dpr = Math.min(window.devicePixelRatio || 1, cap);
      const pxW = Math.round(width * dpr);
      const pxH = Math.round(height * dpr);
      if (canvas.width !== pxW || canvas.height !== pxH) {
        canvas.width = pxW;
        canvas.height = pxH;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      draw(ctx, width, height);
    } catch (err) {
      report(err, 'Render failed');
    }
  }

  function schedule() {
    if (pending) return;
    pending = true;
    onFrame(repaint);
  }

  function paintNow() {
    if (!comesLater(repaint)) repaint();
  }

  if ('ResizeObserver' in window) {
    new ResizeObserver(schedule).observe(canvas);
  }
  // Also listen to window resize: DPR changes (browser zoom, moving between
  // monitors) do not always change the canvas CSS box.
  window.addEventListener('resize', schedule);

  schedule();
  return { requestRepaint: schedule, paintNow, getSize };
}
