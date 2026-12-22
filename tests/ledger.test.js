/**
 * What lasts: the report's "kept for good" (systems/expedition.js keptOf,
 * tally.kept) and the Company's Ledger (systems/ledger.js, data/ledger.js).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../src/world/world.js';
import { createGame, setOut } from '../src/core/game.js';
import { recordTurn, lastReport } from '../src/systems/expedition.js';
import { ledgerOf, ledgerTotal, isBackgroundOpen, isRelicOpen, ledgerStores } from '../src/systems/ledger.js';
import { LEDGER_STEPS, HELD_RELICS, HELD_BACKGROUNDS } from '../src/data/ledger.js';
import { relicsNotCarried } from '../src/systems/relics.js';
import { chooseWanderer, checkChooseWanderer, wandererOf } from '../src/systems/wanderer.js';
import { knowsBlueprint } from '../src/systems/blueprints.js';
import { countOf } from '../src/systems/inventory.js';
import { RELIC_IDS } from '../src/data/relics.js';
import { BACKGROUNDS } from '../src/data/wanderer.js';
import { isChargedCard } from '../src/data/battleCards.js';
import { keptChips, ledgerView } from '../src/ui/expeditionText.js';

const world = createWorld('everwake', 40);
const fresh = () => createGame(world);
/** End the expedition under way with `events` as its last turn (a return), and `insight` added to what it earned. */
function finish(game, events = [], insight = 0) {
  const r = recordTurn(game, { action: { type: 'wait' }, events: [...events, { type: 'returned', number: game.expedition.number }] });
  assert.ok(r, 'the expedition ended');
  // Insight is worked out from the tally; for these tests, a round sum on top.
  if (insight) {
    r.insight.total += insight;
    r.insight.banked += insight;
    r.ledger.after += insight;
  }
  return r;
}

test('the ledger data: steps in rising order, every unlock real', () => {
  LEDGER_STEPS.forEach((s, i) => { if (i) assert.ok(s.at > LEDGER_STEPS[i - 1].at); });
  for (const id of HELD_RELICS) assert.ok(RELIC_IDS.includes(id), id);
  for (const id of HELD_BACKGROUNDS) assert.ok(BACKGROUNDS.some((b) => b.id === id), id);
  for (const s of LEDGER_STEPS) if (s.unlock.blueprint) assert.ok(isChargedCard(s.unlock.blueprint), s.unlock.blueprint);
  assert.ok(!HELD_BACKGROUNDS.includes('hardy') && !HELD_BACKGROUNDS.includes('hunter'), 'Hardy and Hunter are open from the start');
});

test('the ledger counts every expedition’s insight, never spent', () => {
  const game = fresh();
  assert.deepEqual(ledgerOf(game), { total: 0, passed: [], next: LEDGER_STEPS[0], from: 0 });
  game.progress.history = [{ insight: { total: 30, banked: 30 } }, { insight: { total: 160, banked: 80 } }];
  game.progress.insight = 0; // spent
  assert.equal(ledgerTotal(game), 110, 'what was banked, not what was earned');
  const l = ledgerOf(game);
  assert.deepEqual(l.passed.map((s) => s.at), [30, 80]);
  assert.equal(l.next.at, 135);
  assert.equal(l.from, 80);
});

test('held backgrounds and relics open with their steps; a background already chosen is kept', () => {
  const game = fresh();
  for (const id of HELD_BACKGROUNDS) assert.equal(isBackgroundOpen(game, id), false, id);
  assert.equal(checkChooseWanderer(game, { ...wandererOf(game), background: 'soldier' }).reason, 'locked');
  assert.ok(chooseWanderer(game, { ...wandererOf(game), background: 'hunter' }).ok);
  for (const id of HELD_RELICS) assert.ok(!relicsNotCarried(game).includes(id), id);
  game.progress.history = [{ insight: { total: 170, banked: 170 } }];
  assert.ok(isBackgroundOpen(game, 'soldier'));
  assert.ok(!isBackgroundOpen(game, 'wayfinder'));
  assert.ok(isRelicOpen(game, 'twinFang') && isRelicOpen(game, 'coalHeart'));
  assert.ok(relicsNotCarried(game).includes('twinFang'));
  assert.ok(!isRelicOpen(game, 'glassMoth'));
  assert.ok(chooseWanderer(game, { ...wandererOf(game), background: 'soldier' }).ok);
  // Changing the look keeps a background whatever the ledger says.
  game.progress.history = [];
  assert.ok(checkChooseWanderer(game, { ...wandererOf(game), cloak: 'dusk' }).ok);
});

