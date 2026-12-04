import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  QUALITY_STORAGE_KEY, QUALITY_MODES, qualityProfile, lowerTier, resolveTier,
  createQualityController, createFrameGovernor,
} from '../src/core/quality.js';
import { weatherLook, blendLooks, drawWeatherBlend } from '../src/render/weatherArt.js';

test('quality tiers scale down pixel ratio, shadow size, shader detail and FPS smoothly', () => {
  const hi = qualityProfile('high', { coarse: false });
  const bal = qualityProfile('balanced', { coarse: true });
  const lo = qualityProfile('low', { coarse: true });
  assert.ok(hi.glMaxDpr > bal.glMaxDpr && bal.glMaxDpr > lo.glMaxDpr);
  assert.ok(hi.overlayMaxDpr >= bal.overlayMaxDpr && bal.overlayMaxDpr > lo.overlayMaxDpr);
  assert.ok(hi.ambientFps > bal.ambientFps && bal.ambientFps > lo.ambientFps);
  assert.ok(hi.shadowSize > bal.shadowSize && lo.shadowSize === 0);
  assert.ok(hi.waterQuality > bal.waterQuality && bal.waterQuality > lo.waterQuality);
  assert.equal(lo.sway2d, false);
  assert.equal(lowerTier('high'), 'balanced');
  assert.equal(lowerTier('balanced'), 'low');
  assert.equal(lowerTier('low'), null);
  assert.equal(resolveTier('auto', { coarse: false }), 'high');
  assert.equal(resolveTier('auto', { coarse: true }), 'balanced');
});

test('quality controller remembers manual choice and only steps down in Auto mode', () => {
  const store = new Map();
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  const changes = [];
  const q = createQualityController({ storage, coarse: false, onChange: (p, m) => changes.push([m, p.tier]) });
  assert.equal(q.mode, 'auto');
  assert.equal(q.tier, 'high');
  assert.equal(q.stepDown(), true);
  assert.equal(q.tier, 'balanced');
  assert.equal(q.stepDown(), true);
  assert.equal(q.tier, 'low');
  assert.equal(q.stepDown(), false);

  q.setMode('high');
  assert.equal(store.get(QUALITY_STORAGE_KEY), 'high');
  assert.equal(q.tier, 'high');
  assert.equal(q.stepDown(), false, 'manual mode is never overridden by auto step-down');

  const restored = createQualityController({ storage, coarse: true });
  assert.equal(restored.mode, 'high');
  assert.equal(restored.tier, 'high');
  for (const m of QUALITY_MODES) assert.equal(restored.setMode(m), m);
});

test('adaptive frame governor ignores isolated stalls and steps down on sustained slow frames', () => {
  let trips = 0;
  const gov = createFrameGovernor({ workBudgetMs: 20, windowSize: 10, slowRatio: 0.5, cooldownMs: 1000, onSlow: () => { trips++; } });
  // Fast frames: never trips.
  for (let i = 0; i < 30; i++) gov.record(i * 33, 4, 33.3);
  assert.equal(trips, 0);
  // A single tab-switch stall (2000 ms gap) resets the window instead of tripping.
  gov.record(3000, 30, 33.3);
  assert.equal(trips, 0);
  // Sustained slow frames trip once, then respect cooldown.
  let t = 3033;
  for (let i = 0; i < 12; i++, t += 33) gov.record(t, 28, 33.3);
  assert.equal(trips, 1);
  // During cooldown, slow frames do not immediately trip again.
  for (let i = 0; i < 12; i++, t += 33) gov.record(t, 28, 33.3);
  assert.equal(trips, 1);
  // After cooldown expires, sustained slow frames trip again.
  t += 1100;
  for (let i = 0; i < 12; i++, t += 33) gov.record(t, 28, 33.3);
  assert.equal(trips, 2);
});

test('single-pass blendLooks interpolates cleanly between any two weather looks', () => {
  assert.equal(weatherLook('clear'), null);
  assert.equal(blendLooks('clear', 'clear', 0.5), null);
  assert.deepEqual(blendLooks('clear', 'storm', 1), weatherLook('storm'));
  assert.deepEqual(blendLooks('fog', 'clear', 0), weatherLook('fog'));
  const mid = blendLooks('clear', 'storm', 0.5);
  assert.ok(mid.sky > 0.4 && mid.sky < 0.6);
  assert.ok(mid.drops > 0.4 && mid.drops < 0.6);
  assert.equal(mid.speed, weatherLook('storm').speed, 'rain keeps its pace while fading in');

  const calls = [];
  const ctx = new Proxy({}, {
    get: (_, k) => (['createLinearGradient', 'createRadialGradient'].includes(k)
      ? () => ({ addColorStop: () => {} })
      : () => { calls.push(k); }),
    set: () => true,
  });
  globalThis.Path2D ??= class { moveTo() {} lineTo() {} };
  drawWeatherBlend(ctx, 900, 600, 5, 'fog', 'storm', 0.5, { motion: true, rainScale: 0.5 });
  assert.ok(calls.includes('clearRect'));
});
