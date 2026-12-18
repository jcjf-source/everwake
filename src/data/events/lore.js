/**
 * Lore events (W12; design: docs/EXPLORATION_REWORK.md §6.2, §9.3): the
 * unique site events that hold lore fragments (data/lore.js), at camps,
 * ruins, shrines and caves. Each appears at most once per world, and is
 * drawn more often than other events (`weight`) so a world's lore turns up
 * over a few expeditions. Two of them give the first leads (data/leads.js).
 *
 * Shape and rules: data/events.js. What each effect does: systems/sites.js.
 */

const leave = (text) => ({ label: 'Leave it be', outcomes: [{ weight: 1, text, effects: [] }] });

export const LORE_EVENTS = Object.freeze([
  {
    id: 'campWrenHale',
    title: 'The camp of Wren Hale',
    sites: ['camp'],
    tiers: ['inner'],
    unique: true,
    weight: 3,
    hint: 'A bedroll, and a journal left open.',
    text: 'A bedroll, a cold fire, a journal. The name inside the cover is Wren Hale, scout to the Corran Company. The last page is torn out.',
    options: [
      { label: 'Read the journal', outcomes: [{ weight: 1, text: 'His hand is cramped and careful. Where the last page was, a few words have pressed through: a direction, and a split oak.', effects: [{ lore: 'wrenJournal' }, { lead: 'tornPage' }] }] },
      { label: 'Take his pack', outcomes: [{ weight: 1, text: 'Two rations and a flask, still sealed. He won’t be needing them.', effects: [{ items: { rations: 2, healingPotion: 1 } }] }] },
      {
        label: 'Both',
        outcomes: [{ weight: 1, text: 'You read by his cold fire and pack his things. It takes longer than you meant it to.', effects: [{ lore: 'wrenJournal' }, { lead: 'tornPage' }, { items: { rations: 2, healingPotion: 1 } }, { wake: 8 }] }],
      },
    ],
  },
  {
    id: 'ruinsCompanyLedger',
    tell: 'desk',
    title: 'The paymaster’s desk',
    sites: ['ruins'],
    tiers: ['mid'],
    unique: true,
    weight: 3,
    hint: 'An open ledger and a quill in a pot of dry ink.',
    text: 'The Corran Company mark is cut into the edge of the desk. A ledger lies open between a pot of dry ink and a strongbox with its lid prised up.',
    options: [
      { label: 'Read the ledger', outcomes: [{ weight: 1, text: 'Names, wages, shares. In the margin of the last page, a note about a cache.', effects: [{ lore: 'companyLedger' }, { lead: 'companyCache' }] }] },
      { label: 'Go through the strongbox', outcomes: [{ weight: 1, text: 'Whoever prised it open missed a false bottom.', effects: [{ reward: 'satchel' }] }] },
      leave('You leave the company’s books to the damp.'),
    ],
  },
  {
    id: 'shrineOrderVow',
    title: 'The wardens’ vow',
    sites: ['shrine'],
    tiers: ['mid'],
    unique: true,
    weight: 3,
    hint: 'Words cut round the base of a shrine.',
    text: 'Round the base of this shrine runs a line of old script, cut deep and still sharp. Someone has rubbed charcoal into it so it can be read.',
    options: [
      { label: 'Read it all the way round', outcomes: [{ weight: 1, text: 'It is a vow. You walk round the shrine three times before you have it.', effects: [{ lore: 'orderVow' }, { wake: -6 }] }] },
      { label: 'Kneel and rest', outcomes: [{ weight: 1, text: 'The stone is warm. You rest against it.', effects: [{ heal: 6 }] }] },
    ],
  },
  {
    id: 'shrineKeepersRecord',
    title: 'The keeper’s record',
    sites: ['shrine'],
    tiers: ['deep'],
    unique: true,
    weight: 3,
    hint: 'A shrine with a sealed niche.',
    text: 'This shrine has a niche at the back, sealed with wax and stamped with the wardens’ sign. Through a crack in the seal you can see the edge of a rolled record.',
    options: [
      { label: 'Break the seal', outcomes: [{ weight: 1, text: 'It is the record of how the land was put to sleep. The shrine goes cold as you read.', effects: [{ lore: 'keepersRecord' }, { wake: 8 }] }] },
      { label: 'Read the stones instead', outcomes: [{ weight: 1, text: 'From the shrine’s step you can see how the land lies for miles.', effects: [{ reveal: 6 }] }] },
      leave('You leave the seal whole.'),
    ],
  },
  {
    id: 'caveHollowMouth',
    title: 'The hollow mouth',
    sites: ['cave'],
    tiers: ['deep'],
    unique: true,
    weight: 3,
    hint: 'Old script cut round an arch in the rock.',
    text: 'The way on from here has been shaped: squared off, and cut round with the old script, worn almost smooth. Far down inside, something is humming.',
    options: [
      { label: 'Trace the script', outcomes: [{ weight: 1, text: 'You read it with your fingers as much as your eyes.', effects: [{ lore: 'hollowMouth' }] }] },
      {
        label: 'Go down towards the humming',
        risk: 'What lives down there does not want you nearer.',
        outcomes: [{ weight: 1, text: 'They come up out of the stone. Past them, something the wardens left.', effects: [{ battle: { enemies: ['skeleton', 'skeleton'] } }, { lore: 'hollowMouth' }, { reward: 'reliquary' }] }],
      },
      leave('You walk softly away.'),
    ],
  },
]);
