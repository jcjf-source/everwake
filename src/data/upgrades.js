/**
 * Permanent upgrades (Task 12), bought at the sanctuary with insight between
 * expeditions. Data only, plus the pure functions that turn the levels owned
 * into their effects; the rules for buying are in systems/progression.js.
 *
 * Each upgrade has a `name`, an `about` line, the `costs` of its levels in
 * order (so its maximum level is `costs.length`) and `perLevel`: what one
 * level adds to the effect named by `effect`:
 *  - survivor     `maxHealth`: added to the starting maximum health;
 *  - cartographer `sight`: added to the sight radius (fog of war) and to how
 *                 far off sites are sighted (systems/sighting.js);
 *  - pathfinder   `stealth`: taken off every enemy's detection range
 *                 (never below 1, so a creature beside you always notices);
 *  - scavenger    `gather`: added to every gather's yield; owning any
 *                 level also means a Gather raises no Wake (W06,
 *                 systems/wake.js gatherWakeOf), and from GATHER_MEND.level
 *                 each gather heals GATHER_MEND.health (gatherMend);
 *  - bandolier    `pouch`: added to the pouch's capacity in cards (G14;
 *                 systems/pouch.js pouchCapacityOf);
 *  - wayfarer     `pace`: the percent taken off the Wake of every step, new
 *                 ground or walked, after every other discount has been taken
 *                 (systems/wake.js stepWake), so travel is never free of it.
 * (`stride`, the percent off steps onto ground never walked, comes only from
 * a trophy: data/trophies.js.)
 *
 * W06 cut Endurance with stamina (docs/EXPLORATION_REWORK.md §5.7); a save
 * that owned it is refunded its insight (systems/persistence.js).
 *
 * Upgrades are bought only between expeditions and never unlearned, so an
 * effect only ever grows, and it is in force from the next set-out.
 *
 * Effects are derived from the levels whenever they are needed; nothing
 * copies them into the player, so there is one source of truth.
 */

import { TROPHIES, trophyEffects } from './trophies.js';

export const UPGRADES = Object.freeze({
  survivor: Object.freeze({
    id: 'survivor', name: 'Survivor', effect: 'maxHealth', perLevel: 4,
    about: 'Hardened by the wilds: more health on every expedition.',
    costs: Object.freeze([25, 50, 90]),
  }),
  cartographer: Object.freeze({
    id: 'cartographer', name: 'Cartographer', effect: 'sight', perLevel: 3,
    about: 'A trained eye for the land: you map more with every step and pick out distant sites sooner.',
    costs: Object.freeze([40, 80]),
  }),
  pathfinder: Object.freeze({
    id: 'pathfinder', name: 'Pathfinder', effect: 'stealth', perLevel: 1,
    about: 'A quiet tread: creatures notice you from closer.',
    costs: Object.freeze([30, 60]),
  }),
  scavenger: Object.freeze({
    id: 'scavenger', name: 'Scavenger', effect: 'gather', perLevel: 1,
    about: 'You know where to look: more from every gather, and gathering no longer stirs the land. A master finds something to mend a wound each time.',
    costs: Object.freeze([30, 60]),
  }),
  bandolier: Object.freeze({
    id: 'bandolier', name: 'Bandolier', effect: 'pouch', perLevel: 1,
    about: 'Carry one more charged card (the found and crafted ones) on an expedition. Your hand in a fight stays the same.',
    costs: Object.freeze([35, 70]),
  }),
  wayfarer: Object.freeze({
    id: 'wayfarer', name: 'Wayfarer', effect: 'pace', perLevel: 25,
    about: 'You walk as if you belong here: every step you take, out or home, stirs the land less.',
    costs: Object.freeze([40, 80]),
  }),
});

export const UPGRADE_IDS = Object.freeze(Object.keys(UPGRADES));

/** The effect names, each 0 with no upgrades. */
export const NO_EFFECTS = Object.freeze({ maxHealth: 0, sight: 0, stealth: 0, gather: 0, pouch: 0, stride: 0, pace: 0 });

/** Scavenger from this level: each gather also heals this much health. */
export const GATHER_MEND = Object.freeze({ level: 2, health: 3 });

/** The health a gather heals with `level` levels of Scavenger. */
export const gatherMend = (level) => (level >= GATHER_MEND.level ? GATHER_MEND.health : 0);

/** Problems with an upgrade definition (an empty list when valid). */
export function validateUpgrade(d) {
  const p = [];
  if (!d || typeof d !== 'object') return ['not an object'];
  if (typeof d.name !== 'string' || !d.name) p.push(`${d.id}: name`);
  if (typeof d.about !== 'string' || !d.about) p.push(`${d.id}: about`);
  if (!Object.hasOwn(NO_EFFECTS, d.effect)) p.push(`${d.id}: unknown effect ${d.effect}`);
  if (!Number.isInteger(d.perLevel) || d.perLevel < 1) p.push(`${d.id}: perLevel must be a positive integer`);
  if (!Array.isArray(d.costs) || d.costs.length < 1) p.push(`${d.id}: needs at least one level`);
  else if (!d.costs.every((c, i) => Number.isInteger(c) && c > 0 && (i === 0 || c > d.costs[i - 1]))) {
    p.push(`${d.id}: costs must be positive integers rising level by level`);
  }
  return p;
}

/** The level owned of `id` in `levels` (`{ id: level }`), 0 if none. */
export const levelOf = (levels, id) => (levels && Object.hasOwn(levels, id) ? levels[id] : 0);

/** The highest level of an upgrade. */
export const maxLevel = (id) => UPGRADES[id].costs.length;

/** What the next level costs, or null at the maximum. */
export function nextCost(levels, id) {
  const n = levelOf(levels, id);
  return n < maxLevel(id) ? UPGRADES[id].costs[n] : null;
}

/** The effect of `level` levels of `id` (e.g. survivor 2 → 8). */
export const effectAt = (id, level) => UPGRADES[id].perLevel * level;

/** Every effect from the levels owned: `{ maxHealth, sight, stealth, gather, pouch, stride, pace }`. */
export function upgradeEffects(levels) {
  const out = { ...NO_EFFECTS };
  for (const id of UPGRADE_IDS) out[UPGRADES[id].effect] += effectAt(id, levelOf(levels, id));
  return out;
}

/** `effects` with what the lords' trophies `held` add (data/trophies.js). */
function withTrophies(effects, held) {
  for (const [k, n] of Object.entries(trophyEffects(held))) effects[k] += n;
  return effects;
}

/** The most an effect can reach, with every level of every upgrade and every trophy (for save checks). */
export const maxEffects = () => withTrophies(upgradeEffects(Object.fromEntries(UPGRADE_IDS.map((id) => [id, maxLevel(id)]))), Object.keys(TROPHIES));

/** The effects for a game (`game.progress.upgrades`, and the trophies of the lords beaten); none for a game without progress (tests, mirrors). */
export const effectsOf = (game) => withTrophies(upgradeEffects(game?.progress?.upgrades), game?.progress?.trophies);
