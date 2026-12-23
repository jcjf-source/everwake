/**
 * Pointer input for the world canvas: hover, tap/click select, drag-pan,
 * mouse-wheel zoom and two-finger pinch zoom.
 *
 * All positions are canvas-local CSS pixels (clientX - rect.left), the same
 * space the renderer draws in, so device pixel ratio never affects
 * hit-testing.
 *
 * Gesture rules:
 * - One pointer pressed and released without moving more than TAP_SLOP px
 *   is a tap. Moving further turns the press into a pan; it never selects.
 * - A second touch starts a pinch (zoom about the midpoint + pan with it).
 *   Once a pinch has happened, nothing selects until all fingers lift.
 * - A touch held still can inspect a hex without committing the tap.
 * - The wheel zooms about the cursor. Trackpad pinch (wheel + ctrlKey) too.
 * - Turning (where `onRotate` is given): a drag with the right mouse button,
 *   or with Shift held, turns the map; so does twisting two fingers, once
 *   the twist is clearly meant (TWIST_START), so a plain pinch stays square.
 * Page scrolling/zooming is prevented inside the canvas (CSS touch-action:
 * none, plus preventDefault on wheel and Safari gesture events).
 */

export const TAP_SLOP = 10;
export const INSPECT_MS = 440;
/** Radians turned per pixel of a turning drag. */
export const TURN_PER_PX = 0.006;
/** How far two fingers must twist (radians) before the map starts to turn with them. */
export const TWIST_START = 0.14;

