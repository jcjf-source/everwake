/**
 * Text for the Wakestorm (systems/wakestorm.js): the line under the Wake bar
 * while it is coming, and its events. Pure; unit tested.
 */
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/** What each shelter is called. */
const SHELTER = Object.freeze({ sanctuary: 'sanctuary ground', cave: 'a cave', ruins: 'the ruins', waystone: 'a waystone', anomaly: 'a field’s heart, blazing', wonder: 'a Wildsong shelter' });

/** Where to shelter, as the HUD says it. */
function shelterText(shelter, left) {
  if (!shelter) return 'no known shelter: find a cave, ruins, a waystone or a field’s heart';
  if (shelter.steps === 0) return `you are sheltered (${SHELTER[shelter.kind]})`;
  const far = `nearest shelter: ${SHELTER[shelter.kind]}, ${plural(shelter.steps, 'step', 'steps')}`;
  return shelter.steps > left ? `${far} (too far)` : far;
}

/**
 * The line under the Wake bar while the Wakestorm is coming (`state` from
 * wakestormOf), or null: `{ kind: 'wakestorm', text, urgent }`.
 */
export function wakestormLine(state) {
  if (!state) return null;
  const sheltered = state.shelter?.steps === 0;
  return {
    kind: 'wakestorm',
    text: `Wakestorm in ${plural(state.left, 'turn', 'turns')} · ${shelterText(state.shelter, state.left)}`,
    urgent: !sheltered && (state.left <= 3 || !state.shelter || state.shelter.steps > state.left),
  };
}

/** A Wakestorm event as a short sentence, or null for any other event. */
export function describeWakestormEvent(e) {
  switch (e.type) {
    case 'wakestormWarned':
      return `The sky reddens: the land draws breath · a Wakestorm strikes in ${plural(e.left, 'turn', 'turns')} · ${shelterText(e.shelter, e.left)}`;
    case 'wakestormNear':
      if (e.left > 3) return `The ground begins to shake · ${plural(e.left, 'turn', 'turns')} to the Wakestorm`;
      return e.left === 1 ? 'The air hums · the Wakestorm strikes next turn' : `The red deepens · ${plural(e.left, 'turn', 'turns')} to the Wakestorm`;
    case 'wakestormStruck': {
      const beasts = e.killed ? ` · ${plural(e.killed, 'beast', 'beasts')} the Wake brought ${e.killed === 1 ? 'dies' : 'die'} in it` : '';
      if (e.shelter) return `The Wakestorm breaks over you, and passes · you are safe in ${SHELTER[e.shelter]}${beasts}`;
      if (e.calm >= 100) return `The Wakestorm breaks over you, and the Unrippled does not stir · it passes${beasts}`;
      return `The Wakestorm catches you in the open${e.calm ? ' · the Unrippled takes half of it' : ''} · −${e.damage} health (${e.health}/${e.maxHealth})${beasts}`;
    }
    default: return null;
  }
}
