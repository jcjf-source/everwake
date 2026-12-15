/**
 * The picture inside a cave or a ruin: what the HUD leaves free, how the place is fitted and composed in it, the
 * camera's follow and arrival (render/camera.js), and what is told over it: marks, eyes, the fall's shakes, words and
 * drawing.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../src/render/camera.js';
import * as tilt from '../src/render/tiltView.js';
import { hexToScreen } from '../src/render/gridView.js';
import { hex, hexDistance, hexEquals, hexNeighbors, hexesInRange } from '../src/world/hex.js';
import { markPresence } from '../src/render/interiorMarks.js';
import { steadyEyes } from '../src/render/interiorEyes.js';
import { drawCollapseMarks } from '../src/render/collapseMarks.js';
import { QUAKES, quakeOfFall } from '../src/ui/quake.js';
import { collapseReadout, collapseStepText } from '../src/ui/collapseText.js';

const box = (left, top, right, bottom) => ({ left, top, right, bottom });
/** The HUD's boxes as they stand on each screen. */
const SCREENS = {
  phone: [390, 844, { info: box(12, 11, 322, 57), pack: box(12, 785, 116, 834), zoom: box(156, 784, 378, 834), bar: box(12, 674, 378, 778), stack: box(12, 674, 378, 778) }],
  small: [360, 640, { info: box(12, 11, 292, 82), pack: box(12, 580, 116, 630), zoom: box(126, 580, 348, 630), bar: box(12, 466, 348, 574), stack: box(12, 466, 348, 574) }],
  land: [844, 390, { info: box(16, 10, 244, 132), pack: box(12, 240, 76, 380), zoom: box(740, 126, 832, 263), bar: box(150, 294, 694, 377), stack: box(150, 294, 694, 377) }],
  desktop: [1280, 800, { info: box(18, 72, 418, 183), pack: box(14, 306, 103, 494), zoom: box(1214, 249, 1266, 551), bar: box(313, 616, 967, 745), stack: box(313, 616, 967, 785) }],
};
const RADIUS = 5;
const floor = hexesInRange(hex(0, 0), RADIUS - 1);
const heightAt = () => 0;

/** The view of a place, the wanderer at `at`, with `known` hexes known. */
function compose(name, { at, known = floor, angle = 0, way = [], chambers = [] }) {
  const [w, h, hud] = SCREENS[name];
  const { free, foot } = C.insideFree(w, h, hud);
  const squash = C.insideSquash(free);
  const layout = { floor, chambers, has: (x) => hexDistance(hex(0, 0), x) <= RADIUS, isWalkable: () => true };
  const memory = { isKnown: (x) => known.some((k) => hexEquals(k, x)) };
  const points = C.insideInterest({ layout, memory, at, way, distance: hexDistance, neighbors: hexNeighbors });
  const base = C.createCamera({ zoom: C.insideZoom(free, squash), squash, angle, bounds: C.gridWorldBounds(RADIUS) });
  const cam = C.insideCamera(tilt, base, w, h, { at, radius: RADIUS, points, free, foot, heightAt });
  const view = tilt.createTiltView(cam, w, h, heightAt, layout.has);
  return { free, foot, cam, show: (x) => hexToScreen(view, x) };
}

test('inside: the free part of the screen is what the HUD leaves', () => {
  for (const [name, [w, h, hud]] of Object.entries(SCREENS)) {
    const { free, foot, safe } = C.insideFree(w, h, hud);
    assert.ok(free.left < free.right && free.top < free.bottom, name);
    assert.ok(free.bottom <= hud.bar.top && foot <= hud.stack.top, `${name}: over the bar`);
    assert.ok(safe.top >= hud.info.bottom && safe.bottom <= hud.bar.top, name);
  }
  const phone = C.insideFree(...SCREENS.phone).free;
  assert.deepEqual([phone.left, phone.right], [0, 390], 'a row of buttons at the foot takes no width');
  const desk = C.insideFree(...SCREENS.desktop).free;
  assert.deepEqual([desk.left, desk.right], [103, 1214], 'columns at the sides do');
  assert.deepEqual(C.insideFree(800, 600).free, box(0, 0, 800, 600), 'no HUD: all of it');
});

