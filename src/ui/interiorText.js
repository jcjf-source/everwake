/**
 * Words for being inside a cave or a ruin (systems/interior.js): its events,
 * what a hex of it is, the way out, and what is refused there. Each takes
 * the `kind` of place ('cave' or 'ruin'; a cave when not given), or reads it
 * from an event's `poi` (the site's type). Pure (no DOM).
 */

const ORDINALS = ['first', 'second', 'third', 'fourth', 'fifth'];
const ordinal = (n) => ORDINALS[n] ?? `${n + 1}th`;

/** What each kind of place calls its parts. */
const WORDS = Object.freeze({
  cave: Object.freeze({
    kicker: 'Cave', place: 'cave', room: 'chamber', rooms: 'chambers', heart: 'the heart of the cave',
    door: 'the cave’s mouth', doorTitle: 'The cave’s mouth', doorKicker: 'the mouth',
    wall: 'Solid rock', floor: 'A passage', bare: 'bare rock, and nothing in it', unseen: 'Dark: not seen yet',
    out: 'to the open air', noLantern: 'with no Lantern, your light shows only the nearest rock',
    lit: 'your Lantern lights the way', unlit: 'no Lantern: you see little',
  }),
  ruin: Object.freeze({
    kicker: 'Ruins', place: 'ruin', room: 'room', rooms: 'rooms', heart: 'the heart of the ruin',
    door: 'the doorway', doorTitle: 'The doorway', doorKicker: 'the doorway',
    wall: 'A standing wall', floor: 'Open floor', bare: 'bare flagstones, and nothing in it', unseen: 'Not seen yet',
    out: 'to the open ground', noLantern: 'with no Lantern, the far ends of its halls stay dim',
    lit: 'your Lantern reaches the far walls', unlit: 'daylight through the broken roof',
  }),
});
const wordsOf = (kind) => WORDS[kind] ?? WORDS.cave;
/** The kind of place an event of the inside is about, from its site's type (`poi`: 'cave' or 'ruins'). */
const kindOf = (e) => (e.poi === 'ruins' ? 'ruin' : 'cave');

/** What the readout says with nothing chosen inside. */
export const insideHint = (kind = 'cave') => `Tap the floor to walk there. The way out is ${wordsOf(kind).door}.`;

/** A chamber by its place: "the first chamber", "the heart of the cave"; in a ruin, "the first room", "the heart of the ruin". */
export const chamberName = (c, kind = 'cave') => (c.heart ? wordsOf(kind).heart : `the ${ordinal(c.index)} ${wordsOf(kind).room}`);
const cap = (s) => s[0].toUpperCase() + s.slice(1);

/** Format a small item bundle (`{ herbs: 1, stone: 2 }`) for an alcove find. */
function foundText(found) {
  const parts = Object.entries(found ?? {}).filter(([, n]) => n > 0).map(([id, n]) => `${n} ${id}`);
  return parts.length ? parts.join(', ') : '';
}

/**
 * One of the inside's events as a short sentence, '' for one with nothing to
 * say here, or null if it is not one of them.
 */
export function describeInteriorEvent(e) {
  const kind = kindOf(e);
  const w = wordsOf(kind);
  switch (e.type) {
    case 'interiorEntered': return `You go into ${e.name}${e.lantern === false ? `: ${w.noLantern}` : ''}`;
    // (Coming out is told by `interiorLeft`; this one is the journal's: `walkedJournalText`.)
    case 'interiorWalked': return '';
    // (Leaving it be is told by its scene.)
    case 'interiorLeft': return e.leftBe ? '' : e.opened > 0 ? `You come out of ${e.name}: there is no going back in` : `You come out of ${e.name}${e.nooks ? '' : ', nothing touched'}`;
    case 'chamberEntered': return e.event ? cap(chamberName({ heart: e.heart, index: e.chamber }, kind)) : `${cap(chamberName({ heart: e.heart, index: e.chamber }, kind))}: ${w.bare}`;
    case 'nookFound': {
      const loot = foundText(e.found);
      if (e.kind === 'light') return kind === 'ruin' ? 'You kindle the brazier: warm light floods the wing' : 'You wake the crystal cluster: cold light spills through the rock';
      if (e.kind === 'note') return `${e.note}${loot ? ` (+${loot})` : ''}`;
      if (e.kind === 'seam') return `Your picks crack the seam free${loot ? `: +${loot}` : ''}`;
      return `Tucked in the alcove${loot ? `: +${loot}` : ', a find you have no room for'}`;
    }
    case 'nookLocked': return 'A cracked mineral seam glints in the stone · Picks would break it free';
    default: return null;
  }
}

