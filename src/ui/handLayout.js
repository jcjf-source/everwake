/**
 * Where the cards of a hand sit, as numbers only (ui/battleHand.js moves
 * the cards; nothing here touches the page).
 *
 * The hand is held in a fan along the bottom edge of the battle scene: the
 * cards overlap, each turned a little further than the one before, and the
 * outer ones sit lower, as cards do in a hand. Coordinates are CSS px in
 * the scene, a card's place being its centre.
 */

/** A card's height over its width. */
export const CARD_RATIO = 1.4;
/** How much of a resting card's height shows above the bottom edge: all of it, so its foot line can be read. */
export const HAND_SHOWS = 1;
/**
 * A scene this short or shorter (CSS px: a phone on its side) shows less of a resting card, HAND_SHORT of
 * its height: the figures' plates need the room over the hand, and a card looked at still rises whole.
 */
export const SHORT_SCENE = 500;
export const HAND_SHORT = 0.72;
/** How much of a resting card's height shows in a scene `height` tall. */
export const handShows = (height) => (height <= SHORT_SCENE ? HAND_SHORT : HAND_SHOWS);
/**
 * The gap under the middle card, as a share of a card's width: the outer cards sit lower and are turned,
 * and this keeps their foot line above the bottom edge too.
 */
export const HAND_FOOT = 0.16;
/** The widest the whole fan turns (degrees), and how much each card adds. */
const FAN_MAX = 30;
const FAN_STEP = 6;
/** How much lower each card from the middle sits (card widths, by the square of how far out it is), and the most the outermost may: a large hand would hang over the buttons below it. */
const FAN_DROP = 0.03;
const DROP_MAX = 0.1;

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** How wide a card is in a scene `width` × `height` (CSS px): large, but five still fit a phone. */
export const cardWidth = (width, height, heightShare = 0.28) => Math.round(clamp(Math.min(width * 0.31, height * heightShare), 96, 236));

/**
 * An upright phone has a whole row of its own for the fan. Keep the cards large
 * enough to take by the corner, but tuck their feet below the screen when the
 * weapon, pouch and turn buttons need the space. Leave at least two fifths of
 * the scene to the fight (the limit used by battlePanel's coverOf), if possible.
 * All heights are measured above the phone's bottom safe area.
 */
export function phoneFan(width, height, controlsHeight) {
  const cw = cardWidth(width, height, 0.235);
  const full = cw * (CARD_RATIO + HAND_FOOT);
  const room = height * 0.6 - controlsHeight - 6;
  const visible = Math.round(Math.min(full, height / 3, Math.max(cw * 0.94, room)));
  // At the widest turn (15°), the corner sticks out 0.164 card widths.
  return { width: cw, visible, inset: 4 + cw * 0.165, tucked: visible < cw * 1.3 };
}

/** How large a card is shown when it is looked at (hovered or pressed): at least readable. */
export const peekScale = (cw) => clamp(166 / cw, 1.15, 1.6); // a phone's 10.5px rules text reads at 14.4px

/**
 * The resting places of `n` cards: `[{ x, y, r }]` (`r`: degrees turned).
 * @param {number} n
 * @param {{ centreX: number, baseY: number, cardWidth: number, room: number }} at
 *   `baseY`: the middle card's centre; `room`: the width the hand may take.
 */
export function handSlots(n, { centreX, baseY, cardWidth: cw, room }) {
  const step = n > 1 ? Math.min(cw * 0.8, (Math.max(room, cw) - cw) / (n - 1)) : 0;
  const total = Math.min(FAN_STEP * (n - 1), FAN_MAX);
  const out = [];
  const far = (n - 1) / 2;
  const drop = Math.min(FAN_DROP, DROP_MAX / Math.max(1, far * far)) * cw;
  for (let i = 0; i < n; i++) {
    const t = i - far;
    out.push({ x: centreX + t * step, y: baseY + t * t * drop, r: n > 1 ? (i / (n - 1) - 0.5) * total : 0 });
  }
  return out;
}

/**
 * How long a finger may rest on a card and still have played it on letting go (ms). Held longer, it was only looked
 * at: the card comes up large under the thumb as soon as it is pressed, so a long press reads it without playing it.
 */
export const LOOK_MS = 400;

/**
 * What a press on a card that was let go without being dragged was: `'tap'` (play it) or `'look'` (a finger held on
 * it for LOOK_MS or more). A mouse always taps: it looks by hovering.
 * @param {number} heldMs
 * @param {string} pointerType
 */
export const pressKind = (heldMs, pointerType) => (pointerType !== 'mouse' && heldMs >= LOOK_MS ? 'look' : 'tap');

/**
 * Whether the hand at `slots` lies so close that each card shows less than seven tenths of itself (a fan at its
 * widest shows eight): its name is then set to the left, where the strip is (css/battle.css `.battle-hand[data-tight]`).
 */
export const isTight = (slots, cw) => slots.length > 1 && slots[1].x - slots[0].x < cw * 0.7;

/**
 * The topmost card at x, or -1. With a y coordinate, hit the actual turned
 * face. Otherwise the whole column counts for hover. Testing the resting
 * position keeps a card that lifts under the pointer from flickering.
 */
export function slotAt(slots, cw, x, y) {
  for (let i = slots.length - 1; i >= 0; i--) {
    const slot = slots[i];
    if (y === undefined) {
      if (Math.abs(x - slot.x) <= cw / 2) return i;
      continue;
    }
    // Undo the turn around the centre. At the ends of a small fan, the corner
    // of one card can sit over a neighbour's unturned hit area.
    const a = slot.r * Math.PI / 180;
    const dx = x - slot.x;
    const dy = y - slot.y;
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    if (Math.abs(dx * cos + dy * sin) <= cw / 2 && Math.abs(dy * cos - dx * sin) <= cw * CARD_RATIO / 2) return i;
  }
  return -1;
}

/**
 * One step of a damped spring: `[value, velocity]` after `dt` seconds.
 * A stiffness of 230 with a damping of 24 settles in about a third of a
 * second with a slight overshoot.
 */
export function spring(value, velocity, target, stiffness, damping, dt) {
  const v = velocity + (stiffness * (target - value) - damping * velocity) * dt;
  return [value + v * dt, v];
}

/**
 * Which cards of the hand on the table stay when the battle's hand becomes
 * `next`: how many, counted from the front. `was` and `next` are lists of
 * card keys; `stays` says which of `was` are expected to stay. If the cards
 * expected to stay are not how `next` begins, nothing is kept (the hand is
 * dealt afresh).
 */
export function keptCount(was, stays, next) {
  const kept = was.filter((_, i) => stays[i]);
  if (kept.length > next.length || kept.some((k, i) => k !== next[i])) return 0;
  return kept.length;
}
