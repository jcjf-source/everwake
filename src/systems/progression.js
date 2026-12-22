/**
 * Permanent progression (Task 12): insight, the currency earned by
 * exploring, and the upgrades it buys at the sanctuary.
 *
 * `game.progress` travels with the wanderer. Knowledge of a kind of anomaly,
 * a glyph or a recipe belongs here. The places they have visited belong
 * to `game.zoneProgress` alongside the active map and its changes.
 *
 * *Player persistent state* (see "State model" in docs/TECHNICAL.md): it
 * survives death and every expedition, and is saved with the game
 * (systems/persistence.js). `history` holds
 * every finished expedition's report (systems/expedition.js), oldest first;
 * `blueprints` the recipes known (G12, systems/blueprints.js); `prepared`
 * the cards crafted at the sanctuary since the last expedition ended (G13,
 * systems/crafting.js), which the next expedition's report lists;
 * `knownRelics` the relics whose catch is known in this world (W04,
 * systems/relics.js).
 *
 * Insight rewards discovery (W13, design §10.3): places discovered and
 * explored, lore fragments read, anomaly kinds studied and distance tiers
 * reached (INSIGHT). Since W13 it is no longer earned per hex mapped or
 * per enemy defeated. A guard’s proof alternative adds flat field insight
 * (`proofInsight`), outside the Wake boost.
 * Each find is worth more the more awake the land is when it is made
 * (`wake`, the Wake boost: data/expeditionTuning.js INSIGHT_RULES,
 * counted by systems/expedition.js recordTurn in the tally's `boost`). An
 * expedition earns the same insight whether it ends in a return or a
 * defeat; a return banks it all, and a defeat leaves what was not made
 * safe at a waystone with the remains (systems/expedition.js).
 *
 * Upgrades are bought only between expeditions (at the sanctuary screen),
 * so they take effect from the next expedition's start. Their effects are
 * derived from the levels owned (data/upgrades.js `effectsOf`).
 * Simulation only (no DOM).
 */
import { UPGRADES, UPGRADE_IDS, levelOf, maxLevel, nextCost, effectAt } from '../data/upgrades.js';
import { startingBlueprints } from './blueprints.js';
import { TECHNIQUES_START } from '../data/battleCards.js';
import { DEFAULT_WANDERER } from '../data/wanderer.js';

/** Insight per thing achieved on an expedition. */
export const INSIGHT = Object.freeze({
  /** Per place (POI) discovered. */
  place: 5,
  /** Per use of a place (a search, an opened chest, a read shrine). W13: 3 (was 2). */
  explored: 3,
  /** W13: per lore fragment read. */
  lore: 8,
  /** W13: per anomaly kind studied in the field. */
  studied: 6,
  /**
   * G14: per distance tier beyond the Inner Wilds reached (the tally's
   * `deepest`), so pushing deeper is rewarded. Nights earn nothing: camping
   * in the sanctuary ward is safe, so a night bonus could be farmed.
   * G15: 5 (was 8). Every expedition earns it again, so walking out along
   * a known route to the Deep Frontier and back paid as well as exploring.
   */
  tier: 5,
});

export function createProgress() {
  return {
    insight: 0, upgrades: {}, history: [], wanderer: { ...DEFAULT_WANDERER },
    blueprints: startingBlueprints(), techniques: [...TECHNIQUES_START], mastered: [], honedMastery: [],
    prepared: {}, knownRelics: [], studied: [], lore: [], research: {}, glyphs: [], familiar: {},
    quests: [], trophies: [], hearts: { owned: {}, set: null },
  };
}

/** All of these refer to locations on one particular map. Wildsong grounds and field bearings are added on first use. */
export function createZoneProgress() {
  return { attuned: [], probed: [], leads: [], remains: [], inscriptions: [], shut: [], countries: [] };
}

export const ZONE_PROGRESS_KEYS = Object.freeze([...Object.keys(createZoneProgress()), 'wonders', 'bearings']);

/**
 * The insight an expedition's tally earns:
 * `{ places, explored, lore, studied, depth, proofInsight?, wake, total }` (`depth`: G14; `lore`, `studied`: W13;
 * `wake`: the Wake boost, the whole points in the tally's `boost`, which is kept in hundredths).
 * @param {{ places: number, explored: number, lore?: number, studied?: number, deepest?: number, proofInsight?: number, boost?: number }} t
 */
export function insightFor(t) {
  const out = {
    places: t.places * INSIGHT.place,
    explored: t.explored * INSIGHT.explored,
    lore: (t.lore ?? 0) * INSIGHT.lore,
    studied: (t.studied ?? 0) * INSIGHT.studied,
    depth: (t.deepest ?? 0) * INSIGHT.tier,
    ...(t.proofInsight ? { proofInsight: t.proofInsight } : {}),
    wake: Math.floor((t.boost ?? 0) / 100),
  };
  out.total = out.places + out.explored + out.lore + out.studied + out.depth + out.wake + (out.proofInsight ?? 0);
  return out;
}

/** Can the upgrade `id` be bought now? (changes nothing) */
export function checkBuy(game, id) {
  if (typeof id !== 'string' || !Object.hasOwn(UPGRADES, id)) return { ok: false, reason: 'unknownUpgrade' };
  if (game.expedition?.status === 'active') return { ok: false, reason: 'onExpedition' };
  const cost = nextCost(game.progress.upgrades, id);
  if (cost === null) return { ok: false, reason: 'maxed' };
  if (game.progress.insight < cost) return { ok: false, reason: 'tooCostly', cost };
  return { ok: true, cost };
}

/**
 * Buy the next level of `id`. Returns `{ ok: true, event }` with an
 * `upgraded { id, level, cost, insight }` event, or `{ ok: false, reason }`
 * having changed nothing.
 */
export function buyUpgrade(game, id) {
  const v = checkBuy(game, id);
  if (!v.ok) return v;
  const p = game.progress;
  p.insight -= v.cost;
  p.upgrades[id] = levelOf(p.upgrades, id) + 1;
  return { ok: true, event: { type: 'upgraded', id, level: p.upgrades[id], cost: v.cost, insight: p.insight } };
}

/**
 * The sanctuary's upgrade list: `[{ id, def, level, max, cost, now, next, check }]`
 * in UPGRADE_IDS order. `now`/`next` are the effect at the current and the
 * next level (`next` null at the maximum); `check` is checkBuy's answer.
 */
export function upgradeView(game) {
  const levels = game.progress.upgrades;
  return UPGRADE_IDS.map((id) => {
    const level = levelOf(levels, id);
    const max = maxLevel(id);
    return {
      id, def: UPGRADES[id], level, max, cost: nextCost(levels, id),
      now: effectAt(id, level), next: level < max ? effectAt(id, level + 1) : null,
      check: checkBuy(game, id),
    };
  });
}
