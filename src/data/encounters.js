/**
 * Encounters: the packs that roam the far country (PACKS, below), and the line-ups the Wake brings (systems/bands.js bandSpawns),
 * written by hand so that the fights it sends differ from each other and
 * from the lone beasts the world was generated with.
 *
 * A line-up is a list of enemy types that arrive together, the first on the
 * spawn's hex and the rest beside it. There is a table for each Wake band
 * that brings spawns and each distance tier (world/tiers.js):
 *  - `restless` (and nothing below it: the Quiet and Stirring land holds
 *    only its own beasts, one at a time): pairs whose patterns interlock: a
 *    husk's ward over an adder's bite, a boar's charge behind a flock;
 *  - `surging` (and Breaking): three at once.
 * A warden husk is worth two of anything else (data/enemies/types.js), so
 * it comes with one light enemy and never in a three: with a wisp, or two
 * others, no deck found in its tier won (tools/sim/battles.mjs).
 * Every table holds LINEUP_COUNT line-ups, a prime number, so that walking
 * through a table by any fixed stride meets all of them before one comes
 * round again (`lineupFor`): an expedition never meets the same line-up
 * twice within LINEUP_COUNT sites.
 *
 * Gameplay data only.
 */
import { ENEMY_TYPES } from './enemies.js';
import { TIERS } from './expeditionTuning.js';
import { COUNTRIES } from './countries.js';

/**
 * Packs: past the Inner Wilds some of the beasts that roam do not roam
 * alone (world/enemyPlacement.js places them, systems/enemies.js has them
 * hunt as one). When one notices you, all of it does; it keeps together, at
 * the pace of its slowest; and it comes to a fight whole.
 *  - `share`: the share of roaming beasts that lead a pack, by distance
 *    tier (inner, mid, deep);
 *  - `health`, `attack`: what one of a pack has: that share of its kind's
 *    usual health (its type's and its tier's), and its type's attack less
 *    that, with nothing more for the tier: far out, a lone beast hits the harder.
 *    Three whole beasts at once beat any deck found where they live
 *    (tools/sim/battles.mjs --wilds). One of a pack is never an elite;
 *  - `reach`: how near the wanderer (in hexes) the rest of a pack must be to
 *    come into the fight one of them starts.
 * PACKS: by country, `[weight, [types]]`, the leader first: where its own
 * kind would live alone, the pack lives. Each is a fight of its own: a
 * wight that must be finished while crows are at you, a swarm whose embers
 * set each other off. A pack's fight pays a technique (systems/sites.js).
 */
export const PACK = Object.freeze({ share: Object.freeze([0, 0.3, 0.4]), health: 0.6, attack: 1, reach: 4 });

const packs = (...rows) => Object.freeze(rows.map(([w, types]) => Object.freeze([w, Object.freeze(types)])));
export const PACKS = Object.freeze({
  emberwood: packs([3, ['wolf', 'wolf', 'wolf']], [2, ['rustantler', 'rustantler']], [1, ['rustantler', 'crows']]),
  drownmoor: packs([3, ['mirelurk', 'adder']], [2, ['adder', 'adder', 'adder']], [1, ['mirelurk', 'wisp']]),
  barrowdowns: packs([3, ['wight', 'crows', 'crows']], [2, ['wolf', 'wolf', 'wolf']], [2, ['wight', 'wight']]),
  ashlands: packs([4, ['cinderling', 'cinderling', 'cinderling']], [2, ['cinderling', 'crows']], [1, ['cinderling', 'cinderling']]),
  palereach: packs([3, ['rimewolf', 'rimewolf']], [3, ['rimewolf', 'rimewolf', 'rimewolf']], [1, ['rimewolf', 'crows']]),
  gloamwood: packs([3, ['gloamcap', 'wisp']], [2, ['gloamcap', 'gloamcap']], [2, ['gloamcap', 'adder', 'adder']]),
});

/** Line-ups in every table (a prime: see the header). */
export const LINEUP_COUNT = 5;

/** The Wake bands that have a table, lowest first. */
export const LINEUP_BANDS = Object.freeze(['restless', 'surging']);

const table = (rows) => Object.freeze(rows.map((r) => Object.freeze(r)));

