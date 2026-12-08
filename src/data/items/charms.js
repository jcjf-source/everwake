/**
 * Charms: no cards, one small passive.
 * Data only: the fields are described in data/items.js, which joins these lists, freezes and checks them.
 */
export const CHARMS = [
  // Charms: no cards, one small passive.
  { id: 'haresFoot', name: 'Hare’s foot', plural: 'Hare’s feet', kind: 'charm', rules: { firstQuick: 1 }, about: 'For a quick start.' },
  { id: 'bronzeToken', name: 'Bronze token', plural: 'Bronze tokens', kind: 'charm', rules: { startWard: 3 }, about: 'A bronze disc on a cord, warm to the touch.' },
  { id: 'ironRing', name: 'Iron ring', plural: 'Iron rings', kind: 'charm', rules: { blockPlus: 1 }, about: 'Heavy on the hand, steady in the guard.' },
  { id: 'boneTalisman', name: 'Bone talisman', plural: 'Bone talismans', kind: 'charm', rules: { thorns: 2 }, about: 'Wolf teeth on a thong. What bites you is bitten.' },
  { id: 'redThread', name: 'Red thread', plural: 'Red threads', kind: 'charm', rules: { bleedPlus: 1 }, about: 'Tied round the wrist. A hunter’s luck: what is cut keeps bleeding.' },
  { id: 'cinderLocket', name: 'Cinder locket', plural: 'Cinder lockets', kind: 'charm', rules: { burnPlus: 1 }, about: 'A tin locket with a live coal in it that never goes out.' },
  { id: 'watchersBead', name: 'Watcher’s bead', plural: 'Watcher’s beads', kind: 'charm', rules: { exposePlus: 1 }, about: 'A glass bead with an eye painted in it. It sees where the guard is thin.' },
  { id: 'mothWing', name: 'Moth wing', plural: 'Moth wings', kind: 'charm', rules: { spellHush: 1 }, about: 'A grey wing pressed in horn. Spells cast near it fall softer.' },
];
