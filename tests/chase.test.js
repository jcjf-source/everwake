/**
 * The order a hunted turn is shown in (render/chase.js): the wanderer lands,
 * then the Hound comes after. Presentation timing only.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CHASE, addMove, arrival, chaseDialFrom, fightHold, lunge, moveAt, setOffAt, shownBy } from '../src/render/chase.js';
import { createEnemyWalks } from '../src/render/enemyWalk.js';
import { facingTurn, turnBetween } from '../src/render/figurePlace.js';

const H = (q, r = 0) => ({ q, r });

test('the dial comes from ?chase=: a gap in ms, off, or the default', () => {
  assert.deepEqual(chaseDialFrom(''), { on: true, gap: CHASE.gap });
  assert.deepEqual(chaseDialFrom('?seed=3'), { on: true, gap: CHASE.gap });
  assert.deepEqual(chaseDialFrom('?chase=off'), { on: false, gap: CHASE.gap });
  assert.deepEqual(chaseDialFrom('?chase=OFF&move=weight'), { on: false, gap: CHASE.gap });
  assert.deepEqual(chaseDialFrom('?chase=120'), { on: true, gap: 120 });
  assert.deepEqual(chaseDialFrom('?chase=0'), { on: true, gap: 0 });
  assert.deepEqual(chaseDialFrom('?chase=-100'), { on: true, gap: -100 });
  assert.deepEqual(chaseDialFrom('?chase=99999'), { on: true, gap: CHASE.maxGap });
  assert.deepEqual(chaseDialFrom('?chase=-99999'), { on: true, gap: CHASE.minGap });
  assert.deepEqual(chaseDialFrom('?chase=soon'), { on: true, gap: CHASE.gap });
  assert.deepEqual(chaseDialFrom('?chase='), { on: true, gap: CHASE.gap });
});

test('it sets off once the wanderer has landed, a little over the landing\'s tail', () => {
  assert.ok(CHASE.gap < 0 && CHASE.gap > -150, 'the default overlaps the landing slightly');
  assert.ok(CHASE.move >= 200 && CHASE.move <= 260, 'its move is shorter than a step');
  // A step by hand that lands in 660 ms.
  assert.equal(setOffAt(1000, { landIn: 660 }), 1000 + 660 + CHASE.gap);
  assert.equal(setOffAt(1000, { landIn: 660, gap: 100 }), 1760);
  // The wanderer stood (waited, gathered): it moves at once, never before now.
  assert.equal(setOffAt(1000, { landIn: 0 }), 1000);
  assert.equal(setOffAt(1000, { landIn: 20, gap: -60 }), 1000);
  assert.equal(setOffAt(1000, { landIn: 0, gap: 200 }), 1200);
  // On a walk it is under way before the next step is taken, whatever the gap.
  assert.equal(setOffAt(1000, { landIn: 530, nextIn: 500 }), 1470);
  assert.equal(setOffAt(1000, { landIn: 530, nextIn: 500, gap: 400 }), 1470);
  assert.equal(setOffAt(1000, { landIn: 530, nextIn: 500, gap: -200 }), 1330);
});

test('a single step: the wanderer moves and lands, then the Hound makes its move', () => {
  const moves = addMove([], H(0), H(1), 1000, { landIn: 660 });
  assert.equal(moves.length, 1);
  assert.deepEqual([moves[0].from, moves[0].to], [H(0), H(1)]);
  assert.equal(moves[0].start, 1600);
  assert.equal(moves[0].end, 1600 + CHASE.move);
  assert.equal(shownBy(moves), 1840);
  // While the wanderer crosses, it has not left its hex.
  for (const now of [1000, 1300, 1599]) assert.deepEqual(moveAt(moves, now), { from: H(0), to: H(1), k: 0, t: 0, moving: false });
  // Then it crosses, never going back, and is done.
  let before = 0;
  for (let now = 1600; now < 1840; now += 16) {
    const m = moveAt(moves, now);
    assert.ok(m.moving && m.k >= before && m.k < 1);
    before = m.k;
  }
  assert.ok(before > 0.95);
  assert.equal(moveAt(moves, 1840), null);
  assert.equal(shownBy([]), 0);
});

test('the lunge springs off and is checked at the end', () => {
  assert.equal(lunge(0), 0);
  assert.equal(lunge(1), 1);
  assert.equal(lunge(-1), 0);
  assert.equal(lunge(2), 1);
  for (let t = 0; t < 1; t += 0.02) assert.ok(lunge(t + 0.02) >= lunge(t));
  assert.ok(lunge(0.5) > 0.55, 'ahead of a steady pace by the middle');
  assert.ok(lunge(1) - lunge(0.95) < lunge(0.05) - lunge(0), 'slower at the end than at the start');
});

test('on a walk each move is under way when the next step comes, and is left to finish', () => {
  // Steps every 500 ms; each glide lasts 530.
  let moves = [];
  let now = 1000;
  for (let step = 1; step <= 4; step++) {
    moves = addMove(moves, H(0), H(step), now, { landIn: 530, nextIn: 500 });
    const mine = moves[moves.length - 1];
    assert.equal(mine.start, now + 470, 'just before the next step');
    assert.equal(mine.end - mine.start, CHASE.move, 'at its own pace, not hurried');
    assert.deepEqual([mine.from, mine.to], [H(step - 1), H(step)]);
    assert.ok(moves.length <= 2);
    now += 500;
    assert.ok(moveAt(moves, now).moving, 'under way as the next step is taken');
  }
  // The pace of the walk is the wanderer's: the Hound is one move behind, no more.
  assert.equal(shownBy(moves), 1000 + 3 * 500 + 470 + CHASE.move);
});

test('a step taken before the Hound has set off: that move is made at once, quickly, and the new one follows the new landing', () => {
  let moves = addMove([], H(0), H(1), 1000, { landIn: 660 });
  // Tapped again 200 ms on: the first move had not begun.
  moves = addMove(moves, H(0), H(1 + 1), 1200, { landIn: 590 });
  assert.equal(moves.length, 2);
  assert.deepEqual([moves[0].start, moves[0].end], [1200, 1200 + CHASE.hurry]);
  assert.deepEqual([moves[0].from, moves[0].to], [H(0), H(1)]);
  assert.deepEqual([moves[1].from, moves[1].to], [H(1), H(2)]);
  assert.equal(moves[1].start, 1200 + 590 + CHASE.gap);
  // It is drawn somewhere between its hexes at every moment: no jump.
  let last = 0;
  for (let now = 1200; now < shownBy(moves); now += 10) {
    const m = moveAt(moves, now);
    const along = m.from.q + (m.to.q - m.from.q) * m.k;
    assert.ok(along >= last - 1e-9 && along - last < 0.2, `no jump at ${now}`);
    last = along;
  }
  // Tapped faster than it can follow: each waiting move is hurried in turn, none skipped, none overlapping.
  let quick = [];
  for (let i = 1; i <= 5; i++) quick = addMove(quick, H(0), H(i), 1000 + i * 60, { landIn: 590 });
  for (let i = 1; i < quick.length; i++) {
    assert.ok(quick[i].start >= quick[i - 1].end);
    assert.deepEqual(quick[i].from, quick[i - 1].to);
  }
  assert.deepEqual(quick[quick.length - 1].to, H(5));
  // Moves that are over are dropped; one under way is not touched.
  const under = addMove([{ from: H(0), to: H(1), start: 0, end: 100 }, { from: H(1), to: H(2), start: 900, end: 1140 }], H(0), H(3), 1000, { landIn: 0 });
  assert.equal(under.length, 2);
  assert.deepEqual([under[0].start, under[0].end], [900, 1140]);
  assert.equal(under[1].start, 1140, 'the next waits for it');
});

test('it settles as it stops: past its hex and back, tipped forward and sunk, then still', () => {
  assert.equal(arrival(-1), null);
  assert.equal(arrival(CHASE.settle), null);
  const first = arrival(0);
  assert.ok(Math.abs(first.over) < 1e-9 && Math.abs(first.lean) < 1e-9 && Math.abs(first.sy - 1) < 1e-9, 'it starts where the move ended');
  let most = 0;
  for (let ms = 0; ms < CHASE.settle; ms += 8) {
    const a = arrival(ms);
    assert.ok(a.over >= 0 && a.over <= CHASE.over && a.lean >= 0 && a.lean <= CHASE.lean && a.sy <= 1 && a.sy >= 1 - CHASE.crouch);
    assert.ok(a.amount >= 0 && a.amount <= 1);
    most = Math.max(most, a.lean);
  }
  assert.ok(most > CHASE.lean * 0.5, 'it shows');
  assert.ok(arrival(CHASE.settle - 1).lean < 0.01, 'and ends still');
});

test('a fight waits to open until the move that led to it has been shown and the wanderer has landed', () => {
  assert.equal(fightHold(1000, {}), 0, 'no move to show: it opens at once');
  assert.equal(fightHold(1000, { shown: 0, landAt: 1500 }), 0, 'an ordinary fight is not held for the landing alone');
  assert.equal(fightHold(1000, { shown: 1400, landAt: 1200 }), 400 + CHASE.beat);
  assert.equal(fightHold(1000, { shown: 1100, landAt: 1500 }), 500 + CHASE.beat);
  assert.equal(fightHold(1000, { shown: 800, landAt: 0 }), 0, 'already shown');
  assert.equal(fightHold(1000, { shown: 9000, landAt: 0, since: 1000 }), CHASE.maxHold, 'never for long');
  assert.equal(fightHold(2400, { shown: 9000, landAt: 0, since: 1000 }), 0);
});

test('in turn, the Hound stands while the wanderer crosses, then lunges after them, settles and stands', () => {
  const walks = createEnemyWalks();
  const hound = (q) => [{ id: 9, type: 'hound', position: H(q) }];
  const chase = { landIn: 600, gap: -60, nextIn: null };
  let now = 1000;
  assert.equal(walks.sample(hound(0), now, { chase }).size, 0, 'first seen: it stands where it is');
  assert.equal(walks.shownBy(), 0);
  // The turn: its true hex is the next one, but it is drawn on the one it has yet to leave.
  let m = walks.sample(hound(1), now += 16, { chase }).get(9);
  const noticed = now;
  assert.deepEqual([m.from, m.to, m.k, m.amount], [H(0), H(0), 0, 0]);
  assert.equal(walks.shownBy(), noticed + 540 + CHASE.move);
  for (; now < noticed + 530; now += 16) {
    m = walks.sample(hound(1), now, { chase: { ...chase, landIn: 0 } }).get(9); // (later times are not asked: only the turn's)
    assert.deepEqual([m.from, m.to, m.k], [H(0), H(0), 0], 'waiting');
  }
  // It crosses in about CHASE.move, legs going.
  let before = 0;
  let moved = 0;
  for (now = noticed + 540; now < noticed + 540 + CHASE.move; now += 16) {
    m = walks.sample(hound(1), now, { chase }).get(9);
    assert.deepEqual([m.from, m.to], [H(0), H(1)]);
    assert.ok(m.k >= before && m.k < 1 && m.amount > 0 && m.phase >= 0 && m.phase < 1);
    before = m.k;
    moved++;
  }
  assert.ok(moved >= 14 && before > 0.9);
  // Then the settle: a little past its hex, tipped, turning to the wanderer; and it stands.
  m = walks.sample(hound(1), now += 40, { chase }).get(9);
  assert.deepEqual([m.from, m.to], [H(0), H(1)]);
  assert.ok(m.k > 1 && m.k <= 1 + CHASE.over && m.lean > 0 && m.sy < 1 && m.face > 0 && m.face < 1);
  let stood = null;
  for (let i = 0; i < 40 && stood === null; i++) if (!walks.sample(hound(1), now += 16, { chase }).get(9)) stood = now;
  assert.ok(stood !== null && stood - (noticed + 540 + CHASE.move) <= CHASE.settle + 32);
  assert.equal(walks.shownBy(), 0);
  // Reduced motion, a jump, or out of sight: nothing is walked or waited for.
  assert.equal(walks.sample(hound(2), now += 16, { chase, motion: false }).size, 0);
  assert.equal(walks.sample(hound(6), now += 16, { chase }).size, 0);
  assert.equal(walks.shownBy(), 0);
  // A wolf has no walk: it is never held back.
  assert.equal(walks.sample([{ id: 1, type: 'wolf', position: H(0) }], now += 16, { chase }).size, 0);
  assert.equal(walks.sample([{ id: 1, type: 'wolf', position: H(1) }], now += 16, { chase }).size, 0);
});

test('a turn blends the short way round', () => {
  assert.equal(turnBetween(1, 2, 0), 1);
  assert.equal(turnBetween(1, 2, 1), 2);
  assert.ok(Math.abs(turnBetween(1, 2, 0.5) - 1.5) < 1e-12);
  assert.ok(Math.abs(turnBetween(3, -3, 0.5) - Math.PI) < 0.01, 'across the join, not the long way back');
  assert.equal(turnBetween(facingTurn(1, 0), 0.4, undefined), facingTurn(1, 0));
});
