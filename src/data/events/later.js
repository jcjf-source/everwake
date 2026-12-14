/**
 * Later scenes: events that wait for later expeditions (`minExpedition`,
 * data/events.js), so the wilds still have something new to show after the
 * first few trips out. Each is drawn like any other of its site kind once
 * its expedition comes; a site keeps the event drawn when it was sighted,
 * so these turn up at sites found from then on.
 *
 * They lean on what a returning wanderer has become: the land has noticed
 * them, others have followed their tracks, and the old dead have stirred.
 * Most are a bigger gamble than an early scene, for a better prize.
 *
 * Shape and rules: data/events.js.
 */

const leave = (text) => ({ label: 'Leave it be', outcomes: [{ weight: 1, ...(text ? { text } : {}), effects: [] }] });
const walkOn = (text) => ({ label: 'Walk on', outcomes: [{ weight: 1, ...(text ? { text } : {}), effects: [] }] });

export const LATER_EVENTS = Object.freeze([
  // ---------------------------------------------------------------- from the second expedition
  {
    id: 'laterOwnCamp',
    title: 'Your own cold fire',
    minExpedition: 2,
    sites: ['travel'],
    tiers: ['inner', 'mid'],
    maxWake: 74,
    hint: 'Ashes in a ring of stones.',
    text: 'A ring of stones round old ashes, and beside it a print you know: your own boot. You made this fire, an expedition ago. Something has been at it since, and left its own prints over yours.',
    options: [
      {
        label: 'Dig where you buried your spare rations',
        risk: 'Whatever came here may have found them first.',
        outcomes: [
          { weight: 2, text: 'Still there, wrapped as you left them.', effects: [{ items: { rations: 2 } }] },
          { weight: 1, text: 'Torn open and licked clean. Its owner is still near.', effects: [{ battle: { enemies: ['wolf'], modifiers: ['ambush'] } }, { items: { food: 2 } }] },
        ],
      },
      {
        label: 'Follow the other prints',
        outcomes: [{ weight: 1, text: 'They lead you a long way round, and show you ground you passed by last time.', effects: [{ wake: 3 }, { reveal: 7 }] }],
      },
      walkOn('You leave the ashes to whatever wants them.'),
    ],
  },
  {
    id: 'laterRival',
    title: 'Another lantern',
    minExpedition: 2,
    sites: ['ruins', 'camp'],
    tiers: ['inner', 'mid', 'deep'],
    hint: 'A lantern burning where no one should be.',
    text: 'Someone else has come out from a sanctuary of their own. A wanderer in a patched grey cloak is going through the place ahead of you, and turns at your step with a hand on a knife.',
    options: [
      {
        label: 'Share what you know of the land',
        outcomes: [{ weight: 1, text: 'You trade maps on a flat stone. Theirs goes further than yours in places, and they leave you a little for your trouble.', effects: [{ reveal: 8 }, { reward: 'satchel' }] }],
      },
      {
        label: 'Search together and split the finds',
        risk: 'They may not split it fairly.',
        outcomes: [
          { weight: 2, text: 'Four hands are quicker than two. They keep their word.', effects: [{ reward: 'cache' }] },
          { weight: 1, text: 'You turn your back once, and they are gone with the best of it. They left you the rest.', effects: [{ reward: 'satchel' }] },
        ],
      },
      {
        label: 'Warn them off',
        risk: 'They may not go.',
        outcomes: [
          { weight: 1, text: 'They go, slowly, watching you the whole way, and leave what they had gathered.', effects: [{ reward: 'cache' }, { wake: 4 }] },
          { weight: 1, text: 'They don’t. It is short and ugly, and nobody wins much.', effects: [{ damage: 5 }, { reward: 'cache' }] },
        ],
      },
      leave('You leave them to it. There is enough land for two.'),
    ],
  },
  // ---------------------------------------------------------------- from the third
  {
    id: 'laterRisenGuard',
    title: 'The risen watch',
    minExpedition: 3,
    sites: ['ruins'],
    tiers: ['mid', 'deep'],
    hint: 'Figures standing very still on the walls.',
    text: 'The dead of this place have stood up since you last came out. Two of them keep watch on the broken walls, facing outward, as if they remember what they were guarding. Behind them, a door is open that was buried before.',
    options: [
      {
        label: 'Fight your way to the door',
        risk: 'Two of them, one in a warden’s mail, and they hold the high ground.',
        outcomes: [{ weight: 1, text: 'They fall one after the other off the walls. Through the door, the thing they died for.', effects: [{ battle: { enemies: ['skeleton', 'husk'] } }, { reward: 'reliquary' }] }],
      },
      {
        label: 'Slip past them in the dark',
        requires: { tool: 'lantern' },
        risk: 'If one turns, they all will.',
        outcomes: [
          { weight: 2, text: 'Shuttered lantern, slow steps. None of them turns.', effects: [{ wake: 5 }, { reward: 'reliquary' }] },
          { weight: 1, text: 'A loose stone. Every head turns at once.', effects: [{ battle: { enemies: ['skeleton', 'skeleton'], modifiers: ['ambush'] } }, { reward: 'reliquary' }] },
        ],
      },
      leave('You don’t wake what is keeping watch.'),
    ],
  },
  {
    id: 'laterHuntersTrail',
    title: 'Something follows you',
    minExpedition: 3,
    sites: ['travel'],
    tiers: ['mid', 'deep'],
    minWake: 25,
    hint: 'Tracks over your own.',
    text: 'For an hour now there have been prints over yours whenever you look back: big, and patient. It has learned the way you walk out from the sanctuary. It is waiting for you to stop.',
    options: [
      {
        label: 'Turn and face it',
        outcomes: [{ weight: 1, text: 'It comes out of the brush when you turn, as if it had been waiting for you to ask.', effects: [{ battle: { enemies: ['bear'], modifiers: ['readied'] } }, { reward: 'cache' }] }],
      },
      {
        label: 'Lose it in the water',
        risk: 'Cold, and it may not be fooled.',
        outcomes: [
          { weight: 2, text: 'You wade a long way down a stream. When you come out, the prints behind you are only yours.', effects: [{ damage: 3 }, { wake: -6 }] },
          { weight: 1, text: 'It is waiting on the far bank.', effects: [{ damage: 3 }, { battle: { enemies: ['bear'] } }] },
        ],
      },
      {
        label: 'Leave it a ration and keep walking',
        requires: { items: { rations: 1 } },
        outcomes: [{ weight: 1, text: 'You hear it stop at the tin. You don’t hear it again.', effects: [{ items: { rations: -1 } }] }],
      },
    ],
  },
  {
    id: 'laterDrownedShrine',
    title: 'The shrine that rose',
    minExpedition: 3,
    unique: true,
    sites: ['shrine'],
    tiers: ['inner', 'mid', 'deep'],
    hint: 'A shrine standing in water, wet to the top.',
    text: 'This shrine was under the lake once, and the lake has gone down. It stands in the mud with weed hanging off it, and its mark is still lit, as if it had waited down there for someone to come back.',
    options: [
      {
        label: 'Kneel in the mud and ask',
        outcomes: [{ weight: 1, text: 'The mark brightens. Something cold settles in your hand, and stays.', effects: [{ relic: 'stillHourglass' }, { wake: 4 }] }],
      },
      {
        label: 'Pull up what the water left round it',
        outcomes: [{ weight: 1, text: 'Offerings, centuries of them, green with age. Some of them still work.', effects: [{ reward: 'reliquary' }] }],
      },
      leave('You leave it standing in the mud.'),
    ],
  },
  // ---------------------------------------------------------------- from the fourth
  {
    id: 'laterWakeHeart',
    title: 'The waking stone',
    minExpedition: 4,
    unique: true,
    sites: ['cave'],
    tiers: ['mid', 'deep'],
    hint: 'A heartbeat in the rock.',
    text: 'At the back of the cave a stone the size of a sleeping ox beats, slowly, like a heart. Each beat you feel the land around you turn over in its sleep. It has felt every expedition you have made.',
    options: [
      {
        label: 'Strike a shard from it',
        risk: 'The land will feel it.',
        outcomes: [{ weight: 1, text: 'The beat stumbles. The shard in your hand is warm and shakes when the land does.', effects: [{ relic: 'standingStone' }, { wake: 15 }] }],
      },
      {
        label: 'Lay your hands on it until it slows',
        outcomes: [{ weight: 1, text: 'It slows, beat by beat, until you can hardly feel it. The whole land breathes out.', effects: [{ wake: -20 }, { damage: 4 }] }],
      },
      leave('You let it beat. It was here first.'),
    ],
  },
  {
    id: 'laterCaravan',
    title: 'The lost caravan',
    minExpedition: 4,
    sites: ['camp'],
    tiers: ['mid', 'deep'],
    hint: 'Wagons drawn into a ring.',
    text: 'Three wagons drawn into a ring, their mules long gone. Whoever drove them meant to cross the wilds to the pass, and got this far. The crates are still roped down. Crows sit along every wagon, watching you.',
    options: [
      {
        label: 'Drive off the crows and open the crates',
        outcomes: [{ weight: 1, text: 'They don’t go easily. The crates were worth it.', effects: [{ battle: { enemies: ['crows', 'crows'] } }, { reward: 'cache' }, { card: 'thunderstone' }] }],
      },
      {
        label: 'Take only the nearest crate',
        risk: 'The crows may not care how much you take.',
        outcomes: [
          { weight: 2, text: 'They watch, and let you.', effects: [{ reward: 'satchel' }] },
          { weight: 1, text: 'They do care.', effects: [{ battle: { enemies: ['crows'] } }, { reward: 'satchel' }] },
        ],
      },
      leave('You leave the caravan to its watchers.'),
    ],
  },
]);
