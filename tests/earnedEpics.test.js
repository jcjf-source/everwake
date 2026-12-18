/**
 * Short of the Deep Frontier an epic is earned (systems/deck.js `mayMeet`): met for the first time only as a
 * lord's, keeper's or champion's prize, and no legendary at all. The Deep Frontier is as it was.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../src/world/world.js';
import { createGame } from '../src/core/game.js';
import { BATTLE_CARDS, TECHNIQUE_IDS } from '../src/data/battleCards.js';
import { drawDeckPick, knownTechniques, mayMeet, teachTechnique } from '../src/systems/deck.js';
import { hashInts } from '../src/core/rng.js';

const world = createWorld('everwake', 30);
const rarity = (id) => BATTLE_CARDS[id].rarity;
const anEpic = TECHNIQUE_IDS.find((id) => rarity(id) === 'epic');
const aLegendary = TECHNIQUE_IDS.find((id) => rarity(id) === 'legendary');
const aRare = TECHNIQUE_IDS.find((id) => rarity(id) === 'rare');

test('the rule: an epic short of the deep only as an epic prize, a legendary never', () => {
  for (const tier of [0, 1]) {
    assert.equal(mayMeet(aRare, tier), true);
    assert.equal(mayMeet(anEpic, tier), false, 'not from a plain pick');
    assert.equal(mayMeet(anEpic, tier, 'rare'), false, 'not an elite’s or pity’s rare prize');
    assert.equal(mayMeet(anEpic, tier, 'epic'), true, 'a lord’s, keeper’s or champion’s');
    assert.equal(mayMeet(aLegendary, tier, 'epic'), false);
    assert.equal(mayMeet(aLegendary, tier, 'legendary'), false);
  }
  assert.equal(mayMeet(anEpic, 2), true);
  assert.equal(mayMeet(aLegendary, 2), true);
});

/** Every technique a pick offers that is not yet known, over many seeds. */
function met(tier, options) {
  const game = createGame(world);
  const known = new Set(knownTechniques(game));
  const out = new Set();
  for (let seed = 0; seed < 400; seed++) {
    for (const c of drawDeckPick(game, 'technique', (n) => hashInts(seed, n, 7), 0, tier, options)) if (!known.has(c.technique)) out.add(c.technique);
  }
  return [...out];
}

test('in the mid lands a plain pick, the Wake’s step and a rare prize show no epic; an epic prize shows epics and no legendary', () => {
  for (const options of [{}, { rarityStep: 1 }, { rarityStep: 2 }, { minRarity: 'rare' }, { minRarity: 'rare', rarityStep: 2 }]) {
    const seen = met(1, options);
    assert.ok(seen.length > 3, JSON.stringify(options));
    assert.deepEqual(seen.filter((id) => ['epic', 'legendary'].includes(rarity(id))), [], JSON.stringify(options));
  }
  const prize = met(1, { minRarity: 'epic' });
  assert.ok(prize.some((id) => rarity(id) === 'epic'), 'a lord’s prize is an epic');
  assert.equal(prize.some((id) => rarity(id) === 'legendary'), false);
  // The Inner Wilds show none either, whatever the Wake.
  assert.deepEqual(met(0, { rarityStep: 2 }).filter((id) => ['epic', 'legendary'].includes(rarity(id))), []);
});

test('the Deep Frontier is as it was: epics and legendaries from plain picks and prizes', () => {
  const plain = met(2, {});
  assert.ok(plain.some((id) => rarity(id) === 'epic'));
  assert.ok(plain.some((id) => rarity(id) === 'legendary'));
  assert.ok(met(2, { minRarity: 'rare' }).some((id) => ['epic', 'legendary'].includes(rarity(id))));
});

test('a place that teaches: nothing epic short of the deep', () => {
  for (const [tier, epics] of [[1, false], [2, true]]) {
    const seen = new Set();
    for (let seed = 0; seed < 300; seed++) {
      const game = createGame(world);
      const e = teachTechnique(game, tier, hashInts(seed, tier, 3));
      if (e) seen.add(rarity(e.technique));
    }
    assert.equal(seen.has('epic') || seen.has('legendary'), epics, `tier ${tier}: ${[...seen]}`);
  }
});

test('an epic already known is offered again wherever you are', () => {
  const game = createGame(world);
  game.progress.techniques = [...knownTechniques(game), anEpic];
  let again = false;
  for (let seed = 0; seed < 300 && !again; seed++) again = drawDeckPick(game, 'technique', (n) => hashInts(seed, n, 9), 0, 0).some((c) => c.technique === anEpic);
  assert.ok(again);
});
