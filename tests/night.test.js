/**
 * G05: nightfall, camp, the nightly tick, the day clock and their saves.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hex } from '../src/world/hex.js';
import { createWorld } from '../src/world/world.js';
import { createGame, createTurnSystem, setOut } from '../src/core/game.js';
import { createCombatReactions } from '../src/systems/battleFlow.js';
import { createDeck, restoreDeck } from '../src/systems/movementDeck.js';
import { addItem, countOf, removeItem } from '../src/systems/inventory.js';
import { SIGHT_RADIUS } from '../src/world/mapMemory.js';
import { dayClock } from '../src/core/clock.js';
import { HAND_SIZE, NIGHT } from '../src/data/deckTuning.js';
import {
  checkNightfall, cheapestAction, campSite, campPreview, dayClockOf, foodCount, CAMP_RISK,
} from '../src/systems/night.js';
import { serializeGame, restoreGame, SAVE_VERSION } from '../src/systems/persistence.js';
import { lastReport } from '../src/systems/expedition.js';
import * as CT from '../src/ui/campText.js';
import * as K from '../src/ui/clockText.js';
import { reportRows, reportSummary } from '../src/ui/expeditionText.js';
import { asciiGame } from './helpers/asciiMap.js';

// S at (0,0). The player works from (4,1), well beyond the ward: grass all
// round except forest at (5,1) and hills at (4,2).
const MAP = [
  'S . . . . . .',
  '. . . . . f .',
  '. . . . ^ . .',
  '. . . . . . .',
];
const OUT = hex(4, 1);

function setup({ cards = { walk: 2 } } = {}) {
  const { game, world } = asciiGame(MAP, null, { stride: 0 });
  game.deck = createDeck({ seedNumber: 1, expedition: 1, cards });
  game.deck.drawHand(1, 2);
  game.player.position = OUT;
  game.memory.observe(OUT, SIGHT_RADIUS);
  game.memory.markWalked(OUT);
  return { game, world, turns: createTurnSystem({ reactions: createCombatReactions() }) };
}
const weary = (game) => game.deck.cardCounts().weary ?? 0;
const food = (game) => foodCount(game.player.inventory);
/** Play every card in hand, then spend the pool down to `left`. */
function spendDay(turns, game, left = 0) {
  while (game.deck.hand().length) assert.ok(turns.perform(game, { type: 'playCard', index: 0 }).ok);
  game.deck.spend(game.deck.pool() - left);
}

// ---------------------------------------------------------------- nightfall

test('night falls exactly when nothing is affordable and no card can be played', () => {
  const { game, turns } = setup();
  assert.equal(cheapestAction(game), 2, 'new grass: 1 × 2');
  assert.equal(checkNightfall(game).night, false, 'cards in hand');
  spendDay(turns, game, 2);
  assert.deepEqual(checkNightfall(game), { night: false, cheapest: 2, pool: 2 }, 'the pool still pays for a step');
  game.deck.spend(1);
  assert.deepEqual(checkNightfall(game), { night: true, cheapest: 2, pool: 1 });
  // Walked ground is cheaper: a walked neighbour makes a step affordable again.
  game.memory.markWalked(hex(3, 1));
  assert.equal(checkNightfall(game).night, false);
  game.deck.spend(1);
  assert.equal(checkNightfall(game).night, true);
  // A Gather in reach counts, and a free Gather costs nothing.
  game.deck.addFreeGathers(1);
  assert.equal(cheapestAction(game), 1, 'no node yet');
});

test('a Gather or Interact in reach counts as an action; a free Gather keeps the day going', () => {
  const { game, world, turns } = setup();
  world.setNode(hex(5, 1), 'deadfall', 2);
  game.memory.observe(OUT, SIGHT_RADIUS);
  spendDay(turns, game, 0);
  assert.equal(checkNightfall(game).night, true);
  game.deck.addFreeGathers(1);
  assert.equal(cheapestAction(game), 0);
  assert.equal(checkNightfall(game).night, false);
});

test('on sanctuary ground night never forces itself; nor between expeditions', () => {
  const { game, turns } = setup();
  spendDay(turns, game, 0);
  game.player.position = hex(1, 0);
  assert.equal(checkNightfall(game).night, false);
  game.player.position = OUT;
  game.expedition.status = 'ended';
  assert.equal(checkNightfall(game).night, false);
});

test('at nightfall waiting is refused; camping is the way on', () => {
  const { game, turns } = setup();
  spendDay(turns, game, 0);
  const before = JSON.stringify(serializeGame(game, { savedAt: 'x' }));
  const w = turns.perform(game, { type: 'wait' });
  assert.deepEqual([w.ok, w.reason], [false, 'nightfall']);
  assert.equal(JSON.stringify(serializeGame(game, { savedAt: 'x' })), before, 'nothing changed');
  assert.equal(CT.describeWaitRefused('nightfall'), 'Night has fallen: make camp to see the dawn');
  assert.equal(turns.perform(game, { type: 'camp' }).ok, true);
});

