/**
 * What the lords kept (data/countries.js `lair`): the scene of a lair once
 * its lord has fallen. Shape and rules: data/events.js.
 *
 * One to each country, and each lair is searched once in a world, so each
 * scene is met at most once: who the lord was, what it kept, and a choice
 * between carrying something off and letting the country rest (a good deal
 * of Wake). The lord is always dead by now: it holds the lair as its guard
 * (world/enemyPlacement.js), and a held site opens only when its guard has
 * fallen. The hint is read before that, so it speaks of the living one.
 *
 * `tiers` is all three: a lair is its country's whatever its distance.
 */
const one = (text, ...effects) => [{ weight: 1, text, effects }];
const lairOf = (country) => ({ sites: ['lair'], tiers: ['inner', 'mid', 'deep'], countries: [country] });

export const LAIR_EVENTS = Object.freeze([
  {
    id: 'lairWolfStones',
    title: 'Greymane’s collar',
    ...lairOf('greenwood'),
    hint: 'Standing stones, and the grass worn flat between them.',
    text: 'Greymane lies where she fell, between the stones. Under the grey fur is a collar, grown in deep: bronze, with a closed eye. She was a warden’s dog. Behind her, three cubs are doing their best to growl.',
    options: [
      { label: 'Search what she dragged home', outcomes: one('Packs, mostly, and a box that none of them could chew through. The cubs watch you take it.', { reward: 'reliquary' }) },
      { label: 'Take two of her teeth', outcomes: one('They come out together. They had grown from the one root.', { relic: 'twinFang' }, { items: { food: 2 } }) },
      {
        label: 'Feed the cubs',
        requires: { items: { food: 2 } },
        outcomes: one('They eat out of your hand, then remember themselves. You cut the collar off her and hang it on a stone. Nothing howls that night.', { items: { food: -2 } }, { heal: 8 }, { wake: -20 }),
      },
    ],
  },
  {
    id: 'lairBurningOak',
    title: 'The oak goes out',
    ...lairOf('emberwood'),
    hint: 'A glow in the trees that is not the sunset.',
    text: 'With the Hart down, the oak behind it begins to go out. It has burned a long time: the ash is knee deep. High up, among all its dropped antlers, hunters’ things are hanging. They left them there for luck, before they tried.',
    options: [
      {
        label: 'Climb for what they left',
        risk: 'It is still alight in places.',
        outcomes: [
          { weight: 2, text: 'You come down black to the elbows, with the luck of somebody who had none.', effects: [{ damage: 2 }, { reward: 'reliquary' }] },
          { weight: 1, text: 'The branch is charcoal all the way through. You and the luck come down together.', effects: [{ damage: 7 }, { reward: 'reliquary' }] },
        ],
      },
      { label: 'Dig in the ash at its foot', outcomes: one('Where it burned hottest the sand has run, and set: a black lens, hot at the rim.', { relic: 'cinderGlass' }, { card: 'fireFlask' }) },
      { label: 'Sit with it until it is out', outcomes: one('It takes until morning. On the lowest branch, very small, there is a green leaf.', { heal: 8 }, { wake: -20 }) },
    ],
  },
  {
    id: 'lairSunkenTree',
    title: 'The door in the roots',
    ...lairOf('drownmoor'),
    hint: 'One willow, far out, with nothing round it.',
    text: 'Old Sallow settles back into the water, and the willow on its back comes down across the pool like a bridge. Among the roots is a door, with a latch. When the tree went down, it went down on a house.',
    options: [
      { label: 'Cross over and lift the latch', outcomes: one('It opens inward. The air that comes out is dry, and smells of soap.', { chain: 'lairSallowHouse' }) },
      { label: 'Take what the roots are holding', outcomes: one('A grey stone, clenched tight. It is wet, and goes on being wet after you dry it.', { relic: 'weepingStone' }, { items: { herbs: 4 } }) },
    ],
  },
  {
    id: 'lairSallowHouse',
    title: 'The house under the tree',
    followUp: true,
    ...lairOf('drownmoor'),
    hint: 'A room, dry after all this time.',
    text: 'One room, and the table laid for four. By the door a child’s height is marked in notches, one to a spring. They pass your elbow, and the lintel, and go on across the ceiling.',
    options: [
      { label: 'Take what they had put by', outcomes: one('Behind the plates, wrapped, for a wedding that was some way off.', { reward: 'reliquary' }) },
      { label: 'Lift down the family’s book', outcomes: one('Cures for damp, cures for cough, how to make what they had. The last page is for calling someone in to supper.', { blueprint: true }, { items: { healingPotion: 1 } }) },
      { label: 'Lay a fifth place, and shut the door', outcomes: one('The house goes down slowly. After it, the water is only water.', { heal: 6 }, { wake: -22 }) },
    ],
  },
  {
    id: 'lairKingsBarrow',
    title: 'The King’s court',
    ...lairOf('barrowdowns'),
    hint: 'One mound higher than the rest, and the door open.',
    text: 'The Barrow King goes down on his knees at last, and his crown rolls to the door. The long room behind him is full of gold. His court sits along both walls, waiting to be told what happens now.',
    options: [
      {
        label: 'Help yourself to the gold',
        risk: 'It is their gold too.',
        outcomes: [
          { weight: 2, text: 'Nobody stops you. Nobody has told them to.', effects: [{ reward: 'reliquary' }, { reward: 'cache' }] },
          { weight: 1, text: 'One of them gets up. He was the treasurer.', effects: [{ battle: { enemies: ['wight'] } }, { reward: 'reliquary' }, { reward: 'cache' }] },
        ],
      },
      { label: 'Sit down in his chair', outcomes: one('From here you can see what he saw: everyone who ever came through that door, and what he did about it.', { wake: 5 }, { teach: true }, { reward: 'technique' }) },
      { label: 'Put the crown back on him', outcomes: one('You tell them that will be all. There is a long sigh, and when you look up the benches are empty.', { heal: 6 }, { wake: -22 }) },
    ],
  },
  {
    id: 'lairKiln',
    title: 'The door in its chest',
    ...lairOf('ashlands'),
    hint: 'Something tall, against its own glow.',
    text: 'The Kilnheart has stopped, and ticks as it cools. The door in its chest hangs open, and there is a heart in there after all. Behind it a passage goes back into the hill, with shelves on both sides. The wardens kept a record of what they burned.',
    options: [
      { label: 'Reach in and take the heart', outcomes: one('It comes out black, the size of a fist, and still going. It speeds up when you do.', { damage: 6 }, { relic: 'coalHeart' }, { card: 'fireFlask' }) },
      { label: 'Walk in along the shelves', outcomes: one('Jars, hundreds of them, small and grey, each with a label. You have to stoop to read them.', { chain: 'lairKilnShelves' }) },
    ],
  },
  {
    id: 'lairKilnShelves',
    title: 'The shelves',
    followUp: true,
    ...lairOf('ashlands'),
    hint: 'Jars, with names on them.',
    text: 'Names. Whole villages at first, in many hands. Then wardens, in a few. Near the end it is all one hand, writing the labels before the jars are filled. The last jar is empty. The name on it is his own.',
    options: [
      { label: 'Take what would not burn', outcomes: one('It is in trays at the far end, sorted by size.', { reward: 'reliquary' }, { reward: 'materials' }) },
      { label: 'Copy out his method', outcomes: one('He wrote that down too. It is careful, and it would work. You copy only the parts about fire.', { blueprint: true }, { teach: true }) },
      { label: 'Rake out the fire and shut the door', outcomes: one('You put a pinch of cold ash in the last jar, and the lid on. Outside, for the first time, there is a little wind.', { damage: 2 }, { wake: -25 }) },
    ],
  },
  {
    id: 'lairWhiteDen',
    title: 'The warm end of the den',
    ...lairOf('palereach'),
    hint: 'A white hill with a hole in it, breathing.',
    text: 'Old Winter lies across the mouth of the den, and the cold goes out of him. Right at the back a woman in warden’s grey sits against the wall, with frost on her lashes. One hand is held out, at about the height of a cub’s head.',
    options: [
      { label: 'Take what is in her lap', outcomes: one('An hourglass. She had turned it over to time something, and the sand has not come down.', { relic: 'stillHourglass' }, { items: { healingPotion: 1 } }) },
      { label: 'Search the den', outcomes: one('He brought her things. Every winter, by the look of it: the best of whatever he had found.', { reward: 'reliquary' }, { items: { rations: 3 } }) },
      {
        label: 'Drag him in beside her',
        requires: { minHealth: 8 },
        outcomes: one('It takes until dark. You get his head under her hand. Then it begins to snow, and for once it is only snow.', { damage: 3 }, { wake: -25 }),
      },
    ],
  },
  {
    id: 'lairLanternHollow',
    title: 'All the lamps',
    ...lairOf('gloamwood'),
    hint: 'More light than there should be, low down.',
    text: 'The Pale Moth comes apart into dust. Lamps hang all round the hollow, hundreds of them, lit: wardens’ lamps, Company lamps, a child’s. Their owners brought them here. One hook is empty, at a good height for you.',
    options: [
      { label: 'Go through their packs', outcomes: one('They put them down neatly, each under its lamp, as you would if you were not staying long.', { reward: 'reliquary' }, { card: 'lampOil' }) },
      { label: 'Catch the last of the flutter', outcomes: one('Something small is still going in the dust. It is glass. It beats against your fingers, and nothing is moving it.', { relic: 'glassMoth' }, { items: { hollowLightSample: 1 } }) },
      { label: 'Put the lamps out, every one', outcomes: one('It takes most of the night. When the dark comes it is only dark, and you can hear rain.', { heal: 6 }, { wake: -25 }) },
    ],
  },
]);
