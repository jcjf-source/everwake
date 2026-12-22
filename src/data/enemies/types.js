/**
 * The enemy archetypes.
 * Data only: the fields are described in data/enemies.js, which freezes and checks this list.
 */
const attack = (more = {}) => ({ kind: 'attack', ...more });

export const ENEMY_DEFS = [
  {
    id: 'wolf', name: 'Wolf',
    health: 42, attack: 7, defense: 1,
    pattern: [attack(), attack({ name: 'lunge', more: 1 }), { kind: 'wait', name: 'circle', open: 2 }], hurtGuard: 4,
    detectRange: 4, leashRange: 8, moveEvery: 1, attackRange: 1,
    behaviour: 'Bites, lunges for a harder bite, then circles, off balance. Hurt, it sometimes guards. Notices you from 4 hexes and chases far.',
    loot: [[3, { food: 1 }], [2, { food: 2 }]],
    habitat: { forest: 1, denseForest: 1, hills: 0.8, grassland: 0.45, rocky: 0.4 },
  },
  {
    id: 'boar', name: 'Boar',
    health: 48, attack: 10, defense: 1,
    pattern: [{ kind: 'wait', name: 'windUp', open: 2 }, attack({ name: 'charge', charge: true }), attack()],
    detectRange: 3, leashRange: 5, territory: 5, moveEvery: 1, attackRange: 1, charge: 3,
    trait: { id: 'thickHide', name: 'Thick hide', about: 'the first strike on it each turn meets 4 more block. Spells, Bleed and Burn go round it.', block: 4 },
    behaviour: 'Gathers itself, charges for a heavy blow, then attacks. Stays near its ground. Thick hide: the first strike on it each turn meets 4 more block.',
    loot: [[2, { food: 2 }], [1, { food: 3 }]],
    habitat: { grassland: 0.7, forest: 0.5, sand: 0.3, hills: 0.2 },
  },
  {
    id: 'skeleton', name: 'Skeleton',
    health: 46, attack: 8, defense: 2,
    pattern: [{ kind: 'counter', name: 'parry', less: 3 }, attack()],
    detectRange: 3, leashRange: 10, moveEvery: 2, attackRange: 1,
    trait: { id: 'brittle', name: 'Brittle', about: 'a single hit of 10 or more does half as much again.', from: 10 },
    behaviour: 'Guards ruins. It stands ready to parry, striking back at whatever strikes it, then attacks. Slow, but follows a long way. Brittle: a single hit of 10 or more does half as much again.',
    loot: [[4, { healingPotion: 1 }], [6, { gear: 'inner' }], [2, { card: 'smokeBomb' }]],
    habitat: {},
  },
  {
    id: 'adder', name: 'Adder',
    health: 42, attack: 5, defense: 0,
    pattern: [attack({ name: 'bite', bleed: 2 }), attack({ name: 'bite', bleed: 2 }), { kind: 'counter', name: 'coil', bleed: 2 }],
    detectRange: 2, leashRange: 4, territory: 4, moveEvery: 1, attackRange: 1,
    behaviour: 'A weak bite that leaves you bleeding if it gets through your block. Coiled, it bites whatever strikes it. Notices you only from close by.',
    loot: [[3, { herbs: 1 }], [1, { herbs: 2 }]],
    habitat: { sand: 0.9, rocky: 0.8, grassland: 0.35 },
  },
  {
    id: 'crows', name: 'Crow flock',
    health: 38, attack: 5, defense: 0,
    pattern: [attack({ name: 'mob', hits: 3 }), attack({ name: 'mob', hits: 3 }), { kind: 'guard', name: 'wheel', block: 6 }],
    detectRange: 4, leashRange: 7, moveEvery: 1, attackRange: 1,
    trait: { id: 'scatter', name: 'Scatter', about: 'each strike on it after the first in a turn deals 2 less on every hit.', less: 2 },
    behaviour: 'A flock that strikes three times a turn: armour turns most of it, block soaks the rest. Scatter: each strike on it after the first in a turn deals 2 less.',
    loot: [[3, { food: 1 }], [1, { herbs: 1 }]],
    habitat: { hills: 0.75, rocky: 0.6, grassland: 0.3 },
  },
  {
    id: 'bear', name: 'Bear',
    health: 68, attack: 12, defense: 1, from: 35,
    pattern: [{ kind: 'roar', rage: 3 }, attack(), attack()],
    detectRange: 3, leashRange: 6, territory: 6, moveEvery: 1, attackRange: 1,
    trait: { id: 'provoked', name: 'Provoked', about: 'each block card you play, and each Guard, while it shows an attack gives it 1 more attack for the rest of the fight.', rage: 1 },
    behaviour: 'Roars, and hits harder for the rest of the fight each time. End it quickly. Provoked: each block card or Guard while it shows an attack gives it 1 more attack.',
    loot: [[2, { food: 3 }], [1, { food: 4 }]],
    habitat: { denseForest: 0.95, forest: 0.6, hills: 0.5 },
  },
  {
    id: 'wisp', name: 'Wisp',
    health: 56, attack: 16, defense: 0, from: 28,
    pattern: [{ kind: 'wait', name: 'channel', block: 8 }, { kind: 'wait', name: 'channel', block: 8 }, attack({ name: 'blast' })],
    detectRange: 4, leashRange: 6, moveEvery: 2, attackRange: 1,
    // What punishes a deck of spells: it is made of what they are made of.
    trait: { id: 'drinksLight', name: 'Drinks light', about: 'each spell that strikes it and leaves it standing gives it 2 more attack for the rest of the fight.', rage: 2 },
    behaviour: 'Draws in light for two turns behind a veil of block, then looses all of it. Break through and put it out, or be ready for the blast. Drinks light: every spell you cast at it makes the blast worse. Put it out with steel.',
    loot: [[2, { herbs: 2 }], [1, { healingPotion: 1 }]],
    habitat: { ruins: 0.9, rocky: 0.55, hills: 0.4, denseForest: 0.4 },
  },
  {
    // Much stronger than a beast of its tier (tools/sim/battles.mjs: alone it costs more than a bear), and never met in the
    // Inner Wilds (`from`: it holds no site there, data/guards.js, and no line-up brings it, data/encounters.js).
    id: 'husk', name: 'Warden husk',
    health: 88, attack: 13, defense: 2, from: 35,
    pattern: [{ kind: 'ward', block: 8, shroud: true }, attack(), attack({ name: 'hammer', more: 5 })],
    detectRange: 3, leashRange: 8, moveEvery: 2, attackRange: 1,
    behaviour: 'What is left of a warden, still in its mail, and far stronger than any beast. It raises a ward over everything beside it (halving spells while it stands), strikes, then brings its hammer down. Met only in the Mid Wilds and beyond.',
    loot: [[3, { healingPotion: 1 }], [2, { gear: 'mid' }], [2, { card: 'herbalSurge' }]],
    habitat: {},
  },
  {
    // W10 (§5.3): placed at the edge of sight once the Wake reaches Breaking; never leashes.
    id: 'hound', name: 'Hound',
    health: 90, attack: 13, defense: 2,
    pattern: [attack(), { kind: 'counter', name: 'hackles', less: 4, rage: 5 }, attack(), attack({ name: 'maul', bleed: 3 })],
    detectRange: 4, leashRange: 99, moveEvery: 1, attackRange: 1, hunter: true,
    trait: { id: 'drinksLight', name: 'Drinks light', about: 'each spell that strikes it and leaves it standing gives it 2 more attack for the rest of the fight.', rage: 2 },
    behaviour: 'Comes for those who stay out too long. Never gives up the hunt. When its hackles settle, it gains 5 attack for the rest of the fight. Drinks light: every spell you cast at it without felling it makes its jaws worse.',
    loot: [[1, { food: 2 }]],
    habitat: {},
  },
  // The three keepers of the stair's seals (data/expeditionTuning.js KEEPERS): each holds a fallen keep, a great
  // ruin (world/enemyPlacement.js), and two of them must fall before the Stair-warden can be fought. Each has a
  // very large pool of health and one kind of harm that goes through it quickly: the wardens' craft (spells and
  // Burn), plain blows, or Bleed. The other kinds still win, slowly (tools/sim/battles.mjs --keepers).
  // Their order here is the order of their keeps from the sanctuary outward (world/enemyPlacement.js): the
  // nearest falls to plain blows, which every deck has; the farthest to spells.
  // Each is unbowed, and digs in when held to it (`unbowedRage`): a deck that would burst it in three turns has to
  // stand up to it for eight or nine, against a keeper that hits harder each round, while a deck that never hits
  // that hard meets it as before (tools/sim/keepers.mjs: the decks the campaign brings; battles.mjs --keepers).
  {
    // Weak to plain blows. Bleed and Burn don't take hold and a spell does half; a heavy strike breaks it,
    // and every third turn it gathers itself, off balance.
    id: 'stoneKeeper', name: 'Stone-keeper', keeper: true, unbowed: 30, unbowedRage: 6,
    health: 190, attack: 14, defense: 1,
    pattern: [{ kind: 'wait', name: 'gather', open: 3, rage: 2 }, attack({ name: 'slam', more: 7 }), attack()],
    detectRange: 1, leashRange: 2, moveEvery: 1, attackRange: 1,
    trait: { id: 'standingStone', name: 'Standing stone', about: 'stone neither bleeds nor burns, and a spell does half as much. A single strike of 10 or more does half as much again.', from: 10 },
    behaviour: 'A warden gone to stone where it stood. It gathers itself, off balance, then slams, then strikes, and hits harder each time round. Standing stone: Bleed and Burn don’t take hold and spells do half; a single strike of 10 or more does half as much again. Unbowed: it loses no more than 30 health a round; held to that, it digs in and hits harder.',
    loot: [[1, { healingPotion: 1 }]],
    habitat: {},
  },
  {
    // Weak to Bleed. Each turn it grows back part of what was cut, unless it is bleeding.
    id: 'thornKeeper', name: 'Thorn-keeper', keeper: true, unbowed: 25, unbowedRage: 6,
    health: 140, attack: 14, defense: 1,
    pattern: [attack({ name: 'lash', bleed: 2 }), attack(), { kind: 'guard', name: 'knit', block: 8, rage: 2 }],
    detectRange: 1, leashRange: 2, moveEvery: 1, attackRange: 1,
    trait: { id: 'regrowth', name: 'Regrowth', about: 'at the start of its turn it grows back 8 health, unless it is bleeding.', heal: 8 },
    behaviour: 'A warden the briar has grown through and holds up. It lashes, leaving you bleeding, strikes, then knits itself closed behind its thorns, and hits harder each time round. Regrowth: each turn it grows back 8 health, unless it is bleeding. Unbowed: it loses no more than 25 health a round; held to that, it digs in and hits harder.',
    loot: [[1, { healingPotion: 1 }]],
    habitat: {},
  },
  {
    // Weak to magic. Its mail turns blades (defense 4) and it has nothing to bleed; a spell or Burn passes the mail.
    // Its stance answers strikes and not spells.
    id: 'ironKeeper', name: 'Iron-keeper', keeper: true, unbowed: 22, unbowedRage: 6,
    health: 150, attack: 12, defense: 3,
    pattern: [{ kind: 'counter', name: 'parry', less: 3, rage: 2 }, attack(), attack({ name: 'hammer', more: 5 })],
    detectRange: 1, leashRange: 2, moveEvery: 1, attackRange: 1,
    trait: { id: 'emptyMail', name: 'Empty mail', about: 'there is nothing in the mail to cut: it can’t be made to bleed, and its armour turns most of a blade. Spells and Burn go through the mail.' },
    behaviour: 'A warden’s mail, standing, with nothing in it. It sets its shield and strikes back at whatever strikes it, then swings, then brings the hammer down, and hits harder each time round. Empty mail: it can’t bleed and its armour turns blades; spells and Burn go through. Unbowed: it loses no more than 22 health a round; held to that, it digs in and hits harder.',
    loot: [[1, { healingPotion: 1 }]],
    habitat: {},
  },
  {
    // The first guardian (docs/THE_CENTRE.md §4.1): it holds the cliff stair down out of the first land.
    // Three phases, each a different question, and none can be skipped (`staged`).
    //  1. The ward: every third turn it raises one and strikes from behind it: break it and the blow never comes.
    //     The ward stops its bleeding (`staunch`), so stacked Bleed alone can't wear it down.
    //  2. The three seals: it takes up the keepers' marks in turn (`aspect`): stone breaks under one heavy strike,
    //     thorn grows back unless it bleeds, iron answers strikes and not spells. Each is weaker once its keeper has
    //     fallen (`crack`), and one still whole comes first (`patternOf`). Each round adds attack (`rage`), so a slow fight that only outlasts it is lost.
    //  3. The last watch: it answers the last thing you do (`watch`). Struck, it brings the hammer down, and block
    //     meets it; guarded against, it turns the guard on you, past block and Ward; left alone, it draws breath for the long blow.
    id: 'stairWarden', name: 'Stair-warden', guardian: true,
    health: 320, attack: 23, defense: 2,
    // Unbowed: it loses at most this much health a round, and no block is kept against it, so a finished deck that hits
    // like a landslide still has to outlast it. (It is the test of an endgame deck: tools/sim/warden.mjs.)
    unbowed: 20,
    staged: ['The ward', 'The three seals', 'The last watch'],
    pattern: [{ kind: 'guard', name: 'raiseWard', block: 18, staunch: 9 }, attack({ name: 'hammer', behind: true, more: 10 }), attack()],
    phases: [{
      below: 0.7,
      pattern: [
        attack({ name: 'slam', aspect: 'stone', more: 6, crack: { more: 1 } }),
        attack({ name: 'lash', aspect: 'thorn', bleed: 3, crack: { bleed: 1 } }),
        { kind: 'counter', name: 'parry', aspect: 'iron', rage: 1, crack: { less: 7 } },
      ],
    }, {
      below: 0.3,
      pattern: [{
        kind: 'watch', name: 'watch',
        answers: {
          strike: attack({ name: 'hammer', more: 14, stays: true }),
          guard: attack({ name: 'breakGuard', less: 4, past: true, pastWard: true, on: 'block', by: 1, stays: true }),
          still: { kind: 'wait', name: 'drawBreath', rage: 2 },
        },
      }, attack({ name: 'longBlow', more: 20 })],
    }],
    detectRange: 1, leashRange: 2, moveEvery: 1, attackRange: 1,
    behaviour: 'A great husk on the stair. It raises a ward, then brings its hammer down from behind it: break the ward first and the blow never comes. Hurt, it takes up the marks of the three seals in turn, stone, thorn and iron: first any still whole, then those you have broken, which are weaker. Near its end it lets the ward go, watches you, and answers the last thing you do each turn.',
    // It always leaves a legendary piece (data/gearLoot.js).
    loot: [[1, { healingPotion: 2, legendary: true }]],
    habitat: {},
  },
];
