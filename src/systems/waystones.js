/**
 * Waystones and the hold (W09; design: docs/EXPLORATION_REWORK.md §8).
 *
 * **Attuning** (reach the pass): the first touch of a waystone (the
 * `interact` action on one not yet attuned, systems/pois.js, `touchWaystone`)
 * attunes it for good (`game.progress.attuned`, kept through defeat, §11).
 * That is all it does: no fight, no Wake, and the expedition goes on. From
 * then on an expedition can set out from it (core/game.js `setOut`), with
 * the Wake starting at HOLD.setOutWake.
 *
 * **Activating** an attuned waystone (the `interact` action on it again)
 * starts a **hold**, the way home from it: the player steps onto the stone and a battle begins
 * there (systems/battle.js `hold`). It lasts HOLD.turns battle turns, and
 * enemies come in waves: HOLD.wavesBase + HOLD.wavesPerBand per Wake band
 * (Quiet 1 … Breaking 5) of HOLD.waveSize each, drawn from HOLD.foes for the
 * stone's distance tier. The first wave is there at the start; the
 * others wait on the map near the stone as transient enemies
 * (systems/spawns.js) and arrive spread over the hold. Lived
 * through (or every enemy down), the waystone opens: the player is back at
 * the sanctuary with everything they carry, and the expedition ends as a
 * return (systems/battleFlow.js `endBattle`, a `returned` event with `via:
 * 'waystone'`). Fled, the hold is over and the enemies still waiting never
 * come; lost, it is a defeat like any other.
 *
 * Touching or activating adds no Wake of its own (systems/wake.js chargeOf), and a
 * waystone is never spent.
 *
 * Simulation only (no DOM).
 */
import { HOLD, TIERS } from '../data/expeditionTuning.js';
import { hexDistance, hexEquals, hexesInRange } from '../world/hex.js';
import { hashInts } from '../core/rng.js';
import { tierOf } from '../world/tiers.js';
import { createBattle, battlePlayerFrom } from './battle.js';
import { canSpawnAt, addTransient } from './spawns.js';
import { enemyAttackOf, chargeOf } from './bands.js';
import { bandIndexOf } from './wake.js';
import { battleRulesOf, startCatches } from './battleFlow.js';

const SALT = 0x3a7e5701;
const copy = (h) => ({ q: h.q, r: h.r });
const key = (h) => `${h.q},${h.r}`;

/** The waystones attuned in this world (hexes), oldest first. */
export const attunedOf = (game) => (game.progress?.attuned ?? []).map(copy);

/** Is the waystone at `h` attuned? */
export const isAttuned = (game, h) => (game.progress?.attuned ?? []).some((a) => hexEquals(a, h));

/** Is there a waystone at `h`? */
export const isWaystone = (world, h) => world.poiAt?.(h)?.type === 'waystone';

/** How many waves a hold started now would have (by the Wake band). */
export const holdWaves = (game) => HOLD.wavesBase + HOLD.wavesPerBand * bandIndexOf(game);

/** The battle turn wave `k` (0-based) of `waves` arrives on: the first at once, the rest spread over the hold. */
export function arrivalTurn(k, waves, turns = HOLD.turns) {
  if (k === 0) return 1;
  return Math.min(turns, Math.max(2, 1 + Math.floor((k * turns) / waves)));
}

/**
 * Attune the waystone at `h` if it isn't yet. Returns an `attuned { at,
 * name }` event, or none.
 */
export function attune(game, h) {
  if (isAttuned(game, h)) return [];
  (game.progress.attuned ??= []).push(copy(h));
  const poi = game.world.poiAt(h);
  return [{ type: 'attuned', at: copy(h), name: poi?.name ?? 'Waystone' }];
}

/**
 * Where the hold's enemies wait on the map: dry land WAIT_RANGE hexes from
 * the stone, nearest first, in a seeded order. As many as there is room for.
 * (The battle itself has no positions: this is only where they stand on the
 * map until they come, or leave.)
 */
const WAIT_RANGE = 3;
function waitingSpots(game, at, count) {
  const seed = ((game.world.seedNumber ?? 0) ^ SALT) >>> 0;
  const spots = hexesInRange(at, WAIT_RANGE + 1)
    .filter((h) => hexDistance(h, at) >= WAIT_RANGE && canSpawnAt(game, h))
    .map((h) => ({ h, d: hexDistance(h, at), k: hashInts(seed, h.q, h.r, game.expedition?.number ?? 0) }))
    .sort((a, b) => a.d - b.d || a.k - b.k);
  return spots.slice(0, count).map((s) => s.h);
}

/**
 * The `interact` action on the waystone `poi` (checked): attune it if it
 * isn't yet (the expedition goes on), else start its hold. Returns the
 * `interacted` event (`attune: true` or `hold: true`), then `attuned` or
 * the hold's events (`startHold`).
 */