test('inside: a tall space is seen more steeply, and a hex is always big enough to tap', () => {
  const free = (name) => C.insideFree(...SCREENS[name]).free;
  assert.equal(C.insideSquash(free('desktop')), C.INSIDE_SQUASH.wide);
  assert.equal(C.insideSquash(free('phone')), C.INSIDE_SQUASH.tall);
  const hexW = Math.sqrt(3) * C.BASE_HEX_SIZE;
  for (const name of Object.keys(SCREENS)) {
    const px = C.insideZoom(free(name)) * hexW;
    assert.ok(px >= C.INSIDE_FIT.minHex - 1e-9 && px <= C.INSIDE_FIT.maxHex + 1e-9, `${name}: ${px}`);
  }
  assert.ok(Math.abs(C.insideZoom(box(0, 0, 50, 50)) * hexW - C.INSIDE_FIT.minHex) < 1e-9);
});

test('inside: the wanderer is in the free space wherever they stand, however the map is turned', () => {
  for (const name of Object.keys(SCREENS)) {
    for (const angle of [0, Math.PI / 3, Math.PI, 5]) {
      for (const at of floor) {
        const { free, foot, show } = compose(name, { at, angle });
        const p = show(at);
        assert.ok(p.x > free.left && p.x < free.right && p.y > free.top && p.y < foot, `${name} ${angle} ${at.q},${at.r}: ${p.x},${p.y}`);
      }
    }
  }
});

test('inside: the picture leans the way there is to go, and the way out of a fall is in view', () => {
  const at = hex(0, 0);
  const east = [0, 1, 2, 3].map((q) => hex(q, 0));
  const west = [0, 1, 2, 3].map((q) => hex(-q, 0));
  assert.ok(compose('desktop', { at, known: east }).show(at).x < compose('desktop', { at, known: west }).show(at).x - 20);
  for (const name of Object.keys(SCREENS)) {
    const from = hex(0, -2);
    const way = [0, 1, 2, 3, 4].map((i) => hex(0, -2 + i));
    const { free, foot, show } = compose(name, { at: from, way });
    const door = show(way[4]);
    assert.ok(door.x > free.left && door.x < free.right && door.y < foot, `${name}: ${door.x},${door.y}`);
  }
});

test('inside: what matters is the known floor, the way on, and a room still to open, the heart most', () => {
  const layout = { floor: [hex(0, 0), hex(1, 0), hex(2, 0)], chambers: [{ index: 0, at: hex(1, 0) }, { index: 1, at: hex(2, 0), heart: true }], has: (h) => h.r === 0 && h.q >= 0 && h.q <= 3, isWalkable: () => true };
  const scene = (o) => C.insideInterest({ layout, memory: { isKnown: (h) => h.q <= 2 }, at: hex(0, 0), distance: hexDistance, neighbors: hexNeighbors, ...o });
  const all = scene({});
  assert.equal(all.length, 1 + 3 + 2);
  assert.ok(all[5].w > all[4].w, 'the heart over a room');
  assert.ok(all[3].w > all[2].w, 'the edge of the dark over ground nearer by');
  assert.equal(scene({ opened: [{ chamber: 0 }] }).length, 5, 'an opened room counts no more than its floor');
  assert.ok(!C.insideInterest({ layout, memory: { isKnown: () => false }, at: hex(0, 0), distance: hexDistance, neighbors: hexNeighbors }).some((p) => p.h.q > 0), 'nothing unknown moves the camera: it would give the place away');
});

test('inside: the flat view is composed too', () => {
  const [w, h, hud] = SCREENS.desktop;
  const { free, foot } = C.insideFree(w, h, hud);
  const at = hex(2, 1);
  const cam = C.insideCamera(null, C.createCamera({ bounds: C.gridWorldBounds(RADIUS) }), w, h, { at, radius: RADIUS, points: [{ h: at, w: 1, near: true }], free, foot, heightAt });
  assert.ok([cam.x, cam.y, cam.zoom].every(Number.isFinite));
});

test('inside: the camera follows softly, and never goes past where it is going', () => {
  let s = { value: 0, vel: 0 };
  let last = 0;
  let first = null;
  for (let i = 0; i < 180; i++) {
    s = C.dampTo(s.value, 100, s.vel, 1 / 60);
    first ??= s.value;
    assert.ok(s.value >= last - 1e-9 && s.value <= 100.01, `${i}: ${s.value}`);
    last = s.value;
  }
  assert.ok(first < 2, 'it starts gently');
  assert.ok(last > 99.9, 'and gets there');
});