// ---------------------------------------------------------------- the day clock

test('the day clock: day from the nights, part from the share of the hand played', () => {
  assert.deepEqual(dayClock({ nights: 0, drawn: 5, played: 0, nightfall: false }), { day: 1, part: 'morning', partIndex: 0 });
  assert.equal(dayClock({ nights: 0, drawn: 5, played: 1, nightfall: false }).part, 'morning');
  assert.equal(dayClock({ nights: 0, drawn: 5, played: 2, nightfall: false }).part, 'afternoon');
  assert.equal(dayClock({ nights: 2, drawn: 5, played: 4, nightfall: false }).part, 'evening');
  assert.equal(dayClock({ nights: 2, drawn: 5, played: 5, nightfall: false }).part, 'evening');
  assert.equal(dayClock({ nights: 2, drawn: 0, played: 0, nightfall: false }).part, 'evening', 'a hand of Weary cards');
  assert.deepEqual(dayClock({ nights: 3, drawn: 5, played: 5, nightfall: true }), { day: 4, part: 'night', partIndex: 3 });
});

test('the pipeline announces night falling and the dawn; turns stay the internal step', () => {
  const { game, turns } = setup();
  spendDay(turns, game, 2);
  assert.equal(dayClockOf(game).part, 'evening');
  const r = turns.perform(game, { type: 'move', to: hex(3, 1) });
  assert.equal(r.ok, true);
  assert.deepEqual(r.events.at(0), { type: 'dayPart', turn: 1, day: 1, part: 'night' });
  assert.equal(K.describeEvents(r.events), 'Night falls');
  assert.deepEqual(r.time, { day: 1, part: 'night', partIndex: 3 });
  const c = turns.perform(game, { type: 'camp' });
  assert.equal(c.events.filter((e) => e.type === 'dayPart').length, 0, 'the dawn event says it');
  assert.deepEqual(c.time, { day: 2, part: 'morning', partIndex: 0 });
  assert.equal(c.turn, 2);
  assert.equal(K.describeClock(c.time, c.turn), 'Morning · day 2 · turn 2');
});

// ---------------------------------------------------------------- camp and the nightly tick

test('camping early works: one turn, no stride, the hand and pool give way to a new day', () => {
  const { game, turns } = setup({ cards: { walk: 6, trek: 2 } });
  turns.perform(game, { type: 'playCard', index: 0 });
  const pool = game.deck.pool();
  assert.ok(pool > 0);
  game.deck.addSightBonus(2);
  const r = turns.perform(game, { type: 'camp' });
  assert.equal(r.ok, true);
  assert.deepEqual([r.cost, r.stride, game.clock.turn], [1, 0, 1]);
  assert.deepEqual(r.events.map((e) => e.type), ['camped', 'supper', 'weary', 'threat', 'dawn']);
  const dawn = r.events.at(-1);
  assert.deepEqual([dawn.day, dawn.night, dawn.drawn, dawn.lost], [2, 1, HAND_SIZE, pool]);
  assert.deepEqual([game.deck.pool(), game.deck.sightBonus(), game.deck.day(), game.deck.hand().length], [0, 0, 2, HAND_SIZE]);
  assert.deepEqual([game.expedition.nights, game.expedition.threat], [1, 1]);
  assert.equal(r.events[0].site, 'open');
});

test('supper eats food before rations; Weary goes into the draw pile each night', () => {
  const { game, turns } = setup();
  addItem(game.player.inventory, 'food', 1);
  assert.deepEqual([countOf(game.player.inventory, 'food'), countOf(game.player.inventory, 'rations')], [1, 2]);
  let r = turns.perform(game, { type: 'camp' });
  assert.deepEqual(r.events[1].eaten, { food: 1 });
  assert.equal(r.events[2].count, 1);
  r = turns.perform(game, { type: 'camp' });
  assert.deepEqual(r.events[1].eaten, { rations: 1 });
  assert.deepEqual([weary(game), countOf(game.player.inventory, 'rations')], [2, 1]);
  assert.equal(CT.describeDawnReport(r.events), 'Night 2 · you make camp · Supper: 1 ration (1 food left) · You grow wearier (2 Weary) · Day 3 dawns: 4 cards');
});

