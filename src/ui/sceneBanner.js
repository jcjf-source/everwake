/**
 * The picture at the head of the event panel: the place the scene is at
 * (render/sceneArt.js), kept moving gently while the panel is open.
 *
 * The still part is painted once per place onto a canvas of its own and
 * copied under the moving part each frame, about twenty times a second.
 * With reduced motion it is painted once and left.
 */
import { drawSceneStill, drawSceneLive } from '../render/sceneArt.js';
import { createFrameGate } from '../core/frameGate.js';

const FPS = 20;

/**
 * @param {HTMLCanvasElement} canvas
 * @param {{ motion?: boolean, isShown?: () => boolean }} [opts] `isShown`: whether the panel is open (the picture rests while it is not)
 */
export function createSceneBanner(canvas, { motion = true, isShown = () => true } = {}) {
  const ctx = canvas.getContext('2d');
  const still = document.createElement('canvas');
  let place = null;
  let key = '';
  let raf = 0;
  const due = createFrameGate();
  let w = 0;
  let h = 0;

  /** Size the canvases to the banner's box; true if there is one to draw in. */
  function measure() {
    // The layout box: it is the same while the picture is still easing in (css/motion.css scales it).
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pw = Math.round(canvas.clientWidth * dpr);
    const ph = Math.round(canvas.clientHeight * dpr);
    if (pw < 2 || ph < 2) return false;
    if (pw !== canvas.width || ph !== canvas.height) {
      canvas.width = pw; canvas.height = ph;
      still.width = pw; still.height = ph;
      key = '';
    }
    w = pw; h = ph;
    return true;
  }

  function paint(t) {
    if (!place || !measure()) return;
    const want = `${place.kind}|${place.terrain}|${place.band}|${place.seed}|${w}x${h}`;
    if (want !== key) {
      drawSceneStill(still.getContext('2d'), w, h, place);
      key = want;
    }
    ctx.drawImage(still, 0, 0);
    drawSceneLive(ctx, w, h, place, t);
  }

  function tick(now) {
    raf = 0;
    if (!place || !isShown()) return;
    if (due(now, FPS)) {
      paint(now / 1000);
    }
    raf = requestAnimationFrame(tick);
  }

  return {
    /** Show `place` (`{ kind, terrain, band, seed }`); null clears it. */
    show(next) {
      place = next;
      if (!place) return;
      // The panel may be opening just now: paint when it has a size.
      requestAnimationFrame(() => {
        paint(motion ? performance.now() / 1000 : 0);
        if (motion && !raf) raf = requestAnimationFrame(tick);
      });
    },
    stop() {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    },
  };
}
