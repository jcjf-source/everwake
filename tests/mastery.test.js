/**
 * A guard offers a proof or a rank. Mastering a proven technique at
 * the Insight stone puts it in every starting deck.
 */
import { keepersOf } from '../src/systems/keepers.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hexDistance, hexNeighbors } from '../src/world/hex.js';
import { createWorld } from '../src/world/world.js';
import { MASTERY } from '../src/data/expeditionTuning.js';
import { TECHNIQUE_IDS } from '../src/data/battleCards.js';
import { createGame, createTurnSystem, setOut } from '../src/core/game.js';
import { createCombatReactions } from '../src/systems/battleFlow.js';
import { scenePick, offerSpoils, checkPick } from '../src/systems/sites.js';
import { pickContextOf } from '../src/systems/rewards.js';
import {
  masteredTechniques, masterable, masteryLeft, isMastered, startingDeck, deckList, deckCards, drawDeckPick, masteredProblem, knownTechniques,
  checkForget, forgetMastery, masteryView, honedMastery, isHonedForGood, deckLeftBehind, honedMasteryProblem, takeDeckChoice, isHoned,
  provenTechniques, masteryCost, checkMaster, masterProven, provenProblem, deckChoiceProblem,
} from '../src/systems/deck.js';
import { buyRequisition } from '../src/systems/sanctuaryPrep.js';
import { describeDeckLeft, reportRows, reportDetails } from '../src/ui/expeditionText.js';
import { lastReport } from '../src/systems/expedition.js';
import { cardAs, canHone } from '../src/data/battleCards.js';
import { battleCardDef } from '../src/data/battleCards.js';
import * as pouchText from '../src/ui/pouchText.js';
import { threatScore } from '../src/systems/threat.js';
import { restoreGame, serializeGame } from '../src/systems/persistence.js';
import * as eventText from '../src/ui/eventText.js';
import { deckRows } from '../src/ui/pouchText.js';
import { describeEvent, describeEvents } from '../src/ui/clockText.js';
import { momentOf } from '../src/ui/worldFx.js';
import { GUARD_NOTE } from '../src/ui/enemyText.js';
import { winBattle, fleeBattle, loseBattle } from './helpers/battle.js';

const R = 40;
const world = createWorld('everwake', R);
const roundTrip = (game) => restoreGame(JSON.parse(JSON.stringify(serializeGame(game, { savedAt: 'x' }))), { radius: R, makeWorld: () => world });
const T = TECHNIQUE_IDS;

/** A game with the player beside a held site, and a roaming enemy to compare with. */
function atHeldSite(skip = 0) {
  const game = createGame(world);
  const turns = createTurnSystem({ reactions: createCombatReactions() });
  let n = 0;
  for (const guard of game.enemies.list.filter((e) => e.site)) {
    const stand = hexNeighbors(guard.site).find((h) => world.isWalkable(h) && !game.enemies.at(h) && !world.poiAt(h)
      && !['shallowWater', 'deepWater'].includes(world.tileAt(h).terrain) && hexDistance(h, world.sanctuary) >= 3);
    if (!stand || n++ < skip) continue;
    game.player.position = { ...stand };
    game.memory.observe(stand, 4);
    return { game, turns, guard, at: { q: guard.site.q, r: guard.site.r } };
  }
  throw new Error('no held site with room beside it');
}
const fightGuard = (turns, game, at) => { const r = turns.perform(game, { type: 'interact', at }); assert.ok(r.ok && game.battle, 'the fight starts'); return r; };
const pick = (turns, game, choice) => { const r = turns.perform(game, { type: 'eventPick', choice }); assert.ok(r.ok, r.reason); return r; };

// ---------------------------------------------------------------- the rule

test('a new game has mastered nothing, and its deck starts as the gear gives it', () => {
  const game = createGame(world);
  assert.deepEqual(masteredTechniques(game), []);
  assert.equal(masteryLeft(game), MASTERY.most);
  assert.deepEqual(startingDeck(game), { techniques: [], honed: [], cut: {} });
  assert.deepEqual(masterable(game), [], 'nothing in the deck to master yet');
  assert.deepEqual(drawDeckPick(game, 'master', (n) => n), []);
});

test('only techniques in the run deck can be mastered: each once, never one already mastered, none past the most', () => {
  const game = createGame(world);
  game.player.deck.techniques = [T[0], T[1], T[1], T[2]];
  assert.deepEqual(masterable(game), [T[0], T[1], T[2]]);
  game.progress.mastered = [T[1]];
  assert.deepEqual(masterable(game), [T[0], T[2]]);
  assert.ok(isMastered(game, T[1]) && !isMastered(game, T[0]));
  const offered = drawDeckPick(game, 'master', (n) => n * 7, 0, 2);
  // The two to master, and the one mastered to rank up (mastery ranks: masteryRank.test.js).
  assert.deepEqual(offered.map((c) => c.master).sort(), [T[0], T[1], T[2]].sort());
  game.progress.mastered = T.slice(3, 3 + MASTERY.most);
  assert.equal(masteryLeft(game), 0);
  assert.deepEqual(masterable(game), [], 'all slots used');
  // The save check.
  const known = knownTechniques(game);
  assert.equal(masteredProblem(undefined, known), null, 'a save from before mastery');
  assert.equal(masteredProblem([], known), null);
  assert.equal(masteredProblem([known[0]], known), null);
  assert.match(masteredProblem([known[0], known[0]], known), /each once/);
  assert.match(masteredProblem(['slash'], known), /known techniques/);
  assert.match(masteredProblem([T.find((id) => !known.includes(id))], known), /known techniques/);
  assert.match(masteredProblem(Array(MASTERY.most + 1).fill(known[0]), known), /at most/);
});

