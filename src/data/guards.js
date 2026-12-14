/**
 * Site guards: which kinds of site are held, how often, and by what.
 * Gameplay data only: placing them is world/enemyPlacement.js, how they
 * behave systems/enemies.js, and what using a held site does
 * systems/pois.js.
 *
 * A **guard** holds one site. It stands beside it, never notices you and
 * never leaves: the fight starts only when you use the site while its
 * guard lives. So a guard is something to look at, weigh, and come back
 * for, where a roaming beast is something that comes for you.
 *
 * Per kind of site:
 *  - `share`: the share of such sites that are held, by distance tier
 *    (inner, mid, deep). Few near home, most far out;
 *  - `who`: by tier, `[weight, { type }]` (data/items.js pickWeighted). A
 *    roaming type's `from` (data/enemies.js) is for roaming only: a bear
 *    can hold a cave in the Inner Wilds, and is then something to come
 *    back for. A type that never roams (the warden husk) holds no site in
 *    a tier that ends before its `from`: no husk in the Inner Wilds.
 * Waystones (their hold is their fight), anomalies and the pass (its
 * guardian is its own) are never held this way.
 *
 * A guard is stronger than a roaming one of its kind (`GUARD`).
 *
 * `GUARD_FROM`: no guard stands nearer the sanctuary than this, so the
 * first sites out of the gate are free.
 */
import { ENEMY_TYPES } from './enemies.js';
import { TIERS } from './expeditionTuning.js';

export const GUARD_FROM = 5;

/**
 * What holding a site makes of an enemy: its maximum health is its usual
 * one (its type's and its tier's) times `health`, and it strikes with
 * `attack` more (systems/bands.js). A guard is the one of its kind that
 * took the place and kept it, and it is the fight you choose, so it can
 * be more than the ones that come for you.
 */
export const GUARD = Object.freeze({ health: 1.3, attack: 3 });

const who = (...list) => Object.freeze(list.map(([type, weight]) => Object.freeze([weight, Object.freeze({ type })])));
const kind = (share, inner, mid, deep) => Object.freeze({ share: Object.freeze(share), who: Object.freeze({ inner, mid, deep }) });

export const SITE_GUARDS = Object.freeze({
  ruins: kind([0.5, 0.8, 0.9],
    who(['skeleton', 1]),
    who(['skeleton', 3], ['husk', 2]),
    who(['skeleton', 2], ['husk', 3])),
  cave: kind([0.35, 0.6, 0.75],
    who(['wolf', 4], ['adder', 2], ['bear', 1]),
    who(['bear', 3], ['wolf', 2]),
    who(['bear', 3], ['wisp', 2])),
  camp: kind([0.25, 0.45, 0.6],
    who(['crows', 3], ['wolf', 2], ['boar', 2]),
    who(['wolf', 3], ['boar', 2], ['crows', 1]),
    who(['wolf', 2], ['bear', 2], ['skeleton', 2])),
  shrine: kind([0.2, 0.45, 0.6],
    who(['adder', 3], ['skeleton', 1]),
    who(['wisp', 3], ['skeleton', 2]),
    who(['wisp', 3], ['husk', 3])),
  chest: kind([0.2, 0.4, 0.55],
    who(['adder', 3], ['crows', 2]),
    who(['adder', 2], ['skeleton', 2]),
    who(['skeleton', 3], ['wisp', 1])),
});

/** Problems with the guard tables (empty if valid). */
export function validateSiteGuards(tables = SITE_GUARDS) {
  const problems = [];
  for (const [site, t] of Object.entries(tables)) {
    if (!Array.isArray(t.share) || t.share.length !== 3 || t.share.some((x) => !(x >= 0 && x <= 1))) problems.push(`${site}: share must be three shares, inner to deep`);
    for (const tier of ['inner', 'mid', 'deep']) {
      const list = t.who?.[tier];
      if (!Array.isArray(list) || list.length === 0) { problems.push(`${site} ${tier}: needs someone to hold it`); continue; }
      for (const [weight, { type }] of list) {
        if (!Number.isInteger(weight) || weight < 1) problems.push(`${site} ${tier}: weights are integers >= 1`);
        const def = ENEMY_TYPES[type];
        if (!def) problems.push(`${site} ${tier}: unknown enemy ${type}`);
        else if (def.hunter || def.guardian) problems.push(`${site} ${tier}: ${type} is never a site guard`);
        // A type that never roams keeps to its own country (data note `who`).
        else if (!Object.keys(def.habitat ?? {}).length && (def.from ?? 0) >= (TIERS[TIERS.findIndex((t) => t.id === tier) + 1]?.from ?? Infinity)) problems.push(`${site} ${tier}: ${type} lives further out`);
      }
    }
  }
  return problems;
}
