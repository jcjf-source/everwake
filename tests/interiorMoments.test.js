/**
 * The moments and marks of being inside a cave or a ruin: what a chamber
 * opened, a nook searched and the heart first seen sound like
 * (ui/worldFx.js, audio/sfx.js), their words (ui/interiorText.js), and the
 * living marks over the map (render/interiorMarks.js), drawn on a stand-in
 * canvas.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { worldSounds } from '../src/ui/worldFx.js';
import { SOUND_NAMES } from '../src/audio/sfx.js';
import { heartSeenText, wayOutLine, WAY_OUT_PRESS, depthPips, arrivalCard } from '../src/ui/interiorText.js';
import { drawInteriorMarks, pruneBursts, BURST_MS } from '../src/render/interiorMarks.js';

test('a chamber opened, a nook searched and a light kindled each have their sound', () => {
  for (const name of ['chamber', 'heartSeen', 'nook', 'kindle']) assert.ok(SOUND_NAMES.includes(name), name);
  // The first chamber is the site's own scene ("interacted"): its stone sound stands for the site's "open".
  const first = worldSounds({ type: 'interiorMove' }, [{ type: 'interacted' }, { type: 'chamberEntered', chamber: 0, heart: false }], { steps: 1 });
  assert.ok(first.some((s) => s.name === 'chamber' && s.variant === 0));
  assert.ok(!first.some((s) => s.name === 'open'));
  const heart = worldSounds({ type: 'interiorMove' }, [{ type: 'chamberEntered', chamber: 2, heart: true }]);
  assert.equal(heart.find((s) => s.name === 'chamber').variant, 1, 'the heart opens deeper');
  assert.ok(worldSounds({ type: 'interiorMove' }, [{ type: 'nookFound', kind: 'cache' }]).some((s) => s.name === 'nook'));
  assert.ok(worldSounds({ type: 'interiorMove' }, [{ type: 'nookFound', kind: 'light' }]).some((s) => s.name === 'kindle'));
  // On the map, a site opened still sounds as it did.
  assert.ok(worldSounds({ type: 'interact' }, [{ type: 'interacted' }]).some((s) => s.name === 'open'));
});

test('the heart first seen, the way out and how deep a place is, in words', () => {
  assert.equal(heartSeenText('Dark hollow'), 'The heart of Dark hollow lies ahead: a glow where the rock opens out');
  assert.match(heartSeenText('Fallen keep', 'ruin'), /^The heart of Fallen keep lies ahead: light falls/);
  assert.deepEqual(wayOutLine({ steps: 4 }), { text: 'Way out: 4 steps', full: 'Way out: the cave’s mouth, 4 steps back' });
  assert.equal(wayOutLine({ steps: 1 }, 'ruin').text, 'Way out: 1 step');
  assert.equal(wayOutLine({ here: true }, 'ruin').full, 'Way out: you stand at the doorway');
  assert.equal(wayOutLine({ steps: null }).text, 'Way out: the mouth');
  assert.match(WAY_OUT_PRESS, /walk/);
  const chambers = [
    { index: 0, heart: false, opened: true },
    { index: 2, heart: true, opened: false },
    { index: 1, heart: false, opened: false },
  ];
  const d = depthPips(chambers, 'ruin');
  assert.deepEqual(d.pips, [{ opened: true, heart: false }, { opened: false, heart: false }, { opened: false, heart: true }], 'in order, the heart last');
  assert.equal(d.label, '1 of 3 rooms opened · the heart not yet');
  assert.equal(depthPips(chambers.map((c) => ({ ...c, opened: true }))).label, '3 of 3 chambers opened · the heart reached');
  const card = arrivalCard({ name: 'Dark hollow', rooms: 3, lantern: true });
  assert.deepEqual(card.depth.map((p) => p.label), ['I', 'II', 'III']);
  assert.deepEqual(card.depth.map((p) => p.heart), [false, false, true]);
  assert.equal(card.depthLabel, 'III deep · the last is the heart');
});

/** A canvas context that takes every call and keeps count of the shapes filled and stroked. */
function standInCtx() {
  const counts = { fill: 0, stroke: 0, text: [] };
  const gradient = { addColorStop() {} };
  const target = {
    createRadialGradient: () => gradient,
    createLinearGradient: () => gradient,
    fill: () => { counts.fill++; },
    stroke: () => { counts.stroke++; },
    fillText: (t) => { counts.text.push(t); },
  };
  const ctx = new Proxy(target, { get: (o, k) => (k in o ? o[k] : () => {}), set: (o, k, v) => { o[k] = v; return true; } });
  return { ctx, counts };
}

const flatView = { size: 40, originX: 200, originY: 200 };

test('the marks are drawn alive or still, and a burst runs its time and is gone', () => {
  const marks = [
    { at: { q: 0, r: 0 }, kind: 'mouth' },
    { at: { q: 1, r: 0 }, kind: 'chamber' },
    { at: { q: 2, r: -1 }, kind: 'heart' },
    { at: { q: -1, r: 1 }, kind: 'nook' },
  ];
  const still = standInCtx();
  assert.equal(drawInteriorMarks(still.ctx, flatView, marks, { motion: false }), false);
  assert.ok(still.counts.fill > 4 && still.counts.stroke >= 3);
  // With reduced motion there are no bursts, even when given.
  const burst = { kind: 'chamber', at: { q: 1, r: 0 }, start: null };
  assert.equal(drawInteriorMarks(standInCtx().ctx, flatView, [], { motion: false, now: 1000, bursts: [burst] }), false);
  assert.equal(burst.start, null);
  // A burst not yet seen starts on the first frame it is drawn, and is over after its time.
  const live = standInCtx();
  assert.equal(drawInteriorMarks(live.ctx, flatView, marks, { t: 1.3, now: 5000, bursts: [burst] }), true);
  assert.equal(burst.start, 5000);
  assert.equal(pruneBursts([burst], 5000 + BURST_MS.chamber - 1).length, 1);
  assert.equal(pruneBursts([burst], 5000 + BURST_MS.chamber).length, 0);
  assert.equal(pruneBursts([{ kind: 'nook', at: { q: 0, r: 0 }, start: null }], 1e9).length, 1, 'one not yet started waits');
  // The heart's first sight names it over its beacon.
  const heart = standInCtx();
  drawInteriorMarks(heart.ctx, flatView, marks, { t: 0, now: 0, bursts: [{ kind: 'heart', at: { q: 2, r: -1 }, start: -800 }], width: 400, height: 400 });
  assert.deepEqual(heart.counts.text, ['THE HEART']);
});

test('the way out is marked at the edge only when the mouth is out of view', () => {
  const safe = { left: 20, top: 20, right: 380, bottom: 380, seen: { left: 0, top: 0, right: 400, bottom: 400 } };
  const arcs = (view, at) => {
    const { ctx, counts } = standInCtx();
    drawInteriorMarks(ctx, view, [{ at, kind: 'mouth' }], { motion: false, safe });
    return counts.stroke;
  };
  const inView = arcs(flatView, { q: 0, r: 0 });
  const outOfView = arcs(flatView, { q: 0, r: 8 }); // (far below the screen)
  assert.ok(outOfView > inView, 'a badge with an arrow is added at the edge');
  const { ctx, counts } = standInCtx();
  drawInteriorMarks(ctx, flatView, [{ at: { q: 0, r: 8 }, kind: 'mouth', here: true }], { motion: false, safe });
  assert.equal(counts.stroke, inView, 'not while the wanderer stands at it');
});