// ---------------------------------------------------------------- earning it

test('beating a site’s guard: the technique pick, then a mastery pick from the deck, the technique just taken included', () => {
  const { game, turns, at } = atHeldSite();
  fightGuard(turns, game, at);
  const won = winBattle(turns, game, { spoils: 'leave' });
  const offered = won.events.find((e) => e.type === 'spoilsOffered');
  assert.equal(offered.master, true);
  assert.equal(scenePick(game).pool, 'technique');
  assert.equal(game.scene.master, true);
  assert.ok(roundTrip(game).ok, 'saved with a mastery still owed');
  // Take the first technique: it is the only one in the deck, so it is what can be mastered.
  const took = scenePick(game).choices[0].technique;
  const r = pick(turns, game, 0);
  assert.ok(r.events.some((e) => e.type === 'masteryOffered'));
  const offer = scenePick(game);
  assert.equal(offer.pool, 'master');
  assert.deepEqual(offer.choices, [{ master: took }]);
  assert.equal(game.scene.master, undefined);
  const saved = roundTrip(game);
  assert.ok(saved.ok, saved.error);
  // The panel says what it is, in words.
  const view = eventText.pickView(offer, { known: () => false, charges: () => 0, pouchFull: false, honed: () => false });
  assert.equal(view.title, 'Prove a technique');
  assert.match(view.text, /master it at the Sanctuary’s Insight stone even if you fall/);
  assert.match(view.choices[0].text, /^Prove /);
  assert.match(view.text, /choose 0–3 starting copies/);
  assert.deepEqual(eventText.pickView(offer, pickContextOf(game)).summary, ['Mastery slots used · 0/8']);
  assert.equal(view.choices[0].detail, `Master later for ${masteryCost(took)} insight`);
  assert.match(view.choices[0].label, /Master it at the Insight stone for \d+ insight to choose your starting copies\./);
  assert.equal(view.choices[0].face.tag, 'Prove');
  // Prove it: the guard's fall keeps a place for it, and insight at the sanctuary masters it.
  const done = pick(turns, game, 0);
  const told = done.events.find((e) => e.type === 'rewardPicked');
  assert.deepEqual(told.applied, [{ kind: 'master', card: took, proven: true }]);
  assert.match(eventText.describeApplied(told.applied[0]), /is proven: master it at the Insight stone for \d+ insight to choose your starting copies$/);
  assert.equal(done.events.some((e) => e.type === 'techniqueMastered'), false);
  const proven = done.events.find((e) => e.type === 'techniqueProven');
  assert.deepEqual([proven.technique, proven.cost], [took, masteryCost(took)]);
  assert.match(describeEvent(proven), /is proven\. Master it at the Insight stone for \d+ insight\.$/);
  assert.equal(describeEvents(done.events), describeEvent(proven), 'one confirmation for one proof');
  assert.equal(momentOf(done.events).kicker, 'Proven');
  assert.equal(momentOf(done.events).line, `Master at the Insight stone for ${masteryCost(took)} insight.`);
  assert.deepEqual(masteredTechniques(game), []);
  assert.deepEqual(provenTechniques(game), [took]);
  assert.equal(masteryLeft(game), MASTERY.most - 1, 'it holds a place');
  assert.deepEqual(masterable(game), [], 'and is not offered to be proven again');
  assert.equal(game.scene, null);
  assert.deepEqual(game.player.deck.techniques, [took], 'still one copy in this deck');
  assert.ok(!deckList(game).find((c) => c.id === took).mastered);
  const saved2 = roundTrip(game);
  assert.ok(saved2.ok, saved2.error);
  assert.deepEqual(provenTechniques(saved2.game), [took]);
  // Not on the road, and not without the insight.
  assert.deepEqual(checkMaster(game, took), { ok: false, reason: 'onExpedition' });
  game.expedition.status = 'ended';
  game.progress.insight = masteryCost(took) - 1;
  assert.deepEqual(checkMaster(game, took), { ok: false, reason: 'tooCostly', cost: masteryCost(took) });
  assert.deepEqual(checkMaster(game, 'noSuchCard'), { ok: false, reason: 'notProven' });
  game.progress.insight = masteryCost(took) + 5;
  const m = masterProven(game, took);
  assert.deepEqual(m.event, { type: 'techniqueMastered', technique: took, cost: masteryCost(took), mastered: 1, most: MASTERY.most });
  assert.match(describeEvent(m.event), /^You master .* for \d+ insight. You can now choose 0–3 starting copies$/);
  assert.equal(game.progress.insight, 5);
  assert.deepEqual([masteredTechniques(game), provenTechniques(game)], [[took], []]);
  assert.ok(deckList(game).find((c) => c.id === took).mastered);
  assert.match(deckRows(deckList(game)).find((c) => c.card === took).detail, /\(mastered: choose starting copies at the Insight stone\)$/);
  assert.match(GUARD_NOTE, /prove a technique/);
});

