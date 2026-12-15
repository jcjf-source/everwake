/**
 * The event engine (W01; design: docs/EXPLORATION_REWORK.md §6). Pure
 * functions over an event set (data/events.js) and an **event context**:
 * which event a site gets, which of its options the player can take, and
 * what taking one does.
 *
 * Nothing here changes the game. Resolving an option returns the outcome's
 * text and a copy of its effects. Applying them (giving items, starting a
 * battle, following a chain) belongs to the tasks that connect events to
 * sites (W03 onwards), so the engine can be tested and reused without a
 * game, the same way battle.js is.
 *
 * Randomness comes in as a `u32` (a seeded hash, as for POI finds and
 * loot: world/poiPlacement.js), never Math.random(), so the same site and
 * seed always give the same event and the same outcome.
 *
 * The **context** is a plain object, so tests and the simulation can build
 * one without a game:
 *   { items: { id: n }, health, wake, tools: [id], relics: [id], knowledge: [id] }
 * `eventContextOf(game)` builds it from a game; `relics` are the slotted
 * ones (W04). Tools (W13), knowledge (W11–W12) and the Wake (W06) don't
 * exist yet, so it reads them where those tasks will keep them and treats
 * them as none until then.
 */
import { REQUIREMENT_KINDS } from '../data/events.js';
import { toolsOf } from './tools.js';
import { sealsOf } from './keepers.js';

/** @typedef {{ items: Record<string, number>, health: number, wake: number, tools: string[], relics: string[], knowledge: string[] }} EventContext */

/** An event context from a game (see the module note for what it reads). */
export function eventContextOf(game) {
  const list = (v) => (Array.isArray(v) ? [...v] : []);
  return {
    items: { ...(game.player?.inventory?.items ?? {}) },
    health: game.player?.health ?? 0,
    wake: game.expedition?.wake ?? 0,
    // Heartfall: a Wakestorm coming, and the Heart carried (systems/heartfall.js).
    storm: !!game.expedition?.wakestorm && !game.expedition.wakestorm.struck,
    heart: game.expedition?.heart?.kind ?? null,
    // W13: the tools researched (systems/tools.js, from game.progress.research).
    tools: toolsOf(game),
    // W04: the relics slotted (game.player.relics: [{ id, slotted }]); one only carried does nothing.
    relics: list(game.player?.relics).filter((r) => r && r.slotted).map((r) => r.id),
    // W12: lore fragments read count as knowledge (data/lore.js ids).
    knowledge: [...list(game.progress?.knowledge), ...list(game.progress?.lore)],
    // The stair's seals (systems/keepers.js): the keepers fallen, and how many the world holds.
    seals: sealsOf(game),
  };
}

/** How much likelier an event that names the country it is drawn in is than one that could be anywhere (data/events.js `countries`). */
export const COUNTRY_WEIGHT = 4;

/** Weighted pick by a uint32 (weights summed, `u32 % total`), as data/items.js pickWeighted. */
function pickIndex(weights, u32) {
  const total = weights.reduce((n, w) => n + w, 0);
  let pick = (u32 >>> 0) % total;
  for (let i = 0; i < weights.length; i++) {
    if (pick < weights[i]) return i;
    pick -= weights[i];
  }
  return weights.length - 1;
}

/**
 * The events a site could get, in set order.
 * `used`: ids of events already met this expedition (not repeated while
 * others fit); `seenUnique`: unique events already met in this world
 * (never again). Follow-ups are never drawn, nor `manual` events (opened
 * by a rule of their own: the camp), nor `heart` ones (the last room of a
 * site with rooms: systems/sites.js).
 * @param {{ list: readonly object[] }} set
 * `expedition`: the expedition's number (an event with `minExpedition` waits for it; 1 when not given).
 * @param {{ site: string, tier: string, wake?: number, used?: Iterable<string>, seenUnique?: Iterable<string>, expedition?: number }} where
 */
