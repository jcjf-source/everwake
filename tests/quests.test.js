import { test } from 'node:test';
import assert from 'node:assert/strict';
import { questsIn, QUESTS } from '../src/systems/quests.js';
import { questLog } from '../src/ui/questText.js';
import { createGame } from '../src/core/game.js';
import { createWorld } from '../src/world/world.js';
import { keepersOf, isSealedAt, unsealedKeeper } from '../src/systems/keepers.js';
import { restoreGame, serializeGame } from '../src/systems/persistence.js';

test('the quest tracks the initially unsealed keeper even after a different seal breaks', () => {
  const game = createGame(createWorld('everwake', 85));
  const target = unsealedKeeper(game);
  assert.equal(isSealedAt(game, target.site), false);
  const log = questLog(game);
  assert.deepEqual(log.quests.map((q) => q.id), ['guard', 'home', 'keeper', 'seals', 'warden']);
  assert.equal(log.left, 5);
  assert.deepEqual(log.quests[2].at, target.site);
  const other = keepersOf(game).find((k) => k !== target);
  const win = (k, won) => {
    k.health = 0;
    return questsIn(game, [{ type: 'sealBroken', enemy: k.type, at: k.site, won, needed: 2 }]);
  };
  assert.deepEqual(win(other, 1), []);
  assert.equal(unsealedKeeper(game), target);
  assert.deepEqual(win(target, 2).map((e) => e.quest), ['keeper', 'seals']);
  assert.deepEqual(win(target, 2), []);
  assert.equal(questLog(game).quests[2].at, undefined);
  assert.equal(game.progress.insight, QUESTS.keeper.insight + QUESTS.seals.insight);
});

test('the second seal unlocks optional goals, without locking the warden behind them', () => {
  const game = createGame(createWorld('everwake', 85));
  const [one, two, last] = keepersOf(game);
  const win = (keeper, won) => {
    game.enemies.kill(keeper);
    return questsIn(game, [{ type: 'sealBroken', enemy: keeper.type, won, needed: 2, of: 3 }]);
  };
  win(one, 1);
  assert.ok(!questLog(game).quests.some((q) => q.optional));
  win(two, 2);
  const list = questLog(game).quests;
  assert.deepEqual(list.slice(-6).map((q) => q.id), ['seals', 'frontier', 'deepLord', 'legendary', 'finalSeal', 'warden']);
  assert.equal(list.filter((q) => q.optional).length, 4);
  assert.deepEqual(list.at(-2).at, last.site);
  assert.equal(questsIn(game, [{ type: 'passOpened' }])[0].quest, 'warden');
  assert.deepEqual(questsIn(game, [
    { type: 'tierEntered', tier: 'mid' }, { type: 'lordSlain', enemy: 'greymane' },
    { type: 'techniqueLearned', technique: 'finisher' },
  ]), []);
  const events = [{ type: 'tierEntered', tier: 'deep' }, { type: 'lordSlain', enemy: 'oldWinter' },
    { type: 'techniqueLearned', technique: 'secondWind' }];
  const before = game.progress.insight;
  assert.deepEqual(questsIn(game, events).map((e) => e.quest), ['frontier', 'deepLord', 'legendary']);
  assert.deepEqual(questsIn(game, events), []);
  assert.ok(win(last, 3).some((e) => e.quest === 'finalSeal'));
  assert.equal(game.progress.insight - before, 200 + (last === unsealedKeeper(game) ? QUESTS.keeper.insight : 0));
});

test('preparation completed early is credited on unlocking, including expedition history', () => {
  const game = createGame(createWorld('everwake', 85));
  game.progress.history.push({ deepest: 2 });
  game.progress.trophies.push('kilnheart');
  game.progress.techniques.push('thousandCuts');
  assert.deepEqual(questsIn(game, [{ type: 'techniqueLearned', technique: 'thousandCuts' }]), []);
  const [a, b] = keepersOf(game);
  game.enemies.kill(a);
  game.enemies.kill(b);
  const earned = questsIn(game, [{ type: 'sealBroken', enemy: b.type, won: 2, needed: 2, of: 3 }]);
  assert.deepEqual(earned.filter((e) => QUESTS[e.quest].optional).map((e) => e.quest), ['frontier', 'deepLord', 'legendary']);
});

test('older saves with the keeper already defeated get credit once', () => {
  const game = createGame(createWorld('everwake', 85));
  game.enemies.kill(unsealedKeeper(game));
  const load = (g) => {
    const restored = restoreGame(serializeGame(g), { radius: 85, makeWorld: () => game.world });
    assert.ok(restored.ok, restored.error);
    return restored.game;
  };
  const restored = load(game);
  assert.equal(questLog(restored).quests[2].done, true);
  assert.equal(load(restored).progress.insight, QUESTS.keeper.insight);
});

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
  assert.doesNotMatch(fresh.quests.find(q => q.id === 'warden').how, /Drowned Reach/);
  assert.deepEqual(fresh.quests.map((q) => q.done), [false, false, false, false]);
  assert.equal(fresh.left, 4);
  assert.ok(fresh.quests.every((q) => q.title && q.how && q.insight > 0), 'each with its advice and what it pays');
  const one = questLog(gameWith({ quests: ['guard'] }));
  assert.deepEqual(one.quests.map((q) => q.done), [true, false, false, false]);
  assert.deepEqual([one.left, one.note], [3, '3 still to do.']);
  const all = questLog(gameWith({ quests: ['guard', 'home', 'seals', 'warden'] }));
  assert.match(all.quests.find(q => q.id === 'warden').how, /Drowned Reach in Atlas → Journey/);
  assert.deepEqual(all.quests.map((q) => q.done), [true, true, true, true]);
  assert.deepEqual([all.left, all.note], [0, 'Every quest is done.']);
  assert.equal(questLog(gameWith({ status: 'ended' })).left, 4, 'between expeditions too');
  assert.equal(questLog({ expedition: null, progress: {} }).left, 4, 'a save from before quests has none done');
});
