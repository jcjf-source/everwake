/**
 * The brief: what a new wanderer is told on setting out, until they have
 * mastered their first technique. Three lines on the map, above the Wake
 * bar (ui/hud.js showBrief), for the first turns of an expedition or until
 * put away: what to look for, what a guard is worth, and what the Wake
 * costs. Pure; unit tested.
 */
import { masteredTechniques } from '../systems/deck.js';

/** How many turns into an expedition the brief stays up, unless put away sooner. */
export const BRIEF_TURNS = 12;

/** The brief's heading and lines. */
export const BRIEF = Object.freeze({
  title: 'Before you go far',
  lines: Object.freeze([
    'Sites on the skyline hold what you came for: tap one to walk there.',
    'Beat a site’s guard to master a technique: it starts in your deck on every expedition after.',
    'Every step, gather and fight wakes the land. When it breaks, the Hound hunts you: be home first.',
  ]),
});

/**
 * Whether the brief is up: an expedition under way, not yet `BRIEF_TURNS`
 * turns old, no technique mastered yet, and not put away (`dismissed`: the
 * number of the expedition it was put away on, or null).
 */
export function briefShown(game, dismissed = null) {
  const x = game.expedition;
  if (!x || x.status !== 'active' || dismissed === x.number) return false;
  if (masteredTechniques(game).length > 0) return false;
  return game.clock.turn - x.startTurn < BRIEF_TURNS;
}
