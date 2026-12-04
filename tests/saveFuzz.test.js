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
