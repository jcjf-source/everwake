/** Two regional chains hold each of the three anchors. Always derive the
 * bindings from the campaign, including when resuming an earlier tide. */
export const ANCHOR_NAMES = ['Salt', 'Storm', 'Bone'];
export function chainsHeld(chains, anchor) {
  return Math.min(2, Math.max(0, 2 * (anchor + 1) - chains));
}

// Score marks in units of the obelisk radius, with the crown towards +y.
export const ANCHOR_RUNES = [
  [[0,-.39,0,.4],[0,.4,.17,.26],[0,.13,-.13,.24]],
  [[-.1,-.43,-.1,.4],[-.1,.4,.15,.28],[-.1,.14,.09,.05]],
  [[-.11,-.38,.06,.16],[.06,.16,-.14,.38],[.06,.16,.16,.28]],
];
