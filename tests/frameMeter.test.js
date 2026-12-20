import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFrameMeter, frameSamples } from '../src/ui/frameMeter.js';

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

function setup(storage, debug = false) {
  const button = {
    setAttribute(name, value) { this[name] = value; },
    addEventListener(name, listener) { this[name] = listener; },
  };
  const display = {};
  const quality = { tier: 'high' };
  const meter = createFrameMeter({ button, display, quality, renderer: 'GL', storage, debug });
  return { button, display, quality, meter };
}

test('the FPS setting remembers clicks, stops sampling when off and restarts with a fresh sample', () => {
  const prefs = new Map();
  const storage = { getItem: (key) => prefs.get(key), setItem: (key, value) => prefs.set(key, value) };
  const { button, display, quality, meter } = setup(storage);
  assert.deepEqual([button.textContent, button['aria-pressed'], display.hidden, meter.tick], ['Off', 'false', true, null]);
  button.click();
  assert.deepEqual([button.textContent, button['aria-pressed'], display.hidden], ['On', 'true', false]);
  assert.equal(setup(storage).display.hidden, false);
  meter.tick(0);
  meter.tick(500);
  button.click();
  assert.equal(meter.tick, null);
  assert.equal(setup(storage).display.hidden, true);
  button.click();
  meter.tick(1000);
  assert.match(display.textContent, /Measuring/);
  quality.tier = 'balanced';
  for (let i = 1; i <= 20; i++) meter.tick(1000 + i * 50);
  assert.equal(display.textContent, 'GL balanced · 20 fps · p95 50 ms');
});

test('debug=fps can be switched off and blocked storage does not prevent toggling', () => {
  const blocked = () => { throw new Error('blocked'); };
  const { button, display } = setup({ getItem: blocked, setItem: blocked }, true);
  assert.equal(display.hidden, false);
  button.click();
  assert.equal(display.hidden, true);
  button.click();
  assert.equal(display.hidden, false);
});
