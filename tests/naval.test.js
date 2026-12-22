import test from 'node:test';
import assert from 'node:assert/strict';
import { engage, issue, lanes, orders, incoming, wakeWord } from '../src/systems/naval.js';

function ship(kind = 'reef') {
  return { battle: engage(kind, 42), hull: 18, damage: [false, false, false], wake: 0, cargo: 4 };
}
const option = (s, id) => orders(s).find(o => o.id === id);

test('helm moves stations across locked lanes, rejects the edge without spending crew', () => {
  const s = ship();
  const b = s.battle;
  assert.deepEqual(b.targets, [3]);
  issue(s, 'left');
  assert.deepEqual(incoming(s).struck, [false, false, true]);
  issue(s, 'turn');
  assert.deepEqual(incoming(s).struck, [true, false, false]);
  issue(s, 'left');
  assert.deepEqual(lanes(b), [2, 1, 0]);
  assert.equal(incoming(s).loss, 0);
  const before = structuredClone(s);
  for (const id of ['left', 'guns', 'nonsense']) assert.equal(issue(s, id), null);
  assert.deepEqual(s, before);
});

test('a leak disables guns, ticks next turn, and can be pumped before firing', () => {
  const s = ship();
  issue(s, 'end');
  assert.equal(s.hull, 15);
  assert.ok(option(s, 'guns').disabled);
  assert.equal(incoming(s).loss, 5);
  issue(s, 'repair');
  assert.equal(s.hull, 17);
  assert.equal(incoming(s).loss, 4);
  assert.ok(issue(s, 'guns'));
  assert.equal(s.battle.crew, 0);
});

test('split salvos foul the helm and bow, guard soaks shots stern first', () => {
  for (const brace of [false, true]) {
    const s = ship('corsair');
    if (brace) issue(s, 'guard');
    const predicted = incoming(s).loss;
    issue(s, 'end');
    assert.equal(s.hull, 18 - predicted);
    assert.deepEqual(s.damage, [!brace, false, true]);
    assert.equal(option(s, 'left').cost, brace ? 1 : 2);
    assert.ok(option(s, 'spear').disabled);
  }
});

test('weak point harpoons are silent, powder is seeded and rough water carries sound', () => {
  const s = ship();
  s.battle.weak = 4;
  s.battle.enemy = 3;
  issue(s, 'spear');
  assert.equal(s.battle.hp, 12);
  assert.equal(s.wake, 0);
  assert.ok(option(s, 'spear').disabled);
  s.battle.hp = 9;
  const copy = JSON.parse(JSON.stringify(s));
  const rough = structuredClone(s);
  rough.battle.rough = true;
  for (const x of [s, copy, rough]) assert.equal(issue(x, 'guns').outcome, 'won');
  assert.deepEqual(copy, s);
  assert.equal(rough.wake, s.wake + 6);
});

test('chain shot interrupts, breach supersedes lethal damage and forces an escape decision', () => {
  const s = ship();
  issue(s, 'chain');
  assert.equal(incoming(s).loss, 0);
  s.wake = 90;
  s.battle.hp = 9;
  s.battle.enemy = 3;
  assert.equal(wakeWord(s.wake), 'Close');
  issue(s, 'guns');
  assert.ok(s.battle.breach);
  assert.equal(issue(s, 'end'), null);
  const copy = structuredClone(s);
  copy.hull = 6;
  assert.equal(issue(copy, 'dive').outcome, 'sunk');
  assert.equal(issue(s, 'cut').outcome, 'escaped');
  assert.equal(s.cargo, 0);
  assert.equal(s.battle, null);
});

test('one crew can clear a particular station without healing other faults', () => {
  const s = ship('corsair');
  issue(s, 'end');
  issue(s, 'fix0');
  assert.deepEqual(s.damage, [false, false, true]);
  assert.equal(option(s, 'left').cost, 1);
  assert.equal(issue(s, 'fix0'), null);
  assert.equal(s.battle.crew, 3);
  issue(s, 'fix2');
  assert.equal(s.hull, 14);
  assert.ok(issue(s, 'guns'));
});

test('every legal end-round preview agrees with hull and broken stations', () => {
  for (const kind of ['reef','eel','corsair','ghost','kraken']) {
    for (let pos = 1; pos <= 5; pos++) for (const facing of [1,-1]) for (const guard of [0,3]) {
      const s = ship(kind);
      Object.assign(s.battle, { pos, facing, guard });
      const { loss, harm } = incoming(s);
      issue(s, 'end');
      assert.equal(s.hull, 18 - loss);
      assert.deepEqual(s.damage, harm.map(Boolean));
    }
  }
});
