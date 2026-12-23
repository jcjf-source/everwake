import { destination, framing, horizonTransform, celebration } from './visit.js';
import { createFrameGate } from '../../core/frameGate.js';
import { gunzipGlb } from '../glbLoader.js';

// Let High follow the display during a move. Keep a ceiling on the lighter
// tiers and give the GPU a rest once only the ambient scenery is moving.
export function cairnFps(profile, moving) {
  if (!moving) return profile.ambientFps;
  return profile.tier === 'high' ? Infinity : profile.tier === 'balanced' ? 60 : 30;
}

// Ease in real time so faster draws don't change the length of the journey.
// Finish on the target itself once the remaining difference is subpixel.
export function approachCamera(view, target, dt, rite) {
  if (!view || view === target) return target;
  const k = 1 - Math.exp(-dt * (rite ? 3.85 : 7.4));
  let moving = false;
  function chase(from, to) {
    if (Math.abs(to - from) < .0001) return to;
    moving = true;
    return from + (to - from) * k;
  }
  const centre = target.centre.map((n, i) => chase(view.centre[i], n));
  const zoom = chase(view.zoom, target.zoom);
  const yaw = chase(view.yaw, target.yaw);
  const pitch = chase(view.pitch, target.pitch);
  return moving ? { centre, zoom, yaw, pitch } : target;
}

/**
 * One optional 3D renderer for the duration of the page. The painted view
 * remains usable until the asset and WebGL context are both ready, or if
 * WebGL drops out. Closing the dialog stops all the frame work.
 */
