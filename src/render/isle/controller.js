import { isleVisit, destination, framing, fit, landfall, backdrop, celebration } from './visit.js';
import { cairnFps, approachCamera } from '../cairn/controller.js';
import { readCairn } from '../cairn/model.js';
import { createFrameGate } from '../../core/frameGate.js';
import { gunzipGlb } from '../glbLoader.js';
import { dropCanvas, restCanvas } from '../freeCanvas.js';

/** Seconds the ship takes to come in, and a repair to rise. */
export const ARRIVAL = 2.1, RISE = 1.26;
/** How far a drag turns the island either way, and tips it (radians). */
export const TURN = .9, TIP = [-.17, .32];
/** Under a finger a miss this close (CSS px) still counts: a building is some 40 px wide on a phone. */
const NEAR = 11;
/** What `at(dx, dy)` finds at the point itself, or else closest to it, looked for in rings out to `slack`. */
export function nearest(at, slack = 0) {
  let found = at(0, 0);
  for (let ring = 1; slack && !found && ring <= 4; ring++) {
    const far = slack * ring / 4;
    for (let i = 0; !found && i < 12; i++) found = at(far * Math.cos(i * Math.PI / 6), far * Math.sin(i * Math.PI / 6));
  }
  return found;
}

/** The model and the code that draws it, once for the page: a promise while on its way. `early` can still stop it,
 * until the dock itself wants it. `asked`: fetched ahead already on this visit to the harbour. */
let model = null, early = null, asked = false, here = false;
/** `how`: options for the fetch. A failed or stopped one is forgotten, so the next asks again. */
function fetchIsle(how) {
  if (model) return model;
  const mine = bring(how).catch((error) => {
    if (model === mine) model = null;
    throw error;
  });
  mine.then(() => { here = true; }, () => {});
  return model = mine;
}
/** Is it all here, so that a dock opened now shows the island in a moment? */
export const isleHere = () => here;
async function bring(how) {
  const sky = new Image();
  how?.signal.addEventListener('abort', () => { sky.src = ''; }, { once: true });
  sky.src = new URL('../../../assets/harbour/horizon.webp', import.meta.url).href;
  const both = await Promise.all([
    import('./stage.js'),
    fetch(new URL('../../../assets/harbour/isle.glb.gz', import.meta.url), how).then(async (res) => {
      if (!res.ok) throw Error('Could not load Lantern Isle');
      return readCairn((await gunzipGlb(new Uint8Array(await res.arrayBuffer()))).buffer);
    }),
  ]);
  // Nobody waits for it yet: do what else can be done now, a piece at a time.
  if (how) for (const act of both[0].AHEAD) {
    await new Promise((r) => setTimeout(r, 30));
    act();
  }
  return both;
}
/**
 * Fetch and unpack the island ahead of time, with no canvas and no WebGL context, behind whatever else the page wants.
 * Say it as often as you like: it is asked for once for each time `wanted` turns true, whether or not that works.
 * `false` stops it if it is still on its way and the dock has not taken it over. Never throws; the promise tells
 * whether the island is there.
 */
export function prefetchIsle(wanted = true) {
  if (!wanted) {
    asked = false;
    if (early) {
      early.abort();
      early = model = null;
    }
  } else if (!asked) {
    asked = true;
    if (!model) {
      const mine = early = new AbortController(), done = () => { if (early === mine) early = null; };
      fetchIsle({ priority: 'low', signal: mine.signal }).then(done, done);
    }
  }
  return model ? model.then(() => true, () => false) : Promise.resolve(false);
}

/**
 * Lantern Isle in 3D, on a canvas of the host's: one for each time the ship's dialog opens, as `dispose` ends the
 * canvas's context for good.
 *
 * - `host`: gets `data-isle` while the island can be seen, and has to be open if it is, or is in, a `<dialog>`.
 * - `canvas`: fills a positioned box. `horizon`: an element behind it in the same box, with the whole painting for its
 *   background (`cover`); its place and size are set here. `tip`: in the same box, absolute.
 * - `inset()`: optional, `{ top, right, bottom, left }` in CSS pixels of the canvas that panels lie over. The view is
 *   centred in what is left. It is read again on every `update` and change of size.
 * - `activate({ station })` on a tap, `activate(null)` on empty water or Reset. `highlight(id)` marks a button ('' for
 *   none).
 * - `ready()` once the island can be drawn. `lost()` when it no longer can: `data-isle` is gone by then and nothing
 *   more is drawn. If the context comes back `ready()` is called again, and it waits for another `show()`.
 */
