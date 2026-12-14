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

// A prototype (docs/INTERIORS_IDEAS.md): the bot also walks the caves it comes beside (systems/interior.js),
// so saves made inside one are restored and played on from.
test('saves made inside a cave load and play on the same (sim-2 cautious, 2 expeditions)', () => {
  const { inside, failures } = fuzz({ seeds: ['sim-2'], strategies: ['cautious'], expeditions: 2, interiors: true });
  assert.ok(inside.caves >= 2 && inside.saves >= 30 && inside.forks >= 4, `walked enough caves to mean something (${JSON.stringify(inside)})`);
  assert.deepEqual(failures, []);
});
