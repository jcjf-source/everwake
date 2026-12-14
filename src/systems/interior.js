/**
 * Being inside a cave or a ruin (docs/INTERIORS_IDEAS.md, stages 1 and 2):
 * going in, walking its floor, the chambers opening their scenes, coming
 * out, and the save. What is said of a cave below holds for a ruin too,
 * but for its layout (world/interiorGen.js `ruinInterior`: built, and shaped
 * by the walls that stand round the site) and how far is seen in it
 * (RUIN_SIGHT). A ruin with a keeper or any other guard is gone into once
 * the guard is down, as it was searched before.
 *
 * `game.interior` is null on the map, or while inside:
 *
 *   { at, position, memory, opened }
 *
 *  - `at`: the cave's hex on the world map;
 *  - `position`: where the wanderer stands inside, a hex of the cave's own
 *    map (world/interiorGen.js), about its own (0, 0);
 *  - `memory`: map memory of the inside (world/mapMemory.js), of the
 *    cave's radius: what has been seen and walked there;
 *  - `opened`: the chambers opened so far, in the order they were:
 *    `{ chamber, event }` (`chamber` its index in the layout, `event` the
 *    scene it held, or null: a bare chamber, or one a shut door closed).
 *
 * **`player.position` does not change.** The wanderer stays where they
 * entered from on the world map: on the cave's hex or beside it. Every
 * rule that reads the world (the save's own check of where the player
 * stands, scene reach, tiers, the tally, where remains are left on a fall)
 * holds as it did.
 *
 * **Going in** is using the cave (systems/pois.js interactWith, the
 * `interact` action: a turn, the Wake a site adds; a guard is fought
 * first, as at any held site). Nothing of the site is spent by it.
 *
 * **Inside**, the turn pipeline takes only what can be done there
 * (core/actions.js: `interior` actions; `inside` otherwise): a step
 * (`interiorMove`: not a turn, no Wake), leaving (`interiorLeave`: from the
 * mouth, not a turn), and the pack. Walking a cave takes no time; a turn
 * spent there (an item used, a wait) passes as anywhere, so the weather turns and a
 * Wakestorm counts down and strikes (the cave shelters from it, as it does
 * from outside); the enemies, the Hound, travel events, anomalies and a
 * lifted Heart's waking ground wait for the wanderer to come out
 * (systems/battleFlow.js createCombatReactions: the reactions marked
 * `inside` are the ones that run).
 *
 * **Chambers.** The cave has one chamber for each of its rooms
 * (systems/sites.js roomsOf). Stepping into a chamber not yet opened opens
 * its scene at once. The first opened holds the site's own event (the one
 * hinted at from outside): it is opened as a site's scene always was
 * (`openScene`), which **spends the site**, and the `interacted` event is
 * told then. Each later one holds a room drawn as it is entered (`chamberRoom`:
 * the heart's from the cave's hearts) and costs DELVE.wake, as taking the
 * way on did. So a cave walked all the way through costs the Wake it cost
 * before, and what was a pick of the way on is now where the wanderer walks.
 * A scene's fight is fought as ever, beside the wanderer on the world map.
 *
 * **Sight is the light** (`sightInside`): the wanderer sees as far as their
 * light reaches, INTERIOR_SIGHT.dark hexes, or INTERIOR_SIGHT.lantern with
 * the Lantern researched (data/research.js), and rock stops it
 * (world/interiorGen.js litFrom): what lies round a corner is dark until it
 * is come to. Darkness is only ever what has not been seen: nothing is
 * hidden in ground that is on the cave's map.
 *
 * **Coming out** is from the mouth. The state is expedition state and
 * nothing of the inside is kept: a cave left with a chamber opened is spent
 * (as a site left part-way always was), and one left untouched can be
 * walked again from the start. A cave come out of with a chamber opened is
 * told as `interiorWalked` (how many of its chambers were gone into), which the
 * journal keeps and the site's state reads back (systems/pois.js). Leaving the cave be (the first scene's
 * "Leave it be") puts the wanderer out of it at once; a defeat, a return
 * and setting out clear it (systems/expedition.js).
 *
 * The cave's layout is not saved: it is made again from the world's seed
 * and the site (`interiorLayout`), and the save notes the layout's version.
 * Saved as `{ version, at: [q, r], position: [q, r], memory, opened: [[chamber, event]] }`,
 * or null on the map.
 *
 * Simulation only (no DOM).
 */
