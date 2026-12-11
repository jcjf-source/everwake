/**
 * Words for anomalies (W11; systems/anomalies.js): the readout of their
 * rules, studying and probing, the probe button, and the journal entry.
 */
import { ANOMALIES, ANOMALY, HEARTS, HEARTFALL } from '../data/anomalies.js';
import { ENEMY_TYPES } from '../data/enemies.js';

const nameOf = (kind) => ANOMALIES[kind]?.name ?? 'anomaly';
const heartName = (kind) => HEARTS[kind]?.name ?? 'Heart';
const RANK = ['', '', ' II'];

/** A Heart by name and rank: "Wind-knot", "Wind-knot II". */
export const heartLabel = (kind, rank = 1) => `${heartName(kind)}${RANK[rank] ?? ''}`;

/** What the Heart of `kind` does at `rank` (1 or 2), as the sanctuary says it. */
export const heartPowerText = (kind, rank) => (rank >= 2 ? HEARTS[kind]?.power2 : HEARTS[kind]?.power) ?? '';

/**
 * The sanctuary's Heart socket, from systems/hearts.js heartView: a title, a
 * line, and a row for each kind `{ kind, name, text, owned, set, can }`.
 */
export function heartSocketText(view) {
  const set = view.find((v) => v.set) ?? null;
  const owned = view.filter((v) => v.rank > 0).length;
  return {
    title: 'The Heart socket',
    line: set
      ? `${heartLabel(set.kind, set.rank)} is set: ${heartPowerText(set.kind, set.rank)}`
      : owned ? 'The socket is empty. Set a Heart in it: only the one set here does anything.'
        : 'Empty. A field’s Heart, lifted once the land is Restless and carried home, is kept here for good.',
    rows: view.map((v) => ({
      kind: v.kind,
      name: v.rank > 0 ? heartLabel(v.kind, v.rank) : heartName(v.kind),
      text: v.rank > 0 ? heartPowerText(v.kind, v.rank) : `Not yet found: the Heart of a ${nameOf(v.kind)} field.`,
      owned: v.rank > 0, set: v.set, can: v.rank > 0 && v.check.ok,
    })),
  };
}

/** The line under the Wake bar while a Heart is carried (`heart`: expedition.heart; `waking`: systems/anomalies.js wakingOf; `away`: hexes from the field's heart), or null. */
export function heartLine(heart, waking, away) {
  if (!heart) return null;
  const name = heartLabel(heart.kind, heart.rank);
  if (!waking) return { kind: 'heart', text: `Carrying the ${name} · the Hound hunts you · bring it home to keep it`, urgent: false };
  const lead = away - Math.max(-1, waking.rings);
  if (away > HEARTFALL.maxRings) return { kind: 'heart', text: `Carrying the ${name} · clear of the waking ground · bring it home to keep it`, urgent: false };
  if (lead <= 0) return { kind: 'heart', text: `Carrying the ${name} · you are IN the waking ground: move`, urgent: true };
  return { kind: 'heart', text: `Carrying the ${name} · the waking ground is ${lead === 1 ? '1 hex' : `${lead} hexes`} behind you`, urgent: lead <= 1 };
}

/**
 * The Heart carried, for the status panel's chip and the card it opens (ui/hud.js showCarried), or null:
 * `{ kind, name, label, todo, lines: [{ kind: 'what' | 'do' | 'gain' | 'danger' | 'fall', text }] }`.
 * `waking`, `away`: as heartLine. `houndSlain`: the Hound has fallen this expedition.
 */
export function carriedHeartCard(heart, waking, away, { houndSlain = false } = {}) {
  if (!heart) return null;
  const name = heartLabel(heart.kind, heart.rank);
  const lead = waking ? away - Math.max(-1, waking.rings) : null;
  const ground = !waking || away > HEARTFALL.maxRings ? null
    : lead <= 0 ? 'You are in the waking ground: every turn in it hurts. Move.'
      : `The field is waking behind you, ${lead === 1 ? '1 hex' : `${lead} hexes`} back. Keep ahead of it.`;
  return {
    kind: heart.kind,
    name,
    label: `Carrying the ${name}`,
    todo: 'Bring it home to keep it',
    lines: [
      { kind: 'what', text: `${HEARTS[heart.kind]?.look ?? 'A Heart.'} The Heart of a ${nameOf(heart.kind)} field, lifted and in your hands. It is not yours yet.` },
      { kind: 'do', text: 'Carry it back to sanctuary ground and it is yours for good.' },
      { kind: 'gain', text: `Once kept and set in the sanctuary’s socket: ${heartPowerText(heart.kind, heart.rank)}` },
      ...(ground ? [{ kind: 'danger', text: ground }] : []),
      { kind: 'danger', text: houndSlain ? 'The Hound that came for it is dead.' : 'While you carry it, the Hound hunts you.' },
      { kind: 'fall', text: 'If you fall, it lies with your remains until you take them back.' },
    ],
  };
}

