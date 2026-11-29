import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hex } from '../src/world/hex.js';
import { EVENTS } from '../src/data/events.js';
import { TRAVEL_EVENTS } from '../src/data/events/travel.js';
import { eventCandidates } from '../src/systems/events.js';
import { APPLIED_EFFECTS, unappliedEffects, openTravelScene, sceneEvent, scenePick } from '../src/systems/sites.js';
import { stepUnits, travelChance, rollTravelEvent, LEG_UNITS } from '../src/systems/travelEvents.js';
import { createTurnSystem } from '../src/core/game.js';
import { createCombatReactions } from '../src/systems/battleFlow.js';
import { createTravel } from '../src/systems/travel.js';
import { restoreGame, serializeGame } from '../src/systems/persistence.js';
import { nextLegTowards } from '../src/ui/moveIntent.js';
import { describeEvent } from '../src/ui/clockText.js';
import { createGame } from '../src/core/game.js';
import { createWorld } from '../src/world/world.js';
import { asciiGame } from './helpers/asciiMap.js';

// A long field; the sanctuary at the west end. Its ward is the sanctuary and its neighbours.
const FIELD = Array.from({ length: 4 }, (_, r) => (r === 1 ? 'S' : '.') + ' .'.repeat(39));

function setup() {
  const { game, world } = asciiGame(FIELD, hex(0, 1));
  game.memory.reveal(hex(20, 1), 40);
  return { game, world, turns: createTurnSystem({ reactions: createCombatReactions() }) };
}

/** Walk back and forth along row 1 (q 3..38) until a scene opens, at most `max` steps. */
function walkUntilScene(turns, game, max = 600) {
  let dir = 1;
  for (let i = 0; i < max; i++) {
    const { q, r } = game.player.position;
    if (q + dir > 38 || q + dir < 3) dir = -dir;
    const result = turns.perform(game, { type: 'move', to: hex(q + dir, r) });
    assert.equal(result.ok, true, result.reason);
    if (game.scene) return result;
  }
  return null;
}

test('the starter travel events are travel-only, playable now, and turn darker from Stirring', () => {
  assert.ok(TRAVEL_EVENTS.length >= 6);
  for (const d of TRAVEL_EVENTS) {
    assert.deepEqual(d.sites, ['travel'], d.id);
    assert.deepEqual(unappliedEffects(d), [], `${d.id} uses only effects the game applies (${APPLIED_EFFECTS.join(', ')})`);
    assert.ok(!d.unique, d.id);
  }
  for (const tier of ['inner', 'mid', 'deep']) {
    const quiet = eventCandidates(EVENTS, { site: 'travel', tier, wake: 0 });
    const stirring = eventCandidates(EVENTS, { site: 'travel', tier, wake: 25 });
    assert.ok(quiet.length >= 3, tier);
    assert.ok(stirring.some((d) => d.minWake === 25), `${tier}: hazards join from Stirring`);
    assert.ok(!quiet.some((d) => d.minWake), `${tier}: none in the Quiet`);
  }
  assert.ok(eventCandidates(EVENTS, { site: 'ruins', tier: 'inner' }).every((d) => !d.sites.includes('travel')), 'sites never draw travel events');
});

test('W08: the travel pool is full, and at Breaking it is hostile: no gifts, only costs to choose between', () => {
  assert.ok(TRAVEL_EVENTS.length >= 15, `${TRAVEL_EVENTS.length} travel events`);
  for (const tier of ['inner', 'mid', 'deep']) {
    const breaking = eventCandidates(EVENTS, { site: 'travel', tier, wake: 100 });
    assert.ok(breaking.some((d) => d.minWake === 100), `${tier}: hostile events join at Breaking`);
    assert.ok(!breaking.some((d) => d.maxWake !== undefined && d.maxWake < 100), `${tier}: the gentlest are gone by Breaking`);
  }
  for (const d of TRAVEL_EVENTS.filter((e) => e.minWake === 100)) {
    for (const o of d.options) {
      const gives = o.outcomes.some((out) => out.effects.some((e) => e.reward || e.heal || (e.items && Object.values(e.items).some((n) => n > 0))));
      assert.ok(!gives, `${d.id}: ${o.label} gives nothing away`);
    }
  }
});

