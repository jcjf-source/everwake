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
 * W07 wrote the first seven; W08 fills the pool to sixteen, with more gifts
 * in the Quiet (`maxWake` keeps the gentlest ones out of later bands),
 * hazards from Stirring (`minWake: 25`), and the hostile ones of Breaking
 * (`minWake: 100`, §5.2): no gifts there, only costs to choose between.
 *
 * Writing them: one or two real options and a way to walk on. Gifts in the
 * Quiet; from Stirring some are hazards.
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
          { weight: 1, text: 'They end at the thicket, and the thicket bursts open.', effects: [{ battle: { enemies: ['boar'] , modifiers: ['ambush'] } }, { reward: 'materials' }] },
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
          { weight: 1, text: 'As you lift the pack, his hand closes on your wrist.', effects: [{ battle: { enemies: ['skeleton'] , modifiers: ['ambush'] } }, { reward: 'satchel' }] },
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
        outcomes: [{ weight: 1, text: 'You plant your feet and wait. It comes.', effects: [{ battle: { enemies: ['wolf'] , modifiers: ['readied'] } }, { items: { food: 2 } }] }],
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
          { weight: 1, text: 'It is on you before you have gone ten strides.', effects: [{ damage: 3 }, { battle: { enemies: ['wolf'] , modifiers: ['ambush'] } }] },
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
  {
    id: 'travelBerries',
    title: 'Brambles',
    sites: ['travel'],
    tiers: ['inner', 'mid'],
    maxWake: 49,
    hint: 'Brambles heavy with fruit.',
    text: 'The path runs through a thicket of brambles, heavy with blackberries nobody has picked.',
    options: [
      { label: 'Eat your fill', outcomes: [{ weight: 1, text: 'Purple-handed and better for it.', effects: [{ heal: 4 }] }] },
      { label: 'Pick some for later', outcomes: [{ weight: 1, text: 'You fill your hat.', effects: [{ items: { food: 2 } }] }] },
      walkOn(),
    ],
  },
  {
    id: 'travelCart',
    title: 'The overturned cart',
    sites: ['travel'],
    tiers: ['inner', 'mid'],
    maxWake: 74,
    hint: 'A cart on its side.',
    text: 'A cart lies on its side in the ditch, one wheel smashed. Whatever pulled it is gone. The load is still under the canvas.',
    options: [
      { label: 'Go through the load', outcomes: [{ weight: 1, text: 'Most of it is spoiled. Not all of it.', effects: [{ reward: 'satchel' }] }] },
      { label: 'Break up the cart for wood', outcomes: [{ weight: 1, text: 'Seasoned planks, already cut.', effects: [{ items: { wood: 4 } }] }] },
      walkOn(),
    ],
  },
  {
    id: 'travelHermit',
    title: 'The hermit',
    sites: ['travel'],
    tiers: ['inner', 'mid', 'deep'],
    maxWake: 74,
    hint: 'Smoke from a hut off the path.',
    text: 'An old woman sits outside a turf hut, grinding something in a bowl. She looks up at you without surprise. “Trade?” she says.',
    options: [
      {
        label: 'Trade herbs for a potion',
        requires: { items: { herbs: 2 } },
        outcomes: [{ weight: 1, text: 'She sniffs your herbs, nods, and hands you a stoppered flask.', effects: [{ items: { herbs: -2 } }, { items: { healingPotion: 1 } }] }],
      },
      { label: 'Ask her the way', outcomes: [{ weight: 1, text: 'She draws the land in the dirt with her pestle, and doesn’t ask why you want to know.', effects: [{ reveal: 6 }] }] },
      walkOn('She goes back to her grinding.'),
    ],
  },
  {
    id: 'travelBrokenBridge',
    title: 'The broken bridge',
    sites: ['travel'],
    tiers: ['inner', 'mid', 'deep'],
    hint: 'A bridge with its middle gone.',
    text: 'The footbridge over the stream has lost its middle span. The stream is not deep, but it is fast.',
    options: [
      {
        label: 'Wade across',
        risk: 'The stones are slick.',
        outcomes: [
          { weight: 2, text: 'Cold to the thigh, but you keep your feet.', effects: [] },
          { weight: 1, text: 'You go under once, hard, and come up downstream.', effects: [{ damage: 3 }] },
        ],
      },
      {
        label: 'Lay a plank over the gap',
        requires: { items: { wood: 2 } },
        outcomes: [{ weight: 1, text: 'It holds. Under the far end of the bridge, someone has tied a bundle to keep it dry.', effects: [{ items: { wood: -2 } }, { reward: 'materials' }] }],
      },
      { label: 'Go round by the ford', outcomes: [{ weight: 1, text: 'A long way round, but a dry one.', effects: [{ wake: 3 }] }] },
    ],
  },
  {
    id: 'travelCrows',
    title: 'The crows',
    sites: ['travel'],
    tiers: ['inner', 'mid', 'deep'],
    minWake: 25,
    hint: 'Crows, a lot of them.',
    text: 'Crows lift out of the trees as you pass, more than you can count, and wheel overhead shouting. Every creature for a mile now knows where you are.',
    options: [
      {
        label: 'See what they were eating',
        risk: 'Something else may want it too.',
        outcomes: [
          { weight: 1, text: 'A dead traveller, and a pack the crows couldn’t open.', effects: [{ reward: 'satchel' }] },
          { weight: 1, text: 'A dead traveller, and the wolf that killed him, coming back for the rest.', effects: [{ battle: { enemies: ['wolf'] } }, { reward: 'satchel' }] },
        ],
      },
      { label: 'Keep low and hurry on', outcomes: [{ weight: 1, text: 'Their shouting follows you a long way.', effects: [{ wake: 4 }] }] },
    ],
  },
  {
    id: 'travelSinkingGround',
    title: 'Soft ground',
    sites: ['travel'],
    tiers: ['mid', 'deep'],
    minWake: 25,
    hint: 'The ground gives underfoot.',
    text: 'The ground turns soft, then wet, then gives way to your knees. The bog stretches ahead and to either side.',
    options: [
      { label: 'Push straight through', outcomes: [{ weight: 1, text: 'It drags at you every step, and something in it bites.', effects: [{ damage: 4 }] }] },
      { label: 'Go the long way round', outcomes: [{ weight: 1, text: 'Firm ground, but a long way, and the land notices how long you are out.', effects: [{ wake: 5 }] }] },
    ],
  },
  {
    id: 'travelPilgrim',
    title: 'The pilgrim',
    sites: ['travel'],
    tiers: ['mid', 'deep'],
    maxWake: 99,
    hint: 'A figure in grey on the path.',
    text: 'A pilgrim in grey walks towards you, a closed eye stitched on her hood. She is going to the shrines, she says, to help them sleep. She hasn’t eaten in days.',
    options: [
      {
        label: 'Share your food',
        requires: { items: { food: 1 } },
        outcomes: [{ weight: 1, text: 'She eats, and blesses you in a language you don’t know. The air feels quieter after she has gone.', effects: [{ items: { food: -1 } }, { wake: -5 }] }],
      },
      { label: 'Ask her about the shrines', outcomes: [{ weight: 1, text: 'She knows where every one of them stands, and tells you.', effects: [{ reveal: 7 }] }] },
      walkOn('She blesses you anyway.'),
    ],
  },
  {
    id: 'travelHunted',
    title: 'Hunted',
    sites: ['travel'],
    tiers: ['inner', 'mid', 'deep'],
    minWake: 100,
    hint: 'Something keeping pace.',
    text: 'For a mile now, something has kept pace with you in the trees. When you stop, it stops. It is getting closer.',
    options: [
      { label: 'Turn and fight', outcomes: [{ weight: 1, text: 'They come out of the trees together.', effects: [{ battle: { enemies: ['wolf', 'wolf'] , modifiers: ['readied'] } }] }] },
      {
        label: 'Run',
        risk: 'You will have to be faster than them.',
        outcomes: [
          { weight: 1, text: 'You run until your lungs burn, and lose them.', effects: [{ wake: 4 }] },
          { weight: 1, text: 'One of them catches your leg before you break away.', effects: [{ damage: 5 }, { wake: 4 }] },
        ],
      },
    ],
  },
  {
    id: 'travelOpenGround',
    title: 'The ground opens',
    sites: ['travel'],
    tiers: ['inner', 'mid', 'deep'],
    minWake: 100,
    hint: 'A sound under the ground.',
    text: 'The ground shudders and splits along the path ahead, and from the crack comes a sound like many people breathing in their sleep, about to wake.',
    options: [
      { label: 'Stand still until it passes', outcomes: [{ weight: 1, text: 'The breathing slows. The crack closes over you as you stand on it, and grips your boots before it lets go.', effects: [{ damage: 5 }, { wake: -4 }] }] },
      { label: 'Jump the crack and keep going', outcomes: [{ weight: 1, text: 'Behind you, the breathing becomes a long, rising note.', effects: [{ wake: 8 }] }] },
    ],
  },
]);
