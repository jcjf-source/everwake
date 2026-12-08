/**
 * Weapons: an attack, a verb for it, the cards they add to the deck and the skill they play from the bar.
 * Data only: the fields are described in data/items.js, which joins these lists, freezes and checks them.
 */
export const WEAPONS = [
  { id: 'huntingKnife', name: 'Hunting knife', plural: 'Hunting knives', kind: 'weapon', verb: 'Cut', attack: 2, battleCards: { slash: 3, lunge: 1 }, skill: { card: 'doubleCut', glow: 2 }, about: 'Plain, sharp, and better than bare hands.' },
  { id: 'shortSword', name: 'Short sword', plural: 'Short swords', kind: 'weapon', verb: 'Swing', attack: 3, battleCards: { slash: 3, lunge: 1 }, skill: { card: 'cleave', glow: 2 }, about: 'Old but sound steel.' },
  { id: 'hatchet', name: 'Hatchet', kind: 'weapon', verb: 'Chop', attack: 2, battleCards: { hack: 3 }, skill: { card: 'fell', glow: 3 }, about: 'A woodsman’s tool. What it opens stays open.' },
  { id: 'spear', name: 'Spear', kind: 'weapon', verb: 'Jab', attack: 2, battleCards: { thrust: 3 }, skill: { card: 'setSpear', glow: 2 }, about: 'Ash and a leaf of iron: it keeps a thing at its length.' },
  { id: 'ashStaff', name: 'Ash staff', plural: 'Ash staves', kind: 'weapon', verb: 'Rap', attack: 1, battleCards: { spark: 3, lunge: 2, attune: 1 }, skill: { card: 'ashbolt', glow: 2 }, about: 'Cut with the wardens’ marks. It is warm where you hold it.' },
  // The later weapons. Physical: the maul, the pitch hook, the quarterstaff and the javelins. Magic (school 'magic' cards):
  // the duelling blade (a spell for its skill), the sickle (a hex on every enemy), the bloodletter (Focus paid for in
  // health) and the warden's rod (the quiet craft: its spells are hushed).
  { id: 'maul', name: 'Maul', kind: 'weapon', verb: 'Crush', attack: 4, battleCards: { bash: 2 }, skill: { card: 'ringBell', glow: 4 }, about: 'Heavy iron on a short haft. What it meets, it rings.' },
  { id: 'pitchHook', name: 'Pitch hook', kind: 'weapon', verb: 'Hook', attack: 2, battleCards: { brand: 1, hack: 2 }, skill: { card: 'douse', glow: 4 }, rules: { attackBurn: 1 }, about: 'An iron hook wrapped in pitch-soaked rag. Lit, it smokes and stinks, and the smell carries.' },
  { id: 'duellingBlade', name: 'Duelling blade', kind: 'weapon', verb: 'Touch', attack: 2, battleCards: { slash: 2, probe: 2 }, skill: { card: 'throughGap', glow: 2 }, rules: { attackEdge: 2 }, about: 'A slender blade with a warden’s mark on the ricasso. It finds the gap, and something follows it in.' },
  { id: 'quarterstaff', name: 'Quarterstaff', plural: 'Quarterstaves', kind: 'weapon', verb: 'Thump', attack: 2, battleCards: { lunge: 3, bash: 1 }, skill: { card: 'turningStaff', glow: 2 }, rules: { glowStart: 1 }, about: 'Six feet of seasoned ash, shod with iron at both ends. It turns a blow as well as it gives one.' },
  { id: 'sickle', name: 'Sickle', kind: 'weapon', verb: 'Reap', attack: 2, battleCards: { hack: 2, slash: 1 }, skill: { card: 'harvest', glow: 3 }, about: 'A crescent of black iron, cut with marks that are not the wardens’. What it reaps keeps bleeding.' },
  { id: 'bloodletter', name: 'Bloodletter', kind: 'weapon', verb: 'Nick', attack: 2, battleCards: { stab: 2, letBlood: 1 }, skill: { card: 'drinkDeep', glow: 4 }, about: 'A narrow knife with a groove down the blade. Its wardens paid for their craft in their own blood.' },
  { id: 'wardensRod', name: 'Warden’s rod', plural: 'Warden’s rods', kind: 'weapon', verb: 'Tap', attack: 1, battleCards: { veil: 2, stillingSign: 1, attune: 1 }, skill: { card: 'stillWord', glow: 3 }, rules: { spellHush: 1 }, about: 'A short rod of pale wood bound in silver wire. Its marks are for keeping quiet, not for making noise.' },
  { id: 'javelins', name: 'Javelins', plural: 'Javelins', kind: 'weapon', verb: 'Throw', attack: 2, battleCards: { stab: 3 }, skill: { card: 'volley', glow: 2 }, rules: { attackReach: 1 }, about: 'A sheaf of short ash shafts with iron heads. Thrown, they reach what a blade can’t.' },
];
