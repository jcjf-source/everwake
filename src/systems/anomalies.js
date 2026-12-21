/**
 * Anomalies (W11; design: docs/EXPLORATION_REWORK.md §9.2): the rules of
 * anomaly fields, studying them, and probing with a thrown stone. Where the
 * fields are is world data (world/anomalyPlacement.js, `world.anomalies`);
 * the kinds and tuning are data/anomalies.js.
 *
 * **Where a field reaches** (`anomalyAt`): its placed hexes, and from Surging
 * (ANOMALY.growBand) one ring further, on walkable ground.
 *
 * **What the player knows** (kept through death):
 *  - `progress.studied`: kinds studied (by an event's `study` option, or the first
 *    time a kind's rule affects the player). A studied kind's fields show
 *    their hexes, its journal entry is filled in, and routes go round them;
 *  - `zoneProgress.probed`: hexes a thrown stone found to be in a field (each shows,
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
 * **Heartfall** (systems/heartfall.js): the field whose Heart the player
 * carries has no rule of its own any more (`anomalyAt` leaves it out); its
 * ground is waking instead, ring by ring from its heart (`wakingOf`,
 * `isWaking`), and routes keep well clear of it.
 *
 * Simulation only (no DOM).
 */
import { ANOMALY, ANOMALIES, HEARTFALL, anomalyDef } from '../data/anomalies.js';
import { ENEMY_TYPES } from '../data/enemies.js';
import { inKeep } from './keepers.js';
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
  // A field whose Heart is being carried has no rule of its own left: its ground is waking instead (`isWaking`).
  const lifted = wakingOf(game)?.field ?? null;
  const live = (f) => (f && f.id !== lifted ? f : null);
  const base = w.anomalyFieldAt(h);
  if (base) return live(base);
  if (!game.expedition || bandIndexOf(game) < ANOMALY.growBand || !w.has(h) || !w.isWalkable(h)) return null;
  for (const n of hexNeighbors(h)) {
    const f = live(w.anomalyFieldAt(n));
    if (f) return f;
  }
  return null;
}

/**
 * Heartfall (systems/heartfall.js): the field waking round the Heart the
 * player carries, `{ field, kind, heart, rings }`, or null (no Heart, or one
 * taken back from remains, whose field has long gone quiet). `rings` below
 * 0: the heart's own hex has not woken yet.
 */
export function wakingOf(game) {
  const c = game.expedition?.status === 'active' ? game.expedition.heart : null;
  if (!c || c.rings === null) return null;
  const f = game.world.anomalies?.find((x) => x.id === c.field);
  return f ? { field: f.id, kind: f.kind, heart: f.heart, rings: c.rings } : null;
}

/** Is `h` waking ground now: within the rings of the field the carried Heart came from? */
export function isWaking(game, h) {
  const w = wakingOf(game);
  return !!w && w.rings >= 0 && hexDistance(h, w.heart) <= w.rings;
}

/** Will `h` be waking ground after `turns` more world turns (the rings grow one a turn, to HEARTFALL.maxRings)? */
export function wakesWithin(game, h, turns) {
  const w = wakingOf(game);
  if (!w) return false;
  const rings = Math.min(HEARTFALL.maxRings, w.rings + turns);
  return rings >= 0 && hexDistance(h, w.heart) <= rings;
}

/** Is anomaly kind `kind` studied in this world? */
export const isStudied = (game, kind) => (game.progress?.studied ?? []).includes(kind);

/** Has a probe found `h` to be field ground? */
export const isProbed = (game, h) => (game.zoneProgress?.probed ?? []).some((p) => hexEquals(p, h));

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
        if (e.health <= 0 || e.site || inKeep(e) || hexDistance(e.position, at) > ANOMALY.hollowDraw || e.mode === 'hunting') continue;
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
    if (game.expedition?.status !== 'active' || game.player.health <= 0 || game.battle || game.scene) return undefined;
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
 * remembered as probed. Additionally:
 *  - On non-occupied ground, the clatter lures the nearest roaming enemy
 *    within 4 hexes one step toward the stone (letting players pull foes
 *    off chokepoints or into anomalies).
 *  - If an unrevealed lead site lies within 2 hexes, the stone pings it.
 */
