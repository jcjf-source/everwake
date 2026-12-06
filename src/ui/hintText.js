/**
 * What each first-time hint says (ui/hints.js shows them), and which hints
 * a turn's events call for. One idea per hint, two short sentences at most:
 * the game teaches a thing when the player meets it, not before.
 *
 * Pure; unit tested.
 */
import { AFFIXES, affixDef } from '../data/elites.js';
import { AFFIX_ANSWER } from './battleText.js';

/** The hints, by key. */
export const HINTS = Object.freeze({
  wake: {
    glyph: 'wake',
    title: 'The Wake is rising',
    text: 'Every step, site and fight wakes the land, and each band makes the wilds harder. Leaving a site be calms it a little; going home ends the expedition safely.',
  },
  scene: {
    glyph: 'find',
    title: 'Every option shows what it does',
    text: 'The chips say what you get and what it costs. A dashed chip only may happen.',
  },
  fight: {
    glyph: 'fight',
    title: 'Your first fight',
    text: 'Spend your 3 energy on cards, then End turn. The mark over an enemy is what it will do next: block covers a blow.',
  },
  bleedYou: {
    glyph: 'bleed',
    title: 'You are bleeding',
    text: 'Bleed hurts at the start of each turn, a little less every time. Block doesn’t stop it.',
  },
  technique: {
    glyph: 'card',
    title: 'Something learned',
    text: 'A technique joins your deck for this expedition. Or skip it, to heal a little and gain insight.',
  },
  camp: {
    glyph: 'burn',
    title: 'You can make camp',
    text: 'Once an expedition: rest, hone a card, or study. The fire wakes the land a little.',
  },
  sanctuary: {
    glyph: 'insight',
    title: 'Home',
    text: 'Insight buys upgrades that last. More of the sanctuary opens as you bring things back.',
  },
  workshop: {
    glyph: 'tool',
    title: 'New: the Workshop',
    text: 'Turn materials and samples into tools that last, and open new ground and new options.',
  },
  prepare: {
    glyph: 'card',
    title: 'New: Prepare',
    text: 'Craft charged cards from your blueprints with what you carried home. They ride in your pouch.',
  },
});

/** The hint for affix `id`, the first time it is met: what it does, and how to fight it. */
export function affixHint(id) {
  const a = affixDef(id);
  if (!a) return null;
  return { glyph: id, title: `${a.name}: ${shortAbout(id)}`, text: AFFIX_ANSWER[id] ?? a.about };
}

/** Each affix in a few words, for the title of its hint. */
const SHORT = Object.freeze({
  enraged: 'it grows stronger each turn',
  warded: 'it re-blocks every turn',
  vengeful: 'it hits back when struck',
  wakeful: 'it can’t be slept or staggered',
  hushed: 'your loud cards are twice as loud',
  rallying: 'it brings its kin',
});
const shortAbout = (id) => SHORT[id] ?? AFFIXES[id]?.about ?? '';

/**
 * The hints a turn's `events` call for, in order: `[{ key, hint }]`.
 * `battle`: the battle under way after them (its enemies' affixes are met as it starts), or null.
 */
export function hintsFor(events, battle = null) {
  const out = [];
  const add = (key, hint) => { if (hint && !out.some((h) => h.key === key)) out.push({ key, hint }); };
  for (const e of events) {
    switch (e.type) {
      case 'battleStarted': {
        add('fight', HINTS.fight);
        for (const foe of battle?.enemies?.() ?? []) for (const a of foe.affixes ?? []) add(`affix:${a}`, affixHint(a));
        break;
      }
      case 'wakeBand': add('wake', HINTS.wake); break;
      case 'battleEnemyAttack': if (e.bleed) add('bleedYou', HINTS.bleedYou); break;
      default: break;
    }
  }
  return out;
}