import { caveInterior, ruinInterior, litFrom, CAVE_ROOMS, RUIN_ROOMS, INTERIOR_LAYOUT_VERSION } from '../world/interiorGen.js';
import { createMapMemory, restoreMapMemory } from '../world/mapMemory.js';
import { hexDistance, hexEquals, DIRECTIONS } from '../world/hex.js';
import { INTERACT_REACH } from './pois.js';
import { roomsOf, siteEventOf, openScene, chamberRoom, openRoom } from './sites.js';
import { hasTool } from './tools.js';
import { EVENTS } from '../data/events.js';

/** How far the wanderer sees inside a cave, in hexes: by the light they always carry, and with the Lantern researched. */
export const INTERIOR_SIGHT = Object.freeze({ dark: 2, lantern: 4 });
/** …and inside a ruin, where the day comes in through the broken roof: a hex further without the Lantern. */
export const RUIN_SIGHT = Object.freeze({ dark: 3, lantern: 4 });
const SIGHT = Object.freeze({ cave: INTERIOR_SIGHT, ruin: RUIN_SIGHT });

/** The kind of inside a site of `type` has (data/pois.js): 'cave', 'ruin', or null for a site that is not walked into. */
export const insideKindOf = (type) => (type === 'cave' ? 'cave' : type === 'ruins' ? 'ruin' : null);

/** What kind of place the wanderer is inside ('cave' or 'ruin'), or null on the map. */
export const insideKind = (game) => (game.interior ? insideKindOf(game.world.poiAt(game.interior.at)?.type) : null);

/**
 * How far the wanderer sees inside now (see the header), in a place of
 * `kind` (the one they are in, unless given).
 */
export function sightInside(game, kind = insideKind(game) ?? 'cave') {
  const sight = SIGHT[kind] ?? INTERIOR_SIGHT;
  return hasTool(game, 'lantern') ? sight.lantern : sight.dark;
}

const copy = (h) => ({ q: h.q, r: h.r });
const isPlain = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const isPair = (p) => Array.isArray(p) && p.length === 2 && p.every(Number.isSafeInteger);

/** Layouts made so far, by world: a layout is fixed by the seed and the site, so it is made once. */
const layouts = new WeakMap();

/** The site at `at` if it is one with an inside (a cave or a ruin, of a depth one is laid out for), else null. */
function caveAt(game, at) {
  const poi = at && game.world.poiAt?.(at);
  const kind = poi ? insideKindOf(poi.type) : null;
  if (!kind) return null;
  const rooms = roomsOf(game, poi);
  const fits = kind === 'ruin' ? RUIN_ROOMS : CAVE_ROOMS;
  return rooms >= fits.min && rooms <= fits.max ? poi : null;
}

/** The sides of the ruin `poi` its walls stand over (its `ring`, world/poiPlacement.js), as directions 0 to 5 (DIRECTIONS). */
const wallsOf = (poi) => (poi.ring ?? []).map((h) => DIRECTIONS.findIndex((d) => d.q === h.q - poi.q && d.r === h.r - poi.r)).filter((k) => k >= 0);

/** The layout of the cave or ruin at `at` (world/interiorGen.js), or null if no site with an inside is there. */
export function interiorLayout(game, at) {
  const poi = caveAt(game, at);
  if (!poi) return null;
  let made = layouts.get(game.world);
  if (!made) layouts.set(game.world, (made = new Map()));
  const key = `${poi.q},${poi.r}`;
  if (!made.has(key)) {
    const rooms = roomsOf(game, poi);
    made.set(key, poi.type === 'ruins'
      ? ruinInterior(game.world.seedNumber, poi, rooms, { ring: wallsOf(poi), great: !!poi.great })
      : caveInterior(game.world.seedNumber, poi, rooms));
  }
  return made.get(key);
}

