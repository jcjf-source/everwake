import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFrameTurn } from '../src/core/frameTurn.js';

/** A turn-taker on a display of its own: `step(now)` is one frame. */
function display() {
  let asked = [];
  const failed = [];
  const t = createFrameTurn((fn) => asked.push(fn), (err) => failed.push(err.message));
  return { ...t, failed, step(now = 0) { const due = asked; asked = []; for (const f of due) f(now); return due.length; } };
}

test('what is asked for runs in order on the next frame, and what is asked meanwhile on the one after', () => {
  const d = display();
  const log = [];
  d.onFrame((now) => { log.push(`a${now}`); d.onFrame((n) => log.push(`again${n}`)); });
  d.onFrame((now) => log.push(`b${now}`));
  assert.equal(d.step(16), 1, 'one callback of the browser for all of them');
  assert.deepEqual(log, ['a16', 'b16']);
  d.step(32);
  assert.deepEqual(log, ['a16', 'b16', 'again32']);
  assert.equal(d.step(48), 0, 'nothing asked, nothing runs');
});

test('a job for the end of the frame is done once, after everything, however often it is asked for', () => {
  const d = display();
  const log = [];
  const paint = () => log.push('paint');
  d.onFrame(() => { log.push('repaint'); d.atFrameEnd(paint); });
  d.onFrame(() => { log.push('tick'); d.atFrameEnd(paint); d.atFrameEnd(() => log.push('then')); });
  d.step();
  assert.deepEqual(log, ['repaint', 'tick', 'paint', 'then']);
  d.atFrameEnd(paint);
  assert.equal(log.length, 5, 'outside a frame it is done at once');
});

test('a caller can tell whether another is still to come in this frame', () => {
  const d = display();
  const seen = [];
  const late = () => {};
  d.onFrame(() => seen.push(d.comesLater(late)));
  d.onFrame(late);
  d.onFrame(() => { seen.push(d.comesLater(late)); d.onFrame(late); seen.push(d.comesLater(late)); });
  assert.equal(d.comesLater(late), false, 'no frame is under way');
  d.step();
  assert.deepEqual(seen, [true, false, false]);
});

test('one that throws is reported and stops nothing', () => {
  const d = display();
  const log = [];
  d.onFrame(() => { d.atFrameEnd(() => { throw new Error('job'); }); d.atFrameEnd(() => log.push('end')); throw new Error('one'); });
  d.onFrame(() => log.push('two'));
  d.step();
  assert.deepEqual(log, ['two', 'end']);
  assert.deepEqual(d.failed, ['one', 'job']);
});
