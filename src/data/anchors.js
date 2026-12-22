/** Two regional chains hold each of the three anchors. Always derive the
 * bindings from the campaign, including when resuming an earlier tide. */
export const ANCHOR_NAMES = ['Salt', 'Storm', 'Bone'];
// Positions on the overworld, in hex radii. The widest iron bands and
// all six cables stay inside the permanently unsailable part of the eye.
export const PILLARS = [
  {x:-12.2, z:9.6, height:16.3},
  {x:1.7, z:-12.4, height:20.7},
  {x:12.3, z:6.4, height:15.1},
];

export function chainsHeld(chains, anchor) {
  return Math.min(2, Math.max(0, 2 * (anchor + 1) - chains));
}

// Score marks in units of the obelisk radius, with the crown towards +y.
export const ANCHOR_RUNES = [
  [[0,-.39,0,.4],[0,.4,.17,.26],[0,.13,-.13,.24]],
  [[-.1,-.43,-.1,.4],[-.1,.4,.15,.28],[-.1,.14,.09,.05]],
  [[-.11,-.38,.06,.16],[.06,.16,-.14,.38],[.06,.16,.16,.28]],
];