/** The layout of the cave the wanderer is in, or null on the map. */
export const insideLayout = (game) => (game.interior ? interiorLayout(game, game.interior.at) : null);

/**
 * Is the site `poi` walked into when it is used (systems/pois.js)? A cave
 * not yet spent that holds a scene. (One that keeps its find table, a save
 * from before sites had events or a game played without them, is searched
 * from outside as it was.)
 */
export const isWalkedInto = (game, poi) => !!caveAt(game, poi) && game.changes.poiUsesTaken(poi) < poi.uses && !!siteEventOf(game, poi);

/**
 * May the wanderer go into the cave at `at`? From its hex or beside it, on
 * an expedition, with nothing else under way.
 * @returns {{ ok: true } | { ok: false, reason: string }}
 */
export function checkEnter(game, at) {
  if (game.expedition?.status !== 'active') return { ok: false, reason: 'noExpedition' };
  if (game.interior) return { ok: false, reason: 'alreadyInside' };
  if (game.battle || game.scene) return { ok: false, reason: 'busy' };
  const poi = caveAt(game, at);
  if (!poi) return { ok: false, reason: 'noInterior' };
  if (hexDistance(game.player.position, at) > INTERACT_REACH) return { ok: false, reason: 'tooFar' };
  if (!isWalkedInto(game, poi)) return { ok: false, reason: 'spent' };
  return { ok: true };
}

/** Where the cave is, as its events say it. */
const placeOf = (game, at) => { const poi = game.world.poiAt(at); return { at: copy(at), poi: poi.type, name: poi.name }; };

/**
 * Go in: the wanderer stands on the cave's mouth and sees from there.
 * @returns {{ ok: true, events: object[] } | { ok: false, reason: string }} an `interiorEntered { at, poi, name, rooms, sight, lantern }` event
 */
export function enterInterior(game, at) {
  const v = checkEnter(game, at);
  if (!v.ok) return v;
  const layout = interiorLayout(game, at);
  const memory = createMapMemory(layout.radius);
  const sight = sightInside(game, layout.kind);
  memory.observeHexes(litFrom(layout, layout.mouth, sight), sight);
  memory.markWalked(layout.mouth);
  game.interior = { at: copy(at), position: copy(layout.mouth), memory, opened: [] };
  return { ok: true, events: [{ type: 'interiorEntered', ...placeOf(game, at), rooms: layout.rooms, sight, lantern: hasTool(game, 'lantern') }] };
}

/**
 * May the wanderer step to `to`? A hex of floor beside where they stand,
 * inside, with no battle or scene under way. Changes nothing.
 */
export function checkInteriorStep(game, to) {
  const inside = game.interior;
  if (!inside) return { ok: false, reason: 'notInside' };
  if (game.battle || game.scene) return { ok: false, reason: 'busy' };
  if (!to || !Number.isInteger(to.q) || !Number.isInteger(to.r) || hexDistance(inside.position, to) !== 1) return { ok: false, reason: 'notAdjacent' };
  if (!insideLayout(game).isWalkable(to)) return { ok: false, reason: 'blocked' };
  return { ok: true };
}

/**
 * Step to `to` (checked here too). Stepping into a chamber not yet opened
 * opens it (see the header): its scene is `game.scene` when this returns.
 * @returns {{ ok: true, chamber: number, first: boolean, events: object[] } | { ok: false, reason: string }}
 *   `chamber`: the chamber stepped into (its index), or -1; `first`: whether this step opened it; `events`: an
 *   opened chamber's (`interacted` for the first of the cave, then `chamberEntered { at, poi, name, chamber,
 *   heart, event, depth }`, then the Wake's)
 */
export function interiorStep(game, to) {
  const v = checkInteriorStep(game, to);
  if (!v.ok) return v;
  const inside = game.interior;
  const chamber = insideLayout(game).chamberAt(to);
  const first = chamber >= 0 && !inside.opened.some((o) => o.chamber === chamber);
  inside.position = copy(to);
  const sight = sightInside(game);
  inside.memory.observeHexes(litFrom(insideLayout(game), to, sight), sight);
  inside.memory.markWalked(to);
  return { ok: true, chamber, first, events: first ? openChamber(game, chamber) : [] };
}

