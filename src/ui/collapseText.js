/**
 * Words for a place coming down behind the wanderer (systems/collapse.js,
 * systems/interior.js): its events, the line under the status while it
 * falls, what a fallen or cracking hex is, and the moment over the map when
 * it begins or is outrun. Rockfall in a cave; the vault giving way in a
 * ruin. Pure (no DOM).
 */

const WORDS = Object.freeze({
  cave: Object.freeze({
    run: 'Run for the mouth',
    first: 'Behind you the heart comes down',
    underfoot: 'The floor cracks under your feet',
    nook: 'The rockfall buries an alcove',
    room: 'A chamber is lost under the rockfall',
    done: 'The rockfall stops short of the mouth',
    caught: 'The rockfall catches you and throws you clear',
    escaped: 'You come out of the mouth as the cave comes down behind you · no one will walk it again',
    status: 'The rock is coming down',
    fallen: 'Rubble: the roof came down here',
    cracking: 'Cracking: this comes down next',
    title: 'The cave is coming down',
    door: 'the mouth',
  }),
  ruin: Object.freeze({
    run: 'Run for the door',
    first: 'Behind you the heart falls in',
    underfoot: 'The flagstones crack under your feet',
    nook: 'Falling stone buries a cell',
    room: 'A room is lost under the falling stone',
    done: 'The fall stops short of the door',
    caught: 'Falling stone catches you and throws you clear',
    escaped: 'You reach the door as the vault gives way behind you · no one will walk it again',
    status: 'The vault is giving way',
    fallen: 'Rubble: the vault came down here',
    cracking: 'Cracking: this comes down next',
    title: 'The vault is giving way',
    door: 'the door',
  }),
});
const wordsOf = (kind) => WORDS[kind] ?? WORDS.cave;
const kindOf = (e) => (e.kind === 'ruin' || e.poi === 'ruins' ? 'ruin' : 'cave');
const steps = (n) => `${n} ${n === 1 ? 'step' : 'steps'}`;

/**
 * A fall's event as a short sentence, '' for one with nothing to say, or
 * null if it is not one of them.
 */
export function describeCollapseEvent(e) {
  const w = wordsOf(kindOf(e));
  switch (e.type) {
    case 'collapseBegins': {
      // (The readout's line: what to do first, and no more than fits. The title over the map says what is happening.)
      const far = Number.isFinite(e.steps) ? `: ${steps(e.steps)}` : '';
      return `${w.run}${far} · the floor falls behind you`;
    }
    case 'collapseFell': {
      const said = [];
      if (e.ring === 0) said.push(w.first);
      if (e.chambersLost > 0) said.push(w.room);
      else if (e.nooksLost > 0) said.push(w.nook);
      if (e.underfoot) said.push(w.underfoot);
      else if (e.done) said.push(w.done);
      return said.join(' · ');
    }
    case 'collapseCaught':
      return `${w.caught} · ${e.damage > 0 ? `−${e.damage} health` : 'bruised, and no worse'} · the fall stops`;
    case 'collapseEscaped': return w.escaped;
    default: return null;
  }
}

/**
 * The line added to the status while a place falls (systems/interior.js
 * collapseOf), or '' when nothing is falling.
 */
export function collapseStatus(view) {
  if (!view?.falling) return '';
  const w = wordsOf(view.kind);
  if (view.spare === null) return `${w.status} · you stand at ${w.door}`;
  if (view.spare <= 0) return `${w.status} · no step to spare: go towards ${w.door}`;
  return `${w.status} · ${steps(view.spare)} to spare`;
}

/** The readout as the fall begins: that alone, whatever else the turn that began it brought. */
export function collapseReadout(events) {
  const begun = (events ?? []).find((e) => e.type === 'collapseBegins');
  return begun ? describeCollapseEvent(begun) : null;
}

/**
 * The readout for each step of a walk while the place comes down: how far there is to go, how near the fall is, and
 * what it has just taken. `view`: systems/interior.js collapseOf; `way`: `{ here, steps }` to the mouth.
 */
export function collapseStepText(events, view, way) {
  const w = wordsOf(view.kind);
  if (way?.here) return `${w.door[0].toUpperCase()}${w.door.slice(1)}: go out, before it is buried`;
  const far = way && way.steps !== null && way.steps !== undefined ? `${steps(way.steps)} to ${w.door}` : w.run;
  if (view.spare !== null && view.spare <= 0) return `${w.underfoot} · ${far}`;
  const fell = (events ?? []).find((e) => e.type === 'collapseFell');
  const took = fell ? (fell.chambersLost > 0 ? w.room : fell.nooksLost > 0 ? w.nook : fell.ring === 0 ? w.first : '') : '';
  if (took) return `${took} · ${far}`;
  return view.spare === null ? far : `${far} · ${view.spare} to spare`;
}

/** What a hex of the place is, if the fall has to do with it ('' if not): rubble, or cracking. */
export function describeCollapseHex(view, h) {
  if (!view || !h) return '';
  const at = (list) => list.some((x) => x.q === h.q && x.r === h.r);
  const w = wordsOf(view.kind);
  if (at(view.fallen)) return w.fallen;
  if (at(view.next)) return w.cracking;
  return '';
}

/** The moment over the map (ui/momentCard.js) for a turn's events: the fall beginning, or outrun. Null otherwise. */
export function collapseMoment(events) {
  const begun = events.find((e) => e.type === 'collapseBegins');
  if (begun) return { kind: 'collapse', kicker: wordsOf(kindOf(begun)).run, title: wordsOf(kindOf(begun)).title, tone: 'danger' };
  const out = events.find((e) => e.type === 'collapseEscaped');
  if (out) return { kind: 'collapse', kicker: 'Out ahead of the fall', title: 'The last to see it', tone: 'gold' };
  return null;
}
