/**
 * Anomaly events (W11; design: docs/EXPLORATION_REWORK.md §6.2, §9.2): the
 * scene at the heart of an anomaly field, one for each kind (`anomaly`
 * names it; systems/sites.js draws only the field's own kind). The heart
 * holds what the field keeps: relics where a Drift's currents meet, a heal
 * in Stillwater, caches in Hollow Light and the richest relics in Mirefog.
 * Each has a `study` option, which fills in the journal entry for its kind
 * and shows every field of that kind for good (systems/anomalies.js).
 *
 * Shape and rules: data/events.js. W13: each heart also gives its kind's
 * sample (data/items.js, a research input, data/research.js), the "fill a
 * flask" of §6.2.
 */

export const ANOMALY_EVENTS = Object.freeze([
  {
    id: 'anomalyStillwaterPool',
    title: 'The still pool',
    sites: ['anomaly'],
    anomaly: 'stillwater',
    tiers: ['inner', 'mid', 'deep'],
    hint: 'Water that doesn’t ripple.',
    text: 'At the heart of the still ground lies a pool. The water doesn’t ripple when you drop a stone in. It doesn’t even make a sound.',
    options: [
      { label: 'Wade in', outcomes: [{ weight: 1, text: 'The cold closes over every wound you have, and closes them. The land feels you there the whole time.', effects: [{ heal: 99 }, { wake: 20 }] }] },
      { label: 'Study the water', outcomes: [{ weight: 1, text: 'You watch it a long time, testing it with stones and a stick. Its stillness stays with you.', effects: [{ study: 'stillwater' }, { wake: -4 }] }] },
      { label: 'Fill a flask', outcomes: [{ weight: 1, text: 'The water goes into the flask without a sound, and lies still in it.', effects: [{ items: { stillwaterSample: 1 } }] }] },
      {
        label: 'Throw in something you don’t need',
        requires: { items: { stone: 2 } },
        outcomes: [{ weight: 1, text: 'The stones sink without a sound. Something rises in their place.', effects: [{ items: { stone: -2 } }, { reward: 'cache' }] }],
      },
    ],
  },
  {
    id: 'anomalyDriftEye',
    title: 'Where the currents meet',
    sites: ['anomaly'],
    anomaly: 'drift',
    tiers: ['inner', 'mid', 'deep'],
    hint: 'Leaves circling in still air.',
    text: 'At the field’s heart, the currents you felt on the way in meet and turn in a slow circle. Things the drift has carried lie piled in the middle.',
    options: [
      {
        label: 'Reach into the middle',
        risk: 'The currents may take you with them.',
        outcomes: [
          { weight: 2, text: 'Your hand closes on something old and strange.', effects: [{ reward: 'reliquary' }] },
          { weight: 1, text: 'The current catches you and throws you down hard, but you keep hold of what you grabbed.', effects: [{ damage: 4 }, { reward: 'reliquary' }] },
        ],
      },
      { label: 'Study the currents', outcomes: [{ weight: 1, text: 'You drop leaves and watch where they go, reading the air for yards around.', effects: [{ study: 'drift' }, { reveal: 5 }] }] },
      { label: 'Pick over the edges', outcomes: [{ weight: 1, text: 'Driftwood and stones the current has polished smooth, and a jar you hold open to the wind until something turns inside it.', effects: [{ items: { driftSample: 1 } }, { reward: 'materials' }] }] },
    ],
  },
  {
    id: 'anomalyHollowLight',
    title: 'The hollow light',
    sites: ['anomaly'],
    anomaly: 'hollowLight',
    tiers: ['inner', 'mid', 'deep'],
    hint: 'A light with no source.',
    text: 'The light pools thickest here, bright as noon, though it casts no shadows. In it, things left behind are easy to see, and so are you.',
    options: [
      { label: 'Gather what the light shows', outcomes: [{ weight: 1, text: 'Every lost thing for yards around is lit up for you.', effects: [{ wake: 4 }, { reward: 'cache' }] }] },
      { label: 'Study the light', outcomes: [{ weight: 1, text: 'You stand in it and look out, and learn how far it reaches and what it calls.', effects: [{ study: 'hollowLight' }, { reveal: 6 }] }] },
      { label: 'Take a shard of the light', outcomes: [{ weight: 1, text: 'A pebble in the middle of it glows, and keeps glowing in your hand.', effects: [{ items: { hollowLightSample: 1 } }] }] },
      { label: 'Step out of it', outcomes: [{ weight: 1, text: 'You don’t like being so easy to see.', effects: [] }] },
    ],
  },
  {
    id: 'anomalyMirefogHeart',
    title: 'The heart of the fog',
    sites: ['anomaly'],
    anomaly: 'mirefog',
    tiers: ['mid', 'deep'],
    hint: 'Fog that lies too still.',
    text: 'In the thickest of the fog, something glints on a mound of bones: the fog’s other visitors, who stayed too long.',
    options: [
      {
        label: 'Search the mound',
        risk: 'The fog eats at you the longer you stay.',
        outcomes: [
          { weight: 1, text: 'You work fast, holding your breath.', effects: [{ damage: 3 }, { reward: 'reliquary' }] },
          { weight: 1, text: 'It takes longer than you hoped. Your lungs burn by the end.', effects: [{ damage: 6 }, { reward: 'reliquary' }] },
        ],
      },
      { label: 'Study the fog', outcomes: [{ weight: 1, text: 'You learn its edges and how it hides you, and trace the ground beyond its rim.', effects: [{ study: 'mirefog' }, { reveal: 4 }, { wake: -3 }] }] },
      {
        label: 'Stopper a vial of it',
        risk: 'The fog eats at you the longer you stay.',
        outcomes: [
          { weight: 2, text: 'You hold your breath, fill the vial and get out.', effects: [{ damage: 2 }, { items: { mirefogSample: 1 } }] },
          { weight: 1, text: 'The stopper sticks. By the time it seals, you are coughing.', effects: [{ damage: 5 }, { items: { mirefogSample: 1 } }] },
        ],
      },
      {
        label: 'Search the mound behind your mask',
        requires: { tool: 'mask' },
        outcomes: [{ weight: 1, text: 'You breathe easy and take your time, and stopper a vial of the fog before you go.', effects: [{ reward: 'reliquary' }, { items: { mirefogSample: 1 } }] }],
      },
    ],
  },
]);