export function eventCandidates(set, { site, tier, wake = 0, used = [], seenUnique = [], anomaly = null, country = null, expedition = 1 }) {
  const usedIds = new Set(used);
  const uniqueIds = new Set(seenUnique);
  const fits = set.list.filter((d) => !d.followUp && !d.manual && !d.heart
    && d.sites.includes(site) && d.tiers.includes(tier)
    // W11: at an anomaly's heart, only its own kind's events.
    && (anomaly === null || d.anomaly === undefined || d.anomaly === anomaly)
    && (d.countries === undefined || d.countries.includes(country))
    && (d.minWake === undefined || wake >= d.minWake)
    && (d.maxWake === undefined || wake <= d.maxWake)
    && (d.minExpedition === undefined || expedition >= d.minExpedition)
    && !(d.unique && uniqueIds.has(d.id)));
  const fresh = fits.filter((d) => !usedIds.has(d.id));
  // When every fitting event has been met this expedition, repeats are
  // allowed (unique ones still never come back), so a site always gets one.
  return fresh.length ? fresh : fits.filter((d) => !d.unique);
}

/**
 * The id of the event a site gets, drawn by `u32` from eventCandidates
 * (weighted by `weight`, default 1), or null if no event fits.
 */
export function drawEvent(set, where, u32) {
  const candidates = eventCandidates(set, where);
  if (candidates.length === 0) return null;
  return candidates[pickIndex(candidates.map((d) => (d.weight ?? 1) * (d.countries ? COUNTRY_WEIGHT : 1)), u32)].id;
}

/**
 * What an option still needs, as a list (empty when it can be taken):
 * `{ kind: 'tool' | 'relic' | 'knowledge', id }`,
 * `{ kind: 'items', id, need, have }`, `{ kind: 'minHealth' | 'minWake', need, have }`, `{ kind: 'noHeart', id }`
 * or `{ kind: 'seals', need, have, of }`.
 * @param {object} option
 * @param {EventContext} ctx
 */
export function missingFor(option, ctx) {
  const missing = [];
  const req = option.requires ?? {};
  for (const kind of REQUIREMENT_KINDS) {
    if (!Object.hasOwn(req, kind)) continue;
    const v = req[kind];
    if (kind === 'items') {
      for (const [id, need] of Object.entries(v)) {
        const have = Object.hasOwn(ctx.items, id) ? ctx.items[id] : 0;
        if (have < need) missing.push({ kind, id, need, have });
      }
    } else if (kind === 'minHealth') {
      if (ctx.health < v) missing.push({ kind, need: v, have: ctx.health });
    } else if (kind === 'minWake') {
      // Heartfall: a Heart sleeps until the Wake opens it (a Wakestorm coming opens it too: `ctx.storm`).
      if (ctx.wake < v && !ctx.storm) missing.push({ kind, need: v, have: ctx.wake });
    } else if (kind === 'noHeart') {
      if (ctx.heart) missing.push({ kind, id: ctx.heart });
    } else if (kind === 'seals') {
      // That many keepers fallen, or all there are in a world that holds fewer (none: nothing is asked).
      const { won = 0, of = 0 } = ctx.seals ?? {};
      const need = Math.min(v, of);
      if (won < need) missing.push({ kind, need, have: won, of });
    } else {
      const owned = kind === 'tool' ? ctx.tools : kind === 'relic' ? ctx.relics : ctx.knowledge;
      if (!owned.includes(v)) missing.push({ kind, id: v });
    }
  }
  return missing;
}

/**
 * Every option of an event as the player sees it: `{ index, label, risk,
 * requires, available, missing, terms }` (`terms`: sureTerms). Unavailable options are still listed, so
 * the panel can show them greyed with what they need.
 */
export function optionsOf(event, ctx) {
  return event.options.map((o, index) => {
    const missing = missingFor(o, ctx);
    return { index, label: o.label, risk: o.risk ?? null, requires: o.requires ?? null, available: missing.length === 0, missing, terms: sureTerms(o) };
  });
}

