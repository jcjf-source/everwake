import { test } from 'node:test';
import assert from 'node:assert/strict';
import { briefShown, BRIEF, BRIEF_TURNS } from '../src/ui/briefText.js';

const gameAt = ({ turn = 0, start = 0, status = 'active', number = 1, mastered = [] } = {}) => ({
  expedition: { number, status, startTurn: start },
  clock: { turn },
  progress: { mastered },
});

test('the brief shows at the start of an expedition, until a technique is mastered', () => {
  assert.equal(briefShown(gameAt()), true);
  assert.equal(briefShown(gameAt({ turn: 20, start: 20, number: 3 })), true, 'every expedition, while nothing is mastered');
  assert.equal(briefShown(gameAt({ mastered: ['lunge'] })), false, 'not once a guard has been beaten and a technique mastered');
});

test('the brief goes after its turns, when put away, and between expeditions', () => {
  assert.equal(briefShown(gameAt({ turn: BRIEF_TURNS - 1 })), true);
  assert.equal(briefShown(gameAt({ turn: BRIEF_TURNS })), false);
  assert.equal(briefShown(gameAt({ number: 2 }), 2), false, 'put away on this expedition');
  assert.equal(briefShown(gameAt({ number: 3 }), 2), true, 'and back on the next');
  assert.equal(briefShown(gameAt({ status: 'ended' })), false);
});

test('the brief says what to look for, what a guard is worth and what the Wake costs', () => {
  const all = BRIEF.lines.join(' ');
  assert.match(all, /guard/);
  assert.match(all, /master a technique/);
  assert.match(all, /gather/);
  assert.match(all, /home/);
  // Short: the rest is taught when it is met (ui/hintText.js), not up front.
  assert.ok(BRIEF.lines.every((l) => l.split(' ').length <= 14));
});