test('checks come every 6 move-cost of new ground and every 12 of walked ground, none in the ward; the chance rises with the Wake', () => {
  const { game, world } = setup();
  const ctx = { world, isWalked: game.memory.isWalked };
  assert.equal(stepUnits(ctx, hex(10, 1)), LEG_UNITS / 6, 'grassland, new ground');
  game.memory.markWalked(hex(10, 1));
  assert.equal(stepUnits(ctx, hex(10, 1)), LEG_UNITS / 12, 'grassland, walked');
  assert.equal(stepUnits(ctx, hex(1, 1)), 0, 'sanctuary ground');
  assert.deepEqual([0, 3, 4, 25, 100, 1000].map(travelChance), [15, 15, 16, 21, 40, 100]);
});

test('walking makes checks; a hit opens a travel event where you stand, adds no Wake and stops travel', () => {
  const { game, turns } = setup();
  game.player.position = hex(3, 1);
  const r = walkUntilScene(turns, game);
  assert.ok(r, 'a travel event happened within the walk');
  const x = game.expedition;
  assert.ok(x.travelChecks >= 1);
  assert.equal(game.scene.travel, true);
  assert.deepEqual(game.scene.at, game.player.position, 'where you stand');
  assert.ok(EVENTS.byId[game.scene.id].sites.includes('travel'));
  assert.deepEqual(x.travelMet, [game.scene.id]);
  assert.deepEqual(r.interrupt, { reason: 'travelEvent' });
  const told = r.events.find((e) => e.type === 'travelEvent');
  assert.equal(told.event, game.scene.id);
  assert.match(describeEvent(told), /^On the way: /);
  assert.ok(!r.events.some((e) => e.type === 'wake'), 'opening it is not a site search');
  // Only its options are taken now.
  const { q } = game.player.position;
  assert.equal(turns.perform(game, { type: 'move', to: hex(q + 1, 1) }).reason, 'inScene');
  assert.ok(sceneEvent(game));
});

test('the same world and walk meet the same travel events', () => {
  const runs = [0, 1].map(() => {
    const { game, turns } = setup();
    game.player.position = hex(3, 1);
    walkUntilScene(turns, game);
    return [game.clock.turn, game.scene?.id, game.scene?.key];
  });
  assert.deepEqual(runs[0], runs[1]);
});

test('a travel scene plays like a site’s: its options apply, a pick waits, and no site is spent', () => {
  const { game, turns } = setup();
  game.player.position = hex(12, 2);
  game.expedition.wake = 10;
  openTravelScene(game, 'travelCairn', 1234);
  const r = turns.perform(game, { type: 'eventChoose', option: 0 });
  assert.equal(r.ok, true, r.reason);
  const head = r.events[0];
  assert.equal(head.type, 'eventResolved');
  assert.equal(head.poi, 'travel');
  assert.equal(head.name, 'The cairn');
  assert.equal(game.expedition.wake, 12, 'taking it apart is noisy');
  const pick = scenePick(game);
  assert.equal(pick.pool, 'cache');
  assert.ok(pick.choices.length >= 1);
  assert.equal(turns.perform(game, { type: 'eventPick', choice: 0 }).ok, true);
  assert.equal(game.scene, null);
  assert.equal(game.changes.siteEvents().length, 0, 'no site recorded');
});

test('events met this expedition are not met again while others fit', () => {
  const { game } = setup();
  game.player.position = hex(12, 2);
  game.expedition.wake = 400; // every check hits
  const seen = [];
  const fits = eventCandidates(EVENTS, { site: 'travel', tier: 'inner', wake: 400 }).length;
  for (let i = 0; i < fits; i++) {
    const met = rollTravelEvent(game);
    assert.ok(met);
    game.expedition.travelMet.push(met.id);
    seen.push(met.id);
  }
  assert.equal(new Set(seen).size, fits, 'each fitting event once before any repeats');
});

