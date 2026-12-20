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
 *  - **Sealed ground** (data/expeditionTuning.js SEALED; `sealedCountries`):
 *    the land beyond the first keep is held by the seals. A beast whose home
 *    lies there hits harder and keeps raising its block (`sealedFoe`,
 *    systems/bands.js enemyAttackOf, systems/battleFlow.js startBattle) until
 *    enough seals are broken. Read from the roster and the seed, like the
 *    seals: nothing more is saved.
 *
 * Simulation only (no DOM).
 */
import { ASPECTS, ASPECT_IDS, ENEMY_TYPES, ownNumbers } from '../data/enemies.js';
import { COUNTRIES } from '../data/countries.js';
import { KEEPERS, SEALED } from '../data/expeditionTuning.js';
import { keeperSites } from '../world/enemyPlacement.js';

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

/** Only the keepers at their own gates gain Rage, never a borrowed Hollow Coin keeper. */
export const keeperRage = (game, enemy) => inKeep(enemy) ? sealsBroken(game) * KEEPERS.ragePerSeal : 0;

// ---------------------------------------------------------------- sealed ground

/** Per world: the countries of its keeps, the first keep's first (world/enemyPlacement.js keeperSites). */
const keepCountries = new WeakMap();
function countriesOfKeeps(world) {
  let list = keepCountries.get(world);
  if (!list) {
    list = world?.pass ? keeperSites(world.seedNumber, world).map((p) => world.countryAt(p)) : [];
    keepCountries.set(world, list);
  }
  return list;
}

/** The keeper on initially open ground stays the same however the seals fall. */
export function unsealedKeeper(game) {
  if (!game.world?.pass) return null;
  const first = countriesOfKeeps(game.world)[0];
  return keepersOf(game).find((k) => game.world.countryAt(k.site) === first) ?? null;
}

/**
 * The seals broken as the fight under way began (or now, out of a fight): a keeper that falls in a fight breaks
 * its seal when the fight is over, so the strength of the foes beside it does not change under the player (or
 * under a save of the fight: systems/battleFlow.js battleFitProblem).
 */
function sealsBroken(game) {
  const b = game.battle;
  const inFight = b ? new Set([...b.enemies(), ...(b.reserve?.() ?? [])].map((e) => e.id)) : null;
  return keepersOf(game).filter((e) => e.health <= 0 && !inFight?.has(e.id)).length;
}

/**
 * The countries sealed now (SEALED), as a set of ids. Never the Inner Wilds or the first keep's country.
 * Open after SEALED.mid seals: the rest of the Mid Wilds, and any country that holds a keep (so the next keep
 * is never behind a seal still to break). After SEALED.deep: the rest. Never more seals than the world holds
 * keepers, and none in a world with no keeps.
 */
export const sealedCountries = (game) => sealedWith(game.world, sealsBroken(game));

function opensAt(c, keeps) {
  if (!keeps.length || c.tier === 'inner' || c.id === keeps[0]) return 0;
  return Math.min(c.tier === 'mid' || keeps.includes(c.id) ? SEALED.mid : SEALED.deep, keeps.length);
}

/** Remaining keeper victories by country, including zero for open ground. */
export function sealsRemaining(game) {
  const keeps = countriesOfKeeps(game.world);
  const won = sealsBroken(game);
  return new Map(COUNTRIES.map((c) => [c.id, Math.max(0, opensAt(c, keeps) - won)]));
}

/** The countries of `world` sealed with `won` seals broken (`sealedCountries`'s rule). */
export function sealedWith(world, won) {
  const keeps = countriesOfKeeps(world);
  const out = new Set();
  for (const c of COUNTRIES) {
    if (won < opensAt(c, keeps)) out.add(c.id);
  }
  return out;
}

/** The countries the `won`-th seal broken opens: sealed with one fewer, and not with it. In COUNTRIES' order. */
export const openedBy = (world, won) => {
  const after = sealedWith(world, won);
  return [...sealedWith(world, won - 1)].filter((id) => !after.has(id));
};

/** Is the country hex `h` lies in sealed now? */
export const isSealedAt = (game, h) => {
  const c = game.world.countryAt?.(h);
  return !!c && sealedCountries(game).has(c);
};

/** Is `enemy` (`{ type, home }`) one of sealed ground's: at home there, and not a keeper, a lord, the Stair-warden or the Hound? */
export const sealedFoe = (game, enemy) => !!enemy?.home && !ownNumbers(enemy.type) && !ENEMY_TYPES[enemy.type]?.hunter && isSealedAt(game, enemy.home);
