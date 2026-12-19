/**
 * The keepers of the stair's seals (data/enemies.js `keeper`,
 * data/expeditionTuning.js KEEPERS): three lesser wardens, each holding a
 * fallen keep (a great ruin: world/enemyPlacement.js `keeperSites`) as its
 * guard. A keeper that falls stays fallen, like any enemy the world placed
 * (systems/enemies.js), and its seal with it: how many seals are broken is
 * read from the roster, and nothing more is saved.
 *
 *  - The stair can't be gone down (data/events/pass.js: `requires.seals`)
 *    until KEEPERS.needed keepers have fallen, or all there are in a world
 *    that holds fewer (a small map: none, and the stair is as it was).
 *  - With every keeper fallen, where that is more than were needed, the
 *    Stair-warden comes to its fight short of KEEPERS.wardenHurt of its
 *    health (`wardenHealth`, systems/sites.js): the seal that was not needed
 *    is worth breaking. (A world with only as many keepers as are needed
 *    has no seal to spare, and its warden is whole.)
 *  - The warden takes up the keepers' marks in its second phase (data/enemies.js
 *    ASPECTS): the mark of a keeper that has fallen is cracked, and weaker
 *    (`crackedSeals`, systems/battleFlow.js startBattle).
 *  - The keeps are known from the first day, as the pass is (`knowKeeps`,
 *    core/game.js): pinned on the map, so the three are journeys to plan,
 *    not places to stumble on.
 *
 * Simulation only (no DOM).
 */
import { ASPECTS, ASPECT_IDS, ENEMY_TYPES } from '../data/enemies.js';
import { KEEPERS } from '../data/expeditionTuning.js';

/** Is an enemy of type `id` a keeper of the stair's seals? */
export const isKeeper = (id) => !!ENEMY_TYPES[id]?.keeper;

/** Placed keepers live behind their doors. Their original spawn hex remains in saves. */
export const inKeep = (enemy) => !!enemy?.site && !enemy.transient && isKeeper(enemy.type);

/** The seal carried by this keeper and carved over its door. */
export const keeperMark = (type) => ASPECT_IDS.find((id) => ASPECTS[id].keeper === type);

/** The keepers the world placed, fallen or not, in roster order: `[{ id, type, site, health, … }]`. */
export const keepersOf = (game) => (game?.enemies?.list ?? []).filter(inKeep);

/**
 * The stair's seals: `{ won, of, needed }`. `won`: the keepers fallen; `of`:
 * how many the world holds; `needed`: how many must fall before the stair
 * can be gone down (KEEPERS.needed, or all of them where there are fewer).
 */
export function sealsOf(game) {
  const all = keepersOf(game);
  return { won: all.filter((e) => e.health <= 0).length, of: all.length, needed: Math.min(KEEPERS.needed, all.length) };
}

/** Has every keeper fallen, and were there more of them than had to? (The spare seal is broken.) */
export function spareSealBroken(game) {
  const s = sealsOf(game);
  return s.of > s.needed && s.won >= s.of;
}

/** Both the initial battle and its opening shot recognize the wound from the spare seal. */
export const woundedHealth = max => Math.max(1, max - Math.round(max * KEEPERS.wardenHurt));
export const wardenHealth = (game, maxHealth) => spareSealBroken(game) ? woundedHealth(maxHealth) : maxHealth;

/** The marks of the seals broken (data/enemies.js ASPECTS ids): all but those whose keeper still stands. */
export const crackedSeals = (game) => ASPECT_IDS.filter((a) => !keepersOf(game).some((e) => e.type === ASPECTS[a].keeper && e.health > 0));

/** The keeps still held, as the world's own sites: `[{ q, r, … }]` (a keeper's `site` is its ruin's hex). */
export const keepsHeld = (game) => keepersOf(game).filter((e) => e.health > 0).map((e) => game.world.poiAt(e.site)).filter(Boolean);
