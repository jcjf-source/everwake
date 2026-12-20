/**
 * The creatures of the countries (data/countries.js): one beast met in each
 * country past the green one, and nowhere else, and the seven lords, each
 * met once, at its lair. Data only: the fields are described in
 * data/enemies.js, which freezes and checks this list.
 *
 * Each country's beast has one idea of its own, and its lord builds on it
 * and then, below half its health, turns it round:
 *  - the Greenwood: **blood**. Greymane's bite bleeds, and her lunge is
 *    harder on the bleeding: stop the small blow and the great one is less;
 *  - the Emberwood: **the charge**. It is told a turn ahead; met with block
 *    enough, it breaks on you. Hurt, the Hart charges without stopping;
 *  - the Drownmoor: **the hold**. Strike it loose or fight a turn short.
 *    Hurt, Old Sallow takes hold whatever you do, and drinks while it has you;
 *  - the Barrow Downs: **the unrested dead**. They heal on what they take,
 *    and get up again if they are not finished properly. Hurt, the King
 *    drains double, and from your own blows on his guard;
 *  - the Ashen Waste: **heat**. It stokes itself unless it is struck hard as
 *    it does, and bursts with all it has when it falls. Hurt, the Kilnheart
 *    can't be stopped stoking, and looses it all in one blow;
 *  - the Pale Reach: **cold**. Chill takes cards, and the next blow is worse
 *    on the chilled; light spent burns it off. Hurt, Old Winter's breath
 *    can't be blocked;
 *  - the Gloamwood: **spores**, which pile up and bloom unless Guard brushes
 *    them off. Hurt, the Pale Moth stops caring for spores and comes for
 *    your light: its blast is worse for every Glow you hold.
 */
const attack = (more = {}) => ({ kind: 'attack', ...more });

