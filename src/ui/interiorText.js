/**
 * Words for being inside a cave (systems/interior.js): its events, what a
 * hex of it is, the way out, and what is refused there. Pure (no DOM).
 */

const ORDINALS = ['first', 'second', 'third', 'fourth', 'fifth'];
const ordinal = (n) => ORDINALS[n] ?? `${n + 1}th`;

/** What the readout says with nothing chosen inside. */
export const INSIDE_HINT = 'Tap the floor to walk there. The way out is the cave’s mouth.';

/** A chamber by its place in the cave: "the first chamber", "the heart of the cave". */
export const chamberName = (c) => (c.heart ? 'the heart of the cave' : `the ${ordinal(c.index)} chamber`);
const cap = (s) => s[0].toUpperCase() + s.slice(1);

/**
 * One of the cave's events as a short sentence, '' for one with nothing to
 * say here, or null if it is not one of them.
 */
export function describeInteriorEvent(e) {
  switch (e.type) {
    case 'interiorEntered': return `You go into ${e.name}${e.lantern === false ? ': with no Lantern, your light shows only the nearest rock' : ''}`;
    // (Coming out is told by `interiorLeft`; this one is the journal's: `caveJournalText`.)
    case 'caveWalked': return '';
    // (Leaving it be is told by its scene.)
    case 'interiorLeft': return e.leftBe ? '' : e.opened > 0 ? `You come out of ${e.name}: there is no going back in` : `You come out of ${e.name}, nothing touched`;
    case 'chamberEntered': return e.event ? cap(chamberName({ heart: e.heart, index: e.chamber })) : `${cap(chamberName({ heart: e.heart, index: e.chamber }))}: bare rock, and nothing in it`;
    default: return null;
  }
}

/** How far a cave was walked: "2 of 3 chambers", "every chamber", with a door that shut on the rest. */
export function walkedText({ entered, rooms, sealed = false }) {
  const far = entered >= rooms ? (rooms === 1 ? 'its one chamber' : 'every chamber') : `${entered} of ${rooms} chambers`;
  return sealed && entered < rooms ? `${far}, and a door shut on the rest` : far;
}

/** The journal's line for a cave come out of (`caveWalked`; `name` as the journal names places). */
export const caveJournalText = (e, name) => `Walked ${name}: ${walkedText(e)}`;

/** What a cave is called on its arrival card (ui/caveVeil.js): its name, and how deep it goes. */
export function arrivalCard({ name, rooms, lantern }) {
  return {
    kicker: 'Cave',
    title: name,
    line: `${rooms === 1 ? 'One chamber' : `${['Two', 'Three', 'Four'][rooms - 2] ?? rooms} chambers`} · ${lantern ? 'your Lantern lights the way' : 'no Lantern: you see little'}`,
  };
}

/**
 * A hex inside, as the readout says it. `layout`: the cave's
 * (world/interiorGen.js); `chambers`: as they stand (systems/interior.js
 * chambersOf); `known`: whether the hex has been seen.
 */
export function describeInsideHex(layout, chambers, h, { known = true, here = false } = {}) {
  if (!known) return 'Dark: not seen yet';
  if (!layout.isWalkable(h)) return 'Solid rock';
  const tail = here ? ' · you are here' : '';
  if (h.q === layout.mouth.q && h.r === layout.mouth.r) return `The cave’s mouth: the way out${tail}`;
  const c = chambers[layout.chamberAt(h)];
  if (!c) return `A passage${tail}`;
  return `${cap(chamberName(c))} · ${c.opened ? 'done with' : 'not yet entered'}${tail}`;
}

/** The status line inside: "Inside Dark hollow · 1 of 3 chambers opened". */
export function describeInsideStatus(name, chambers) {
  return `Inside ${name} · ${chambers.filter((c) => c.opened).length} of ${chambers.length} chambers opened`;
}

/** A walk inside, as it goes. */
export const describeInsideWalk = (done, total) => `Walking · ${done} of ${total}`;
export const INSIDE_STOPPED = 'You stop';
export const INSIDE_NO_WAY = 'No way there that you have seen';

/**
 * The button and place card for coming out (ui/contextActions.js), at the
 * mouth. `opened`: chambers opened; `rooms`: how many the cave has.
 */
export function leaveButton({ name, opened, rooms }) {
  const state = opened === 0 ? 'Nothing touched: you can come back'
    : opened < rooms ? `${rooms - opened} ${rooms - opened === 1 ? 'chamber' : 'chambers'} unopened: there is no coming back in`
      : 'Every chamber opened';
  return {
    text: 'Leave cave',
    where: '',
    label: `Go out of ${name} to the open air (${state.toLowerCase()})`,
    card: { kicker: 'Cave · the mouth', title: name, lines: [{ kind: 'state', text: state }], threat: null },
  };
}

/** Why coming out was refused. */
export function describeLeaveRefused(reason) {
  if (reason === 'notAtMouth') return 'The way out is the cave’s mouth: walk back to it';
  return 'You cannot leave now';
}

/** What is said of a thing that can't be done from inside (the map's own actions, looking elsewhere). */
export const describeInsideOnly = (name) => `You are inside ${name}: come out by its mouth first`;