test('crossing into a band stops travel, and a check never lands in the ward', () => {
  const { game, turns } = setup();
  game.player.position = hex(10, 1);
  Object.assign(game.expedition, { wake: 24, wakeCarry: 39 });
  const r = turns.perform(game, { type: 'move', to: hex(11, 1) });
  assert.equal(game.expedition.wake, 25);
  assert.equal(r.interrupt?.reason, game.scene ? 'travelEvent' : 'wakeBand');

  const home = setup();
  home.game.player.position = hex(2, 1);
  home.game.expedition.travelCarry = LEG_UNITS - 1;
  home.turns.perform(home.game, { type: 'move', to: hex(1, 1) });
  assert.equal(home.game.expedition.travelCarry, LEG_UNITS - 1, 'sanctuary ground adds nothing');
});

test('a travel scene under way survives a reload; a malformed one is refused', () => {
  const world = createWorld('everwake', 40);
  const opts = { radius: 40, makeWorld: () => world };
  const game = createGame(world);
  game.expedition.travelMet.push('travelCairn');
  openTravelScene(game, 'travelCairn', 99);
  const saved = JSON.parse(JSON.stringify(serializeGame(game, { savedAt: 'x' })));
  const back = restoreGame(saved, opts);
  assert.equal(back.ok, true, back.error);
  assert.deepEqual(back.game.scene, game.scene);
  assert.deepEqual(back.game.expedition.travelMet, ['travelCairn']);
  const bad = JSON.parse(JSON.stringify(saved));
  bad.scene.id = 'ruinsSentry';
  assert.equal(restoreGame(bad, opts).ok, false, 'a site event cannot happen on the road');
  const worse = JSON.parse(JSON.stringify(saved));
  worse.expedition.travelCarry = LEG_UNITS;
  assert.equal(restoreGame(worse, opts).ok, false);
});

// ---------------------------------------------------------------- auto-walk (W07)

test('a walk towards a sighted site goes on in legs until it is in reach', () => {
  const { game, world } = setup();
  const site = hex(30, 1);
  const known = (h) => h.q <= 20;
  const state = { position: hex(5, 1), knows: known, stepCost: null };
  const first = nextLegTowards(world, state, site);
  assert.equal(first.towards, true);
  assert.deepEqual(first.target, site);
  assert.deepEqual(first.destination, hex(20, 1), 'to the edge of the map nearest it');
  const second = nextLegTowards(world, { ...state, position: hex(20, 1), knows: () => true }, site);
  assert.equal(second.path.length, 9, 'once mapped, to a hex beside it');
  assert.equal(nextLegTowards(world, { ...state, position: hex(29, 1), knows: () => true }, site), null, 'in reach: the walk ends');
  assert.equal(nextLegTowards(world, { ...state, position: hex(20, 1), knows: known }, site), null, 'no mapped ground nearer');
  void game;
});

test('travel walks the next leg it is given, and halts before a guarded step', () => {
  const steps = [];
  const seen = [];
  const queue = [];
  let legs = [[hex(3, 0), hex(4, 0)], []];
  const travel = createTravel({
    step: (to) => { steps.push(to); return { ok: true }; },
    onEvent: (e) => seen.push(e),
    next: () => legs.shift() ?? null,
    guard: (to) => (to.q === 4 && to.r === 1 ? 'deadly' : null),
    schedule: (fn) => { queue.push(fn); return queue.length; },
    cancel: () => {},
  });
  travel.start([hex(1, 0), hex(2, 0)]);
  while (queue.length) queue.shift()();
  assert.deepEqual(steps.map((h) => h.q), [1, 2, 3, 4]);
  assert.deepEqual(seen.map((e) => e.type), ['step', 'leg', 'step', 'arrived']);

  steps.length = 0;
  seen.length = 0;
  legs = [];
  travel.start([hex(3, 1), hex(4, 1), hex(5, 1)]);
  while (queue.length) queue.shift()();
  assert.deepEqual(steps.map((h) => h.q), [3], 'the guarded step is not taken');
  assert.equal(seen.at(-1).type, 'halted');
  assert.equal(seen.at(-1).reason, 'deadly');
  assert.equal(travel.active, false);
});
