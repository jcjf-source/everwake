/**
 * Route stamina estimates, Home estimate, and stamina bar text.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hex } from '../src/world/hex.js';
import { createTurnSystem } from '../src/core/game.js';
import { createCombatReactions } from '../src/systems/battleFlow.js';
import { routeStamina, routeEstimate, homeEstimate, planningCost } from '../src/systems/stamina.js';
import { planRoute } from '../src/systems/movement.js';
import { asciiGame } from './helpers/asciiMap.js';
import * as ST from '../src/ui/staminaText.js';

function setup(rows, stride = 0) {
  const s = asciiGame(rows, null, { stride });
  s.game.memory.observe(hex(4, 1), 12);
  return { ...s, turns: createTurnSystem({ reactions: createCombatReactions() }) };
}
const walk = (game, h) => game.memory.markWalked(h);
const path = (from, to, r) => Array.from({ length: to - from + 1 }, (_, i) => hex(from + i, r));
function walkPath(turns, game, p) {
  return p.map((to) => {
    const r = turns.perform(game, { type: 'move', to });
    assert.ok(r.ok, `step to ${to.q},${to.r}: ${r.reason}`);
    return r.stamina;
  });
}
const sum = (xs) => xs.reduce((a, b) => a + b, 0);

const BOARD = [
  '. . . . . . . . . .',
  'S . . f d ^ ^ . . .',
  '. . . . . . . . . .',
];

test('route stamina on new ground, known ground and a mixed route matches what walking it spends', () => {
  for (const [name, walkedQs, want] of [
    ['new ground', [], 0 + 2 + 4 + 6 + 4 + 4 + 2],
    ['known ground', [2, 3, 4, 5, 6, 7], 0 + 1 + 2 + 3 + 2 + 2 + 1],
    ['mixed', [3, 5], 0 + 2 + 2 + 6 + 2 + 4 + 2],
  ]) {
    const { game, turns } = setup(BOARD, 100);
    for (const q of walkedQs) walk(game, hex(q, 1));
    const p = path(1, 7, 1);
    const est = routeEstimate(game, p);
    assert.equal(est.stamina, want, `${name}: ${est.stamina}`);
    assert.equal(est.shortfall, 0);
    assert.equal(est.covered, true);
    assert.equal(sum(walkPath(turns, game, p)), want, `${name}: walking it spends the same`);
  }
});

test('route shortfall and readout text', () => {
  const { game } = setup(BOARD, 12);
  const est = routeEstimate(game, path(1, 7, 1)); // 22 on new ground
  assert.deepEqual(est, { stamina: 22, available: 12, shortfall: 10, covered: false });
  assert.equal(ST.describeRouteStamina(est), '22 stamina (10 short today · you have 12)');
  assert.equal(ST.describeRouteStamina({ stamina: 9, available: 18, shortfall: 0, covered: true }), '9 stamina (you have 18)');
});

test('an impassable step makes the route unpayable', () => {
  const { game } = setup(['S . M .']);
  assert.equal(routeStamina({ world: game.world, isWalked: () => false }, [hex(1, 0), hex(2, 0)]), Infinity);
});

test('the Home estimate: on sanctuary ground, then the cheapest stamina home, updated after every step', () => {
  const { game, turns } = setup(BOARD, 100);
  assert.deepEqual(homeEstimate(game), { status: 'home' });
  assert.equal(ST.describeHome(homeEstimate(game)), 'Home: you are on sanctuary ground');
  const seen = [];
  for (const to of path(1, 5, 1)) {
    turns.perform(game, { type: 'move', to });
    const h = homeEstimate(game);
    seen.push(h.status === 'ok' ? h.stamina : h.status);
  }
  assert.deepEqual(seen, ['home', 0, 1, 3, 6]);
  assert.equal(ST.describeHome({ status: 'ok', stamina: 0, available: 0, shortfall: 0, covered: true }), 'Home: free from here');
  const h = homeEstimate(game);
  const back = planRoute(game.world, game.player.position, game.world.sanctuary, { knows: game.memory.isKnown, stepCost: planningCost(game) });
  assert.equal(h.steps, back.path.length);
  assert.equal(h.stamina, routeEstimate(game, back.path).stamina);
  assert.equal(ST.describeHome(h), `Home ${h.stamina} stamina`);
  assert.equal(ST.describeHome({ status: 'ok', stamina: 14, available: 10, shortfall: 4, covered: false }), 'Home 14 stamina (4 short today)');
});

test('the Home estimate counts walked ground as cheaper and says when there is no known route', () => {
  const { game } = setup([
    'S . . . . . . . . .',
    '. . . . . . . . . .',
  ]);
  game.player.position = hex(6, 0);
  const fresh = homeEstimate(game).stamina;
  for (let q = 2; q <= 6; q++) walk(game, hex(q, 0));
  assert.ok(homeEstimate(game).stamina < fresh, `${homeEstimate(game).stamina} < ${fresh}`);
  const island = setup(['S . . W . .']).game;
  island.player.position = hex(5, 0);
  assert.deepEqual(homeEstimate(island), { status: 'noRoute' });
  assert.equal(ST.describeHome(homeEstimate(island)), 'Home: no known route');
});
