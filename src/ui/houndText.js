/**
 * The Hound, in words (systems/hound.js): what its coming says over the map
 * (ui/houndBeat.js), and the sign of being hunted that stays in the Wake
 * bar for as long as it lives (ui/houndBeat.js createHuntedSign). The first-time hint is
 * with the others (ui/hintText.js HINTS.hound); the readout's lines are in
 * ui/expeditionText.js. Pure; unit tested.
 */
import { hexDistance } from '../world/hex.js';
import { bearingOf } from './bearings.js';

/** Within this many hexes the sign pulses: the Hound is about to be on you. */
export const HUNTED_CLOSE = 3;

const hexes = (n) => `${n} ${n === 1 ? 'hex' : 'hexes'}`;

/**
 * What the Hound's coming says: `{ kicker, title, line, where, button }`.
 * @param {{ at: { q: number, r: number }, distance?: number, heart?: boolean }} e the `houndCame` event
 * @param {{ q: number, r: number } | null} [from] where the wanderer stands (the bearing is told from there)
 */
export function houndArrival(e, from = null) {
  const d = e.distance ?? (from ? hexDistance(from, e.at) : 0);
  const way = from ? bearingOf(from, e.at) : null;
  return {
    kicker: e.heart ? 'The Heart has called something' : 'The Wake has called something',
    title: 'Something is hunting you',
    line: 'A Hound has your scent. It will not stop.',
    where: d > 0 ? `${hexes(d)} off${way ? `, to the ${way}` : ''}` : '',
    button: 'Go on',
  };
}

/**
 * The sign of being hunted, or null when nothing hunts you.
 * @param {{ hound?: { q: number, r: number } | null, player: { q: number, r: number }, ward?: boolean, inside?: boolean }} s
 *   `hound`: where the living Hound is (null: none, or slain); `ward`: the wanderer stands on sanctuary
 *   ground, where it can't follow; `inside`: the wanderer is in a cave or a ruin, and it waits at the mouth.
 * @returns {{ text: string, full: string, distance: number, close: boolean, waiting: boolean } | null}
 *   `text`: the line (short enough for a phone); `full`: the same with what to do about it, for its title.
 */
export function huntedSign({ hound = null, player, ward = false, inside = false }) {
  if (!hound) return null;
  const distance = hexDistance(player, hound);
  const way = bearingOf(player, hound);
  const outs = 'It never gives up: get home to the sanctuary, or fight it';
  if (inside) return { text: 'Hunted · the Hound waits outside', full: `The Hound waits outside for you. ${outs}`, distance, close: false, waiting: true };
  if (ward) {
    return {
      text: 'The Hound waits beyond sanctuary ground',
      full: `The Hound can’t follow you onto sanctuary ground. It waits ${hexes(distance)} off${way ? `, to the ${way}` : ''}. ${outs}`,
      distance, close: false, waiting: true,
    };
  }
  const close = distance <= HUNTED_CLOSE;
  const text = distance <= 1 ? 'Hunted · the Hound is on you' : `Hunted · the Hound, ${hexes(distance)} ${way}`;
  return { text, full: `A Hound is hunting you, ${hexes(distance)} off${way ? ` to the ${way}` : ''}. ${outs}`, distance, close, waiting: false };
}

/**
 * Where to draw the mark that shows which way the Hound is: on it when it is in view (`inside`), else at the
 * edge of the view on the line from the middle to it, with the `angle` (degrees, clockwise from up) to point.
 * @param {{ x: number, y: number }} at the Hound on the screen
 * @param {{ left: number, top: number, right: number, bottom: number }} box the part of the screen the map shows in
 * @param {number} [pad] how far inside the box's edge an edge mark is kept
 */
export function houndMark(at, box, pad = 28) {
  const inside = at.x >= box.left && at.x <= box.right && at.y >= box.top && at.y <= box.bottom;
  if (inside) return { x: at.x, y: at.y, inside: true, angle: 0 };
  const cx = (box.left + box.right) / 2;
  const cy = (box.top + box.bottom) / 2;
  const dx = at.x - cx;
  const dy = at.y - cy;
  const hw = Math.max(1, (box.right - box.left) / 2 - pad);
  const hh = Math.max(1, (box.bottom - box.top) / 2 - pad);
  const k = Math.min(dx === 0 ? Infinity : hw / Math.abs(dx), dy === 0 ? Infinity : hh / Math.abs(dy));
  return { x: cx + dx * k, y: cy + dy * k, inside: false, angle: Math.round((Math.atan2(dx, -dy) * 180) / Math.PI) };
}
