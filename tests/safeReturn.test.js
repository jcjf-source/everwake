/** Compare both endings of the same expedition, including the walk back to a fallen pack. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../src/world/world.js';
import { createGame, createTurnSystem, setOut } from '../src/core/game.js';
import { createCombatReactions } from '../src/systems/battleFlow.js';
import { addItem, equip, removeItem } from '../src/systems/inventory.js';
import { offerSpoils, scenePick, checkPick, sceneProblem } from '../src/systems/sites.js';
import { insightNow } from '../src/systems/waystones.js';
import { TECHNIQUE_IDS } from '../src/data/battleCards.js';
import { addCard, fullChargesOf } from '../src/systems/pouch.js';
import {
  takeDeckChoice, deckCards, masterable, masterProven, checkMaster, masteryLeft, masteryRank,
  provenTechniques, returnOffer, startingDeck, setMasteryCopies, masteryView, canTakeTechnique,
  deckLeftBehind, forgetMastery, disciplinesOf, drawDeckPick,
} from '../src/systems/deck.js';
import { pickContextOf } from '../src/systems/rewards.js';
import { lastReport, finishExpedition } from '../src/systems/expedition.js';
import { defeat } from '../src/systems/combat.js';
import { serializeGame, restoreGame } from '../src/systems/persistence.js';
import { keptChips, describeInsight, describeExpeditionEvent, reportSummary, returnBonusText, returnButton } from '../src/ui/expeditionText.js';
import { arrivalRewards } from '../src/ui/sanctuaryText.js';
import { pickView } from '../src/ui/eventText.js';
import { winBattle, loseBattle } from './helpers/battle.js';

const radius = 40;
const world = createWorld('everwake', radius);
const { q, r } = world.pois.find((p) => p.type === 'waystone');
const at = { q, r };
const turns = createTurnSystem({ reactions: createCombatReactions() });
const save = (game) => serializeGame(game, { savedAt: 'test' });
const restore = (data) => restoreGame(data, { radius, makeWorld: () => world });
function reload(game) {
  const back = restore(JSON.parse(JSON.stringify(save(game))));
  assert.ok(back.ok, back.error);
  return back.game;
}

function trip() {
  const game = createGame(world);
  game.clock.turn = 12;
  game.progress.insight = 50;
  game.zoneProgress.attuned = [at];
  game.progress.mastered = ['findGap'];
  game.progress.proven = ['rend'];
  game.player.deck = startingDeck(game);
  for (const technique of ['flick', 'pressOn']) takeDeckChoice(game, { technique });
  const start = game.player.position;
  game.player.position = { q: world.sanctuary.q + 35, r: world.sanctuary.r };
  for (const id of ['flick', 'pressOn', 'findGap']) {
    offerSpoils(game, { master: true });
    assert.ok(turns.perform(game, { type: 'eventPick', choice: null }).ok);
    const choice = scenePick(game).choices.findIndex((c) => c.master === id);
    assert.ok(turns.perform(game, { type: 'eventPick', choice }).ok);
  }
  game.player.position = start;
  takeDeckChoice(game, { hone: 'pressOn' });
  addCard(game, 'bandage', 1);
  addItem(game.player.inventory, 'shortSword', 1);
  equip(game.player.inventory, 'shortSword');
  return game;
}

test('one saved hold, two endings: both keep all proofs, only returning offers a playable bonus', () => {
  const g = trip();
  g.player.position = { ...at };
  g.memory.observe(at, 4);
  assert.ok(turns.perform(g, { type: 'interact', at }).ok && g.battle?.hold());
  const won = reload(g);
  const lost = reload(g);
  assert.ok(!canTakeTechnique(lost, 'pressOn'));
  assert.deepEqual(masterable(lost), []);
  assert.deepEqual(provenTechniques(lost), ['rend', 'flick', 'pressOn']);
  assert.equal(masteryLeft(lost), 4);

  winBattle(turns, won);
  const safe = lastReport(won);
  assert.equal(safe.outcome, 'returned');
  assert.deepEqual(safe.kept.filter((k) => k.kind === 'proven').map((k) => k.id), ['flick', 'pressOn']);
  assert.match(arrivalRewards(safe, returnOffer(won).limit), /2 free techniques/);
  assert.equal(won.player.pouch[0].charges, fullChargesOf(won, 'bandage'));
  assert.deepEqual(returnOffer(won), { choices: ['flick', 'pressOn'], limit: 2 });
  const next = reload(won);
  const { insight } = next.progress;
  const start = setOut(next, { from: at, carry: ['pressOn', 'flick'] });
  assert.ok(start.ok);
  assert.deepEqual(start.events[0].carry, ['pressOn', 'flick']);
  assert.match(describeExpeditionEvent(start.events[0]), /Press On and Flick join your deck/);
  assert.deepEqual(next.player.position, at);
  assert.equal(next.progress.insight, insight);
  assert.equal(masteryLeft(next), 4);
  assert.deepEqual(reload(next).player.deck, { techniques: ['findGap', 'pressOn', 'flick'], honed: ['findGap'], cut: {} });

  loseBattle(turns, lost);
  const fall = lastReport(lost);
  assert.equal(fall.outcome, 'defeated');
  assert.deepEqual(lost.player.deck, startingDeck(lost));
  assert.equal(masteryRank(lost, 'findGap'), 2);
  assert.deepEqual(provenTechniques(lost), ['rend', 'flick', 'pressOn']);
  assert.equal(masteryLeft(lost), 4);
  assert.ok(checkMaster(lost, 'pressOn').ok);
  assert.doesNotMatch(arrivalRewards(fall), /free technique/);
  assert.match(reportSummary(fall), /proofs and mastery are safe/);
  assert.ok(keptChips(fall).some((chip) => chip.includes('Proved Flick')));
  assert.ok(keptChips(fall).some((chip) => chip.includes('Proved Press On')));
  const recovering = reload(lost);
  assert.deepEqual(returnOffer(recovering), { choices: [], limit: 0 });
  const before = save(recovering);
  assert.equal(setOut(recovering, { carry: ['flick', 'pressOn'] }).reason, 'badTechnique');
  assert.equal(setOut(recovering, { carry: 'flick' }).reason, 'badTechnique');
  assert.deepEqual(save(recovering), before);
  assert.ok(setOut(recovering, { from: at }).ok);
  assert.ok(turns.perform(recovering, { type: 'recoverRemains', at }).ok);
  assert.ok(turns.perform(recovering, { type: 'equip', item: 'shortSword' }).ok);
  // The successful hold can also drop loot. Compare the original gear and supplies.
  assert.deepEqual(recovering.player.inventory, g.player.inventory);
  assert.deepEqual(recovering.player.inventory.equipped, next.player.inventory.equipped);
  assert.deepEqual(recovering.player.pouch, []);
  assert.deepEqual(recovering.player.deck, startingDeck(recovering));
  assert.equal(deckCards(recovering).pressOn, undefined);
  assert.deepEqual(provenTechniques(reload(recovering)), ['rend', 'flick', 'pressOn']);
  finishExpedition(recovering, defeat(recovering));
  assert.deepEqual(provenTechniques(recovering), ['rend', 'flick', 'pressOn']);
});

test('walking home offers one copy per technique, rechecks mastery and allows skipping', () => {
  const game = trip();
  game.player.deck.aside = ['pressOn'];
  takeDeckChoice(game, { technique: 'trip' });
  takeDeckChoice(game, { cut: 'trip' });
  assert.ok(turns.perform(game, { type: 'return' }).ok);
  assert.deepEqual(returnOffer(game), { choices: ['flick', 'pressOn'], limit: 2 }, 'set aside still counts, a cut card does not');
  assert.ok(masterProven(game, 'pressOn').ok);
  assert.deepEqual(returnOffer(game), { choices: ['flick'], limit: 1 });
  assert.match(arrivalRewards(lastReport(game), returnOffer(game).limit), /1 free technique for/);
  const before = save(game);
  for (const carry of ['findGap', 'pressOn', 'trip', 'rend', 'slash', ['flick', 'pressOn'], 'bad']) {
    assert.equal(setOut(game, { carry }).reason, 'badTechnique');
    assert.deepEqual(save(game), before);
  }
  assert.equal(setOut(game, { from: world.sanctuary, carry: 'flick' }).ok, false);
  assert.deepEqual(save(game), before);
  const skip = reload(game);
  assert.ok(setOut(skip).ok);
  assert.deepEqual(skip.player.deck, startingDeck(skip));
  const started = setOut(game, { carry: ['flick'] });
  assert.ok(started.ok);
  assert.match(describeExpeditionEvent(started.events[0]), /Flick joins your deck/);
  assert.deepEqual(game.player.deck.techniques, ['findGap', 'pressOn', 'flick']);
  assert.equal(setOut(game, { carry: 'flick' }).reason, 'onExpedition');
  assert.equal(deckCards(game).flick, 1);
});

test('a safe walk lets you choose two distinct cards, one or neither, without spending mastery places', () => {
  const game = trip();
  takeDeckChoice(game, { technique: 'trip' });
  assert.equal(returnButton({ carry: returnOffer(game).limit }).where, '+2 techniques next trip');
  assert.match(returnBonusText({}, returnOffer(game).limit), /take 2 techniques next trip/);
  assert.ok(turns.perform(game, { type: 'return' }).ok);
  const home = reload(game);
  assert.deepEqual(returnOffer(home), { choices: ['flick', 'pressOn', 'trip'], limit: 2 });
  const before = save(home);
  for (const carry of [
    ['flick', 'flick'], ['flick', 'pressOn', 'trip'], ['pressOn', 'findGap'], ['pressOn', 'rend'],
    ['pressOn', 'slash'], [null, 'trip'], [['flick'], 'trip'], [undefined], new Array(1), 1, { trip: true },
  ]) {
    assert.equal(setOut(home, { carry }).reason, 'badTechnique');
    assert.deepEqual(save(home), before);
  }
  for (const carry of [[], ['trip'], ['trip', 'pressOn']]) {
    const fresh = reload(home);
    const chosen = [...carry];
    const start = setOut(fresh, { carry: chosen });
    assert.ok(start.ok);
    chosen.push('flick'); // The caller owns its array, even after departure.
    assert.deepEqual(start.events[0].carry ?? [], carry);
    assert.deepEqual(reload(fresh).player.deck.techniques, ['findGap', ...carry]);
    assert.equal(masteryLeft(fresh), masteryLeft(home));
    assert.equal(fresh.progress.insight, home.progress.insight);
    assert.deepEqual(provenTechniques(fresh), provenTechniques(home));
    assert.deepEqual(fresh.player.deck.honed, ['findGap']);
    for (const id of carry) assert.equal(canTakeTechnique(fresh, id), false);
  }
  assert.ok(masterProven(home, 'pressOn').ok);
  assert.deepEqual(returnOffer(home), { choices: ['flick', 'trip'], limit: 2 });
  assert.equal(setOut(home, { carry: ['trip', 'pressOn'] }).reason, 'badTechnique');
  assert.ok(setMasteryCopies(home, 'pressOn', 3).ok);
  assert.ok(setOut(home, { carry: ['trip', 'flick'] }).ok);
  assert.deepEqual(home.player.deck.techniques, ['findGap', 'pressOn', 'pressOn', 'pressOn', 'trip', 'flick']);
});

test('an older returning deck with multiple copies still offers each technique only once', () => {
  const game = trip();
  game.player.deck.techniques.push('flick');
  assert.ok(turns.perform(game, { type: 'return' }).ok);
  const home = reload(game);
  assert.deepEqual(returnOffer(home), { choices: ['flick', 'pressOn'], limit: 2 });
  assert.equal(setOut(home, { carry: ['flick', 'flick'] }).reason, 'badTechnique');
  const old = setOut(home, { carry: 'flick' });
  assert.ok(old.ok);
  assert.equal(deckCards(home).flick, 1);
  assert.match(describeExpeditionEvent({ ...old.events[0], carry: 'flick' }), /Flick joins your deck/);
});

test('stacked remains restore only surplus supplies, even after using the new starting kit', () => {
  const game = createGame(world);
  game.zoneProgress.attuned = [at];
  game.memory.observe(at, 4);
  for (let i = 0; i < 2; i++) {
    game.player.position = { ...at };
    addItem(game.player.inventory, 'healingPotion', 1);
    addItem(game.player.inventory, 'rations', 1);
    finishExpedition(game, defeat(game));
    assert.ok(setOut(game, { from: at }).ok);
  }
  removeItem(game.player.inventory, 'healingPotion');
  removeItem(game.player.inventory, 'rations');
  const back = reload(game);
  const result = turns.perform(back, { type: 'recoverRemains', at });
  assert.deepEqual(result.events.filter((e) => e.type === 'remainsRecovered').map((e) => e.items),
    [{ rations: 1, healingPotion: 1 }, { rations: 1, healingPotion: 1 }]);
  assert.equal(back.player.inventory.items.rations, 3);
  assert.equal(back.player.inventory.items.healingPotion, 2);
  assert.equal(turns.perform(back, { type: 'recoverRemains', at }).reason, 'noRemains');
});

test('zero starting copies keeps the mastery and its hone for later builds and road copies', () => {
  const home = trip();
  assert.ok(turns.perform(home, { type: 'return' }).ok);
  const disciplines = disciplinesOf(home);
  const places = masteryLeft(home);
  assert.ok(setMasteryCopies(home, 'findGap', 0).ok);
  const game = reload(home);
  assert.equal(masteryView(game).mastered[0].copies, 0);
  assert.deepEqual(disciplinesOf(game), disciplines);
  assert.equal(masteryLeft(game), places);
  assert.equal(masteryRank(game, 'findGap'), 2);
  assert.ok(setOut(game).ok);
  assert.deepEqual(game.player.deck.techniques, []);
  assert.ok(canTakeTechnique(game, 'findGap'));
  takeDeckChoice(game, { technique: 'findGap' });
  assert.ok(game.player.deck.honed.includes('findGap'));
  assert.equal(setMasteryCopies(game, 'findGap', 1).reason, 'onExpedition');
  assert.ok(setMasteryCopies(home, 'findGap', 2).ok);
  assert.deepEqual(startingDeck(reload(home)).techniques, ['findGap', 'findGap']);
});

test('mastery unlocks zero to three copies, shared hones and one discipline contribution', () => {
  const home = trip();
  assert.equal(setMasteryCopies(home, 'findGap', 2).reason, 'onExpedition');
  assert.ok(turns.perform(home, { type: 'return' }).ok);
  assert.equal(masteryView(home).mastered[0].copies, 1, 'default on an older save');
  const before = save(home);
  for (const n of [-1, 4, 1.5, '2', null, undefined, true, NaN]) {
    assert.equal(setMasteryCopies(home, 'findGap', n).reason, 'badCopies');
  }
  assert.equal(setMasteryCopies(home, 'pressOn', 3).reason, 'notMastered');
  assert.deepEqual(save(home), before);
  assert.ok(masterProven(home, 'pressOn').ok);
  const { insight } = home.progress;
  const disciplines = disciplinesOf(home);
  const places = masteryLeft(home);
  for (const n of [3, 2, 1, 0, 3]) {
    assert.ok(setMasteryCopies(home, 'findGap', n).ok);
    assert.equal(masteryView(reload(home)).mastered[0].copies, n);
    assert.equal(startingDeck(home).techniques.filter((id) => id === 'findGap').length, n);
  }
  assert.ok(setMasteryCopies(home, 'pressOn', 2).ok);
  assert.deepEqual(disciplinesOf(home), disciplines);
  assert.equal(masteryLeft(home), places);
  assert.equal(home.progress.insight, insight);
  assert.equal(home.clock.turn, before.clock.turn);
  const game = reload(home);
  assert.ok(setOut(game, { from: at, carry: 'flick' }).ok);
  assert.deepEqual(game.player.deck, { techniques: ['findGap', 'findGap', 'findGap', 'pressOn', 'pressOn', 'flick'], honed: ['findGap'], cut: {} });
  assert.deepEqual(deckLeftBehind(game), { techniques: 1, honed: 0 });
  assert.ok(!canTakeTechnique(game, 'findGap'));
  takeDeckChoice(game, { technique: 'pressOn' });
  assert.ok(!canTakeTechnique(game, 'pressOn'));
  assert.deepEqual(deckLeftBehind(game), { techniques: 2, honed: 0 });
  assert.ok(turns.perform(game, { type: 'interact', at }).ok);
  const fight = reload(game);
  const { draw, hand } = fight.battle.serialize();
  for (const id of ['findGap', 'pressOn']) assert.equal([...draw, ...hand].filter((c) => c === id).length, 3);
  assert.deepEqual(fight.battle.honed(), ['findGap']);
  loseBattle(turns, fight);
  const next = reload(fight);
  assert.ok(setOut(next, { from: at }).ok);
  assert.ok(turns.perform(next, { type: 'recoverRemains', at }).ok);
  assert.deepEqual(next.player.deck.techniques, ['findGap', 'findGap', 'findGap', 'pressOn', 'pressOn']);
  assert.ok(forgetMastery(home, 'findGap').ok);
  assert.deepEqual(reload(home).progress.masteryCopies, { pressOn: 2 });
  assert.deepEqual(startingDeck(home), { techniques: ['pressOn', 'pressOn'], honed: [], cut: {} });
});

test('copy limits include set-aside cards, exclude gear and keep older pending choices skippable', () => {
  const game = trip();
  game.player.deck.aside = ['flick'];
  assert.equal(deckCards(game).flick, undefined);
  assert.ok(!canTakeTechnique(game, 'flick'));
  assert.ok(deckCards(game).slash > 1);
  const blocked = ['flick', 'pressOn'];
  for (let seed = 0; seed < 50; seed++) {
    const offered = drawDeckPick(game, 'technique', (i) => i + seed, 2, seed % 3, { minRarity: 'rare', rarityStep: 1 });
    assert.ok(offered.length >= 3 && offered.every(({ technique }) => !blocked.includes(technique)));
  }
  offerSpoils(game, { master: true });
  game.scene.pick.choices = [{ technique: 'flick' }, { technique: 'findGap' }, { technique: 'pressOn' }];
  const old = reload(game);
  assert.deepEqual(pickView(scenePick(old), pickContextOf(old)).choices.map((c) => [c.index, c.key]), [[1, 1]]);
  const before = save(old);
  assert.equal(checkPick(old, 0).reason, 'noChoice');
  assert.equal(turns.perform(old, { type: 'eventPick', choice: 2 }).reason, 'noChoice');
  assert.throws(() => takeDeckChoice(old, { technique: 'flick' }), /another copy/);
  assert.deepEqual(save(old), before);
  old.scene.pick.choices.splice(1, 1);
  const stale = reload(old);
  assert.equal(pickView(scenePick(stale), pickContextOf(stale)).choices.length, 0);
  assert.ok(turns.perform(stale, { type: 'eventPick', choice: null }).ok);
  assert.equal(scenePick(stale).pool, 'master', 'no loss of the guard reward');
  takeDeckChoice(game, { cut: 'flick' });
  assert.ok(canTakeTechnique(game, 'flick'));
});

test('the guard offers one explicit insight alternative alongside three cards and pays it once', () => {
  const game = trip();
  for (const technique of ['trip', 'feint', 'rend', 'openVein']) takeDeckChoice(game, { technique });
  offerSpoils(game, { master: true });
  assert.ok(turns.perform(game, { type: 'eventPick', choice: null }).ok);
  const g = reload(game);
  const pick = scenePick(g);
  assert.equal(pick.pool, 'master');
  assert.equal(pick.choices.filter((c) => c.master).length, 3);
  const bonus = pick.choices.find((c) => c.proofInsight);
  assert.ok(provenTechniques(g).includes(bonus.proofInsight));
  assert.equal(pick.choices.filter((c) => c.proofInsight).length, 1);
  const choice = pick.choices.indexOf(bonus);
  const view = pickView(pick, pickContextOf(g)).choices[choice];
  assert.equal(view.face.card, null);
  assert.equal(view.text, '+10 insight');
  assert.match(view.detail, /already proven/);
  assert.match(view.label, /Keep your proof/);
  const earned = insightNow(g).earned;
  const before = save(g);
  const result = turns.perform(g, { type: 'eventPick', choice });
  assert.ok(result.ok);
  assert.equal(result.events.find((e) => e.type === 'insightEarned').insight, 10);
  assert.equal(result.events.some((e) => e.type === 'techniqueProven'), false);
  assert.deepEqual(g.progress, before.progress);
  assert.deepEqual(g.player.deck, before.player.deck);
  assert.equal(game.scene.pick.choices.length, 4);
  assert.equal(g.scene, null);
  assert.equal(turns.perform(g, { type: 'eventPick', choice }).reason, 'noPick');
  const safe = reload(g);
  assert.equal(insightNow(safe).earned, earned + 10);
  assert.ok(turns.perform(safe, { type: 'return' }).ok);
  const report = lastReport(safe);
  assert.match(describeInsight(report.insight), /proven techniques 10/);
  assert.equal(report.insight.banked, earned + 10);
  g.player.position = { ...at };
  g.memory.observe(at, 4);
  assert.equal(finishExpedition(g, defeat(g)).insight.left, earned + 10);
  assert.equal(reload(g).zoneProgress.remains[0].insight, earned + 10);
});

test('invalid saved copy counts and unearned proof rewards are refused', () => {
  const g = trip();
  for (const bad of [null, [], { findGap: '2' }, { findGap: 1.1 }, { findGap: 4 }, { findGap: -1 }, { flick: 2 }, { slash: 3 }]) {
    const data = save(g);
    data.progress.masteryCopies = bad;
    assert.equal(restore(data).ok, false, JSON.stringify(bad));
  }
  offerSpoils(g, { master: true });
  g.scene.pick.choices = [{ proofInsight: 'flick' }];
  assert.ok(sceneProblem(g.scene, g));
  assert.equal(checkPick(g, 0).reason, 'noChoice');
  assert.ok(turns.perform(g, { type: 'eventPick', choice: null }).ok);
  for (const bad of [[{ proofInsight: 'findGap' }], [{ proofInsight: 'rend' }], [{ proofInsight: 'flick', insight: 500 }], [{ proofInsight: 'flick' }, { proofInsight: 'pressOn' }]]) {
    const data = save(g);
    data.scene.pick.choices = bad;
    assert.equal(restore(data).ok, false, JSON.stringify(bad));
  }
  const data = save(g);
  data.expedition.tally.proofInsight = -10;
  assert.equal(restore(data).ok, false);
  g.player.deck.techniques = [...TECHNIQUE_IDS];
  g.progress.mastered = [];
  g.progress.honedMastery = [];
  assert.deepEqual(drawDeckPick(g, 'technique', () => 0, 0, 2, { minRarity: 'epic' }), []);
});
