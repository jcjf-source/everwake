/**
 * Stamina for tests of other systems. Moving, gathering and searching spend
 * daily stamina (`game.expedition.stamina`); tests about other things give the
 * player plenty so stamina never gets in their way. Stamina tests pass
 * `stride: 0` or configure `game.expedition.stamina` explicitly.
 *
 * A real game never holds more stamina than its day's ceiling, and since G14
 * a save that does is refused. `settleStamina` brings a game given plenty
 * back within the ceiling; `saveGame` settles before serializing, so tests
 * that save after `giveStamina` produce saves a real game could make.
 */
import { serializeGame } from '../../src/systems/persistence.js';
import { maxStaminaOf } from '../../src/systems/stamina.js';

/** More stamina than any test spends. */
export const PLENTY = 5000;

/** Give `game.expedition` `n` stamina (and matching dayStamina). Returns the game. */
export function giveStamina(game, n = PLENTY) {
  game.expedition.stamina = n;
  game.expedition.dayStamina = Math.max(game.expedition.dayStamina ?? 0, n);
  return game;
}

/** Cap the day at the game's real ceiling (maxStaminaOf), and stamina at the day. Returns the game. */
export function settleStamina(game) {
  const x = game.expedition;
  if (!x) return game;
  x.dayStamina = Math.min(x.dayStamina, maxStaminaOf(game));
  x.stamina = Math.min(x.stamina, x.dayStamina);
  return game;
}

/** serializeGame after settleStamina (the game is settled in place, so it plays on as its reload would). */
export const saveGame = (game, opts) => serializeGame(settleStamina(game), opts);
