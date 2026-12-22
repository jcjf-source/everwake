/**
 * Bearings on anomaly fields: a way to look for the sample a project needs.
 *
 *   game.zoneProgress.bearings = [{ kind, field, centre, found }]   (kept through death; absent until the first)
 *
 * At the Workbench, between expeditions, BEARING.cost insight marks a
 * search circle of BEARING.radius on the map round the nearest field of a
 * kind (`takeBearing`): one with its Heart's site not spent, on ground the
 * sanctuary can walk to without tools. The circle's `centre` is a seeded
 * hex near the field's heart, never said to be the heart itself. One
 * bearing is held for a kind at a time; it is over when its field is
 * spent, and another can then be taken.
 *
 * When the heart is seen or sighted from afar the field is `found`: a walk
 * stops there (`createBearingReaction`, a `bearingFound` event), and the
 * atlas points at the heart in place of the circle.
 *
 * Simulation only (no DOM).
 */
import { BEARING, SAMPLES } from '../data/research.js';
import { hexDistance, hexKey, hexesInRange } from '../world/hex.js';
import { hashInts } from '../core/rng.js';
import { isStudied } from './anomalies.js';
import { reachable } from './leads.js';

const SALT = 0x0bea4123;
const copy = (h) => ({ q: h.q, r: h.r });
const isHex = (h) => !!h && Number.isSafeInteger(h.q) && Number.isSafeInteger(h.r);
const fieldOf = (world, id) => (world.anomalies ?? []).find((f) => f.id === id) ?? null;
const isSpent = (game, f) => game.changes.poiUsesTaken(f.heart) > 0;
const isSeen = (game, f) => game.memory.isKnown(f.heart) || game.memory.isSighted(f.heart);

/** The bearings still to be followed: `[{ kind, field, centre, radius, found, heart }]` (`heart` null until found). */
export function openBearings(game) {
  return (game.zoneProgress?.bearings ?? []).flatMap((b) => {
    const f = fieldOf(game.world, b.field);
    if (!f || isSpent(game, f)) return [];
    return [{ kind: b.kind, field: b.field, centre: b.centre, radius: BEARING.radius, found: b.found, heart: b.found ? copy(f.heart) : null }];
  });
}

/** The nearest field of `kind` to the sanctuary that a bearing can point at, or null. */
export function nearestField(game, kind) {
  const w = game.world;
  const reach = reachable(w);
  const away = (f) => hexDistance(f.heart, w.sanctuary);
  return (w.anomalies ?? [])
    .filter((f) => f.kind === kind && !isSpent(game, f) && (!reach || reach.has(hexKey(f.heart))))
    .sort((a, b) => away(a) - away(b) || a.id - b.id)[0] ?? null;
}

/**
 * Can a bearing on `kind` be taken now? (changes nothing) Refusals, in
 * order: `badTarget`, `onExpedition`, `held` (one is still open), `none`
 * (no field left to point at), `known` (the nearest is already on the map
 * and understood; `at`: its heart), `tooCostly` (with `cost`).
 */
export function checkBearing(game, kind) {
  if (!Object.hasOwn(SAMPLES, kind)) return { ok: false, reason: 'badTarget' };
  if (game.expedition?.status === 'active') return { ok: false, reason: 'onExpedition' };
  if (openBearings(game).some((b) => b.kind === kind)) return { ok: false, reason: 'held' };
  const f = nearestField(game, kind);
  if (!f) return { ok: false, reason: 'none' };
  if (isSeen(game, f) && isStudied(game, kind)) return { ok: false, reason: 'known', at: copy(f.heart) };
  if (game.progress.insight < BEARING.cost) return { ok: false, reason: 'tooCostly', cost: BEARING.cost };
  return { ok: true };
}

/**
 * Take a bearing on `kind`. Returns `{ ok: true, event }` with
 * `bearingTaken { kind, at, found, cost }` (`at`: the circle's centre, or
 * the heart of a field already seen), or the refusal, having changed nothing.
 */
export function takeBearing(game, kind) {
  const v = checkBearing(game, kind);
  if (!v.ok) return v;
  const w = game.world;
  const f = nearestField(game, kind);
  const round = hexesInRange(f.heart, BEARING.radius - 1).filter((h) => w.has(h));
  const centre = copy(round[hashInts(((w.seedNumber ?? 0) ^ SALT) >>> 0, f.id, f.heart.q, f.heart.r) % round.length]);
  const found = isSeen(game, f);
  game.progress.insight -= BEARING.cost;
  game.zoneProgress.bearings = [...(game.zoneProgress.bearings ?? []).filter((b) => b.kind !== kind), { kind, field: f.id, centre, found }];
  return { ok: true, event: { type: 'bearingTaken', kind, at: found ? copy(f.heart) : copy(centre), found, cost: BEARING.cost } };
}

/** The turn's reaction (systems/battleFlow.js): a field a bearing points at has come into sight, and a walk stops there. */
export function createBearingReaction() {
  return function bearings(game) {
    if (game.expedition?.status !== 'active' || game.battle || !game.zoneProgress.bearings?.length) return undefined;
    const events = [];
    for (const b of game.zoneProgress.bearings) {
      const f = b.found ? null : fieldOf(game.world, b.field);
      if (!f || isSpent(game, f) || !isSeen(game, f)) continue;
      b.found = true;
      events.push({ type: 'bearingFound', kind: b.kind, at: copy(f.heart), from: copy(game.player.position) });
    }
    return events.length ? { events, interrupt: { reason: 'lead' } } : undefined;
  };
}

/** Problem with one saved bearing on `world`, or null. */
function problemOf(b, world) {
  const f = b && typeof b === 'object' ? fieldOf(world, b.field) : null;
  if (!f || f.kind !== b.kind) return 'a bearing is not on a field of its kind';
  if (!isHex(b.centre) || !world.has(b.centre) || hexDistance(b.centre, f.heart) >= BEARING.radius) return 'a bearing’s search circle is malformed';
  return typeof b.found === 'boolean' ? null : 'a bearing’s state is malformed';
}

/** Problem with the saved bearings (absent before the first), or null. */
export function bearingsProblem(bearings, world) {
  if (bearings === undefined) return null;
  if (!Array.isArray(bearings)) return 'bearings must be a list';
  for (const b of bearings) { const p = problemOf(b, world); if (p) return p; }
  return new Set(bearings.map((b) => b.kind)).size === bearings.length ? null : 'two bearings are on one kind of field';
}

/** The bearings of an older save that still fit `world`, laid out anew (systems/saveCarry.js). */
export const bearingsThatFit = (bearings, world) => (Array.isArray(bearings) ? bearings.filter((b) => !problemOf(b, world)) : []);
