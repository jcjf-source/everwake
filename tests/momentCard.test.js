/**
 * A moment's title over the map (ui/momentCard.js): shown now or when the map is next in view,
 * the weightier of two winning, and gone by itself.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMomentCard, MOMENT_MS } from '../src/ui/momentCard.js';
import { GOAL_MOMENT } from '../src/ui/worldFx.js';

/** A stand-in for the card's element, and timers run by hand. */
function setup({ blocked = false } = {}) {
  const part = () => ({ textContent: '' });
  const parts = { '.moment__kicker': part(), '.moment__title': part() };
  const el = { hidden: true, dataset: {}, offsetWidth: 0, querySelector: (sel) => parts[sel] };
  const timers = [];
  const state = { blocked };
  const card = createMomentCard(el, {
    isBlocked: () => state.blocked,
    setTimer: (fn, ms) => { timers.push({ fn, ms, live: true }); return timers.length - 1; },
    clearTimer: (id) => { if (timers[id]) timers[id].live = false; },
  });
  const runTimers = () => { for (const t of timers.splice(0)) if (t.live) t.fn(); };
  return { el, parts, card, timers, state, runTimers };
}

const tier = { kind: 'tier', kicker: 'You cross into', title: 'The Mid Wilds', tone: 'plain' };
const band = { kind: 'band', kicker: 'The Wake', title: 'The land grows restless', tone: 'wake' };
const hound = { kind: 'hound', kicker: 'The Wake has called something', title: 'A Hound is coming', tone: 'danger' };

test('a moment is put up with its words and tone, and taken down by itself', () => {
  const { el, parts, card, timers, runTimers } = setup();
  card.show(tier);
  assert.equal(el.hidden, false);
  assert.equal(parts['.moment__title'].textContent, 'The Mid Wilds');
  assert.equal(parts['.moment__kicker'].textContent, 'You cross into');
  assert.equal(el.dataset.tone, 'plain');
  assert.ok('shown' in el.dataset);
  assert.equal(timers.at(-1).ms, MOMENT_MS);
  runTimers();
  assert.equal(el.hidden, true);
  assert.equal(card.showing, null);
  assert.ok(!('shown' in el.dataset));
});

test('no moment, no card', () => {
  const { el, card } = setup();
  card.show(null);
  assert.equal(el.hidden, true);
});

test('while a panel is up it waits, and is shown when the map is back', () => {
  const { el, card, state } = setup({ blocked: true });
  card.show(band);
  assert.equal(el.hidden, true);
  assert.equal(card.waiting, band);
  card.flush();
  assert.equal(el.hidden, true, 'still waiting');
  state.blocked = false;
  card.flush();
  assert.equal(el.hidden, false);
  assert.equal(card.waiting, null);
  assert.equal(card.showing, band);
});

test('the weightier moment wins, waiting or showing', () => {
  const a = setup({ blocked: true });
  a.card.show(hound);
  a.card.show(band);
  assert.equal(a.card.waiting, hound, 'a lighter one does not take a waiting one\'s place');
  a.card.show({ ...hound, title: 'The Hound is dead' });
  assert.equal(a.card.waiting.title, 'The Hound is dead', 'the later of two as weighty does');

  const b = setup();
  b.card.show(tier);
  b.card.show(band);
  assert.equal(b.parts['.moment__title'].textContent, 'The Mid Wilds', 'a lighter one does not cut it short');
  b.card.show(hound);
  assert.equal(b.parts['.moment__title'].textContent, 'A Hound is coming');
  // Once it has passed, anything can follow.
  b.runTimers();
  b.card.show(band);
  assert.equal(b.parts['.moment__title'].textContent, 'The land grows restless');
});

test('a new world\'s goal waits for the wanderer to be chosen, and gives way to what a turn brings', () => {
  const { el, parts, card, state } = setup({ blocked: true });
  card.show(GOAL_MOMENT);
  assert.equal(el.hidden, true, 'not over the dialog');
  state.blocked = false;
  card.flush();
  assert.equal(parts['.moment__title'].textContent, 'You must defeat the Stair-warden');
  assert.equal(parts['.moment__kicker'].textContent, '');
  assert.equal(el.dataset.kind, 'goal');
  card.show(band);
  assert.equal(parts['.moment__title'].textContent, 'The land grows restless');
});

test('a new moment starts the clock again, and clear takes everything down', () => {
  const { el, card, timers, state } = setup();
  card.show(band);
  card.show(tier);
  assert.equal(timers.filter((t) => t.live).length, 1, 'only the latest timer is live');
  state.blocked = true;
  card.show(hound);
  card.clear();
  assert.equal(el.hidden, true);
  assert.equal(card.waiting, null);
  assert.equal(card.showing, null);
  assert.equal(timers.filter((t) => t.live).length, 0);
});
