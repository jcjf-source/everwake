import { test } from 'node:test';
import assert from 'node:assert/strict';
import { asciiGame } from './helpers/asciiMap.js';
import { createGame, setOut } from '../src/core/game.js';
import { PROJECTS } from '../src/data/research.js';
import { createWorld } from '../src/world/world.js';
import { addItems, countOf } from '../src/systems/inventory.js';
import { buildingsOf, checkResearch, doResearch, researchView } from '../src/systems/research.js';
import { finishExpedition, recordTurn, returnYield } from '../src/systems/expedition.js';
import { describeInsight, homeYieldText, reportDetails, returnButton } from '../src/ui/expeditionText.js';
import { describeResearchEvent, projectGives, projectRow } from '../src/ui/researchText.js';
import { ledgerTotal } from '../src/systems/ledger.js';
import { restoreGame, serializeGame } from '../src/systems/persistence.js';

const buildings = { herbGarden: 1, stoneYard: 1, scribeDesk: 1 };
const improved = { herbGarden: 2, stoneYard: 2, scribeDesk: 2 };
const trip = [
  { type: 'gathered', resource: 'herbs', amount: 3 },
  { type: 'battleEnded', outcome: 'won' },
  { type: 'interacted', found: {} },
];
const returnHome = (game, events = []) => recordTurn(game, {
  action: { type: 'return' }, events: [...events, { type: 'returned' }],
});

test('building consumes the listed materials once, keeps lore and never rewards an earlier trip', () => {
  const { game } = asciiGame(['S . .', '. . .']);
  addItems(game.player.inventory, { wood: 13, stone: 8, herbs: 2 });
  for (const id of Object.keys(buildings)) {
    assert.equal(PROJECTS[id].building, true);
    assert.equal(checkResearch(game, id).reason, 'onExpedition');
  }
  const report = returnHome(game, trip);
  assert.equal(report.homeYield, undefined);
  assert.deepEqual(buildingsOf(game), []);
  assert.equal(homeYieldText(report), '');
  assert.deepEqual(researchView(game).projects.filter((p) => p.def.building).map((p) => projectRow(p).button), ['Build', 'Build', 'Build']);
  const balance = game.progress.insight;
  assert.deepEqual(doResearch(game, 'herbGarden').event.spent, { wood: 4, herbs: 2 });
  assert.deepEqual(doResearch(game, 'stoneYard').event.spent, { stone: 5, wood: 3 });
  assert.deepEqual(checkResearch(game, 'scribeDesk').missing, [{ kind: 'lore', need: 2, have: 0 }]);
  game.progress.lore = ['wrenJournal', 'companyLedger'];
  assert.deepEqual(doResearch(game, 'scribeDesk').event.spent, { wood: 6, stone: 3 });
  assert.deepEqual(game.progress.research, buildings);
  assert.deepEqual(buildingsOf(game), Object.keys(buildings));
  assert.deepEqual(returnYield(game), {}, 'a new building cannot claim the previous expedition');
  for (const p of researchView(game).projects.filter((p) => p.def.building)) {
    const row = projectRow(p);
    assert.equal(row.button, 'Improve');
    assert.ok(row.chips.length > 0);
    assert.match(row.headline, /each time you return after/);
    assert.match(row.gain, /^Now \+/);
  }
  for (const id of Object.keys(buildings)) assert.equal(doResearch(game, id).reason, 'missing');
  assert.equal(game.progress.lore.length, 2);
  assert.equal(game.progress.insight, balance);
  for (const item of ['wood', 'stone', 'herbs']) assert.equal(countOf(game.player.inventory, item), 0);
});

