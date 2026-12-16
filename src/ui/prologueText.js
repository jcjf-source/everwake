/**
 * The opening of a new world (ui/prologue.js): five short illustrated beats before the first step, the first time this player
 * begins a world (ui/firstTime.js `prologue`).
 *
 * It says only what any wanderer at this fire would know, and what the game
 * shows on its first day: the land sleeps and stirs where you walk (the
 * Wake), others set out before you (the Company's Ledger), and a stair goes
 * down through the rim behind three seals (the Map marks all four from the
 * start). Why the land sleeps, and what became of the others, is the lore's
 * to tell (data/lore.js), in pieces, to those who go and find it.
 *
 * Pure; unit tested.
 */
import { GOAL } from './worldFx.js';

/**
 * The beats, in order: `line` is what is said, `shot` the beat, `art` the picture in assets/lands, `ms` how long it is held unless the player moves on. The last is the goal itself.
 */
export const PROLOGUE = Object.freeze([
  { shot: 'night', art: 'night', line: 'The land sleeps. It has slept since before anyone kept count.', ms: 5200 },
  { shot: 'stir', art: 'stir', line: 'Now it stirs. Walk out there, and it wakes around you.', ms: 5200 },
  { shot: 'fire', art: 'ledger', line: 'Others set out from this fire before you. The Company keeps a ledger of what comes back.', ms: 6200 },
  { shot: 'gate', art: 'stair', line: 'Far across the wilds, a stair is cut down through the rim of the world. Three seals hold it shut.', ms: 6400 },
  { shot: 'stone', art: 'threshold', line: GOAL, ms: 4200, title: true },
].map((b) => Object.freeze(b)));

/** What the button that leaves it says, and the line under the words. */
export const PROLOGUE_SKIP = 'Skip';
export const PROLOGUE_HINT = 'Tap to go on';

/** The least time a beat is shown before a tap moves on (so a double tap doesn't swallow one), ms. */
export const PROLOGUE_MIN_MS = 450;
