import { works, lampLit } from '../../data/harbourLevels.js';
import { wandererColours } from '../wandererLook.js';
import { buildings, states, sites, eye, tilt, width, height, lensHeight, offset } from './plan.js';

/** What the shipyard has done to her that can be seen, and nothing else: a new key means another hull or other fittings. */
function hullOf(ship) {
  const { hullId = 0, ranks = {}, slots = [], refits = {}, banner = null, prow = null, carvings = {} } = ship ?? {};
  const seen = { hullId, ranks: { ...ranks }, slots: [...slots], refits: { ...refits }, banner, prow, carvings: { ...carvings } };
  return { id: hullId, key: JSON.stringify(seen), ship: seen };
}

/**
 * What to draw of Lantern Isle: a small snapshot of the ship's save, of which nothing is kept.
 * `look` is the place the camera stands before (null: the whole island) and `open` the place whose panel is open.
 * `cloak` and `lantern` are the wanderer's colours as [r, g, b] (left out: as chosen, wandererLook.js).
 * `gear` lists what they have by them: 'staff', 'blade', 'armor', 'shield', 'case', 'charm' (`wornGear`), and `mail`
 * says the armour is of metal.
 */
export function isleVisit(ship, { open = null, look = null, arriving = false, cloak, lantern, gear = [], mail = false } = {}) {
  const colours = wandererColours();
  return {
    levels: Object.fromEntries(buildings.map((id) => [id, works(ship, id)])),
    lamp: lampLit(ship),
    lanterns: !!ship?.finished || (ship?.season ?? 0) > 0,
    hull: hullOf(ship),
    open: Object.hasOwn(sites, open ?? '') ? open : null,
    look: Object.hasOwn(sites, look ?? '') ? look : null,
    arriving: !!arriving,
    cloak: cloak ?? colours.cloak, lantern: lantern ?? colours.lantern,
    gear: new Set(gear), mail: !!mail,
    // One sky: the painting is the eclipse, as it is over all the Reach.
    sky: { name: 'eclipse', light: [1.092, 1.031, 1.016], rim: [1.098, .869, .81], mist: [.32, .45, .51], wake: .138 },
  };
}

/** `gear` and `mail` for `isleVisit` from what is worn (`[{ slot, def }]`, as the Cairn's visit has it). */
export function wornGear(worn = []) {
  const base = (slot) => {
    const def = worn.find((w) => w.slot === slot)?.def;
    return def?.base ?? def?.id ?? '';
  };
  const weapon = base('weapon'), offhand = base('offhand'), armour = base('armor');
  const gear = [];
  if (weapon) gear.push(/staff|rod|spear|hook|javelin|maul/i.test(weapon) ? 'staff' : 'blade');
  if (armour) gear.push('armor');
  if (offhand) gear.push(['buckler', 'kiteShield'].includes(offhand) ? 'shield' : 'case');
  if (base('charm')) gear.push('charm');
  return { gear, mail: /ringMail|scaleCoat/i.test(armour) };
}

/** Whether a mesh of the model stands on the island now. */
export function standing(mesh, visit) {
  const [kind, id] = mesh.split(':');
  if (states.includes(kind)) return states[visit.levels[id]] === kind;
  if (kind === 'lamp') return visit.lamp;
  if (kind === 'gear') return visit.gear.has(id);
  // (Nobody lives here: the study's Nell is never shown, should a model still have her.)
  return kind !== 'look' || id === 'cloak';
}

/** Where a tap on a mesh leads: `{ station }`, or null for rock, water and what isn't there. */
export function destination(mesh, visit) {
  if (!mesh || !standing(mesh, visit)) return null;
  const [kind, id] = mesh.split(':');
  if (kind === 'boat') return { station: 'boat' };
  if (kind === 'lamp') return { station: 'beacon' };
  if (states.includes(kind)) return { station: id };
  return ['hearth', 'wanderer', 'look', 'gear'].includes(kind) ? { station: 'fire' } : null;
}

/** The view of `visit.look`: what is in the middle, the least width and height to show (metres), yaw and tilt (radians). */
export function framing(visit) {
  const site = sites[visit.look];
  // (The great lamp's crown stands half a metre over the old roof.)
  if (!site) return { centre: [eye[0], eye[1] + (visit.lamp ? .3 : 0), eye[2]], width, height: height + (visit.lamp ? .6 : 0), yaw: 0, pitch: tilt };
  const [yaw, pitch] = site.view;
  return { centre: offset(site, ...site.look), width: site.span, height: site.tall, yaw, pitch };
}

/** Where the camera stands as the ship comes in, before it settles on `view` (one from `fit`). */
export function landfall(view) {
  const [x, y, z] = view.centre;
  return { centre: [x - 1.7, y - .55, z + 1.6], zoom: view.zoom * 1.2, yaw: view.yaw - .3, pitch: Math.max(.16, view.pitch - .17) };
}

/** A view that shows all of `frame` in the free part of a canvas: `box` is `{ w, h, top, right, bottom, left }` in CSS pixels.
 * `zoom` counts from ten metres across the free part's width. */
export function fit(frame, box) {
  const w = Math.max(1, box.w - box.left - box.right), h = Math.max(1, box.h - box.top - box.bottom);
  const span = Math.max(frame.width, frame.height * w / h);
  return { centre: frame.centre, zoom: 10 / span, yaw: frame.yaw, pitch: frame.pitch };
}

/** The painting (assets/harbour/horizon.webp): its shape, and where the black sun and the sea's edge are in it. */
export const painting = Object.freeze({ ratio: 1672 / 941, sun: .119, line: .333 });

/**
 * The painting's place behind a canvas of `w` by `h`: always over all of it, its sun kept in sight, moving a little as
 * the camera turns and climbs. `sun` and `line` are where the sun and the sea's edge then are, as shares of the canvas.
 */
export function backdrop({ yaw, pitch }, { w, h }) {
  const wide = Math.max(w * 1.12, h * 1.1 * painting.ratio), tall = wide / painting.ratio;
  // A quarter of a turn moves it by its whole margin. The sun stays on the left of the picture.
  const left = Math.max(w - wide, Math.min(0, -.05 * w + yaw * .055 * w));
  const top = Math.max(h - tall, Math.min(0, -.05 * h + (tilt - pitch) * .24 * h));
  return { left, top, width: wide, height: tall, sun: (left + painting.sun * wide) / w, line: (top + painting.line * tall) / h };
}

/**
 * What to celebrate between two visits: a building's next step or the great lamp, gained while its place is open.
 * Never the first look at a save, another panel, or an order that was refused.
 */
export function celebration(previous, next) {
  const id = next.open;
  if (!previous || previous.open !== id || !buildings.includes(id)) return null;
  if (next.levels[id] > previous.levels[id]) return { station: id, kind: 'level', level: next.levels[id], at: sites[id].at };
  if (id === 'beacon' && next.lamp && !previous.lamp) return { station: id, kind: 'lamp', at: offset(sites.beacon, 0, lensHeight, 0) };
  return null;
}
