/**
 * The Company's Ledger (data/ledger.js): lifetime insight, which only ever
 * grows, and the steps it has passed. It is counted from the expedition
 * history (each report's `insight.banked`: all of a return's, what a
 * waystone had made safe of a defeat's, plus any taken back from remains
 * on that expedition), so it needs nothing saved of its own.
 *
 * What a step opens:
 *  - backgrounds and relics are open from the moment it is passed
 *    (`isBackgroundOpen`, `isRelicOpen`: systems/wanderer.js, systems/relics.js);
 *  - a blueprint is learned when the step is passed (`passLedgerSteps`, at
 *    the end of the expedition that passed it: systems/expedition.js);
 *  - stores go into the pack at every setting out (`ledgerStores`).
 *
 * Simulation only (no DOM).
 */
import { LEDGER_STEPS, HELD_RELICS, HELD_BACKGROUNDS } from '../data/ledger.js';
import { knownBlueprints } from './blueprints.js';

/** Lifetime insight: what every finished expedition banked, never spent. */
export function ledgerTotal(game) {
  return (game.progress?.history ?? []).reduce((n, r) => n + (r?.insight?.banked ?? 0), 0);
}

/** The steps passed at a lifetime total of `total`, in order. */
export const stepsAt = (total) => LEDGER_STEPS.filter((s) => s.at <= total);

/**
 * Where the ledger stands: `{ total, passed, next, from }`: the steps
 * passed, the next one (null once all are), and the total the step before
 * it needed (0 at first), for drawing the bar between the two.
 */
export function ledgerOf(game) {
  const total = ledgerTotal(game);
  const passed = stepsAt(total);
  const next = LEDGER_STEPS[passed.length] ?? null;
  return { total, passed, next, from: passed.at(-1)?.at ?? 0 };
}

/** Is background `id` open to choose? (those the ledger doesn't hold back always are) */
export function isBackgroundOpen(game, id) {
  if (!HELD_BACKGROUNDS.includes(id)) return true;
  return ledgerOf(game).passed.some((s) => s.unlock.background === id);
}

/** Can relic `id` turn up in a reward pick? (those the ledger doesn't hold back always can) */
export function isRelicOpen(game, id) {
  if (!HELD_RELICS.includes(id)) return true;
  return ledgerOf(game).passed.some((s) => (s.unlock.relics ?? []).includes(id));
}

/** The items every expedition sets out with on top of the kit: `{ item: n }`. */
export function ledgerStores(game) {
  const out = {};
  for (const s of ledgerOf(game).passed) for (const [id, n] of Object.entries(s.unlock.stores ?? {})) out[id] = (out[id] ?? 0) + n;
  return out;
}

/**
 * The steps passed between lifetime totals `before` and `after` (an
 * expedition's insight just added): each one's blueprint is learned now. A
 * step already behind the total whose blueprint was never learned (its `at`
 * was lowered since) is passed now too, so an older campaign misses nothing.
 * Returns the `ledgerStep { step, name, unlock, at }` events, in order.
 */
export function passLedgerSteps(game, before, after) {
  const events = [];
  for (const s of LEDGER_STEPS) {
    const id = s.unlock.blueprint;
    const owed = !!id && !knownBlueprints(game).includes(id);
    if (s.at > after || (s.at <= before && !owed)) continue;
    if (owed) game.progress.blueprints = [...knownBlueprints(game), id];
    events.push({ type: 'ledgerStep', step: LEDGER_STEPS.indexOf(s), name: s.name, unlock: s.unlock, at: s.at });
  }
  return events;
}
