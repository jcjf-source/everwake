/**
 * Text for the wardens' script (systems/script.js), the camp
 * (systems/camp.js) and the land turning over (systems/landShift.js): the
 * journal's page of marks, and their events as sentences. Pure.
 *
 * An inscription is always written as it was seen: marks. A mark whose
 * meaning is known is followed by its word; one that isn't stands alone.
 * Nothing here says what an inscription is for.
 */
import { GLYPHS, glyphDef } from '../data/glyphs.js';
import { inscriptionsOf, inscriptionMarks, knownGlyphs } from '../systems/script.js';
import { coordText } from './hud.js';

/** One mark as it is read: "◡ sleep" when known, "◡" when not. */
const read = (m) => (m.word ? `${m.mark} ${m.word}` : m.mark);

/** An inscription's marks (systems/script.js inscriptionMarks) as a line: "◯ outer : ◡ sleep · ▲ · ◈". */
export const inscriptionLine = (marks) => `${read(marks[0])} : ${marks.slice(1).map(read).join(' · ')}`;

/** "Marks known: 2 of 9". */
export const glyphSummary = (known) => `Marks known: ${known.length} of ${GLYPHS.length}`;

/** Every mark with its word, or "?" for one not yet known: "◯ outer · ◎ ? · …". */
export const glyphKey = (known) => GLYPHS.map((g) => `${g.mark} ${known.includes(g.id) ? g.word : '?'}`).join(' · ');

/**
 * The journal's page on the script: `{ heading, key, inscriptions }`, or
 * null when the player has met none of it (no mark known, nothing copied).
 * `inscriptions`: one line each, with where it was copied.
 */
export function scriptPage(game) {
  const known = knownGlyphs(game);
  const copied = inscriptionsOf(game);
  if (!known.length && !copied.length) return null;
  return {
    heading: `The wardens’ marks · ${glyphSummary(known)}`,
    key: glyphKey(known),
    inscriptions: copied.map((x) => `${inscriptionLine(inscriptionMarks(game, x.ring))} · copied at ${coordText(x)}`),
  };
}

/** One script, camp or land event as a sentence, or null if it is not one. */
export function describeScriptEvent(e) {
  switch (e.type) {
    case 'glyphLearned': {
      const g = glyphDef(e.glyph);
      return `You learn one of the wardens’ marks: ${g.mark} means “${g.word}”`;
    }
    case 'inscriptionCopied': return 'You copy the marks into your journal';
    case 'landTurned':
      return `The land has turned over in its sleep: ${e.count === 1 ? 'one place you had emptied is' : `${e.count} places you had emptied are`} not as you left ${e.count === 1 ? 'it' : 'them'}`;
    case 'campMade': return e.sheltered ? 'You make camp out of sight of the open land' : 'You make camp';
    case 'deeperOffered': return '';
    default: return null;
  }
}

/** The Make camp button. */
export const campButton = (o = {}) => ({
  text: 'Make camp',
  short: 'Camp',
  where: '',
  label: o.quiet
    ? 'Make camp: one evening by a quiet fire (sheltered or masked by rain, less Wake), once an expedition.'
    : 'Make camp: one evening by a fire, once an expedition. The fire wakes the land a little.',
});

/** Why making camp was refused. */
export function describeCampRefused(reason) {
  switch (reason) {
    case 'camped': return 'You have made your camp for this expedition';
    case 'sanctuary': return 'No need to camp on sanctuary ground';
    case 'hunted': return 'Not while something is hunting you';
    default: return 'You cannot make camp now';
  }
}