export function makeIsle({ canvas, horizon, host, tip, reset, activate, label, highlight, quality, ready, lost, inset }) {
  const media = matchMedia('(prefers-reduced-motion: reduce)');
  const dialog = host.closest('dialog');
  const over = new AbortController(), { signal } = over;
  const due = createFrameGate();
  let stage = null, attempt = 0, again = false, visit = isleVisit(null), active = false, loading = false, failed = '', told = false, gone = false;
  let frame = 0, stamp = 0, time = 1.8;
  let target = null, view = null, yaw = 0, tilt = 0, drag = null, dragged = false;
  let hot = '', marked = '', pointer = null;
  let rising = null, landing = null, expected = false;
  let begun = false, dirty = false, aimed = false, width = 0, height = 0, density = 0, placed = '';
  const size = new ResizeObserver(() => request(true));

  const still = () => media.matches;
  function box() {
    const { top = 0, right = 0, bottom = 0, left = 0 } = inset?.() ?? {};
    return { w: width, h: height, top, right, bottom, left };
  }
  function aim() {
    aimed = true;
    reset.hidden = !(yaw || tilt || visit.look);
  }
  function centre() {
    yaw = tilt = 0;
    aim();
  }
  function request(resize = false) {
    if (resize) dirty = true;
    if (!active || !stage || frame || document.hidden || dialog && !dialog.open) return;
    frame = requestAnimationFrame(paint);
  }
  function stop() {
    cancelAnimationFrame(frame);
    frame = stamp = 0;
  }
  function leave() {
    active = false;
    stop();
    settle();
    size.disconnect();
    delete host.dataset.isle;
    width = height = density = 0;
    view = target = null;
    placed = '';
  }

  /** `back`: whether to stand ready again if the context is restored. */
  let back = false;
  function fail(why) {
    if (gone || failed) return;
    failed = why;
    attempt++;
    // (Out of sight too, behind a page with a picture of its own: the host waits to hear that it is there again.)
    back = why === 'context';
    leave();
    stage?.dispose();
    stage = null;
    if (why !== 'context') restCanvas(canvas);
    told = false;
    lost?.();
  }
  async function load() {
    if (loading) again = true;
    if (stage || loading || failed || gone) return;
    loading = true;
    const mine = ++attempt;
    /** The page may take a tap or draw something else here. False if this is no longer wanted. */
    const breath = async (ms = 0) => {
      await new Promise((r) => setTimeout(r, ms));
      return mine === attempt && !gone;
    };
    let made = null;
    try {
      const options = { alpha: true, antialias: quality().antialias, stencil: false, powerPreference: 'low-power' };
      begun = true;
      const context = canvas.getContext('webgl2', options);
      if (!context) { fail('webgl'); return; }
      early = null; // (it is wanted now, whoever asked for it first)
      const [api, parts] = await fetchIsle();
      if (mine !== attempt || gone || context.isContextLost()) return;
      made = api.createStage(canvas, context, parts, quality(), () => breath(12));
      if (!await breath()) return;
      made.update(visit);
      if (!await breath()) return;
      // Behind the picture the host still shows.
      await made.warm(breath);
      if (mine !== attempt || gone) return;
      made.update(visit); // (it may have changed since)
      stage = made;
      if (active) mount();
      if (!told) { told = true; ready?.(); }
    } catch (error) {
      // (Closed or lost meanwhile, nobody is waiting for it.)
      if (mine === attempt && !gone) {
        console.warn('Lantern Isle: showing the ordinary dock.', error);
        fail('load');
      }
    } finally {
      if (made !== stage) made?.dispose();
      loading = false;
      // Asked again meanwhile: the context was lost and has come back.
      if (again) { again = false; load(); }
    }
  }
  function mount() {
    host.dataset.isle = '';
    horizon.dataset.sky = visit.sky.name;
    size.observe(canvas);
    land();
    request(true);
  }
  /** The ship comes in once for each arrival, however often the island is hidden and shown. */
  function land() {
    if (!expected) return;
    expected = false;
    if (!still() && !visit.look) landing = { t: 0 };
  }
  function berth() {
    if (!landing) return;
    landing = null;
    view = null;
    request(true);
  }

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    const ratio = Math.min(devicePixelRatio || 1, quality().glMaxDpr, 2, Math.sqrt(1450000 / (w * h)));
    if (w && h && (width !== w || height !== h || density !== ratio)) {
      stage.setSize(w, h, ratio);
      if (view === target) view = null; // (at rest: stay on the place, don't travel to it again)
    }
    width = w;
    height = h;
    density = ratio;
    dirty = false;
    aimed = true;
  }
  function pose() {
    const f = framing(visit);
    f.yaw += yaw;
    f.pitch = Math.max(.13, f.pitch + tilt);
    return fit(f, box());
  }
  function hang() {
    const at = backdrop(view, { w: width, h: height });
    stage.sky(at.sun, at.line);
    const px = (n) => n.toFixed(1) + 'px';
    const move = `translate3d(${px(at.left)}, ${px(at.top)}, 0)`;
    if (placed === move + at.width) return;
    placed = move + at.width;
    Object.assign(horizon.style, { inset: '0 auto auto 0', maxWidth: 'none', width: px(at.width), height: px(at.height), transform: move });
  }

  function paint(now) {
    frame = 0;
    if (!active || !stage || document.hidden || dialog && !dialog.open) return;
    // At rest under another modal there is nothing to present.
    if ([...document.querySelectorAll('dialog[open]:modal')].some((d) => !d.contains(canvas))) {
      stamp = 0;
      return;
    }
    const moving = view !== target || !!rising || !!landing;
    if (!due(now, cairnFps(quality(), moving)) && !dirty && !aimed && stamp && !still()) { request(); return; }
    const dt = stamp ? Math.min(.095, (now - stamp) / 1000) : 0;
    stamp = now;
    if (!still()) time += dt;
    if (dirty) resize();
    if (!width || !height) return;
    if (aimed) {
      const next = pose();
      // (Told of the same place again, stay at rest.)
      if (JSON.stringify(next) !== JSON.stringify(target)) target = next;
      aimed = false;
    }
    const before = view;
    if (landing) {
      landing.t = still() ? 1 : Math.min(1, landing.t + dt / ARRIVAL);
      const k = landing.t * landing.t * (3 - 2 * landing.t), from = landfall(target);
      const mix = (a, b) => a + (b - a) * k;
      view = {
        centre: target.centre.map((n, i) => mix(from.centre[i], n)),
        zoom: mix(from.zoom, target.zoom), yaw: mix(from.yaw, target.yaw), pitch: mix(from.pitch, target.pitch),
      };
      stage.berth(landing.t);
      if (landing.t === 1) { landing = null; view = target; }
    } else {
      stage.berth(1);
      view = still() ? target : approachCamera(view, target, dt, false);
    }
    const turned = view !== before || !placed;
    if (turned) {
      stage.view(view, box());
      hang();
    }
    if (rising) {
      rising.t = still() ? 1 : Math.min(1, rising.t + dt / RISE);
      stage.rise(rising.gain, rising.t);
      if (rising.t === 1) rising = null;
    }
    if (pointer && !drag && !landing) {
      const { x, y } = pointer;
      pointer = null;
      hover(pick(x, y), x, y);
    }
    stage.draw(time, quality(), turned || !!rising);
    if (!still()) request();
  }

  function pick(x, y, slack = 0) {
    const r = canvas.getBoundingClientRect();
    return nearest((dx, dy) => destination(stage.hit((x + dx - r.left) / r.width, (y + dy - r.top) / r.height), visit), slack);
  }
  function hover(item, x, y) {
    const id = item?.station ?? '';
    if (id !== hot) {
      hot = id;
      stage?.highlight(hot || marked);
      canvas.classList.toggle('can-visit', !!id);
      highlight?.(id);
    }
    tip.hidden = !item;
    if (!item) return;
    const text = label(item);
    if (tip.textContent !== text) tip.textContent = text;
    const room = canvas.parentElement.getBoundingClientRect();
    tip.style.left = Math.max(4, Math.min(room.width - tip.offsetWidth - 6, x - room.left + 12)) + 'px';
    tip.style.top = Math.max(3, y - room.top - tip.offsetHeight - 13) + 'px';
  }
  /** Leave nothing half done: no drag, no building half risen, no ship half in. */
  function settle() {
    pointer = drag = null;
    if (rising) stage?.rise(rising.gain, 1);
    if (landing) stage?.berth(1);
    rising = landing = null;
    canvas.classList.remove('turning');
    hover(null);
  }

  const on = (where, type, act, options) => where.addEventListener(type, act, { signal, ...options });
  canvas.style.touchAction = 'none';
  on(canvas, 'pointerdown', (e) => {
    if (!stage || e.button !== 0 || !e.isPrimary) return;
    dragged = !!landing;
    if (landing) { berth(); return; } // (that tap only ends the scene)
    drag = { x: e.clientX, y: e.clientY, yaw, tilt };
    try { canvas.setPointerCapture(e.pointerId); } catch { /* a pointer that has already gone */ }
  });
  on(canvas, 'pointermove', (e) => {
    if (!stage || !e.isPrimary) return;
    if (drag) {
      if (!width || !height) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!dragged && Math.hypot(dx, dy) < 6) return;
      if (!dragged) {
        dragged = true;
        pointer = null;
        hover(null);
        canvas.classList.add('turning');
      }
      // (By the free part, so a wide canvas under a panel turns no slower.)
      const { left, right } = box();
      yaw = Math.max(-TURN, Math.min(TURN, drag.yaw - dx / Math.max(1, width - left - right) * 2.2));
      tilt = Math.max(TIP[0], Math.min(TIP[1], drag.tilt + dy / height * .8));
      aim();
    } else if (e.pointerType === 'mouse') pointer = { x: e.clientX, y: e.clientY };
    request();
  });
  on(canvas, 'lostpointercapture', () => { drag = null; canvas.classList.remove('turning'); });
  on(canvas, 'pointerleave', () => { pointer = null; hover(null); request(); });
  on(canvas, 'click', (e) => {
    if (!stage || dragged) return;
    const found = pick(e.clientX, e.clientY, e.pointerType === 'mouse' ? 0 : NEAR);
    if (found) activate(found);
    else home();
  });
  function home() {
    centre();
    request();
    activate(null);
  }
  on(reset, 'click', home);
  // After a swipe the browser can deliver the next touch without a click: take a single tap on Reset directly, and its
  // click with it, so the canvas underneath cannot be picked (as the Cairn does).
  let press = null;
  on(reset, 'touchstart', (e) => { press = e.touches.length === 1 ? e.touches[0] : null; }, { passive: true });
  on(reset, 'touchcancel', () => { press = null; });
  on(reset, 'touchend', (e) => {
    const start = press, end = e.changedTouches[0];
    press = null;
    if (!start || e.touches.length || start.identifier !== end.identifier ||
      Math.hypot(end.clientX - start.clientX, end.clientY - start.clientY) >= 8) return;
    e.preventDefault();
    home();
  }, { passive: false });
  on(canvas, 'webglcontextlost', (e) => { e.preventDefault(); fail('context'); });
  on(canvas, 'webglcontextrestored', () => { failed = ''; if (back) load(); });
  on(document, 'keydown', berth, { capture: true });
  on(document, 'visibilitychange', () => document.hidden ? stop() : request(true));
  on(document, 'close', () => request(true), { capture: true });
  on(media, 'change', () => { if (still()) berth(); aim(); request(true); });

  return {
    /** Fetch the model and set the stage without showing it. */
    prepare: load,
    show() {
      if (gone || active) return;
      if (failed === 'load') failed = ''; // (a download that failed may be asked for again)
      if (failed) return;
      active = true;
      centre();
      if (stage) { stage.update(visit); mount(); } else load();
    },
    /** Off the page for a while: the picture's memory goes back, some 50 MB on a big screen; the model stays. */
    hide() {
      if (!active) return;
      leave();
      stage?.rest();
    },
    update(next) {
      const before = visit;
      visit = next;
      if (next.arriving && !before.arriving) expected = true;
      if (before.look !== next.look || before.open !== next.open) {
        if (before.look !== next.look) yaw = tilt = 0;
        const cut = !!landing;
        settle();
        if (cut) view = null;
      }
      aim();
      if (!stage) return;
      stage.update(next);
      if (!active) return;
      if (horizon.dataset.sky !== next.sky.name) horizon.dataset.sky = next.sky.name;
      land();
      const gain = still() ? null : celebration(before, next);
      if (gain) {
        if (rising) stage.rise(rising.gain, 1);
        rising = { gain, t: 0 };
      }
      request(true);
    },
    /** Light a place up while its button is pointed at or focused; '' or null for none. */
    focus(id) {
      if (marked === (id || '')) return;
      marked = id || '';
      stage?.highlight(hot || marked);
      request(still());
    },
    /** For good: the canvas's context ends with it. */
    dispose() {
      if (gone) return;
      leave();
      gone = true;
      over.abort();
      stage?.dispose();
      stage = null;
      if (begun) dropCanvas(canvas); // (else it would make a context only to end it)
    },
  };
}
