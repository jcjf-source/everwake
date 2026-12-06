/**
 * Mastery: what beating a site's guard leaves you with for good. One
 * technique from the run deck is mastered, and mastered techniques start
 * in the deck on every expedition after.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hexDistance, hexNeighbors } from '../src/world/hex.js';
import { createWorld } from '../src/world/world.js';
import { MASTERY } from '../src/data/expeditionTuning.js';
import { TECHNIQUE_IDS } from '../src/data/battleCards.js';
import { createGame, createTurnSystem, setOut } from '../src/core/game.js';
import { createCombatReactions } from '../src/systems/battleFlow.js';
import { scenePick } from '../src/systems/sites.js';
import {
  masteredTechniques, masterable, masteryLeft, isMastered, startingDeck, deckList, deckCards, drawDeckPick, masteredProblem, knownTechniques,
  checkForget, forgetMastery, masteryView, honedMastery, isHonedForGood, deckLeftBehind, honedMasteryProblem, takeDeckChoice, isHoned,
} from '../src/systems/deck.js';
import { describeDeckLeft, reportRows, reportDetails } from '../src/ui/expeditionText.js';
import { lastReport } from '../src/systems/expedition.js';
import { cardAs, canHone } from '../src/data/battleCards.js';
import { battleCardDef } from '../src/data/battleCards.js';
import * as pouchText from '../src/ui/pouchText.js';
import { threatScore } from '../src/systems/threat.js';
import { restoreGame, serializeGame } from '../src/systems/persistence.js';
import * as eventText from '../src/ui/eventText.js';
import { deckRows } from '../src/ui/pouchText.js';
import { describeEvent } from '../src/ui/clockText.js';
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
  const offered = drawDeckPick(game, 'master', (n) => n * 7);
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
  assert.equal(view.title, 'Master a technique');
  assert.match(view.text, /every expedition from now on/);
  assert.match(view.choices[0].text, /^Master /);
  assert.match(view.choices[0].detail, /^It starts in your deck on every expedition\./);
  assert.equal(view.choices[0].face.tag, 'Master');
  // Master it.
  const done = pick(turns, game, 0);
  const told = done.events.find((e) => e.type === 'rewardPicked');
  assert.deepEqual(told.applied, [{ kind: 'master', card: took }]);
  assert.match(eventText.describeApplied(told.applied[0]), /is mastered: it starts in your deck on every expedition from now on$/);
  const mastered = done.events.find((e) => e.type === 'techniqueMastered');
  assert.equal(mastered.technique, took);
  assert.match(describeEvent(mastered), /^You master .*: it starts in your deck on every expedition from now on$/);
  assert.deepEqual(masteredTechniques(game), [took]);
  assert.equal(game.scene, null);
  assert.deepEqual(game.player.deck.techniques, [took], 'still one copy in this deck');
  assert.ok(deckList(game).find((c) => c.id === took).mastered);
  assert.match(deckRows(deckList(game)).find((c) => c.card === took).detail, /\(mastered: it starts in your deck on every expedition\)$/);
  assert.ok(roundTrip(game).ok);
  assert.match(GUARD_NOTE, /master a technique for good/);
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
  assert.deepEqual(masteredTechniques(game), [took]);
  const base = Object.values(deckCards(createGame(world))).reduce((a, b) => a + b, 0);
  // Fall to another guard: the pack is lost, the mastery is not.
  const other = game.enemies.list.find((e) => e.site && e.health > 0 && hexNeighbors(e.site).some((h) => world.isWalkable(h) && !game.enemies.at(h) && !world.poiAt(h)));
  const stand = hexNeighbors(other.site).find((h) => world.isWalkable(h) && !game.enemies.at(h) && !world.poiAt(h));
  game.player.position = { ...stand };
  game.memory.observe(stand, 4);
  fightGuard(turns, game, { q: other.site.q, r: other.site.r });
  const lost = loseBattle(turns, game);
  assert.ok(lost.events.some((e) => e.type === 'defeated'));
  assert.deepEqual(masteredTechniques(game), [took], 'kept through the defeat');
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
  assert.match(pouchText.NO_MASTERY, /Beat the guard of a site/);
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
  assert.equal(pouchText.describeForgotten({ type: 'masteryForgotten', technique: id, mastered: 1, most: 8 }), `You let ${name} go · 1 of 8 mastered: beat a guard to master another`);
  for (const reason of ['onExpedition', 'notMastered', 'other']) assert.ok(!/undefined/.test(pouchText.describeForgetRefused(reason)));
});

// ---------------------------------------------------------------- a mastered technique keeps its hone

/** A technique known from the start that can be honed, and another. */
const HONEABLE = T.filter((id) => canHone(id));

