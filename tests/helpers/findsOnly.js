/**
 * An event set with no site events (only the travel events), for tests of
 * the find tables and the shrine's reveal: given as `game.events`, every
 * site keeps its finds, as sites did before they had events (W03, W08).
 */
import { createEventSet } from '../../src/data/events.js';
import { TRAVEL_EVENTS } from '../../src/data/events/travel.js';

export const FINDS_ONLY = createEventSet([...TRAVEL_EVENTS]);

/** Make `game`'s sites use their find tables; returns the game. */
export function findsOnly(game) {
  game.events = FINDS_ONLY;
  return game;
}
