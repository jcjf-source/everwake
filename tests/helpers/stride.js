/**
 * Stamina for tests of other systems. Moving, gathering and searching spend
 * daily stamina (`game.expedition.stamina`); tests about other things give the
 * player plenty so stamina never gets in their way. Stamina tests pass
 * `stride: 0` or configure `game.expedition.stamina` explicitly.
 */

/** More stamina than any test spends. */
export const PLENTY = 5000;

/** Give `game.expedition` `n` stamina (and matching dayStamina). Returns the game. */
export function giveStride(game, n = PLENTY) {
  game.expedition.stamina = n;
  game.expedition.dayStamina = Math.max(game.expedition.dayStamina ?? 0, n);
  return game;
}