/** Open chamber `chamber`, just stepped into for the first time: its scene, and what opening it costs (see the header). */
function openChamber(game, chamber) {
  const inside = game.interior;
  const poi = game.world.poiAt(inside.at);
  const place = placeOf(game, inside.at);
  const heart = insideLayout(game).chambers[chamber].heart;
  const seen = inside.opened.map((o) => o.event).filter((id) => id !== null);
  if (!inside.opened.length) {
    // The first: the site's own event, opened as a site's scene always was. The site is spent now.
    const id = siteEventOf(game, poi);
    const used = game.changes.poiUsesTaken(poi);
    inside.opened.push({ chamber, event: id });
    if (!id) {
      game.changes.recordPoiUse(poi, poi.uses - used);
      return [{ type: 'chamberEntered', ...place, chamber, heart, event: null, depth: 1 }];
    }
    openScene(game, poi, id);
    return [
      { type: 'interacted', ...place, use: used + 1, left: 0, found: {}, event: id },
      { type: 'chamberEntered', ...place, chamber, heart, event: id, depth: 1 },
    ];
  }
  const id = chamberRoom(game, inside.at, seen, { chamber, heart });
  inside.opened.push({ chamber, event: id });
  const told = { type: 'chamberEntered', ...place, chamber, heart, event: id, depth: seen.length + 1 };
  return id ? [told, ...openRoom(game, poi, id, seen)] : [told];
}

/** May the wanderer go out? From the mouth, with no battle or scene under way. Changes nothing. */
export function checkLeave(game) {
  const inside = game.interior;
  if (!inside) return { ok: false, reason: 'notInside' };
  if (game.battle || game.scene) return { ok: false, reason: 'busy' };
  if (!hexEquals(inside.position, insideLayout(game).mouth)) return { ok: false, reason: 'notAtMouth' };
  return { ok: true };
}

/**
 * Go out, from the mouth: the way out is walked, not chosen from anywhere.
 * @returns {{ ok: true, events: object[] } | { ok: false, reason: string }} an `interiorLeft { at, poi, name, opened, rooms }` event,
 *   and after it, if a chamber was opened, `interiorWalked { at, poi, name, entered, rooms, sealed }`
 */
export function leaveInterior(game) {
  const v = checkLeave(game);
  if (!v.ok) return v;
  return { ok: true, events: putOutOfInterior(game) };
}

/**
 * Put the wanderer out of the cave from wherever they stand in it (left be:
 * systems/sites.js). Returns the `interiorLeft` event (and `interiorWalked`, for
 * a cave with a chamber opened: `entered`, how many chambers were gone into;
 * `sealed`, a door shut on the rest), or nothing on the map.
 */
export function putOutOfInterior(game, { leftBe = false } = {}) {
  const inside = game.interior;
  if (!inside) return [];
  const layout = insideLayout(game);
  const place = placeOf(game, inside.at);
  const events = [{ type: 'interiorLeft', ...place, opened: inside.opened.length, rooms: layout.rooms, ...(leftBe ? { leftBe: true } : {}) }];
  if (inside.opened.length) {
    const entered = layout.chambers.filter((c) => c.hexes.some(inside.memory.isWalked)).length;
    events.push({ type: 'interiorWalked', ...place, entered, rooms: layout.rooms, sealed: inside.opened.length > entered });
  }
  game.interior = null;
  return events;
}

/** A door has shut in the cave (systems/sites.js): the chambers not yet opened are closed, with nothing in them. Nothing on the map. */
export function sealInterior(game) {
  const inside = game.interior;
  if (!inside) return;
  for (const c of insideLayout(game).chambers) {
    if (!inside.opened.some((o) => o.chamber === c.index)) inside.opened.push({ chamber: c.index, event: null });
  }
}

/**
 * The chambers of the cave the wanderer is in, as they stand:
 * `{ index, at, hexes, heart, opened, event }` (`event` what it held, once opened). Empty on the map.
 */
