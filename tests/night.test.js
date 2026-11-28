/**
 * Nightfall, camp, fatigue, the nightly tick, the day clock and their saves.
 */
import { test } from 'node:test';
import { saveGame } from './helpers/stamina.js';
import assert from 'node:assert/strict';
import { hex } from '../src/world/hex.js';
import { createWorld } from '../src/world/world.js';
import { createGame, createTurnSystem, setOut } from '../src/core/game.js';
import { createCombatReactions } from '../src/systems/battleFlow.js';
import { addItem, countOf, removeItem } from '../src/systems/inventory.js';
import { SIGHT_RADIUS } from '../src/world/mapMemory.js';
import { dayClock } from '../src/core/clock.js';
import { BASE_STAMINA, MIN_DAY_STAMINA, NIGHT } from '../src/data/expeditionTuning.js';
import {
  checkNightfall, cheapestAction, campSite, campPreview, dayClockOf, foodCount, dawnStamina, CAMP_RISK,
} from '../src/systems/night.js';
import { restoreGame, SAVE_VERSION } from '../src/systems/persistence.js';
import { lastReport } from '../src/systems/expedition.js';
import * as CT from '../src/ui/campText.js';
import * as K from '../src/ui/clockText.js';
import { reportRows, reportSummary } from '../src/ui/expeditionText.js';
import { asciiGame } from './helpers/asciiMap.js';

const MAP = [
  'S . . . . . .',
  '. . . . . f .',
  '. . . . ^ . .',
  '. . . . . . .',
];
const OUT = hex(4, 1);
/** A world seed whose ambush rolls miss on nights 1-4 of expedition 1 at any camp site. */
const QUIET_SEED = 2;

function setup(stamina = BASE_STAMINA) {
  const { game, world } = asciiGame(MAP, null, { stride: stamina });
  game.world.seedNumber = QUIET_SEED; // no ambush on nights 1-4 (ambushes have their own tests)
  game.player.position = OUT;
  game.memory.observe(OUT, SIGHT_RADIUS);
  game.memory.markWalked(OUT);
  return { game, world, turns: createTurnSystem({ reactions: createCombatReactions() }) };
}
const food = (game) => foodCount(game.player.inventory);

// ---------------------------------------------------------------- nightfall

test('night falls exactly when stamina cannot pay for the cheapest action', () => {
  const { game } = setup(4);
  assert.equal(cheapestAction(game), 2, 'new grass: 1 × 2');
  assert.deepEqual(checkNightfall(game), { night: false, cheapest: 2, stamina: 4 });
  game.expedition.stamina = 2;
  assert.deepEqual(checkNightfall(game), { night: false, cheapest: 2, stamina: 2 });
  game.expedition.stamina = 1;
  assert.deepEqual(checkNightfall(game), { night: true, cheapest: 2, stamina: 1 });
  // Walked ground is cheaper: a walked neighbour makes a step affordable again.
  game.memory.markWalked(hex(3, 1));
  assert.equal(checkNightfall(game).night, false);
  game.expedition.stamina = 0;
  assert.equal(checkNightfall(game).night, true);
});

test('a Gather or Interact in reach counts as an action for cheapestAction', () => {
  const { game, world } = setup(3);
  world.setNode(hex(5, 1), 'deadfall', 2);
  game.memory.observe(OUT, SIGHT_RADIUS);
  assert.equal(cheapestAction(game), 2, 'step is still 2, gather is 3');
  game.expedition.stamina = 1;
  assert.equal(checkNightfall(game).night, true);
});

test('on sanctuary ground night never forces itself; nor between expeditions', () => {
  const { game } = setup(0);
  game.player.position = hex(1, 0);
  assert.equal(checkNightfall(game).night, false);
  game.player.position = OUT;
  game.expedition.status = 'ended';
  assert.equal(checkNightfall(game).night, false);
});