export const LINEUPS = Object.freeze({
  restless: Object.freeze({
    inner: table([['wolf', 'wolf'], ['boar', 'crows'], ['adder', 'adder'], ['crows', 'wolf'], ['boar', 'adder']]),
    mid: table([['wolf', 'wolf'], ['boar', 'crows'], ['skeleton', 'adder'], ['husk', 'adder'], ['bear', 'crows']]),
    deep: table([['bear', 'wolf'], ['husk', 'wolf'], ['skeleton', 'skeleton'], ['wisp', 'crows'], ['boar', 'boar']]),
  }),
  surging: Object.freeze({
    inner: table([['wolf', 'wolf', 'wolf'], ['boar', 'crows', 'adder'], ['adder', 'adder', 'crows'], ['boar', 'wolf', 'wolf'], ['crows', 'crows', 'wolf']]),
    // (Further out every enemy is stronger already, so the third is a light one: the pair that matters, and something to deal with first.)
    mid: table([['wolf', 'wolf', 'crows'], ['husk', 'crows'], ['boar', 'crows', 'crows'], ['skeleton', 'adder', 'adder'], ['bear', 'crows', 'wolf']]),
    deep: table([['husk', 'skeleton'], ['bear', 'wolf', 'wolf'], ['skeleton', 'skeleton', 'adder'], ['bear', 'wisp'], ['wisp', 'wolf', 'adder']]),
  }),
});

/**
 * The line-up for visit `n` of an expedition (its count of sites explored)
 * in `band` and `tier`: the table walked from `start` by `stride` (both
 * from the expedition's seed, `stride` reduced to 1..LINEUP_COUNT−1), so
 * any LINEUP_COUNT visits in a row meet LINEUP_COUNT different line-ups.
 * @returns {readonly string[]}
 */
export function lineupFor(band, tier, n, start = 0, stride = 1) {
  const rows = LINEUPS[band]?.[tier];
  if (!rows) throw new RangeError(`no line-ups for ${band} in ${tier}`);
  const step = 1 + (Math.abs(stride) % (LINEUP_COUNT - 1));
  return rows[(Math.abs(start) + Math.abs(n) * step) % LINEUP_COUNT];
}

/** Problems with the tables (a list; empty if valid). */
export function validateLineups() {
  const p = [];
  for (const band of LINEUP_BANDS) {
    for (const t of TIERS) {
      const rows = LINEUPS[band]?.[t.id];
      const what = `${band} ${t.id}`;
      if (!Array.isArray(rows) || rows.length !== LINEUP_COUNT) { p.push(`${what}: needs ${LINEUP_COUNT} line-ups`); continue; }
      const seen = new Set();
      for (const row of rows) {
        const key = [...row].sort().join('+');
        if (seen.has(key)) p.push(`${what}: ${key} is there twice`);
        seen.add(key);
        if (row.length < 2 || row.length > 3) p.push(`${what}: ${key} must be two or three enemies`);
        for (const id of row) {
          const def = ENEMY_TYPES[id];
          if (!def || def.hunter || def.guardian || def.lord) p.push(`${what}: ${id} can't be in a line-up`);
          // A type that keeps to the far country (data/enemies.js `from`) is not brought nearer than its tier.
          else if ((def.from ?? 0) >= (TIERS[TIERS.indexOf(t) + 1]?.from ?? Infinity)) p.push(`${what}: ${id} lives further out`);
        }
      }
    }
  }
  return p;
}

/** Problems with the packs (a list; empty if valid): every country past the green one has some, of beasts that roam there. */
export function validatePacks(packsBy = PACKS) {
  const p = [];
  for (const c of COUNTRIES) {
    const rows = packsBy[c.id] ?? [];
    const tier = TIERS.findIndex((t) => t.id === c.tier);
    if (PACK.share[tier] > 0 && rows.length === 0) p.push(`${c.id}: needs packs`);
    for (const [weight, types] of rows) {
      const what = `${c.id} ${types.join('+')}`;
      if (!Number.isInteger(weight) || weight < 1) p.push(`${what}: weights are integers >= 1`);
      if (types.length < 2 || types.length > 3) p.push(`${what}: must be two or three`);
      for (const id of types) if (!ENEMY_TYPES[id] || !(c.fauna[id] > 0)) p.push(`${what}: ${id} does not roam there`);
    }
  }
  for (const id of Object.keys(packsBy)) if (!COUNTRIES.some((c) => c.id === id)) p.push(`unknown country ${id}`);
  return p;
}
