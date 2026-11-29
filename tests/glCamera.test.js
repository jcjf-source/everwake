import { test } from 'node:test';
import assert from 'node:assert/strict';
import { glClipMatrix, glToScreen } from '../src/render/glCamera.js';
import { createTiltView, project } from '../src/render/tiltView.js';
import { createCamera, BASE_HEX_SIZE } from '../src/render/camera.js';

const W = 900;
const H = 600;

test('the WebGL matrix puts world points where the tilted view does', () => {
  for (const cam of [createCamera({ x: 40, y: -30, zoom: 1.3 }), createCamera({ x: -700, y: 512, zoom: 0.6 })]) {
    const view = createTiltView(cam, W, H);
    const m = glClipMatrix(view);
    for (const [dx, dy, z] of [[0, 0, 0], [120, -200, 0], [-300, 150, 23.4], [50, 80, 80], [-10, -400, 9]]) {
      const wx = cam.x + dx;
      const wy = cam.y + dy;
      const want = project(view, wx, wy, z);
      const got = glToScreen(m, view, wx / BASE_HEX_SIZE, z / BASE_HEX_SIZE, wy / BASE_HEX_SIZE);
      assert.ok(Math.abs(got.x - want.x) < 1e-6 && Math.abs(got.y - want.y) < 1e-6, `${dx},${dy},${z}`);
      assert.ok(got.depth > -1 && got.depth < 1);
    }
  }
});

test('depth: nearer rows are in front, and a raised point hides the ground behind it', () => {
  const cam = createCamera({ x: 0, y: 0, zoom: 1 });
  const view = createTiltView(cam, W, H);
  const m = glClipMatrix(view);
  const far = glToScreen(m, view, 0, 0, -3);
  const near = glToScreen(m, view, 0, 0, 3);
  assert.ok(near.depth < far.depth);
  // A point two hex sizes up, and the ground point shown at the same pixel (it lies farther off).
  const top = glToScreen(m, view, 1, 2, 2);
  let lo = -40;
  let hi = 2;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (glToScreen(m, view, 1, 0, mid).y < top.y) lo = mid; else hi = mid;
  }
  const behind = glToScreen(m, view, 1, 0, lo);
  assert.ok(Math.abs(behind.y - top.y) < 1e-3);
  assert.ok(top.depth < behind.depth);
});
