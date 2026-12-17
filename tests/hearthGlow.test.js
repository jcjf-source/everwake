import { test } from 'node:test';
import assert from 'node:assert/strict';
import { drawSanctuary, glowPixels, GLOW_SPRITE_PX } from '../src/render/terrainArt.js';

const at = (data, px, x, y) => [...data.subarray((y * px + x) * 4, (y * px + x) * 4 + 4)];

test('the hearth glow is clear at its rim and in its corners, so its square never shows', () => {
  for (const glowOnly of [false, true]) {
    const px = GLOW_SPRITE_PX;
    const data = glowPixels(px, glowOnly);
    assert.equal(data.length, px * px * 4);
    for (let i = 0; i < px; i++) {
      for (const [x, y] of [[i, 0], [i, px - 1], [0, i], [px - 1, i]]) assert.ok(at(data, px, x, y)[3] <= 1, `edge ${x},${y}`);
    }
    assert.equal(at(data, px, 0, 0)[3], 0);
  }
});

test('the full glow is brightest at the hearth; the faint one brightest part way out', () => {
  const px = 64;
  const mid = px / 2;
  const full = glowPixels(px, false);
  assert.ok(Math.abs(at(full, px, mid, mid)[3] - 0.46 * 255) < 4);
  assert.ok(at(full, px, mid + 16, mid)[3] < at(full, px, mid, mid)[3]);
  const faint = glowPixels(px, true);
  const centre = at(faint, px, mid, mid)[3];
  const ring = at(faint, px, mid + Math.round(mid * 0.55), mid)[3];
  assert.ok(Math.abs(centre - 0.04 * 255) < 3);
  assert.ok(Math.abs(ring - 0.14 * 255) < 3);
  assert.ok(ring > centre);
  // Warm gold throughout.
  const [r, g, b] = at(faint, px, mid + 10, mid);
  assert.ok(r > g && g > b);
});

test('on a page the glow is drawn as a picture made once, with no gradient', () => {
  const made = [];
  const calls = [];
  globalThis.document = {
    createElement: () => {
      const c = {
        width: 0, height: 0,
        getContext: () => ({
          createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
          putImageData: (image) => { c.image = image; },
        }),
      };
      made.push(c);
      return c;
    },
  };
  const ctx = {
    drawImage: (...a) => calls.push(a),
    createRadialGradient: () => assert.fail('a gradient was made'),
    beginPath() {}, arc() {}, fill() {}, stroke() {},
  };
  const view = { size: 28, originX: 0, originY: 0 };
  try {
    drawSanctuary(ctx, view, { q: 0, r: 0 }, { glowOnly: true });
    drawSanctuary(ctx, view, { q: 0, r: 0 }, { glowOnly: true });
  } finally { delete globalThis.document; }
  assert.equal(made.length, 1, 'the sprite is made once');
  assert.equal(made[0].width, GLOW_SPRITE_PX);
  assert.ok(made[0].image.data.some((v) => v > 0));
  assert.equal(calls.length, 2);
  const [sprite, x, y, w, h] = calls[0];
  assert.equal(sprite, made[0]);
  assert.ok(Math.abs(w - 28 * 2.45 * 2) < 1e-9 && w === h);
  assert.ok(Number.isFinite(x) && Number.isFinite(y));
});
