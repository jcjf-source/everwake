/**
 * The small scenes of things found inside a cave or a ruin beside its
 * rooms (systems/mechanisms.js): a beast asleep on something in a cave, and
 * the strongbox behind a ruin's bars. They are `manual`: never drawn for a
 * site or a room, only opened by stepping up to the thing itself.
 *
 * Shape and rules: data/events.js. What each effect does: systems/sites.js.
 *
 * Writing them: the wanderer stands in front of the thing and can see it.
 * A sleeper's odds are said in the option's `risk`, in plain words, and
 * they are the odds the outcomes are weighted by (SLEEPERS `wakes`; the
 * two are kept together by tests/mechanisms.test.js). The one exception to
 * "words, never odds" (data/events.js): here the odds are the choice.
 */

/** "one time in three" and so on, for the odds a sleeper wakes at. */
const ODDS = Object.freeze({ 2: 'one time in two', 3: 'one time in three', 4: 'one time in four' });

/**
 * The beasts that sleep in caves: each is one of data/enemies.js.
 *  - `wakes`: it wakes one time in this many when what it lies on is taken;
 *  - `pool`: what that is (data/rewards.js), a pick of 1 of 3;
 *  - `scene`: the scene of it asleep; `left`: of its empty den, once the
 *    place has begun to come down and it has fled;
 *  - `clash`: the scene of a site that is the same beast's: such a cave
 *    has another asleep in it.
 */
export const SLEEPERS = Object.freeze({
  wolf: Object.freeze({ wakes: 2, pool: 'satchel', scene: 'caveSleeperWolf', left: 'caveDenLeft', clash: 'caveWolfDen' }),
  boar: Object.freeze({ wakes: 3, pool: 'satchel', scene: 'caveSleeperBoar', left: 'caveDenLeft', clash: 'caveSleepingBoar' }),
  bear: Object.freeze({ wakes: 4, pool: 'cache', scene: 'caveSleeperBear', left: 'caveLairLeft', clash: null }),
});
/** Which of them are met in each tier. */
export const SLEEPERS_BY_TIER = Object.freeze({
  inner: Object.freeze(['boar', 'wolf']),
  mid: Object.freeze(['boar', 'bear']),
  deep: Object.freeze(['bear', 'wolf']),
});

/** The scene of `beast` asleep. `lift`, `still` and `stirs`: taking the find, and how it goes. */
const sleeper = (beast, { title, hint, text, lift, odds, still, stirs, strike, struck, away }) => {
  const { wakes, pool, scene } = SLEEPERS[beast];
  return {
    id: scene,
    manual: true,
    title,
    sites: ['cave'],
    tiers: Object.entries(SLEEPERS_BY_TIER).filter(([, list]) => list.includes(beast)).map(([tier]) => tier),
    hint,
    text,
    options: [
      {
        label: lift,
        risk: `${odds}: it wakes ${ODDS[wakes]}.`,
        outcomes: [
          { weight: wakes - 1, text: still, effects: [{ reward: pool }] },
          { weight: 1, text: stirs, effects: [{ wake: 2 }, { battle: { enemies: [beast] } }, { reward: pool }] },
        ],
      },
      {
        label: strike,
        risk: 'It will wake. You will have struck first.',
        outcomes: [{ weight: 1, text: struck, effects: [{ battle: { enemies: [beast], modifiers: ['asleep'] } }, { reward: pool }] }],
      },
      { label: 'Let it sleep', outcomes: [{ weight: 1, text: away, effects: [] }] },
    ],
  };
};

const left = (id, pool, text) => ({
  id,
  manual: true,
  title: pool === 'cache' ? 'The empty lair' : 'The empty den',
  sites: ['cave'],
  tiers: ['inner', 'mid', 'deep'],
  hint: 'A bed of leaves, still warm.',
  text,
  options: [
    { label: 'Take it', outcomes: [{ weight: 1, text: 'Nothing here to mind any more. You take it and turn for the way out.', effects: [{ reward: pool }] }] },
    { label: 'Leave it', outcomes: [{ weight: 1, text: 'There is no time for it.', effects: [] }] },
  ],
});

export const INSIDE_EVENTS = Object.freeze([
  sleeper('boar', {
    title: 'A boar, asleep',
    hint: 'Slow breath, and the smell of boar.',
    text: 'A boar lies on its side against the end of the rock, flanks rising and falling. It has bedded down on somebody’s pack: one strap sticks out from under its shoulder.',
    lift: 'Work the pack out from under it',
    odds: 'A boar sleeps soundly enough',
    still: 'The strap gives an inch at a time. The boar grunts, shifts its weight, and sleeps on.',
    stirs: 'It grunts, and then it stops grunting. One small eye opens.',
    strike: 'Set on it while it sleeps',
    struck: 'You pick your ground, and your moment, and go in.',
    away: 'You back away the way you came. Its breathing does not change.',
  }),
  sleeper('wolf', {
    title: 'A wolf, asleep',
    hint: 'Slow breath, and one ear up.',
    text: 'A wolf lies curled against the end of the rock with its nose under its tail. One ear is still up. Behind it, dragged in whole, is somebody’s satchel.',
    lift: 'Reach over it for the satchel',
    odds: 'A wolf sleeps lightly',
    still: 'You hold your breath, and lift, and stand up again. The ear turns after you. The rest of it sleeps on.',
    stirs: 'The ear turns, and then the head. It is on its feet before you are off your knees.',
    strike: 'Set on it while it sleeps',
    struck: 'You pick your ground, and your moment, and go in.',
    away: 'You back away the way you came. The ear goes down again.',
  }),
  sleeper('bear', {
    title: 'A bear, asleep',
    hint: 'Breath like a bellows, very slow.',
    text: 'A bear fills the end of the rock, asleep on a heap of what it has dragged home. You can feel each breath through the floor. By its paw lies a strongbox with tooth marks in the lid.',
    lift: 'Lift the strongbox from beside its paw',
    odds: 'A bear sleeps deep',
    still: 'It comes up heavy and without a sound. The bear breathes out, long and warm, over your hands, and sleeps on.',
    stirs: 'The lid knocks once on the rock. The breathing stops, and then the dark in front of you stands up.',
    strike: 'Set on it while it sleeps',
    struck: 'You pick your ground, and your moment, and go in. It is very large.',
    away: 'You back away the way you came, a step to each breath.',
  }),
  left('caveDenLeft', 'satchel', 'A bed of leaves pressed flat, and still warm. What slept here was up and past you at the first crack of the rock. What it lay on, it left.'),
  left('caveLairLeft', 'cache', 'A heap of bones and torn canvas, pressed into the shape of something very large, and still warm. It was up and past you at the first crack of the rock. The strongbox it slept by, it left.'),
  {
    id: 'ruinsStrongbox',
    manual: true,
    title: 'The barred cell',
    sites: ['ruins'],
    tiers: ['inner', 'mid', 'deep'],
    hint: 'A strongbox, and a guard’s shelf over it.',
    text: 'Inside the gate, a cell no wider than a bed: a strongbox bolted to the floor, and over it the shelf where a guard kept what he needed through the night. Nobody has stood in here since the bars came down.',
    options: [
      { label: 'Break the strongbox open', risk: 'The noise will carry.', outcomes: [{ weight: 1, text: 'The bolts shear, one after the other, and each one rings through the place.', effects: [{ wake: 2 }, { reward: 'cache' }] }] },
      { label: 'Clear the shelf, and leave the box', outcomes: [{ weight: 1, text: 'You take it down piece by piece, and make no more noise than he would have.', effects: [{ reward: 'satchel' }] }] },
    ],
  },
]);
