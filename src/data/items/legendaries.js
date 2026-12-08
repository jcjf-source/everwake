/**
 * Legendaries: hand-made, never rolled, carrying no affixes.
 * Data only: the fields are described in data/items.js, which joins these lists, freezes and checks them.
 */
export const LEGENDARIES = [
  // Legendaries (docs/COMBAT_OVERHAUL.md §7): hand-made, never rolled, carrying no affixes. Each changes how a turn goes.
  { id: 'twinWick', name: 'Twin-wick charm', kind: 'charm', legendary: true, rules: { bothHands: 1, blockPlus: 1 }, about: 'Two wicks in one bead of glass. Both burn, and neither for long.' },
  { id: 'stormLantern', name: 'Storm lantern', kind: 'offhand', legendary: true, defense: 2, battleCards: { bash: 1, brace: 1 }, rules: { steadyGlow: 1, guardPlus: 4 }, about: 'Horn panes in a cage of iron. No wind has put it out.' },
  { id: 'gamblersKnuckle', name: 'Gambler’s knuckle', plural: 'Gambler’s knuckles', kind: 'charm', legendary: true, rules: { cardsMore: 1, energy: 1, draw: 1 }, about: 'A knucklebone worn smooth by a thumb. It always lands.' },
  { id: 'knottedCord', name: 'Knotted cord', kind: 'charm', legendary: true, rules: { keepMore: 1, blockPlus: 1 }, about: 'A cord of seven knots, for keeping count of what matters.' },
  { id: 'emberblade', name: 'Emberblade', kind: 'weapon', legendary: true, verb: 'Sear', attack: 3, battleCards: { slash: 1, spark: 2, brand: 1 }, skill: { card: 'fell', glow: 3 }, rules: { spellAttack: 3 }, about: 'A warden’s blade that never cooled. It burns what it touches, and armour is no help.' },
];