function makeCairn({ canvas, horizon, dialog, tip, reset, activate, label, highlight, quality }) {
  const media = matchMedia('(prefers-reduced-motion: reduce)');
  let stage, visit, active = false, loading = false, unavailable = false;
  let frame = 0, stamp = 0, time = 1.8, bankAt = null, buildAt = null, growing = null;
  let target, view, yaw = 0, tilt = 0, drag = null, dragged = false, hot = '', pointer = null;
  let dirty = false, width = 0, height = 0, density = 0;
  let lastTransform = '';
  const size = new ResizeObserver(() => request(true));
  const due = createFrameGate();

  function aim() {
    target = framing(visit, !media.matches);
    target.yaw += yaw;
    target.pitch += tilt;
  }

  function request(resize = false) {
    if (resize) dirty = true;
    if (!active || !stage || frame || document.hidden || !dialog.open) return;
    frame = requestAnimationFrame(paint);
  }
  function stop() {
    cancelAnimationFrame(frame);
    frame = stamp = 0;
  }
  function fallback() {
    stop();
    dialog.removeAttribute('data-cairn');
    unavailable = true;
    clear();
    yaw = tilt = 0;
    view = null;
    size.disconnect();
    stage?.dispose();
    stage = null;
    width = height = density = 0;
  }
  async function load() {
    if (stage || loading || unavailable) return;
    loading = true;
    try {
      const opts = { alpha: true, antialias: quality().antialias, stencil: false, powerPreference: 'low-power' };
      const context = canvas.getContext('webgl2', opts) ?? canvas.getContext('webgl', opts);
      if (!context || (!globalThis.WebGL2RenderingContext || !(context instanceof WebGL2RenderingContext)) &&
        (!context.getExtension('OES_standard_derivatives') || !context.getExtension('OES_element_index_uint'))) {
        fallback();
        return;
      }
      const [api, bytes] = await Promise.all([
        import('./stage.js'),
        // Gzipped by the builder, as the figures are: 2.4 MB to fetch, not 6.2, whatever the host compresses.
        fetch(new URL('../../../assets/sanctuary/cairn.glb.gz', import.meta.url)).then(async res => {
          if (!res.ok) throw Error('Could not load the Cairn');
          return (await gunzipGlb(new Uint8Array(await res.arrayBuffer()))).buffer;
        }),
      ]);
      if (unavailable || context.isContextLost()) return;
      stage = api.createStage(canvas, context, bytes);
      if (active) mount();
    } catch (error) {
      console.warn('Using the painted sanctuary.', error);
      fallback();
    } finally {
      loading = false;
    }
  }
  function mount() {
    stage.update(visit);
    horizon.dataset.sky = visit.sky.name;
    dialog.dataset.cairn = '';
    size.observe(canvas);
    request(true);
  }
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    const ratio = Math.min(devicePixelRatio || 1, quality().glMaxDpr, 2, Math.sqrt(1450000 / (w * h)));
    if (w && h && (width !== w || height !== h || density !== ratio)) stage.setSize(w, h, ratio);
    width = w;
    height = h;
    density = ratio;
    dirty = false;
  }

  function paint(now) {
    frame = 0;
    if (!active || !dialog.open || !stage || document.hidden) return;
    // At rest under another modal there is nothing to present.
    if (document.querySelector('dialog[open]:modal:not(#sanctuary-dialog)')) {
      stamp = 0;
      return;
    }
    const moving = view !== target || buildAt !== null || bankAt !== null;
    if (!due(now, cairnFps(quality(), moving)) && !dirty && stamp && !media.matches) { request(); return; }
    const dt = stamp ? Math.min(.095, (now - stamp) / 1000) : 0;
    stamp = now;
    if (!media.matches) time += dt;
    const updateCamera = dirty || view !== target;
    if (dirty) resize();
    if (!width || !height) return;
    if (updateCamera) {
      view = media.matches ? target : approachCamera(view, target, dt, visit.stage === 'rite');
      stage.view(view.centre, view.zoom, view.yaw, view.pitch);
      const transform = horizonTransform(view);
      if (transform !== lastTransform) {
        horizon.style.transform = transform;
        lastTransform = transform;
      }
    }
    const u = stage.lights.uniforms;
    u.bank.value = bankAt && !media.matches ? Math.min(1, (now - bankAt.start) / bankAt.ms) : 0;
    if (media.matches || u.bank.value === 1) bankAt = null;
    if (buildAt !== null) {
      const progress = media.matches ? 1 : Math.min(1, (now - buildAt) / 1240);
      u.burst.value = progress;
      if (growing) growing.scale.y = 1 - .77 * Math.pow(1 - Math.min(1, progress * 2.1), 3);
      if (progress === 1) buildAt = growing = null;
    }
    if (pointer && !drag) {
      const { x, y } = pointer;
      pointer = null;
      hover(pick(x, y), x, y);
    }
    stage.draw(time);
    if (!media.matches) request();
  }
  function pick(x, y) {
    const r = canvas.getBoundingClientRect();
    const mesh = stage.hit((x - r.left) / r.width, (y - r.top) / r.height);
    return destination(mesh, visit);
  }
  function hover(item, x, y) {
    const id = item?.station ?? '';
    if (id !== hot) {
      hot = id;
      stage?.highlight(id, visit);
      canvas.classList.toggle('can-visit', !!id);
      highlight(id);
    }
    tip.hidden = !item;
    if (!item) return;
    const text = label(item);
    if (tip.textContent !== text) tip.textContent = text;
    const box = canvas.parentElement.getBoundingClientRect();
    tip.style.left = Math.max(4, Math.min(box.width - tip.offsetWidth - 6, x - box.left + 12)) + 'px';
    tip.style.top = Math.max(3, y - box.top - tip.offsetHeight - 13) + 'px';
  }
  function clear() {
    pointer = drag = null;
    if (growing) growing.scale.y = 1;
    growing = buildAt = bankAt = null;
    if (stage) stage.lights.uniforms.burst.value = 0;
    reset.hidden = true;
    canvas.classList.remove('turning');
    hover(null);
  }
  canvas.addEventListener('pointerdown', e => {
    if (!stage || e.button !== 0 || !e.isPrimary || visit.stage === 'rite') return;
    dragged = false;
    drag = { x: e.clientX, y: e.clientY, yaw, tilt };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', e => {
    if (!stage || !e.isPrimary) return;
    if (drag) {
      if (!width || !height) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!dragged && Math.hypot(dx, dy) < 6) return;
      if (!dragged) {
        dragged = true;
        pointer = null;
        hover(null);
        reset.hidden = false;
        canvas.classList.add('turning');
      }
      yaw = Math.max(-.66, Math.min(.66, drag.yaw - dx / width * 1.9));
      tilt = Math.max(-.155, Math.min(.244, drag.tilt + dy / height * .7));
      aim();
    } else if (e.pointerType === 'mouse') pointer = { x: e.clientX, y: e.clientY };
    request();
  });
  canvas.addEventListener('lostpointercapture', () => {
    drag = null;
    canvas.classList.remove('turning');
  });
  canvas.addEventListener('pointerleave', () => { pointer = null; hover(null); request(); });
  function recenter() {
    yaw = tilt = 0;
    aim();
    reset.hidden = true;
    request();
  }
  reset.addEventListener('click', recenter);
  // After a swipe the browser can deliver the next touch without a click.
  // Handle a single tap on Reset directly and consume its synthetic click
  // before hiding the button, so the canvas underneath cannot be picked.
  let resetPress = null;
  reset.addEventListener('touchstart', e => {
    resetPress = e.touches.length === 1 ? e.touches[0] : null;
  }, { passive: true });
  reset.addEventListener('touchcancel', () => { resetPress = null; });
  reset.addEventListener('touchend', e => {
    const start = resetPress, end = e.changedTouches[0];
    resetPress = null;
    if (!start || e.touches.length || start.identifier !== end.identifier ||
        Math.hypot(end.clientX - start.clientX, end.clientY - start.clientY) >= 8) return;
    e.preventDefault();
    recenter();
  }, { passive: false });
  canvas.addEventListener('click', e => {
    if (!stage || dragged || !visit) return;
    const found = pick(e.clientX, e.clientY);
    if (found) activate(found);
    else recenter();
  });
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); fallback(); });
  canvas.addEventListener('webglcontextrestored', () => { unavailable = false; if (active) load(); });
  media.addEventListener?.('change', () => {
    if (visit) aim();
    request(true);
  });
  document.addEventListener('visibilitychange', () => document.hidden ? stop() : request(true));
  document.addEventListener('close', () => request(true), true);
  return {
    prepare: load,
    show() {
      active = true;
      view = null;
      yaw = tilt = 0;
      aim();
      if (stage) mount(); else load();
    },
    hide() {
      active = false;
      stop();
      clear();
      size.disconnect();
      delete dialog.dataset.cairn;
      // Away from it the picture's own memory goes back (every sample of every pixel, some 50 MB on a big screen); the model stays.
      if (stage && !unavailable) stage.setSize(1, 1);
      width = height = density = 0;
    },
    update(next) {
      if (!visit || visit.open !== next.open || visit.project !== next.project || visit.stage !== next.stage || visit.portrait !== next.portrait) {
        yaw = tilt = 0; clear();
      }
      if (active && stage && !media.matches) {
        const reward = celebration(visit, next);
        if (reward) {
          if (growing) growing.scale.y = 1;
          growing = reward.building ? stage.meshes.get('build:' + reward.building) : null;
          const u = stage.lights.uniforms;
          u.project.value.set(...reward.at);
          u.burstSize.value = reward.size;
          u.frost.value = reward.frost ? 1 : 0;
          buildAt = performance.now();
        }
      }
      visit = next;
      aim();
      if (active && stage) {
        if (horizon.dataset.sky !== visit.sky.name) horizon.dataset.sky = visit.sky.name;
        stage.update(visit);
        request(true);
      }
    },
    bank(ms) {
      bankAt = { start: performance.now(), ms };
      request();
    },
    focus(id) {
      if (!stage || !active) return;
      stage.highlight(id, visit);
      request();
    },
  };
}

export { makeCairn };
