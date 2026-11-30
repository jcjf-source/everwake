/**
 * The wisp of mist that blows towards the cliff stair (render/wispArt.js): which way it goes on the
 * screen, when it comes, and that drawing one is safe at any age.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wayOnScreen, wispGap, drawWisp, WISP_FIRST, WISP_GAP } from '../src/render/wispArt.js';
import { TILT_SQUASH } from '../src/render/tiltView.js';
import { createWorld } from '../src/world/world.js';
import { WORLD } from '../src/data/expeditionTuning.js';

const near = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;

test('the way to the stair on screen: as the world lies on a flat view, turned and flattened on a tilted one', () => {
  const from = { q: 0, r: 0 };
  // East (q + 1) is to the right on a flat view.
  const east = wayOnScreen({}, from, { q: 4, r: 0 });
  assert.ok(near(east.x, 1) && near(east.y, 0));
  // A tilted view not turned: north (r - 1, up the screen) is up, and the ground is flattened top to bottom.
  const flat = { ca: 1, sa: 0 };
  const north = wayOnScreen(flat, from, { q: 2, r: -4 });
  assert.ok(near(north.x, 0) && north.y < 0);
  const diag = wayOnScreen(flat, from, { q: 2, r: -2 });
  const plain = wayOnScreen({}, from, { q: 2, r: -2 });
  assert.ok(Math.abs(diag.y / diag.x) < Math.abs(plain.y / plain.x), 'steeper ways are flattened');
  assert.ok(near(Math.abs(diag.y / diag.x), Math.abs(plain.y / plain.x) * TILT_SQUASH, 1e-9));
  // Turned a quarter: east is now down the screen.
  const turned = wayOnScreen({ ca: Math.cos(Math.PI / 2), sa: Math.sin(Math.PI / 2) }, from, { q: 4, r: 0 });
  assert.ok(near(turned.x, 0, 1e-9) && turned.y > 0);
  // Always a unit vector; none to where you stand.
  for (const w of [east, north, diag, turned]) assert.ok(near(Math.hypot(w.x, w.y), 1));
  assert.equal(wayOnScreen(flat, from, from), null);
});

test('from the sanctuary, the stair lies up and to the right on the map as it is first shown', () => {
  const world = createWorld('everwake', WORLD.radius);
  const way = wayOnScreen({ ca: 1, sa: 0 }, world.sanctuary, world.pass.at);
  assert.ok(way.x > 0 && way.y < 0, `${way.x}, ${way.y}`);
});

test('wisps come at irregular times in their ranges, the same for the same world', () => {
  const first = wispGap(42, 0);
  assert.ok(first >= WISP_FIRST[0] && first <= WISP_FIRST[1]);
  const gaps = Array.from({ length: 40 }, (_, n) => wispGap(42, n + 1));
  assert.ok(gaps.every((g) => g >= WISP_GAP[0] && g <= WISP_GAP[1]));
  assert.ok(new Set(gaps.map((g) => Math.round(g))).size > 10, 'not a steady beat');
  assert.deepEqual(gaps, Array.from({ length: 40 }, (_, n) => wispGap(42, n + 1)));
});

test('drawing a wisp: nothing before it starts or after it ends, faint strokes while it crosses, still or moving', () => {
  const strokes = [];
  const ctx = {
    save() {}, restore() {}, beginPath() {}, moveTo() {}, lineTo() {},
    stroke() { strokes.push(this.strokeStyle); },
    set strokeStyle(v) { this._s = v; }, get strokeStyle() { return this._s; },
    lineWidth: 1, lineCap: '', lineJoin: '',
  };
  const way = { x: 0.8, y: -0.6 };
  drawWisp(ctx, 800, 600, way, 0, 1);
  drawWisp(ctx, 800, 600, way, 1, 1);
  drawWisp(ctx, 800, 600, null, 0.5, 1);
  assert.equal(strokes.length, 0);
  for (const motion of [true, false]) {
    strokes.length = 0;
    drawWisp(ctx, 800, 600, way, 0.5, 7, { motion });
    assert.ok(strokes.length > 50);
    const alphas = strokes.map((s) => Number(s.match(/([\d.]+)\)$/)[1]));
    assert.ok(Math.max(...alphas) <= 0.2, 'never more than faint');
    assert.ok(Math.max(...alphas) > 0.05, 'but there');
  }
});
