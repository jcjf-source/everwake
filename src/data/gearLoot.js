/**
 * The gear loot generator: rolls a piece of gear (data/items.js "gear
 * built from parts") for a distance tier. Gameplay data and pure rolls;
 * which tables hold gear is in the tables themselves (a loot entry
 * `{ gear: tier }`, see resolveGear).
 *
 * A roll, for a tier's GEAR_LOOT:
 *  1. a base, from `bases` (`[weight, itemId]`), or only those of one slot;
 *  2. its grade, from `grade` (`[weight, 'plain' | 'rider' | 'link']`), no
 *     lower than the `grade` asked for (an elite's or a champion's floor):
 *     a rider piece carries a rider (rare), a link piece a rider and a link
 *     (epic), each one that goes on the base's slot, by its weight;
 *  3. how many number affixes, from `affixes` (`[weight, count]`), less SLOT_AFFIXES_LESS
 *     for the base's slot, and at least `atLeast`, with what the grade put on counted;
 *  4. each number affix in turn: one that goes on the base's slot, not already on
 *     it, and with room for its place (MAX_PREFIXES, MAX_SUFFIXES), by its
 *     `weight` (data/gearAffixes.js, 1 if not given); then its level, by
 *     `levels` (`[weight of level 1, of level 2, …]`), no higher than the
 *     affix has. A piece that runs out of affixes that fit has fewer.
 * A legendary (data/items.js LEGENDARY_IDS) is never rolled: a loot entry
 * `{ legendary: true }` gives one, by hash (the stair warden's), and a
 * champion's piece is one LEGENDARY_ODDS (1 in n) of the time.
 * The same hash and tier always roll the same piece, so a chest's or an
 * enemy's gear is part of the world, as the rest of its loot is.
 *
 * To make gear rarer or richer, change the weights here; to add a base or
 * an affix, add it to data/items.js or data/gearAffixes.js and give it a
 * weight here (an affix needs none: it is in every roll of its slots).
 */
import { ITEMS, SLOTS, LEGENDARY_IDS, gearKey } from './items.js';
import { GEAR_AFFIXES, GEAR_AFFIX_IDS, MAX_AFFIXES, MAX_PREFIXES, MAX_SUFFIXES, ONCE_RULES, affixKind } from './gearAffixes.js';
import { TIERS } from './expeditionTuning.js';
import { hashInts } from '../core/rng.js';

