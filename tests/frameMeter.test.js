import { test } from 'node:test';
import assert from 'node:assert/strict';
import { frameSamples } from '../src/ui/frameMeter.js';

test('map frame meter counts distinct draws, drops long pauses and reports the slow end of frame gaps', () => {
  const samples = [];
  const tick = frameSamples((...values) => samples.push(values));
  for (let i = 0; i <= 20; i++) { tick(i * 50); tick(i * 50); }
  tick(1050);
  tick(5000);
  for (let i = 1; i <= 16; i++) tick(5000 + i * 50);
  tick(5900);
  tick(6000);
  assert.deepEqual(samples, [[20, 50], [18, 100]]);
});
