/**
 * The player's expedition state: where they stand, their health, and what
 * they carry and wear.
 *
 * Elapsed time is not kept here: the world clock (src/core/clock.js) is the
 * one turn counter. Attack and defense are not stored either: they are
 * derived by systems/combat.js `playerStats` from `PLAYER_BASE` plus what is
 * worn (systems/inventory.js `equipmentBonus`). This is expedition state: a new expedition
 * (systems/expedition.js) resets it. Saved with the game (systems/persistence.js),
 * so a reload resumes an expedition under way.
 */
import { createInventory } from '../systems/inventory.js';

/**
 * Bare-handed stats. The starting kit's knife (+2 attack) and jerkin
 * (+1 defense) bring them to attack 6, defense 1 (Task 10 tuned attack 4; base attack 2 → 4 on
 * 2026-12-01 so early fights take fewer cards: tools/sim/battles.mjs).
 * `focus` is the spell power every fight starts with (systems/battle.js):
 * 2 to match the 2 attack strikes gained on 2026-12-01, then 3 so spells
 * hit a little harder than the strikes they compete with (they pay in noise).
 */
export const PLAYER_BASE = Object.freeze({ maxHealth: 24, attack: 4, defense: 0, focus: 3 });

/** What every expedition sets out with: basic gear worn, modest supplies carried. */
export const STARTING_KIT = Object.freeze({
  equipped: Object.freeze({ weapon: 'huntingKnife', armor: 'paddedJerkin' }),
  items: Object.freeze({ rations: 2, healingPotion: 1 }),
});

/**
 * A player setting out from `position` (usually the sanctuary) at full
 * health. `maxHealth` includes the Survivor upgrade (systems/expedition.js
 * passes it); `inventory` is what they carry, the starting kit by default;
 * `pouch` the charged battle cards (G11, systems/pouch.js), empty by default;
 * `spare` found cards waiting for room in it (absent when none);
 * `relics` the relics carried (W04, systems/relics.js), none by default;
 * `deck` the run deck (systems/deck.js), empty unless a save restores one;
 * `trophies` the lords beaten (data/trophies.js; the game's own list is `progress.trophies`, absent here when none);
 * `background` the gift taken on at setting out (data/wanderer.js; null: none).
 * @param {{ q: number, r: number }} position
 * @param {{ maxHealth?: number, inventory?: object, pouch?: { id: string, charges: number }[],
 *   relics?: { id: string, slotted: boolean }[], background?: string | null }} [opts]
 */
export function createPlayer(position, {
  maxHealth = PLAYER_BASE.maxHealth, inventory = createInventory(STARTING_KIT), pouch = [], spare = [], relics = [], deck = null, background = null, trophies = [],
} = {}) {
  return {
    position: { q: position.q, r: position.r },
    background,
    ...(trophies.length ? { trophies: [...trophies] } : {}),
    health: maxHealth,
    maxHealth,
    inventory,
    pouch: pouch.map((c) => ({ id: c.id, charges: c.charges })),
    ...(spare.length ? { spare: spare.map((c) => ({ id: c.id, charges: c.charges })) } : {}),
    relics: relics.map((r) => ({ id: r.id, slotted: r.slotted })),
    // The run deck (systems/deck.js): what this expedition has added to, honed in, cut from and set aside.
    deck: {
      techniques: [...(deck?.techniques ?? [])], honed: [...(deck?.honed ?? [])], cut: { ...(deck?.cut ?? {}) },
      ...(deck?.aside?.length ? { aside: [...deck.aside] } : {}),
    },
  };
}
