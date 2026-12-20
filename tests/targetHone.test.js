import { keepersOf } from '../src/systems/keepers.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, setOut } from '../src/core/game.js';
import { cardAs } from '../src/data/battleCards.js';
import { masteryRank, masteryView } from '../src/systems/deck.js';
import { finishExpedition } from '../src/systems/expedition.js';
import { restoreGame, serializeGame } from '../src/systems/persistence.js';
import {
  buyRequisition, checkRequisition, honeMasteryView, requisitionView,
} from '../src/systems/sanctuaryPrep.js';
import { masteryRows } from '../src/ui/pouchText.js';
import { createWorld } from '../src/world/world.js';

const world = createWorld('everwake', 40);

function atHome(insight = 70, keeperDefeated = true) {
  const game = createGame(world);
  finishExpedition(game, { type: 'returned', number: 1 });
  game.progress.mastered = ['rend', 'findGap'];
  if (keeperDefeated) game.enemies.kill(keepersOf(game)[0]);
  game.progress.insight = insight;
  return game;
}

test('the first Keeper unlocks both targeted and automatic permanent hones', () => {
  const game = atHome(70, false);
  for (const target of [undefined, 'rend']) {
    assert.deepEqual(buyRequisition(game, 'honeMastery', target), { ok: false, reason: 'keeperRequired' });
  }
  assert.equal(game.progress.insight, 70);
  assert.equal(rows(game)[0].hone, null);
  assert.match(rows(game)[0].next, /Defeat a Keeper/);
  game.enemies.kill(keepersOf(game)[0]);
  assert.equal(rows(game)[0].hone.disabled, false);
  assert.ok(buyRequisition(game, 'honeMastery', 'rend').ok);
});

function rows(game) {
  const view = masteryView(game);
  for (const m of view.mastered) m.hone = honeMasteryView(game, m.id);
  return masteryRows(view);
}

test('the chosen technique can be honed before the first one and stays honed after a save and a defeat', () => {
  const game = atHome(35);
  assert.equal(requisitionView(game).find((r) => r.id === 'honeMastery').target, 'rend');
  const choice = rows(game)[1].hone;
  assert.equal(choice.disabled, false);
  assert.equal(choice.price, 35);
  assert.ok(choice.preview.includes(cardAs('findGap', true).about));
  assert.match(choice.preview, /Rank II · Find the Gap\+/);
  const result = buyRequisition(game, 'honeMastery', 'findGap');
  assert.equal(result.ok, true);
  assert.equal(result.event.technique, 'findGap');
  assert.equal(game.progress.insight, 0);
  assert.equal(masteryRank(game, 'rend'), 1);
  assert.equal(masteryRank(game, 'findGap'), 2);
  assert.equal(rows(game)[1].hone, null);
  const save = JSON.parse(JSON.stringify(serializeGame(game, { savedAt: 'test' })));
  const back = restoreGame(save, { radius: 40, makeWorld: () => world });
  assert.ok(back.ok, back.error);
  assert.ok(setOut(back.game).ok);
  assert.deepEqual(back.game.player.deck.honed, ['findGap']);
  finishExpedition(back.game, { type: 'defeated', at: world.sanctuary, number: 2 });
  assert.ok(setOut(back.game).ok);
  assert.deepEqual(back.game.player.deck.honed, ['findGap']);
});

test('an unaffordable hone previews the upgrade and shows the exact shortfall', () => {
  const game = atHome(28);
  const { hone } = rows(game)[0];
  assert.ok(hone.disabled && hone.short);
  assert.equal(hone.note, '7 more insight needed');
  assert.ok(hone.preview.includes(cardAs('rend', true).about));
  assert.ok(hone.label.includes(hone.note));
  assert.deepEqual(buyRequisition(game, 'honeMastery', 'rend'), { ok: false, reason: 'tooCostly', cost: 35 });
  assert.equal(game.progress.insight, 28);
  assert.deepEqual(game.progress.honedMastery, []);
});

test('stale, invalid and duplicate choices never spend or switch targets, and the untargeted stone still works', () => {
  const game = atHome(105);
  assert.ok(buyRequisition(game, 'honeMastery', 'findGap').ok);
  for (const [id, reason] of [['findGap', 'alreadyHoned'], ['flick', 'notMastered'], ['missing', 'notMastered'], [null, 'notMastered']]) {
    assert.equal(checkRequisition(game, 'honeMastery', id).reason, reason);
    assert.equal(buyRequisition(game, 'honeMastery', id).reason, reason);
    assert.equal(honeMasteryView(game, id), null);
  }
  assert.deepEqual(game.progress.honedMastery, ['findGap']);
  assert.equal(game.progress.insight, 70);
  assert.equal(buyRequisition(game, 'honeMastery').event.technique, 'rend');
  assert.equal(buyRequisition(game, 'honeMastery').reason, 'noneToHone');
  assert.equal(game.progress.insight, 35);
});

test('honing is unavailable on an expedition', () => {
  const game = atHome();
  assert.ok(setOut(game).ok);
  assert.equal(honeMasteryView(game, 'rend'), null);
  assert.equal(buyRequisition(game, 'honeMastery', 'rend').reason, 'onExpedition');
  assert.deepEqual(game.progress.honedMastery, []);
  assert.equal(game.progress.insight, 70);
});
