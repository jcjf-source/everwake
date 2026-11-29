/**
 * Anomalies (W11; design: docs/EXPLORATION_REWORK.md §9.2): the rules of
 * anomaly fields, studying them, and probing with a thrown stone. Where the
 * fields are is world data (world/anomalyPlacement.js, `world.anomalies`);
 * the kinds and tuning are data/anomalies.js.
 *
 * **Where a field reaches** (`anomalyAt`): its placed hexes, and from Surging
 * (ANOMALY.growBand) one ring further, on walkable ground.
 *
 * **What the player knows** (kept through death, in `game.progress`):
 *  - `studied`: kinds studied (by an event's `study` option, or the first
 *    time a kind's rule affects the player). A studied kind's fields show
 *    their hexes, its journal entry is filled in, and routes go round them;
 *  - `probed`: hexes a thrown stone found to be in a field (each shows,
 *    and routes go round it, even before its kind is studied).
 * The Glass Moth relic (`showAnomalies`) shows every field's hexes while
 * slotted. Before any of that a field shows only as a shimmer near its
 * heart, once its heart is sighted or seen (render/anomalyArt.js).
 *
 * **The rules**, after each step onto field ground (`createAnomalyReaction`):
 *  - Drift: pushed 1–2 hexes along its current, as far as the ground
 *    allows, and the walk stops;
 *  - Stillwater: each step inside adds ANOMALY.stillwaterWake (no enemy
 *    enters it: systems/enemies.js canEnter);
 *  - Hollow Light: the land within ANOMALY.hollowReveal is mapped, and every
 *    enemy within ANOMALY.hollowDraw starts hunting you;
 *  - Mirefog: enemies can't see you (systems/enemies.js notices, give up);
 *    every ANOMALY.mireSteps steps inside cost 1 health
 *    (`expedition.mireCarry`).
 * Each rule, the first time it applies, studies its kind.
 *
 * **Probing** (the `probe` action): throw a stone (1 stone, no Wake, one
 * turn) at a hex within ANOMALY.probeRange. If it is field ground the hex is
 * marked `probed`; either way the event says what the stone did.
 *
 * Simulation only (no DOM).
 */
import { ANOMALY, ANOMALIES, anomalyDef } from '../data/anomalies.js';
import { hasTool } from './tools.js';
import { hexDistance, hexEquals, hexNeighbors, hexNeighbor } from '../world/hex.js';
import { hashInts } from '../core/rng.js';
import { relicRule, noteRule } from './relics.js';
import { bandIndexOf, raiseWake } from './wake.js';
import { countOf, removeItem } from './inventory.js';

const key = (h) => `${h.q},${h.r}`;
const copy = (h) => ({ q: h.q, r: h.r });
const SALT = 0x0a4011a2;

/**
 * The anomaly field the hex `h` is part of right now (with Surging's
 * growth), or null.
 */
export function anomalyAt(game, h) {
  const w = game.world;
  if (!w.anomalyFieldAt) return null;
  const base = w.anomalyFieldAt(h);
  if (base) return base;
  if (!game.expedition || bandIndexOf(game) < ANOMALY.growBand || !w.has(h) || !w.isWalkable(h)) return null;
  for (const n of hexNeighbors(h)) {
    const f = w.anomalyFieldAt(n);
    if (f) return f;
  }
  return null;
}

/** Is anomaly kind `kind` studied in this world? */
export const isStudied = (game, kind) => (game.progress?.studied ?? []).includes(kind);

/** Has a probe found `h` to be field ground? */
export const isProbed = (game, h) => (game.progress?.probed ?? []).some((p) => hexEquals(p, h));

/** Does the player know that `h` is field ground (studied kind, probed hex, or a Glass Moth)? */
export function knownAnomalyAt(game, h) {
  const f = anomalyAt(game, h);
  if (!f) return null;
  if (isStudied(game, f.kind) || relicRule(game, 'showAnomalies') || isProbed(game, h)) return f;
  return null;
}

/**
 * Study `kind`: it is known for good (journal, map, routes). Returns an
 * `anomalyStudied { kind, at, poi: 'anomaly', name }` event (kept by the
 * journal), or none if it already was.
 */
export function studyAnomaly(game, kind, at) {
  if (!anomalyDef(kind) || isStudied(game, kind)) return [];
  (game.progress.studied ??= []).push(kind);
  return [{ type: 'anomalyStudied', kind, at: copy(at), poi: 'anomaly', name: ANOMALIES[kind].name }];
}

