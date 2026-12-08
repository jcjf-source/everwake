/**
 * Armour: defense and the cards it adds to the deck.
 * Data only: the fields are described in data/items.js, which joins these lists, freezes and checks them.
 */
export const ARMOUR = [
  { id: 'paddedJerkin', name: 'Padded jerkin', plural: 'Padded jerkins', kind: 'armor', defense: 1, battleCards: { brace: 3, dodge: 1 }, about: 'Quilted cloth that softens a blow.' },
  { id: 'wardedCloak', name: 'Warded cloak', kind: 'armor', defense: 1, battleCards: { brace: 3, veil: 2, dodge: 1 }, about: 'Grey wool with a thread of the old marks in its hem.' },
  { id: 'ringMail', name: 'Ring mail', kind: 'armor', defense: 2, battleCards: { brace: 3, holdFast: 1, dodge: 1 }, rules: { guardPlus: 1 }, about: 'Heavy rings on leather; turns teeth and blades.' },
  // The later armour: thorns, light and quick, the heaviest, the wardens' craft, and the lantern's.
  { id: 'hideVest', name: 'Hide vest', plural: 'Hide vests', kind: 'armor', defense: 1, battleCards: { brace: 2, dodge: 1 }, rules: { thorns: 1 }, about: 'Boar hide with the bristles left on. What bites it gets a mouthful.' },
  { id: 'huntersLeathers', name: 'Hunter’s leathers', plural: 'Hunter’s leathers', kind: 'armor', defense: 1, battleCards: { dodge: 2, brace: 1, stab: 1 }, about: 'Soft, close-fitting and quiet, with a knife sheathed at the hip.' },
  { id: 'scaleCoat', name: 'Scale coat', plural: 'Scale coats', kind: 'armor', defense: 3, battleCards: { brace: 2, holdFast: 2 }, about: 'Iron scales sewn on in rows, heavy as a wet sack. Nothing gets through it, and nothing gets out of its way.' },
  { id: 'ashenRobe', name: 'Ashen robe', plural: 'Ashen robes', kind: 'armor', defense: 2, battleCards: { brace: 2, veil: 1, attune: 1, dodge: 1 }, rules: { startFocus: 1 }, about: 'Grey wool, ash-dyed, the marks of the wardens worked into the cuffs.' },
  { id: 'lanternCoat', name: 'Lantern-bearer’s coat', plural: 'Lantern-bearer’s coats', kind: 'armor', defense: 1, battleCards: { brace: 3, dodge: 1 }, rules: { guardGlow: 1 }, about: 'Oilcloth, with a hook at the shoulder for the lantern. It keeps the light dry.' },
];
