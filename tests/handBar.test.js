/**
 * G04: the route-stride readout, the Home estimate, the suggested card and
 * the hand bar's text (src/systems/stride.js, src/ui/strideText.js).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hex } from '../src/world/hex.js';
import { SIGHT_RADIUS } from '../src/world/mapMemory.js';
import { createTurnSystem } from '../src/core/game.js';
import { createCombatReactions } from '../src/systems/battleFlow.js';
import { createDeck } from '../src/systems/movementDeck.js';
import { routeStride, routeEstimate, cardsToCover, homeEstimate, suggestCard, planningCost } from '../src/systems/stride.js';
import { planRoute } from '../src/systems/movement.js';
import { createTravel } from '../src/systems/travel.js';
import { asciiGame } from './helpers/asciiMap.js';
import * as ST from '../src/ui/strideText.js';

function setup(rows) {
  const s = asciiGame(rows, null, { stride: 0 });
  s.game.memory.observe(hex(4, 1), 12); // map the whole small board
  return { ...s, turns: createTurnSystem({ reactions: createCombatReactions() }) };
}
/** Replace the deck with `cards` ({ id: n }), all drawn into the hand, in this order. */
function handOf(game, cards) {
  game.deck = createDeck({ seedNumber: 1, expedition: game.expedition.number, cards });
  game.deck.drawHand(1, Object.values(cards).reduce((a, b) => a + b, 0));
  return game.deck;
}
const play = (turns, game, card) => turns.perform(game, { type: 'playCard', index: game.deck.hand().indexOf(card) });
const walk = (game, h) => game.memory.markWalked(h);
const path = (from, to, r) => Array.from({ length: to - from + 1 }, (_, i) => hex(from + i, r));
/** Walk `p` through the pipeline; the stride each step spent. */
function walkPath(turns, game, p) {
  return p.map((to) => {
    const r = turns.perform(game, { type: 'move', to });
    assert.ok(r.ok, `step to ${to.q},${to.r}: ${r.reason}`);
    return r.stride;
  });
}
const sum = (xs) => xs.reduce((a, b) => a + b, 0);

// S at q 0, r 1: q 0–1 are the ward (free). Row 1 runs grass, forest, dense forest, hills.
const BOARD = [
  '. . . . . . . . . .',
  'S . . f d ^ ^ . . .',
  '. . . . . . . . . .',
];

test('route stride on new ground, known ground and a mixed route matches what walking it spends', () => {
  for (const [name, walkedQs, want] of [
    ['new ground', [], 0 + 2 + 4 + 6 + 4 + 4 + 2],
    ['known ground', [2, 3, 4, 5, 6, 7], 0 + 1 + 2 + 3 + 2 + 2 + 1],
    ['mixed', [3, 5], 0 + 2 + 2 + 6 + 2 + 4 + 2],
  ]) {
    const { game, turns } = setup(BOARD);
    for (const q of walkedQs) walk(game, hex(q, 1));
    game.deck.addStride(100);
    const p = path(1, 7, 1);
    const est = routeEstimate(game, p);
    assert.equal(est.stride, want, `${name}: ${est.stride}`);
    assert.equal(est.shortfall, 0);
    assert.equal(sum(walkPath(turns, game, p)), want, `${name}: walking it spends the same`);
  }
});

test('route stride prices steps by the stride in use: Climb halves hills only while it lasts', () => {
  const { game, turns } = setup(BOARD);
  handOf(game, { climb: 1, walk: 1, trek: 1 });
  play(turns, game, 'trek'); // 10 plain
  play(turns, game, 'climb'); // then 6 Climb
  game.player.position = hex(3, 1);
  // Trek's stride is used first: dense forest 6, hills 4 (Trek spent), then hills on Climb: 2.
  const p = path(4, 7, 1);
  const est = routeEstimate(game, p);
  assert.equal(est.stride, 6 + 4 + 2 + 2);
  assert.deepEqual(walkPath(turns, game, p), [6, 4, 2, 2]);
});

