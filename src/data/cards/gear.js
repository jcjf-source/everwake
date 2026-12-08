/**
 * Gear cards: what weapons, armour and off-hand pieces add to a deck, and the weapons’ skills.
 * Data only: the fields are described in data/battleCards.js, which joins these lists, freezes and checks them.
 */
export const GEAR_CARDS = [
  // Gear cards.
  { id: 'slash', name: 'Slash', rarity: 'common', cost: 1, about: 'Strike, +1 attack.', attack: { bonus: 1 }, plus: { about: 'Strike, +3 attack.', attack: { bonus: 3 } } },
  { id: 'lunge', name: 'Lunge', rarity: 'common', cost: 1, about: 'Strike, and 3 block.', attack: { bonus: 0 }, block: 3, plus: { about: 'Strike, +1 attack, and 5 block.', attack: { bonus: 1 }, block: 5 } },
  // Double Cut, Cleave, Fell, Set the Spear and Ashbolt are the weapons' skills (data/items.js `skill`): played from the bar for Glow,
  // as they are here, and in no deck. Each still has a cost and a honed form, as every gear card does, should a deck ever hold one.
  { id: 'doubleCut', name: 'Double Cut', rarity: 'uncommon', cost: 1, about: 'Strike twice.', attack: { bonus: 0, hits: 2 }, plus: { about: 'Strike twice, +1 attack.', attack: { bonus: 1, hits: 2 } } },
  { id: 'cleave', name: 'Cleave', rarity: 'uncommon', cost: 1, about: 'Strike an enemy, +2 attack, and every other, −1 attack.', attack: { bonus: 2, others: -1 }, plus: { about: 'Strike an enemy, +4 attack, and every other, +1 attack.', attack: { bonus: 4, others: 1 } } },
  { id: 'brace', name: 'Brace', rarity: 'common', cost: 1, about: '5 block.', block: 5, plus: { about: '8 block.', block: 8 } },
  { id: 'holdFast', name: 'Hold Fast', rarity: 'uncommon', cost: 2, about: '10 block.', block: 10, plus: { about: '10 block, for 1 energy.', cost: 1 } },
  { id: 'dodge', name: 'Dodge', rarity: 'common', cost: 2, about: 'The next attack against you this turn misses. Exhaust.', dodge: 1, exhaust: true, plus: { about: 'The next attack against you this turn misses. Costs 1. Exhaust.', cost: 1 } },
  // More gear cards: the hatchet, the spear, the ash staff and the warded cloak (data/items.js).
  { id: 'hack', name: 'Hack', rarity: 'common', cost: 1, about: 'Strike, and Bleed 1.', attack: { bonus: 0 }, bleed: 1, plus: { about: 'Strike, +1 attack, and Bleed 2.', attack: { bonus: 1 }, bleed: 2 } },
  { id: 'fell', name: 'Fell', rarity: 'uncommon', cost: 2, about: 'Strike, +5 attack.', attack: { bonus: 5 }, plus: { about: 'Strike, +8 attack.', attack: { bonus: 8 } } },
  { id: 'thrust', name: 'Thrust', rarity: 'common', cost: 1, about: 'Strike. Reach: a countering enemy can’t answer it.', attack: { bonus: 0 }, reach: true, plus: { about: 'Strike, +2 attack. Reach: a countering enemy can’t answer it.', attack: { bonus: 2 } } },
  { id: 'setSpear', name: 'Set the Spear', rarity: 'uncommon', cost: 1, about: '6 block now, and 6 at the start of your next turn.', block: 6, later: { block: 6 }, plus: { about: '8 block now, and 8 at the start of your next turn.', block: 8, later: { block: 8 } } },
  { id: 'spark', name: 'Spark', rarity: 'common', cost: 1, about: 'A spell: 4 damage. Loud.', attack: { bonus: 4, spell: true }, loud: 1, plus: { about: 'A spell: 6 damage. Loud.', attack: { bonus: 6, spell: true } } },
  { id: 'ashbolt', name: 'Ashbolt', rarity: 'uncommon', cost: 1, about: 'A spell: 6 damage. Loud.', attack: { bonus: 6, spell: true }, loud: 1, plus: { about: 'A spell: 9 damage. Loud.', attack: { bonus: 9, spell: true } } },
  { id: 'attune', name: 'Attune', rarity: 'uncommon', cost: 1, about: 'Gain 1 Focus: your spells deal 1 more for the rest of the fight. Exhaust.', focus: 1, exhaust: true, plus: { about: 'Gain 2 Focus: your spells deal 2 more for the rest of the fight. Exhaust.', focus: 2 } },
  { id: 'veil', name: 'Veil', rarity: 'uncommon', cost: 1, about: 'Ward 3: it soaks damage like block, and isn’t lost between turns.', ward: 3, plus: { about: 'Ward 5: it soaks damage like block, and isn’t lost between turns.', ward: 5 } },
  // The off-hand pieces' cards: the buckler, the parrying dagger and the torch (data/items.js).
  { id: 'bash', name: 'Bash', rarity: 'common', cost: 1, about: 'Strike, −1 attack, and Stagger for 1 turn.', attack: { bonus: -1 }, stagger: 1, plus: { about: 'Strike, +1 attack, and Stagger for 1 turn.', attack: { bonus: 1 } } },
  { id: 'stab', name: 'Stab', rarity: 'common', cost: 0, about: 'Strike, −2 attack. Costs nothing. Quick.', attack: { bonus: -2 }, quick: true, plus: { about: 'Strike. Costs nothing. Quick.', attack: { bonus: 0 } } },
  { id: 'brand', name: 'Brand', rarity: 'common', cost: 1, about: 'Strike, and Burn 2. Loud.', attack: { bonus: 0 }, burn: 2, loud: 1, plus: { about: 'Strike, +1 attack, and Burn 3. Loud.', attack: { bonus: 1 }, burn: 3 } },
  // The later weapons' cards (data/items.js): the maul, the pitch hook, the duelling blade, the quarterstaff, the sickle,
  // the bloodletter, the warden's rod and the javelins. Each weapon's skill first, then the cards its deck holds.
  { id: 'ringBell', name: 'Ring the Bell', rarity: 'uncommon', cost: 2, about: 'Strike every enemy, and Stagger each for 1 turn.', attack: { bonus: 0, all: true }, stagger: 1, plus: { about: 'Strike every enemy, +2 attack, and Stagger each for 1 turn.', attack: { bonus: 2, all: true } } },
  { id: 'douse', name: 'Douse', rarity: 'uncommon', cost: 1, about: 'Burn 3 on an enemy, and it takes its Burn at once. Loud.', aim: true, burn: 3, burst: 'burn', loud: 1, plus: { about: 'Burn 5 on an enemy, and it takes its Burn at once. Loud.', burn: 5 } },
  { id: 'throughGap', name: 'Through the Gap', school: 'magic', rarity: 'uncommon', cost: 1, about: 'A spell: 4 damage, and 2 more for each turn of Exposed on the enemy. Loud.', attack: { bonus: 4, spell: true }, ifExposed: 2, loud: 1, plus: { about: 'A spell: 6 damage, and 2 more for each turn of Exposed on the enemy. Loud.', attack: { bonus: 6, spell: true } } },
  { id: 'probe', name: 'Probe', rarity: 'common', cost: 1, about: 'Strike, and Expose for 1 turn.', attack: { bonus: 0 }, expose: 1, plus: { about: 'Strike, +1 attack, and Expose for 2 turns.', attack: { bonus: 1 }, expose: 2 } },
  { id: 'turningStaff', name: 'Turning Staff', rarity: 'uncommon', cost: 1, about: 'Strike, 6 block, and Stagger for 1 turn.', attack: { bonus: 0 }, block: 6, stagger: 1, plus: { about: 'Strike, +2 attack, 9 block, and Stagger for 1 turn.', attack: { bonus: 2 }, block: 9 } },
  { id: 'harvest', name: 'Harvest', school: 'magic', rarity: 'uncommon', cost: 1, about: 'A spell: 2 damage to every enemy, and Bleed 2 on each. Loud.', attack: { bonus: 2, spell: true, all: true }, bleed: 2, loud: 1, plus: { about: 'A spell: 3 damage to every enemy, and Bleed 3 on each. Loud.', attack: { bonus: 3, spell: true, all: true }, bleed: 3 } },
  { id: 'drinkDeep', name: 'Drink Deep', school: 'magic', rarity: 'uncommon', cost: 1, about: 'A spell: 4 damage, and you heal what it takes. Loud.', attack: { bonus: 4, spell: true }, leech: true, loud: 1, plus: { about: 'A spell: 6 damage, and you heal what it takes. Loud.', attack: { bonus: 6, spell: true } } },
  { id: 'letBlood', name: 'Let Blood', school: 'magic', rarity: 'common', cost: 1, about: 'Lose 2 health. Gain 2 Focus: your spells deal 2 more for the rest of the fight. Exhaust.', pain: 2, focus: 2, exhaust: true, plus: { about: 'Lose 2 health. Gain 3 Focus: your spells deal 3 more for the rest of the fight. Exhaust.', focus: 3 } },
  // The warden's rod is the quiet craft: nothing it gives is loud.
  { id: 'stillWord', name: 'Still Word', school: 'magic', rarity: 'uncommon', cost: 1, about: 'A spell: 5 damage, and Ward 3.', attack: { bonus: 5, spell: true }, ward: 3, plus: { about: 'A spell: 7 damage, and Ward 4.', attack: { bonus: 7, spell: true }, ward: 4 } },
  { id: 'stillingSign', name: 'Stilling Sign', school: 'magic', rarity: 'uncommon', cost: 1, about: 'An enemy sleeps through its next turn. Exhaust.', aim: true, lull: 1, exhaust: true, plus: { about: 'An enemy sleeps through its next turn, for no energy. Exhaust.', cost: 0 } },
  { id: 'volley', name: 'Volley', rarity: 'uncommon', cost: 1, about: 'Strike twice, and 2 damage to every other enemy.', attack: { bonus: 0, hits: 2 }, splash: 2, plus: { about: 'Strike twice, +1 attack, and 2 damage to every other enemy.', attack: { bonus: 1, hits: 2 } } },
];
