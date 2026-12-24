import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dropCanvas, emptyPoseBuffers, restCanvas } from '../src/render/freeCanvas.js';
import { buildModel } from '../src/render/figureModels.js';
import { wandererColours } from '../src/render/wandererLook.js';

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

test('a model’s poses are not left lying in the vertex buffers', () => {
  const geometry = buildModel(wandererColours().model);
  const poses = geometry.morphAttributes.position;
  assert.ok(poses.length > 0);
  const sent = [];
  emptyPoseBuffers(geometry, { ARRAY_BUFFER: 1, STATIC_DRAW: 2, bufferData: (...args) => sent.push(args) });
  for (const pose of poses) pose.onUploadCallback(); // (what three calls once a buffer has been filled)
  assert.equal(sent.length, poses.length);
  assert.ok(sent.every(([target, size]) => target === 1 && size === 1));
  assert.ok(poses.every((p) => p.array.length > 1), 'the model itself keeps them');
});
