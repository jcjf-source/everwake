/**
 * Being inside a cave: the state of it and how it is saved.
 *
 * **A prototype** (docs/INTERIORS_IDEAS.md). No action enters a cave and
 * no screen shows one: the functions here are called only by the save
 * fuzzer (tools/sim/fuzz.mjs `interiors`) and by tests, to settle what the
 * save holds before anything is built on it. What it leaves out is listed
 * at the foot of this comment.
 *
 * `game.interior` is null on the map, or while inside:
 *
 *   { at, position, memory }
 *
 *  - `at`: the cave's hex on the world map;
 *  - `position`: where the wanderer stands inside, a hex of the cave's own
 *    map (world/interiorGen.js), about its own (0, 0);
 *  - `memory`: map memory of the inside (world/mapMemory.js), of the
 *    cave's radius: what has been seen and walked there.
 *
 * **`player.position` does not change.** The wanderer stays where they
 * entered from on the world map: on the cave's hex or beside it. Every
 * rule that reads the world (the save's own check of where the player
 * stands, tiers, the tally, where remains are left) holds as it did.
 *
 * The cave's layout is not saved: it is made again from the world's seed
 * and the site (`interiorLayout`), and the save notes the layout's version.
 * Which chambers have been entered is not stored either: a chamber is
 * entered when any hex of it is walked (`chambersEntered`).
 *
 * Saved as `{ version, at: [q, r], position: [q, r], memory }`, only while
 * inside: a save made on the map has no `interior` part, so it is the save
 * it always was and the save format's version has not changed.
 *
 * Left for the real thing: turns (a step here takes no time and nothing
 * reacts), scenes in the chambers, fights, a battle or a scene under way
 * inside (refused here), and clearing the state when an expedition ends.
 *
 * Simulation only (no DOM).
 */
import { caveInterior, CAVE_ROOMS, INTERIOR_LAYOUT_VERSION } from '../world/interiorGen.js';
import { createMapMemory, restoreMapMemory } from '../world/mapMemory.js';
import { hexDistance, hexEquals } from '../world/hex.js';
import { INTERACT_REACH } from './pois.js';
import { roomsOf } from './sites.js';

/** How far the wanderer sees inside, in hexes. */
export const INTERIOR_SIGHT = 3;

const copy = (h) => ({ q: h.q, r: h.r });
const isPlain = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const isPair = (p) => Array.isArray(p) && p.length === 2 && p.every(Number.isSafeInteger);

/** Layouts made so far, by world: a layout is fixed by the seed and the site, so it is made once. */
const layouts = new WeakMap();

/** The site at `at` if it is one with an inside (a cave, of a depth a cave is laid out for), else null. */
function caveAt(game, at) {
  const poi = at && game.world.poiAt(at);
  if (!poi || poi.type !== 'cave') return null;
  const rooms = roomsOf(game, poi);
  return rooms >= CAVE_ROOMS.min && rooms <= CAVE_ROOMS.max ? poi : null;
}

/** The layout of the cave at `at` (world/interiorGen.js), or null if no cave with an inside is there. */
export function interiorLayout(game, at) {
  const poi = caveAt(game, at);
  if (!poi) return null;
  let made = layouts.get(game.world);
  if (!made) layouts.set(game.world, (made = new Map()));
  const key = `${poi.q},${poi.r}`;
  if (!made.has(key)) made.set(key, caveInterior(game.world.seedNumber, poi, roomsOf(game, poi)));
  return made.get(key);
}

/**
 * May the wanderer go into the cave at `at`? From its hex or beside it, on
 * an expedition, with nothing else under way.
 * @returns {{ ok: true } | { ok: false, reason: string }}
 */
export function checkEnter(game, at) {
  if (game.expedition?.status !== 'active') return { ok: false, reason: 'noExpedition' };
  if (game.interior) return { ok: false, reason: 'alreadyInside' };
  if (game.battle || game.scene) return { ok: false, reason: 'busy' };
  if (!caveAt(game, at)) return { ok: false, reason: 'noInterior' };
  if (hexDistance(game.player.position, at) > INTERACT_REACH) return { ok: false, reason: 'tooFar' };
  return { ok: true };
}

/** Go in: the wanderer stands on the cave's mouth and sees from there. */
export function enterInterior(game, at) {
  const v = checkEnter(game, at);
  if (!v.ok) return v;
  const layout = interiorLayout(game, at);
  const memory = createMapMemory(layout.radius);
  memory.observe(layout.mouth, INTERIOR_SIGHT);
  memory.markWalked(layout.mouth);
  game.interior = { at: copy(at), position: copy(layout.mouth), memory };
  return { ok: true };
}