test('a road copy shows its status and never offers the same proof again, even after a reload', () => {
  const { game, turns } = atHeldSite();
  game.progress.techniques = [...T];
  game.progress.proven = ['rend'];
  game.progress.mastered = ['findGap'];
  game.player.deck.techniques = ['findGap', 'openVein', 'pressOn'];
  game.progress.mastered.push('openVein');
  game.progress.secondNature = ['openVein'];
  game.progress.honedMastery = ['openVein'];
  offerSpoils(game, { master: true });
  const loot = scenePick(game);
  loot.choices = [{ technique: 'rend' }, { technique: 'findGap' }, { technique: 'trip' }];
  const view = eventText.pickView(loot, pickContextOf(game));
  assert.equal(view.title, 'Add a technique');
  assert.match(view.text, /copy.*this expedition only/);
  assert.equal(view.choices[0].status, 'Already proven');
  assert.match(view.choices[0].label, /Rend.*Already proven.*copy for this expedition only/);
  assert.match(view.choices[0].face.tag, /Bleed/, 'the build hint remains');
  assert.equal(view.choices[1].status, 'Mastered · Copy 2/3');
  assert.ok(!view.choices[2].status);
  const taken = pick(turns, game, 0);
  assert.ok(!taken.events.some((e) => e.type === 'techniqueProven'));
  assert.equal(deckCards(game).rend, 1);
  assert.deepEqual(provenTechniques(game), ['rend']);
  assert.equal(deckList(game).find((c) => c.id === 'rend').proven, true);
  const saved = roundTrip(game);
  assert.ok(saved.ok, saved.error);
  const offer = scenePick(saved.game);
  assert.deepEqual(offer.choices, [{ master: 'pressOn' }, { master: 'findGap' }, { proofInsight: 'rend' }]);
  const mastery = eventText.pickView(offer, pickContextOf(saved.game));
  assert.equal(mastery.title, 'Choose a guard reward');
  assert.deepEqual(mastery.summary, ['Mastery slots used · 2/8', 'Already proven · Rend']);
  assert.match(mastery.choices[0].label, /Mastery slots used 2 → 3 of 8/);
  assert.equal(mastery.choices[1].face.tag, 'Rank up · I → II');
  assert.match(mastery.choices[1].detail, /honed every expedition/);
  pick(turns, saved.game, 0);
  assert.deepEqual(provenTechniques(saved.game), ['rend', 'pressOn']);
});

test('old Greenwood rewards lose unavailable ranks but keep proofs and existing permanent hones', () => {
  const game = createGame(world);
  const turns = createTurnSystem({ reactions: createCombatReactions() });
  game.progress.techniques = [...T];
  game.progress.mastered = ['rend'];
  game.progress.honedMastery = ['rend'];
  game.player.deck.techniques = ['rend', 'pressOn'];
  game.player.deck.honed = ['rend'];
  offerSpoils(game, { master: true });
  pick(turns, game, null);
  const offer = scenePick(game);
  offer.choices = [{ master: 'rend' }, { master: 'pressOn' }];
  const saved = roundTrip(game);
  assert.ok(saved.ok, saved.error);
  assert.deepEqual(scenePick(saved.game).choices, [{ master: 'pressOn' }]);
  assert.deepEqual(honedMastery(saved.game), ['rend']);
  offer.choices.pop();
  const done = roundTrip(game);
  assert.ok(done.ok, done.error);
  assert.equal(done.game.scene, null);
  assert.deepEqual(honedMastery(done.game), ['rend']);
});

test('a stale proof cannot spend a place and becomes a single optional insight reward on load', () => {
  const { game, turns } = atHeldSite();
  game.progress.techniques = [...T];
  game.player.deck.techniques = ['rend', 'pressOn'];
  offerSpoils(game, { master: true });
  pick(turns, game, null);
  const offer = scenePick(game);
  offer.choices = [{ master: 'rend' }, { master: 'pressOn' }];
  game.progress.proven = ['rend'];
  const before = serializeGame(game, { savedAt: 'same' });
  assert.ok(deckChoiceProblem(offer.choices[0], game));
  assert.deepEqual(checkPick(game, 0), { ok: false, reason: 'noChoice' });
  assert.equal(turns.perform(game, { type: 'eventPick', choice: 0 }).ok, false);
  assert.throws(() => takeDeckChoice(game, offer.choices[0]), /cannot prove/);
  assert.deepEqual(serializeGame(game, { savedAt: 'same' }), before);
  const view = eventText.pickView(offer, pickContextOf(game));
  assert.deepEqual(view.choices.map((c) => [c.index, c.key, c.face.card.id]), [[1, 1, 'pressOn']]);
  const saved = roundTrip(game);
  assert.ok(saved.ok, saved.error);
  assert.deepEqual(scenePick(saved.game).choices, [{ master: 'pressOn' }, { proofInsight: 'rend' }]);
  assert.deepEqual(saved.game.progress.proven, ['rend']);
  assert.equal(offer.choices.length, 2, 'the loaded copy alone changed');
  game.progress.proven.push('pressOn');
  const done = roundTrip(game);
  assert.ok(done.ok, done.error);
  assert.deepEqual(scenePick(done.game).choices, [{ proofInsight: 'rend' }]);
  assert.equal(done.game.expedition.tally.proofInsight, undefined, 'no payment just for loading');
  assert.deepEqual(scenePick(roundTrip(done.game).game), scenePick(done.game));
  assert.deepEqual(done.game.progress.proven, ['rend', 'pressOn']);
});

