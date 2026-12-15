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

// Caves and ruins are walked (systems/interior.js): the bot goes into those it uses, so saves made inside one
// (walking, with a chamber's scene up, in a fight a scene started) are restored and played on from.
test('saves made inside a cave or a ruin load and play on the same (sim-2 cautious, 2 expeditions)', () => {
  const { inside, failures } = fuzz({ seeds: ['sim-2'], strategies: ['cautious'], expeditions: 2 });
  assert.ok(inside.ruins >= 1 && inside.caves > inside.ruins && inside.saves >= 40 && inside.scenes >= 5 && inside.battles >= 10 && inside.forks >= 5, `walked enough caves and ruins to mean something (${JSON.stringify(inside)})`);
  assert.deepEqual(failures, []);
});

// KNOWN BUG, not fixed: a step that starts a fight and also ends a leg with a Heart carried raises the Wake after the
// fight has taken its enemies' strength (systems/travelEvents.js createLegReaction). If that crosses into Surging, the
// save is refused (systems/battleFlow.js battleFitProblem). Once it is fixed, take the `todo` off.
test('a save made in a fight begun as a carried Heart raises the Wake loads (sim-3 greedy)', { todo: 'the save is refused: wrong strength' }, () => {
  assert.deepEqual(fuzz({ seeds: ['sim-3'], strategies: ['greedy'], expeditions: 2 }).failures, []);
});

// Sleepers are few in a short run, so a bot is set down in every cave of a world that has one (systems/mechanisms.js).
test('saves made beside a sleeper, and through all that comes of one, load and play on the same (sim-1 greedy)', () => {
  const { works, failures } = fuzz({ seeds: ['sim-1'], strategies: ['greedy'], expeditions: 0, dens: true });
  assert.ok(works.dens >= 10 && works.met >= 5 && works.lifted >= 1 && works.woken >= 1, `met enough to mean something (${JSON.stringify(works)})`);
  assert.deepEqual(failures, []);
});
