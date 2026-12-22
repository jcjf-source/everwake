/**
 * How the numbers on cards and on the weapon's buttons are worked out in a fight:
 *  - live (the default): what each comes to now, on the selected enemy: its armour and block, and every buff;
 *  - plain: what each is worth with the gear worn, and nothing else (systems/battle.js `plain`), so a number
 *    stays the same from turn to turn and never falls to 0 against a block.
 *
 * The choice is the player's, not a world's: it lives in the browser (localStorage `everwake-card-numbers`),
 * as the music and quality settings do, and no save changes. With no storage it lasts the session.
 */
const KEY = 'everwake-card-numbers';

/** @param {Storage | null} storage @returns {{ live: boolean, set(live: boolean): void }} */
export function createCardNumbers(storage) {
  let live = true;
  try { live = storage?.getItem(KEY) !== 'plain'; } catch { /* blocked: live */ }
  return {
    get live() { return live; },
    set(on) {
      live = !!on;
      try { storage?.setItem(KEY, live ? 'live' : 'plain'); } catch { /* the session only */ }
    },
  };
}
