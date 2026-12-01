/**
 * The run's highlights (systems/expedition.js tally, ui/expeditionText.js):
 * the heaviest blow and the toughest foe felled are kept as the expedition
 * goes, and the report marks the numbers no expedition before it reached.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { recordTurn, summarize } from '../src/systems/expedition.js';
import { reportBests, reportHighlights } from '../src/ui/expeditionText.js';
import { asciiGame } from './helpers/asciiMap.js';

const FIELD = ['S . . . .', '. . . . .'];
const turn = (game, events) => recordTurn(game, { action: { type: 'battlePlay', card: 0 }, events });

test('the tally keeps the heaviest blow and the toughest foe felled', () => {
  const { game } = asciiGame(FIELD);
  assert.deepEqual([summarize(game).bestHit, summarize(game).felled], [null, null], 'none yet');
  turn(game, [{ type: 'battleStrike', card: 'slash', damage: 9 }, { type: 'battleSplash', card: 'whirlwind', damage: 4 }]);
  turn(game, [{ type: 'battleBurst', card: 'cinder', damage: 14 }, { type: 'battleStrike', card: null, damage: 12 }]);
  assert.deepEqual(summarize(game).bestHit, { damage: 14, card: 'cinder' });
  const down = (enemy, extra = {}) => ({ type: 'enemyDefeated', enemy, loot: {}, battle: true, maxHealth: 20, ...extra });
  turn(game, [down('bear', { maxHealth: 60 })]);
  turn(game, [down('wolf', { guard: true })]);
  assert.equal(summarize(game).felled.enemy, 'wolf', 'a guard outranks a bigger roamer');
  turn(game, [down('boar', { affixes: ['enraged'] }), down('skeleton', { maxHealth: 90 })]);
  assert.deepEqual(summarize(game).felled.affixes, ['enraged'], 'an elite outranks a guard');
  turn(game, [down('stairWarden', { guardian: true, maxHealth: 120 })]);
  assert.equal(summarize(game).felled.enemy, 'stairWarden', 'the guardian above all');
});

test('the highlights name the blow and the foe; a blow beyond every earlier one is a new best', () => {
  const r = { bestHit: { damage: 14, card: 'cinder' }, felled: { enemy: 'wolf', affixes: ['enraged'], guard: false, maxHealth: 30 } };
  const [hit, foe] = reportHighlights(r, [{ bestHit: { damage: 9, card: null } }]);
  assert.deepEqual([hit.value, hit.note, hit.best], ['14', 'with Cinder', true]);
  assert.match(foe.value, /Wolf/);
  assert.equal(foe.note, 'an elite');
  assert.equal(reportHighlights({ bestHit: { damage: 5, card: null } }, [])[0].best, false, 'the first expedition sets no record');
  assert.equal(reportHighlights({ bestHit: { damage: 5, card: null } }, [])[0].note, 'with a plain strike');
  assert.deepEqual(reportHighlights({ bestHit: null, felled: null }), [], 'no fight, no highlights');
});

test('a tile is a new best only when it beats every expedition before', () => {
  const rep = (farthest, mapped, won, insight) => ({ farthest, mapped, explored: 2, battlesWon: won, insight: { total: insight } });
  assert.equal(reportBests(rep(10, 10, 1, 5), []).size, 0, 'nothing to beat on the first');
  const bests = reportBests(rep(12, 30, 0, 9), [rep(10, 40, 1, 5), rep(11, 20, 0, 9)]);
  assert.deepEqual([...bests].sort(), ['farthest']);
});