/**
 * Step to `to`, a hex of floor beside where the wanderer stands.
 * @returns {{ ok: true, chamber: number, first: boolean } | { ok: false, reason: string }}
 *   `chamber`: the chamber stepped into (its index), or -1; `first`: whether that chamber had not been entered before
 */
export function interiorStep(game, to) {
  const inside = game.interior;
  if (!inside) return { ok: false, reason: 'notInside' };
  const layout = interiorLayout(game, inside.at);
  if (!to || hexDistance(inside.position, to) !== 1) return { ok: false, reason: 'notAdjacent' };
  if (!layout.isWalkable(to)) return { ok: false, reason: 'blocked' };
  const chamber = layout.chamberAt(to);
  const first = chamber >= 0 && !chambersEntered(game).includes(chamber);
  inside.position = copy(to);
  inside.memory.observe(to, INTERIOR_SIGHT);
  inside.memory.markWalked(to);
  return { ok: true, chamber, first };
}

/** Go out, from the mouth: the way out is walked, not chosen from anywhere. */
export function leaveInterior(game) {
  const inside = game.interior;
  if (!inside) return { ok: false, reason: 'notInside' };
  if (!hexEquals(inside.position, interiorLayout(game, inside.at).mouth)) return { ok: false, reason: 'notAtMouth' };
  game.interior = null;
  return { ok: true };
}

/** The chambers entered so far (their indices, in order): those with a walked hex. Empty on the map. */
export function chambersEntered(game) {
  const inside = game.interior;
  if (!inside) return [];
  return interiorLayout(game, inside.at).chambers.filter((c) => c.hexes.some(inside.memory.isWalked)).map((c) => c.index);
}

/** The save form of `game.interior` (see the header), or undefined on the map: the save then has no such part. */
export function serializeInterior(interior) {
  if (!interior) return undefined;
  return {
    version: INTERIOR_LAYOUT_VERSION,
    at: [interior.at.q, interior.at.r],
    position: [interior.position.q, interior.position.r],
    memory: interior.memory.serialize(),
  };
}

/**
 * Rebuild `game.interior` from its save form, for a `game` otherwise
 * restored (its world, player, battle and scene). Never half-applies:
 * `game` is not changed.
 * @returns {{ ok: true, interior: object | null } | { ok: false, error: string }}
 */
export function restoreInterior(saved, game) {
  if (saved === undefined) return { ok: true, interior: null };
  const fail = (error) => ({ ok: false, error });
  if (!isPlain(saved)) return fail('the cave the wanderer is in is malformed');
  if (saved.version !== INTERIOR_LAYOUT_VERSION) return fail('the save was made inside a cave that is laid out differently now');
  if (!isPair(saved.at) || !isPair(saved.position)) return fail('the cave the wanderer is in is malformed');
  const at = { q: saved.at[0], r: saved.at[1] };
  const layout = interiorLayout(game, at);
  if (!layout) return fail('the wanderer is inside a cave that is not there');
  if (game.expedition?.status !== 'active') return fail('the wanderer is inside a cave between expeditions');
  // (A prototype: nothing else is under way inside.)
  if (game.battle || game.scene) return fail('a battle or a scene is under way inside a cave');
  if (hexDistance(game.player.position, at) > INTERACT_REACH) return fail('the wanderer is inside a cave out of reach');
  const position = { q: saved.position[0], r: saved.position[1] };
  if (!layout.isWalkable(position)) return fail('the wanderer stands in the rock');
  const memory = restoreMapMemory(saved.memory, layout.radius);
  if (!memory.ok) return fail(`inside the cave: ${memory.error}`);
  // The mouth and where the wanderer stands have been walked; nothing is walked but floor; nothing is sighted from afar.
  const m = memory.memory;
  if (!m.isWalked(layout.mouth) || !m.isWalked(position)) return fail('the wanderer has not walked to where they stand in the cave');
  if (m.walkedHexes().some((h) => !layout.isWalkable(h))) return fail('rock has been walked in the cave');
  if (m.sightedHexes().length) return fail('nothing is sighted from afar in a cave');
  m.showSight(position, INTERIOR_SIGHT);
  return { ok: true, interior: { at, position, memory: m } };
}
