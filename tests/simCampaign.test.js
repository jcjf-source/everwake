/**
 * The expedition sim's campaign (tools/sim/policy.mjs campaignGoal) and its `--set` (tools/sim/overrides.mjs).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createWorld } from '../src/world/world.js';
import { createGame } from '../src/core/game.js';
import { WORLD } from '../src/data/expeditionTuning.js';
import { isSealedAt, keepersOf, sealsOf } from '../src/systems/keepers.js';
import { hexDistance, hexKey } from '../src/world/hex.js';
import { STRATEGIES, campaignGoal, setOutFrom, strengthOf } from '../tools/sim/policy.mjs';

const game = () => createGame(createWorld('sim-1', WORLD.radius));
/** A wanderer with the build `strategy` wants for a keeper. */
function ready(g, strategy) {
  g.player.maxHealth = strategy.keeper.health;
  g.progress.mastered = Array.from({ length: strategy.keeper.mastered }, (_, i) => `technique${i}`);
  return g;
}

test('a new wanderer sets out for nothing; one with the build sets out for the nearest keep still held on open ground', () => {
  const s = STRATEGIES.greedy;
  const g = game();
  assert.equal(campaignGoal(g, s), null);
  ready(g, s);
  const goal = campaignGoal(g, s);
  const nearest = keepersOf(g).filter((k) => !isSealedAt(g, k.site)).sort((a, b) => hexDistance(a.site, g.player.position) - hexDistance(b.site, g.player.position))[0];
  assert.equal(goal.kind, 'keep');
  assert.equal(goal.enemy, nearest.type);
  assert.deepEqual(goal.at, { q: nearest.site.q, r: nearest.site.r });
});

test('a keeper that beat it is left until it is stronger', () => {
  const s = STRATEGIES.greedy;
  const g = ready(game(), s);
  const first = campaignGoal(g, s).enemy;
  const lost = { [first]: strengthOf(g) };
  assert.notEqual(campaignGoal(g, s, g.player.position, lost).enemy, first);
  g.player.maxHealth += 4;
  assert.equal(campaignGoal(g, s, g.player.position, lost).enemy, first);
});

test('a waystone it set out from and lost a fight is left until it is stronger', () => {
  const g = game();
  const s = g.world.sanctuary;
  const stones = g.world.pois.filter((w) => w.type === 'waystone').sort((a, b) => hexDistance(b, s) - hexDistance(a, s)).slice(0, 2);
  g.progress.attuned = stones.map((w) => ({ q: w.q, r: w.r }));
  const far = setOutFrom(g);
  assert.deepEqual(far, { q: stones[0].q, r: stones[0].r });
  const fell = { [hexKey(far)]: strengthOf(g) };
  assert.deepEqual(setOutFrom(g, null, fell), { q: stones[1].q, r: stones[1].r });
  g.player.maxHealth += 4;
  assert.deepEqual(setOutFrom(g, null, fell), far);
});

// (Todo since 2026-12-20: the threat word reads the endgame Warden as beyond any wanderer: systems/threat.js is to be recalibrated.)
test('with the seals broken it sets out for the stair once its warden reads within what it dares', { todo: 'the threat word misreads the endgame Stair-warden' }, () => {
  const s = STRATEGIES.greedy;
  const g = ready(game(), s);
  const { needed } = sealsOf(g);
  for (const e of keepersOf(g).slice(0, needed)) e.health = 0;
  // A starting wanderer's attack reads the warden as beyond: the last keep, for the spare seal, comes first.
  assert.equal(campaignGoal(g, s).kind, 'keep');
  g.player.maxHealth = 400;
  g.player.health = 400;
  const goal = campaignGoal(g, s);
  assert.equal(goal.kind, 'stair');
  assert.deepEqual(goal.at, { q: g.world.pass.at.q, r: g.world.pass.at.r });
});

test('--set changes a tuning value for the run, and refuses one that is not there', () => {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const run = (set) => spawnSync(process.execPath, ['--import', './tools/sim/overrides.mjs', '--input-type=module', '-e',
    "const { HOLD } = await import('./src/data/expeditionTuning.js'); console.log('turns', HOLD.turns);", '--', '--set', set], { cwd: root, encoding: 'utf8' });
  const ok = run('HOLD.turns=9');
  assert.match(ok.stdout, /set for this run: HOLD\.turns=9/);
  assert.match(ok.stdout, /turns 9/);
  const bad = run('HOLD.turnz=9');
  assert.notEqual(bad.status, 0);
  assert.match(bad.stderr, /there is no "turnz"/);
});
