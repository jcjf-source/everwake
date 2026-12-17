/**
 * Three pieces of presentation with rules of their own: the weather's
 * change coming in by degrees, the Wake bar's lit stretch when it rises,
 * and the expedition report as tiles and details.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { drawWeather, drawWeatherBlend, weatherFade, WEATHER_FADE, SKY_LOOKS } from '../src/render/weatherArt.js';
import { reportRows, reportTiles, reportDetails, reportKicker } from '../src/ui/expeditionText.js';
import { SCENE_KINDS, SCENE_ACCENT } from '../src/render/sceneArt.js';

/** A drawing context that records the strength (globalAlpha) each fill and stroke was made at. */
function recorder() {
  const stack = [];
  const seen = { clears: 0, alphas: new Set(), discs: new Set(), draws: 0 };
  let alpha = 1;
  const grad = () => ({ addColorStop() {} });
  const ctx = {
    get globalAlpha() { return alpha; },
    set globalAlpha(v) { alpha = v; },
    save() { stack.push(alpha); },
    restore() { alpha = stack.pop(); },
    clearRect() { seen.clears += 1; },
    fillRect() { seen.draws += 1; seen.alphas.add(Math.round(alpha * 1000) / 1000); },
    stroke() { seen.draws += 1; seen.alphas.add(Math.round(alpha * 1000) / 1000); },
    fill() { seen.draws += 1; },
    arc() { seen.discs.add(Math.round(alpha * 1000) / 1000); },
    createLinearGradient: grad, createRadialGradient: grad,
    translate() {}, scale() {}, beginPath() {}, moveTo() {}, lineTo() {},
  };
  globalThis.Path2D ??= class { moveTo() {} lineTo() {} };
  return { ctx, seen, depth: () => stack.length };
}

// ---------------------------------------------------------------- the weather changing

test('a change of weather comes in by degrees: eased, and over a few seconds', () => {
  assert.ok(WEATHER_FADE >= 2 && WEATHER_FADE <= 6);
  assert.equal(weatherFade(0), 0);
  assert.equal(weatherFade(WEATHER_FADE), 1);
  assert.equal(weatherFade(WEATHER_FADE * 3), 1);
  assert.equal(weatherFade(-1), 0);
  assert.ok(Math.abs(weatherFade(WEATHER_FADE / 2) - 0.5) < 1e-9);
  let last = 0;
  for (let s = 0; s <= WEATHER_FADE; s += 0.1) { const k = weatherFade(s); assert.ok(k >= last, 'never goes back'); last = k; }
  // Slow to start and slow to finish.
  assert.ok(weatherFade(WEATHER_FADE * 0.1) < 0.1 && weatherFade(WEATHER_FADE * 0.9) > 0.9);
});

test('the blend draws the look going and the look coming, each at its share, and leaves the canvas as it found it', () => {
  const run = (from, to, k) => { const r = recorder(); drawWeatherBlend(r.ctx, 900, 600, 12.3, from, to, k); assert.equal(r.depth(), 0, 'every save is restored'); return r.seen; };
  // Part of the way: both, at their shares.
  const mid = run('rain', 'fog', 0.25);
  assert.equal(mid.clears, 1, 'cleared once, before either');
  assert.deepEqual([...mid.alphas].sort(), [0.25, 0.75]);
  assert.deepEqual([...mid.discs].sort(), [0.075, 0.18], 'fog banks and rain shadows also fade with their weather');
  // At either end, only one of them, whole.
  assert.deepEqual([...run('rain', 'fog', 0).alphas], [1]);
  assert.deepEqual([...run('rain', 'fog', 1).alphas], [1]);
  // Out of range is held to the ends.
  assert.deepEqual([...run('rain', 'fog', 7).alphas], [1]);
  // To and from clear: the one look thins or thickens on its own.
  assert.deepEqual([...run('clear', 'drizzle', 0.4).alphas], [0.4]);
  assert.deepEqual([...run('storm', 'clear', 0.4).alphas].filter((a) => a > 0.59 && a < 0.61), [0.6]);
  assert.equal(run('clear', 'clear', 0.5).draws, 0);
  // Every pair of looks can be blended, moving or still.
  for (const a of SKY_LOOKS) for (const b of SKY_LOOKS) for (const motion of [true, false]) {
    const r = recorder();
    drawWeatherBlend(r.ctx, 900, 600, 3.1, a, b, 0.5, { motion });
    assert.equal(r.depth(), 0, `${a} to ${b}`);
  }
  // A look drawn on its own is whole, and clears first.
  const one = recorder();
  drawWeather(one.ctx, 900, 600, 1, 'rain');
  assert.equal(one.seen.clears, 1);
  assert.deepEqual([...one.seen.alphas], [1]);
});

// ---------------------------------------------------------------- the Wake bar

test('the Wake bar lights the stretch a rise adds, and nothing for a fall or its first showing', async () => {
  // (The module makes its strip in the page; only its rule is tested here.)
  const { gainOf, GAIN_MS } = await import('../src/ui/wakeBar.js');
  assert.deepEqual(gainOf(0.25, 0.42), { left: 0.25, width: 0.42 - 0.25 });
  assert.deepEqual(gainOf(0, 1), { left: 0, width: 1 });
  assert.equal(gainOf(null, 0.3), null, 'the first time it is shown');
  assert.equal(gainOf(0.5, 0.5), null, 'no change');
  assert.equal(gainOf(0.5, 0.1), null, 'a fall just settles');
  assert.ok(GAIN_MS >= 800 && GAIN_MS <= 2500);
});

