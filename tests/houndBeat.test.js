/**
 * The Hound's coming, held over the map (ui/houndBeat.js): put up with its words and its mark, not to be
 * put away at once, then by a tap or a key; waiting for the map when a panel is up. And the sign in the Wake bar.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHoundBeat, createHuntedSign, LOCK_MS } from '../src/ui/houndBeat.js';
import { houndArrival, huntedSign } from '../src/ui/houndText.js';

/** A stand-in for an element: its listeners can be fired by hand. */
function fakeEl(extra = {}) {
  const heard = {};
  const attrs = {};
  return {
    hidden: true, dataset: {}, title: '', textContent: '', focused: 0,
    style: { vars: {}, setProperty(k, v) { this.vars[k] = v; } },
    addEventListener: (type, fn) => { (heard[type] ??= []).push(fn); },
    fire: (type, e = {}) => { for (const fn of heard[type] ?? []) fn(e); },
    setAttribute: (k, v) => { attrs[k] = v; },
    toggleAttribute: (k, on) => { if (on) attrs[k] = ''; else delete attrs[k]; },
    hasAttribute: (k) => k in attrs,
    attrs,
    focus() { this.focused++; },
    ...extra,
  };
}

function setup({ blocked = false, mark = { x: 120, y: 200, inside: true, angle: 0 } } = {}) {
  const parts = Object.fromEntries(['kicker', 'title', 'line', 'where', 'go', 'mark'].map((n) => [`.hound-beat__${n}`, fakeEl()]));
  const el = fakeEl({ querySelector: (sel) => parts[sel] });
  const keys = fakeEl();
  const timers = [];
  const state = { blocked, mark, opened: 0, closed: 0 };
  const beat = createHoundBeat(el, {
    isBlocked: () => state.blocked,
    locate: () => state.mark,
    keys,
    onOpen: () => { state.opened++; },
    onClose: () => { state.closed++; },
    setTimer: (fn, ms) => { timers.push({ fn, ms, live: true }); return timers.length - 1; },
    clearTimer: (id) => { if (timers[id]) timers[id].live = false; },
  });
  const runTimers = () => { for (const t of timers.splice(0)) if (t.live) t.fn(); };
  const text = (n) => parts[`.hound-beat__${n}`].textContent;
  return { el, parts, keys, beat, timers, state, runTimers, text };
}

const news = houndArrival({ at: { q: 6, r: 6 }, distance: 4 }, { q: 10, r: 6 });

test('it is put up with its words and the mark on the Hound, and stays until it is put away', () => {
  const { el, beat, timers, state, runTimers, text, parts } = setup();
  beat.show(news);
  assert.equal(el.hidden, false);
  assert.equal(beat.open, true);
  assert.deepEqual([text('kicker'), text('title'), text('line'), text('where'), text('go')],
    ['The Wake has called something', 'Something is hunting you', 'A Hound has your scent. It will not stop.', '4 hexes off, to the west', 'Go on']);
  assert.deepEqual([el.style.vars['--hx'], el.style.vars['--hy'], el.dataset.mark, el.dataset.words], ['120px', '200px', 'on', 'low']);
  assert.equal(state.opened, 1);
  // The tap that was walking the wanderer is not an answer to it.
  assert.equal(beat.locked, true);
  assert.ok('locked' in el.dataset);
  el.fire('click');
  assert.equal(beat.open, true, 'not at once');
  assert.equal(timers.at(-1).ms, LOCK_MS);
  runTimers();
  assert.equal(beat.locked, false);
  assert.ok(!('locked' in el.dataset));
  assert.equal(parts['.hound-beat__go'].focused, 1, 'its button takes the keys');
  // No timer takes it down: it waits to be answered.
  assert.equal(timers.length, 0);
  assert.equal(beat.open, true);
  el.fire('click');
  assert.equal(beat.open, false);
  assert.equal(el.hidden, true);
  assert.equal(state.closed, 1);
});

