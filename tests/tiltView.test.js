import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createTiltView, project, unproject, pickHex, tiltVisibleHexes, hexTopCentre,
  zoomAtTilt, panByTilt, makeHeightAt, terrainHeight, UNKNOWN_HEIGHT, SLAB,
} from '../src/render/tiltView.js';
import { createCamera, centerOnHex, BASE_HEX_SIZE } from '../src/render/camera.js';
import { hexToScreen, screenToHex, visibleHexes } from '../src/render/gridView.js';
import { hex, hexToPixel, hexEquals, hexesInRange } from '../src/world/hex.js';
import { FOG } from '../src/world/mapMemory.js';

const W = 900;
const H = 600;
const cam = createCamera({ x: 40, y: -30, zoom: 1.3 });

test('the camera centre is shown at the viewport centre, at ground level', () => {
  const v = createTiltView(cam, W, H);
  const p = project(v, cam.x, cam.y, 0);
  assert.ok(Math.abs(p.x - W / 2) < 1e-9 && Math.abs(p.y - H / 2) < 1e-9);
  assert.equal(p.s, 1);
});

test('near rows are larger and lower on screen than far ones; height lifts a point', () => {
  const v = createTiltView(cam, W, H);
  const far = project(v, cam.x, cam.y - 100, 0);
  const near = project(v, cam.x, cam.y + 100, 0);
  assert.ok(near.s > 1 && far.s < 1);
  assert.ok(near.y > far.y);
  assert.ok(project(v, cam.x, cam.y, 10).y < project(v, cam.x, cam.y, 0).y);
});

test('unproject inverts project at any height', () => {
  const v = createTiltView(cam, W, H);
  for (const [x, y, z] of [[0, 0, 0], [120, -80, 9], [-200, 150, 23], [33, 260, 0]]) {
    const p = project(v, x, y, z);
    const back = unproject(v, p.x, p.y, z);
    assert.ok(Math.abs(back.x - x) < 1e-6 && Math.abs(back.y - y) < 1e-6, `${x},${y},${z}`);
  }
});

test('on flat ground, a tap on a hex centre picks that hex', () => {
  const v = createTiltView(cam, W, H, () => 0);
  for (const h of hexesInRange(hex(1, -1), 3)) {
    const c = hexTopCentre(v, h);
    assert.ok(hexEquals(pickHex(v, c.x, c.y), h), `${h.q},${h.r}`);
  }
});

test('a raised hex covers the hex behind it, top and sides', () => {
  const front = hex(0, 1);
  const back = hex(0, 0);
  const heightAt = (h) => (hexEquals(h, front) ? 40 : 0);
  const v = createTiltView(createCamera({ zoom: 1.5 }), W, H, heightAt);
  // The front hex's raised top is drawn over the back hex's ground centre.
  const backCentre = project(v, hexToPixel(back, BASE_HEX_SIZE).x, hexToPixel(back, BASE_HEX_SIZE).y, 0);
  const frontTop = hexTopCentre(v, front);
  assert.ok(frontTop.y < backCentre.y + 20);
  assert.ok(hexEquals(pickHex(v, frontTop.x, frontTop.y), front));
  // A point on its near side face also picks it.
  const side = project(v, hexToPixel(front, BASE_HEX_SIZE).x, hexToPixel(front, BASE_HEX_SIZE).y + BASE_HEX_SIZE * 0.9, 20);
  assert.ok(hexEquals(pickHex(v, side.x, side.y), front));
});

test('hexes that do not exist are never picked over ones that do', () => {
  const v = createTiltView(cam, W, H, () => 9, (h) => h.r <= 0);
  const c = hexTopCentre(v, hex(0, 1));
  const picked = pickHex(v, c.x, c.y, (h) => h.r <= 0);
  assert.ok(picked.r <= 1);
});

test('gridView helpers hand off to the tilted view, and stay flat otherwise', () => {
  const v = createTiltView(cam, W, H, () => SLAB);
  const h = hex(2, -1);
  assert.deepEqual(hexToScreen(v, h), hexTopCentre(v, h));
  const c = hexToScreen(v, h);
  assert.ok(hexEquals(screenToHex(v, c.x, c.y), h));
  const flat = { originX: 100, originY: 50, size: 20 };
  assert.deepEqual(hexToScreen(flat, hex(0, 0)), { x: 100, y: 50 });
});

test('every hex whose centre is on screen is listed as visible', () => {
  const v = createTiltView(centerOnHex(createCamera({ zoom: 0.8 }), hex(3, 2)), W, H, () => 0);
  const listed = new Set(visibleHexes(v, W, H, () => true).map((h) => `${h.q},${h.r}`));
  let onScreen = 0;
  for (const h of hexesInRange(hex(3, 2), 30)) {
    const c = hexTopCentre(v, h);
    if (c.x >= 0 && c.x <= W && c.y >= 0 && c.y <= H) {
      onScreen++;
      assert.ok(listed.has(`${h.q},${h.r}`), `${h.q},${h.r} missing`);
    }
  }
  assert.ok(onScreen > 50);
  assert.ok(tiltVisibleHexes(v, () => true).length < onScreen * 3, 'not wildly more than on screen');
});

test('zooming keeps the ground point under the pinch fixed', () => {
  const c0 = createCamera({ x: 10, y: 20, zoom: 1 });
  const sx = 700;
  const sy = 420;
  const before = unproject(createTiltView(c0, W, H), sx, sy, 0);
  const c1 = zoomAtTilt(c0, 1.6, sx, sy, W, H);
  const after = unproject(createTiltView(c1, W, H), sx, sy, 0);
  assert.equal(c1.zoom, 1.6);
  assert.ok(Math.abs(before.x - after.x) < 1e-6 && Math.abs(before.y - after.y) < 1e-6);
});

test('a vertical drag moves the map with the finger at the centre', () => {
  const c0 = createCamera({ zoom: 1.2 });
  const c1 = panByTilt(c0, 0, 30);
  const p = project(createTiltView(c1, W, H), c0.x, c0.y, 0);
  assert.ok(Math.abs(p.y - (H / 2 + 30)) < 3, `moved to ${p.y}`);
});

test('unknown hexes all share one height, so the fog hides the terrain', () => {
  const tiles = { '0,0': 'mountains', '1,0': 'deepWater', '2,0': 'grassland' };
  const tileAt = (h) => ({ terrain: tiles[`${h.q},${h.r}`] ?? 'grassland' });
  const unknown = { stateAt: () => FOG.UNKNOWN };
  const known = { stateAt: () => FOG.VISIBLE };
  const hu = makeHeightAt(() => true, tileAt, unknown);
  const hk = makeHeightAt(() => true, tileAt, known);
  for (const k of Object.keys(tiles)) {
    const [q, r] = k.split(',').map(Number);
    assert.equal(hu(hex(q, r)), UNKNOWN_HEIGHT);
    assert.equal(hk(hex(q, r)), terrainHeight(tiles[k]));
  }
  assert.ok(terrainHeight('mountains') > terrainHeight('grassland'));
  assert.equal(terrainHeight('deepWater'), 0);
});
