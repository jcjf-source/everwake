/**
 * What each first-time hint says (ui/hints.js shows them), and which hints
 * a turn's events call for. One idea per hint, two short sentences at most:
 * the game teaches a thing when the player meets it, not before.
 *
 * Pure; unit tested.
 */
import { AFFIXES, affixDef } from '../data/elites.js';
import { AFFIX_ANSWER, keepDue } from './battleText.js';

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
    text: 'Each turn: Attack, Guard or your weapon’s skill, once; up to two cards; then End turn. The mark over an enemy is what it will do next: Guard or block covers a blow.',
  },
  keep: {
    glyph: 'card',
    title: 'Keep a card',
    text: 'Two cards a turn. Tap one you didn’t play to keep it for next turn, in place of one drawn; then End turn.',
  },
  glow: {
    glyph: 'glow',
    title: 'Your lantern’s Glow',
    text: 'Attack and Guard each give 1 Glow, and so does ending a turn with energy left. Your weapon’s skill spends it; the first blow each round that hurts you takes 1.',
  },
  bleedYou: {
    glyph: 'bleed',
    title: 'You are bleeding',
    text: 'Bleed hurts at the start of each turn, a little less every time. Block doesn’t stop it.',
  },
  chill: {
    glyph: 'chill',
    title: 'You are chilled',
    text: 'You draw a card fewer each turn, and what chilled you strikes harder for it. Spend any Glow, on your skill or a kindled card, and it burns off.',
  },
  spores: {
    glyph: 'spores',
    title: 'Spores settle on you',
    text: 'At 6 they bloom as your turn begins, past any block. Each Guard brushes 2 off.',
  },
  held: {
    glyph: 'held',
    title: 'It has hold of you',
    text: 'You have less energy each turn, and can’t flee. Damage it, by as much as its grip, and it lets go.',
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
  // Told once the Hound's coming has been put away (ui/houndBeat.js; main.js), not with the turn's other hints.
  hound: {
    glyph: 'fight',
    title: 'The Hound',
    text: 'It hunts you and never gives up, but it can’t follow you onto sanctuary ground: going home ends the hunt. Or fight it: hard, but killing it wins a relic and sets the Wake back a little.',
  },
  sanctuary: {
    glyph: 'insight',
    title: 'Home',
    text: 'Tap a station to open it. Insight buys upgrades at the stone, and more of the sanctuary opens as you bring things back.',
  },
  workshop: {
    glyph: 'tool',
    title: 'New: the workbench',
    text: 'Build for a bonus on safe returns, make lasting tools or craft charged cards for your pouch.',
  },
  prepare: {
    glyph: 'card',
    title: 'New: the armoury',
    text: 'Compare and temper gear, slot relics and manage your pouch. Mastery is kept at the Insight stone.',
  },
});

/** Hints about a fight are only told over one: one still unread as it ends waits for the next (ui/hints.js). */
export const isFightHint = (key) => key.startsWith('affix:') || ['fight', 'keep', 'glow', 'bleedYou', 'chill', 'spores', 'held'].includes(key);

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
  shrouded: 'spells do half against it',
});
const shortAbout = (id) => SHORT[id] ?? AFFIXES[id]?.about ?? '';

/**
 * The hints a turn's `events` call for, in order: `[{ key, hint }]`.
 * `battle`: the battle under way after them (its enemies' affixes are met as it starts; once the
 * turn's cards are played and one is left to keep, Keep is told), or null.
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
      case 'battleAfflicted': { const key = e.status === 'grip' ? 'held' : e.status; add(key, HINTS[key]); break; }
      // The first Glow gained (an Attack, a Guard, energy left over): what it is for.
      case 'battleGlow': if (e.change > 0) add('glow', HINTS.glow); break;
      default: break;
    }
  }
  if (events.length > 0 && battle?.turnState && keepDue(battle)) add('keep', HINTS.keep);
  return out;
}
