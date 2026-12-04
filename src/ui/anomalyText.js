/**
 * Words for anomalies (W11; systems/anomalies.js): the readout of their
 * rules, studying and probing, the probe button, and the journal entry.
 */
import { ANOMALIES, ANOMALY } from '../data/anomalies.js';
import { ENEMY_TYPES } from '../data/enemies.js';

const nameOf = (kind) => ANOMALIES[kind]?.name ?? 'anomaly';

/** Readout text for an anomaly event, or null if `e` isn't one. */
export function describeAnomalyEvent(e) {
  switch (e.type) {
    case 'anomalyDrift': return `The ground runs like a river and carries you ${e.hexes === 1 ? 'a hex' : `${e.hexes} hexes`} along`;
    case 'anomalyStill': return 'Nothing moves here, not even the grass. The land feels every step';
    case 'anomalyLight': return `Light from nowhere shows the land around${e.drawn ? ` · ${e.drawn === 1 ? 'something sees' : `${e.drawn} things see`} you, and comes` : ''}`;
    case 'anomalyMire': return e.damage ? `The fog burns your lungs · −${e.damage} health` : e.masked ? 'The fog hides you · your filter mask keeps it out' : 'The fog hides you';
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
      return e.distance === 0 ? 'The stone strikes something buried right there' : 'The stone rings hollow — something lies very close';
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