test('an expedition that passes a step learns its blueprint, and the report says so', () => {
  const game = fresh();
  game.progress.history = [{ insight: { total: 75, banked: 75 } }];
  assert.ok(!knowsBlueprint(game, 'bandage'));
  // The finish works the ledger out from the report's own insight: give the report enough by tally.
  game.expedition.tally.places = 2; // 2 places: 10 insight (systems/progression.js INSIGHT.place)
  const r = finish(game);
  assert.ok(r.insight.total >= 5, `insight ${r.insight.total}`);
  assert.equal(r.ledger.before, 75);
  assert.deepEqual(r.ledger.steps.map((e) => e.name), ['The surgeon’s notes']);
  assert.ok(knowsBlueprint(game, 'bandage'));
  assert.equal(lastReport(game).ledger.after, 75 + r.insight.banked);
});

test('a step moved behind an older campaign’s total still teaches its blueprint, once', () => {
  const game = fresh();
  game.progress.history = [{ insight: { total: 95, banked: 95 } }]; // past 80 now, short of the 100 it was
  assert.deepEqual(finish(game).ledger.steps.map((e) => e.unlock.blueprint), ['bandage']);
  assert.ok(knowsBlueprint(game, 'bandage'));
  assert.ok(setOut(game).ok);
  assert.deepEqual(finish(game).ledger.steps, []);
});

test('stores go into the pack at every setting out', () => {
  const game = fresh();
  finish(game);
  const rations = countOf(game.player.inventory, 'rations');
  game.progress.history[0].insight.banked = 340; // past the quartermaster's step
  assert.deepEqual(ledgerStores(game), { rations: 1 });
  assert.ok(setOut(game).ok);
  assert.ok(countOf(game.player.inventory, 'rations') >= Math.min(rations + 1, 1), 'a ration more, as far as the pack holds');
});

test('kept for good: what lasts is listed in order, and a tier only the first time ever', () => {
  const game = fresh();
  const r = finish(game, [
    { type: 'techniqueLearned', technique: 'rend' },
    { type: 'attuned', at: { q: 0, r: 0 }, name: 'The Old Stone' },
    { type: 'tierEntered', tier: 'mid', name: 'Mid Wilds', index: 1 },
    { type: 'gathered', resource: 'wood', amount: 1 },
    { type: 'techniqueMastered', technique: 'rend' },
  ]);
  assert.deepEqual(r.kept.map((k) => k.kind), ['technique', 'waystone', 'tier', 'mastered']);
  const chips = keptChips(r);
  assert.equal(chips.length, 4);
  assert.match(chips[1], /The Old Stone/);
  // The next expedition reaching the Mid Wilds again keeps nothing for it.
  assert.ok(setOut(game).ok);
  const again = finish(game, [{ type: 'tierEntered', tier: 'mid', name: 'Mid Wilds', index: 1 }]);
  assert.deepEqual(again.kept, []);
});

test('the ledger view: a bar between the last step and the next, and the steps this run passed', () => {
  const game = fresh();
  game.progress.history = [{ insight: { total: 97, banked: 97 }, ledger: { before: 70, after: 97, steps: [{ type: 'ledgerStep', step: 1, name: 'The surgeon’s notes', unlock: { blueprint: 'bandage' }, at: 80 }] } }];
  const v = ledgerView(game, game.progress.history[0]);
  assert.equal(v.total, 97);
  assert.equal(v.next.at, 135);
  assert.ok(v.share > 0.25 && v.share < 0.35, String(v.share)); // 17 of the 55 from 80 to 135
  assert.equal(v.passed.length, 1);
  assert.match(v.passed[0].text, /Bandage/);
  assert.match(v.nextText, /38 more/);
});
