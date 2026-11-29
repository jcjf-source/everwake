/**
 * Permanent progression (Task 12): insight, the currency earned by
 * exploring, and the upgrades it buys at the sanctuary.
 *
 *   game.progress = { insight, upgrades: { id: level }, history: [report…], blueprints: [id], prepared: { card: n },
 *                     knownRelics: [id], attuned: [hex] }
 * (`attuned`: the waystones attuned in this world, W09, systems/waystones.js;
 * `studied`, `probed`: anomaly kinds studied and hexes probed, W11, systems/anomalies.js;
 * `lore`, `leads`, `remains`: lore fragments read, leads held and the remains of the last defeat,
 * W12, systems/leads.js.)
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
 * Insight rewards discovery more than fighting: hexes newly mapped, places
 * discovered and explored, and only then enemies defeated (INSIGHT). An
 * expedition earns the same insight whether it ends in a return or a
 * defeat; what a defeat costs is the pack (systems/expedition.js).
 *
 * Upgrades are bought only between expeditions (at the sanctuary screen),
 * so they take effect from the next expedition's start. Their effects are
 * derived from the levels owned (data/upgrades.js `effectsOf`).
 * Simulation only (no DOM).
 */
import { UPGRADES, UPGRADE_IDS, levelOf, maxLevel, nextCost, effectAt } from '../data/upgrades.js';
import { startingBlueprints } from './blueprints.js';

/** Insight per thing achieved on an expedition. */
export const INSIGHT = Object.freeze({
  /** One insight per this many hexes first mapped (rounded down). */
  hexesPerPoint: 5,
  /** Per place (POI) discovered. */
  place: 5,
  /** Per use of a place (a search, an opened chest, a read shrine). */
  explored: 2,
  /** Per enemy defeated. */
  enemy: 3,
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
  return { insight: 0, upgrades: {}, history: [], blueprints: startingBlueprints(), prepared: {}, knownRelics: [], attuned: [], studied: [], probed: [], lore: [], leads: [], remains: null };
}

/**
 * The insight an expedition's tally earns:
 * `{ mapping, places, explored, enemies, depth, total }` (`depth`: G14).
 * @param {{ mapped: number, places: number, explored: number, defeated: Record<string, number>, deepest?: number }} t
 */
export function insightFor(t) {
  const kills = Object.values(t.defeated ?? {}).reduce((a, b) => a + b, 0);
  const out = {
    mapping: Math.floor(t.mapped / INSIGHT.hexesPerPoint),
    places: t.places * INSIGHT.place,
    explored: t.explored * INSIGHT.explored,
    enemies: kills * INSIGHT.enemy,
    depth: (t.deepest ?? 0) * INSIGHT.tier,
  };
  out.total = out.mapping + out.places + out.explored + out.enemies + out.depth;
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
