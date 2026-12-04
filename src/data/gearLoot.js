/**
 * The gear loot generator: rolls a piece of gear (data/items.js "gear
 * built from parts") for a distance tier. Gameplay data and pure rolls;
 * which tables hold gear is in the tables themselves (a loot entry
 * `{ gear: tier }`, see resolveGear).
 *
 * A roll, for a tier's GEAR_LOOT:
 *  1. a base, from `bases` (`[weight, itemId]`), or only those of one slot;
 *  2. how many affixes, from `affixes` (`[weight, count]`), less SLOT_AFFIXES_LESS
 *     for the base's slot, and at least `atLeast`;
 *  3. each affix in turn: one that goes on the base's slot, not already on
 *     it, and with room for its place (MAX_PREFIXES, MAX_SUFFIXES), by its
 *     `weight` (data/gearAffixes.js, 1 if not given); then its level, by
 *     `levels` (`[weight of level 1, of level 2, …]`), no higher than the
 *     affix has. A piece that runs out of affixes that fit has fewer.
 * The same hash and tier always roll the same piece, so a chest's or an
 * enemy's gear is part of the world, as the rest of its loot is.
 *
 * To make gear rarer or richer, change the weights here; to add a base or
 * an affix, add it to data/items.js or data/gearAffixes.js and give it a
 * weight here (an affix needs none: it is in every roll of its slots).
 */
import { ITEMS, SLOTS, gearKey } from './items.js';
import { GEAR_AFFIXES, GEAR_AFFIX_IDS, MAX_AFFIXES, MAX_PREFIXES, MAX_SUFFIXES } from './gearAffixes.js';
import { TIERS } from './expeditionTuning.js';
import { hashInts } from '../core/rng.js';

/** The gear of each tier: `{ bases, affixes, levels }` (see the header). */
export const GEAR_LOOT = Object.freeze({
  // Mostly one affix, at level 1; a plain piece about one time in three.
  inner: {
    bases: [[2, 'shortSword'], [2, 'hatchet'], [2, 'spear'], [1, 'ashStaff'], [2, 'ringMail'], [1, 'wardedCloak'], [1, 'huntingKnife'], [1, 'paddedJerkin'],
      [1, 'buckler'], [1, 'parryingDagger'], [1, 'torch'], [1, 'haresFoot'], [1, 'boneTalisman']],
    affixes: [[3, 0], [6, 1], [1, 2]],
    levels: [1],
  },
  // Mostly two affixes, sometimes three; level 2 as often as level 1.
  mid: {
    bases: [[2, 'shortSword'], [2, 'hatchet'], [2, 'spear'], [2, 'ashStaff'], [2, 'ringMail'], [2, 'wardedCloak'], [1, 'huntingKnife'], [1, 'paddedJerkin'],
      [1, 'buckler'], [1, 'parryingDagger'], [1, 'torch'], [1, 'emberStone'], [1, 'haresFoot'], [1, 'bronzeToken'], [1, 'ironRing'], [1, 'boneTalisman']],
    affixes: [[1, 0], [3, 1], [5, 2], [1, 3]],
    levels: [1, 1],
  },
  // Never plain; mostly two affixes, and the top levels.
  deep: {
    bases: [[2, 'shortSword'], [2, 'hatchet'], [2, 'spear'], [2, 'ashStaff'], [2, 'ringMail'], [2, 'wardedCloak'],
      [1, 'buckler'], [1, 'parryingDagger'], [1, 'torch'], [1, 'emberStone'], [1, 'haresFoot'], [1, 'bronzeToken'], [1, 'ironRing'], [1, 'boneTalisman']],
    affixes: [[3, 1], [5, 2], [2, 3]],
    levels: [2, 2, 1],
  },
});

/**
 * Affixes fewer for a piece of these slots than the tier's `affixes` roll: the off-hand and the charm are the
 * small slots, and a full set of four shouldn't be worth twice a weapon and an armor. Never to none, if the
 * roll gave any (the Deep Frontier rolls no plain piece), and `atLeast` still holds.
 */
export const SLOT_AFFIXES_LESS = Object.freeze({ offhand: 1, charm: 1 });

/** The tier ids gear can be rolled for. */
export const GEAR_TIERS = Object.freeze(TIERS.map((t) => t.id));

const posInt = (v) => Number.isInteger(v) && v >= 1;
const weightsProblem = (rows, label) => (!Array.isArray(rows) || rows.length === 0 || rows.some((r) => !Array.isArray(r) || !posInt(r[0])) ? `${label}: needs [weight, value] rows with whole weights >= 1` : null);