/** How far a place was walked: "2 of 3 chambers", "every chamber", with a door that shut on the rest. */
export function walkedText({ entered, rooms, sealed = false }, kind = 'cave') {
  const w = wordsOf(kind);
  const far = entered >= rooms ? (rooms === 1 ? `its one ${w.room}` : `every ${w.room}`) : `${entered} of ${rooms} ${w.rooms}`;
  return sealed && entered < rooms ? `${far}, and a door shut on the rest` : far;
}

/** The journal's line for a cave or a ruin come out of (`interiorWalked`; `name` as the journal names places). */
export const walkedJournalText = (e, name) => `Walked ${name}: ${walkedText(e, kindOf(e))}`;

/**
 * What a place is called on its arrival card (ui/caveVeil.js): its name, and how deep it goes. `depth` is one
 * pip a chamber, the heart last (drawn under the line), and `depthLabel` the same in words: "I of III · the heart".
 */
export function arrivalCard({ name, rooms, lantern, kind = 'cave' }) {
  const w = wordsOf(kind);
  const roman = ['I', 'II', 'III', 'IV', 'V', 'VI'];
  return {
    kicker: w.kicker,
    title: name,
    line: `${rooms === 1 ? `One ${w.room}` : `${['Two', 'Three', 'Four'][rooms - 2] ?? rooms} ${w.rooms}`} · ${lantern ? w.lit : w.unlit}`,
    depth: Array.from({ length: rooms }, (_, i) => ({ heart: i === rooms - 1, label: roman[i] ?? String(i + 1) })),
    depthLabel: `${roman[rooms - 1] ?? rooms} deep · the last is the heart`,
  };
}

/** What a nook reads as on hover or tap, before and after it is claimed. */
function nookLabel(n, kind) {
  if (n.kind === 'light') return n.claimed ? (kind === 'ruin' ? 'Lit brazier' : 'Glowing crystal') : (kind === 'ruin' ? 'Unlit brazier · step in to kindle' : 'Dormant crystal · step in to wake');
  if (n.claimed) return 'Searched alcove';
  if (n.kind === 'seam') return 'Cracked mineral seam · needs Picks';
  if (n.kind === 'note') return 'Company cairn & note';
  return 'Tucked salvage stash';
}

/**
 * A hex inside, as the readout says it. `layout`: the place's
 * (world/interiorGen.js); `chambers`: as they stand (systems/interior.js
 * chambersOf); `known`: whether the hex has been seen; `nooks`: optional
 * list from `nooksOf(game)`.
 */
export function describeInsideHex(layout, chambers, h, { known = true, here = false, nooks = null } = {}) {
  const w = wordsOf(layout.kind);
  if (!known) return w.unseen;
  if (layout.warded?.(h)) return 'Sealed · find the door with three hollows';
  if (!layout.isWalkable(h)) return w.wall;
  const tail = here ? ' · you are here' : '';
  if (h.q === layout.mouth.q && h.r === layout.mouth.r) return `${w.doorTitle}: the way out${tail}`;
  const c = chambers[layout.chamberAt(h)];
  if (c) return `${cap(chamberName(c, layout.kind))} · ${c.opened ? 'done with' : c.hint || 'not yet entered'}${tail}`;
  const ni = layout.nookAt ? layout.nookAt(h) : -1;
  const nook = ni >= 0 ? (nooks?.[ni] ?? layout.nooks?.[ni]) : null;
  if (nook) return `${nookLabel(nook, layout.kind)}${tail}`;
  return `${w.floor}${tail}`;
}