/** The prizes an event can be marked with, best first (`prizeOf`). */
export const PRIZES = Object.freeze(['relic', 'gear', 'deck', 'card', 'supplies', 'materials', 'knowledge']);

const POOL_PRIZE = Object.freeze({ reliquary: 'relic', cache: 'gear', technique: 'deck', hone: 'deck', cut: 'deck', satchel: 'supplies', materials: 'materials' });

/** The prize one effect stands for (one of PRIZES), or null. */
function prizeOfEffect(e) {
  const [kind, v] = Object.entries(e)[0];
  switch (kind) {
    case 'reward': return POOL_PRIZE[v] ?? null;
    case 'relic': return 'relic';
    case 'teach': return 'deck';
    case 'card': case 'blueprint': return 'card';
    case 'heal': return 'supplies';
    case 'items': return Object.values(v).some((n) => n > 0) ? 'supplies' : null;
    case 'lore': case 'glyph': case 'inscription': case 'lead': case 'study': case 'reveal': return 'knowledge';
    default: return null;
  }
}

/**
 * What an event holds, for the mark shown on a way further in and on a
 * site whose kind is familiar: `{ prize, fight }`. `prize`: the best thing
 * any of its options can come to (one of PRIZES; null for none), following
 * its chains through `byId` (the set's events by id) when given; `fight`:
 * some way through it comes to a battle. True but incomplete, like a hint:
 * it says the best the place can pay, not what a given choice will.
 */
export function prizeOf(event, byId = null) {
  let best = null;
  let fight = false;
  const seen = new Set();
  const walk = (d) => {
    if (!d || seen.has(d.id)) return;
    seen.add(d.id);
    for (const o of d.options ?? []) for (const out of o.outcomes ?? []) for (const e of out.effects ?? []) {
      if ('battle' in e) fight = true;
      if ('chain' in e && byId) walk(byId[e.chain]);
      const p = prizeOfEffect(e);
      if (p && (best === null || PRIZES.indexOf(p) < PRIZES.indexOf(best))) best = p;
    }
  };
  walk(event);
  return { prize: best, fight };
}

/**
 * The terms of the fight an option is sure to start (data/battleModifiers.js
 * ids): those every one of its outcomes sets on a battle. Nothing for an
 * option that only may come to a fight, so no hidden outcome is given away.
 */
export function sureTerms(option) {
  const each = (option.outcomes ?? []).map((o) => (o.effects ?? []).find((e) => 'battle' in e)?.battle.modifiers ?? null);
  if (!each.length || each.some((m) => m === null)) return [];
  return each[0].filter((id) => each.every((m) => m.includes(id)));
}

/** A deep copy of a plain data value (effects are small JSON-shaped objects). */
const copy = (v) => (v && typeof v === 'object' ? JSON.parse(JSON.stringify(v)) : v);

/**
 * Take option `index` of `event`. Refuses without side effects when there
 * is no such option or it isn't available:
 *   `{ ok: false, reason: 'noOption' }` or `{ ok: false, reason: 'unmet', missing }`.
 * Otherwise picks one outcome by `u32` (weighted) and returns
 *   `{ ok: true, outcome, text, effects, chain }`:
 * the outcome's index, its text (or null), a copy of its effects in order,
 * and the follow-up event id its `chain` effect names (or null).
 */
export function resolveOption(event, index, ctx, u32) {
  const option = Number.isInteger(index) ? event.options[index] : undefined;
  if (!option) return { ok: false, reason: 'noOption' };
  const missing = missingFor(option, ctx);
  if (missing.length) return { ok: false, reason: 'unmet', missing };
  const outcome = pickIndex(option.outcomes.map((o) => o.weight), u32);
  const chosen = option.outcomes[outcome];
  const effects = chosen.effects.map(copy);
  const chainEffect = effects.find((e) => Object.hasOwn(e, 'chain'));
  return { ok: true, outcome, text: chosen.text ?? null, effects, chain: chainEffect ? chainEffect.chain : null };
}
