/**
 * Off-hand pieces: a card or two, and a little besides.
 * Data only: the fields are described in data/items.js, which joins these lists, freezes and checks them.
 */
export const OFFHANDS = [
  // Off-hand pieces: a card or two, and a little besides.
  { id: 'buckler', name: 'Buckler', kind: 'offhand', defense: 1, battleCards: { bash: 1, brace: 1 }, rules: { guardPlus: 2 }, about: 'A small round shield, good for a shove.' },
  { id: 'parryingDagger', name: 'Parrying dagger', plural: 'Parrying daggers', kind: 'offhand', attack: 1, battleCards: { stab: 2 }, about: 'Long in the guard, short in the blade.' },
  { id: 'torch', name: 'Torch', plural: 'Torches', kind: 'offhand', attack: 1, battleCards: { brand: 2 }, about: 'Pitch and rag. Beasts mind it, and so does everything else that hears it.' },
  { id: 'emberStone', name: 'Ember stone', plural: 'Ember stones', kind: 'offhand', battleCards: { spark: 1 }, rules: { startFocus: 1 }, about: 'A palm stone that holds a coal’s warmth. Spells come easier with it in hand.' },
  { id: 'kiteShield', name: 'Kite shield', plural: 'Kite shields', kind: 'offhand', defense: 2, battleCards: { holdFast: 1, bash: 1 }, about: 'Long and heavy, painted once. It covers you from chin to knee.' },
  { id: 'weightedNet', name: 'Weighted net', plural: 'Weighted nets', kind: 'offhand', battleCards: { probe: 1 }, rules: { exposePlus: 1 }, about: 'Knotted cord with lead in the hem. What it tangles can’t guard itself.' },
  { id: 'smokePot', name: 'Smoke pot', plural: 'Smoke pots', kind: 'offhand', battleCards: { dodge: 2 }, about: 'A clay pot of damp straw and resin, smouldering. Hard to hit what you can’t see.' },
  { id: 'bookOfMarks', name: 'Book of marks', plural: 'Books of marks', kind: 'offhand', battleCards: { veil: 1, attune: 1 }, about: 'A warden’s hand-copied primer, the pages soft with use.' },
];
