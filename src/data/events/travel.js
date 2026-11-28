/**
 * Travel events (W07; design: docs/EXPLORATION_REWORK.md §5.6): short scenes
 * that happen on the way, not at a site. A check comes every few steps of
 * travel (data/expeditionTuning.js TRAVEL_EVENTS) and opens one of these
 * where the player stands (systems/travelEvents.js). They stop the
 * auto-walk; the rest of the route stays planned.
 *
 * Shape and rules: data/events.js. They differ from site events in three
 * ways: opening one adds no Wake (there is nothing to search), it has no
 * site to spend, and `reveal` and `spawn` happen around the player. The
 * hint is required by the shape but not shown: nothing is sighted.
 *
 * This is the starter set. W08 writes the full pool (about 15), including
 * the hostile ones for Breaking.
 *
 * Writing them: one or two real options and a way to walk on. Gifts in the
 * Quiet; from Stirring (`minWake: 25`) some are hazards.
 */

const walkOn = (text) => ({ label: 'Walk on', outcomes: [{ weight: 1, ...(text ? { text } : {}), effects: [] }] });

const ALL_TIERS = ['inner', 'mid', 'deep'];

export const TRAVEL_EVENTS = Object.freeze([
  {
    id: 'travelHurtTraveller',
    title: 'The hurt traveller',
    sites: ['travel'],
    tiers: ['inner', 'mid'],
    maxWake: 49,
    hint: 'Someone calling out by the path.',
    text: 'A woman sits by the path with her boot off and her ankle swollen black. She has been here since yesterday, she says, and nobody has come.',
    options: [
      {
        label: 'Dress the ankle with herbs',
        requires: { items: { herbs: 1 } },
        outcomes: [{ weight: 1, text: 'She tells you the lie of the land while you work, and presses a ration tin on you when you are done.', effects: [{ items: { herbs: -1 } }, { reveal: 5 }, { items: { rations: 1 } }] }],
      },
      {
        label: 'Help her back to the path',
        outcomes: [{ weight: 1, text: 'It is slow going with her arm over your shoulder. At the path she gives you what she can spare.', effects: [{ wake: 3 }, { reward: 'satchel' }] }],
      },
      walkOn('She calls after you for a while.'),
    ],
  },
  {
    id: 'travelStrangeLight',
    title: 'A light in the grass',
    sites: ['travel'],
    tiers: ALL_TIERS,
    hint: 'A light low over the ground.',
    text: 'A pale light hangs knee-high over the grass ahead, no brighter than a candle. When you stop, it stops. When you step towards it, it drifts away.',
    options: [
      {
        label: 'Follow it',
        risk: 'It may not be leading you anywhere you want to go.',
        outcomes: [
          { weight: 2, text: 'It leads you up a long rise and goes out at the top. From there you can see a long way.', effects: [{ reveal: 6 }] },
          { weight: 1, text: 'It goes out all at once. In the dark where it was, something is breathing.', effects: [{ wake: 4 }, { spawn: 'wolf' }] },
        ],
      },
      walkOn('You keep your eyes on the path. When you look back, it is gone.'),
    ],
  },
  {
    id: 'travelCairn',
    title: 'The cairn',
    sites: ['travel'],
    tiers: ALL_TIERS,
    hint: 'A heap of stones by the way.',
    text: 'A waymark cairn stands beside the way, taller than you. The stones at its foot have been moved and put back, more than once.',
    options: [
      {
        label: 'Take it apart',
        outcomes: [{ weight: 1, text: 'It is heavy, noisy work. Under the bottom course, a wrapped bundle.', effects: [{ wake: 2 }, { reward: 'cache' }] }],
      },
      {
        label: 'Add a stone, as travellers do',
        requires: { items: { stone: 1 } },
        outcomes: [{ weight: 1, text: 'You set your stone on the top. It is a small thing, but the land feels a little quieter for it.', effects: [{ items: { stone: -1 } }, { wake: -2 }] }],
      },
      walkOn(),
    ],
  },
  {
    id: 'travelTracks',
    title: 'Fresh tracks',
    sites: ['travel'],
    tiers: ALL_TIERS,
    hint: 'Tracks cross the path.',
    text: 'Fresh tracks cross the way, a person’s boots and, beside them, something with split hooves. They lead off towards a thicket.',
    options: [
      {
        label: 'Follow them',
        risk: 'Whoever made them may not have been hunting it. It may have been hunting them.',
        outcomes: [
          { weight: 2, text: 'They end at a hunter’s hide, long empty, with a stash under the boards.', effects: [{ reveal: 3 }, { reward: 'materials' }] },
          { weight: 1, text: 'They end at the thicket, and the thicket bursts open.', effects: [{ battle: { enemies: ['boar'] } }, { reward: 'materials' }] },
        ],
      },
      walkOn(),
    ],
  },
  {
    id: 'travelFallenTraveller',
    title: 'Someone who didn’t make it',
    sites: ['travel'],
    tiers: ['mid', 'deep'],
    hint: 'A shape lying across the path.',
    text: 'A traveller lies face down across the path, a pack still on his back. He has been here a long time.',
    options: [
      {
        label: 'Go through his pack',
        risk: 'Out here the dead don’t always stay down.',
        outcomes: [
          { weight: 3, text: 'He won’t be needing it.', effects: [{ reward: 'satchel' }] },
          { weight: 1, text: 'As you lift the pack, his hand closes on your wrist.', effects: [{ battle: { enemies: ['skeleton'] } }, { reward: 'satchel' }] },
        ],
      },
      {
        label: 'Bury him',
        outcomes: [{ weight: 1, text: 'It takes a while with only your hands. In his coat you find a tin of rations, and you keep it.', effects: [{ wake: 3 }, { items: { rations: 2 } }] }],
      },
      walkOn(),
    ],
  },
  {
    id: 'travelPacing',
    title: 'Something pacing you',
    sites: ['travel'],
    tiers: ALL_TIERS,
    minWake: 25,
    hint: 'Movement in the grass.',
    text: 'For the last mile something has been keeping pace with you through the long grass, just out of sight. It stops when you stop.',
    options: [
      {
        label: 'Turn and face it',
        outcomes: [{ weight: 1, text: 'You plant your feet and wait. It comes.', effects: [{ battle: { enemies: ['wolf'] } }, { items: { food: 2 } }] }],
      },
      {
        label: 'Throw it some food',
        requires: { items: { food: 1 } },
        outcomes: [{ weight: 1, text: 'The grass shivers where it lands, and then you are alone.', effects: [{ items: { food: -1 } }] }],
      },
      {
        label: 'Run',
        risk: 'It may be faster than you.',
        outcomes: [
          { weight: 2, text: 'You run until your lungs burn. Whatever it was, it has let you go.', effects: [{ wake: 4 }] },
          { weight: 1, text: 'It is on you before you have gone ten strides.', effects: [{ damage: 3 }, { battle: { enemies: ['wolf'] } }] },
        ],
      },
    ],
  },
  {
    id: 'travelGraveWind',
    title: 'A wind from nowhere',
    sites: ['travel'],
    tiers: ALL_TIERS,
    minWake: 25,
    hint: 'The air goes cold.',
    text: 'The air goes still, then a wind comes up the valley that smells of turned earth and old bone. Where it passes, the grass lies down flat.',
    options: [
      { label: 'Crouch low and let it pass', outcomes: [{ weight: 1, text: 'It takes a long time to pass, and you feel the land watching you the whole while.', effects: [{ wake: 5 }] }] },
      { label: 'Push on through it', outcomes: [{ weight: 1, text: 'It bites to the bone. You come out the far side shaking.', effects: [{ damage: 3 }] }] },
    ],
  },
]);