/** What a step onto field ground (or standing in it) does, for the anomaly reaction. */
function applyRule(game, f) {
  const p = game.player;
  const at = copy(p.position);
  const events = [];
  let interrupt = null;
  switch (f.kind) {
    case 'drift': {
      const seed = ((game.world.seedNumber ?? 0) ^ SALT) >>> 0;
      const [lo, hi] = ANOMALY.pushes;
      const want = lo + (hashInts(seed, at.q, at.r, game.clock.turn) % (hi - lo + 1));
      let to = at;
      for (let i = 0; i < want; i++) {
        const next = hexNeighbor(to, f.dir);
        if (!game.world.has(next) || !game.world.isWalkable(next) || game.enemies.at(next) || game.world.poiAt(next)) break;
        to = next;
      }
      if (!hexEquals(to, at)) {
        p.position = copy(to);
        events.push({ type: 'anomalyDrift', from: at, to: copy(to), hexes: hexDistance(at, to) });
        interrupt = { reason: 'anomaly' };
      }
      break;
    }
    case 'stillwater':
      events.push({ type: 'anomalyStill', at }, ...raiseWake(game, ANOMALY.stillwaterWake, 'anomaly'));
      break;
    case 'hollowLight': {
      const { newly } = game.memory.reveal(at, ANOMALY.hollowReveal);
      const drawn = [];
      for (const e of game.enemies.list) {
        if (e.health <= 0 || hexDistance(e.position, at) > ANOMALY.hollowDraw || e.mode === 'hunting') continue;
        e.mode = 'hunting';
        drawn.push(e.id);
      }
      events.push({ type: 'anomalyLight', at, mapped: newly.length, drawn: drawn.length });
      if (drawn.length) interrupt = { reason: 'anomaly' };
      break;
    }
    case 'mirefog': {
      // W13: with the Filter Mask, the fog still hides you but no longer hurts.
      if (hasTool(game, 'mask')) { events.push({ type: 'anomalyMire', at, damage: 0, health: p.health, masked: true }); break; }
      const x = game.expedition;
      x.mireCarry = (x.mireCarry ?? 0) + 1;
      if (x.mireCarry >= ANOMALY.mireSteps) {
        x.mireCarry -= ANOMALY.mireSteps;
        p.health = Math.max(0, p.health - 1);
        events.push({ type: 'anomalyMire', at, damage: 1, health: p.health });
      } else {
        events.push({ type: 'anomalyMire', at, damage: 0, health: p.health });
      }
      break;
    }
    default: break;
  }
  return { events, interrupt };
}

/**
 * The anomaly reaction for the turn pipeline (systems/battleFlow.js
 * createCombatReactions): after a step (or a wait) on field ground, its
 * rule applies. The first time a kind's rule applies, it is studied.
 */
export function createAnomalyReaction() {
  return function anomaly(game, { action } = {}) {
    if (game.expedition?.status !== 'active' || game.battle || game.scene) return undefined;
    if (action && action.type !== 'move' && action.type !== 'wait') return undefined;
    const f = anomalyAt(game, game.player.position);
    if (!f) return undefined;
    const { events, interrupt } = applyRule(game, f);
    events.push(...studyAnomaly(game, f.kind, game.player.position));
    return { events, ...(interrupt ? { interrupt } : {}) };
  };
}

/**
 * May the player throw a stone at `at`? Refusals: `badTarget`, `tooFar`
 * (beyond ANOMALY.probeRange, or their own hex), `noStone`.
 */
export function checkProbe(game, at) {
  if (!at || !Number.isInteger(at.q) || !Number.isInteger(at.r) || !game.world.has(at)) return { ok: false, reason: 'badTarget' };
  const d = hexDistance(at, game.player.position);
  if (d < 1 || d > ANOMALY.probeRange) return { ok: false, reason: 'tooFar' };
  if (countOf(game.player.inventory, 'stone') < 1) return { ok: false, reason: 'noStone' };
  return { ok: true };
}

/**
 * Throw the stone (checked): 1 stone spent, and a `probed { at, field,
 * kind }` event (`kind` only once that kind is studied). Field ground is
 * remembered as probed.
 */
export function probe(game, at) {
  removeItem(game.player.inventory, 'stone', 1);
  const f = anomalyAt(game, at);
  if (f && !isProbed(game, at)) (game.progress.probed ??= []).push(copy(at));
  return [{ type: 'probed', at: copy(at), field: !!f, kind: f && isStudied(game, f.kind) ? f.kind : null }];
}

/** Problem with saved anomaly knowledge (`studied`, `probed`) for `world`, or null. */
export function anomalyKnowledgeProblem(progress, world) {
  const studied = progress.studied ?? [];
  const probed = progress.probed ?? [];
  if (!Array.isArray(studied) || studied.some((k) => !anomalyDef(k)) || new Set(studied).size !== studied.length) return 'studied anomalies must be distinct kinds';
  if (!Array.isArray(probed)) return 'probed hexes must be a list';
  const seen = new Set();
  for (const h of probed) {
    if (!h || !Number.isSafeInteger(h.q) || !Number.isSafeInteger(h.r) || !world.has(h)) return 'a probed hex is not on the map';
    if (seen.has(key(h))) return 'a hex is probed twice';
    seen.add(key(h));
  }
  return null;
}

/** Route planning (systems/wake.js planningCost): what a known field hex adds, so routes go round it. */
export const anomalyAvoidCost = (game, h) => (knownAnomalyAt(game, h) ? ANOMALY.avoidCost : 0);
