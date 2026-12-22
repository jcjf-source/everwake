/**
 * The Workshop (W13; design: docs/EXPLORATION_REWORK.md §10.1): research
 * at the sanctuary between expeditions, from what the player brought home.
 *
 *   game.progress.research = { project: level }   (player persistent state: kept through death)
 *
 * **Projects** (data/research.js) are done level by level. A level takes
 * its `items` from the pack (materials, anomaly samples) and needs the
 * lore, earlier research and known relics it names (those are kept). A
 * project's tool or effect is in force from the next set-out
 * (systems/tools.js derives them from the levels done).
 *
 * **Studies:** a relic carried whose catch isn't known can be studied: it
 * becomes known (systems/relics.js revealRelic) and stays carried. An
 * anomaly sample in the pack whose kind isn't studied yet can be studied:
 * the sample is used up and the kind is studied (systems/anomalies.js
 * studyAnomaly), with a journal entry, as at a field's heart.
 *
 * Like crafting (systems/crafting.js), research is not a turn: the turn
 * pipeline refuses actions between expeditions, and main.js autosaves
 * straight after. Every check changes nothing.
 *
 * Simulation only (no DOM).
 */
import { PROJECTS, PROJECT_IDS, projectDef, SAMPLES, sampleKindOf, BEARING } from '../data/research.js';
import { ITEM_IDS } from '../data/items.js';
import { relicDef } from '../data/relics.js';
import { ANOMALIES } from '../data/anomalies.js';
import { countOf, removeItem } from './inventory.js';
import { researchLevelOf } from './tools.js';
import { revealRelic, isRelicKnown } from './relics.js';
import { isStudied, studyAnomaly } from './anomalies.js';
import { checkBearing, openBearings } from './fieldBearings.js';

const between = (game) => game.expedition?.status !== 'active';

/** Permanent structures visible in both the clearing and the opening painting. */
export function buildingsOf(game) {
  return PROJECT_IDS.filter((id) => PROJECTS[id].building && researchLevelOf(game, id) > 0);
}

/**
 * What the next level of project `id` needs, and what the player has:
 * `[{ kind: 'item', id, need, have } | { kind: 'lore', need, have }
 *   | { kind: 'research', id, need: 1, have: 0 | 1 } | { kind: 'knownRelics', need, have }]`,
 * or null when every level is done.
 */
export function needsOf(game, id) {
  const def = projectDef(id);
  const level = researchLevelOf(game, id);
  if (!def || level >= def.levels.length) return null;
  const want = def.levels[level];
  const out = [];
  for (const item of ITEM_IDS) {
    if (want.items[item]) out.push({ kind: 'item', id: item, need: want.items[item], have: countOf(game.player.inventory, item) });
  }
  if (want.lore) out.push({ kind: 'lore', need: want.lore, have: (game.progress.lore ?? []).length });
  for (const r of want.research) out.push({ kind: 'research', id: r, need: 1, have: researchLevelOf(game, r) > 0 ? 1 : 0 });
  if (want.knownRelics) out.push({ kind: 'knownRelics', need: want.knownRelics, have: (game.progress.knownRelics ?? []).length });
  return out;
}

/**
 * Can the next level of project `id` be done now? (changes nothing)
 * Refusals, in order: `unknownProject`, `onExpedition`, `done` (every
 * level done), `missing` (with `missing`: the needs not met, as needsOf).
 */
export function checkResearch(game, id) {
  if (!projectDef(id)) return { ok: false, reason: 'unknownProject' };
  if (!between(game)) return { ok: false, reason: 'onExpedition' };
  const needs = needsOf(game, id);
  if (!needs) return { ok: false, reason: 'done' };
  const missing = needs.filter((n) => n.have < n.need);
  if (missing.length) return { ok: false, reason: 'missing', missing };
  return { ok: true };
}

/**
 * Do the next level of project `id`: the items it takes leave the pack.
 * Returns `{ ok: true, event }` with `researched { project, level, levels,
 * tool?, effect?, spent }`, or the refusal, having changed nothing.
 */
export function doResearch(game, id) {
  const v = checkResearch(game, id);
  if (!v.ok) return v;
  const def = PROJECTS[id];
  const level = researchLevelOf(game, id);
  const spent = { ...def.levels[level].items };
  for (const [item, n] of Object.entries(spent)) removeItem(game.player.inventory, item, n);
  (game.progress.research ??= {})[id] = level + 1;
  const event = { type: 'researched', project: id, level: level + 1, levels: def.levels.length, spent };
  if (def.tool) event.tool = def.tool;
  if (def.effect) event.effect = def.effect;
  return { ok: true, event };
}

