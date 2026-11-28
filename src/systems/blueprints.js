/**
 * Blueprints (G12; design: docs/EXPEDITION_REWORK.md §4, README decision
 * 19): the permanent recipes for charged battle cards,
 * `game.progress.blueprints: [id]` in the order they were learned.
 *
 * - A new game knows BLUEPRINTS.start (data/expeditionTuning.js: Herbal Surge and
 *   Piercing Thrust). They are *player persistent state*: kept
 *   through a defeat and every return, like insight.
 * - Reading a shrine may teach one you don't know (a seeded chance per
 *   shrine, world/poiPlacement.js shrineLesson), and a Deep Frontier ruin's
 *   find table holds rare `{ blueprint: true }` entries. Either picks, by a
 *   seeded hash, among the blueprints not yet known whose card tier is at
 *   most the place's distance tier (Inner Wilds 1, Mid Wilds 2, Deep
 *   Frontier 3). With nothing left to learn, nothing is learned.
 * - Learning gives a `blueprintLearned { blueprint, at, poi, name }` event:
 *   the journal keeps it (where it was learned) and the tally counts it.
 * - G13 crafts from known blueprints (systems/crafting.js).
 *
 * Simulation only (no DOM).
 */
import { CHARGED_CARD_IDS, battleCardDef, isChargedCard } from '../data/battleCards.js';
import { BLUEPRINTS } from '../data/expeditionTuning.js';

/** The blueprints a new game knows (a copy). */
export const startingBlueprints = () => [...BLUEPRINTS.start];

/** The blueprints known now, in the order learned. */
export const knownBlueprints = (game) => game.progress.blueprints ?? startingBlueprints();

/** Is the blueprint for `id` known? */
export const knowsBlueprint = (game, id) => knownBlueprints(game).includes(id);

/**
 * The blueprints a place of distance tier `tierIndex` (0 inner, 1 mid,
 * 2 deep) could teach now: not yet known, card tier ≤ tierIndex + 1, in
 * CHARGED_CARD_IDS order.
 */
export function learnableBlueprints(game, tierIndex) {
  const known = knownBlueprints(game);
  return CHARGED_CARD_IDS.filter((id) => !known.includes(id) && battleCardDef(id).tier <= tierIndex + 1);
}

/** The blueprint hash `u32` picks among the learnable ones, or null if none is left. */
export function pickBlueprint(game, tierIndex, u32) {
  const options = learnableBlueprints(game, tierIndex);
  return options.length ? options[(u32 >>> 0) % options.length] : null;
}

/**
 * Learn blueprint `id` at the POI `poi` (`{ q, r, type, name }`). Returns the
 * `blueprintLearned` event, or null if it is already known.
 */
export function learnBlueprint(game, id, poi) {
  if (!isChargedCard(id) || knowsBlueprint(game, id)) return null;
  game.progress.blueprints = [...knownBlueprints(game), id];
  return { type: 'blueprintLearned', blueprint: id, at: { q: poi.q, r: poi.r }, poi: poi.type, name: poi.name };
}

/** Problem with a saved list of blueprints, or null: charged card ids, each once. */
export function blueprintsProblem(list) {
  if (!Array.isArray(list)) return 'blueprints must be a list';
  const seen = new Set();
  for (const id of list) {
    if (!isChargedCard(id)) return `unknown blueprint ${id}`;
    if (seen.has(id)) return `blueprint ${id} is listed twice`;
    seen.add(id);
  }
  return null;
}
