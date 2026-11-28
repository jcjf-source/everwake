/**
 * Expedition stamina, night and threat tuning. Every tuning number for
 * daily stamina, action costs, the nightly tick and threat lives here so
 * playtest passes change them in one place. G15 tuned them with the
 * expedition simulation (`npm run sim`, tools/sim/); the values and the
 * reasons for them are in docs/TECHNICAL.md, "Simulation and tuning pass".
 */

/** Base daily stamina at the start of an expedition (Day 1). */
export const BASE_STAMINA = 28;

/** Minimum stamina granted at dawn, even when heavily fatigued or hungry. */
export const MIN_DAY_STAMINA = 8;

/** Stamina costs of actions other than steps. */
export const ACTION_COSTS = Object.freeze({ gather: 3, interact: 3 });

/** A step onto ground never walked costs terrain cost × this. */
export const NEW_GROUND_MULTIPLIER = 2;

/** The nightly tick. */
export const NIGHT = Object.freeze({
  /** Food units eaten at supper (`food`, then `rations`). */
  supperFood: 1,
  /** Health lost when there is nothing to eat. */
  hungerDamage: 2,
  /** Stamina reduction at the next dawn when Hungry. */
  hungryStaminaPenalty: 4,
  /** Fatigue added each night (reduces next-day max stamina). */
  fatiguePerNight: 4,
  /** Threat added each night. */
  threatPerNight: 1,
  /** Rest at camp: food it costs, dawn stamina penalty, fatigue cleared. */
  restFood: 2,
  restStaminaPenalty: 0,
  restFatigueCleared: 4,
});

/** Threat levels and night ambushes (G09, docs/EXPEDITION_REWORK.md §2; G15: kept as drafted). */
export const THREAT = Object.freeze({
  /** Threat 1+: enemies notice you from this many hexes further (capped at sight). */
  detectBonus: 1,
  /** Threat at which extra spawns appear each dawn beyond sight, and how many. */
  extraSpawnsFrom: 2,
  extraSpawnsPerDawn: 1,
  /** Threat at which wolves spawn in pairs and boars charge from further. */
  packsFrom: 3,
  boarChargeBonus: 1,
  /** Threat at which skeletons may leave their ruins. */
  skeletonsRoamFrom: 4,
  /** Above this threat, enemies get +1 damage per level. */
  damageAbove: 4,
  /** Extra spawns appear this many hexes beyond your sight, at most (at least 1 beyond). */
  spawnBeyondSight: 4,
  /** Hexes sampled for each extra spawn (none placed if every one is unsuitable). */
  spawnTries: 12,
  /** At threat skeletonsRoamFrom+, a skeleton keeps watch beside any ruin within this many hexes of its home. */
  skeletonRoamRange: 10,
  /** Night ambush chance by camp site (sanctuary, woods, open ground, beside ruins or caves). */
  ambushChance: Object.freeze({ none: 0, low: 0.1, normal: 0.2, high: 0.35 }),
  /** Added to the ambush chance per threat level (not on sanctuary ground). */
  ambushPerThreat: 0.05,
  /** The ambush chance never goes above this. */
  ambushMax: 0.9,
});

/**
 * Distance tiers (G10, docs/EXPEDITION_REWORK.md §6): by hex distance from the
 * sanctuary, innermost first. `from`: the first distance in the tier.
 * `health` / `damage`: what an enemy whose home is in the tier adds to its
 * type's health and attack. G15: kept as drafted (raising the health
 * bonuses made no measurable difference in the simulation).
 */
export const TIERS = Object.freeze([
  Object.freeze({ id: 'inner', name: 'Inner Wilds', from: 0, health: 0, damage: 0 }),
  Object.freeze({ id: 'mid', name: 'Mid Wilds', from: 15, health: 2, damage: 1 }),
  Object.freeze({ id: 'deep', name: 'Deep Frontier', from: 29, health: 4, damage: 2 }),
]);

/**
 * The battle pouch (G11, docs/EXPEDITION_REWORK.md §3): how many charged
 * cards it holds (cards, not charges; G14's Bandolier adds to it), and the
 * cards a `?debug=pouch` new game starts with (a testing aid beside the
 * real sources, G12 loot and G13 crafting; at most `capacity` of them are
 * taken). G15: capacity 2 (was 3), so charges are scarce and Bandolier matters.
 */
export const POUCH = Object.freeze({
  capacity: 2,
  debugCards: Object.freeze(['fireFlask', 'whirlwind', 'herbalSurge', 'piercingThrust', 'smokeBomb']),
});

/**
 * Blueprints (G12, docs/EXPEDITION_REWORK.md §4, README decision 19): the
 * charged cards a new game knows how to make, and the chance that reading a
 * shrine teaches one you don't know yet (seeded per shrine). G15: kept as drafted.
 */
export const BLUEPRINTS = Object.freeze({
  start: Object.freeze(['herbalSurge', 'piercingThrust']),
  shrineChance: 1 / 3,
});