test('hunger costs health and a card at the next dawn, and passes when you eat again', () => {
  const { game, turns } = setup({ cards: { walk: 8 } });
  removeItem(game.player.inventory, 'rations', 2);
  const health = game.player.health;
  const r = turns.perform(game, { type: 'camp' });
  const supper = r.events.find((e) => e.type === 'supper');
  assert.deepEqual([supper.hungry, supper.damage, game.player.health], [true, NIGHT.hungerDamage, health - NIGHT.hungerDamage]);
  assert.equal(game.expedition.hungry, true);
  assert.equal(game.deck.hand().length, HAND_SIZE - 1);
  assert.equal(r.events.at(-1).hungry, true);
  addItem(game.player.inventory, 'food', 1);
  turns.perform(game, { type: 'camp' });
  assert.equal(game.expedition.hungry, false);
  assert.equal(game.deck.hand().length, HAND_SIZE);
});

test('hunger can be a defeat, through the usual defeat flow', () => {
  const { game, turns } = setup();
  removeItem(game.player.inventory, 'rations', 2);
  game.player.health = 1;
  const r = turns.perform(game, { type: 'camp' });
  assert.deepEqual(r.events.map((e) => e.type), ['camped', 'supper', 'defeated']);
  assert.equal(r.events.at(-1).hunger, true);
  assert.equal(r.ended.cause, 'hunger');
  assert.equal(game.expedition.status, 'ended');
  assert.equal(K.describeEvent(r.events.at(-1)), 'Hunger brings you down · you wake at the sanctuary, wounds tended, your pack lost');
  assert.match(reportSummary(lastReport(game)), /^Hunger brought you down after 2 days/);
  assert.equal(reportRows(lastReport(game)).find((x) => x.key === 'ended').value, 'fell to hunger');
});

test('Rest costs 2 food besides supper and a card at dawn, and takes a Weary card out', () => {
  const { game, turns } = setup({ cards: { walk: 8 } });
  turns.perform(game, { type: 'camp' });
  turns.perform(game, { type: 'camp' });
  assert.equal(weary(game), 2);
  assert.equal(food(game), 0);
  const before = JSON.stringify(serializeGame(game, { savedAt: 'x' }));
  addItem(game.player.inventory, 'food', 2);
  let r = turns.perform(game, { type: 'camp', rest: true });
  assert.deepEqual([r.ok, r.reason], [false, 'noFood'], 'supper and 2 more are needed');
  assert.equal(campPreview(game).rest.ok, false);
  addItem(game.player.inventory, 'food', 1);
  assert.equal(campPreview(game).rest.ok, true);
  r = turns.perform(game, { type: 'camp', rest: true });
  assert.equal(r.ok, true);
  assert.deepEqual(r.events.map((e) => e.type), ['camped', 'supper', 'weary', 'rested', 'threat', 'dawn']);
  assert.deepEqual([weary(game), food(game), game.deck.hand().length], [2, 0, HAND_SIZE - 1], 'no wearier for the night');
  assert.equal(turns.perform(game, { type: 'camp', rest: 'yes' }).reason, 'badAction');
  assert.notEqual(before, JSON.stringify(serializeGame(game, { savedAt: 'x' })));
});

test('returning to the sanctuary clears Weary cards, threat and the night count', () => {
  const world = createWorld('everwake', 40);
  const game = createGame(world);
  const turns = createTurnSystem({ reactions: createCombatReactions() });
  for (let i = 0; i < 3; i++) assert.ok(turns.perform(game, { type: 'camp' }).ok);
  assert.deepEqual([game.expedition.nights, game.expedition.threat, weary(game)], [3, 3, 3]);
  const r = turns.perform(game, { type: 'return' });
  assert.equal(r.ok, true);
  assert.equal(lastReport(game).nights, 3);
  assert.equal(reportRows(lastReport(game)).find((x) => x.key === 'time').value, '4 days, 3 nights camped · 4 turns');
  setOut(game);
  assert.deepEqual([game.expedition.nights, game.expedition.threat, game.expedition.hungry, weary(game)], [0, 0, false, 0]);
  assert.deepEqual(game.deck.cardCounts(), { walk: 8, trek: 2, climb: 1, forage: 1 });
  assert.deepEqual(dayClockOf(game), { day: 1, part: 'morning', partIndex: 0 });
});

test('camp sites: sanctuary, woods, open ground, beside ruins or a cave', () => {
  const { world } = setup();
  assert.equal(campSite(world, hex(1, 0)), 'sanctuary');
  assert.equal(campSite(world, hex(5, 1)), 'woods');
  assert.equal(campSite(world, OUT), 'open');
  world.setPoi(hex(3, 3), 'ruins');
  assert.equal(campSite(world, hex(3, 2)), 'lair');
  assert.deepEqual(CAMP_RISK, { sanctuary: 'none', woods: 'low', open: 'normal', lair: 'high' });
});