// ---------------------------------------------------------------- the report

const REPORT = Object.freeze({
  number: 3, outcome: 'returned', cause: null, turns: 240, steps: 212, farthest: 34, mapped: 612, places: 9, explored: 5,
  peakWake: 71, battlesWon: 4, battlesFled: 1, deepest: 1, gathered: { wood: 3, stone: 5 }, found: {}, defeated: { wolf: 2 },
  cardsFound: {}, cardsLeft: {}, cardsUsed: {}, crafted: {}, blueprints: [], pack: { items: { rations: 2 }, equipped: {} },
  insight: { places: 18, explored: 15, total: 38, recovered: 0, banked: 38, left: 0, lost: 0 },
});

test('the report’s tiles: the expedition in eight numbers and names, the insight last', () => {
  const tiles = reportTiles(REPORT);
  assert.deepEqual(tiles.map((t) => t.key), ['farthest', 'turns', 'wake', 'places', 'mapped', 'battles', 'deepest', 'insight']);
  const by = Object.fromEntries(tiles.map((t) => [t.key, t]));
  assert.deepEqual(by.farthest, { key: 'farthest', icon: 'road', value: '34', count: 34, label: 'hexes from home', note: '212 steps' });
  assert.deepEqual(by.wake, { key: 'wake', icon: 'wake', value: 'Restless', label: 'the Wake at its peak', note: '', band: 'restless' });
  assert.equal(by.places.note, '9 discovered');
  assert.deepEqual([by.battles.value, by.battles.label, by.battles.note], ['4', 'fights won', '1 fled']);
  assert.equal(by.deepest.value, 'Mid Wilds');
  assert.deepEqual([by.insight.value, by.insight.count, by.insight.label, by.insight.note], ['38', 38, 'insight banked', '']);
  // A defeat banks what a waystone made safe; the tile says where the rest is, and what the Wake added.
  const fell = Object.fromEntries(reportTiles({ ...REPORT, outcome: 'defeated', insight: { ...REPORT.insight, secured: 10, banked: 10, left: 28 } }).map((t) => [t.key, t]));
  assert.deepEqual([fell.insight.value, fell.insight.note], ['10', '28 with your remains']);
  const boosted = Object.fromEntries(reportTiles({ ...REPORT, insight: { ...REPORT.insight, wake: 6 } }).map((t) => [t.key, t]));
  assert.equal(boosted.insight.note, '6 for the Wake');
  // A name is not counted up; a number is.
  assert.equal(by.wake.count, undefined);
  assert.equal(by.deepest.count, undefined);
  for (const t of tiles) assert.ok(t.icon && t.label && !/undefined|NaN/.test(`${t.value}${t.label}${t.note}`), t.key);
  // One of a thing is said in the singular, and an empty expedition reads cleanly.
  const one = Object.fromEntries(reportTiles({ ...REPORT, farthest: 1, turns: 1, explored: 1, mapped: 1, battlesWon: 1, battlesFled: 0 }).map((t) => [t.key, t]));
  assert.deepEqual([one.farthest.label, one.turns.label, one.places.label, one.mapped.label, one.battles.label, one.battles.note], ['hex from home', 'turn', 'place explored', 'hex mapped', 'fight won', '']);
  const bare = reportTiles({ ...REPORT, peakWake: undefined, battlesWon: undefined, battlesFled: undefined, deepest: undefined, insight: undefined });
  assert.deepEqual(bare.filter((t) => ['wake', 'battles', 'deepest', 'insight'].includes(t.key)).map((t) => t.value), ['Quiet', '0', 'Inner Wilds', '0']);
});

test('the report’s details: only what the tiles do not tell and has something to say, lists as chips', () => {
  const rows = reportDetails(REPORT);
  const keys = rows.map((r) => r.key);
  for (const told of ['distance', 'time', 'wake', 'mapped', 'places', 'battles', 'deepest']) assert.ok(!keys.includes(told), `${told} is a tile`);
  assert.deepEqual(keys, ['gathered', 'enemies', 'ended', 'pack'], 'empty rows are left out; how it ended and what was kept always stay');
  const by = Object.fromEntries(rows.map((r) => [r.key, r]));
  assert.deepEqual(by.gathered.items, ['3 wood', '5 stone']);
  assert.equal(by.ended.items, null);
  assert.equal(by.ended.value, 'returned safely');
  assert.equal(by.pack.label, 'Kept');
  // Nothing is lost: every row of the full report is either a tile, shown, or had nothing to say.
  const all = reportRows(REPORT);
  for (const r of all) assert.ok(keys.includes(r.key) || ['distance', 'time', 'wake', 'mapped', 'places', 'battles', 'deepest'].includes(r.key) || ['none', 'nothing'].includes(r.value), r.key);
  // A defeat: what was left, and an empty pack still says so.
  const fell = Object.fromEntries(reportDetails({ ...REPORT, outcome: 'defeated', cause: 'wolf', pack: { items: {}, equipped: {} } }).map((r) => [r.key, r]));
  assert.equal(fell.pack.label, 'Left where you fell');
  assert.deepEqual([fell.pack.value, fell.pack.items], ['nothing', null]);
  assert.equal(fell.ended.value, 'fell to the wolf');
  assert.deepEqual([reportKicker(REPORT), reportKicker({ ...REPORT, outcome: 'defeated' })], ['Back at the sanctuary', 'You wake at the sanctuary']);
});

test('the sanctuary has a picture for the report', () => {
  assert.ok(SCENE_KINDS.includes('sanctuary'));
  assert.equal(SCENE_ACCENT.sanctuary.length, 3);
});
