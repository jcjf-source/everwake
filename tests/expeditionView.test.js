import test from 'node:test';
import assert from 'node:assert/strict';
import { horizonCrop } from '../src/render/horizon.js';
import { fieldNote } from '../src/ui/fieldNote.js';
import { mapShortcut } from '../src/ui/mapKeys.js';
import { attachPointerInput } from '../src/ui/pointerInput.js';

test('the horizon covers the screen with the landscape in proportion', () => {
  for (const [width, height] of [[320, 568], [844, 390], [2560, 1080], [800, 800]]) {
    const { x, y, w, h } = horizonCrop(width, height, 832, 466);
    assert.ok(x >= -1e-6 && y >= -1e-6);
    assert.ok(x + w <= 832.00001 && y + h <= 466.00001);
    assert.ok(Math.abs(w / h - width / height) < 0.00001);
    assert.ok(Math.abs(w - 832) < 1e-6 || Math.abs(h - 466) < 1e-6);
  }
});

test('inspection never looks underneath the fog or combines a sighting with terrain', () => {
  const h = { q: -5, r: 1 };
  const memory = { isKnown: () => false, isSighted: () => false };
  const fail = () => assert.fail('read hidden ground');
  const info = { memory, site: fail, ground: fail, notes: fail, sighted: fail };
  assert.equal(fieldNote(h, info), null);
  memory.isSighted = () => true;
  info.sighted = () => 'A tower';
  assert.equal(fieldNote(h, info).line, 'A tower');
  memory.isKnown = () => true;
  Object.assign(info, { site: () => 'Forest', from: { q: 0, r: 0 }, ground: () => ({ walkable: true, moveCost: 2 }), notes: () => ' · cover' });
  assert.deepEqual(fieldNote(h, info), { title: 'Forest', line: '5 hexes away · Move cost 2 · cover' });
});

test('map shortcuts never dispatch actions, interfere with browser chords or repeat dialogs', () => {
  assert.equal(mapShortcut({ key: 'M' }), 'map-button');
  for (const key of ['altKey', 'ctrlKey', 'metaKey', 'defaultPrevented', 'repeat', 'isComposing']) {
    assert.equal(mapShortcut({ key: 'm', [key]: true }), null);
  }
  assert.equal(mapShortcut({ key: '+', repeat: true }), 'zoom-in');
  for (const key of ['Enter', ' ', 'w', 'constructor']) assert.equal(mapShortcut({ key }), null);
});

test('touch inspection consumes the release, never a turn, and yields to panning and pinch', () => {
  const handlers = {};
  const canvas = {
    addEventListener: (name, fn) => { handlers[name] = fn; },
    getBoundingClientRect: () => ({ left: 0, top: 0 }),
    setPointerCapture: () => {},
  };
  const send = (name, pointerId = 1, clientX = 20) => handlers[name]({
    pointerType: 'touch', clientX, clientY: 55, pointerId, preventDefault() {},
  });
  const seen = [];
  attachPointerInput(canvas, {
    onTap: () => seen.push('tap'), onInspect: () => seen.push('inspect'), onHover() {},
    onPan: () => seen.push('pan'), onZoom() {},
  });
  const real = globalThis.setTimeout;
  const clear = globalThis.clearTimeout;
  let due = null;
  try {
    globalThis.setTimeout = (fn) => { due = fn; return 1; };
    globalThis.clearTimeout = () => { due = null; };
    send('pointerdown'); due(); send('pointerup');
    send('pointerdown'); send('pointerup'); due?.();
    send('pointerdown'); send('pointermove', 1, 60); due?.(); send('pointerup');
    send('pointerdown'); send('pointerdown', 2); due?.(); send('pointerup', 2); send('pointerup');
    send('pointerdown'); send('pointercancel'); due?.();
  } finally {
    globalThis.setTimeout = real;
    globalThis.clearTimeout = clear;
  }
  assert.deepEqual(seen, ['inspect', 'tap', 'pan']);
});

test('a finger the page never heard lift does not turn every later tap into a pinch', () => {
  const handlers = {};
  const seen = [];
  attachPointerInput({
    addEventListener: (name, fn) => { handlers[name] = fn; }, getBoundingClientRect: () => ({ left: 0, top: 0 }), setPointerCapture() {},
  }, { onTap: () => seen.push('tap'), onHover() {}, onPan: () => seen.push('pan'), onZoom: () => seen.push('zoom') });
  const send = (name, pointerId, isPrimary, clientX = 20) => handlers[name]({ pointerType: 'touch', isPrimary, clientX, clientY: 55, pointerId, preventDefault() {} });
  send('pointerdown', 1, true); // (and no pointerup)
  send('pointerdown', 2, true); send('pointerup', 2, true);
  assert.deepEqual(seen, ['tap']);
  // Two real fingers are still a pinch, and no tap.
  send('pointerdown', 3, true); send('pointerdown', 4, false, 90); send('pointermove', 4, false, 120);
  send('pointerup', 4, false); send('pointerup', 3, true);
  assert.deepEqual(seen, ['tap', 'pan', 'zoom']);
});
