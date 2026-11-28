/**
 * Route Wake estimates, the Home estimate, and the Wake bar's text (W06).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hex } from '../src/world/hex.js';
import { createTurnSystem } from '../src/core/game.js';
import { createCombatReactions } from '../src/systems/battleFlow.js';
import { routeEstimate, homeEstimate, planningCost, stepEighths, EIGHTHS } from '../src/systems/wake.js';
import { planRoute } from '../src/systems/movement.js';
import { asciiGame } from './helpers/asciiMap.js';
import * as WT from '../src/ui/wakeText.js';

function setup(rows) {
  const s = asciiGame(rows, null);
  s.game.memory.observe(hex(4, 1), 12);
  return { ...s, turns: createTurnSystem({ reactions: createCombatReactions() }) };
}
const walk = (game, h) => game.memory.markWalked(h);
const path = (from, to, r) => Array.from({ length: to - from + 1 }, (_, i) => hex(from + i, r));
function walkPath(turns, game, p) {
  for (const to of p) {
    const r = turns.perform(game, { type: 'move', to });
    assert.ok(r.ok, `step to ${to.q},${to.r}: ${r.reason}`);
  }
}

const BOARD = [
  '. . . . . . . . . .',
  'S . . f d ^ ^ . . .',
  '. . . . . . . . . .',
];

test('route Wake on new ground, known ground and a mixed route matches what walking it adds', () => {
  // Eighths per step: 2 per move-cost on new ground, 1 on walked ground, none in the ward (q 1).
  for (const [name, walkedQs, eighths] of [
    ['new ground', [], 0 + 2 + 4 + 6 + 4 + 4 + 2],
    ['known ground', [2, 3, 4, 5, 6, 7], 0 + 1 + 2 + 3 + 2 + 2 + 1],
    ['mixed', [3, 5], 0 + 2 + 2 + 6 + 2 + 4 + 2],
  ]) {
    const { game, turns } = setup(BOARD);
    for (const q of walkedQs) walk(game, hex(q, 1));
    const p = path(1, 7, 1);
    const est = routeEstimate(game, p);
    assert.equal(est.wake, Math.floor(eighths / EIGHTHS), `${name}: ${est.wake}`);
    assert.equal(est.health, 0);
    assert.equal(est.deadly, false);
    walkPath(turns, game, p);
    assert.equal(game.expedition.wake, est.wake, `${name}: walking it adds the same`);
    assert.equal(game.expedition.wakeCarry, eighths % EIGHTHS, `${name}: the rest is carried`);
  }
});

test('route readout text', () => {
  const { game } = setup(BOARD);
  const est = routeEstimate(game, path(1, 7, 1)); // 22 eighths on new ground
  assert.deepEqual(est, { wake: 2, wakeAfter: 2, health: 0, healthAfter: game.player.health, deadly: false });
  assert.equal(WT.describeRouteWake(est), '+2 Wake (to 2)');
  assert.equal(WT.describeRouteWake({ wake: 0, wakeAfter: 0, health: 0 }), 'no Wake');
  assert.equal(WT.describeRouteWake({ wake: 3, wakeAfter: 104, health: 5, deadly: false }), '+3 Wake (to 104) · −5 health');
  assert.equal(WT.describeRouteWake({ wake: 3, wakeAfter: 134, health: 30, deadly: true }), '+3 Wake (to 134) · −30 health, more than you have');
});

test('an impassable step makes the route unpayable', () => {
  const { game } = setup(['S . M .']);
  assert.equal(stepEighths({ world: game.world, isWalked: () => false }, hex(2, 0)), Infinity);
  assert.equal(routeEstimate(game, [hex(1, 0), hex(2, 0)]).wake, Infinity);
});

test('the Home estimate: on sanctuary ground, then the least Wake home, updated after every step', () => {
  const { game, turns } = setup(BOARD);
  assert.deepEqual(homeEstimate(game), { status: 'home' });
  assert.equal(WT.describeHome(homeEstimate(game)), 'Home: you are on sanctuary ground');
  const seen = [];
  for (const to of path(1, 5, 1)) {
    turns.perform(game, { type: 'move', to });
    const h = homeEstimate(game);
    seen.push(h.status === 'ok' ? h.wake : h.status);
  }
  // Walking back over walked ground adds 1 eighth per move-cost to what is carried already.
  assert.equal(seen[0], 'home');
  assert.ok(seen.slice(1).every((w) => Number.isInteger(w) && w >= 0), String(seen));
  assert.equal(WT.describeHome({ status: 'ok', wake: 0, health: 0 }), 'Home: free from here');
  const h = homeEstimate(game);
  const back = planRoute(game.world, game.player.position, game.world.sanctuary, { knows: game.memory.isKnown, stepCost: planningCost(game) });
  assert.equal(h.steps, back.path.length);
  assert.equal(h.wake, routeEstimate(game, back.path).wake);
  assert.equal(WT.describeHome({ status: 'ok', wake: 2, health: 0 }), 'Home +2 Wake');
  assert.equal(WT.describeHome({ status: 'ok', wake: 6, health: 9, deadly: false }), 'Home +6 Wake · −9 health');
});

test('the Home estimate counts walked ground as cheaper and says when there is no known route', () => {
  const { game } = setup([
    'S . . . . . . . . . . . . . . . . . . .',
    '. . . . . . . . . . . . . . . . . . . .',
  ]);
  game.memory.observe(hex(10, 0), 12);
  game.player.position = hex(18, 0);
  const fresh = homeEstimate(game).wake;
  for (let q = 2; q <= 18; q++) walk(game, hex(q, 0));
  assert.ok(homeEstimate(game).wake < fresh, `${homeEstimate(game).wake} < ${fresh}`);
  const island = setup(['S . . W . .']).game;
  island.player.position = hex(5, 0);
  assert.deepEqual(homeEstimate(island), { status: 'noRoute' });
  assert.equal(WT.describeHome(homeEstimate(island)), 'Home: no known route');
});

test('past Breaking the route home costs health, and the estimate matches what walking it costs', () => {
  const { game, turns } = setup(BOARD);
  const p = path(1, 7, 1);
  game.expedition.wake = 120; // 3 health per 4 move-cost
  game.expedition.tally.peakWake = 120;
  game.player.health = game.player.maxHealth = 40;
  const est = routeEstimate(game, p);
  // Move-cost outside the ward: 1 + 2 + 3 + 2 + 2 + 1 = 11 → 33 owed → 8 health, 1 carried.
  assert.equal(est.health, 8);
  assert.equal(est.healthAfter, 32);
  walkPath(turns, game, p);
  assert.equal(game.player.health, 32);
  assert.equal(game.expedition.hurtCarry, 1);
  assert.equal(WT.describeHome(homeEstimate(game)).startsWith('Home +'), true);
  assert.ok(homeEstimate(game).health > 0, 'the way back costs health too');
});
