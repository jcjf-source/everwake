/**
 * Reward pools (W04; design: docs/EXPLORATION_REWORK.md §7.1): what a
 * `reward` effect offers. Gameplay data only; drawing a pick is
 * systems/rewards.js.
 *
 * A pick shows one choice per **slot**. Each pool has, for every distance
 * tier (`inner`, `mid`, `deep`):
 *  - `slots`: three loot tables, one per choice, so a pick offers different
 *    kinds of thing (a heal, a charged card, a relic) rather than three
 *    piles of stone;
 *  - `extra`: the table of the extra choice a Hollow Coin adds (relic rule
 *    `pickExtra`);
 *  - `fallback`: the table a choice is drawn from instead when its own
 *    can't offer anything new (every relic already carried, say).
 * A table is a list of `[weight, entry]` (data/items.js pickWeighted) whose
 * entries are items `{ id: n }`, a charged card `{ card: id }` (no higher
 * than the table's tier) or a relic `{ relic: true }` (one not carried,
 * drawn when the pick is made).
 *
 * | Pool      | Choices                                         |
 * |-----------|-------------------------------------------------|
 * | satchel   | a heal, other supplies, a charged card          |
 * | cache     | supplies, a charged card, a piece of gear       |
 * | reliquary | two relics and a charged card                   |
 * | materials | wood or stone, herbs, a research sample (W13)  |
 */
import { freezeLootTable, validateLootTable } from './items.js';
import { TIERS } from './expeditionTuning.js';

/** The loot pools a `reward` effect may name (data/events.js checks it). */
export const REWARD_POOL_IDS = Object.freeze(['satchel', 'cache', 'reliquary', 'materials']);

/**
 * The deck picks a `reward` effect may name as well (systems/deck.js draws
 * them from the run deck and the techniques known, not from a table):
 * a technique to add, a card to hone, a card to cut.
 */
export const DECK_POOL_IDS = Object.freeze(['technique', 'hone', 'cut']);

/** Every pick a `reward` effect may name. */
export const PICK_POOL_IDS = Object.freeze([...REWARD_POOL_IDS, ...DECK_POOL_IDS]);

/** The tiers a pool has tables for. */
export const REWARD_TIERS = Object.freeze(TIERS.map((t) => t.id));

/** Choices a pick offers before relics add to it. */
export const PICK_SIZE = 3;

const heal = {
  inner: [[3, { healingPotion: 1 }], [2, { herbs: 3 }]],
  mid: [[3, { healingPotion: 1, herbs: 1 }], [2, { herbs: 4 }]],
  deep: [[3, { healingPotion: 2 }], [1, { healingPotion: 1, herbs: 3 }]],
};
const supplies = {
  inner: [[2, { rations: 2 }], [2, { food: 3 }], [1, { rations: 1, herbs: 1 }]],
  mid: [[2, { rations: 3 }], [2, { food: 4 }], [1, { rations: 2, herbs: 2 }]],
  deep: [[2, { rations: 4 }], [2, { food: 4, herbs: 2 }], [1, { rations: 2, healingPotion: 1 }]],
};
const cards = {
  inner: [[2, { card: 'herbalSurge' }], [2, { card: 'smokeBomb' }], [2, { card: 'bandage' }], [2, { card: 'throwingAxe' }], [1, { card: 'wardStone' }]],
  mid: [[2, { card: 'herbalSurge' }], [2, { card: 'smokeBomb' }], [2, { card: 'piercingThrust' }], [1, { card: 'whirlwind' }], [2, { card: 'keenOil' }], [2, { card: 'lampOil' }], [2, { card: 'sleepDust' }], [1, { card: 'wardStone' }]],
  deep: [[2, { card: 'fireFlask' }], [2, { card: 'whirlwind' }], [1, { card: 'piercingThrust' }], [1, { card: 'herbalSurge' }], [2, { card: 'thunderstone' }], [2, { card: 'sleepDust' }], [1, { card: 'keenOil' }], [1, { card: 'lampOil' }]],
};
const gear = {
  inner: [[2, { shortSword: 1 }], [2, { ringMail: 1 }], [2, { hatchet: 1 }], [2, { spear: 1 }], [1, { ashStaff: 1 }], [1, { wardedCloak: 1 }]],
  mid: [[2, { shortSword: 1 }], [2, { ringMail: 1 }], [1, { healingPotion: 1, shortSword: 1 }], [2, { hatchet: 1 }], [2, { spear: 1 }], [2, { ashStaff: 1 }], [2, { wardedCloak: 1 }]],
  deep: [[2, { shortSword: 1, healingPotion: 1 }], [2, { ringMail: 1, healingPotion: 1 }], [2, { ashStaff: 1, healingPotion: 1 }], [2, { wardedCloak: 1, healingPotion: 1 }], [1, { spear: 1, healingPotion: 1 }], [1, { hatchet: 1, healingPotion: 1 }]],
};
const wood = { inner: [[1, { wood: 3 }]], mid: [[1, { wood: 4 }]], deep: [[1, { wood: 5 }]] };
const stone = { inner: [[1, { stone: 3 }]], mid: [[1, { stone: 4 }]], deep: [[1, { stone: 5 }]] };
const herbs = { inner: [[2, { herbs: 2 }], [1, { herbs: 1, food: 2 }]], mid: [[2, { herbs: 3 }], [1, { herbs: 2, food: 2 }]], deep: [[2, { herbs: 4 }], [1, { herbs: 3, healingPotion: 1 }]] };
// W13: anomaly samples (data/research.js), research inputs; Mirefog is found from the Mid Wilds on.
const sample = {
  inner: [[1, { stillwaterSample: 1 }], [1, { driftSample: 1 }], [1, { hollowLightSample: 1 }]],
  mid: [[1, { stillwaterSample: 1 }], [1, { driftSample: 1 }], [1, { hollowLightSample: 1 }], [1, { mirefogSample: 1 }]],
  deep: [[1, { stillwaterSample: 1 }], [1, { driftSample: 1 }], [1, { hollowLightSample: 1 }], [1, { mirefogSample: 1 }]],
};
const woodOrStone = Object.fromEntries(['inner', 'mid', 'deep'].map((t) => [t, [...wood[t], ...stone[t]]]));
const relic = { inner: [[1, { relic: true }]], mid: [[1, { relic: true }]], deep: [[1, { relic: true }]] };
const mixed = {
  inner: [[2, { wood: 2, stone: 2 }], [1, { herbs: 2, rations: 1 }]],
  mid: [[2, { wood: 3, stone: 2 }], [1, { herbs: 2, rations: 2 }]],
  deep: [[2, { wood: 3, stone: 3 }], [1, { herbs: 3, rations: 2 }]],
};