test('at nightfall waiting is refused; camping is the way on', () => {
  const { game, turns } = setup(0);
  const before = JSON.stringify(saveGame(game, { savedAt: 'x' }));
  const w = turns.perform(game, { type: 'wait' });
  assert.deepEqual([w.ok, w.reason], [false, 'nightfall']);
  assert.equal(JSON.stringify(saveGame(game, { savedAt: 'x' })), before, 'nothing changed');
  assert.equal(CT.describeWaitRefused('nightfall'), 'Night has fallen: make camp to see the dawn');
  assert.equal(turns.perform(game, { type: 'camp' }).ok, true);
});

// ---------------------------------------------------------------- the day clock

test('the day clock: day from nights, part from stamina spent', () => {
  assert.deepEqual(dayClock({ nights: 0, stamina: 28, dayStamina: 28, nightfall: false }), { day: 1, part: 'morning', partIndex: 0 });
  assert.equal(dayClock({ nights: 0, stamina: 20, dayStamina: 28, nightfall: false }).part, 'morning');
  assert.equal(dayClock({ nights: 0, stamina: 18, dayStamina: 28, nightfall: false }).part, 'afternoon');
  assert.equal(dayClock({ nights: 2, stamina: 8, dayStamina: 20, nightfall: false }).part, 'afternoon', "12 of 20 spent: under two thirds");
  assert.equal(dayClock({ nights: 2, stamina: 6, dayStamina: 20, nightfall: false }).part, 'evening');
  assert.deepEqual(dayClock({ nights: 3, stamina: 1, dayStamina: 20, nightfall: true }), { day: 4, part: 'night', partIndex: 3 });
});