/** The studies open now: relics carried with an unknown catch, then samples of kinds not yet studied (`{ relic } | { sample }`). */
export function studiesOf(game) {
  const out = [];
  const seen = new Set();
  for (const r of game.player.relics ?? []) {
    if (!seen.has(r.id) && !isRelicKnown(game, r.id)) {
      seen.add(r.id);
      out.push({ relic: r.id });
    }
  }
  for (const [kind, item] of Object.entries(SAMPLES)) {
    if (countOf(game.player.inventory, item) > 0 && !isStudied(game, kind)) out.push({ sample: item });
  }
  return out;
}

/**
 * Can `target` (`{ relic: id }` or `{ sample: item }`) be studied now?
 * Refusals: `badTarget`, `onExpedition`, `notCarried`, `known`.
 */
export function checkStudy(game, target) {
  const relic = target?.relic;
  const sample = target?.sample;
  if (relic !== undefined ? !relicDef(relic) : !sampleKindOf(sample)) return { ok: false, reason: 'badTarget' };
  if (!between(game)) return { ok: false, reason: 'onExpedition' };
  if (relic !== undefined) {
    if (!(game.player.relics ?? []).some((r) => r.id === relic)) return { ok: false, reason: 'notCarried' };
    if (isRelicKnown(game, relic)) return { ok: false, reason: 'known' };
    return { ok: true };
  }
  if (countOf(game.player.inventory, sample) < 1) return { ok: false, reason: 'notCarried' };
  if (isStudied(game, sampleKindOf(sample))) return { ok: false, reason: 'known' };
  return { ok: true };
}

/**
 * Study `target`. Returns `{ ok: true, events }`: `studied { relic }` and
 * `relicRevealed`, or `studied { sample, kind }` and `anomalyStudied`
 * (also written to the journal). Or the refusal, having changed nothing.
 */
export function study(game, target) {
  const v = checkStudy(game, target);
  if (!v.ok) return v;
  if (target.relic !== undefined) {
    const revealed = revealRelic(game, target.relic);
    return { ok: true, events: [{ type: 'studied', relic: target.relic }, ...(revealed ? [revealed] : [])] };
  }
  const kind = sampleKindOf(target.sample);
  removeItem(game.player.inventory, target.sample, 1);
  const studiedEvents = studyAnomaly(game, kind, game.world.sanctuary);
  game.journal?.record(studiedEvents, game.clock.turn);
  return { ok: true, events: [{ type: 'studied', sample: target.sample, kind }, ...studiedEvents] };
}

/** The anomaly sample the next level lacks and how to look for it: `{ kind, item, cost, from, bearing, check }`, or null. */
function sampleSought(game, needs) {
  const lack = needs?.find((n) => n.kind === 'item' && n.have < n.need && sampleKindOf(n.id));
  if (!lack) return null;
  const kind = sampleKindOf(lack.id);
  return {
    kind, item: lack.id, cost: BEARING.cost, from: game.world.sanctuary ?? null,
    bearing: openBearings(game).find((b) => b.kind === kind) ?? null, check: checkBearing(game, kind),
  };
}

/**
 * The Workshop list: `{ projects, studies }`. `projects`: `[{ id, def,
 * level, max, needs, check, sample }]` in PROJECT_IDS order (`needs` null when
 * done; `sample`: `sampleSought`); `studies`: `[{ target, check }]`.
 */
export function researchView(game) {
  return {
    projects: PROJECT_IDS.map((id) => {
      const needs = needsOf(game, id);
      return {
        id, def: PROJECTS[id], level: researchLevelOf(game, id), max: PROJECTS[id].levels.length,
        needs, check: checkResearch(game, id), sample: sampleSought(game, needs),
      };
    }),
    studies: studiesOf(game).map((target) => ({ target, check: checkStudy(game, target) })),
  };
}

/** Problem with saved research (`{ project: level }`), or null. */
export function researchProblem(research) {
  if (!research || typeof research !== 'object' || Array.isArray(research)) return 'research must be an object';
  for (const [id, level] of Object.entries(research)) {
    const def = projectDef(id);
    if (!def) return `unknown research ${id}`;
    if (!Number.isInteger(level) || level < 1 || level > def.levels.length) return `research ${id} has impossible level ${level}`;
  }
  return null;
}

/** An anomaly kind's name, for the text of a sample study. */
export const sampleKindName = (item) => ANOMALIES[sampleKindOf(item)]?.name ?? item;
