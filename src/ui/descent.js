import { STAIR_LANDINGS } from '../data/events/pass.js';
import { createFrameGate } from '../core/frameGate.js';

const END = STAIR_LANDINGS.length - 1;

/** One continuous walk, with pause and resume. A reload starts at the last
 * landing. With reduced motion, each press goes directly to the next view. */
export function createDescent(dialog, { motion, advance, leave, enterHarbour, refresh, sound, thunder }) {
  const title = dialog.querySelector('h2');
  const line = dialog.querySelector('p');
  const walk = dialog.querySelector('#descent-walk');
  const back = dialog.querySelector('#descent-back');
  const harbour = dialog.querySelector('#descent-harbour');
  const home = dialog.querySelector('#descent-home');
  const canvas = dialog.querySelector('canvas');
  let view, frame, previous, position, time, walking, ready, visit = 0;
  let pan, drag, moved, idleFps, nextThunder;
  const due = createFrameGate();

  function setClear(clear) {
    dialog.toggleAttribute('data-clear', clear);
    if (clear) dialog.focus({ preventScroll: true });
    else back.focus({ preventScroll: true });
  }

  function showPlace() {
    const end = position === END;
    dialog.toggleAttribute('data-end', end);
    title.textContent = end ? 'The Drowned Reach' : 'The cliff stair';
    line.textContent = STAIR_LANDINGS[Math.floor(position)];
    walk.hidden = end;
    if (harbour) harbour.hidden = !end || !enterHarbour;
    home.hidden = !end;
    walk.textContent = walking ? 'Pause' : 'Walk on';
    if (end) {
      canvas.title = 'Drag or use the arrow keys to look around. Tap or press H to hide or show controls.';
      if (dialog.open) setClear(dialog.hasAttribute('data-clear'));
    } else canvas.title = walk.textContent;
  }

  function step(to) {
    const crossing = Math.floor(position) < Math.floor(to);
    if (crossing && !advance()) { walking = false; showPlace(); return; }
    if (walking && Math.floor(to * 17) > Math.floor(position * 17)) sound(to < 3 ? 'stepCave' : 'stepHard');
    position = to;
    if (position === END) walking = false;
    if (crossing) showPlace();
  }

  function paint() {
    if (view) {
      return view.draw(position / END, time, walking, pan);
    } else {
      const portrait = position === END && canvas.clientWidth < canvas.clientHeight;
      const file = Math.floor(position) + (portrait ? '-portrait' : '');
      const url = new URL(`../../assets/descent/${file}.webp`, import.meta.url);
      dialog.style.backgroundImage = `url("${url}")`;
      if (position === END) canvas.title = 'Tap or press H to hide or show controls.';
    }
  }

  function stills() {
    cancelAnimationFrame(frame);
    walking = false;
    view?.dispose();
    view = null;
    canvas.style.opacity = '0';
    showPlace();
    paint();
  }
  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    if (dialog.open) stills();
  });
  function tick(now) {
    frame = requestAnimationFrame(tick);
    if (!walking && !due(now, idleFps)) return;
    const dt = Math.max(0, Math.min(0.12, (now - previous) / 1000));
    previous = now;
    time += dt;
    if (walking) step(Math.min(END, position + dt / 6));
    // Only the strongest discharges carry as far as the cliff. Leave room
    // for the roll to die away before sounding another.
    const flash = paint();
    if (flash > .96 && time >= nextThunder) {
      nextThunder = time + 12;
      thunder?.();
    }
  }

  function toggle() {
    if (!ready || position === END) return;
    if (!motion || !view) {
      sound(position < 3 ? 'stepCave' : 'stepHard');
      step(Math.floor(position) + 1);
      paint();
    } else {
      walking = !walking;
      previous = performance.now();
      showPlace();
    }
  }

  function exit(option) {
    if (!leave(option)) return;
    close();
    refresh();
  }
  function close() {
    visit++;
    cancelAnimationFrame(frame);
    window.removeEventListener('resize', paint);
    view?.dispose();
    view = null;
    dialog.style.backgroundImage = '';
    dialog.close();
  }
  walk.addEventListener('click', toggle);
  canvas.addEventListener('click', () => {
    if (position !== END) toggle();
    else if (!moved) setClear(!dialog.hasAttribute('data-clear'));
  });
  // Orbit about the wanderer, so the edge stays in sight as the player
  // looks from one end of the horizon to the other.
  function look(angle) {
    pan = Math.max(-.95, Math.min(.95, angle));
    paint();
  }
  canvas.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary) return;
    moved = false;
    if (position !== END) return;
    drag = { x: e.clientX, y: e.clientY, pan };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag || !e.isPrimary) return;
    if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 5) moved = true;
    if (moved && view) look(drag.pan + (drag.x - e.clientX) * 1.8 / canvas.clientWidth);
  });
  canvas.addEventListener('lostpointercapture', () => { drag = null; });
  back.addEventListener('click', () => exit(0));
  // The standalone scenery preview has no game to travel in.
  if (enterHarbour) harbour.addEventListener('click', enterHarbour);
  home.addEventListener('click', () => exit(1));
  dialog.addEventListener('cancel', (e) => {
    e.preventDefault();
    if (dialog.hasAttribute('data-clear')) setClear(false);
    else exit(0);
  });
  dialog.addEventListener('keydown', (e) => {
    // A directly opened preview can receive a non-cancelable native
    // dialog dismissal. Restore the controls before that default action.
    if (e.key === 'Escape' && dialog.hasAttribute('data-clear')) {
      e.preventDefault();
      setClear(false);
      return;
    }
    if (position === END && e.key.toLowerCase() === 'h') {
      e.preventDefault();
      if (!e.repeat) setClear(!dialog.hasAttribute('data-clear'));
      return;
    }
    if (e.key === 'Tab' && dialog.hasAttribute('data-clear')) {
      e.preventDefault();
      setClear(false);
      return;
    }
    if (position === END && ['ArrowLeft', 'ArrowRight', 'Home'].includes(e.key)) {
      e.preventDefault();
      look(e.key === 'Home' ? 0 : pan + (e.key === 'ArrowLeft' ? -.08 : .08));
      return;
    }
    if (e.key === 'ArrowUp' || e.key.toLowerCase() === 'w') {
      e.preventDefault();
      if (!e.repeat) toggle();
    }
  });

  return {
    close,
    async show(landing, quality, { clear = false } = {}) {
      const current = ++visit;
      position = landing;
      time = 0;
      nextThunder = 0;
      pan = 0;
      drag = null;
      moved = false;
      dialog.removeAttribute('data-clear');
      idleFps = quality.ambientFps;
      walking = ready = false;
      walk.disabled = true;
      canvas.style.opacity = '';
      showPlace();
      dialog.showModal();
      if (position === END) setClear(clear);
      sound('caveIn');
      try {
        const { createStairView } = await import('../render/stairView.js');
        if (current !== visit) return;
        view = createStairView(canvas, quality);
        paint();
      } catch (error) {
        if (current !== visit) return;
        // Even if the device cannot allocate a WebGL context the walk and
        // both ways home must still be available.
        console.warn('Using still views of the cliff stair', error);
        stills();
      }
      if (current !== visit) return;
      ready = true;
      walk.disabled = false;
      if (position !== END) walk.focus({ preventScroll: true });
      window.addEventListener('resize', paint);
      if (motion && view) {
        previous = performance.now();
        frame = requestAnimationFrame(tick);
      }
    },
  };
}
