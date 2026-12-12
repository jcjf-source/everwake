import { test } from 'node:test';
import assert from 'node:assert/strict';
import { questsIn, QUESTS } from '../src/systems/quests.js';
import { questLog } from '../src/ui/questText.js';

const gameWith = ({ status = 'active', quests = [], insight = 0 } = {}) => ({
  expedition: { number: 1, status, startTurn: 0 },
  progress: { insight, quests: [...quests] },
});

test('a guard beaten and a return home each finish their quest once, and bank its insight', () => {
  const game = gameWith({ insight: 3 });
  assert.deepEqual(questsIn(game, [{ type: 'enemyDefeated', guard: false }]), [], 'a beast on the road is not a guard');
  assert.deepEqual(questsIn(game, [{ type: 'enemyDefeated', guard: true }]), [{ type: 'questDone', quest: 'guard', insight: QUESTS.guard.insight }]);
  assert.deepEqual(questsIn(game, [{ type: 'enemyDefeated', guard: true }]), [], 'not twice');
  assert.equal(questsIn(game, [{ type: 'returned', number: 1 }]).length, 1);
  assert.deepEqual(game.progress.quests, ['guard', 'home']);
  assert.equal(game.progress.insight, 3 + QUESTS.guard.insight + QUESTS.home.insight);
  // The pass opened is the Stair-warden defeated.
  // A keeper fallen is a seal broken; the quest is done once enough are for the stair to be gone down.
  assert.deepEqual(questsIn(game, [{ type: 'sealBroken', enemy: 'stoneKeeper', won: 1, of: 3, needed: 2 }]), [], 'one seal is not enough');
  assert.deepEqual(questsIn(game, [{ type: 'sealBroken', enemy: 'thornKeeper', won: 2, of: 3, needed: 2 }]), [{ type: 'questDone', quest: 'seals', insight: QUESTS.seals.insight }]);
  assert.deepEqual(questsIn(game, [{ type: 'sealBroken', enemy: 'ironKeeper', won: 3, of: 3, needed: 2 }]), [], 'not twice');
  assert.deepEqual(questsIn(game, [{ type: 'passOpened', guardian: 'stairWarden' }]), [{ type: 'questDone', quest: 'warden', insight: 100 }]);
  assert.deepEqual(game.progress.quests, ['guard', 'home', 'seals', 'warden']);
  assert.deepEqual([QUESTS.guard.insight, QUESTS.home.insight], [40, 40]);
});

test('the Log lists each quest ticked as it is done, counts those left, and keeps them once all are done', () => {
  const fresh = questLog(gameWith());
  assert.deepEqual(fresh.quests.map((q) => q.done), [false, false, false, false]);
  assert.equal(fresh.left, 4);
  assert.ok(fresh.quests.every((q) => q.title && q.how && q.insight > 0), 'each with its advice and what it pays');
  const one = questLog(gameWith({ quests: ['guard'] }));
  assert.deepEqual(one.quests.map((q) => q.done), [true, false, false, false]);
  assert.deepEqual([one.left, one.note], [3, '3 still to do.']);
  const all = questLog(gameWith({ quests: ['guard', 'home', 'seals', 'warden'] }));
  assert.deepEqual(all.quests.map((q) => q.done), [true, true, true, true]);
  assert.deepEqual([all.left, all.note], [0, 'Every quest is done.']);
  assert.equal(questLog(gameWith({ status: 'ended' })).left, 4, 'between expeditions too');
  assert.equal(questLog({ expedition: null, progress: {} }).left, 4, 'a save from before quests has none done');
});
