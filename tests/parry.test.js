/**
 * Striking a stance: a parrying enemy answers each strike, and the answer
 * lands on the block you hold. The rule is old (tests/battle.test.js); this
 * is about the screen saying so, so that block-then-strike can be found.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBattle, restoreBattle } from '../src/systems/battle.js';
import * as battleText from '../src/ui/battleText.js';

const SEED = 7;
/** A new wanderer against one skeleton showing its parry, with exactly `hand` in hand. */
function parry(hand, player = {}) {
  const b = createBattle({
    seedNumber: SEED, origin: { q: 0, r: 0 },
    player: { health: 24, maxHealth: 24, attack: 4, defense: 1, cards: { slash: 4, brace: 4, stoneSign: 1, sidestep: 1 }, ...player },
    enemies: [{ id: 1, type: 'skeleton', home: { q: 1, r: 0 } }],
  });
  const data = b.serialize();
  data.hand = hand.slice();
  data.draw = [];
  data.discard = [];
  const r = restoreBattle(data, SEED);
  assert.ok(r.ok, r.error);
  assert.equal(r.battle.enemies()[0].intent.kind, 'counter');
  return r.battle;
}
const foe = (b) => b.enemies()[0];
const row = (b) => battleText.battleEnemies(b)[0];

test('block, then strike: the strike lands and the parry’s answer is soaked by the block', () => {
  // No block: the strike lands, and so does the answer.
  let b = parry(['slash']);
  const each = b.previewCounter(1).each;
  assert.ok(each > 0);
  b.act({ type: 'card', index: 0, target: 1 });
  assert.ok(foe(b).health < foe(b).maxHealth, 'the strike lands');
  assert.equal(b.player().health, 24 - each, 'and the answer is taken');
  // Block first: the same strike, and nothing taken.
  b = parry(['brace', 'slash']);
  b.act({ type: 'card', index: 0 });
  const block = b.player().block;
  assert.ok(block >= each);
  b.act({ type: 'card', index: 0, target: 1 });
  assert.ok(foe(b).health < foe(b).maxHealth, 'the strike lands just the same');
  assert.equal(b.player().health, 24, 'nothing gets through');
  assert.equal(b.player().block, block - each, 'the block paid for it');
});

test('the answer’s preview follows the block, Ward and dodge you hold', () => {
  let b = parry(['brace', 'slash']);
  const { each } = b.previewCounter(1);
  assert.deepEqual(b.previewCounter(1), { each, taken: each }, 'no block: all of it');
  b.act({ type: 'card', index: 0 });
  assert.deepEqual(b.previewCounter(1), { each, taken: 0 }, 'covered');
  // Ward counts as block does.
  b = parry(['stoneSign', 'slash']);
  b.act({ type: 'card', index: 0 });
  assert.equal(b.previewCounter(1).taken, Math.max(0, each - b.player().ward));
  // A dodge makes the answer miss.
  b = parry(['sidestep', 'slash']);
  b.act({ type: 'card', index: 0 });
  assert.equal(b.previewCounter(1).taken, 0);
  // Block smaller than the answer: the difference.
  b = parry(['brace', 'slash'], { defense: 0 });
  const bare = b.previewCounter(1).each;
  const data = b.serialize();
  data.player.block = bare - 2;
  const part = restoreBattle(data, SEED).battle;
  assert.deepEqual(part.previewCounter(1), { each: bare, taken: 2 });
});

test('the screen says it: the plate, the sentence and the hint change once the block is up', () => {
  const b = parry(['brace', 'slash']);
  const each = b.previewCounter(1).each;
  // Before: how to do it.
  assert.equal(row(b).brief, `Parrying · answers ${each}`);
  assert.equal(row(b).counter, String(each));
  assert.equal(row(b).counterTaken, each);
  assert.match(row(b).intentText, /block first, and the answer lands on your block$/);
  assert.match(battleText.describeHint(b, null), /It answers each strike: Guard or block first and the answer lands on your block\./);
  // After a Brace: that it is done.
  b.act({ type: 'card', index: 0 });
  assert.equal(row(b).brief, `Parrying · answers ${each} · blocked`);
  assert.equal(row(b).counter, String(each), 'the answer itself is unchanged');
  assert.equal(row(b).counterTaken, 0);
  assert.match(row(b).intentText, /your block covers it: strike$/);
  assert.match(battleText.describeHint(b, null), /Your block covers its answer: you can strike\./);
  // Part covered.
  const data = b.serialize();
  data.player.block = each - 1;
  const part = restoreBattle(data, SEED).battle;
  assert.equal(row(part).brief, `Parrying · answers ${each} · 1 gets through`);
  assert.match(row(part).intentText, /your block takes some: 1 would get through$/);
  assert.match(battleText.describeHint(part, null), /Your block takes some of its answer: 1 would get through\./);
  assert.deepEqual([battleText.coverText({ each: 4, taken: 0 }), battleText.coverText({ each: 4, taken: 4 })],
    ['your block covers it: strike', 'block first, and the answer lands on your block']);
});

test('nothing is said of a parry when nothing parries, or when there is nothing left to strike with', () => {
  const b = parry(['brace']);
  b.act({ type: 'endTurn' });
  assert.notEqual(foe(b).intent.kind, 'counter');
  assert.ok(!/answer/.test(battleText.describeHint(b, null)));
  const spent = parry(['slash']);
  const data = spent.serialize();
  data.player.energy = 0;
  assert.match(battleText.describeHint(restoreBattle(data, SEED).battle, null), /answer/, 'the Attack is free: it can still be struck');
  data.player.attacked = true;
  assert.ok(!/answer/.test(battleText.describeHint(restoreBattle(data, SEED).battle, null)), 'the bar used and no energy');
});