test('winning a guard fight with every place taken still offers insight for a held proof', () => {
  const { game, turns, at } = atHeldSite();
  const proofs = knownTechniques(game).slice(0, MASTERY.most);
  game.progress.proven = [...proofs];
  game.player.deck.techniques = [proofs[0]];
  assert.equal(masteryLeft(game), 0);
  fightGuard(turns, game, at);
  winBattle(turns, game, { spoils: 'leave' });
  assert.ok(!scenePick(game).choices.some((c) => c.technique === proofs[0]));
  pick(turns, game, null);
  const back = roundTrip(game);
  assert.ok(back.ok, back.error);
  assert.deepEqual(scenePick(back.game).choices, [{ proofInsight: proofs[0] }]);
  const result = pick(turns, back.game, 0);
  const line = describeEvents(result.events);
  assert.ok(line.includes(battleCardDef(proofs[0]).name));
  assert.equal(line.match(/\+10 insight/g)?.length, 1);
  assert.deepEqual(provenTechniques(back.game), proofs);
  assert.equal(masteryLeft(back.game), 0);
});

test('a guard with only proven copies offers insight once, and a mastered copy alone gets a rank-only prompt', () => {
  const { game, turns } = atHeldSite();
  game.progress.proven = ['rend'];
  game.player.deck.techniques = ['rend', 'rend'];
  offerSpoils(game, { master: true });
  pick(turns, game, null);
  assert.deepEqual(scenePick(game).choices, [{ proofInsight: 'rend' }]);
  const earned = game.expedition.tally.proofInsight;
  pick(turns, game, null);
  assert.equal(game.expedition.tally.proofInsight, earned, 'skipping earns no guard insight');
  game.progress.mastered = ['findGap'];
  game.player.deck.techniques = ['findGap'];
  offerSpoils(game, { master: true });
  pick(turns, game, null);
  const view = eventText.pickView(scenePick(game), pickContextOf(game));
  assert.equal(view.title, 'Rank up a technique');
  assert.doesNotMatch(view.text, /prove/i);
  assert.match(view.text, /mastered technique/);
  assert.equal(view.choices[0].face.tag, 'Rank up · I → II');
  const r = pick(turns, game, 0);
  const ranked = r.events.find((e) => e.type === 'masteryRanked');
  assert.equal(ranked.rank, 2);
  assert.equal(describeEvents(r.events), describeEvent(ranked));
  assert.deepEqual(provenTechniques(game), ['rend']);
  const next = eventText.pickView({ pool: 'master', choices: [{ master: 'findGap' }] }, pickContextOf(game));
  assert.equal(next.choices[0].face.tag, 'Rank up · II → III');
  assert.throws(() => takeDeckChoice(game, { master: 'findGap' }), /cannot prove or rank up/);
  game.player.position = { q: world.sanctuary.q + 80, r: world.sanctuary.r };
  takeDeckChoice(game, { master: 'findGap' });
  const fresh = eventText.pickView({ pool: 'master', choices: [{ master: 'pressOn' }] }, pickContextOf(game));
  assert.match(fresh.choices[0].label, /Mastery slots used 1 → 2 of 8/, 'second nature takes no place');
});

test('mastery can be declined, and taking no technique with an empty deck leaves nothing to master', () => {
  // Decline the mastery.
  let { game, turns, at } = atHeldSite();
  fightGuard(turns, game, at);
  winBattle(turns, game, { spoils: 'leave' });
  pick(turns, game, 0);
  assert.equal(scenePick(game).pool, 'master');
  pick(turns, game, null);
  assert.deepEqual(masteredTechniques(game), []);
  assert.equal(game.scene, null);
  // Take no technique: the deck has none, so there is nothing to master and the scene ends.
  ({ game, turns, at } = atHeldSite());
  fightGuard(turns, game, at);
  winBattle(turns, game, { spoils: 'leave' });
  const r = pick(turns, game, null);
  assert.ok(!r.events.some((e) => e.type === 'masteryOffered'));
  assert.equal(game.scene, null);
  assert.deepEqual(masteredTechniques(game), []);
});

