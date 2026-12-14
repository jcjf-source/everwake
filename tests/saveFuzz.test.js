/**
 * Every save made in play loads, and a loaded game plays on the same
 * (tools/sim/fuzz.mjs). A short pass: `npm run fuzz` runs a longer one.
 * The runs are chosen to pass where the two bugs fixed in PR #80 broke saves
 * (sim-5 rusher: a fight under a scene's choice, and a delve's follow-up room).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fuzz } from '../tools/sim/fuzz.mjs';

for (const run of [
  { seeds: ['sim-5'], strategies: ['rusher'], expeditions: 2 },
  { seeds: ['sim-1'], strategies: ['cautious'], expeditions: 2 },
]) {
  test(`saves made in play load and play on the same (${run.seeds} ${run.strategies}, ${run.expeditions} expedition(s))`, () => {
    const { checks, forks, failures } = fuzz(run);
    assert.ok(checks > 300 && forks > 40, `played enough to mean something (${checks} saves, ${forks} forks)`);
    assert.deepEqual(failures, []);
  });
}

// Caves are walked (systems/interior.js): the bot goes into the caves it uses, so saves made inside one
// (walking, with a chamber's scene up, in a fight a scene started) are restored and played on from.
test('saves made inside a cave load and play on the same (sim-1 greedy, 2 expeditions)', () => {
  const { inside, failures } = fuzz({ seeds: ['sim-1'], strategies: ['greedy'], expeditions: 2 });
  assert.ok(inside.caves >= 1 && inside.saves >= 40 && inside.scenes >= 5 && inside.battles >= 10 && inside.forks >= 5, `walked enough caves to mean something (${JSON.stringify(inside)})`);
  assert.deepEqual(failures, []);
});
