/**
 * The wanderer's look and background (data/wanderer.js): kept for good in
 * `game.progress.wanderer` ({ cloak, lantern, background }).
 *
 * The look can be changed whenever the choice is offered. The background is
 * taken on at setting out (systems/expedition.js copies it onto the player,
 * `player.background`, and systems/combat.js playerStats reads it there), so
 * changing it is refused while an expedition is under way, except on its
 * very first moment, before any time has passed: a new world opens on
 * expedition 1 at turn 0, and that is when its wanderer is chosen.
 *
 * Simulation only (no DOM).
 */
import { isBackgroundOpen } from './ledger.js';
import { CLOAK_BY_ID, LANTERN_BY_ID, BACKGROUND_BY_ID, DEFAULT_WANDERER, giftOf } from '../data/wanderer.js';

/** The wanderer chosen: `{ cloak, lantern, background }`. */
export const wandererOf = (game) => game.progress?.wanderer ?? DEFAULT_WANDERER;

/** Problem with a saved or chosen wanderer, or null. */
export function wandererProblem(w) {
  if (!w || typeof w !== 'object' || Array.isArray(w)) return 'the wanderer must be an object';
  if (!Object.hasOwn(CLOAK_BY_ID, w.cloak)) return `unknown cloak ${w.cloak}`;
  if (!Object.hasOwn(LANTERN_BY_ID, w.lantern)) return `unknown lantern ${w.lantern}`;
  if (!Object.hasOwn(BACKGROUND_BY_ID, w.background)) return `unknown background ${w.background}`;
  return null;
}

/** Has the expedition under way only just begun (no time passed since setting out)? */
export const isFreshExpedition = (game) => game.expedition?.status === 'active' && game.clock.turn === game.expedition.startTurn;

/**
 * Can the wanderer be changed to `choice` now? (changes nothing) Refusals:
 * `unknownChoice`, `locked` (a background the Company's Ledger hasn't
 * opened yet, systems/ledger.js; the one already chosen is always kept),
 * `onExpedition`.
 */
export function checkChooseWanderer(game, choice) {
  const problem = wandererProblem(choice);
  if (problem) return { ok: false, reason: 'unknownChoice', problem };
  if (choice.background !== wandererOf(game).background && !isBackgroundOpen(game, choice.background)) return { ok: false, reason: 'locked' };
  const under = game.expedition?.status === 'active' && !isFreshExpedition(game);
  if (under && choice.background !== wandererOf(game).background) return { ok: false, reason: 'onExpedition' };
  return { ok: true };
}

/**
 * Change the wanderer (checked). Takes no time. On an expedition that has
 * only just begun the player takes on the new background at once: its
 * maximum health (and health) move by the difference.
 */
export function chooseWanderer(game, choice) {
  const v = checkChooseWanderer(game, choice);
  if (!v.ok) return v;
  const next = { cloak: choice.cloak, lantern: choice.lantern, background: choice.background };
  const p = game.player;
  if (p && isFreshExpedition(game) && p.background !== next.background) {
    const more = (giftOf(next.background).maxHealth ?? 0) - (giftOf(p.background).maxHealth ?? 0);
    p.background = next.background;
    p.maxHealth += more;
    p.health = Math.max(1, Math.min(p.maxHealth, p.health + more));
  }
  game.progress.wanderer = next;
  return { ok: true };
}
