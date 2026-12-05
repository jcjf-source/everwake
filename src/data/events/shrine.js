/**
 * Shrine events (W08; design: docs/EXPLORATION_REWORK.md §6, §9.3): the
 * shrines of the order that put the land to sleep. Before W08, reading a
 * shrine always mapped the land around it (data/pois.js `revealRadius`);
 * now that is one option among others: rest, a blueprint, a relic, or
 * quieting the Wake a little.
 *
 * Shape and rules: data/events.js. What each effect does in the game:
 * systems/sites.js. Reading a shrine raises the Wake by WAKE.site (W06),
 * as any site does; a few options settle it a little, never by much.
 */

const leave = (text) => ({ label: 'Leave it be', outcomes: [{ weight: 1, ...(text ? { text } : {}), effects: [] }] });

export const SHRINE_EVENTS = Object.freeze([
  {
    id: 'shrineMossStele',
    title: 'The moss-grown stele',
    sites: ['shrine'],
    tiers: ['inner', 'mid'],
    hint: 'A pale stone under the moss.',
    text: 'A standing stone, waist high, green with moss. Under it you can make out lines carved in rings: the land around, as someone saw it long ago.',
    options: [
      { label: 'Read the carving', outcomes: [{ weight: 1, text: 'Hills, streams and old roads. Most of them are still there.', effects: [{ reveal: 7 }] }] },
      {
        label: 'Scrape the moss away first',
        outcomes: [{ weight: 1, text: 'Under the moss, around the map, a second ring of marks: a way of doing something, written down by someone who wanted it kept.', effects: [{ wake: 3 }, { reveal: 7 }, { blueprint: true }] }],
      },
      { label: 'Rest against it', outcomes: [{ weight: 1, text: 'The stone is warm. For a while, the land around you is very quiet.', effects: [{ heal: 5 }, { wake: -2 }] }] },
    ],
  },
  {
    id: 'shrineWaysideEye',
    title: 'The wayside eye',
    sites: ['shrine'],
    tiers: ['inner'],
    hint: 'A pale stone where two paths meet.',
    text: 'Where two old paths cross stands a stone no higher than your knee, a closed eye carved on each of its four faces. Someone has kept the grass cut around it.',
    options: [
      { label: 'Read the faces', outcomes: [{ weight: 1, text: 'Each face shows where its path goes, and what lies along it.', effects: [{ reveal: 7 }] }] },
      { label: 'Kneel by it a while', outcomes: [{ weight: 1, text: 'It is very quiet here. When you get up, the land is a little quieter too.', effects: [{ heal: 3 }, { wake: -3 }] }] },
      {
        label: 'Look under the stone',
        risk: 'Whoever tends it may not like that.',
        outcomes: [
          { weight: 2, text: 'A tin box, wrapped in oilcloth: the keeper’s stores.', effects: [{ reward: 'satchel' }] },
          { weight: 1, text: 'A tin box, and a growl from the bushes. The keeper has a dog, or something like one.', effects: [{ battle: { enemies: ['wolf'] , modifiers: ['ambush'] } }, { reward: 'satchel' }] },
        ],
      },
    ],
  },
  {
    id: 'shrineOfferingBowl',
    title: 'The offering bowl',
    sites: ['shrine'],
    tiers: ['inner', 'mid'],
    hint: 'A wayshrine with a stone bowl.',
    text: 'A little roofed shrine by an old path. In its stone bowl, offerings: a few coins, a dried flower, a child’s carved bird.',
    options: [
      {
        label: 'Leave food in the bowl',
        requires: { items: { food: 1 } },
        outcomes: [{ weight: 1, text: 'You sit with it a moment. When you stand, the aches of the road have eased.', effects: [{ items: { food: -1 } }, { heal: 10 }] }],
      },
      { label: 'Read the shrine', outcomes: [{ weight: 1, text: 'The path it marks is carved on the back, and the land along it.', effects: [{ reveal: 7 }] }] },
      {
        label: 'Take the offerings',
        risk: 'They were left for someone.',
        outcomes: [
          { weight: 2, text: 'Nobody stops you.', effects: [{ reward: 'satchel' }] },
          { weight: 1, text: 'As you pocket the bird, you hear bone scrape on stone behind you.', effects: [{ reward: 'satchel' }, { spawn: 'skeleton' }] },
        ],
      },
    ],
  },
  {
    id: 'shrineHummingStone',
    title: 'The humming stone',
    sites: ['shrine'],
    tiers: ['mid', 'deep'],
    hint: 'A stone that hums when the wind drops.',
    text: 'A stone carved with a closed eye. It hums, low, so you feel it in your teeth more than hear it.',
    options: [
      {
        label: 'Lay your hand on the eye',
        risk: 'The hum could go either way.',
        outcomes: [
          { weight: 2, text: 'The hum drops and steadies. So does your breathing, and the land around you.', effects: [{ heal: 4 }, { wake: -5 }] },
          { weight: 1, text: 'The hum rises to a whine and the eye seems to open. Your hand burns, and something far off wakes.', effects: [{ damage: 4 }, { wake: 6 }] },
        ],
      },
      { label: 'Read the rings around it', outcomes: [{ weight: 1, text: 'The rings are a map, and a wide one.', effects: [{ reveal: 8 }] }] },
      {
        label: 'Chip out the eye',
        outcomes: [{ weight: 1, text: 'It comes out in one piece, still humming in your hand. Everything around you goes very still, then very loud.', effects: [{ wake: 8 }, { reward: 'reliquary' }] }],
      },
      {
        label: 'Answer the hum with the wardens’ vow',
        requires: { knowledge: 'orderVow' },
        outcomes: [{ weight: 1, text: 'You speak the stitch-words low. The stone settles like a breath let out, and the hills beyond lie plain in your mind.', effects: [{ heal: 6 }, { wake: -6 }, { reveal: 8 }] }],
      },
    ],
  },
  {
    id: 'shrineNames',
    title: 'The names',
    sites: ['shrine'],
    tiers: ['mid', 'deep'],
    hint: 'A wall of names, cut deep.',
    text: 'A low wall of dressed stone, covered in names. Each has the same sign after it: a closed eye. At the end, a long gap, as if names were still to come.',
    options: [
      {
        label: 'Read the names and what is under them',
        outcomes: [{ weight: 1, text: 'Under the names, in smaller letters, the order wrote down how it worked. One of the methods you can follow.', effects: [{ reveal: 6 }, { blueprint: true }] }],
      },
      { label: 'Say a few of them aloud', outcomes: [{ weight: 1, text: 'It feels like the right thing to do. The land seems to settle, a little.', effects: [{ wake: -4 }] }] },
      {
        label: 'Hold the Weeping Stone against the wall',
        requires: { relic: 'weepingStone' },
        outcomes: [{ weight: 1, text: 'Water beads along the carved names. A loose stone shifts at the foot of the wall, giving up what was kept behind it.', effects: [{ wake: -6 }, { reward: 'reliquary' }] }],
      },
      leave('You leave the names to the wind.'),
    ],
  },
  {
    id: 'shrineSplitStone',
    title: 'The split stone',
    sites: ['shrine'],
    tiers: ['deep'],
    hint: 'Light leaks from a cracked stone.',
    text: 'A great shrine stone, split down the middle. A thin light leaks from the crack, the colour of a cloudy dawn.',
    options: [
      { label: 'Read what is left', outcomes: [{ weight: 1, text: 'Half a map, but half of a very big one.', effects: [{ reveal: 9 }] }] },
      {
        label: 'Pack the crack with stone',
        requires: { items: { stone: 2 } },
        outcomes: [{ weight: 1, text: 'You wedge the stone in tight. The light dims, and the land with it.', effects: [{ items: { stone: -2 } }, { wake: -8 }] }],
      },
      {
        label: 'Prise the halves apart',
        risk: 'Something was sealed in there.',
        outcomes: [
          { weight: 1, text: 'Inside, a hollow, and in it, something the order wanted kept.', effects: [{ wake: 6 }, { reward: 'reliquary' }] },
          { weight: 1, text: 'The light goes out. In the dark, the guardians of the stone step out of it.', effects: [{ wake: 6 }, { battle: { enemies: ['skeleton', 'skeleton'] , modifiers: ['dark'] } }, { reward: 'reliquary' }] },
        ],
      },
    ],
  },
  {
    // The run deck: a shrine hones a card, or teaches a technique for good.
    id: 'shrineWardensForms',
    title: 'The wardens’ forms',
    sites: ['shrine'],
    tiers: ['inner', 'mid', 'deep'],
    hint: 'A pale stone ringed with small carved figures.',
    text: 'Round the foot of the stone runs a frieze of small figures, each in a different stance: a guard, a cut, a turn of the wrist. The wardens kept more than the land asleep.',
    options: [
      { label: 'Work through the forms', outcomes: [{ weight: 1, text: 'You follow the figures round the stone, slowly, until one of the movements is yours.', effects: [{ reward: 'hone' }] }] },
      {
        label: 'Study the last figure, the one half worn away',
        risk: 'It will take a while, and the land will notice.',
        outcomes: [{ weight: 1, text: 'It takes the better part of an hour to see what the hands are doing. You won’t forget it.', effects: [{ wake: 3 }, { teach: true }] }],
      },
      { label: 'Read the rings cut above them', outcomes: [{ weight: 1, text: 'Above the figures, the land around, ring on ring.', effects: [{ reveal: 7 }] }] },
      leave(),
    ],
  },
  {
    id: 'shrineBareStone',
    title: 'The bare stone',
    sites: ['shrine'],
    tiers: ['inner', 'mid', 'deep'],
    hint: 'A plain grey stone, with nothing carved on it.',
    text: 'A stone with nothing on it at all: no carving, no moss, no offerings. Standing in front of it, you find you are thinking very clearly.',
    options: [
      { label: 'Let go of what you don’t need', outcomes: [{ weight: 1, text: 'Some of what you carry in your hands you have never once been glad of.', effects: [{ reward: 'cut' }] }] },
      { label: 'Stand a while', outcomes: [{ weight: 1, text: 'The quiet goes a little way out from the stone, and you with it.', effects: [{ heal: 3 }, { wake: -2 }] }] },
      { label: 'Climb it and look out', outcomes: [{ weight: 1, text: 'From the top of it you can see a long way.', effects: [{ reveal: 6 }] }] },
      leave(),
    ],
  },
]);
