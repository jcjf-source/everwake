/**
 * Mastery ranks and disciplines (systems/deck.js): a guard beaten again
 * ranks a mastered technique up (II: honed for good; III: second nature,
 * no place taken, counting twice), and three points in a build tag hold
 * its discipline, a battle rule from the first turn.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../src/world/world.js';
import { createGame } from '../src/core/game.js';
import { MASTERY } from '../src/data/expeditionTuning.js';
import { TECHNIQUE_IDS, canHone, cardTags } from '../src/data/battleCards.js';
import {
  masteryRank, maxRank, masteryLeft, rankable, drawDeckPick, takeDeckChoice, disciplinesOf, disciplineRule,
  isHonedForGood, secondNature, masteredProblem, secondNatureProblem, forgetMastery, startingDeck,
} from '../src/systems/deck.js';
import { battleRulesOf } from '../src/systems/battleFlow.js';
import { restoreGame, serializeGame } from '../src/systems/persistence.js';
import * as eventText from '../src/ui/eventText.js';

const world = createWorld('everwake', 40);
const honeable = TECHNIQUE_IDS.filter((id) => canHone(id));
const unhoneable = TECHNIQUE_IDS.filter((id) => !canHone(id));
/** A game with `ids` mastered, all known and in the run deck. */
function withMastered(ids) {
  const game = createGame(world);
  game.progress.techniques = [...new Set([...(game.progress.techniques ?? []), ...ids])];
  game.progress.mastered = [...ids];
  game.player.position = { q: world.sanctuary.q + 80, r: world.sanctuary.r };
  game.player.deck.techniques = [...ids];
  return game;
}

test('guards use the site tier for both offers and selections, even across a border', () => {
  const [id, fresh] = honeable;
  const game = withMastered([id]);
  game.player.deck.techniques.push(fresh);
  const guard = game.enemies.list.find((e) => e.site);
  game.scene = { guardId: guard.id };
  const at = (distance) => ({ q: world.sanctuary.q + distance, r: world.sanctuary.r });
  game.player.position = at(35);
  guard.site = at(34);
  const offers = () => drawDeckPick(game, 'master', (n) => n).map((c) => c.master);
  assert.deepEqual(offers(), [fresh]);
  assert.throws(() => takeDeckChoice(game, { master: id }), /cannot prove or rank up/);
  takeDeckChoice(game, { hone: id });
  assert.equal(masteryRank(game, id), 1);
  guard.site = at(35);
  game.player.position = at(34);
  assert.ok(offers().includes(id));
  assert.equal(takeDeckChoice(game, { master: id }).rank, 2);
  assert.deepEqual(offers(), [fresh]);
  assert.throws(() => takeDeckChoice(game, { master: id }), /cannot prove or rank up/);
  guard.site = at(80);
  assert.equal(takeDeckChoice(game, { master: id }).rank, 3);
});

test('ranking up: I, then II (honed for good, and honed now), then III (second nature: no place taken)', () => {
  const id = honeable[0];
  const game = withMastered([id]);
  assert.equal(masteryRank(game, id), 1);
  assert.equal(maxRank(id), 3);
  assert.deepEqual(rankable(game), [id]);
  const left = masteryLeft(game);
  let a = takeDeckChoice(game, { master: id });
  assert.deepEqual(a, { kind: 'master', card: id, rank: 2 });
  assert.ok(isHonedForGood(game, id));
  assert.ok(game.player.deck.honed.includes(id), 'honed in this deck at once');
  assert.match(eventText.describeApplied(a), /rank II/);
  a = takeDeckChoice(game, { master: id });
  assert.equal(a.rank, 3);
  assert.deepEqual(secondNature(game), [id]);
  assert.equal(masteryLeft(game), left + 1, 'its place is free');
  assert.deepEqual(rankable(game), [], 'as high as it goes');
  assert.deepEqual(startingDeck(game), { techniques: [id], honed: [id], cut: {} });
  // Forgotten: its rank goes with it.
  game.expedition.status = 'ended';
  assert.ok(forgetMastery(game, id).ok);
  assert.deepEqual(game.progress.secondNature, []);
});

test('a technique that can’t be honed goes from I to III', () => {
  if (!unhoneable.length) return;
  const id = unhoneable[0];
  const game = withMastered([id]);
  assert.equal(maxRank(id), 2);
  assert.equal(takeDeckChoice(game, { master: id }).rank, 2);
  assert.deepEqual(secondNature(game), [id]);
  assert.equal(masteryRank(game, id), 2);
  assert.deepEqual(rankable(game), []);
});

test('the mastery pick: techniques to master, and one to rank up; only ranks when no place is free', () => {
  const ranked = honeable[0];
  const game = withMastered([ranked]);
  game.player.deck.techniques = [ranked, ...honeable.slice(1, 5)];
  const offered = drawDeckPick(game, 'master', (n) => n * 13 + 1).map((c) => c.master);
  assert.equal(offered.length, 3);
  assert.equal(offered.filter((id) => id === ranked).length, 1, 'one rank-up among them');
  // Every place taken: only rank-ups.
  game.progress.mastered = [ranked, ...TECHNIQUE_IDS.filter((id) => id !== ranked).slice(0, MASTERY.most - 1)];
  game.progress.techniques = [...new Set([...game.progress.techniques, ...game.progress.mastered])];
  assert.equal(masteryLeft(game), 0);
  assert.deepEqual(drawDeckPick(game, 'master', (n) => n).map((c) => c.master).filter((id) => !game.progress.mastered.includes(id)), []);
});

test('disciplines: three points in a tag hold it, rank III counts twice, and battles start with its rule', () => {
  const bleeders = TECHNIQUE_IDS.filter((id) => cardTags(id).includes('bleed'));
  assert.ok(bleeders.length >= 3, 'enough bleed techniques to test with');
  const game = withMastered(bleeders.slice(0, 2));
  assert.equal(disciplinesOf(game).find((d) => d.tag === 'bleed').held, false);
  assert.equal(disciplineRule(game, 'bleedPlus'), 0);
  // One of them second nature: 1 + 2 = 3 points.
  game.progress.secondNature = [bleeders[0]];
  const d = disciplinesOf(game).find((x) => x.tag === 'bleed');
  assert.deepEqual([d.points, d.held], [3, true]);
  assert.equal(disciplineRule(game, 'bleedPlus'), MASTERY.disciplines.bleed.bleedPlus);
  assert.equal(battleRulesOf(game).bleedPlus, MASTERY.disciplines.bleed.bleedPlus);
});

test('saves: second nature is kept, and must be mastered techniques', () => {
  const id = honeable[0];
  const game = withMastered([id]);
  takeDeckChoice(game, { master: id });
  takeDeckChoice(game, { master: id });
  game.player.position = { ...world.sanctuary };
  const back = restoreGame(JSON.parse(JSON.stringify(serializeGame(game))), { radius: 40, makeWorld: () => world });
  assert.ok(back.ok, back.error);
  assert.deepEqual(back.game.progress.secondNature, [id]);
  assert.equal(secondNatureProblem(undefined, [id]), null);
  assert.match(secondNatureProblem(['nope'], [id]), /mastered/);
  // Second-nature techniques don't count towards the most.
  const many = TECHNIQUE_IDS.slice(0, MASTERY.most + 1);
  assert.match(masteredProblem(many, many), /at most/);
  assert.equal(masteredProblem(many, many, [many[0]]), null);
});