/** Readout text for an anomaly event, or null if `e` isn't one. */
export function describeAnomalyEvent(e) {
  switch (e.type) {
    case 'anomalyDrift': return `The ground runs like a river and carries you ${e.hexes === 1 ? 'a hex' : `${e.hexes} hexes`} along`;
    case 'anomalyStill': return 'Nothing moves here, not even the grass. The land feels every step';
    case 'anomalyLight': return `Light from nowhere shows the land around${e.drawn ? ` · ${e.drawn === 1 ? 'something sees' : `${e.drawn} things see`} you, and comes` : ''}`;
    case 'anomalyMire': return e.damage ? `The fog burns your lungs · −${e.damage} health` : e.masked ? 'The fog hides you · your filter mask keeps it out' : 'The fog hides you';
    case 'heartLifted': return `You lift the ${heartLabel(e.kind, e.rank)}${e.rank >= 2 ? ', blazing' : ''} · the field wakes behind you · ${e.hunters ? `${e.hunters === 1 ? 'a beast turns' : `${e.hunters} beasts turn`} your way · ` : ''}run`;
    case 'heartfallSpread': return e.battle ? 'While you fought, the waking ground came on' : e.rings === 0 ? 'Behind you the heart of the field wakes' : '';
    case 'heartfallCaught': {
      const more = e.thrown ? ` and throws you ${e.thrown.hexes === 1 ? 'a hex' : `${e.thrown.hexes} hexes`} back` : e.drawn ? ` · ${e.drawn === 1 ? 'something sees' : `${e.drawn} things see`} you, and comes` : '';
      return `${HEARTS[e.kind].caught.replace(/\.$/, '')}${more} · −${e.damage} health (${e.health}/${e.maxHealth})`;
    }
    case 'heartfallClear': return 'You are clear of the waking ground · now get the Heart home';
    case 'heartKept': return e.gained
      ? `The ${heartLabel(e.kind, e.rank)} is yours for good${e.set ? ', and set in the socket' : ''}: ${heartPowerText(e.kind, e.rank)}`
      : `You own a ${heartName(e.kind)} as good already · +${e.insight} insight`;
    case 'heartSet': return e.kind ? `The ${heartLabel(e.kind, e.rank)} is set in the socket: ${heartPowerText(e.kind, e.rank)}` : 'The socket is empty';
    case 'anomalyStudied': return `You understand the ${nameOf(e.kind).toLowerCase()} now: ${ANOMALIES[e.kind].rule}`;
    case 'probed': {
      if (!e.field) return 'The stone lands with a thud. Nothing strange there';
      return e.kind ? `The stone hangs in the air a moment: ${nameOf(e.kind)} ground` : 'The stone hangs in the air a moment, then falls wrong: anomaly ground';
    }
    case 'enemyLured': {
      const name = ENEMY_TYPES[e.enemy]?.name?.toLowerCase() ?? e.enemy;
      return `The clatter draws the ${name} towards the sound`;
    }
    case 'leadPinged':
      return e.distance === 0 ? 'The stone strikes something buried right there' : 'The stone rings hollow: something lies very close';
    default: return null;
  }
}

/** The journal line for a studied anomaly. */
export const anomalyJournalText = (e) => `Studied the ${nameOf(e.kind)}: ${ANOMALIES[e.kind]?.rule ?? ''}`;

/** The context button for throwing a stone at `at` (a hex `distance` away). */
export function probeButton(distance) {
  return { text: 'Throw a stone', where: `${distance} ${distance === 1 ? 'hex' : 'hexes'}`, label: `Throw a stone at the selected hex, ${distance} away, to test ground or distract foes (uses 1 stone)` };
}

/** Why a probe was refused. */
export function describeProbeRefused(reason) {
  switch (reason) {
    case 'tooFar': return `Throw a stone · pick a hex within ${ANOMALY.probeRange}`;
    case 'noStone': return 'Throw a stone · you have no stone';
    default: return 'Throw a stone · not there';
  }
}

/** The shimmer's words when its heart is selected before the kind is studied. */
export const shimmerText = (kind, studied) => (studied ? `${nameOf(kind)}: ${ANOMALIES[kind].rule}` : 'A shimmer: the land has rules of its own here. Study it, or throw a stone to test the ground');