/** A pool's tables for every tier from per-tier sources. */
const pool = (slots, extra, fallback) => Object.fromEntries(REWARD_TIERS.map((t) => [t, {
  slots: slots.map((s) => s[t].map(([w, e]) => [w, { ...e }])),
  extra: extra[t].map(([w, e]) => [w, { ...e }]),
  fallback: fallback[t].map(([w, e]) => [w, { ...e }]),
}]));

const defs = {
  satchel: pool([heal, supplies, cards], mixed, supplies),
  cache: pool([supplies, cards, gear], heal, mixed),
  reliquary: pool([relic, relic, cards], heal, heal),
  materials: pool([woodOrStone, herbs, sample], mixed, mixed),
};

/** Is `entry` a relic entry (`{ relic: true }`)? */
export const isRelicEntry = (entry) => Object.hasOwn(entry, 'relic');

/**
 * Problems with one pool table (empty if valid): items and cards as any
 * find table (data/items.js validateLootTable, no blueprints), and relic
 * entries that are exactly `{ relic: true }`.
 */
export function rewardTableProblems(table, label, maxCardTier) {
  if (!Array.isArray(table) || table.length === 0) return [`${label}: must be a non-empty list`];
  const problems = [];
  const rest = [];
  for (const row of table) {
    const [w, entry] = row ?? [];
    if (entry && isRelicEntry(entry)) {
      if (!Number.isInteger(w) || w < 1) problems.push(`${label}: weight must be an integer >= 1`);
      if (Object.keys(entry).length !== 1 || entry.relic !== true) problems.push(`${label}: a relic entry must be { relic: true }`);
    } else rest.push(row);
  }
  if (rest.length) problems.push(...validateLootTable(rest, label, { maxCardTier }));
  return problems;
}

/** Problems with the whole set of pools (empty if valid). A fallback never holds a relic (it must always offer something). */
export function validateRewardPools(pools) {
  const problems = [];
  for (const id of REWARD_POOL_IDS) {
    if (!pools[id]) { problems.push(`missing pool ${id}`); continue; }
    REWARD_TIERS.forEach((t, i) => {
      const p = pools[id][t];
      if (!p) { problems.push(`${id}: missing tier ${t}`); return; }
      if (!Array.isArray(p.slots) || p.slots.length !== PICK_SIZE) problems.push(`${id} ${t}: needs ${PICK_SIZE} slots`);
      else p.slots.forEach((s, j) => problems.push(...rewardTableProblems(s, `${id} ${t} slot ${j + 1}`, i + 1)));
      problems.push(...rewardTableProblems(p.extra, `${id} ${t} extra`, i + 1));
      problems.push(...rewardTableProblems(p.fallback, `${id} ${t} fallback`, i + 1));
      if (Array.isArray(p.fallback) && p.fallback.some(([, e]) => e && isRelicEntry(e))) problems.push(`${id} ${t} fallback: must not hold relics`);
    });
  }
  for (const id of Object.keys(pools)) if (!REWARD_POOL_IDS.includes(id)) problems.push(`unknown pool ${id}`);
  return problems;
}

const poolProblems = validateRewardPools(defs);
if (poolProblems.length) throw new RangeError(`invalid reward pools:\n  ${poolProblems.join('\n  ')}`);
for (const p of Object.values(defs)) {
  for (const t of Object.values(p)) {
    t.slots.forEach(freezeLootTable);
    Object.freeze(t.slots);
    freezeLootTable(t.extra);
    freezeLootTable(t.fallback);
    Object.freeze(t);
  }
  Object.freeze(p);
}

/** The reward pools: `REWARD_POOLS[pool][tier] = { slots, extra, fallback }`. */
export const REWARD_POOLS = Object.freeze(defs);