test('hone a mastered technique and it is honed for good; any other hone is this expedition’s only', () => {
  const game = createGame(world);
  const turns = createTurnSystem({ reactions: createCombatReactions() });
  const known = knownTechniques(game).filter((id) => canHone(id));
  const [mine, other] = known;
  game.progress.mastered = [mine];
  game.player.deck.techniques = [mine, other];
  // A hone on a technique not mastered, and on a gear card: kept by nothing.
  assert.deepEqual(takeDeckChoice(game, { hone: other }), { kind: 'hone', card: other });
  assert.deepEqual(takeDeckChoice(game, { hone: 'slash' }), { kind: 'hone', card: 'slash' });
  assert.deepEqual(honedMastery(game), []);
  // A hone on the mastered one: kept.
  assert.deepEqual(takeDeckChoice(game, { hone: mine }), { kind: 'hone', card: mine, kept: true });
  assert.deepEqual(honedMastery(game), [mine]);
  assert.ok(isHonedForGood(game, mine) && !isHonedForGood(game, other) && !isHonedForGood(game, 'slash'));
  assert.match(eventText.describeApplied({ kind: 'hone', card: mine, kept: true }), /is honed, for good \(you have mastered it\): /);
  assert.ok(!/for good/.test(eventText.describeApplied({ kind: 'hone', card: other })));
  // What the expedition will leave behind: the other technique, and two hones.
  assert.deepEqual(deckLeftBehind(game), { techniques: 1, honed: 2 });
  assert.ok(roundTrip(game).ok);
  // Home, and out again: the mastered one starts honed, nothing else does.
  turns.perform(game, { type: 'wait' });
  assert.ok(turns.perform(game, { type: 'return' }).ok);
  assert.deepEqual(lastReport(game).deckLeft, { techniques: 1, honed: 2 });
  assert.ok(setOut(game).ok);
  assert.deepEqual(game.player.deck, { techniques: [mine], honed: [mine], cut: {} });
  assert.ok(isHoned(game, mine) && !isHoned(game, 'slash'));
  const row = deckList(game).find((c) => c.id === mine);
  assert.deepEqual([row.honed, row.mastered, row.kept], [true, true, true]);
  assert.match(deckRows(deckList(game)).find((c) => c.card === mine).detail, /mastered and honed for good/);
  // Through a defeat too, and through a save.
  const back = roundTrip(game);
  assert.ok(back.ok, back.error);
  assert.deepEqual(honedMastery(back.game), [mine]);
});

test('master a technique that is honed now, and it is mastered with its hone', () => {
  const game = createGame(world);
  const [a, b] = knownTechniques(game).filter((id) => canHone(id));
  game.player.deck.techniques = [a, b];
  takeDeckChoice(game, { hone: a });
  assert.deepEqual(honedMastery(game), [], 'not mastered yet: nothing is kept');
  assert.deepEqual(takeDeckChoice(game, { master: a }), { kind: 'master', card: a, honed: true });
  assert.deepEqual(takeDeckChoice(game, { master: b }), { kind: 'master', card: b });
  assert.deepEqual(masteredTechniques(game), [a, b]);
  assert.deepEqual(honedMastery(game), [a]);
  assert.deepEqual(startingDeck(game), { techniques: [a, b], honed: [a], cut: {} });
  assert.match(eventText.describeApplied({ kind: 'master', card: a, honed: true }), /starts in your deck, honed, on every expedition/);
  // The pick says so before it is taken.
  const ctx = { known: () => false, charges: () => 0, pouchFull: false, honed: (id) => id === a, mastered: (id) => id === b };
  const master = eventText.choiceText({ master: a }, ctx);
  assert.match(master.text, /\+$/);
  // (Its card shows what it does: the words say why it matters, and not the card's text again.)
  assert.match(master.detail, /^It starts in your deck, honed, on every expedition\./);
  assert.ok(!master.detail.includes(cardAs(a, true).about));
  assert.ok(!/honed/.test(eventText.choiceText({ master: b }, ctx).detail));
  const hone = eventText.choiceText({ hone: b }, ctx);
  assert.match(hone.detail, /^Mastered: it stays honed for good\. /);
  assert.ok(!/Mastered/.test(eventText.choiceText({ hone: a }, ctx).detail));
  assert.equal(eventText.choiceFace({ hone: b }, ctx).tag, 'Hone for good');
  assert.equal(eventText.choiceFace({ hone: a }, ctx).tag, 'Hone');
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
  assert.match(rowA.name, /\+$/);
  assert.ok(rowA.detail.includes(cardAs(a, true).about) && /\(honed for good;/.test(rowA.detail));
  assert.match(rowB.detail, /\(hone it on an expedition and it stays honed;/);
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
  assert.deepEqual(row, { key: 'deck', label: 'Gone with the expedition', value: '2 techniques, 1 hone' });
  assert.deepEqual(reportDetails(r).find((x) => x.key === 'deck').items, ['2 techniques', '1 hone']);
  // With nothing left behind, the row is not shown.
  assert.equal(reportDetails({ ...r, deckLeft: { techniques: 0, honed: 0 } }).find((x) => x.key === 'deck'), undefined);
});
