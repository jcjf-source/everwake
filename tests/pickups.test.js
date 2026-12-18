import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SOUND_NAMES } from '../src/audio/sfx.js';
import { recordTurn, summarize } from '../src/systems/expedition.js';
import { createPickups, pickupsOf } from '../src/ui/pickups.js';
import { worldSounds } from '../src/ui/worldFx.js';
import { asciiGame } from './helpers/asciiMap.js';

test('only a gain counts as new insight, with the Wake share counted once', () => {
  assert.deepEqual(pickupsOf([
    { type: 'insightEarned', insight: 7, wake: 2, total: 37 },
    { type: 'insightSecured', insight: 37 },
    { type: 'upgraded', insight: 32 },
    { type: 'remainsRecovered', insight: 9 },
    { type: 'rewardPicked', applied: [{ kind: 'skipSpoils', insight: 2 }] },
  ]), [
    { kind: 'earned', id: 'insight', amount: 7 },
    { kind: 'recovered', id: 'insight', amount: 9 },
    { kind: 'banked', id: 'insight', amount: 2 },
  ]);
});

test('caches, notes and seams show each item that fit and sound once per find', () => {
  for (const kind of ['cache', 'note', 'seam']) {
    const found = [{ type: 'nookFound', kind, found: { stone: 2, herbs: 1 } }];
    assert.deepEqual(pickupsOf(found), [
      { kind: 'taken', id: 'stone', amount: 2 },
      { kind: 'taken', id: 'herbs', amount: 1 },
    ]);
    const sounds = worldSounds({ type: 'interiorMove' }, found);
    assert.deepEqual(sounds.map((s) => s.name), ['stepCave', 'nook']);
    assert.equal(sounds[1].variant, 1);
  }
  assert.deepEqual(pickupsOf([
    { type: 'nookFound', kind: 'light', found: {} }, { type: 'nookLocked' },
    { type: 'eventResolved', found: { stone: 1 } }, { type: 'gathered', resource: 'wood', amount: 1 },
  ]), []);
});

test('the expedition report includes floor finds and excludes items left behind', () => {
  const { game } = asciiGame(['S .']);
  for (const events of [
    [{ type: 'nookFound', kind: 'cache', found: { herbs: 1 } }],
    [{ type: 'nookFound', kind: 'seam', found: { stone: 2 } }, { type: 'packFull', left: { rations: 1 } }],
    [{ type: 'nookFound', kind: 'light', found: {} }],
  ]) recordTurn(game, { action: { type: 'interiorMove' }, events });
  assert.deepEqual(summarize(game).found, { herbs: 1, stone: 2 });
});

/** Only the parts of the DOM used by chipNode and the notice. */
function hud(t) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const node = () => ({ dataset: {}, children: [], append(child) { this.children.push(child); }, setAttribute() {} });
  globalThis.document = { createElement: node, createElementNS: node };
  t.after(() => { delete globalThis.document; });
  const state = { blocked: false, lines: [], sounds: [] };
  const panel = { replaceChildren(...nodes) { state.lines = nodes.map((n) => n.children.at(-1).textContent); } };
  const notice = createPickups(panel, {
    isBlocked: () => state.blocked,
    onSound: (name) => state.sounds.push(name),
  });
  return { state, notice };
}

test('a walk keeps its finds through a chamber scene, with the chime on return to the map', (t) => {
  const { notice, state } = hud(t);
  notice.queue([{ type: 'nookFound', kind: 'cache', found: { herbs: 1 } }]);
  notice.flush();
  assert.deepEqual(state.lines, ['+1 Herbs']);
  state.blocked = true;
  notice.queue([{ type: 'insightEarned', insight: 3 }]);
  notice.flush();
  t.mock.timers.tick(10000);
  assert.deepEqual(state.lines, []);
  assert.deepEqual(state.sounds, []);
  notice.queue([{ type: 'insightEarned', insight: 5 }]);
  state.blocked = false;
  notice.flush();
  notice.flush();
  assert.deepEqual(state.lines, ['+1 Herbs', '+8 Insight']);
  assert.deepEqual(state.sounds, ['insight']);
  assert.ok(SOUND_NAMES.includes('insight'));
  t.mock.timers.tick(1500);
  notice.queue([{ type: 'nookFound', kind: 'note', found: { herbs: 1 } }]);
  notice.flush();
  t.mock.timers.tick(1500);
  assert.deepEqual(state.lines, ['+2 Herbs', '+8 Insight']);
  assert.deepEqual(state.sounds, ['insight']);
  t.mock.timers.tick(1500);
  assert.deepEqual(state.lines, []);
  notice.queue([{ type: 'insightEarned', insight: 7 }]);
  notice.clear();
  notice.flush();
  assert.deepEqual(state.lines, [], 'a new world forgets any waiting gains');
});

test('a full pack tells what was left behind separately from what was gained', (t) => {
  const { notice, state } = hud(t);
  const left = { type: 'packFull', left: { rations: 1 } };
  notice.queue([{ type: 'nookFound', kind: 'seam', found: { stone: 2 } }, left]);
  notice.flush();
  assert.deepEqual(state.lines, ['+2 Stone', 'Pack full · 1 Rations left behind']);
  notice.clear();
  const empty = [{ type: 'nookFound', kind: 'note', found: {} }, left];
  notice.queue(empty);
  notice.flush();
  assert.deepEqual(state.lines, ['Pack full · 1 Rations left behind']);
  assert.equal(worldSounds(null, empty)[0].variant, 0);
  assert.deepEqual(pickupsOf([left]), []);
});