test('inside: the arrival starts wide, ends exactly on the picture, and only ever closes in', () => {
  const to = C.createCamera({ x: 40, y: -20, zoom: 1.5 });
  const from = { ...to, x: 20, y: -10, zoom: 1.5 * C.ARRIVE.wide };
  const a = C.arriveCamera(from, to, 0);
  assert.ok(Math.abs(a.zoom - from.zoom) < 1e-9 && a.x === from.x);
  const b = C.arriveCamera(from, to, C.ARRIVE.ms);
  for (const k of ['x', 'y', 'zoom']) assert.ok(Math.abs(b[k] - to[k]) < 1e-9, k);
  let z = 0;
  for (let ms = 0; ms <= C.ARRIVE.ms; ms += 50) { const c = C.arriveCamera(from, to, ms); assert.ok(c.zoom >= z); z = c.zoom; }
  assert.ok(C.ARRIVE.ms <= 1200, 'brief enough for the twentieth visit');
});

test('inside: a mark is quieter the nearer the wanderer is, and never gone', () => {
  assert.ok(markPresence(1) < markPresence(2) && markPresence(2) < markPresence(3));
  assert.ok(markPresence(0) > 0);
  assert.equal(markPresence(undefined), 1);
});

test('inside: eyes stay in the room they were in until another is clearly nearer', () => {
  const a = { chamber: 1, at: hex(4, 0), distance: 4, wary: false };
  const b = { chamber: 2, at: hex(-3, 0), distance: 3, wary: false };
  const opts = { at: hex(0, 0), holds: () => true };
  assert.equal(steadyEyes([a], [b], opts)[0].chamber, 1, 'one hex nearer is not enough');
  assert.equal(steadyEyes([a], [{ ...b, distance: 2 }], opts)[0].chamber, 2);
  assert.equal(steadyEyes([a], [b], { ...opts, holds: () => false })[0].chamber, 2, 'a room opened or lit lets go of them');
  assert.deepEqual(steadyEyes([a], [], opts), [], 'nothing there: nothing shown');
  assert.equal(steadyEyes([a], [{ ...b }], { ...opts, at: hex(3, 0) })[0].wary, true, 'near by, they narrow');
});

test('a fall shakes harder the nearer it is', () => {
  assert.deepEqual([null, 5, 3, 2, 1, 0, -1].map(quakeOfFall), ['tremor', 'tremor', 'tremor', 'near', 'near', 'heave', 'heave']);
  assert.ok(QUAKES.tremor < QUAKES.near && QUAKES.near < QUAKES.heave);
});

test('a fall in words: what to do first, and short', () => {
  const begun = collapseReadout([{ type: 'chamberEntered' }, { type: 'collapseBegins', kind: 'ruin', steps: 6 }]);
  assert.equal(begun, 'Run for the door: 6 steps · the floor falls behind you');
  assert.equal(collapseReadout([{ type: 'moved' }]), null);
  const view = { kind: 'cave', spare: 2 };
  assert.equal(collapseStepText([], view, { steps: 3 }), '3 steps to the mouth · 2 to spare');
  assert.match(collapseStepText([], { ...view, spare: 0 }, { steps: 1 }), /^The floor cracks under your feet · 1 step/);
  assert.match(collapseStepText([], { ...view, spare: null }, { here: true, steps: 0 }), /go out/);
  for (const spare of [null, 0, 3]) assert.ok(collapseStepText([{ type: 'collapseFell', ring: 0 }], { ...view, spare }, { steps: 9 }).length < 75);
});

test('a fall is drawn: moving with motion, still and the same each time without', () => {
  const calls = [];
  const grad = { addColorStop() {} };
  const ctx = new Proxy({}, {
    get: (o, k) => (k in o ? o[k] : (...a) => { calls.push([k, ...a.map((n) => (typeof n === 'number' ? Math.round(n * 100) : 0))]); return grad; }),
    set: (o, k, v) => { o[k] = v; return true; },
  });
  const view = tilt.createTiltView(C.createCamera({ zoom: 1.5 }), 800, 600, heightAt, () => true);
  const fall = { fallen: [hex(0, -3)], next: [hex(0, -2)], stages: [{ h: hex(0, -2), stage: 0 }, { h: hex(0, -1), stage: 1 }, { h: hex(0, 0), stage: 2 }], way: [hex(0, 0), hex(0, 1), hex(0, 2)], wait: 0, falling: true, spare: 1 };
  const draw = (o, f = fall) => { calls.length = 0; const moving = drawCollapseMarks(ctx, view, f, { place: 'a', ...o }); return { moving, calls: JSON.stringify(calls) }; };
  assert.equal(draw({ now: 100 }).moving, true);
  const s1 = draw({ now: 100, motion: false });
  const s2 = draw({ now: 5000, motion: false });
  assert.equal(s1.moving, false);
  assert.ok(s1.calls.length > 100);
  assert.equal(s1.calls, s2.calls);
  assert.notEqual(draw({ now: 100 }).calls, draw({ now: 400 }).calls);
  assert.equal(draw({}, null).moving, false);
});