export const COUNTRY_ENEMY_DEFS = [
  // ---- The beasts.
  {
    id: 'rustantler', name: 'Rustantler',
    health: 52, attack: 11, defense: 1, from: 35,
    pattern: [{ kind: 'wait', name: 'lowerAntlers', open: 2 }, attack({ name: 'gore', more: 6, bleed: 2, breaks: 10 }), { kind: 'counter', name: 'toss', less: 3 }],
    detectRange: 4, leashRange: 9, moveEvery: 1, attackRange: 1, charge: 4,
    behaviour: 'A stag the colour of old iron. It lowers its antlers, and the turn after comes at a run: meet it with 10 block and it breaks on you, thrown and wide open. Then it tosses back whatever strikes it.',
    loot: [[3, { food: 3 }], [2, { healingPotion: 1 }], [2, { gear: 'mid' }]],
    habitat: { forest: 1, grassland: 0.8, denseForest: 0.6, hills: 0.5 },
  },
  {
    id: 'mirelurk', name: 'Mirelurk',
    health: 60, attack: 9, defense: 0, from: 35,
    pattern: [attack({ name: 'drag', grip: 12 }), attack({ name: 'pullUnder', on: 'hold', by: 5 }), { kind: 'guard', name: 'sink', block: 7, shroud: true }],
    detectRange: 2, leashRange: 5, territory: 5, moveEvery: 2, attackRange: 1,
    behaviour: 'A hump of moss until it opens its eyes. If it gets hold of you, you have less energy and can’t flee, and it pulls you under: hurt it and it lets go. When it sinks, the black water takes half of any spell. Notices you only from close by.',
    loot: [[3, { herbs: 3 }], [3, { healingPotion: 1 }], [2, { gear: 'mid' }]],
    habitat: { grassland: 1, forest: 0.8, sand: 0.6, denseForest: 0.5, hills: 0.3 },
  },
  {
    id: 'wight', name: 'Barrow-wight',
    health: 44, attack: 11, defense: 2, from: 35,
    pattern: [attack({ name: 'chillTouch', drain: 1 }), { kind: 'counter', name: 'parry', less: 4 }, attack({ name: 'reap', more: 4, drain: 1 })],
    detectRange: 4, leashRange: 8, moveEvery: 2, attackRange: 1,
    trait: { id: 'unrested', name: 'Unrested', about: 'it gets up again once, with 14 health, unless a spell, Burn, or a hit with 4 or more to spare fells it.', over: 4, back: 14 },
    behaviour: 'Someone who was buried with a sword and has come up to use it. What gets through your block heals it. Unrested: it gets up again once, unless a spell, Burn, or a hit with 4 or more to spare fells it.',
    loot: [[3, { healingPotion: 1 }], [4, { gear: 'mid' }], [1, { card: 'smokeBomb' }]],
    habitat: { hills: 1, grassland: 0.8, rocky: 0.7, forest: 0.2 },
  },
  {
    id: 'cinderling', name: 'Cinderling',
    health: 40, attack: 9, defense: 0, from: 80,
    pattern: [attack({ name: 'sear' }), { kind: 'roar', name: 'stoke', rage: 3, balk: 10 }, attack({ name: 'sear', hits: 2 })],
    detectRange: 4, leashRange: 7, moveEvery: 1, attackRange: 1,
    fireborn: true,
    trait: { id: 'embers', name: 'Embers', about: 'when it falls it bursts over you and every other enemy, for 4 and its Rage. Your block soaks it. It is live coal already: it can’t be made to burn.', harm: 4 },
    behaviour: 'A thing of slag and live coal, the height of your knee. It stokes itself hotter unless it is struck for 10 as it does. Embers: when it falls it bursts over everything near it, harder the hotter it has grown. It can’t be made to burn.',
    loot: [[3, { stone: 3 }], [3, { gear: 'mid' }], [2, { healingPotion: 1 }], [1, { card: 'smokeBomb' }]],
    habitat: { rocky: 1, grassland: 0.8, sand: 0.7, hills: 0.6, forest: 0.4 },
  },
  {
    id: 'rimewolf', name: 'Rime-wolf',
    health: 46, attack: 11, defense: 1, from: 80,
    pattern: [attack({ name: 'bite', chill: 2 }), attack({ name: 'lunge', on: 'chill', by: 6 }), { kind: 'wait', name: 'circle', open: 2, block: 6 }],
    detectRange: 4, leashRange: 10, moveEvery: 1, attackRange: 1,
    behaviour: 'A wolf with the winter grown into its coat. Its bite chills, so that you draw a card fewer, and it lunges harder at the chilled. Light you spend burns the cold off.',
    loot: [[3, { food: 3 }], [3, { gear: 'mid' }], [2, { healingPotion: 1 }]],
    habitat: { hills: 1, denseForest: 0.9, forest: 0.8, grassland: 0.8, rocky: 0.6 },
  },
  {
    id: 'gloamcap', name: 'Gloamcap',
    health: 62, attack: 9, defense: 0, from: 80,
    pattern: [{ kind: 'wait', name: 'puff', block: 6, spores: 4, shroud: true }, attack({ name: 'smother', spores: 2 }), attack({ name: 'lash', on: 'spores', by: 2 })],
    detectRange: 3, leashRange: 5, territory: 5, moveEvery: 2, attackRange: 1,
    behaviour: 'It looks like the rest of them until it lifts itself out of the ground. Its spores settle on you whatever you do, and at 6 they bloom through your skin; while it puffs, the cloud takes half of any spell. Guard brushes spores off.',
    loot: [[3, { herbs: 4 }], [3, { healingPotion: 1 }], [2, { gear: 'mid' }]],
    habitat: { denseForest: 1, forest: 1, grassland: 0.6, hills: 0.3 },
  },
  // ---- The lords (data/enemies.js `lord`): each holds its lair, and its numbers are its own.
  {
    id: 'greymane', name: 'Greymane', lord: true,
    health: 115, attack: 10, defense: 1,
    pattern: [attack({ name: 'bite', bleed: 2 }), attack({ name: 'lunge', more: 2, on: 'bleed', by: 4 }), { kind: 'wait', name: 'circle', open: 2, rage: 2 }],
    phases: [{ below: 0.5, pattern: [attack({ name: 'bite', hits: 2, bleed: 3 }), attack({ name: 'lunge', more: 3, on: 'bleed', by: 6 }), { kind: 'wait', name: 'circle', open: 4, rage: 1 }] }],
    detectRange: 1, leashRange: 2, moveEvery: 1, attackRange: 1,
    behaviour: 'The old she-wolf of the Greenwood, grey to the shoulder. Every wolf in the Inner Wilds is hers. Her bite bleeds, and she lunges harder at the bleeding: don’t let the bite through.',
    loot: [[1, { food: 3 }]],
    habitat: {},
  },
  {
    id: 'redHart', name: 'The Red Hart', lord: true,
    health: 185, attack: 13, defense: 1,
    pattern: [{ kind: 'wait', name: 'lowerAntlers', open: 3, rage: 1 }, attack({ name: 'gore', more: 9, bleed: 3, breaks: 14 }), { kind: 'counter', name: 'toss', less: 3 }],
    phases: [{ below: 0.5, pattern: [attack({ name: 'gore', more: 5, bleed: 2, breaks: 12 }), attack({ name: 'trample', hits: 2, breaks: 16 }), { kind: 'wait', name: 'lowerAntlers', open: 4, rage: 2 }] }],
    detectRange: 1, leashRange: 2, moveEvery: 1, attackRange: 1,
    behaviour: 'The stag the Emberwood burns for. It lowers its antlers, then charges: meet it with the block it names and it breaks on you, thrown and wide open. Hurt, it charges twice before it stops.',
    loot: [[1, { healingPotion: 1 }]],
    habitat: {},
  },
  {
    id: 'oldSallow', name: 'Old Sallow', lord: true,
    health: 165, attack: 11, defense: 0,
    pattern: [attack({ name: 'drag', grip: 16 }), attack({ name: 'pullUnder', more: 2, on: 'hold', by: 8 }), { kind: 'guard', name: 'sink', block: 12, rage: 1, shroud: true }],
    phases: [{ below: 0.5, pattern: [{ kind: 'wait', name: 'roots', grip: 22, rage: 2 }, attack({ name: 'pullUnder', more: 2, on: 'hold', by: 8, drain: 2 }), attack({ hits: 2 })] }],
    detectRange: 1, leashRange: 2, moveEvery: 1, attackRange: 1,
    behaviour: 'What the Drownmoor grew round when the tree went down. There is a willow still rooted in its back. It takes hold and pulls you under: hurt it enough and it lets go. When it sinks, the black water takes half of any spell. Hurt, its roots take hold whatever you do, and it drinks.',
    loot: [[1, { healingPotion: 1 }]],
    habitat: {},
  },
  {
    id: 'barrowKing', name: 'The Barrow King', lord: true,
    health: 140, attack: 12, defense: 0,
    pattern: [{ kind: 'counter', name: 'parry', less: 3 }, attack({ name: 'reap', more: 5, drain: 1 }), { kind: 'ward', block: 10 }],
    phases: [{ below: 0.5, pattern: [{ kind: 'counter', name: 'parry', less: 4, drain: 2, rage: 2 }, attack({ name: 'reap', more: 7, drain: 2 }), attack({ name: 'reap', hits: 2 })] }],
    detectRange: 1, leashRange: 2, moveEvery: 1, attackRange: 1,
    trait: { id: 'unrested', name: 'Crowned', about: 'he gets up again once, with 20 health, unless a spell, Burn, or a hit with 6 or more to spare fells him.', over: 6, back: 20 },
    behaviour: 'The first to be laid in the Downs, and the first to get up. He still expects to be knelt to. What gets through your block heals him, twice over once he is hurt. Crowned: he gets up again once, unless a spell, Burn, or a hit with 6 or more to spare fells him.',
    loot: [[1, { healingPotion: 1 }]],
    habitat: {},
  },
  {
    id: 'kilnheart', name: 'The Kilnheart', lord: true,
    health: 220, attack: 14, defense: 2,
    pattern: [{ kind: 'roar', name: 'stoke', rage: 4, balk: 18 }, attack({ name: 'slam', more: 7 }), attack({ name: 'sear' })],
    phases: [{ below: 0.5, pattern: [{ kind: 'wait', name: 'draw', open: 4, rage: 5 }, attack({ name: 'vent', more: 6, vent: true }), attack({ name: 'sear', hits: 2 })] }],
    detectRange: 1, leashRange: 2, moveEvery: 1, attackRange: 1,
    fireborn: true,
    trait: { id: 'fireborn', name: 'Fireborn', about: 'it is the fire: it can’t be made to burn.' },
    behaviour: 'The wardens built it to burn what they could not bury. Nobody ever came back to put it out. Strike it hard while it stokes and it gets no hotter. Hurt, it can’t be stopped, and looses all its heat in one blow. Fireborn: it can’t be made to burn.',
    loot: [[1, { healingPotion: 2 }]],
    habitat: {},
  },
  {
    id: 'oldWinter', name: 'Old Winter', lord: true,
    health: 210, attack: 13, defense: 2,
    pattern: [attack({ name: 'swipe', chill: 2 }), attack({ name: 'maul', more: 3, on: 'chill', by: 8 }), { kind: 'guard', name: 'rime', block: 14, rage: 1, shroud: true }],
    phases: [{ below: 0.5, pattern: [{ kind: 'wait', name: 'breath', chill: 3, open: 3, rage: 2 }, attack({ name: 'maul', more: 3, on: 'chill', by: 10 }), attack({ name: 'swipe', hits: 2, chill: 2 })] }],
    detectRange: 1, leashRange: 2, moveEvery: 1, attackRange: 1,
    behaviour: 'A bear that lay down in the first snow and has not decided to die. The one set of tracks goes to its den. Its blows chill you, and it mauls the chilled; its coat of rime takes half of any spell. Light you spend burns the cold off. Hurt, it breathes out the winter, and no block keeps that off.',
    loot: [[1, { healingPotion: 2 }]],
    habitat: {},
  },
  {
    id: 'paleMoth', name: 'The Pale Moth', lord: true,
    health: 200, attack: 12, defense: 0,
    pattern: [{ kind: 'wait', name: 'shed', block: 12, spores: 4 }, attack({ name: 'dust', hits: 2, spores: 2 }), attack({ name: 'blast', more: 2, on: 'spores', by: 2 })],
    phases: [{ below: 0.5, pattern: [attack({ name: 'dust', hits: 2, spores: 3 }), { kind: 'wait', name: 'drawnIn', block: 16, rage: 2 }, attack({ name: 'blast', more: 4, on: 'glow', by: 4 })] }],
    detectRange: 1, leashRange: 2, moveEvery: 1, attackRange: 1,
    trait: { id: 'drinksLight', name: 'Drinks light', about: 'each spell that strikes it and leaves it standing gives it 2 more attack for the rest of the fight.', rage: 2 },
    behaviour: 'Every light in the Gloamwood is lit for it. It has been coming towards yours since you crossed the border. Its spores settle and bloom unless Guard brushes them off. Drinks light: every spell you cast at it feeds its wings. Hurt, it comes for your lantern: the more Glow you hold, the worse its blast.',
    loot: [[1, { healingPotion: 2 }]],
    habitat: {},
  },
];