test('the shortfall is costed as plain stride, and cards are counted largest first', () => {
  const { game, turns } = setup(BOARD);
  handOf(game, { walk: 2, trek: 1, weary: 1, forage: 1 });
  game.deck.addStride(3);
  const est = routeEstimate(game, path(1, 7, 1)); // 22 on new ground
  assert.deepEqual(
    { stride: est.stride, pool: est.pool, shortfall: est.shortfall, cards: est.cards, covered: est.covered, playable: est.playable },
    { stride: 22, pool: 3, shortfall: 19, cards: 3, covered: true, playable: 4 },
    'Trek 10, Walk 6, Walk 6: three cards; Weary does not count',
  );
  assert.equal(ST.describeRouteStride(est), '22 stride, about 3 cards (you have 3 stride + 4 cards)');
  assert.deepEqual(cardsToCover(0, ['walk']), { cards: 0, covered: true, short: 0, playable: 1 });
  assert.deepEqual(cardsToCover(40, ['walk', 'weary', 'trek']), { cards: 2, covered: false, short: 24, playable: 2 });
  assert.equal(ST.describeRouteStride({ stride: 43, pool: 3, shortfall: 40, cards: 2, covered: false, short: 24, playable: 2 }),
    '43 stride, not today: 24 stride short (you have 3 stride + 2 cards)');
  assert.equal(ST.describeRouteStride({ stride: 4, pool: 6, shortfall: 0, cards: 0, covered: true, short: 0, playable: 1 }),
    '4 stride, no card needed (you have 6 stride + 1 card)');
  play(turns, game, 'trek');
  assert.equal(routeEstimate(game, path(1, 7, 1)).cards, 2, 'after playing Trek: 13 in the pool, 9 short, two cards');
});

test('an impassable step makes the route unpayable', () => {
  const { game } = setup(['S . M .']);
  assert.deepEqual(routeStride({ world: game.world, isWalked: () => false, portions: [] }, [hex(1, 0), hex(2, 0)]), { stride: Infinity, shortfall: Infinity });
});

test('the Home estimate: on sanctuary ground, then the cheapest stride home, updated after every step', () => {
  const { game, turns } = setup(BOARD);
  game.deck.addStride(100);
  assert.deepEqual(homeEstimate(game), { status: 'home' });
  assert.equal(ST.describeHome(homeEstimate(game)), 'Home: you are on sanctuary ground');
  const seen = [];
  for (const to of path(1, 5, 1)) {
    turns.perform(game, { type: 'move', to });
    const h = homeEstimate(game);
    seen.push(h.status === 'ok' ? h.stride : h.status);
  }
  // q 1 is in the ward; from q 2 the next hex home is the ward (free); then
  // back over walked ground: grass 1, + forest 2, + dense forest 3 (new grass
  // round it would cost more).
  assert.deepEqual(seen, ['home', 0, 1, 3, 6]);
  assert.equal(ST.describeHome({ status: 'ok', stride: 0, shortfall: 0, covered: true, cards: 0, short: 0 }), 'Home: free from here');
  const h = homeEstimate(game);
  const back = planRoute(game.world, game.player.position, game.world.sanctuary, { knows: game.memory.isKnown, stepCost: planningCost(game) });
  assert.equal(h.steps, back.path.length);
  assert.equal(h.stride, routeEstimate(game, back.path).stride);
  assert.equal(ST.describeHome(h), `Home ${h.stride} stride, in your pool`);
  assert.equal(ST.describeHome({ status: 'ok', stride: 14, shortfall: 11, covered: true, cards: 2, short: 0 }), 'Home 14 stride, about 2 cards');
  assert.equal(ST.describeHome({ status: 'ok', stride: 30, shortfall: 30, covered: false, cards: 1, short: 9 }), 'Home 30 stride, not today: 9 short');
});

test('the Home estimate counts walked ground as cheaper and says when there is no known route', () => {
  const { game } = setup([
    'S . . . . . . . . .',
    '. . . . . . . . . .',
  ]);
  game.player.position = hex(6, 0);
  const fresh = homeEstimate(game).stride;
  for (let q = 2; q <= 6; q++) walk(game, hex(q, 0));
  assert.ok(homeEstimate(game).stride < fresh, `${homeEstimate(game).stride} < ${fresh}`);
  const island = setup(['S . . W . .']).game;
  island.player.position = hex(5, 0);
  assert.deepEqual(homeEstimate(island), { status: 'noRoute' });
  assert.equal(ST.describeHome(homeEstimate(island)), 'Home: no known route');
});

