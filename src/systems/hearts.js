/**
 * Hearts kept for good (Heartfall; data/anomalies.js HEARTS): what the
 * player owns, which one is in the sanctuary's socket, and what it does.
 *
 *   game.progress.hearts = { owned: { kind: rank }, set: kind | null }
 *
 * `owned`: the Hearts brought home (systems/heartfall.js), each with its
 * rank (1, or 2 for one lifted while it blazed). `set`: the one in the
 * socket; only that one's power holds (`heartPower`). The socket is changed
 * at the sanctuary, between expeditions (`setHeart`), so an expedition is
 * walked under one Heart from its first step to its last.
 *
 * A leaf module (data only), so the Wake, the beasts and the storm can read
 * it. Simulation only (no DOM).
 */
import { HEARTS, HEART_POWER, HEART_MAX_RANK, heartDef } from '../data/anomalies.js';

const NONE = Object.freeze({ owned: Object.freeze({}), set: null });

/** The Hearts of `game`: `{ owned, set }`. */
export const heartsOf = (game) => game.progress?.hearts ?? NONE;

/** The rank of the Heart of `kind` in the socket: 0 unless it is the one set. */
export function heartRank(game, kind) {
  const h = heartsOf(game);
  return h.set === kind ? h.owned[kind] ?? 0 : 0;
}

/** What the Heart of `kind` does now (data/anomalies.js HEART_POWER): 0 unless it is in the socket. */
export const heartPower = (game, kind) => HEART_POWER[kind][heartRank(game, kind)] ?? 0;

/**
 * May the socket be set to `kind` (null: emptied) now? Refusals:
 * `unknownHeart`, `notOwned`, `onExpedition` (only between expeditions, or
 * before a new world's first setting out).
 */
export function checkSetHeart(game, kind) {
  if (kind !== null && !heartDef(kind)) return { ok: false, reason: 'unknownHeart' };
  if (kind !== null && !(heartsOf(game).owned[kind] > 0)) return { ok: false, reason: 'notOwned' };
  if (game.expedition?.status === 'active' && !game.expedition.waiting) return { ok: false, reason: 'onExpedition' };
  return { ok: true };
}

/** Set the socket (checked). Returns `{ ok: true, event: heartSet { kind, name, rank } }` or the refusal. */
export function setHeart(game, kind) {
  const v = checkSetHeart(game, kind);
  if (!v.ok) return v;
  const h = heartsOf(game);
  game.progress.hearts = { owned: { ...h.owned }, set: kind };
  return { ok: true, event: { type: 'heartSet', kind, name: kind ? HEARTS[kind].name : null, rank: kind ? h.owned[kind] : 0 } };
}

/**
 * A Heart of `kind` and `rank` is brought home: owned at the better of the
 * ranks, and set in the socket if it is empty. Returns `{ gained, rank,
 * set }`: `gained` false when it was owned already at that rank or better.
 */
export function keepHeart(game, kind, rank) {
  const h = heartsOf(game);
  const had = h.owned[kind] ?? 0;
  const next = Math.max(had, Math.min(HEART_MAX_RANK, rank));
  const set = h.set ?? kind;
  game.progress.hearts = { owned: { ...h.owned, [kind]: next }, set };
  return { gained: next > had, rank: next, set: h.set === null };
}

/** The sanctuary's list: every kind, `{ kind, def, rank, set, check }` (rank 0: not owned). */
export function heartView(game) {
  const h = heartsOf(game);
  return Object.keys(HEARTS).map((kind) => ({ kind, def: HEARTS[kind], rank: h.owned[kind] ?? 0, set: h.set === kind, check: checkSetHeart(game, kind) }));
}

/** Problem with saved `progress.hearts`, or null. */
export function heartsProblem(h) {
  if (!h || typeof h !== 'object' || Array.isArray(h) || !h.owned || typeof h.owned !== 'object' || Array.isArray(h.owned)) return 'the Hearts must be an object';
  for (const [kind, rank] of Object.entries(h.owned)) {
    if (!heartDef(kind) || !Number.isSafeInteger(rank) || rank < 1 || rank > HEART_MAX_RANK) return 'a Heart owned is impossible';
  }
  if (h.set !== null && !(h.owned[h.set] > 0)) return 'the Heart in the socket is not owned';
  return null;
}
