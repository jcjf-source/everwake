/**
 * Words for what answers to the wanderer inside a cave or a ruin beside its
 * rooms (systems/mechanisms.js): its events, what a hex of it is, and the
 * winch's button. Pure (no DOM).
 */
import { WINCH } from '../systems/mechanisms.js';

const BEASTS = Object.freeze({ wolf: 'a wolf', boar: 'a boar', bear: 'a bear' });
const beastName = (id) => BEASTS[id] ?? 'a beast';
const cap = (s) => s[0].toUpperCase() + s.slice(1);

/** One of the mechanisms' events as a short sentence, '' for one with nothing to say here, or null if it is not one of them. */
export function describeMechanismEvent(e) {
  switch (e.type) {
    case 'gateSeen': return `${e.nave ? 'An iron gate bars the way' : 'A cell stands behind an iron gate'} · ${e.winch ? 'the winch would raise it' : 'its chain runs to a winch somewhere in here'}`;
    case 'winchSeen': return 'A winch, its chain running off through the wall: it raises the gates of this place';
    case 'gateRaised': return e.nave ? 'The gates grind up: the cell is open, and a short way from heart to door' : 'The gate grinds up: the cell is open';
    case 'sleeperSeen': return `${cap(beastName(e.beast))} lies asleep ahead, on something it dragged here`;
    case 'sleeperFled': return `${cap(beastName(e.beast)).replace(/^An? /, 'The ')} is up and gone past you${e.find ? ' · what it slept on lies where it left it' : ''}`;
    case 'nookOpened': return ''; // (its scene says it)
    default: return null;
  }
}

const same = (a, b) => !!a && !!b && a.q === b.q && a.r === b.r;

/**
 * What the hex `h` inside holds of them, or '' for none: for the readout,
 * in place of what the floor there is. `works`: systems/mechanisms.js
 * mechanismsOf; `known`, `here`: whether it has been seen, and is stood on.
 */
export function describeMechanismHex(works, h, { known = true, here = false } = {}) {
  if (!works || !h || !known) return '';
  const tail = here ? ' · you are here' : '';
  const gate = works.gates.find((g) => same(g.at, h));
  if (gate) {
    if (works.raised) return `A raised gate${gate.kind === 'nave' ? ': the short way between the heart and the door' : ''}${tail}`;
    return gate.kind === 'nave' ? 'A barred gate: the heart lies behind it. Its winch raises it, or go round' : 'A barred gate, a strongbox behind it: its winch raises it';
  }
  if (!works.raised && works.gates.some((g) => same(g.cell, h))) return 'A strongbox, behind the bars: the winch raises the gate';
  if (works.strongbox && same(works.strongbox, h)) return `${works.strongboxTaken ? 'The barred cell, done with' : 'The strongbox, and the way to it open'}${tail}`;
  if (same(works.winch?.at, h)) return works.raised ? `The winch, its chain wound in: the gates are up${tail}` : `A winch: it raises the gates of this place${tail}`;
  const s = works.sleeper;
  if (s && same(s.at, h)) {
    if (s.state === 'asleep') return s.find ? `${cap(beastName(s.beast))}, asleep on something · step up to it to choose: take it, strike first, or let it lie` : `${cap(beastName(s.beast))}, still asleep${tail}`;
    return s.find ? 'An empty den, and what was slept on' : `An empty den${tail}`;
  }
  return '';
}

/** The button and place card for the winch (ui/contextActions.js). `nave`: it opens the heart's own doorway too; `falling`: the place is coming down. */
export function winchButton({ name, gates, nave = false, falling = false }) {
  const opens = nave ? 'Opens the barred cell, and a shorter way from the heart to the door' : `Opens the barred ${gates > 1 ? 'cells' : 'cell'}`;
  const cost = `One turn${falling ? ', and the fall does not wait' : ''} · Wake +${WINCH.wake}`;
  return {
    text: 'Turn the winch',
    where: '',
    label: `Turn the winch of ${name}: ${opens[0].toLowerCase()}${opens.slice(1)}, for good (${cost})`,
    card: { kicker: 'Ruins · the winch', title: 'A winch and its chain', lines: [{ kind: 'state', text: opens }, { kind: 'state', text: cost }], threat: null },
  };
}

/** Why the winch was not turned. */
export function describeWinchRefused(reason) {
  if (reason === 'tooFar') return 'The winch is out of reach: walk up to it';
  if (reason === 'raised') return 'The gates are up already';
  if (reason === 'buried') return 'The winch is under the rubble';
  return 'There is no winch to turn now';
}