test('the suggested card: the smallest that covers the step, else the largest; never Weary', () => {
  assert.equal(suggestCard(['trek', 'walk', 'forage'], 4), 1, 'Walk covers 4 and is smaller than Trek');
  assert.equal(suggestCard(['trek', 'walk', 'forage'], 3), 2, 'Forage covers 3');
  assert.equal(suggestCard(['walk', 'forage', 'walk'], 12), 0, 'nothing covers 12: the largest, first on a tie');
  assert.equal(suggestCard(['weary', 'scout'], 1), 1);
  assert.equal(suggestCard(['weary', 'weary'], 1), -1);
  assert.equal(suggestCard([], 1), -1);
});

test('short on stride: playing the suggested card and resuming finishes the route', () => {
  const { game, turns } = setup(['S . . . . . . . .']);
  handOf(game, { forage: 1, walk: 1, trek: 1 });
  game.deck.addStride(3);
  const events = [];
  const travel = createTravel({
    step: (to) => turns.perform(game, { type: 'move', to }),
    onEvent: (e) => events.push(e),
    schedule: (fn) => { fn(); return 1; },
    cancel: () => {},
  });
  const dest = hex(7, 0);
  travel.start(planRoute(game.world, game.player.position, dest, { stepCost: planningCost(game) }).path);
  const stop = events.at(-1);
  assert.equal(stop.type, 'needStride'); // ward 0, then 2: 1 left, and 2 needed
  const i = suggestCard(game.deck.hand(), stop.cost - game.deck.pool());
  assert.equal(game.deck.hand()[i], 'forage', 'the smallest card that covers 1 more');
  assert.ok(play(turns, game, 'forage').ok);
  const rest = planRoute(game.world, game.player.position, dest, { stepCost: planningCost(game) });
  const est = routeEstimate(game, rest.path);
  assert.equal(est.stride, 2 * rest.path.length);
  travel.start(rest.path);
  assert.equal(events.at(-1).type, 'needStride', 'Forage alone does not reach: stops again');
  play(turns, game, game.deck.hand()[suggestCard(game.deck.hand(), events.at(-1).cost - game.deck.pool())]);
  const again = planRoute(game.world, game.player.position, dest, { stepCost: planningCost(game) });
  travel.start(again.path);
  assert.equal(events.at(-1).type, 'arrived');
  assert.deepEqual(game.player.position, dest);
});

test('hand bar text: card faces, accessible names, the suggested card and the prompt', () => {
  const buttons = ST.handButtons(['walk', 'climb', 'weary', 'scout'], 1);
  assert.deepEqual(buttons.map((b) => [b.index, b.name, b.stride, b.tag, b.playable, b.suggested]), [
    [0, 'Walk', 6, null, true, false],
    [1, 'Climb', 6, 'hills ½', true, true],
    [2, 'Weary', 0, 'no stride', false, false],
    [3, 'Scout', 2, '+2 sight', true, false],
  ]);
  assert.equal(buttons[0].label, 'Walk, 6 stride. A steady day on foot.');
  assert.match(buttons[1].label, /^Climb, 6 stride\. .* Suggested\.$/);
  assert.equal(buttons[2].label, 'Weary, no stride, cannot be played');
  assert.deepEqual(['forage', 'wade', 'secondWind', 'trek'].map(ST.cardTag), ['+1 Gather', 'wading', '+1 card', null]);
  assert.deepEqual(ST.stridePrompt(4, 1, ['trek', 'walk'], 1), {
    text: 'Next step needs 4 stride, you have 1',
    button: { text: 'Play Walk +6 and go on', label: 'Play Walk for 6 stride and go on' },
  });
  assert.deepEqual(ST.stridePrompt(4, 1, ['weary'], -1), { text: 'Next step needs 4 stride, you have 1 · no card left to play', button: null });
  const deck = createDeck({ seedNumber: 1, expedition: 1, cards: { wade: 1 } });
  deck.drawHand(1, 1);
  deck.play(0);
  deck.spend(1);
  assert.equal(ST.describePool(deck), 'Stride 3 · Wade: 3');
  deck.spend(3);
  assert.equal(ST.describePool(deck), 'Stride 0');
});