test('the camp screen text', () => {
  const { game, turns } = setup();
  spendDay(turns, game, 0);
  const v = CT.campView(campPreview(game));
  assert.equal(v.title, 'Night 1 falls');
  assert.deepEqual(v.rows.map((r) => [r.key, r.value]), [
    ['site', 'Open ground'],
    ['supper', 'you eat 1 ration (1 food left after)'],
    ['food', '2 food in your pack'],
    ['weary', '1 Weary after tonight (0 Weary if you rest)'],
    ['dawn', '5 cards (4 cards if you rest) · unspent stride is lost'],
    ['ambush', '—'],
  ]);
  assert.deepEqual([v.rest.enabled, v.rest.note], [false, 'Rest needs 2 food besides supper.']);
  removeItem(game.player.inventory, 'rations', 2);
  assert.match(CT.campView(campPreview(game)).rows[1].value, /^nothing to eat: you lose 2 health/);
  assert.deepEqual(CT.nightPrompt().button.text, 'Make camp');
  assert.equal(CT.describeCampRefused('noFood'), 'Not enough food to rest: you need supper and 2 more');
});

// ---------------------------------------------------------------- saves

const opts = (world) => ({ radius: world.radius ?? 40, makeWorld: () => world });

test('a reload mid-day or at camp resumes the same hand, pool, nights and dawns', () => {
  const world = createWorld('everwake', 40);
  const game = createGame(world);
  const turns = createTurnSystem({ reactions: createCombatReactions() });
  turns.perform(game, { type: 'playCard', index: 0 });
  turns.perform(game, { type: 'camp' });
  turns.perform(game, { type: 'playCard', index: 0 });
  turns.perform(game, { type: 'playCard', index: 0 });
  removeItem(game.player.inventory, 'rations', countOf(game.player.inventory, 'rations'));
  const data = JSON.parse(JSON.stringify(serializeGame(game)));
  assert.equal(data.version, SAVE_VERSION);
  const r = restoreGame(data, opts(world));
  assert.ok(r.ok, r.error);
  const g2 = r.game;
  assert.deepEqual(g2.deck.serialize(), game.deck.serialize());
  assert.deepEqual(dayClockOf(g2), dayClockOf(game));
  assert.deepEqual(dayClockOf(g2), { day: 2, part: 'afternoon', partIndex: 1 });
  // Both nights go on identically.
  const t2 = createTurnSystem({ reactions: createCombatReactions() });
  const a = turns.perform(game, { type: 'camp' });
  const b = t2.perform(g2, { type: 'camp' });
  assert.deepEqual(b.events, a.events);
  assert.deepEqual([g2.expedition.hungry, g2.expedition.nights, g2.expedition.threat], [true, 2, 2]);
  assert.deepEqual(g2.deck.serialize(), game.deck.serialize());
});

test('saves: version 2 loads as day 1; bad night state is refused', () => {
  const world = createWorld('everwake', 40);
  const game = createGame(world);
  const good = JSON.parse(JSON.stringify(serializeGame(game)));
  const v2 = JSON.parse(JSON.stringify(good));
  v2.version = 2;
  for (const k of ['nights', 'threat', 'hungry']) delete v2.expedition[k];
  v2.deck.version = 2;
  delete v2.deck.today;
  const old = restoreGame(v2, opts(world));
  assert.ok(old.ok, old.error);
  assert.deepEqual([old.game.expedition.nights, old.game.expedition.threat, old.game.expedition.hungry], [0, 0, false]);
  assert.deepEqual(old.game.deck.today(), { drawn: HAND_SIZE, played: 0 });

  const cases = [
    [(d) => { d.expedition.nights = -1; }, /nights and threat/],
    [(d) => { d.expedition.threat = 1.5; }, /nights and threat/],
    [(d) => { d.expedition.hungry = 'no'; }, /hungry/],
    [(d) => { d.expedition.nights = 2; }, /another day of the expedition/],
    [(d) => { d.progress.history = [{ cause: 'boredom' }]; }, /./],
  ];
  for (const [mutate, re] of cases) {
    const d = JSON.parse(JSON.stringify(good));
    mutate(d);
    const r = restoreGame(d, opts(world));
    assert.equal(r.ok, false);
    assert.match(r.error, re);
  }
});

test("deck today's counts survive a round trip and reset with a new day", () => {
  const deck = createDeck({ seedNumber: 7, expedition: 1, cards: { walk: 6, weary: 2 } });
  deck.drawHand(1);
  const playable = deck.hand().filter((id) => id !== 'weary').length;
  deck.play(deck.hand().indexOf('walk'));
  assert.deepEqual(deck.today(), { drawn: playable, played: 1 });
  const r = restoreDeck(JSON.parse(JSON.stringify(deck.serialize())), 7);
  assert.ok(r.ok, r.error);
  assert.deepEqual(r.deck.today(), deck.today());
  assert.equal(deck.clearPool(), 6);
  assert.equal(deck.pool(), 0);
  deck.discardHand();
  deck.drawHand(2);
  assert.equal(deck.today().played, 0);
});