/** The gear of each tier: `{ bases, affixes, levels }` (see the header). */
export const GEAR_LOOT = Object.freeze({
  // Mostly one affix, at level 1; a plain piece about one time in three.
  inner: {
    bases: [[2, 'shortSword'], [2, 'hatchet'], [2, 'spear'], [1, 'ashStaff'], [2, 'ringMail'], [1, 'wardedCloak'], [1, 'huntingKnife'], [1, 'paddedJerkin'],
      [2, 'quarterstaff'], [2, 'javelins'], [1, 'pitchHook'], [2, 'hideVest'], [1, 'huntersLeathers'],
      [1, 'buckler'], [1, 'parryingDagger'], [1, 'torch'], [1, 'haresFoot'], [1, 'boneTalisman'],
      [1, 'smokePot'], [1, 'weightedNet'], [1, 'redThread'], [1, 'watchersBead']],
    affixes: [[3, 0], [6, 1], [1, 2]],
    levels: [1],
    grade: [[18, 'plain'], [2, 'rider']],
  },
  // Mostly two affixes, sometimes three; level 2 as often as level 1.
  mid: {
    bases: [[2, 'shortSword'], [2, 'hatchet'], [2, 'spear'], [2, 'ashStaff'], [2, 'ringMail'], [2, 'wardedCloak'], [1, 'huntingKnife'], [1, 'paddedJerkin'],
      [1, 'quarterstaff'], [2, 'javelins'], [2, 'pitchHook'], [2, 'maul'], [2, 'duellingBlade'], [1, 'sickle'],
      [1, 'hideVest'], [1, 'huntersLeathers'], [1, 'scaleCoat'], [2, 'ashenRobe'], [1, 'lanternCoat'],
      [1, 'buckler'], [1, 'parryingDagger'], [1, 'torch'], [1, 'emberStone'], [1, 'haresFoot'], [1, 'bronzeToken'], [1, 'ironRing'], [1, 'boneTalisman'],
      [1, 'kiteShield'], [1, 'weightedNet'], [1, 'smokePot'], [1, 'bookOfMarks'], [1, 'redThread'], [1, 'cinderLocket'], [1, 'watchersBead'], [1, 'mothWing']],
    affixes: [[1, 0], [3, 1], [5, 2], [1, 3]],
    levels: [1, 1],
    grade: [[12, 'plain'], [6, 'rider'], [2, 'link']],
  },
  // Never plain; mostly two affixes, and the top levels.
  deep: {
    bases: [[2, 'shortSword'], [2, 'hatchet'], [2, 'spear'], [2, 'ashStaff'], [2, 'ringMail'], [2, 'wardedCloak'],
      [1, 'javelins'], [1, 'pitchHook'], [2, 'maul'], [2, 'duellingBlade'], [2, 'sickle'], [2, 'bloodletter'], [2, 'wardensRod'],
      [1, 'huntersLeathers'], [2, 'scaleCoat'], [2, 'ashenRobe'], [2, 'lanternCoat'],
      [1, 'buckler'], [1, 'parryingDagger'], [1, 'torch'], [1, 'emberStone'], [1, 'haresFoot'], [1, 'bronzeToken'], [1, 'ironRing'], [1, 'boneTalisman'],
      [2, 'kiteShield'], [1, 'weightedNet'], [2, 'bookOfMarks'], [1, 'redThread'], [2, 'cinderLocket'], [1, 'watchersBead'], [2, 'mothWing']],
    affixes: [[3, 1], [5, 2], [2, 3]],
    levels: [2, 2, 1],
    grade: [[6, 'plain'], [9, 'rider'], [5, 'link']],
  },
});

/** The grades a piece may be rolled at, from the plainest. */
export const GRADES = Object.freeze(['plain', 'rider', 'link']);

/** A champion's piece is a legendary one time in this many. */
export const LEGENDARY_ODDS = 5;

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
    else for (const [, id] of g.bases) {
      if (!SLOTS.includes(ITEMS[id]?.kind)) problems.push(`${t} bases: ${id} is not gear`);
      else if (ITEMS[id].legendary) problems.push(`${t} bases: ${id} is legendary, and never rolled`);
      else if (ITEMS[id].wonder) problems.push(`${t} bases: ${id} was made by the land, and never rolled`);
    }
    const grades = weightsProblem(g.grade, `${t} grade`);
    if (grades) problems.push(grades);
    else for (const [, k] of g.grade) if (!GRADES.includes(k)) problems.push(`${t} grade: unknown grade ${k}`);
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
  for (const k of ['bases', 'affixes', 'grade']) { g[k].forEach(Object.freeze); Object.freeze(g[k]); }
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
const SKIP_AFFIXES = Object.freeze({ ashStaff: Object.freeze(['keen', 'serrated']), wardensRod: Object.freeze(['keen', 'serrated']) });

/**
 * Would affix `id` at `level` add nothing to base `base`? So when all it gives is rules counted once (ONCE_RULES)
 * that the base already has, as high: Reaching on the javelins, whose Attack already can't be countered.
 */
export function addsNothing(base, id, level = 1) {
  const l = GEAR_AFFIXES[id].levels[level - 1];
  const has = ITEMS[base].rules ?? {};
  return !l.attack && !l.defense && !!l.rules && Object.entries(l.rules).every(([k, n]) => ONCE_RULES.includes(k) && (has[k] ?? 0) >= n);
}

/** The affixes of `kind` ('rider', 'link' or 'number') that may go on a `slot` piece of base `base` with `chosen` on it already. */
const openFor = (kind, slot, base, chosen) => GEAR_AFFIX_IDS.filter((id) => affixKind(id) === kind && GEAR_AFFIXES[id].slots.includes(slot)
  && !(SKIP_AFFIXES[base] ?? []).includes(id) && !addsNothing(base, id) && fits(id, chosen));

