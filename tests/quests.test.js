import { test } from 'node:test';
import assert from 'node:assert/strict';
import { questsIn, QUESTS } from '../src/systems/quests.js';
import { questTracker } from '../src/ui/questText.js';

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
});

test('the tracker shows each quest ticked as it is done, and goes once all are done', () => {
  assert.deepEqual(questTracker(gameWith()).quests.map((q) => q.done), [false, false]);
  assert.deepEqual(questTracker(gameWith({ quests: ['guard'] })).quests.map((q) => q.done), [true, false]);
  assert.equal(questTracker(gameWith({ quests: ['guard', 'home'] })), null);
  assert.equal(questTracker(gameWith({ status: 'ended' })), null, 'not between expeditions');
});
