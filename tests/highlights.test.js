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
  // The bar's Attack is no card: its blow is kept by the weapon's word for it.
  turn(game, [{ type: 'battleStrike', card: null, bar: 'attack', verb: 'Chop', damage: 15 }]);
  assert.deepEqual(summarize(game).bestHit, { damage: 15, card: null, verb: 'Chop' });
  assert.equal(JSON.parse(JSON.stringify(summarize(game))).bestHit.verb, 'Chop');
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

test('the tally keeps how near the expedition came to the pass; none on a map without one', async () => {
  const { createWorld } = await import('../src/world/world.js');
  const { createGame } = await import('../src/core/game.js');
  const { WORLD } = await import('../src/data/expeditionTuning.js');
  const { hexDistance } = await import('../src/world/hex.js');
  const world = createWorld('everwake', WORLD.radius);
  const game = createGame(world);
  const pass = world.pass.at;
  const start = hexDistance(world.sanctuary, pass);
  assert.equal(game.expedition.tally.passNearest, start, 'from where it set out');
  game.player.position = { q: pass.q - 20, r: pass.r + 10 };
  const near = hexDistance(game.player.position, pass);
  recordTurn(game, { action: { type: 'move' }, events: [] });
  game.player.position = { ...world.sanctuary };
  recordTurn(game, { action: { type: 'move' }, events: [] });
  assert.equal(summarize(game).passNearest, near, 'the nearest is kept, not the last');
  // Where it fell counts too (the fall carries the player home).
  const fell = { q: pass.q - 5, r: pass.r + 2 };
  const report = recordTurn(game, { action: { type: 'wait' }, events: [{ type: 'defeated', at: fell, enemy: 'wolf' }] });
  assert.equal(report.passNearest, hexDistance(fell, pass));
  assert.equal(summarize(asciiGame(FIELD).game).passNearest, null, 'a map with no pass');
});

test('the pass tile: how near this expedition came, the nearest yet when an earlier one came nearer, and a new best', async () => {
  const { reportTiles, passBest } = await import('../src/ui/expeditionText.js');
  const rep = (passNearest) => ({ farthest: 3, steps: 9, turns: 9, explored: 0, places: 0, mapped: 0, passNearest, insight: { total: 1 } });
  const tile = (r, earlier) => reportTiles(r, earlier).find((t) => t.key === 'pass');
  assert.deepEqual(tile(rep(90), []), { key: 'pass', icon: 'pass', value: '90', count: 90, label: 'hexes from the pass', note: '' });
  assert.equal(tile(rep(90), [rep(70), rep(80)]).note, 'nearest yet: 70');
  assert.equal(tile(rep(60), [rep(70)]).note, '', 'this one is the nearest');
  assert.equal(passBest([rep(70), rep(null), rep(55)]), 55);
  assert.ok(reportBests(rep(60), [rep(70), rep(65)]).has('pass'), 'nearer than every earlier one: a new best');
  assert.ok(!reportBests(rep(70), [rep(70)]).has('pass'), 'only as near: not');
  assert.ok(!reportBests(rep(60), []).has('pass'), 'nothing to beat on the first');
  assert.equal(reportTiles(rep(null)).some((t) => t.key === 'pass'), false, 'no pass, no tile');
});

test('a fall on the turn a site’s scene opened closes the scene with the expedition', () => {
  const { game } = asciiGame(FIELD);
  game.scene = { at: { q: 1, r: 0 }, id: 'campLookout', step: 0, stage: 'choose', after: null, pick: null };
  const report = recordTurn(game, { action: { type: 'interact', at: { q: 1, r: 0 } }, events: [{ type: 'defeated', at: { q: 1, r: 0 }, wakestorm: true }] });
  assert.equal(report.outcome, 'defeated');
  assert.equal(game.scene, null, 'no scene carried into the next expedition');
});