/** Problems with a set of gear tables (empty if valid). */
export function validateGearLoot(loot) {
  const problems = [];
  for (const t of GEAR_TIERS) {
    const g = loot[t];
    if (!g) { problems.push(`missing tier ${t}`); continue; }
    const bases = weightsProblem(g.bases, `${t} bases`);
    if (bases) problems.push(bases);
    else for (const [, id] of g.bases) if (!SLOTS.includes(ITEMS[id]?.kind)) problems.push(`${t} bases: ${id} is not gear`);
    const counts = weightsProblem(g.affixes, `${t} affixes`);
    if (counts) problems.push(counts);
    else for (const [, n] of g.affixes) if (!Number.isInteger(n) || n < 0 || n > MAX_AFFIXES) problems.push(`${t} affixes: a count must be 0 to ${MAX_AFFIXES}`);
    if (!Array.isArray(g.levels) || g.levels.length === 0 || g.levels.some((w) => !posInt(w))) problems.push(`${t} levels: needs whole weights >= 1`);
  }
  for (const t of Object.keys(loot)) if (!GEAR_TIERS.includes(t)) problems.push(`unknown tier ${t}`);
  return problems;
}

const lootProblems = validateGearLoot(GEAR_LOOT);
if (lootProblems.length) throw new RangeError(`invalid gear loot:\n  ${lootProblems.join('\n  ')}`);
for (const g of Object.values(GEAR_LOOT)) {
  for (const k of ['bases', 'affixes']) { g[k].forEach(Object.freeze); Object.freeze(g[k]); }
  Object.freeze(g.levels);
  Object.freeze(g);
}

/** The value of `[weight, value]` rows that `u32` picks. */
function weighted(rows, u32) {
  const total = rows.reduce((n, [w]) => n + w, 0);
  let pick = u32 % total;
  for (const [w, v] of rows) {
    if (pick < w) return v;
    pick -= w;
  }
  return rows[rows.length - 1][1];
}

/** May affix `id` go on a piece that has `chosen` already? (not twice, and room for its place) */
function fits(id, chosen) {
  if (chosen.some((c) => c.id === id)) return false;
  const place = GEAR_AFFIXES[id].place;
  const used = chosen.filter((c) => GEAR_AFFIXES[c.id].place === place).length;
  return used < (place === 'prefix' ? MAX_PREFIXES : MAX_SUFFIXES);
}

/** Affixes skipped during random loot rolls on a given base so spell staves don't roll dead blade affixes. */
const SKIP_AFFIXES = Object.freeze({ ashStaff: Object.freeze(['keen', 'serrated']) });

/**
 * Roll a piece of gear for `tier` from the hash `u32`: its item id
 * (data/items.js gearKey). `slot`: only a base of that slot; `atLeast`:
 * at least that many affixes (as many as fit). Pure.
 * @param {number} u32
 * @param {string} tier
 * @param {{ slot?: string | null, atLeast?: number }} [opts]
 */
export function rollGear(u32, tier, { slot = null, atLeast = 0 } = {}) {
  const g = GEAR_LOOT[tier];
  if (!g) throw new RangeError(`no gear loot for tier ${tier}`);
  let n = 0;
  const next = () => hashInts(u32 >>> 0, n++, 0x6ea7);
  const bases = slot ? g.bases.filter(([, id]) => ITEMS[id].kind === slot) : g.bases;
  if (!bases.length) throw new RangeError(`no ${slot} gear in the ${tier} tier`);
  const base = weighted(bases, next());
  const kind = ITEMS[base].kind;
  const skip = SKIP_AFFIXES[base] ?? [];
  const rolled = weighted(g.affixes, next());
  const count = Math.min(MAX_AFFIXES, Math.max(atLeast, Math.min(rolled, 1), rolled - (SLOT_AFFIXES_LESS[kind] ?? 0)));
  const chosen = [];
  while (chosen.length < count) {
    const open = GEAR_AFFIX_IDS.filter((id) => GEAR_AFFIXES[id].slots.includes(kind) && !skip.includes(id) && fits(id, chosen));
    if (!open.length) break;
    const id = weighted(open.map((a) => [GEAR_AFFIXES[a].weight ?? 1, a]), next());
    const top = Math.min(g.levels.length, GEAR_AFFIXES[id].levels.length);
    const level = weighted(g.levels.slice(0, top).map((w, i) => [w, i + 1]), next());
    chosen.push({ id, level });
  }
  return gearKey(base, chosen);
}

/** Is `entry` a loot entry that holds rolled gear (`{ gear: tier, … }`)? */
export const holdsGear = (entry) => !!entry && Object.hasOwn(entry, 'gear');

/**
 * A loot entry with its gear rolled: `{ gear: tier, …rest }` becomes
 * `{ [piece]: 1, …rest }` (rollGear from `u32`); any other entry is
 * returned as it is. Every loot path calls this on the entry it picked
 * (systems/rewards.js, world/poiPlacement.js, world/enemyPlacement.js).
 */
export function resolveGear(entry, u32) {
  if (!holdsGear(entry)) return entry;
  const { gear: tier, ...rest } = entry;
  const piece = rollGear(u32, tier);
  return { ...rest, [piece]: (rest[piece] ?? 0) + 1 };
}
