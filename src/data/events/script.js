/**
 * Events of the wardens' script (data/glyphs.js; rules: systems/script.js):
 * the doors, the inscriptions that hold their watchwords, the few places a
 * glyph's meaning can be learned, and the campfire (systems/camp.js).
 *
 * Shape and rules: data/events.js. What each effect does: systems/sites.js.
 *
 * Writing them: nothing here says what an inscription is for, or that a
 * door wants a ring's watchword. A door shows a mark and asks for words;
 * an inscription shows a mark and three more. The player joins them.
 */

const leave = (text) => ({ label: 'Leave it be', outcomes: [{ weight: 1, ...(text ? { text } : {}), effects: [] }] });

/** One of a door's four watchwords: the first outcome if it is the ring's, the second if not. */
const say = (n, ruin) => ({
  label: 'Say three words', // the words are written in when the scene is shown (systems/sites.js eventFor)
  speak: n,
  risk: 'The wrong words are heard, too.',
  outcomes: [
    {
      weight: 1,
      text: ruin
        ? 'The three hollows catch your breath. The slab slides back into the wall without a sound.'
        : 'The stone takes the words and is quiet for a breath. Then the door draws back into the hill, without a sound, as if it had only been waiting to be asked properly.',
      effects: [{ reward: 'reliquary' }, { teach: true }, { glyph: true }],
    },
    {
      weight: 1,
      text: 'The words go into the stone and do not come back. Under your feet something turns over, slowly, and the hollows in the door fill with a cold that burns your hand. It will not hear you again today.',
      effects: [{ wake: 6 }, { damage: 3 }],
    },
  ],
});

const door = (id, sites, title, hint, text, tell) => ({
  id, title, sites, tiers: ['inner', 'mid', 'deep'], puzzle: 'door', hint, text,
  ...(tell ? { tell } : {}),
  options: [...[0, 1, 2, 3].map((n) => say(n, sites.includes('ruins'))), leave('You take your hand from the stone. The door has waited this long.')],
});

export const SCRIPT_EVENTS = Object.freeze([
  door('ruinsWardenDoor', ['ruins'], 'The door in the wall',
    'Three hollows in a door of solid stone.',
    'Behind the fallen stones, a door of one fitted slab, with no handle, no hinge and no keyhole. Over the lintel a single mark is cut: {ring}. At the height of your mouth, three shallow hollows, worn smooth, as if by breath.', 'warden'),
  door('caveWardenDoor', ['cave'], 'The door at the back of the cave',
    'A cave that ends in worked stone.',
    'The rock ends here in a wall too flat to be the hill’s own. One mark is cut above it: {ring}. Below, three shallow hollows in a row, each the size of a spoken word.'),
  {
    id: 'shrineInscribedRing',
    title: 'The ringed stone',
    sites: ['shrine'],
    tiers: ['inner', 'mid', 'deep'],
    hint: 'A pale stone with marks cut round it.',
    text: 'A band of marks runs round the stone at the height of your eyes: one mark alone, set apart, and then three together, cut deeper than anything else on it. Whoever made them meant them to last.',
    options: [
      { label: 'Copy the marks into your journal', outcomes: [{ weight: 1, text: 'You draw them as they are, the one and the three. You don’t know what they say. You are sure they say something.', effects: [{ inscription: true }] }] },
      { label: 'Read the rings cut below them', outcomes: [{ weight: 1, text: 'Under the marks, the land around, as the wardens knew it.', effects: [{ reveal: 7 }] }] },
      {
        label: 'Both, and take your time over it',
        outcomes: [{ weight: 1, text: 'You copy the marks, then the land, then go back and check the marks again.', effects: [{ inscription: true }, { reveal: 7 }, { wake: 3 }] }],
      },
      leave(),
    ],
  },
  {
    id: 'shrinePrimerStone',
    title: 'The primer stone',
    sites: ['shrine'],
    tiers: ['inner', 'mid', 'deep'],
    hint: 'A small stone, worn by many small hands.',
    text: 'A low stone, worn dark where children once knelt at it. On its face one of the wardens’ marks is cut large, and beside it, scratched by a less careful hand, a little picture of what it means.',
    options: [
      { label: 'Learn the mark', outcomes: [{ weight: 1, text: 'You trace it with a finger until your hand knows it.', effects: [{ glyph: true }] }] },
      { label: 'Climb the bank behind it and look out', outcomes: [{ weight: 1, text: 'From the bank you can see how the land lies.', effects: [{ reveal: 6 }] }] },
      leave(),
    ],
  },
  {
    id: 'campTranslatorsNotes',
    title: 'The translator’s notes',
    sites: ['camp'],
    tiers: ['mid', 'deep'],
    hint: 'A camp with papers pinned under stones.',
    text: 'A camp table, long abandoned, its papers held down with stones. Page after page of the wardens’ marks, each with guesses beside it in a neat hand, most of them crossed out. A few are underlined twice.',
    options: [
      {
        label: 'Work through the underlined ones',
        risk: 'It will take an hour, and a light.',
        outcomes: [{ weight: 1, text: 'She was careful, whoever she was. Where she was sure, she was right.', effects: [{ wake: 4 }, { glyph: true }, { glyph: true }] }],
      },
      { label: 'Take the one page she was surest of', outcomes: [{ weight: 1, text: 'One mark, one word, underlined three times.', effects: [{ glyph: true }] }] },
      { label: 'Search the camp instead', outcomes: [{ weight: 1, text: 'Under the table, her pack.', effects: [{ reward: 'satchel' }] }] },
      leave(),
    ],
  },
  {
    // The camp (systems/camp.js): opened by the Make camp action only, never met on the road.
    id: 'campfire',
    title: 'By the fire',
    sites: ['travel'],
    tiers: ['inner', 'mid', 'deep'],
    manual: true,
    hint: 'A fire.',
    text: 'You find a hollow out of the wind and get a fire going. There is one evening in it, and no more: enough to do one thing properly.',
    options: [
      { label: 'Rest', outcomes: [{ weight: 1, text: 'You sleep, a little, with your back to a stone and your face to the fire.', effects: [{ heal: 8 }] }] },
      {
        label: 'Cook a warm meal',
        requires: { items: { food: 1 } },
        outcomes: [{ weight: 1, text: 'A hot pot over low coals. Strength comes back to your limbs, and the night stays still.', effects: [{ items: { food: -1 } }, { heal: 14 }, { wake: -3 }] }],
      },
      { label: 'Go over how you fight', outcomes: [{ weight: 1, text: 'You go through it by firelight, slowly, until it is right.', effects: [{ reward: 'hone' }] }] },
      { label: 'Sit with the marks you have copied', outcomes: [{ weight: 1, text: 'You turn the pages of your journal to the fire and look at the marks until they stop being shapes.', effects: [{ glyph: true }] }] },
    ],
  },
]);