export function probe(game, at) {
  removeItem(game.player.inventory, 'stone', 1);
  const f = anomalyAt(game, at);
  if (f && !isProbed(game, at)) (game.zoneProgress.probed ??= []).push(copy(at));
  const events = [{ type: 'probed', at: copy(at), field: !!f, kind: f && isStudied(game, f.kind) ? f.kind : null }];

  // Lure the nearest roaming, non-guard, non-Hound enemy within 4 hexes 1 step toward the landing stone.
  const list = game.enemies?.list ?? [];
  let lure = null;
  let bestD = Infinity;
  for (const e of list) {
    if (e.health <= 0 || e.site || ENEMY_TYPES[e.type]?.hunter) continue;
    const d = hexDistance(e.position, at);
    if (d >= 1 && d <= 4 && d < bestD) {
      bestD = d;
      lure = e;
    }
  }
  if (lure) {
    const curD = hexDistance(lure.position, at);
    const step = hexNeighbors(lure.position)
      .filter((h) => game.world.has(h) && game.world.isWalkable(h)
        && hexDistance(h, at) < curD
        && !hexEquals(h, game.player.position)
        && !game.enemies.at(h)
        && !(game.world.sanctuary && hexDistance(h, game.world.sanctuary) <= 1)
        && anomalyAt(game, h)?.kind !== 'stillwater')
      .sort((a, b) => hexDistance(a, at) - hexDistance(b, at))[0];
    if (step) {
      const from = copy(lure.position);
      game.enemies.moveTo(lure, step);
      events.push({ type: 'enemyLured', id: lure.id, enemy: lure.type, from, to: copy(step) });
    }
  }

  // Dowse for unrevealed active leads within 2 hexes of where the stone landed.
  for (const l of game.zoneProgress?.leads ?? []) {
    if (l.done || l.revealed || !l.at) continue;
    const d = hexDistance(at, l.at);
    if (d <= 2) {
      events.push({ type: 'leadPinged', lead: l.id, at: copy(at), distance: d });
      break;
    }
  }
  return events;
}

/** Problem with saved anomaly knowledge (`studied`, `probed`) for `world`, or null. */
export function anomalyKnowledgeProblem(progress, zoneProgress, world) {
  const studied = progress.studied ?? [];
  const probed = zoneProgress.probed ?? [];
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
export const anomalyAvoidCost = (game, h) => (wakesWithin(game, h, 1) ? HEARTFALL.avoidCost : knownAnomalyAt(game, h) ? ANOMALY.avoidCost : 0);

/**
 * Bound form of `anomalyAvoidCost` for one route-planning call: hoists the per-game
 * lookups (`wakingOf`, `bandIndexOf`, `studied`, `probed`, `showAnomalies`) once instead
 * of recomputing them on every expanded hex.
 */
export function anomalyAvoidCostFn(game) {
  const w = game.world;
  const waking = wakingOf(game);
  const wakeRings = waking ? Math.min(HEARTFALL.maxRings, waking.rings + 1) : -1;
  const wakeHeart = waking?.heart ?? null;
  const hasFields = !!w.anomalyFieldAt;
  const showAll = hasFields && !!relicRule(game, 'showAnomalies');
  const studiedList = game.progress?.studied;
  const studied = hasFields && !showAll && studiedList?.length ? new Set(studiedList) : null;
  const probedList = game.zoneProgress?.probed;
  const probed = hasFields && !showAll && probedList?.length ? new Set(probedList.map((p) => p.q * 65536 + p.r)) : null;
  const canKnow = hasFields && (showAll || !!studied || !!probed);
  if (!waking && !canKnow) return () => 0;
  const lifted = waking?.field ?? null;
  const grows = canKnow && !!game.expedition && bandIndexOf(game) >= ANOMALY.growBand;
  const fieldOf = (h) => {
    const base = w.anomalyFieldAt(h);
    if (base) return base.id !== lifted ? base : null;
    if (!grows || !w.has(h) || !w.isWalkable(h)) return null;
    const probe = { q: 0, r: 0 };
    for (let i = 0; i < 6; i++) {
      const n = hexNeighbor(h, i);
      probe.q = n.q; probe.r = n.r;
      const f = w.anomalyFieldAt(probe);
      if (f && f.id !== lifted) return f;
    }
    return null;
  };
  return (h) => {
    if (wakeHeart && wakeRings >= 0 && hexDistance(h, wakeHeart) <= wakeRings) return HEARTFALL.avoidCost;
    if (!canKnow) return 0;
    const f = fieldOf(h);
    if (!f) return 0;
    if (showAll || (studied && studied.has(f.kind)) || (probed && probed.has(h.q * 65536 + h.r))) return ANOMALY.avoidCost;
    return 0;
  };
}