test('only a guard’s fall earns it: not a roaming beast, not a fight fled or lost', () => {
  // A roaming wolf.
  const game = createGame(world);
  const turns = createTurnSystem({ reactions: createCombatReactions() });
  const wolf = game.enemies.list.find((e) => e.type === 'wolf' && !e.site);
  const spot = hexNeighbors(wolf.position).find((h) => world.isWalkable(h) && !game.enemies.at(h) && hexDistance(h, world.sanctuary) >= 3);
  game.player.position = { ...spot };
  game.memory.observe(spot, 4);
  wolf.mode = 'hunting';
  turns.perform(game, { type: 'wait' });
  assert.ok(game.battle);
  const won = winBattle(turns, game, { spoils: 'leave' });
  assert.equal(won.events.find((e) => e.type === 'spoilsOffered').master, undefined);
  assert.equal(game.scene.master, undefined);
  pick(turns, game, 0);
  assert.equal(game.scene, null, 'no mastery after an ordinary fight');
  // A guard fled from, and a guard lost to.
  let held = atHeldSite();
  fightGuard(held.turns, held.game, held.at);
  fleeBattle(held.turns, held.game);
  assert.equal(held.game.scene, null);
  held = atHeldSite();
  fightGuard(held.turns, held.game, held.at);
  loseBattle(held.turns, held.game);
  assert.deepEqual(masteredTechniques(held.game), []);
});

// ---------------------------------------------------------------- keeping it

test('a mastered technique starts in the deck on every expedition after, through a return and through a defeat', () => {
  const { game, turns, at } = atHeldSite();
  fightGuard(turns, game, at);
  winBattle(turns, game, { spoils: 'leave' });
  const took = scenePick(game).choices[0].technique;
  pick(turns, game, 0);
  pick(turns, game, 0);
  assert.deepEqual(provenTechniques(game), [took]);
  const base = Object.values(deckCards(createGame(world))).reduce((a, b) => a + b, 0);
  // Fall to another guard: the pack is lost, the mastery is not.
  const other = game.enemies.list.find((e) => e.site && e.health > 0 && hexNeighbors(e.site).some((h) => world.isWalkable(h) && !game.enemies.at(h) && !world.poiAt(h)));
  const stand = hexNeighbors(other.site).find((h) => world.isWalkable(h) && !game.enemies.at(h) && !world.poiAt(h));
  game.player.position = { ...stand };
  game.memory.observe(stand, 4);
  fightGuard(turns, game, { q: other.site.q, r: other.site.r });
  const lost = loseBattle(turns, game);
  assert.ok(lost.events.some((e) => e.type === 'defeated'));
  assert.deepEqual(provenTechniques(game), [took], 'what was proven is kept through the defeat');
  // Home (as the defeated are), it is mastered for its insight.
  game.progress.insight = masteryCost(took);
  assert.ok(masterProven(game, took).ok);
  assert.deepEqual(masteredTechniques(game), [took]);
  assert.ok(setOut(game).ok);
  assert.equal(game.expedition.number, 2);
  assert.deepEqual(game.player.deck, { techniques: [took], honed: [], cut: {} });
  assert.equal(Object.values(deckCards(game)).reduce((a, b) => a + b, 0), base + 1, 'one more card than a new wanderer sets out with');
  assert.ok(deckList(game).find((c) => c.id === took).mastered);
  // And it is not offered for mastery again.
  assert.deepEqual(masterable(game), []);
  const back = roundTrip(game);
  assert.ok(back.ok, back.error);
  assert.deepEqual(masteredTechniques(back.game), [took]);
  // Again on the expedition after, this time after a return.
  assert.ok(turns.perform(game, { type: 'wait' }).ok);
  const home = turns.perform(game, { type: 'return' });
  assert.ok(home.ok, home.reason);
  assert.ok(setOut(game).ok);
  assert.equal(game.expedition.number, 3);
  assert.deepEqual(game.player.deck.techniques, [took]);
});

test('a deck that starts with mastered techniques reads every fight a little easier', () => {
  const you = (techniques) => ({ health: 24, attack: 4, defense: 1, techniques });
  const foe = { type: 'skeleton', health: 42, attack: 12 };
  assert.ok(threatScore(you(4), foe) < threatScore(you(0), foe));
});

test('a save with impossible mastery is refused', () => {
  const game = createGame(world);
  const data = JSON.parse(JSON.stringify(serializeGame(game, { savedAt: 'x' })));
  data.progress.mastered = ['slash'];
  assert.match(restoreGame(data, { radius: R, makeWorld: () => world }).error, /mastered techniques/);
  delete data.progress.mastered;
  const old = restoreGame(data, { radius: R, makeWorld: () => world });
  assert.ok(old.ok, old.error);
  assert.deepEqual(masteredTechniques(old.game), []);
});

// ---------------------------------------------------------------- forgetting