test('a safe return pays each building once, and the desk can advance the Company’s Ledger', () => {
  const { game } = asciiGame(['S . .', '. . .']);
  game.progress.research = { ...buildings };
  addItems(game.player.inventory, { herbs: 6 });
  recordTurn(game, { action: { type: 'wait' }, events: [...trip, ...trip, ...Array(6).fill({ type: 'discovered' })] });
  const preview = returnButton({ homeYield: returnYield(game) });
  assert.deepEqual(preview.homeYield, returnYield(game));
  assert.equal(countOf(game.player.inventory, 'herbs'), 6);
  assert.equal(game.progress.insight, 0);
  const report = returnHome(game);
  assert.deepEqual(report.homeYield, preview.homeYield);
  assert.deepEqual(returnYield(game), {});
  assert.equal(returnButton().homeYield, undefined);
  assert.deepEqual(report.homeYield, { herbs: 3, stone: 2, wood: 1, insight: 8 });
  const line = '+3 herbs · +2 stone · +1 wood · +8 insight';
  assert.equal(homeYieldText(report), line);
  assert.ok(preview.label.includes(line));
  assert.equal(reportDetails(report).find((r) => r.key === 'homeYield').value, line);
  assert.match(describeInsight(report.insight, report.homeYield.insight), /^\+44 insight \(8 from the scribe’s desk\)/);
  assert.equal(report.pack.items.herbs, 6, 'pack records the herbs carried home');
  assert.equal(report.insight.total, 36, 'field earnings');
  assert.equal(report.insight.banked, 44);
  assert.equal(report.ledger.steps[0].at, 40);
  assert.equal(finishExpedition(game, { type: 'returned' }), null);
  assert.equal(game.progress.history.length, 1);
  assert.equal(ledgerTotal(game), 44);
  assert.equal(game.progress.insight, 44);
  assert.equal(countOf(game.player.inventory, 'herbs'), 9);
  assert.equal(countOf(game.player.inventory, 'wood'), 1);
  assert.equal(countOf(game.player.inventory, 'stone'), 2);
  assert.ok(setOut(game).ok);
  assert.equal(returnHome(game).homeYield, undefined);
  assert.equal(countOf(game.player.inventory, 'herbs'), 9);
});

test('an improved building pays its new level in place of the old, and there is nothing past it', () => {
  const { game } = asciiGame(['S . .', '. . .']);
  returnHome(game);
  game.progress.research = { ...buildings };
  addItems(game.player.inventory, { wood: 8, herbs: 6 });
  assert.equal(checkResearch(game, 'herbGarden').ok, true);
  const { event } = doResearch(game, 'herbGarden');
  assert.deepEqual(event.spent, { wood: 8, herbs: 6 });
  assert.match(describeResearchEvent(event), /^Herb garden improved from .*\+5 herbs and \+1 healing potion each time/);
  assert.equal(doResearch(game, 'herbGarden').reason, 'done');
  const row = projectRow(researchView(game).projects.find((p) => p.id === 'herbGarden'));
  assert.deepEqual([row.button, row.gain, row.detail], ['Built', '', projectGives(PROJECTS.herbGarden, 2)]);
  game.progress.research = { ...improved };
  assert.ok(setOut(game).ok);
  assert.deepEqual(returnHome(game, trip).homeYield, { herbs: 5, healingPotion: 1, stone: 4, wood: 3, insight: 14 });
});

test('only the matching deeds count, and a fall gives no building rewards', () => {
  const { game } = asciiGame(['S . .', '. . .']);
  game.progress.research = { ...buildings };
  const report = returnHome(game, [
    { type: 'gathered', resource: 'wood', amount: 2 },
    { type: 'battleEnded', outcome: 'fled' },
    { type: 'interacted', found: { herbs: 2 }, again: true },
  ]);
  assert.equal(report.homeYield, undefined);
  assert.ok(setOut(game).ok);
  recordTurn(game, { action: { type: 'wait' }, events: trip });
  const fall = finishExpedition(game, { type: 'defeated', at: game.player.position });
  assert.equal(fall.homeYield, undefined);
  assert.equal(fall.insight.banked, 0);
  assert.deepEqual(game.progress.research, buildings);
  assert.ok(setOut(game).ok);
  assert.deepEqual(returnHome(game, [trip[0]]).homeYield, { herbs: 3 });
});

test('new buildings and reports survive a save alongside older reports, with no repeat payout', () => {
  const world = createWorld('buildings', 40);
  const game = createGame(world);
  returnHome(game);
  game.progress.research = { ...buildings };
  assert.ok(setOut(game).ok);
  const report = returnHome(game, trip);
  const raw = JSON.parse(JSON.stringify(serializeGame(game)));
  const load = () => restoreGame(raw, { radius: 40, makeWorld: () => world });
  const restored = load();
  assert.ok(restored.ok, restored.error);
  const saved = restored.game;
  assert.equal(saved.progress.history[0].homeYield, undefined);
  assert.deepEqual(saved.progress.history[1].homeYield, report.homeYield);
  assert.deepEqual(saved.progress.research, buildings);
  assert.equal(finishExpedition(saved, { type: 'returned' }), null);
  assert.equal(saved.progress.insight, game.progress.insight);
  assert.deepEqual(saved.player.inventory, game.player.inventory);
  raw.progress.research.herbGarden = 3;
  assert.match(load().error, /impossible level/);
});