test('while it is up nothing under it hears a key; Enter, Space or Escape put it away', () => {
  for (const key of ['Enter', ' ', 'Escape']) {
    const { keys, beat, runTimers, state } = setup();
    let stopped = 0;
    const press = (k) => keys.fire('keydown', { key: k, stopImmediatePropagation: () => { stopped++; }, preventDefault: () => {} });
    press('w');
    assert.equal(stopped, 0, 'not up: the map has its keys');
    beat.show(news);
    press(key);
    assert.equal(beat.open, true, 'held for its first moments');
    runTimers();
    press('w');
    assert.equal(beat.open, true, 'a walking key does nothing');
    assert.equal(stopped, 2);
    press(key);
    assert.equal(beat.open, false, key);
    assert.equal(state.closed, 1);
  }
});

test('the words keep clear of the mark, and a Hound out of view is pointed to from the edge', () => {
  const low = setup({ mark: { x: 195, y: 620, inside: true, angle: 0 } });
  low.beat.show(news);
  assert.equal(low.el.dataset.words, 'high');
  const edge = setup({ mark: { x: 195, y: 492, inside: false, angle: 180 } });
  edge.beat.show(news);
  assert.deepEqual([edge.el.dataset.mark, edge.el.style.vars['--ha']], ['edge', '180deg']);
  const none = setup({ mark: null });
  none.beat.show(news);
  assert.deepEqual([none.el.dataset.mark, none.el.dataset.words], ['none', 'low']);
});

test('one that comes while a panel is up waits for the map; none outlives its expedition', () => {
  const { el, beat, state } = setup({ blocked: true });
  beat.show(news);
  assert.equal(el.hidden, true);
  assert.equal(beat.waiting, news);
  beat.flush();
  assert.equal(el.hidden, true, 'still blocked');
  state.blocked = false;
  beat.flush();
  assert.equal(el.hidden, false);
  assert.equal(beat.waiting, null);
  beat.clear();
  assert.deepEqual([el.hidden, beat.open, beat.locked], [true, false, false]);
  assert.equal(state.closed, 0, 'taken down without a word: nothing follows it');
  state.blocked = true;
  beat.show(news);
  beat.clear();
  state.blocked = false;
  beat.flush();
  assert.equal(el.hidden, true, 'a waiting one is forgotten');
  beat.show(null);
  assert.equal(el.hidden, true);
});

test('the mark keeps to the Hound while the camera settles, until it can be put away', () => {
  const frames = [];
  const parts = Object.fromEntries(['kicker', 'title', 'line', 'where', 'go', 'mark'].map((n) => [`.hound-beat__${n}`, fakeEl()]));
  const el = fakeEl({ querySelector: (sel) => parts[sel] });
  let mark = { x: 100, y: 100, inside: true, angle: 0 };
  let unlock = null;
  const beat = createHoundBeat(el, { locate: () => mark, onFrame: (fn) => frames.push(fn), setTimer: (fn) => { unlock = fn; return 1; }, clearTimer: () => {} });
  beat.show(news);
  mark = { x: 140, y: 90, inside: true, angle: 0 };
  frames.shift()();
  assert.equal(el.style.vars['--hx'], '140px');
  assert.equal(frames.length, 1, 'and again next frame');
  unlock();
  frames.shift()();
  assert.equal(frames.length, 0, 'it rests once the lock is off');
});

test('the sign in the Wake bar: shown with its line while hunted, beating when close, gone otherwise', () => {
  const words = fakeEl();
  const el = fakeEl({ querySelector: () => words });
  let pressed = 0;
  const sign = createHuntedSign(el, { onPress: () => { pressed++; } });
  sign.show(huntedSign({ hound: { q: 4, r: 6 }, player: { q: 10, r: 6 } }));
  assert.equal(el.hidden, false);
  assert.equal(words.textContent, 'Hunted · the Hound, 6 hexes west');
  assert.ok(!el.hasAttribute('data-close') && !el.hasAttribute('data-waiting'));
  assert.match(el.attrs['aria-label'], /^A Hound is hunting you/);
  sign.show(huntedSign({ hound: { q: 8, r: 6 }, player: { q: 10, r: 6 } }));
  assert.equal(words.textContent, 'Hunted · the Hound, 2 hexes west');
  assert.ok(el.hasAttribute('data-close'));
  sign.show(huntedSign({ hound: { q: 8, r: 6 }, player: { q: 10, r: 6 }, ward: true }));
  assert.ok(!el.hasAttribute('data-close') && el.hasAttribute('data-waiting'));
  el.fire('click');
  assert.equal(pressed, 1);
  sign.show(null);
  assert.equal(el.hidden, true);
});