test('a mastered technique can be forgotten at the sanctuary, between expeditions only: its place is free again', () => {
  const game = createGame(world);
  const turns = createTurnSystem({ reactions: createCombatReactions() });
  const known = knownTechniques(game);
  game.progress.mastered = [known[0], known[1]];
  // Out on an expedition: no.
  assert.deepEqual(checkForget(game, known[0]), { ok: false, reason: 'onExpedition' });
  assert.deepEqual(forgetMastery(game, known[0]), { ok: false, reason: 'onExpedition' });
  assert.deepEqual(masteredTechniques(game), [known[0], known[1]]);
  assert.ok(masteryView(game).mastered.every((m) => !m.check.ok));
  // Home again.
  assert.ok(turns.perform(game, { type: 'wait' }).ok);
  assert.ok(turns.perform(game, { type: 'return' }).ok);
  const view = masteryView(game);
  assert.equal(view.most, MASTERY.most);
  assert.deepEqual(view.mastered.map(({ id, honed, rank, check }) => ({ id, honed, rank, check })), [{ id: known[0], honed: false, rank: 1, check: { ok: true } }, { id: known[1], honed: false, rank: 1, check: { ok: true } }]);
  assert.deepEqual(checkForget(game, 'slash'), { ok: false, reason: 'notMastered' });
  assert.deepEqual(checkForget(game, known[2]), { ok: false, reason: 'notMastered' });
  const r = forgetMastery(game, known[0]);
  assert.deepEqual(r, { ok: true, event: { type: 'masteryForgotten', technique: known[0], mastered: 1, most: MASTERY.most } });
  assert.deepEqual(masteredTechniques(game), [known[1]]);
  assert.equal(masteryLeft(game), MASTERY.most - 1);
  assert.deepEqual(forgetMastery(game, known[0]), { ok: false, reason: 'notMastered' }, 'only once');
  // It is still known (it can turn up after fights), and the next expedition sets out without it.
  assert.ok(knownTechniques(game).includes(known[0]));
  const saved = roundTrip(game);
  assert.ok(saved.ok, saved.error);
  assert.deepEqual(masteredTechniques(saved.game), [known[1]]);
  assert.ok(setOut(game).ok);
  assert.deepEqual(game.player.deck.techniques, [known[1]]);
  // And it can be mastered again, like any technique in the deck.
  game.player.deck.techniques.push(known[0]);
  assert.deepEqual(masterable(game), [known[0]]);
});

test('with every place used, forgetting one lets the next guard teach again', () => {
  const game = createGame(world);
  const turns = createTurnSystem({ reactions: createCombatReactions() });
  const known = knownTechniques(game);
  game.progress.techniques = [...new Set([...known, ...T.slice(0, MASTERY.most + 2)])];
  game.progress.mastered = T.slice(0, MASTERY.most);
  game.player.deck.techniques = [T[MASTERY.most]];
  assert.deepEqual(masterable(game), [], 'full: nothing can be mastered');
  turns.perform(game, { type: 'wait' });
  assert.ok(turns.perform(game, { type: 'return' }).ok);
  assert.ok(forgetMastery(game, T[0]).ok);
  assert.ok(setOut(game).ok);
  game.player.deck.techniques.push(T[MASTERY.most]);
  assert.deepEqual(masterable(game), [T[MASTERY.most]], 'a place is free');
});

test('the sanctuary lists what is mastered, and Forget asks twice', () => {
  assert.equal(pouchText.describeMasteryHeading(2, 8), 'Mastered · 2 of 8');
  assert.match(pouchText.NO_MASTERY, /Beat a site’s guard.*prove.*even if you fall/);
  const id = T[0];
  const name = battleCardDef(id).name;
  const view = { most: 8, mastered: [{ id, check: { ok: true } }, { id: T[1], check: { ok: false, reason: 'onExpedition' } }] };
  const [row, other] = pouchText.masteryRows(view);
  assert.equal(row.name, name);
  assert.match(row.detail, /^Rank I · [0-9]+ energy · /);
  assert.deepEqual({ text: row.forget.text, disabled: row.forget.disabled }, { text: 'Forget', disabled: false });
  assert.match(row.forget.label, new RegExp(`^Forget ${name}: it will no longer start in your deck`));
  assert.equal(other.forget.disabled, true);
  // Pressed once: it asks again, and only that row changes.
  const [armed, calm] = pouchText.masteryRows(view, id);
  assert.equal(armed.forget.text, 'Forget for good?');
  assert.match(armed.forget.label, /^Press again to forget /);
  assert.equal(calm.forget.text, 'Forget');
  assert.equal(pouchText.describeForgetArmed(id), `Forget ${name}? It will no longer start in your deck, and the place must be earned back from a guard. Press again to forget it.`);
  assert.equal(pouchText.describeForgotten({ type: 'masteryForgotten', technique: id, mastered: 1, most: 8 }), `You let ${name} go · 1 of 8 mastered: beat a guard to prove another`);
  for (const reason of ['onExpedition', 'notMastered', 'other']) assert.ok(!/undefined/.test(pouchText.describeForgetRefused(reason)));
});

// ---------------------------------------------------------------- a mastered technique keeps its hone

/** A technique known from the start that can be honed, and another. */
const HONEABLE = T.filter((id) => canHone(id));

