import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dropCanvas, restCanvas } from '../src/render/freeCanvas.js';

const canvasWith = (gl) => ({ width: 1170, height: 2532, getContext: (type) => (type === 'webgl2' ? gl : null) });

test('a closed view gives its picture back, and one done with for good its context too', () => {
  let lost = 0;
  const gl = { isContextLost: () => lost > 0, getExtension: (name) => (name === 'WEBGL_lose_context' ? { loseContext: () => { lost++; } } : null) };
  const kept = canvasWith(gl);
  restCanvas(kept);
  assert.deepEqual([kept.width, kept.height, lost], [1, 1, 0], 'it can be drawn on again');
  const done = canvasWith(gl);
  dropCanvas(done);
  dropCanvas(done);
  assert.deepEqual([done.width, done.height, lost], [1, 1, 1], 'let go once');
  dropCanvas(canvasWith(null)); // (a 2D canvas, or no WebGL)
  dropCanvas(canvasWith({ isContextLost: () => false, getExtension: () => null }));
});
