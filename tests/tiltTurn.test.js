import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createTiltView, project, unproject, pickHex, tiltVisibleHexes, hexTopCentre, rotateTilt, panByTilt, zoomAtTilt,
} from '../src/render/tiltView.js';
import { glClipMatrix, glToScreen } from '../src/render/glCamera.js';
import { createCamera, BASE_HEX_SIZE } from '../src/render/camera.js';
import { hex, hexToPixel, hexEquals, hexesInRange } from '../src/world/hex.js';
import { pinchTwist } from '../src/ui/pointerInput.js';

const W = 900;
const H = 600;
const base = createCamera({ x: 40, y: -30, zoom: 1.3 });
const turned = rotateTilt(base, 0.7);

test('rotateTilt keeps the angle within half a turn either way, and a full turn is no turn', () => {
  assert.equal(rotateTilt(base, 0), base);
  assert.ok(Math.abs(rotateTilt(base, Math.PI * 1.5).angle + Math.PI / 2) < 1e-9);
  let cam = base;
  for (let i = 0; i < 6; i++) cam = rotateTilt(cam, Math.PI / 3);
  assert.equal(cam.angle, 0);
});

test('a turned view keeps the camera centre in the middle, and unproject undoes project', () => {
  const v = createTiltView(turned, W, H);
  const c = project(v, turned.x, turned.y, 0);
  assert.ok(Math.abs(c.x - W / 2) < 1e-9 && Math.abs(c.y - H / 2) < 1e-9);
  for (const [dx, dy, z] of [[100, -60, 0], [-220, 140, 12], [5, 300, 0]]) {
    const p = project(v, turned.x + dx, turned.y + dy, z);
    const back = unproject(v, p.x, p.y, z);
    assert.ok(Math.abs(back.x - turned.x - dx) < 1e-6 && Math.abs(back.y - turned.y - dy) < 1e-6);
  }
});

test('a positive turn is clockwise on screen: ground near the viewer moves left', () => {
  const near = { x: base.x, y: base.y + 100 };
  const before = project(createTiltView(base, W, H), near.x, near.y, 0);
  const after = project(createTiltView(rotateTilt(base, 0.2), W, H), near.x, near.y, 0);
  assert.ok(after.x < before.x);
});

test('the WebGL matrix follows a turned view', () => {
  const v = createTiltView(turned, W, H);
  const m = glClipMatrix(v);
  for (const [dx, dy, z] of [[0, 0, 0], [120, -200, 0], [-300, 150, 23.4], [50, 80, 80]]) {
    const want = project(v, turned.x + dx, turned.y + dy, z);
    const got = glToScreen(m, v, (turned.x + dx) / BASE_HEX_SIZE, z / BASE_HEX_SIZE, (turned.y + dy) / BASE_HEX_SIZE);
    assert.ok(Math.abs(got.x - want.x) < 1e-6 && Math.abs(got.y - want.y) < 1e-6);
    assert.ok(got.depth > -1 && got.depth < 1);
  }
});

test('turned: every hex on screen is among the visible ones, and its top centre picks it', () => {
  for (const angle of [0.7, -2.1, Math.PI / 3, Math.PI]) {
    const cam = rotateTilt(base, angle);
    const heightAt = (h) => ((h.q * 3 + h.r * 5) % 4 === 0 ? 18 : 9);
    const v = createTiltView(cam, W, H, heightAt);
    const seen = tiltVisibleHexes(v, () => true);
    const centre = hex(0, 0);
    let onScreen = 0;
    for (const h of hexesInRange(centre, 14)) {
      const p = hexToPixel(h, BASE_HEX_SIZE);
      const at = project(v, p.x, p.y, 0);
      if (at.x < 0 || at.x > W || at.y < 0 || at.y > H) continue;
      onScreen++;
      assert.ok(seen.some((s) => hexEquals(s, h)), `visible ${h.q},${h.r} at ${angle}`);
    }
    assert.ok(onScreen > 20);
    assert.ok(seen.length < onScreen * 4, 'not far more than the screen shows');
    // Flat ground: the top centre of a hex picks that hex.
    const flat = createTiltView(cam, W, H, () => 9);
    for (const h of hexesInRange(centre, 3)) {
      const c = hexTopCentre(flat, h);
      assert.ok(hexEquals(pickHex(flat, c.x, c.y), h), `pick ${h.q},${h.r} at ${angle}`);
    }
  }
});

test('turned: a drag moves the ground with the pointer, and a zoom keeps the point under it', () => {
  const v = createTiltView(turned, W, H);
  const ground = unproject(v, 500, 380, 0);
  const panned = createTiltView(panByTilt(turned, 40, 0), W, H);
  const moved = project(panned, ground.x, ground.y, 0);
  assert.ok(moved.x > 500 + 30 && Math.abs(moved.y - 380) < 6);
  const zoomed = createTiltView(zoomAtTilt(turned, 1.4, 500, 380, W, H), W, H);
  const held = project(zoomed, ground.x, ground.y, 0);
  assert.ok(Math.abs(held.x - 500) < 1e-6 && Math.abs(held.y - 380) < 1e-6);
  assert.equal(zoomed.angle, v.angle);
});

test('pinchTwist: the turn of the line between two fingers, clockwise on screen positive', () => {
  const a = { x: 100, y: 100 };
  assert.ok(Math.abs(pinchTwist(a, { x: 200, y: 100 }, a, { x: 200, y: 110 }) - Math.atan2(10, 100)) < 1e-9);
  assert.equal(pinchTwist(a, { x: 200, y: 100 }, { x: 50, y: 100 }, { x: 250, y: 100 }), 0);
  assert.ok(pinchTwist(a, { x: 0, y: 99 }, a, { x: 0, y: 101 }) < 0);
});