test('a hone on the road is this expedition’s only, on a mastered technique too; the sanctuary hones it for good', () => {
  const game = createGame(world);
  const turns = createTurnSystem({ reactions: createCombatReactions() });
  const known = knownTechniques(game).filter((id) => canHone(id));
  const [mine, other] = known;
  game.progress.mastered = [mine];
  game.player.deck.techniques = [mine, other];
  for (const id of [other, 'slash', mine]) assert.deepEqual(takeDeckChoice(game, { hone: id }), { kind: 'hone', card: id });
  assert.deepEqual(honedMastery(game), [], 'the road keeps no hone');
  assert.ok(isHoned(game, mine) && !isHonedForGood(game, mine));
  assert.match(eventText.describeApplied({ kind: 'hone', card: mine }), /is honed for this expedition: /);
  // What the expedition will leave behind: the other technique, and all three hones.
  assert.deepEqual(deckLeftBehind(game), { techniques: 1, honed: 3 });
  assert.ok(roundTrip(game).ok);
  // Home: nothing is honed for good until the Insight stone is paid.
  turns.perform(game, { type: 'wait' });
  assert.ok(turns.perform(game, { type: 'return' }).ok);
  assert.deepEqual(lastReport(game).deckLeft, { techniques: 1, honed: 3 });
  game.progress.insight = 35;
  game.enemies.kill(keepersOf(game)[0]);
  const bought = buyRequisition(game, 'honeMastery', mine);
  assert.ok(bought.ok, bought.reason);
  assert.equal(game.progress.insight, 0);
  assert.deepEqual(honedMastery(game), [mine]);
  assert.ok(setOut(game).ok);
  assert.deepEqual(game.player.deck, { techniques: [mine], honed: [mine], cut: {} });
  assert.ok(isHoned(game, mine) && !isHoned(game, 'slash'));
  const row = deckList(game).find((c) => c.id === mine);
  assert.deepEqual([row.honed, row.mastered, row.kept], [true, true, true]);
  assert.match(deckRows(deckList(game)).find((c) => c.card === mine).detail, /mastered and honed for good/);
  const back = roundTrip(game);
  assert.ok(back.ok, back.error);
  assert.deepEqual(honedMastery(back.game), [mine]);
});

test('proving a technique that is honed now keeps no hone: the pick says what it will cost to master', () => {
  const game = createGame(world);
  const [a, b] = knownTechniques(game).filter((id) => canHone(id));
  game.player.deck.techniques = [a, b];
  takeDeckChoice(game, { hone: a });
  assert.deepEqual(takeDeckChoice(game, { master: a }), { kind: 'master', card: a, proven: true });
  assert.deepEqual(takeDeckChoice(game, { master: b }), { kind: 'master', card: b, proven: true });
  assert.deepEqual([masteredTechniques(game), provenTechniques(game), honedMastery(game)], [[], [a, b], []]);
  assert.deepEqual(startingDeck(game), { techniques: [], honed: [], cut: {} });
  assert.match(eventText.describeApplied({ kind: 'master', card: a, proven: true }), /is proven: master it at the Insight stone for \d+ insight/);
  // The pick says so before it is taken.
  const ctx = { known: () => false, charges: () => 0, pouchFull: false, honed: (id) => id === a, mastered: (id) => id === b };
  const master = eventText.choiceText({ master: a }, ctx);
  assert.match(master.text, /^Prove /);
  assert.ok(master.detail.startsWith(`Master it at the Insight stone for ${masteryCost(a)} insight to choose your starting copies.`));
  assert.ok(!master.detail.includes(cardAs(a, true).about));
  const hone = eventText.choiceText({ hone: b }, ctx);
  assert.match(hone.detail, /^For this expedition: the Insight stone hones a mastered technique for good\. /);
  assert.ok(!/Insight stone/.test(eventText.choiceText({ hone: a }, ctx).detail));
  assert.equal(eventText.choiceFace({ hone: b }, ctx).tag, 'Hone');
  assert.equal(eventText.choiceFace({ hone: a }, ctx).tag, 'Hone');
  // What it costs goes by rarity, and a save with a proven list that could not be is refused.
  assert.deepEqual(MASTERY.cost, { common: 20, uncommon: 35, rare: 60, epic: 100, legendary: 140 });
  for (const id of TECHNIQUE_IDS) assert.equal(masteryCost(id), MASTERY.cost[battleCardDef(id).rarity]);
  assert.equal(provenProblem(undefined), null, 'a save from before there were any');
  assert.equal(provenProblem([a], [a, b], []), null);
  assert.ok(provenProblem([a], [a, b], [a]), 'one already mastered');
  assert.ok(provenProblem([a, a], [a, b], []));
  assert.ok(provenProblem(['noSuchCard'], [a, b], []));
});

test('a proven technique holds a place, shows at the sanctuary with its price, and can be let go', () => {
  const game = createGame(world);
  const turns = createTurnSystem({ reactions: createCombatReactions() });
  const [a, b] = knownTechniques(game);
  game.player.deck.techniques = [a, b];
  takeDeckChoice(game, { master: a });
  turns.perform(game, { type: 'wait' });
  assert.ok(turns.perform(game, { type: 'return' }).ok);
  game.progress.insight = 0;
  let view = masteryView(game);
  assert.deepEqual(view.proven.map((m) => [m.id, m.cost, m.master.reason]), [[a, masteryCost(a), 'tooCostly']]);
  assert.equal(view.left, MASTERY.most - 1);
  assert.equal(pouchText.describeMasteryHeading(0, MASTERY.most, view), 'Mastery · 1 of 8 places · 1 proven, waiting');
  assert.match(pouchText.describeForgetArmed(a, true), /frees its place.*prove it again/);
  assert.doesNotMatch(pouchText.describeForgetArmed(a, true), /start in your deck/);
  let [row] = pouchText.masteryRows({ ...view, insight: 0 });
  assert.deepEqual([row.proven, row.master.text, row.master.price, row.master.disabled], [true, 'Master', masteryCost(a), true]);
  assert.equal(row.honed, false, 'a proven technique shows the base card even when Master is disabled');
  assert.match(row.master.note, /more insight needed/);
  assert.match(row.detail, /^Proven · /);
  assert.match(row.next, /0–3 copies/);
  game.progress.insight = 500;
  view = masteryView(game);
  [row] = pouchText.masteryRows({ ...view, insight: 500 });
  assert.equal(row.master.disabled, false);
  // Let go: the place is free again, and nothing was spent.
  assert.ok(forgetMastery(game, a).ok);
  assert.deepEqual([provenTechniques(game), masteryLeft(game), game.progress.insight], [[], MASTERY.most, 500]);
});

