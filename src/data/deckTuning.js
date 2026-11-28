/**
 * Expedition stamina, night and threat tuning. Every tuning number for
 * daily stamina, action costs, the nightly tick and threat lives here so
 * playtest passes change them in one place.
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

/** Threat levels and night ambushes (G09). Drafts until playtesting. */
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
  /** Night ambush chance by camp site (sanctuary, woods, open ground, beside ruins or caves). */
  ambushChance: Object.freeze({ none: 0, low: 0.1, normal: 0.2, high: 0.35 }),
  /** Added to the ambush chance per threat level (not on sanctuary ground). */
  ambushPerThreat: 0.05,
  /** The ambush chance never goes above this. */
  ambushMax: 0.9,
});
