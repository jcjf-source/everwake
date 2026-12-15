/**
 * Cave events (W08; design: docs/EXPLORATION_REWORK.md §6): caves in every
 * tier. Caves are about the dark: what lives there, what washed in, and
 * what is worth the risk of going further in. Several options need the
 * Lantern (W13) and show greyed until then.
 *
 * Shape and rules: data/events.js. What each effect does in the game:
 * systems/sites.js. Searching a cave raises the Wake by WAKE.site (W06).
 */

const leave = (text) => ({ label: 'Leave it be', outcomes: [{ weight: 1, ...(text ? { text } : {}), effects: [] }] });

export const CAVE_EVENTS = Object.freeze([
  {
    id: 'caveDarkMouth',
    title: 'The long dark',
    sites: ['cave'],
    tiers: ['inner', 'mid'],
    hint: 'Loose rock, and the dark beyond it.',
    text: 'The cave goes back further here than your light does. Loose rock and old bones are scattered across the floor.',
    options: [
      { label: 'Search the loose rock', outcomes: [{ weight: 1, text: 'Good stone, broken loose and easy to carry.', effects: [{ items: { stone: 3 } }] }] },
      {
        label: 'Feel your way in',
        risk: 'You can’t see the floor.',
        outcomes: [
          { weight: 2, text: 'Far back, a dry ledge where someone stored things.', effects: [{ reward: 'materials' }] },
          { weight: 1, text: 'The floor drops away under you. You climb out bruised, but not empty-handed.', effects: [{ damage: 4 }, { reward: 'materials' }] },
        ],
      },
      {
        label: 'Light the way in',
        requires: { tool: 'lantern' },
        outcomes: [{ weight: 1, text: 'By lamplight, the whole cave: the ledge, and the cache behind it.', effects: [{ reward: 'materials' }, { reward: 'cache' }] }],
      },
    ],
  },
  {
    id: 'caveSleepingBoar',
    title: 'The sleeping boar',
    sites: ['cave'],
    tiers: ['inner'],
    hint: 'Fresh tracks lead inside.',
    text: 'A boar sleeps here on a nest of leaves, snoring. Behind it, a pack someone dropped and never came back for.',
    options: [
      { label: 'Fight it for the pack', outcomes: [{ weight: 1, text: 'It is awake and on its feet before you are halfway there.', effects: [{ battle: { enemies: ['boar'], modifiers: ['dark'] } }, { reward: 'satchel' }] }] },
      {
        label: 'Creep past it',
        risk: 'If it wakes, it will be between you and the way out.',
        outcomes: [
          { weight: 2, text: 'It snores on while you lift the pack and back away.', effects: [{ reward: 'satchel' }] },
          { weight: 1, text: 'A pebble skitters. One small eye opens.', effects: [{ wake: 2 }, { battle: { enemies: ['boar'], modifiers: ['dark'] } }, { reward: 'satchel' }] },
        ],
      },
      leave('You let it sleep.'),
    ],
  },
  {
    id: 'caveSpring',
    title: 'The spring',
    sites: ['cave'],
    tiers: ['inner', 'mid'],
    hint: 'Water running somewhere in the rock.',
    text: 'A spring wells up in a stone basin at the back of the cave and runs off into the dark through a low tunnel.',
    options: [
      { label: 'Drink and rest', outcomes: [{ weight: 1, text: 'The water is cold enough to ache. You sit by it until you feel whole again.', effects: [{ heal: 8 }, { wake: 3 }] }] },
      {
        label: 'Follow the stream',
        risk: 'The tunnel is low and wet.',
        outcomes: [
          { weight: 2, text: 'It comes out at a crack in the hillside, and you can see the land from there. Then you crawl back the way you came.', effects: [{ reveal: 6 }] },
          { weight: 1, text: 'You get stuck, badly, before you get through.', effects: [{ damage: 4 }, { reveal: 6 }] },
        ],
      },
      { label: 'Gather the cress by the basin', outcomes: [{ weight: 1, text: 'Peppery, and good in a salve.', effects: [{ items: { herbs: 3 } }] }] },
    ],
  },
  {
    id: 'caveBonePile',
    title: 'The bone pile',
    sites: ['cave'],
    tiers: ['mid', 'deep'],
    hint: 'Old bones, heaped in the dark.',
    text: 'Bones are heaped against the back wall, human and not. Some of them still wear armour. A lantern hangs from a spike above them, its glass cracked.',
    options: [
      {
        label: 'Search the bones',
        risk: 'Not all of them may be done.',
        outcomes: [
          { weight: 2, text: 'Under the heap, a small iron box.', effects: [{ reward: 'reliquary' }] },
          { weight: 1, text: 'The heap shifts and stands up.', effects: [{ battle: { enemies: ['skeleton'], modifiers: ['dark'] } }, { reward: 'reliquary' }] },
        ],
      },
      { label: 'Take the armour that’s loose', outcomes: [{ weight: 1, text: 'Most of it has rusted through. Some of it hasn’t.', effects: [{ reward: 'satchel' }] }] },
      {
        label: 'Light the passage behind them',
        requires: { tool: 'lantern' },
        outcomes: [{ weight: 1, text: 'Behind the heap, a passage the dark kept hidden, and at its end, whatever they died guarding.', effects: [{ wake: 3 }, { reward: 'reliquary' }] }],
      },
      leave('You let the dead keep their cave.'),
    ],
  },
  {
    id: 'caveCrystalVein',
    title: 'The crystal vein',
    sites: ['cave'],
    tiers: ['mid', 'deep'],
    hint: 'Something glitters in the rock.',
    text: 'A vein of pale crystal runs through the cave wall, glittering even in the dim light. The ceiling over it is cracked.',
    options: [
      { label: 'Chip at the edges', outcomes: [{ weight: 1, text: 'Small pieces, but clean.', effects: [{ items: { stone: 4 } }] }] },
      {
        label: 'Dig into the vein',
        risk: 'The ceiling doesn’t look like it wants you to.',
        outcomes: [
          { weight: 2, text: 'It comes out in great clean blocks.', effects: [{ wake: 4 }, { reward: 'materials' }, { reward: 'materials' }] },
          { weight: 1, text: 'The ceiling comes down. You crawl out from under it with what you can carry.', effects: [{ wake: 4 }, { damage: 6 }, { reward: 'materials' }] },
        ],
      },
      {
        label: 'Rope down to where it glows',
        requires: { tool: 'rope' },
        outcomes: [{ weight: 1, text: 'Down a shaft at the back, the vein opens out, and one stone in it shines with a light of its own.', effects: [{ items: { stone: 4, hollowLightSample: 1 } }] }],
      },
      leave(),
    ],
  },
  {
    id: 'caveWolfDen',
    title: 'The wolf den',
    sites: ['cave'],
    tiers: ['deep'],
    hint: 'A low growl from the dark.',
    text: 'This is a den. Two wolves watch you from the back, over the remains of a traveller and the traveller’s pack.',
    options: [
      { label: 'Fight them for it', outcomes: [{ weight: 1, text: 'They come at you together.', effects: [{ battle: { enemies: ['wolf', 'wolf'], modifiers: ['cornered'] } }, { reward: 'cache' }] }] },
      {
        label: 'Throw them food',
        requires: { items: { food: 2 } },
        outcomes: [{ weight: 1, text: 'They fight over it while you take the pack.', effects: [{ items: { food: -2 } }, { reward: 'cache' }] }],
      },
      leave('You back out slowly.'),
    ],
  },
  {
    // The run deck: somewhere dry and quiet to think.
    id: 'caveQuietLedge',
    title: 'The quiet ledge',
    sites: ['cave'],
    tiers: ['inner', 'mid', 'deep'],
    hint: 'A ledge, dry and out of the wind.',
    text: 'A dry ledge runs along the back wall here, out of the wind. Nothing lives here. It is the first place in days where nothing is watching you.',
    options: [
      { label: 'Practise where nothing can see', outcomes: [{ weight: 1, text: 'You go through it again and again in the half dark.', effects: [{ reward: 'hone' }] }] },
      { label: 'Rest, and think about what to leave behind', outcomes: [{ weight: 1, text: 'You sleep a little, and wake knowing what you can do without.', effects: [{ heal: 4 }, { reward: 'cut' }] }] },
      leave(),
    ],
  },
  // ------------------------------------------------------------ hearts
  // The heart of a cave (data/events.js `heart`): only ever its last room.
  {
    id: 'caveHeartPool',
    title: 'The still pool',
    heart: true,
    sites: ['cave'],
    tiers: ['inner', 'mid', 'deep'],
    hint: 'The sound of water, a long way in.',
    text: 'The passage ends in a chamber with a pool in its floor, lit from somewhere below by a light that is not daylight. Things have been dropped into it: you can see them on the bottom, a long way down.',
    options: [
      {
        label: 'Dive for what is down there',
        requires: { minHealth: 8 },
        risk: 'It is deeper than it looks, and very cold.',
        outcomes: [
          { weight: 2, text: 'Your hand closes on something before your breath gives out.', effects: [{ damage: 2 }, { reward: 'reliquary' }] },
          { weight: 1, text: 'You go down twice. The second time you almost do not come up.', effects: [{ damage: 6 }, { reward: 'reliquary' }] },
        ],
      },
      { label: 'Rest by the water', outcomes: [{ weight: 1, text: 'The light moves on the roof. You sleep, properly, for the first time since you set out.', effects: [{ heal: 8 }, { wake: -3 }] }] },
      leave('You watch the light a while, and go.'),
    ],
  },
  {
    id: 'caveHeartHoard',
    title: 'The hoard',
    heart: true,
    sites: ['cave'],
    tiers: ['inner', 'mid', 'deep'],
    hint: 'A reek of old kills, and something that glints.',
    text: 'The back of the cave is a lair. Whatever lives here drags things home: bones, mostly, but also packs, a split shield, and a traveller’s strongbox with tooth marks in the lid. It is home now, and it has seen you.',
    options: [
      {
        label: 'Fight it for the hoard',
        outcomes: [{ weight: 1, text: 'It comes off the heap at you, in the dark, in its own house.', effects: [{ battle: { enemies: ['bear'], modifiers: ['dark'] } }, { reward: 'reliquary' }, { reward: 'cache' }] }],
      },
      {
        label: 'Throw it meat and take what is nearest',
        requires: { items: { food: 3 } },
        outcomes: [{ weight: 1, text: 'It eats with one eye on you. You take the nearest pack and do not turn your back.', effects: [{ items: { food: -3 } }, { reward: 'cache' }] }],
      },
      leave('You back out the way you came, slowly, facing it.'),
    ],
  },
  {
    id: 'caveHeartGallery',
    title: 'The painted gallery',
    heart: true,
    sites: ['cave'],
    tiers: ['inner', 'mid', 'deep'],
    hint: 'Marks on the rock, far from the light.',
    text: 'Where the cave ends, the walls are painted from floor to roof: figures with spears and without, turning the same few movements over and over, each a little further on than the last. Someone was teaching, to whoever came this far.',
    options: [
      { label: 'Follow the figures round the wall', outcomes: [{ weight: 1, text: 'By the last figure your arms know what the first one meant.', effects: [{ reward: 'technique' }] }] },
      { label: 'Study the one you already half know', outcomes: [{ weight: 1, text: 'One figure is doing what you do, and doing it better. You see where.', effects: [{ reward: 'hone' }] }] },
      { label: 'Look for what the painters left', outcomes: [{ weight: 1, text: 'Lamps, pigment, and under a flat stone, the things they did not want to carry back.', effects: [{ reward: 'satchel' }, { reward: 'materials' }] }] },
    ],
  },
]);