export function touchWaystone(game, poi) {
  const at = copy(poi);
  const used = { type: 'interacted', at, poi: poi.type, name: poi.name, use: 1, left: 1, found: {} };
  if (!isAttuned(game, at)) return [{ ...used, attune: true }, ...attune(game, at)];
  return [{ ...used, hold: true }, ...startHold(game, poi)];
}

/**
 * Start the hold at the attuned waystone `poi` (`touchWaystone`): step onto
 * it, place the waves and begin the battle. Returns `holdStarted { at,
 * name, turns, waves, enemies }` and `battleStarted`.
 */
export function startHold(game, poi) {
  const at = copy(poi);
  const events = [];
  // The hold is fought on the stone (unless something stands on it).
  if (!game.enemies.at(at)) game.player.position = copy(at);
  const origin = copy(game.player.position);
  const waves = holdWaves(game);
  const tier = tierOf(game.world, at);
  const foes = HOLD.foes[tier] ?? HOLD.foes[TIERS[0].id];
  const seed = ((game.world.seedNumber ?? 0) ^ SALT) >>> 0;
  const spots = waitingSpots(game, origin, waves * HOLD.waveSize);
  const first = [];
  const reserve = [];
  spots.forEach((h, i) => {
    const wave = Math.floor(i / HOLD.waveSize);
    const type = foes[hashInts(seed, h.q, h.r, game.clock.turn + i) % foes.length];
    const e = addTransient(game, type, h, 'hunting');
    const spec = {
      id: e.id, type: e.type, home: copy(e.home), health: e.health,
      maxHealth: e.maxHealth, attack: enemyAttackOf(game, e), charge: chargeOf(game, e),
    };
    if (wave === 0) first.push(spec);
    else reserve.push({ ...spec, arrive: arrivalTurn(wave, waves) });
  });
  if (first.length === 0) {
    // No room for anyone to come (a stone hemmed in by water): it opens at once.
    events.push({ type: 'holdStarted', at, name: poi.name, turns: HOLD.turns, waves: 0, enemies: [] });
    return [...events, ...openWaystone(game, at)];
  }
  const rules = battleRulesOf(game);
  game.battle = createBattle({
    seedNumber: (game.world.seedNumber ?? 0) >>> 0,
    origin,
    player: battlePlayerFrom(game.player),
    enemies: first,
    rules,
    hold: { turns: HOLD.turns, reserve },
  });
  events.push({ type: 'holdStarted', at, name: poi.name, turns: HOLD.turns, waves, enemies: [...first, ...reserve].map((e) => e.type) });
  events.push({ type: 'battleStarted', at: origin, ids: first.map((e) => e.id), enemies: first.map((e) => e.type), hand: game.battle.hand(), hold: true });
  events.push(...startCatches(game, rules));
  return events;
}

/**
 * The waystone at `at` opens (a hold won): back to the sanctuary, and the
 * expedition ends as a return. Returns `waystoneOpened { at }` and
 * `returned { number, via: 'waystone', at }`.
 */
export function openWaystone(game, at) {
  const s = game.world.sanctuary;
  game.player.position = { q: s.q, r: s.r };
  return [
    { type: 'waystoneOpened', at: copy(at) },
    { type: 'returned', number: game.expedition.number, via: 'waystone', at: copy(at) },
  ];
}

/**
 * The enemies of a hold that never arrived (a hold fled or lost): they
 * leave the map. `reserve` is the battle's `reserve()`.
 */
export function dismissReserve(game, reserve) {
  const ids = new Set(reserve.map((e) => e.id));
  for (const e of game.enemies.list) if (ids.has(e.id) && e.health > 0) game.enemies.kill(e);
}

/**
 * Can an expedition set out from `from` (a hex, or null for the
 * sanctuary)? `{ ok: true }` or `{ ok: false, reason: 'notWaystone' |
 * 'notAttuned' }`.
 */
export function checkStartAt(game, from) {
  if (from == null) return { ok: true };
  if (!isWaystone(game.world, from)) return { ok: false, reason: 'notWaystone' };
  if (!isAttuned(game, from)) return { ok: false, reason: 'notAttuned' };
  return { ok: true };
}

/** Problem with a saved `attuned` list for `world`, or null. */
export function attunedProblem(list, world) {
  if (!Array.isArray(list)) return 'attuned waystones must be a list';
  const seen = new Set();
  for (const h of list) {
    if (!h || !Number.isSafeInteger(h.q) || !Number.isSafeInteger(h.r)) return 'an attuned waystone is not a hex';
    if (!isWaystone(world, h)) return `there is no waystone at ${h.q},${h.r}`;
    if (seen.has(key(h))) return 'a waystone is attuned twice';
    seen.add(key(h));
  }
  return null;
}
