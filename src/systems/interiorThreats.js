/**
 * Eyes in the dark (docs/INTERIORS_IDEAS.md ideas 70 and 87): which of the
 * chambers of the cave or ruin the wanderer is in show a pair of eyes from
 * beyond the light (render/interiorEyes.js draws them).
 *
 * A ruin uses the fixed scene of each room and only shows eyes for fights.
 * In a cave, the eyes show only where something is really there. A
 * chamber not yet opened holds what it would hold if it were walked into
 * next (systems/interior.js: the first chamber opened holds the site's own
 * scene, whichever it is; each later one the room drawn for it, after the
 * rooms already seen), and that scene has eyes when:
 *  - some way through it comes to a fight (systems/events.js prizeOf), or
 *  - its tell is the beast's (bones, tracks: systems/interior.js tellOfEvent).
 * So which chamber has eyes can change as others are opened, as what each
 * would hold does. Before any is opened the site's own scene is one thing,
 * waiting in whichever chamber is walked into first: it shows as one pair of
 * eyes, in the chamber with eyes nearest the wanderer (the lowest index of
 * those as near), so it seems to move to meet them as they walk.
 *
 * And they are seen only from the dark: a chamber shows them while none of
 * its hexes is in the wanderer's light now, and it lies within EYES_REACH
 * of floor the wanderer knows (seen or walked). Once the light reaches it,
 * the eyes are gone and the chamber is seen as it is.
 *
 * Simulation only (no DOM): reads the game, changes nothing.
 */
import { insideLayout, tellOfEvent } from './interior.js';
import { siteEventOf, chamberRoom } from './sites.js';
import { prizeOf } from './events.js';
import { EVENTS } from '../data/events.js';
import { hexDistance } from '../world/hex.js';

/** How far, in hexes, from floor the wanderer knows a chamber in the dark may be and still show its eyes. */
export const EYES_REACH = 3;
/** The wanderer this close to a chamber's eyes (in hexes) and they narrow: it knows they are near. */
export const EYES_WARY = 2;

/**
 * What a chamber holding scene `id` threatens, for the eyes: 'fight' (some
 * way through it is a battle), 'beast' (a beast's or the dead's tell, and
 * no fight), or null (nothing there to look back).
 */
export function threatOfScene(id, { heart = false, kind = 'cave' } = {}) {
  const ev = id ? EVENTS.byId[id] : null;
  if (!ev) return null;
  if (prizeOf(ev, EVENTS.byId).fight) return 'fight';
  return kind === 'cave' && tellOfEvent(id, { heart, kind }) === 'bones' ? 'beast' : null;
}

/** The scene chamber `c` of the place the wanderer is in would hold if it were walked into next (see the header), or null. */
function nextSceneOf(game, c, seen) {
  const inside = game.interior;
  if (inside.ruinRooms) return inside.ruinRooms[c.index];
  if (!inside.opened.length) return siteEventOf(game, game.world.poiAt(inside.at));
  return chamberRoom(game, inside.at, seen, { chamber: c.index, heart: c.heart });
}

/**
 * The eyes in the dark of the place the wanderer is in, now (see the
 * header): `[{ chamber, at, heart, threat, distance, wary }]`, `at` the
 * chamber's middle, `distance` from the wanderer to it, `wary` when that is
 * EYES_WARY or less. Empty on the map.
 */
export function eyesInDark(game, { reach = EYES_REACH } = {}) {
  const inside = game.interior;
  const layout = inside ? insideLayout(game) : null;
  if (!layout) return [];
  const memory = inside.memory;
  const known = layout.floor.filter((h) => memory.isKnown(h));
  const seen = inside.opened.map((o) => o.event).filter((id) => id !== null);
  const out = [];
  for (const c of layout.chambers) {
    if (inside.opened.some((o) => o.chamber === c.index)) continue;
    if (!layout.isWalkable(c.at)) continue; // (buried by a fall: systems/collapse.js)
    if (c.hexes.some((h) => memory.isVisible(h))) continue;
    const near = c.hexes.some((h) => known.some((k) => hexDistance(h, k) <= reach));
    if (!near) continue;
    const threat = threatOfScene(nextSceneOf(game, c, seen), { heart: c.heart, kind: layout.kind });
    if (!threat) continue;
    const distance = hexDistance(inside.position, c.at);
    out.push({ chamber: c.index, at: { q: c.at.q, r: c.at.r }, heart: c.heart, threat, distance, wary: distance <= EYES_WARY });
  }
  // The site's own scene is one thing, wherever it waits (see the header).
  if (!inside.ruinRooms && !inside.opened.length && out.length > 1) return [out.reduce((a, b) => (b.distance < a.distance ? b : a))];
  return out;
}
