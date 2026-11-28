/**
 * Stamina costs: what actions cost from daily stamina, refusals,
 * travel stopping when out of stamina, and route planning by stamina.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hex, hexDistance } from '../src/world/hex.js';
import { SIGHT_RADIUS } from '../src/world/mapMemory.js';
import { createTurnSystem } from '../src/core/game.js';
import { createCombatReactions } from '../src/systems/battleFlow.js';
import {
  staminaCost, stepStamina, planningCost, checkStamina,
} from '../src/systems/stride.js';
import { summarize } from '../src/systems/expedition.js';
import { planRoute } from '../src/systems/movement.js';
import { createTravel } from '../src/systems/travel.js';
import { pathCost } from '../src/world/pathfinding.js';
import { serializeGame } from '../src/systems/persistence.js';
import { ACTION_COSTS, BASE_STAMINA } from '../src/data/deckTuning.js';
import { asciiGame, dijkstraCost } from './helpers/asciiMap.js';
import * as ST from '../src/ui/strideText.js';

const MAP = [
  '. . . . . . . . . . . .',
  '. . . . . . . . . . . .',
  'S . . d ^ % ~ . . . . .',
  '. . . . . . . . . . . .',
  '. . . . . . . . . . . .',
];

function setup(rows = MAP, stride = 0) {
  const s = asciiGame(rows, null, { stride });
  return { ...s, turns: createTurnSystem({ reactions: createCombatReactions() }) };
}
const stepCost = (game, to) => staminaCost(game, { type: 'move', to });
const walk = (game, h) => { game.memory.observe(h, 1); game.memory.markWalked(h); };
const snapshot = (game) => JSON.stringify(serializeGame(game, { savedAt: 'x' }));

function stepEast(turns, game, n) {
  const spent = [];
  for (let i = 0; i < n; i++) {
    const p = game.player.position;
    const r = turns.perform(game, { type: 'move', to: hex(p.q + 1, p.r) });
    assert.ok(r.ok, `step ${i + 1}: ${r.reason}`);
    assert.equal(r.cost, 1, 'one turn per step');
    spent.push(r.stamina);
  }
  return spent;
}

// ---------------------------------------------------------------- what things cost

test('new ground costs terrain × 2, walked ground × 1: grass 2 and 1, dense forest 6 and 3', () => {
  const { game } = setup();
  const grass = hex(2, 2);
  const dense = hex(3, 2);
  assert.equal(stepCost(game, grass), 2);
  assert.equal(stepCost(game, dense), 6);
  assert.equal(stepCost(game, hex(4, 2)), 4, 'hills');
  assert.equal(stepCost(game, hex(5, 2)), 4, 'rocky ground');
  assert.equal(stepCost(game, hex(6, 2)), 6, 'shallow water');
  walk(game, grass);
  walk(game, dense);
  assert.equal(stepCost(game, grass), 1);
  assert.equal(stepCost(game, dense), 3);
  assert.equal(stepStamina({ world: game.world, isWalked: () => false }, hex(99, 99)), Infinity, 'off the map');
});

test('gather and interact cost 3; eating, equipping, battle turns, waiting and camp cost nothing', () => {
  const { game } = setup();
  game.player.position = hex(3, 0);
  for (const type of ['gather', 'interact']) assert.equal(staminaCost(game, { type, at: hex(4, 0) }), ACTION_COSTS[type]);
  assert.equal(ACTION_COSTS.gather, 3);
  assert.equal(ACTION_COSTS.interact, 3);
  for (const type of ['use', 'equip', 'unequip', 'battlePlay', 'battleBasic', 'return', 'wait', 'camp']) {
    assert.equal(staminaCost(game, { type, at: hex(4, 0), item: 'rations', slot: 'weapon' }), 0, type);
  }
});

test('the sanctuary costs nothing: steps onto it, and gathering or searching from it', () => {
  const { game, world, turns, marks } = setup();
  world.setNode(hex(1, 1), 'deadfall', 3);
  world.setPoi(hex(1, 2), 'camp', 2);
  game.memory.observe(marks.S, SIGHT_RADIUS);
  assert.equal(game.expedition.stamina, 0);
  assert.equal(stepCost(game, marks.S), 0);
  assert.equal(stepCost(game, hex(1, 2)), 0, 'the ward: the sanctuary and its neighbours');
  assert.equal(stepCost(game, hex(2, 2)), 2, 'the first hex beyond the ward');
  const g = turns.perform(game, { type: 'gather', at: hex(1, 1) });
  assert.ok(g.ok, g.reason);
  assert.equal(g.stamina, 0);
  const i = turns.perform(game, { type: 'interact', at: hex(1, 2) });
  assert.ok(i.ok, i.reason);
  assert.equal(i.stamina, 0);
  const m = turns.perform(game, { type: 'move', to: hex(1, 2) });
  assert.ok(m.ok && m.stamina === 0, 'a step within the ward is free');
  assert.equal(game.clock.turn, 3, 'each is still one turn');
  assert.equal(game.expedition.tally.stamina, 0);
});

test('an action stamina cannot cover is refused and nothing changes', () => {
  const { game, turns } = setup();
  game.player.position = hex(1, 2);
  game.memory.observe(game.player.position, SIGHT_RADIUS);
  const before = snapshot(game);
  const r = turns.perform(game, { type: 'move', to: hex(2, 2) });
  assert.deepEqual([r.ok, r.reason, r.cost, r.stamina], [false, 'noStamina', 2, 0]);
  assert.equal(snapshot(game), before, 'no turn, no stamina, no log, no move');
  game.expedition.stamina = 1;
  const one = snapshot(game);
  assert.deepEqual([turns.perform(game, { type: 'move', to: hex(2, 2) }).reason, game.expedition.stamina], ['noStamina', 1]);
  assert.equal(snapshot(game), one, 'short stamina is not spent');
  assert.equal(turns.perform(game, { type: 'move', to: hex(5, 2) }).reason, 'notAdjacent');
  assert.deepEqual(checkStamina(game, { type: 'move', to: hex(2, 2) }), { ok: false, reason: 'noStamina', cost: 2, stamina: 1 });
});

test('stamina is spent as actions are paid, and every move or gather is still exactly one turn', () => {
  const { game, world, turns } = setup(MAP, 6);
  world.setNode(hex(3, 1), 'deadfall', 3);
  assert.deepEqual(stepEast(turns, game, 2), [0, 2]);
  assert.equal(game.expedition.stamina, 4);
  const g = turns.perform(game, { type: 'gather', at: hex(3, 1) });
  assert.deepEqual([g.ok, g.cost, g.stamina, game.expedition.stamina, game.clock.turn], [true, 1, 3, 1, 3]);
  const refused = turns.perform(game, { type: 'gather', at: hex(3, 1) });
  assert.deepEqual([refused.reason, refused.cost, refused.stamina, game.clock.turn], ['noStamina', 3, 1, 3]);
  game.expedition.stamina += 6;
  assert.ok(turns.perform(game, { type: 'gather', at: hex(3, 1) }).ok);
  assert.deepEqual([game.expedition.stamina, game.clock.turn], [4, 4]);
  assert.equal(game.expedition.tally.stamina, 8);
  assert.equal(summarize(game).stamina, 8);
});

test('an expedition starts with BASE_STAMINA and zero fatigue', () => {
  const { game } = setup(MAP, null);
  assert.equal(game.expedition.stamina, BASE_STAMINA);
  assert.equal(game.expedition.dayStamina, BASE_STAMINA);
  assert.equal(game.expedition.fatigue, 0);
});

// ---------------------------------------------------------------- travel and planning

test('travel stops when stamina runs out, and the rest of the route stays to walk', () => {
  const { game, turns } = setup(['S . . . . . . .'], 5);
  game.memory.observe(hex(4, 0), SIGHT_RADIUS);
  const events = [];
  const travel = createTravel({
    step: (to) => turns.perform(game, { type: 'move', to }),
    onEvent: (e) => events.push(e),
    schedule: (fn) => { fn(); return 1; },
    cancel: () => {},
  });
  const route = planRoute(game.world, game.player.position, hex(6, 0), { stepCost: planningCost(game) });
  travel.start(route.path);
  const last = events.at(-1);
  // Ward 0, then 2 + 2: 1 left, and the next step needs 2.
  assert.deepEqual([last.type, last.done, last.total, last.cost, last.stamina], ['outOfStamina', 3, 6, 2, 1]);
  assert.deepEqual(last.at, hex(4, 0));
  assert.deepEqual(game.player.position, hex(3, 0));
  assert.equal(travel.active, false);
  assert.equal(game.clock.turn, 3, 'the refused step took no turn');
  const rest = planRoute(game.world, game.player.position, hex(6, 0), { stepCost: planningCost(game) });
  assert.deepEqual(rest.path, route.path.slice(3), 'the rest of the route is unchanged');
  assert.match(ST.describeOutOfStamina('Grassland · q 6, r 0', 3, 6, 2, 1), /^Out of stamina after 3 of 6 steps: the next step needs 2, you have 1 · make camp to continue to Grassland/);
});

test('routes are planned cheapest in stamina: walked ground beats a shorter new way', () => {
  const { game } = setup([
    '. . . . . . . . .',
    '. . . . . . . . .',
    'S . . . . . . . .',
    '. . . . . . . . .',
  ]);
  const from = hex(2, 2);
  const to = hex(7, 2);
  game.memory.observe(hex(4, 2), 10);
  for (let q = 3; q <= 7; q++) walk(game, hex(q, 1));
  const cost = planningCost(game);
  const byTerrain = planRoute(game.world, from, to);
  const byStamina = planRoute(game.world, from, to, { stepCost: cost });
  assert.equal(byStamina.status, 'ok');
  assert.equal(byStamina.cost, dijkstraCost(from, to, cost, game.world.cells()), 'optimal in stamina');
  assert.ok(byStamina.cost < pathCost([from, ...byTerrain.path], cost), `${byStamina.cost} beats the straight way`);
  assert.ok(byStamina.path.some((h) => h.r === 1), 'it takes the track');
});

test('planning costs are what pathfinding accepts: finite and ≥ 1 where you can walk, 1 on the sanctuary', () => {
  const { game, world } = setup([
    'S . d ^ % ~ M W',
    '. . . . . . . .',
  ]);
  const cost = planningCost(game);
  for (const h of world.cells()) {
    const c = cost(h);
    if (world.isWalkable(h)) assert.ok(Number.isFinite(c) && c >= 1, `${h.q},${h.r}: ${c}`);
    else assert.equal(c, Infinity);
    if (world.isWalkable(h) && hexDistance(h, world.sanctuary) < 2) assert.equal(c, 1, 'free ground plans as 1');
  }
});

// ---------------------------------------------------------------- text

test('stamina text: meter, fatigue, route cost and refusals', () => {
  assert.equal(ST.describeStamina(24, 28), 'Stamina 24/28');
  assert.equal(ST.describeStaminaLabel(24, 28), '24 of 28 stamina left today');
  assert.equal(ST.describeFatigue(0), '');
  assert.equal(ST.describeFatigue(4), 'Fatigue −4');
  assert.equal(ST.describeNoStamina('Forest · q 3, r −2', 4, 1), 'Forest · q 3, r −2 · needs 4 stamina, you have 1 · make camp');
});