/** The status line inside: "Inside Dark hollow · 1 of 3 chambers opened". */
export function describeInsideStatus(name, chambers, kind = 'cave') {
  return `Inside ${name} · ${chambers.filter((c) => c.opened).length} of ${chambers.length} ${wordsOf(kind).rooms} opened`;
}

/** A walk inside, as it goes. */
export const describeInsideWalk = (done, total) => `Walking · ${done} of ${total}`;
export const INSIDE_STOPPED = 'You stop';
export const INSIDE_NO_WAY = 'No way there that you have seen';

/**
 * The button and place card for coming out (ui/contextActions.js), at the
 * mouth. `opened`: chambers opened; `rooms`: how many the place has.
 */
export function leaveButton({ name, opened, rooms, kind = 'cave' }) {
  const w = wordsOf(kind);
  const state = opened === 0 ? 'Nothing touched: you can come back'
    : opened < rooms ? `${rooms - opened} ${rooms - opened === 1 ? w.room : w.rooms} unopened: there is no coming back in`
      : `Every ${w.room} opened`;
  return {
    text: kind === 'ruin' ? 'Leave ruins' : 'Leave cave',
    where: '',
    label: `Go out of ${name} ${w.out} (${state.toLowerCase()})`,
    card: { kicker: `${w.kicker} · ${w.doorKicker}`, title: name, lines: [{ kind: 'state', text: state }], threat: null },
  };
}

/** Why coming out was refused. */
export function describeLeaveRefused(reason, kind = 'cave') {
  if (reason === 'notAtMouth') return `The way out is ${wordsOf(kind).door}: walk back to it`;
  return 'You cannot leave now';
}

/** What is said of a thing that can't be done from inside (the map's own actions, looking elsewhere). */
export const describeInsideOnly = (name, kind = 'cave') => `You are inside ${name}: come out by ${kind === 'ruin' ? 'its doorway' : 'its mouth'} first`;

/** The readout's line when the heart of a place first comes into sight (main.js; render/interiorMarks.js names it over its beacon). */
export function heartSeenText(name, kind = 'cave') {
  return kind === 'ruin'
    ? `The heart of ${name} lies ahead: light falls on its far hall`
    : `The heart of ${name} lies ahead: a glow where the rock opens out`;
}

/**
 * The Home line inside (ui/wakeBar.js): the way out, and how far it is by the floor seen (`steps`, null if
 * there is no way over it); `here` when the wanderer stands at it. Short, for a phone's bar: `text`; in full,
 * for its title: `full`. Pressing it walks there (main.js).
 */
export function wayOutLine({ steps = null, here = false }, kind = 'cave') {
  const w = wordsOf(kind);
  if (here) return { text: 'Way out: here', full: `Way out: you stand at ${w.door}` };
  if (steps === null) return { text: `Way out: ${w.doorKicker}`, full: `Way out: ${w.door}` };
  const n = `${steps} ${steps === 1 ? 'step' : 'steps'}`;
  return { text: `Way out: ${n}`, full: `Way out: ${w.door}, ${n} back` };
}
/** What pressing the Home line does inside (its title). */
export const WAY_OUT_PRESS = 'press to walk back to it';

/**
 * How deep a place has been opened, for the pips beside the turn (ui/hud.js showDepth): one pip a chamber, in
 * order, the heart last; `label` says it in words ("1 of 3 rooms opened · the heart not yet").
 */
export function depthPips(chambers, kind = 'cave') {
  const w = wordsOf(kind);
  const pips = [...chambers].sort((a, b) => Number(a.heart) - Number(b.heart) || a.index - b.index).map((c) => ({ opened: !!c.opened, heart: !!c.heart }));
  const opened = pips.filter((p) => p.opened).length;
  const heart = pips.find((p) => p.heart);
  return { pips, label: `${opened} of ${pips.length} ${w.rooms} opened${heart ? (heart.opened ? ' · the heart reached' : ' · the heart not yet') : ''}` };
}
