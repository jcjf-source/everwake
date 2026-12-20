import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCrossingVeil } from '../src/ui/crossingVeil.js';

function setup(t, motion = true) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const parts = { '.crossing__words': {}, '.crossing__kicker': {}, '.crossing__sub': {} };
  const dialog = Object.assign(new EventTarget(), {
    open: false, dataset: {},
    querySelector: (selector) => parts[selector],
    style: { setProperty(key, value) { this[key] = value; } },
    showModal() { this.open = true; },
    close() { this.open = false; },
  });
  return { dialog, parts, veil: createCrossingVeil(dialog, { motion }) };
}

test('a waystone holds the screen for its animation, or a shorter reading time with reduced motion', async (t) => {
  let motion = true;
  const { dialog, veil } = setup(t, () => motion);
  const crossing = veil.waystone();
  const ms = parseFloat(dialog.style['--waystone-ms']);
  assert.equal(dialog.dataset.phase, 'waystone');
  t.mock.timers.tick(ms - 1);
  await Promise.resolve();
  assert.ok(veil.isOpen);
  t.mock.timers.tick(1);
  await crossing;
  assert.ok(!veil.isOpen);

  motion = false;
  const still = veil.waystone();
  assert.ok(veil.isOpen);
  t.mock.timers.tick(ms - 1);
  await Promise.resolve();
  assert.ok(!veil.isOpen);
  await still;
});

test('a tap finishes the crossing on release so it cannot also press Continue', async (t) => {
  const { dialog, veil } = setup(t);
  const crossing = veil.waystone();
  dialog.dispatchEvent(new Event('pointerdown'));
  await Promise.resolve();
  assert.ok(veil.isOpen);
  dialog.dispatchEvent(new Event('click'));
  await crossing;
  assert.ok(!veil.isOpen);
});

test('skipping a waystone consumes the key and leaves the veil free for the next departure', async (t) => {
  const { dialog, veil, parts } = setup(t);
  const crossing = veil.waystone();
  const press = (key) => dialog.dispatchEvent(Object.assign(new Event('keydown', { cancelable: true }), { key }));
  assert.ok(press('Tab'));
  assert.ok(!press('Enter'));
  await crossing;
  assert.ok(!veil.isOpen);

  const cover = veil.cover('Entering the Outer Wilds', { kicker: 'Expedition 2' });
  assert.equal(dialog.dataset.phase, 'dark');
  assert.equal(parts['.crossing__kicker'].textContent, 'Expedition 2');
  assert.equal(parts['.crossing__words'].textContent, 'Entering the Outer Wilds');
  t.mock.timers.runAll();
  await cover;
  assert.ok(veil.isOpen);
});