test('the pipeline announces night falling and the dawn; turns stay the internal step', () => {
  const { game, turns } = setup(2);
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

test('camping early works: one turn, no stamina, unspent stamina gives way to a fatigued new day', () => {
  const { game, turns } = setup(10);
  const r = turns.perform(game, { type: 'camp' });
  assert.equal(r.ok, true);
  assert.deepEqual([r.cost, r.stamina, game.clock.turn], [1, 0, 1]);
  assert.deepEqual(r.events.map((e) => e.type), ['camped', 'supper', 'fatigue', 'threat', 'ambush', 'dawn']);
  assert.deepEqual(r.events[4], { type: 'ambush', night: 1, chance: 0.25, hit: false });
  const dawn = r.events.at(-1);
  const wantStamina = BASE_STAMINA - NIGHT.fatiguePerNight;
  assert.deepEqual([dawn.day, dawn.night, dawn.stamina, dawn.lost], [2, 1, wantStamina, 10]);
  assert.deepEqual([game.expedition.stamina, game.expedition.dayStamina, game.expedition.fatigue], [wantStamina, wantStamina, NIGHT.fatiguePerNight]);
  assert.deepEqual([game.expedition.nights, game.expedition.threat], [1, 1]);
  assert.equal(r.events[0].site, 'open');
});

test('supper eats food before rations; fatigue accumulates each night', () => {
  const { game, turns } = setup();
  addItem(game.player.inventory, 'food', 1);
  assert.deepEqual([countOf(game.player.inventory, 'food'), countOf(game.player.inventory, 'rations')], [1, 2]);
  let r = turns.perform(game, { type: 'camp' });
  assert.deepEqual(r.events[1].eaten, { food: 1 });
  assert.equal(r.events[2].total, NIGHT.fatiguePerNight);
  r = turns.perform(game, { type: 'camp' });
  assert.deepEqual(r.events[1].eaten, { rations: 1 });
  assert.deepEqual([game.expedition.fatigue, countOf(game.player.inventory, 'rations')], [2 * NIGHT.fatiguePerNight, 1]);
  assert.equal(
    CT.describeDawnReport(r.events),
    `Night 2 · you make camp · Supper: 1 ration (1 food left) · Fatigue grows (${2 * NIGHT.fatiguePerNight}) · Threat 2: more beasts now roam beyond your sight · Day 3 dawns: ${BASE_STAMINA - 2 * NIGHT.fatiguePerNight} stamina · ${BASE_STAMINA - NIGHT.fatiguePerNight} stamina lost`,
  );
});

test('hunger costs health and stamina at the next dawn, and passes when you eat again', () => {
  const { game, turns } = setup();
  removeItem(game.player.inventory, 'rations', 2);
  const health = game.player.health;
  const r = turns.perform(game, { type: 'camp' });
  const supper = r.events.find((e) => e.type === 'supper');
  assert.deepEqual([supper.hungry, supper.damage, game.player.health], [true, NIGHT.hungerDamage, health - NIGHT.hungerDamage]);
  assert.equal(game.expedition.hungry, true);
  const expectedHungry = dawnStamina(NIGHT.fatiguePerNight, true, false);
  assert.equal(game.expedition.stamina, expectedHungry);
  assert.equal(r.events.find((e) => e.type === 'dawn').hungry, true);
  addItem(game.player.inventory, 'food', 1);
  turns.perform(game, { type: 'camp' });
  assert.equal(game.expedition.hungry, false);
  assert.equal(game.expedition.stamina, dawnStamina(2 * NIGHT.fatiguePerNight, false, false));
});

test('dawn stamina never drops below MIN_DAY_STAMINA', () => {
  assert.equal(dawnStamina(100, true, false), MIN_DAY_STAMINA);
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

test('Rest costs 2 food besides supper and clears tonight\'s fatigue', () => {
  const { game, turns } = setup();
  turns.perform(game, { type: 'camp' });
  turns.perform(game, { type: 'camp' });
  assert.equal(game.expedition.fatigue, 2 * NIGHT.fatiguePerNight);
  assert.equal(food(game), 0);
  const before = JSON.stringify(saveGame(game, { savedAt: 'x' }));
  addItem(game.player.inventory, 'food', 2);
  let r = turns.perform(game, { type: 'camp', rest: true });
  assert.deepEqual([r.ok, r.reason], [false, 'noFood'], 'supper and 2 more are needed');
  assert.equal(campPreview(game).rest.ok, false);
  addItem(game.player.inventory, 'food', 1);
  assert.equal(campPreview(game).rest.ok, true);
  r = turns.perform(game, { type: 'camp', rest: true });
  assert.equal(r.ok, true);
  assert.deepEqual(r.events.map((e) => e.type).filter((t) => t !== 'enemySpawned'), ['camped', 'supper', 'fatigue', 'rested', 'threat', 'ambush', 'dawn']);
  assert.deepEqual([game.expedition.fatigue, food(game), game.expedition.stamina],
    [2 * NIGHT.fatiguePerNight, 0, dawnStamina(2 * NIGHT.fatiguePerNight, false, true)]);
  assert.equal(turns.perform(game, { type: 'camp', rest: 'yes' }).reason, 'badAction');
  assert.notEqual(before, JSON.stringify(saveGame(game, { savedAt: 'x' })));
});

test('returning to the sanctuary clears fatigue, threat and the night count', () => {
  const world = createWorld('everwake', 40);
  const game = createGame(world);
  const turns = createTurnSystem({ reactions: createCombatReactions() });
  for (let i = 0; i < 3; i++) assert.ok(turns.perform(game, { type: 'camp' }).ok);
  assert.deepEqual([game.expedition.nights, game.expedition.threat, game.expedition.fatigue], [3, 3, 3 * NIGHT.fatiguePerNight]);
  const r = turns.perform(game, { type: 'return' });
  assert.equal(r.ok, true);
  assert.equal(lastReport(game).nights, 3);
  assert.equal(reportRows(lastReport(game)).find((x) => x.key === 'time').value, '4 days, 3 nights camped · 4 turns');
  setOut(game);
  assert.deepEqual([game.expedition.nights, game.expedition.threat, game.expedition.hungry, game.expedition.fatigue, game.expedition.stamina],
    [0, 0, false, 0, BASE_STAMINA]);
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
  const { game } = setup(0);
  const v = CT.campView(campPreview(game));
  assert.equal(v.title, 'Night 1 falls');
  assert.deepEqual(v.rows.map((r) => [r.key, r.value]), [
    ['site', 'Open ground'],
    ['supper', 'you eat 1 ration (1 food left after)'],
    ['food', '2 food in your pack'],
    ['fatigue', '4 after tonight (0 if you rest)'],
    ['dawn', '24 stamina (28 if you rest) · unspent stamina is lost'],
    ['threat', '1 after tonight: enemies now notice you from further away'],
    ['ambush', 'normal (25%)'],
  ]);
  assert.deepEqual([v.rest.enabled, v.rest.note], [false, 'Rest needs 2 food besides supper.']);
  removeItem(game.player.inventory, 'rations', 2);
  assert.match(CT.campView(campPreview(game)).rows[1].value, /^nothing to eat: you lose 2 health/);
  assert.deepEqual(CT.nightPrompt().button.text, 'Make camp');
  assert.equal(CT.describeCampRefused('noFood'), 'Not enough food to rest: you need supper and 2 more');
});

// ---------------------------------------------------------------- saves

const opts = (world) => ({ radius: world.radius ?? 40, makeWorld: () => world });

test('a reload mid-day or at camp resumes the same stamina, fatigue, nights and dawns', () => {
  const world = createWorld('everwake', 40);
  const game = createGame(world);
  const turns = createTurnSystem({ reactions: createCombatReactions() });
  turns.perform(game, { type: 'camp' });
  game.expedition.stamina = Math.floor(game.expedition.dayStamina / 2);
  removeItem(game.player.inventory, 'rations', countOf(game.player.inventory, 'rations'));
  const data = JSON.parse(JSON.stringify(saveGame(game)));
  assert.equal(data.version, SAVE_VERSION);
  const r = restoreGame(data, opts(world));
  assert.ok(r.ok, r.error);
  const g2 = r.game;
  assert.deepEqual(dayClockOf(g2), dayClockOf(game));
  assert.deepEqual(dayClockOf(g2), { day: 2, part: 'afternoon', partIndex: 1 });
  const t2 = createTurnSystem({ reactions: createCombatReactions() });
  const a = turns.perform(game, { type: 'camp' });
  const b = t2.perform(g2, { type: 'camp' });
  assert.deepEqual(b.events, a.events);
  assert.deepEqual([g2.expedition.hungry, g2.expedition.nights, g2.expedition.threat, g2.expedition.fatigue],
    [true, 2, 2, 2 * NIGHT.fatiguePerNight]);
});

test('saves: version 5 migrates onto stamina and fatigue; bad stamina state is refused', () => {
  const world = createWorld('everwake', 40);
  const game = createGame(world);
  const good = JSON.parse(JSON.stringify(saveGame(game)));
  const v5 = JSON.parse(JSON.stringify(good));
  v5.version = 5;
  delete v5.expedition.fatigue;
  delete v5.expedition.stamina;
  delete v5.expedition.dayStamina;
  v5.expedition.tally.stride = 10;
  v5.expedition.tally.cards = 2;
  v5.expedition.tally.foundCards = { walk: 1 };
  delete v5.expedition.tally.stamina;
  v5.deck = { version: 3, expedition: 1, day: 1, shuffles: 1, inserts: 0, total: 1, deck: [], hand: ['walk'], discard: [], pool: [['walk', 6]], sight: 0, freeGathers: 0, today: [1, 0] };
  const migrated = restoreGame(v5, opts(world));
  assert.ok(migrated.ok, migrated.error);
  assert.deepEqual([migrated.game.expedition.stamina, migrated.game.expedition.dayStamina, migrated.game.expedition.fatigue, migrated.game.expedition.tally.stamina],
    [6, BASE_STAMINA, 0, 10]);

  const cases = [
    [(d) => { d.expedition.nights = -1; }, /nights and threat/],
    [(d) => { d.expedition.threat = 1.5; }, /nights and threat/],
    [(d) => { d.expedition.hungry = 'no'; }, /hungry/],
    [(d) => { d.expedition.fatigue = -1; }, /fatigue/],
    [(d) => { d.expedition.dayStamina = 0; }, /dayStamina/],
    [(d) => { d.expedition.stamina = -1; }, /stamina/],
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