export function chambersOf(game) {
  const inside = game.interior;
  if (!inside) return [];
  return insideLayout(game).chambers.map((c) => {
    const o = inside.opened.find((x) => x.chamber === c.index);
    return { index: c.index, at: c.at, hexes: c.hexes, heart: c.heart, opened: !!o, event: o?.event ?? null };
  });
}

// ---------------------------------------------------------------- saves

/** The save form of `game.interior` (see the header), or null on the map. */
export function serializeInterior(interior) {
  if (!interior) return null;
  return {
    version: INTERIOR_LAYOUT_VERSION,
    at: [interior.at.q, interior.at.r],
    position: [interior.position.q, interior.position.r],
    memory: interior.memory.serialize(),
    opened: interior.opened.map((o) => [o.chamber, o.event]),
  };
}

/**
 * Rebuild `game.interior` from its save form, for a `game` otherwise
 * restored (its world, player, changes, battle and scene). Never
 * half-applies: `game` is not changed.
 * @returns {{ ok: true, interior: object | null } | { ok: false, error: string }}
 */
export function restoreInterior(saved, game) {
  if (saved === null) return { ok: true, interior: null };
  const fail = (error) => ({ ok: false, error });
  if (!isPlain(saved)) return fail('the cave the wanderer is in is malformed');
  if (saved.version !== INTERIOR_LAYOUT_VERSION) return fail('the save was made inside a cave that is laid out differently now');
  if (!isPair(saved.at) || !isPair(saved.position)) return fail('the cave the wanderer is in is malformed');
  const at = { q: saved.at[0], r: saved.at[1] };
  const layout = interiorLayout(game, at);
  if (!layout) return fail('the wanderer is inside a cave that is not there');
  if (game.expedition?.status !== 'active') return fail('the wanderer is inside a cave between expeditions');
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

  // The chambers opened: each once, each a chamber of this cave, each holding a cave's scene or nothing.
  if (!Array.isArray(saved.opened) || saved.opened.length > layout.chambers.length) return fail('the cave’s opened chambers are malformed');
  const opened = [];
  for (const o of saved.opened) {
    if (!Array.isArray(o) || o.length !== 2 || !Number.isSafeInteger(o[0]) || !layout.chambers[o[0]] || opened.some((x) => x.chamber === o[0])) return fail('the cave’s opened chambers are malformed');
    if (o[1] !== null && !(typeof o[1] === 'string' && Object.hasOwn(EVENTS.byId, o[1]) && EVENTS.byId[o[1]].sites.includes(game.world.poiAt(at).type))) return fail('a chamber of the cave holds a scene that is not a cave’s');
    opened.push({ chamber: o[0], event: o[1] });
  }
  // A chamber walked into has been opened (stepping in opens it).
  const isOpen = (c) => opened.some((o) => o.chamber === c.index);
  if (layout.chambers.some((c) => !isOpen(c) && c.hexes.some(m.isWalked))) return fail('a chamber of the cave was walked into and not opened');
  // The site is spent exactly when a chamber has been opened.
  const poi = game.world.poiAt(at);
  if ((game.changes.poiUsesTaken(poi) >= poi.uses) !== opened.length > 0) return fail('the cave is spent, or not, against its opened chambers');

  // A scene under way inside is the cave's own, in the chamber opened last; a battle inside is one its scene started.
  const s = game.scene;
  if (s) {
    if (s.travel !== undefined || s.lead !== undefined || s.spoils !== undefined || !hexEquals(s.at, at)) return fail('a scene that is not the cave’s is under way inside it');
    if (s.pick?.pool === 'rooms') return fail('a way on is offered inside a walked cave');
    const seen = opened.map((o) => o.event).filter((id) => id !== null);
    if (s.delve !== undefined && JSON.stringify(s.delve.seen) !== JSON.stringify(seen)) return fail('the scene’s rooms are not the cave’s opened chambers');
  }
  if (game.battle && !s) return fail('a battle with no scene is under way inside a cave');

  const sight = sightInside(game, layout.kind);
  m.showHexes(litFrom(layout, position, sight), sight);
  return { ok: true, interior: { at, position, memory: m, opened } };
}