/** How far the line between two fingers turned in one step (radians, clockwise on screen positive). */
export function pinchTwist(prevA, prevB, nextA, nextB) {
  const before = Math.atan2(prevB.y - prevA.y, prevB.x - prevA.x);
  const after = Math.atan2(nextB.y - nextA.y, nextB.x - nextA.x);
  let d = after - before;
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/** Convert a pointer event to canvas-local CSS pixel coordinates. */
export function eventToCanvasPoint(event, rect) {
  return { x: event.clientX - rect.left, y: event.clientY - rect.top };
}

/**
 * Wheel event -> zoom multiplier. Normalises line/page delta modes and
 * clamps each event's effect so fast wheels and trackpads behave.
 * @param {{ deltaY: number, deltaMode: number, ctrlKey: boolean }} e
 * @param {number} pageHeight px used for DOM_DELTA_PAGE
 */
export function wheelZoomFactor(e, pageHeight = 800) {
  let dy = e.deltaY;
  if (e.deltaMode === 1) dy *= 16;              // lines
  else if (e.deltaMode === 2) dy *= pageHeight; // pages
  const sensitivity = e.ctrlKey ? 0.01 : 0.0015; // ctrl+wheel = trackpad pinch
  const factor = Math.exp(-dy * sensitivity);
  return Math.min(2, Math.max(0.5, factor));
}

/**
 * One step of a two-finger pinch.
 * @returns {{ factor: number, midX: number, midY: number, dx: number, dy: number }}
 *   zoom by `factor` about the new midpoint, after panning by (dx, dy).
 */
export function pinchStep(prevA, prevB, nextA, nextB) {
  const prevDist = Math.hypot(prevA.x - prevB.x, prevA.y - prevB.y);
  const nextDist = Math.hypot(nextA.x - nextB.x, nextA.y - nextB.y);
  const prevMid = { x: (prevA.x + prevB.x) / 2, y: (prevA.y + prevB.y) / 2 };
  const nextMid = { x: (nextA.x + nextB.x) / 2, y: (nextA.y + nextB.y) / 2 };
  const factor = prevDist > 0 && nextDist > 0 ? nextDist / prevDist : 1;
  return { factor, midX: nextMid.x, midY: nextMid.y, dx: nextMid.x - prevMid.x, dy: nextMid.y - prevMid.y };
}

/**
 * @param {HTMLCanvasElement} canvas
 * @param {{
 *   onHover: (point: {x:number,y:number} | null) => void,
 *   onTap: (point: {x:number,y:number}) => void,
 *   onInspect?: (point: {x:number,y:number}) => void,
 *   onPress?: () => void,
 *   onPan: (dx: number, dy: number) => void,
 *   onZoom: (factor: number, x: number, y: number) => void,
 *   onRotate?: (radians: number) => void,
 *   onDragChange?: (dragging: boolean) => void,
 * }} handlers
 */
export function attachPointerInput(canvas, handlers) {
  /** @type {Map<number, {x:number, y:number, startX:number, startY:number}>} */
  const pointers = new Map();
  /** @type {'idle'|'press'|'pan'|'pinch'|'turn'} */
  let mode = 'idle';
  let multiTouchUsed = false;
  let twist = 0;
  let twisting = false;
  let inspection = null;
  let inspected = false;

  const local = (e) => eventToCanvasPoint(e, canvas.getBoundingClientRect());

  function setMode(next) {
    clearTimeout(inspection);
    const wasDragging = mode === 'pan' || mode === 'pinch' || mode === 'turn';
    mode = next;
    const dragging = mode === 'pan' || mode === 'pinch' || mode === 'turn';
    if (dragging !== wasDragging) handlers.onDragChange?.(dragging);
  }

  function firstTwo() {
    const it = pointers.values();
    return [it.next().value, it.next().value];
  }

  canvas.addEventListener('pointerdown', (e) => {
    const turn = !!handlers.onRotate && e.pointerType === 'mouse' && (e.button === 2 || (e.button === 0 && e.shiftKey));
    if (e.pointerType === 'mouse' && e.button !== 0 && !turn) return;
    // The first finger down of a new touch: one still counted was lifted where the page never heard (a phone's own
    // gesture, a notification), and with it counted every tap from here on would be the second finger of a pinch.
    if (e.isPrimary && e.pointerType === 'touch' && pointers.size) { pointers.clear(); multiTouchUsed = false; setMode('idle'); }
    const p = local(e);
    handlers.onPress?.();
    pointers.set(e.pointerId, { x: p.x, y: p.y, startX: p.x, startY: p.y });
    try { canvas.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
    if (pointers.size === 1) {
      if (turn) handlers.onHover(null);
      setMode(turn ? 'turn' : 'press');
      inspected = false;
      if (handlers.onInspect && e.pointerType === 'touch') {
        inspection = setTimeout(() => {
          inspected = true;
          handlers.onInspect(p);
        }, INSPECT_MS);
      }
    } else if (pointers.size === 2) {
      multiTouchUsed = true;
      twist = 0;
      twisting = false;
      handlers.onHover(null);
      setMode('pinch');
    }
    e.preventDefault();
  });

  canvas.addEventListener('pointermove', (e) => {
    const p = local(e);
    const tracked = pointers.get(e.pointerId);

    if (!tracked) {
      // Plain hover: mouse/pen only (touch has no hover).
      if (e.pointerType !== 'touch') handlers.onHover(p);
      return;
    }

    if (mode === 'pinch' && pointers.size >= 2) {
      const [a, b] = firstTwo();
      const prevA = { x: a.x, y: a.y };
      const prevB = { x: b.x, y: b.y };
      tracked.x = p.x;
      tracked.y = p.y;
      const step = pinchStep(prevA, prevB, a, b);
      if (step.dx || step.dy) handlers.onPan(step.dx, step.dy);
      if (step.factor !== 1) handlers.onZoom(step.factor, step.midX, step.midY);
      if (handlers.onRotate) {
        let turned = pinchTwist(prevA, prevB, a, b);
        if (!twisting) {
          twist += turned;
          turned = 0;
          if (Math.abs(twist) > TWIST_START) twisting = true;
        }
        if (turned) handlers.onRotate(turned);
      }
      return;
    }

    const dx = p.x - tracked.x;
    const dy = p.y - tracked.y;
    tracked.x = p.x;
    tracked.y = p.y;

    if (mode === 'press') {
      if (Math.hypot(p.x - tracked.startX, p.y - tracked.startY) > TAP_SLOP) {
        setMode('pan');
        handlers.onHover(null);
        // Catch up the whole movement so the map stays under the finger.
        handlers.onPan(p.x - tracked.startX, p.y - tracked.startY);
      }
    } else if (mode === 'pan') {
      handlers.onPan(dx, dy);
    } else if (mode === 'turn') {
      // The ground under the pointer follows it sideways.
      if (dx) handlers.onRotate(-dx * TURN_PER_PX);
    }
  });

  function release(e, cancelled) {
    if (!pointers.has(e.pointerId)) return;
    const wasPress = mode === 'press';
    pointers.delete(e.pointerId);

    if (pointers.size === 0) {
      clearTimeout(inspection);
      if (wasPress && !cancelled && !multiTouchUsed && !inspected) handlers.onTap(local(e));
      multiTouchUsed = false;
      setMode('idle');
      if (e.pointerType !== 'touch' && !cancelled) handlers.onHover(local(e));
    } else if (pointers.size === 1) {
      // Pinch ended with one finger still down: keep panning with it.
      setMode('pan');
    }
  }

  canvas.addEventListener('pointerup', (e) => release(e, false));
  canvas.addEventListener('pointercancel', (e) => release(e, true));
  canvas.addEventListener('lostpointercapture', (e) => release(e, true));
  canvas.addEventListener('pointerleave', (e) => {
    if (e.pointerType !== 'touch' && !pointers.has(e.pointerId)) handlers.onHover(null);
  });

  canvas.addEventListener('wheel', (e) => {
    e.preventDefault(); // never scroll/zoom the page from the game area
    const p = local(e);
    handlers.onZoom(wheelZoomFactor(e, canvas.clientHeight), p.x, p.y);
  }, { passive: false });

  // The right button turns the map, so it must not open the browser's menu.
  if (handlers.onRotate || handlers.onInspect) canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  // iOS Safari pinch-to-zoom the page despite touch-action in some versions.
  for (const type of ['gesturestart', 'gesturechange']) {
    canvas.addEventListener(type, (e) => e.preventDefault(), { passive: false });
  }
}
