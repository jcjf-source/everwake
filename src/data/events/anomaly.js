/**
 * Anomaly events (W11, Heartfall; design: docs/EXPLORATION_REWORK.md §6.2,
 * §9.2): the scene at the heart of an anomaly field, one for each kind
 * (`anomaly` names it; systems/sites.js draws only the field's own kind).
 *
 * The heart holds the field's **Heart** (data/anomalies.js HEARTS). Its
 * scene can be opened as often as you like and spends nothing: the site is
 * spent only by lifting the Heart (the `lift` effect, systems/heartfall.js),
 * which wakes the field behind you. So the first option of each is the
 * lift, which asks for the Wake that opens Hearts (`minWake`:
 * HEARTFALL.openWake, or a Wakestorm coming) and a free hand (`noHeart`),
 * and says what it costs in its `risk`. systems/sites.js eventFor adds how
 * the Heart is now (HEART_STATE_TEXT) to the scene's text and names the
 * lift by its Heart.
 *
 * The others are small and safe to repeat: `study` (the journal entry for
 * its kind, every field of it shown for good: systems/anomalies.js), the
 * kind's sample (data/items.js, a research input, data/research.js) for
 * some Wake, and walking away (an event with no option that does nothing
 * is given STEP_AWAY as its last: systems/sites.js eventFor).
 *
 * Shape and rules: data/events.js.
 */
import { HEARTFALL } from '../anomalies.js';

/** How the Heart is now, added to its scene's text (systems/heartfall.js heartStateOf). */
export const HEART_STATE_TEXT = Object.freeze({
  sleeping: 'The Heart sleeps: it will not come away while the land is this quiet.',
  lit: 'The Heart is lit. It would come away in your hand.',
  blazing: 'The Heart blazes. Lifted now, it would be the stronger for it.',
});

/** Walking away from a heart, for an event with no such option of its own. */
export const STEP_AWAY = Object.freeze({
  label: 'Step away',
  outcomes: Object.freeze([Object.freeze({ weight: 1, text: 'You leave it as it is.', effects: Object.freeze([]) })]),
});

const LIFT = Object.freeze({ minWake: HEARTFALL.openWake, noHeart: true });
const LIFT_RISK = 'The field wakes behind you, the Hound is loosed, and every beast near comes. Carry it home.';