/**
 * Roll a piece of gear for `tier` from the hash `u32`: its item id
 * (data/items.js gearKey). `slot`: only a base of that slot; `atLeast`:
 * at least that many affixes (as many as fit); `grade`: at least that
 * grade (GRADES). Pure.
 * @param {number} u32
 * @param {string} tier
 * @param {{ slot?: string | null, atLeast?: number, grade?: string }} [opts]
 */
export function rollGear(u32, tier, { slot = null, atLeast = 0, grade: floor = 'plain' } = {}) {
  const g = GEAR_LOOT[tier];
  if (!g) throw new RangeError(`no gear loot for tier ${tier}`);
  if (!GRADES.includes(floor)) throw new RangeError(`unknown grade ${floor}`);
  let n = 0;
  const next = () => hashInts(u32 >>> 0, n++, 0x6ea7);
  const bases = slot ? g.bases.filter(([, id]) => ITEMS[id].kind === slot) : g.bases;
  if (!bases.length) throw new RangeError(`no ${slot} gear in the ${tier} tier`);
  const base = weighted(bases, next());
  const kind = ITEMS[base].kind;
  const rolledGrade = weighted(g.grade, next());
  const grade = GRADES[Math.max(GRADES.indexOf(rolledGrade), GRADES.indexOf(floor))];
  const chosen = [];
  // The grade first: a rider, and a link with it.
  for (const k of grade === 'link' ? ['rider', 'link'] : grade === 'rider' ? ['rider'] : []) {
    const open = openFor(k, kind, base, chosen);
    if (!open.length) break;
    chosen.push({ id: weighted(open.map((a) => [GEAR_AFFIXES[a].weight ?? 1, a]), next()), level: 1 });
  }
  const rolled = weighted(g.affixes, next());
  const count = Math.min(MAX_AFFIXES, Math.max(atLeast, Math.min(rolled, 1), rolled - (SLOT_AFFIXES_LESS[kind] ?? 0), chosen.length));
  while (chosen.length < count) {
    const open = openFor('number', kind, base, chosen);
    if (!open.length) break;
    const id = weighted(open.map((a) => [GEAR_AFFIXES[a].weight ?? 1, a]), next());
    const top = Math.min(g.levels.length, GEAR_AFFIXES[id].levels.length);
    const level = weighted(g.levels.slice(0, top).map((w, i) => [w, i + 1]), next());
    chosen.push({ id, level });
  }
  return gearKey(base, chosen);
}

/** The legendary piece the hash `u32` picks (data/items.js LEGENDARY_IDS, each as likely). */
export const rollLegendary = (u32) => LEGENDARY_IDS[hashInts(u32 >>> 0, 0x1e6e) % LEGENDARY_IDS.length];

/** Is `entry` a loot entry that holds rolled gear (`{ gear: tier, … }`) or a legendary (`{ legendary: true, … }`)? */
export const holdsGear = (entry) => !!entry && (Object.hasOwn(entry, 'gear') || Object.hasOwn(entry, 'legendary'));

/**
 * A loot entry with its gear rolled: `{ gear: tier, …rest }` becomes
 * `{ [piece]: 1, …rest }` (rollGear from `u32`), and `{ legendary: true, …rest }`
 * `{ [legendary]: 1, …rest }` (rollLegendary); any other entry is
 * returned as it is. Every loot path calls this on the entry it picked
 * (systems/rewards.js, world/poiPlacement.js, world/enemyPlacement.js).
 */
export function resolveGear(entry, u32) {
  if (!holdsGear(entry)) return entry;
  const { gear: tier, legendary, ...rest } = entry;
  const add = (piece) => { rest[piece] = (rest[piece] ?? 0) + 1; };
  if (tier !== undefined) add(rollGear(u32, tier));
  if (legendary) add(rollLegendary(hashInts(u32 >>> 0, 0x1e9)));
  return rest;
}
