/**
 * Charged cards: crafted, carried in the pouch, and spent a charge at a time.
 * Data only: the fields are described in data/battleCards.js, which joins these lists, freezes and checks them.
 */
export const CHARGED_CARDS = [
  // Charged cards.
  {
    id: 'herbalSurge', name: 'Herbal Surge', plural: 'Herbal Surges', rarity: 'common', cost: 1, about: 'Heal 4, and 4 block.',
    heal: 4, block: 4, charges: 2, tier: 1, craft: { herbs: 4 },
  },
  {
    id: 'smokeBomb', name: 'Smoke Bomb', plural: 'Smoke Bombs', rarity: 'common', cost: 0, about: 'Flee the battle at once: no enemy gets a blow in.',
    fleeAnywhere: true, charges: 1, tier: 1, craft: { wood: 1, herbs: 2 },
  },
  {
    id: 'piercingThrust', name: 'Piercing Thrust', plural: 'Piercing Thrusts', rarity: 'uncommon', cost: 1, about: 'Strike, +2 attack, ignoring defense and block.',
    attack: { bonus: 2 }, pierce: true, charges: 3, tier: 2, craft: { wood: 3, stone: 3 },
  },
  {
    id: 'whirlwind', name: 'Whirlwind', plural: 'Whirlwinds', rarity: 'uncommon', cost: 1, about: 'Strike every enemy, +2 attack.',
    attack: { bonus: 2, all: true }, charges: 2, tier: 2, craft: { wood: 1, stone: 3 },
  },
  {
    id: 'fireFlask', name: 'Fire Flask', plural: 'Fire Flasks', rarity: 'rare', cost: 1, about: 'Strike, +5 attack, and 3 damage to every other enemy.',
    attack: { bonus: 5 }, splash: 3, charges: 1, tier: 3, craft: { wood: 2, stone: 1, herbs: 2 },
  },
  { id: 'bandage', name: 'Bandage', plural: 'Bandages', rarity: 'common', cost: 1, about: 'Heal 6, and stop your bleeding.', heal: 6, mend: true, charges: 2, tier: 1, craft: { herbs: 3, wood: 1 } },
  { id: 'throwingAxe', name: 'Throwing Axe', plural: 'Throwing Axes', rarity: 'common', cost: 0, about: 'Strike, +2 attack. Costs nothing.', attack: { bonus: 2 }, charges: 2, tier: 1, craft: { wood: 2, stone: 2 } },
  { id: 'wardStone', name: 'Ward Stone', plural: 'Ward Stones', rarity: 'uncommon', cost: 0, about: 'Ward 6. Costs nothing.', ward: 6, charges: 2, tier: 1, craft: { stone: 4 }, school: 'magic' },
  { id: 'keenOil', name: 'Keen Oil', plural: 'Keen Oils', rarity: 'rare', cost: 0, about: 'Gain 2 Might. Costs nothing.', might: 2, charges: 2, tier: 2, craft: { stone: 2, herbs: 2 } },
  { id: 'lampOil', name: 'Lamp Oil', plural: 'Lamp Oils', rarity: 'uncommon', cost: 1, about: 'Strike, and Burn 6.', attack: { bonus: 0 }, burn: 6, charges: 2, tier: 2, craft: { wood: 2, herbs: 2 } },
  { id: 'sleepDust', name: 'Sleep Dust', plural: 'Sleep Dusts', rarity: 'rare', cost: 1, about: 'An enemy sleeps through its next turn.', aim: true, lull: 1, charges: 2, tier: 2, craft: { herbs: 4, stone: 1 }, school: 'magic' },
  { id: 'thunderstone', name: 'Thunderstone', plural: 'Thunderstones', rarity: 'epic', cost: 1, about: 'A spell: 6 damage to every enemy, and Stagger each for 1 turn. Deafening.', attack: { bonus: 6, spell: true, all: true }, stagger: 1, loud: 3, charges: 1, tier: 3, craft: { stone: 5, herbs: 1 }, school: 'magic' },
];
