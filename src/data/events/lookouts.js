/**
 * The lookouts (data/pois.js `lookout`): high places to see a country from,
 * two to each country past the green one. Shape and rules: data/events.js.
 *
 * Every one of them can be climbed, for a wide piece of the map, by an
 * option that asks for nothing; what else is up there, and what it costs, is
 * the scene. A lair stands near the middle of its country
 * (world/poiPlacement.js placeLairs), so a lookout helps to find it.
 */
const one = (text, ...effects) => [{ weight: 1, text, effects }];
const tower = { sites: ['lookout'], tiers: ['inner', 'mid', 'deep'] };
const walkOn = (text) => ({ label: 'Walk on', outcomes: [{ weight: 1, ...(text ? { text } : {}), effects: [] }] });

export const LOOKOUT_EVENTS = Object.freeze([
  {
    id: 'lookoutLastWatch',
    title: 'The last watch',
    ...tower,
    hint: 'A tower, and nobody on it.',
    text: 'Someone kept watch here to the end. There are tally marks beside the top window, rows and rows of them, and the last is only half cut.',
    options: [
      { label: 'Climb up and look out', outcomes: one('You look where they looked, towards the middle of everything. They were counting the days it stayed there.', { reveal: 12 }, { wake: 3 }) },
      { label: 'Keep the watch for one night', outcomes: one('You finish the mark for them, and stay until it is light. Nothing comes. That was the job.', { reveal: 12 }, { wake: 8 }, { heal: 8 }) },
      { label: 'Search the bunk room', outcomes: one('Socks, letters, and the kit of someone who meant to be relieved.', { reward: 'satchel' }) },
      walkOn(),
    ],
  },
  {
    id: 'lookoutMapmaker',
    title: 'Someone at the top',
    ...tower,
    hint: 'A tower, with washing hung from it.',
    text: 'An old man leans out of the top window, over a line of washing. “If you’re coming up, bring something to eat,” he calls. “If you’re not, get out of the picture.” He is drawing the country, and has been for some time.',
    options: [
      { label: 'Go up and look over his shoulder', outcomes: one('He has drawn all of it but the middle. “That one looks back,” he says. “They all keep to the middle. It saves them walking.”', { reveal: 12 }, { wake: 3 }) },
      {
        label: 'Bring him something to eat',
        requires: { items: { food: 1 } },
        outcomes: one('He gives you yesterday’s drawing, which he says is worse, and a case somebody never came back for.', { items: { food: -1 } }, { reveal: 14 }, { reward: 'cache' }),
      },
      walkOn('“Thank you,” he says, and rubs you out.'),
    ],
  },
  {
    id: 'lookoutCrows',
    title: 'The crows’ tower',
    ...tower,
    hint: 'A tower, black along the top.',
    text: 'The top of this tower is black, and it is moving. The crows have had it for years, and have carried everything that shines up there with them.',
    options: [
      { label: 'Go up and take it from them', outcomes: one('They come down round you like a lid.', { battle: { enemies: ['crows', 'crows'], modifiers: ['readied'] } }, { reveal: 12 }, { reward: 'cache' }) },
      { label: 'Climb to the last window only', outcomes: one('They lean over the edge and watch you look. Then they tell everyone.', { reveal: 10 }, { wake: 5 }) },
      walkOn(),
    ],
  },
  {
    id: 'lookoutStillPosted',
    title: 'Still at his post',
    ...tower,
    hint: 'A tower, with someone on it.',
    text: 'A warden stands at the top, looking out, with moss on his shoulders. He died some time ago, and nobody came to tell him.',
    options: [
      {
        label: 'Stand beside him and look',
        risk: 'He may ask for the watchword.',
        outcomes: [
          { weight: 3, text: 'He moves over. You look at it together for a while.', effects: [{ reveal: 12 }, { wake: 3 }] },
          { weight: 1, text: 'He asks. You don’t know it.', effects: [{ battle: { enemies: ['husk'], modifiers: ['cornered'] } }, { reveal: 12 }, { reward: 'cache' }] },
        ],
      },
      { label: 'Relieve him of his post', outcomes: one('He turns round. It seems this has to be done properly.', { battle: { enemies: ['husk'], modifiers: ['readied'] } }, { reveal: 12 }, { reward: 'reliquary' }) },
      {
        label: 'Say the wardens’ vow',
        requires: { knowledge: 'orderVow' },
        outcomes: one('At “while one of us keeps watch” he puts down his spear. He was only waiting for someone to say it back.', { wake: -8 }, { reveal: 14 }, { reward: 'cache' }),
      },
      walkOn('He does not turn his head.'),
    ],
  },
  {
    id: 'lookoutBeacon',
    title: 'The signal tower',
    ...tower,
    hint: 'A tower with an iron basket on top.',
    text: 'An iron basket stands at the top, laid with dry wood and never lit. Cut into the rail in front of it: ONLY IF IT COMES OUT. Beside it are four jars of good oil.',
    options: [
      { label: 'Climb up and look round', outcomes: one('You check the middle first, like everyone who ever stood here. It has not come out.', { reveal: 12 }, { wake: 3 }) },
      { label: 'Climb up and take the oil', outcomes: one('It was put by for a worse day than this. You try not to look at the rail.', { reveal: 12 }, { wake: 6 }, { card: 'lampOil' }) },
      { label: 'Light it', outcomes: one('You see the country from edge to edge, and then, one by one, the things in it that have seen you.', { reveal: 18 }, { wake: 14 }) },
      walkOn(),
    ],
  },
  {
    id: 'lookoutBrokenStair',
    title: 'The broken stair',
    ...tower,
    hint: 'A tower, leaning a little.',
    text: 'The stair has gone in the middle. On the landing above the gap sit the bones of a man with a spyglass in his lap. He got up there before it went, and had a very good view of why nobody came.',
    options: [
      {
        label: 'Jump the gap',
        risk: 'He would tell you not to.',
        outcomes: [
          { weight: 2, text: 'You land beside him. There is room at the window for two.', effects: [{ reveal: 12 }, { reward: 'satchel' }] },
          { weight: 1, text: 'You catch the edge with your ribs, and climb the rest.', effects: [{ damage: 6 }, { reveal: 12 }, { reward: 'satchel' }] },
        ],
      },
      {
        label: 'Mend it with planks',
        requires: { items: { wood: 3 } },
        outcomes: one('It is slow, and it holds. You bring him down with you. He has no more use for his pack.', { items: { wood: -3 } }, { wake: 3 }, { reveal: 12 }, { reward: 'cache' }),
      },
      walkOn('You call up that you are sorry.'),
    ],
  },
]);