export const ANOMALY_EVENTS = Object.freeze([
  {
    id: 'anomalyStillwaterPool',
    title: 'The still pool',
    sites: ['anomaly'],
    anomaly: 'stillwater',
    tiers: ['inner', 'mid', 'deep'],
    hint: 'Water that doesn’t ripple.',
    text: 'At the heart of the still ground lies a pool. The water doesn’t ripple when you drop a stone in. It doesn’t even make a sound. Over it hangs a single bead of water, turning.',
    options: [
      {
        label: 'Lift the Heart',
        requires: LIFT,
        risk: LIFT_RISK,
        outcomes: [{ weight: 1, text: 'The bead comes away cold in your hand, and the pool behind you ripples for the first time. Then the ground rings like a struck bell.', effects: [{ lift: true }, { reward: 'reliquary' }] }],
      },
      { label: 'Study the water', outcomes: [{ weight: 1, text: 'You watch it a long time, testing it with stones and a stick. Its stillness stays with you.', effects: [{ study: 'stillwater' }] }] },
      { label: 'Fill a flask', risk: 'The land feels you linger.', outcomes: [{ weight: 1, text: 'The water goes into the flask without a sound, and lies still in it.', effects: [{ items: { stillwaterSample: 1 } }, { wake: 8 }] }] },
      { label: 'Step back from the pool', outcomes: [{ weight: 1, text: 'You leave the water as it was.', effects: [] }] },
    ],
  },
  {
    id: 'anomalyDriftEye',
    title: 'Where the currents meet',
    sites: ['anomaly'],
    anomaly: 'drift',
    tiers: ['inner', 'mid', 'deep'],
    hint: 'Leaves circling in still air.',
    text: 'At the field’s heart, the currents you felt on the way in meet and turn in a slow circle. In the middle of them, where nothing moves at all, the air is tied in a knot.',
    options: [
      {
        label: 'Lift the Heart',
        requires: LIFT,
        risk: LIFT_RISK,
        outcomes: [{ weight: 1, text: 'You close your hand on the knot and the circle breaks. Every current in the field turns to look for it.', effects: [{ lift: true }, { reward: 'reliquary' }] }],
      },
      { label: 'Study the currents', outcomes: [{ weight: 1, text: 'You drop leaves and watch where they go, reading the air for yards around.', effects: [{ study: 'drift' }, { reveal: 5 }] }] },
      { label: 'Hold a jar to the wind', risk: 'The land feels you linger.', outcomes: [{ weight: 1, text: 'You hold the jar open to the wind until something turns inside it.', effects: [{ items: { driftSample: 1 } }, { wake: 8 }] }] },
      { label: 'Step out of the circle', outcomes: [{ weight: 1, text: 'You leave the currents turning.', effects: [] }] },
    ],
  },
  {
    id: 'anomalyHollowLight',
    title: 'The hollow light',
    sites: ['anomaly'],
    anomaly: 'hollowLight',
    tiers: ['inner', 'mid', 'deep'],
    hint: 'A light with no source.',
    text: 'The light pools thickest here, bright as noon, though it casts no shadows. At the middle of it, in a ring of broken stone, sits the seed it grows from.',
    options: [
      {
        label: 'Lift the Heart',
        requires: LIFT,
        risk: LIFT_RISK,
        outcomes: [{ weight: 1, text: 'The seed is warm, and weighs nothing. As you take it the light goes out of the ground, and comes back white and hard.', effects: [{ lift: true }, { reward: 'reliquary' }] }],
      },
      { label: 'Study the light', outcomes: [{ weight: 1, text: 'You stand in it and look out, and learn how far it reaches and what it calls.', effects: [{ study: 'hollowLight' }, { reveal: 6 }] }] },
      { label: 'Take a shard of the light', risk: 'The land feels you linger.', outcomes: [{ weight: 1, text: 'A pebble at the edge of it glows, and keeps glowing in your hand.', effects: [{ items: { hollowLightSample: 1 } }, { wake: 8 }] }] },
      { label: 'Step out of it', outcomes: [{ weight: 1, text: 'You don’t like being so easy to see.', effects: [] }] },
    ],
  },
  {
    id: 'anomalyMirefogHeart',
    title: 'The heart of the fog',
    sites: ['anomaly'],
    anomaly: 'mirefog',
    tiers: ['inner', 'mid', 'deep'], // (no Mirefog is placed in the Inner Wilds; a field moved there by hand still has its scene)
    hint: 'Fog that lies too still.',
    text: 'In the thickest of the fog, ribs arch over a mound of bones: the fog’s other visitors, who stayed too long. Under the ribs something breathes, slow and green.',
    options: [
      {
        label: 'Lift the Heart',
        requires: LIFT,
        risk: LIFT_RISK,
        outcomes: [{ weight: 1, text: 'You reach under the ribs and take the breath out of the fog. All round you it begins to move.', effects: [{ lift: true }, { reward: 'reliquary' }] }],
      },
      { label: 'Study the fog', outcomes: [{ weight: 1, text: 'You learn its edges and how it hides you, and trace the ground beyond its rim.', effects: [{ study: 'mirefog' }, { reveal: 4 }] }] },
      {
        label: 'Stopper a vial of it',
        risk: 'The fog eats at you the longer you stay.',
        outcomes: [
          { weight: 2, text: 'You hold your breath, fill the vial and get out.', effects: [{ damage: 2 }, { items: { mirefogSample: 1 } }, { wake: 6 }] },
          { weight: 1, text: 'The stopper sticks. By the time it seals, you are coughing.', effects: [{ damage: 5 }, { items: { mirefogSample: 1 } }, { wake: 6 }] },
        ],
      },
      {
        label: 'Stopper a vial behind your mask',
        requires: { tool: 'mask' },
        outcomes: [{ weight: 1, text: 'You breathe easy and take your time over the stopper.', effects: [{ items: { mirefogSample: 1 } }, { wake: 6 }] }],
      },
    ],
  },
]);