test('forgetting a mastered technique gives up its hone with it; the sanctuary shows which are honed', () => {
  const game = createGame(world);
  const turns = createTurnSystem({ reactions: createCombatReactions() });
  const [a, b] = knownTechniques(game).filter((id) => canHone(id));
  game.progress.mastered = [a, b];
  game.progress.honedMastery = [a];
  turns.perform(game, { type: 'wait' });
  assert.ok(turns.perform(game, { type: 'return' }).ok);
  const view = masteryView(game);
  assert.deepEqual(view.mastered.map((m) => [m.id, m.honed]), [[a, true], [b, false]]);
  const [rowA, rowB] = pouchText.masteryRows(view);
  assert.deepEqual([rowA.honed, rowB.honed], [true, false]);
  assert.match(rowA.name, /\+$/);
  assert.ok(rowA.detail.includes(cardAs(a, true).about) && /^Honed for good\./.test(rowA.next));
  assert.match(rowB.next, /Defeat a Keeper.*Mid Wilds/);
  assert.ok(forgetMastery(game, a).ok);
  assert.deepEqual(honedMastery(game), []);
  assert.deepEqual(game.progress.honedMastery, []);
  assert.ok(setOut(game).ok);
  assert.deepEqual(game.player.deck, { techniques: [b], honed: [], cut: {} });
});

test('saves: honed mastery must be mastered techniques that can be honed; an older save has none', () => {
  const [a, b] = HONEABLE;
  assert.equal(honedMasteryProblem(undefined, [a]), null);
  assert.equal(honedMasteryProblem([], [a]), null);
  assert.equal(honedMasteryProblem([a], [a, b]), null);
  assert.match(honedMasteryProblem([b], [a]), /must be mastered ones/);
  assert.match(honedMasteryProblem([a, a], [a]), /each once/);
  assert.match(honedMasteryProblem('x', [a]), /must be mastered ones/);
  const game = createGame(world);
  const known = knownTechniques(game).filter((id) => canHone(id));
  const data = JSON.parse(JSON.stringify(serializeGame(game, { savedAt: 'x' })));
  data.progress.honedMastery = [known[0]];
  assert.match(restoreGame(data, { radius: R, makeWorld: () => world }).error, /honed for good/);
  data.progress.mastered = [known[0]];
  assert.ok(restoreGame(data, { radius: R, makeWorld: () => world }).ok);
  delete data.progress.honedMastery;
  const old = restoreGame(data, { radius: R, makeWorld: () => world });
  assert.ok(old.ok, old.error);
  assert.deepEqual(honedMastery(old.game), []);
});

test('the report says what went with the expedition, so a lost hone is never a surprise', () => {
  assert.equal(describeDeckLeft({ techniques: 3, honed: 2 }), '3 techniques, 2 hones');
  assert.equal(describeDeckLeft({ techniques: 1, honed: 0 }), '1 technique');
  assert.equal(describeDeckLeft({ techniques: 0, honed: 1 }), '1 hone');
  assert.equal(describeDeckLeft({ techniques: 0, honed: 0 }), 'nothing');
  assert.equal(describeDeckLeft(undefined), 'nothing', 'a report from before this was kept');
  const game = createGame(world);
  const turns = createTurnSystem({ reactions: createCombatReactions() });
  const [a, b] = knownTechniques(game).filter((id) => canHone(id));
  game.progress.mastered = [a];
  game.player.deck.techniques = [a, a, b];
  takeDeckChoice(game, { hone: 'slash' });
  assert.deepEqual(deckLeftBehind(game), { techniques: 2, honed: 1 }, 'a second copy of a mastered technique is not kept');
  turns.perform(game, { type: 'wait' });
  turns.perform(game, { type: 'return' });
  const r = lastReport(game);
  const row = reportRows(r).find((x) => x.key === 'deck');
  assert.deepEqual(row, { key: 'deck', label: 'Expedition copies and hones', value: '2 techniques, 1 hone' });
  assert.deepEqual(reportDetails(r).find((x) => x.key === 'deck').items, ['2 techniques', '1 hone']);
  // With nothing left behind, the row is not shown.
  assert.equal(reportDetails({ ...r, deckLeft: { techniques: 0, honed: 0 } }).find((x) => x.key === 'deck'), undefined);
});
