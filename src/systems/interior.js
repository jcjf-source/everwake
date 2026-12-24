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
 *   { at, position, memory, opened, ruinRooms?, claimed, raised, woken, collapse }
 *
 *  - `at`: the cave's hex on the world map;
 *  - `position`: where the wanderer stands inside, a hex of the cave's own
 *    map (world/interiorGen.js), about its own (0, 0);
 *  - `memory`: map memory of the inside (world/mapMemory.js), of the
 *    cave's radius: what has been seen and walked there;
 *  - `opened`: the chambers opened so far, in the order they were:
 *    `{ chamber, event }` (`chamber` its index in the layout, `event` the
 *    scene it held, or null: a bare chamber, or one a shut door closed);
 *  - `ruinRooms` (ruins only): scene IDs by chamber index, fixed on entry.
 *    The advertised scene is in wing zero, the heart in the far hall.
 *    Walking to either first spends the site. A warden door bars the
 *    other rooms until its words have been spoken;
 *  - `claimed`: the nooks (alcoves, cells) whose find has been taken;
 *  - `raised`: a ruin's gates are up; `woken`: a cave's sleeper was fought
 *    (both systems/mechanisms.js). Raised gates are floor to `insideLayout`;
 *  - `collapse`: the place coming down behind the wanderer, or null
 *    (systems/collapse.js: `{ fallen, wait, ended }`). It begins once the
 *    heart has been walked into and its scene is done, in a place that
 *    falls (`collapseAfter`, run by core/game.js after every action
 *    inside); each step, and each turn spent inside, brings a ring down.
 *    `insideLayout` is the place as it stands: fallen floor is rock.
 *    Being caught (`collapseCaught`) costs a share of health, never the
 *    last point, throws the wanderer clear and stops the fall; leaving
 *    ahead of it (`collapseEscaped`) counts as one more place explored.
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
 * its scene at once. In caves the first opened holds the site's own event (the one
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
 * walked again from the start (but for its nooks' finds, once an expedition). A cave come out of with a chamber opened is
 * told as `interiorWalked` (how many of its chambers were gone into), which the
 * journal keeps and the site's state reads back (systems/pois.js). Leaving the cave be (the first scene's
 * "Leave it be") puts the wanderer out of it at once; a defeat, a return
 * and setting out clear it (systems/expedition.js).
 *
 * The cave's layout is not saved: it is made again from the world's seed
 * and the site (`interiorLayout`), and the save notes the layout's version.
 * Saved as `{ version, at: [q, r], position: [q, r], memory, opened: [[chamber, event]], ruinRooms?: [event], claimed: [nook], raised, woken, collapse: [fallen, wait, ended] | null }`,
 * or null on the map.
 *
 * Simulation only (no DOM).
 */
import { caveInterior, ruinInterior, raisedLayout, litFrom, CAVE_ROOMS, RUIN_ROOMS, SCENE_NOOKS, INTERIOR_LAYOUT_VERSION } from '../world/interiorGen.js';
import { createMapMemory, restoreMapMemory } from '../world/mapMemory.js';
import { hexDistance, hexEquals, DIRECTIONS } from '../world/hex.js';
import { tierOf } from '../world/tiers.js';
import { INTERACT_REACH } from './pois.js';
import { roomsOf, siteEventOf, noteSiteEvent, openScene, chamberRoom, openRoom } from './sites.js';
import { hasTool } from './tools.js';
import { takeItems, packFullEvent } from './inventory.js';
import { settleWake } from './wake.js';
import { isTriedDoor, ringAt } from './script.js';
import { noticing, openNook, sleeperFlees, mechanismsProblem } from './mechanisms.js';
import { hashInts } from '../core/rng.js';
import { EVENTS } from '../data/events.js';
import {
  COLLAPSE, fallsAt, heartOf, ringsOf, startCollapse, isFallen, isFalling, advanceCollapse, nextToFall, fallenOf,
  collapsedLayout, throwClear, collapseHarm,
} from './collapse.js';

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

/** The layout of the place `inside` (`game.interior`) is in, its gates as they are and nothing fallen: what the fall is reckoned on. */
const groundOf = (game, inside) => {
  const base = interiorLayout(game, inside.at);
  return base && inside.raised ? raisedLayout(base) : base;
};

/**
 * The layout of the cave the wanderer is in, as it stands (its gates as they
 * are, and what has fallen as rock: systems/collapse.js), or null on the map.
 */
export function insideLayout(game) {
  const inside = game.interior;
  if (!inside) return null;
  const layout = collapsedLayout(groundOf(game, inside), inside.collapse);
  const door = inside.ruinRooms?.[0];
  if (EVENTS.byId[door]?.puzzle !== 'door') return layout;
  const awaitingWords = !inside.opened.length || (game.scene?.id === door && game.scene.step === 0);
  return awaitingWords ? wardedLayout(layout) : layout;
}

// A warden door left unanswered is free to revisit. Other rooms cannot pay
// out first or their rewards could be collected again on every visit.
const warded = new WeakMap();
function wardedLayout(layout) {
  if (!warded.has(layout)) {
    const blocked = (h) => !!h && layout.chamberAt(h) > 0;
    warded.set(layout, Object.freeze({
      ...layout, warded: blocked,
      isWalkable: (h) => layout.isWalkable(h) && !blocked(h),
      floor: Object.freeze(layout.floor.filter((h) => !blocked(h))),
    }));
  }
  return warded.get(layout);
}

/** Deal in layout order, without replacement. Older saves keep every room already opened, even a displaced site event. */
function planRuin(game, layout, at, opened = []) {
  const ids = new Array(layout.rooms);
  for (const { chamber, event } of opened) ids[chamber] = event;
  if (!opened.length) ids[0] = siteEventOf(game, game.world.poiAt(at));
  for (const c of layout.chambers) {
    if (ids[c.index] === undefined) ids[c.index] = chamberRoom(game, at, ids, { chamber: c.index, heart: c.heart });
  }
  return Object.freeze(ids);
}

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

const nookKey = (at) => `${at.q},${at.r}`;

/** A place left with no chamber opened can be walked again: its nooks already claimed are noted, or coming and going would fill the pack. */
function rememberNooks(game, layout) {
  const { at, opened, claimed } = game.interior;
  const taken = claimed.filter((i) => !SCENE_NOOKS.includes(layout.nooks[i].kind));
  const t = game.expedition?.tally;
  if (!t || opened.length || !taken.length) return;
  t.nooks = { ...(t.nooks ?? {}), [nookKey(at)]: taken };
}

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
  // (What was taken here earlier on this expedition, on a visit that opened no chamber, is still gone.)
  // Only nooks this layout has: a later version may lay the place out anew under a save made before it.
  const before = game.expedition.tally?.nooks?.[nookKey(at)];
  const claimed = Array.isArray(before) ? [...new Set(before)].filter((i) => layout.nooks?.[i] && !SCENE_NOOKS.includes(layout.nooks[i].kind)) : [];
  game.interior = { at: copy(at), position: copy(layout.mouth), memory, opened: [], claimed, raised: false, woken: false, collapse: null };
  if (layout.kind === 'ruin') {
    // Walking in straight from the fog can precede discovery. Remember what was
    // advertised before the turn changes Wake or discovers neighbouring sites.
    noteSiteEvent(game, game.world.poiAt(at));
    game.interior.ruinRooms = planRuin(game, layout, at);
  }
  const noticed = noticing(game, () => standInside(game, layout.mouth));
  return { ok: true, events: [{ type: 'interiorEntered', ...placeOf(game, at), rooms: layout.rooms, sight, lantern: hasTool(game, 'lantern') }, ...noticed] };
}

/** Stand the wanderer on `to`, a hex of floor inside: they see from there, and it has been walked. */
export function standInside(game, to) {
  const inside = game.interior;
  inside.position = copy(to);
  const sight = sightInside(game);
  inside.memory.observeHexes(litFrom(insideLayout(game), to, sight), sight);
  inside.memory.markWalked(to);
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

/** Short notes left by the Company in alcoves and side cells (picked by seed). */
const COMPANY_NOTES = Object.freeze([
  'Hale’s chalk tally on the stone: “Three doors. Left one held dry wood.”',
  'A scratched arrow and Corran’s mark: “Do not wake what sleeps in the heart.”',
  'A folded survey slip wedged in a crack: “The rock here remembers the light.”',
  'Charcoal initials beside a cold lantern hook: “We came back for the rest, and it was gone.”',
  'A wax-sealed stub of a ledger page: “Count your steps going in. Count them coming out.”',
  'Scratched into the lintel: “The wardens built for quiet. Walk softly.”',
]);

/** Use the event's own prop when specified. Other chambers take their cue from the hint. */
export function tellOfEvent(id, { heart = false, kind = 'cave' } = {}) {
  const ev = id ? EVENTS.byId[id] : null;
  if (ev?.tell) return ev.tell;
  const text = `${id ?? ''} ${ev?.hint ?? ''} ${ev?.title ?? ''}`.toLowerCase();
  if (/(bone|skull|track|growl|kill|beast|den|skeleton|dead|sentry|guard|claw|fang)/.test(text)) return 'bones';
  if (/(chest|lock|metal|strongroom|hoard|gold|glint|coin|stash|box|armour|armor)/.test(text)) return 'chest';
  if (/(camp|ash|hearth|dry|shelter|canvas|company|crate|book)/.test(text)) return 'camp';
  if (/(glitter|crystal|water|spring|pool|light|glow|mark|paint|galler)/.test(text)) return kind === 'cave' ? 'crystal' : 'altar';
  if (/(altar|shrine|ward|seal|door|rune|chapel|reliquary|well|pillar)/.test(text)) return 'altar';
  if (heart) return kind === 'cave' ? 'crystal' : 'altar';
  return kind === 'cave' ? 'crystal' : 'brazier';
}

/**
 * Claim a nook just stepped onto (cache, note, light or Picks-gated seam). Returns its events.
 * With no room in the pack for any of its find, it is left as it was: worth coming back to.
 */
function claimNook(game, nook) {
  const inside = game.interior;
  const layout = insideLayout(game);
  const place = placeOf(game, inside.at);
  const roll = hashInts(game.world.seedNumber ?? 0, inside.at.q * 31 + nook.index, inside.at.r, 0x4e00c);
  if (nook.kind === 'seam' && !hasTool(game, 'picks')) {
    return [{ type: 'nookLocked', ...place, nook: nook.index, kind: 'seam', tool: 'picks' }];
  }
  inside.claimed.push(nook.index);
  if (nook.kind === 'light') {
    inside.memory.observeHexes(litFrom(layout, nook.at, 3), 3);
    const settled = settleWake(game, 1, 'nook');
    return [{ type: 'nookFound', ...place, nook: nook.index, kind: 'light', found: {}, note: null, lit: true }, ...settled];
  }
  if (nook.kind === 'note') {
    const note = COMPANY_NOTES[roll % COMPANY_NOTES.length];
    const bundle = roll % 2 === 0 ? { herbs: 1 } : { food: 1 };
    const { taken, left } = takeItems(game.player.inventory, bundle);
    const full = packFullEvent(left, inside.at);
    if (full && !Object.keys(taken).length) inside.claimed.pop();
    return [{ type: 'nookFound', ...place, nook: nook.index, kind: 'note', found: taken, note }, ...(full ? [full] : [])];
  }
  const bundle = nook.kind === 'seam'
    ? (roll % 2 === 0 ? { stone: 2, herbs: 1 } : { stone: 2, rations: 1 })
    : ([{ herbs: 1 }, { food: 1 }, { stone: 1, wood: 1 }][roll % 3]);
  const { taken, left } = takeItems(game.player.inventory, bundle);
  const full = packFullEvent(left, inside.at);
  if (full && !Object.keys(taken).length) inside.claimed.pop();
  return [{ type: 'nookFound', ...place, nook: nook.index, kind: nook.kind, found: taken, note: null }, ...(full ? [full] : [])];
}

/**
 * Step to `to` (checked here too). Stepping into a chamber not yet opened
 * opens it (see the header): its scene is `game.scene` when this returns.
 * Stepping onto an unclaimed alcove or cell nook claims its find, or opens
 * the small scene of what is there (systems/mechanisms.js: a sleeper, a strongbox).
 * @returns {{ ok: true, chamber: number, first: boolean, events: object[] } | { ok: false, reason: string }}
 */
export function interiorStep(game, to) {
  const v = checkInteriorStep(game, to);
  if (!v.ok) return v;
  const inside = game.interior;
  inside.position = copy(to);
  // A place coming down (systems/collapse.js): the step brings the next ring down, and it may catch the wanderer.
  const fell = fallStep(game);
  if (fell.caught) return { ok: true, chamber: -1, first: false, events: fell.events };
  const layout = insideLayout(game);
  const chamber = layout.chamberAt(to);
  const first = chamber >= 0 && !inside.opened.some((o) => o.chamber === chamber);
  const noticed = noticing(game, () => standInside(game, to));
  if (first) return { ok: true, chamber, first, events: [...fell.events, ...openChamber(game, chamber), ...noticed] };
  const nookIdx = layout.nookAt ? layout.nookAt(to) : -1;
  if (nookIdx >= 0 && !inside.claimed.includes(nookIdx)) {
    const nook = layout.nooks[nookIdx];
    return { ok: true, chamber, first: false, events: [...fell.events, ...noticed, ...(SCENE_NOOKS.includes(nook.kind) ? openNook(game, nook) : claimNook(game, nook))] };
  }
  return { ok: true, chamber, first: false, events: [...fell.events, ...noticed] };
}

// ---------------------------------------------------------------- the place comes down (systems/collapse.js)

/**
 * A step or a turn of the fall, where one is under way: the next ring
 * comes down (or the first waits), and a wanderer whose ground has gone is
 * caught (`catchWanderer`). Returns `{ caught, events }`: a `collapseFell`
 * event when a ring came down.
 */
function fallStep(game) {
  const inside = game.interior;
  const c = inside.collapse;
  const base = groundOf(game, inside);
  if (!isFalling(base, c)) return { caught: false, events: [] };
  const was = c.fallen;
  const before = { nooks: nooksOf(game).filter((n) => n.lost).length, chambers: chambersOf(game).filter((x) => x.lost).length };
  advanceCollapse(base, c);
  if (isFallen(base, c, inside.position)) return { caught: true, events: catchWanderer(game) };
  if (c.fallen === was) return { caught: false, events: [] };
  const next = nextToFall(base, c);
  return {
    caught: false,
    events: [{
      type: 'collapseFell', ...placeOf(game, inside.at), kind: base.kind, ring: was,
      // What the fall buried this time, and whether the ring to fall next is under the wanderer.
      nooksLost: nooksOf(game).filter((n) => n.lost).length - before.nooks,
      chambersLost: chambersOf(game).filter((x) => x.lost).length - before.chambers,
      underfoot: next.some((h) => hexEquals(h, inside.position)),
      done: !isFalling(base, c),
    }],
  };
}

/**
 * The fall has reached the wanderer: they lose COLLAPSE.harm of their
 * maximum health (never the last point), are thrown clear towards the
 * mouth (collapse.js throwClear), and the fall stops where it is.
 */
function catchWanderer(game) {
  const inside = game.interior;
  const base = groundOf(game, inside);
  const c = inside.collapse;
  const p = game.player;
  const damage = collapseHarm(p);
  p.health -= damage;
  c.ended = true;
  // Not into a chamber not yet opened: being thrown is not walking in.
  const unopened = (h) => { const i = base.chamberAt(h); return i >= 0 && !inside.opened.some((o) => o.chamber === i); };
  const to = throwClear(base, c, inside.position, unopened);
  standInside(game, to);
  return [{ type: 'collapseCaught', ...placeOf(game, inside.at), kind: base.kind, damage, health: p.health, maxHealth: p.maxHealth, to: copy(to) }];
}

/**
 * After every action taken inside (core/game.js runs it), the fall's part:
 *  - it begins when the heart has been walked into and nothing is under way
 *    any more (its scene is done), in a place that falls (collapse.js
 *    fallsAt): a `collapseBegins` event;
 *  - a turn spent inside while it falls (`turn`: an item used, a wait) is a
 *    step of it, as a step is (a step's own is taken in `interiorStep`).
 * @returns {object[]} events
 */
export function collapseAfter(game, { turn = false } = {}) {
  const inside = game.interior;
  if (!inside || game.battle || game.scene) return [];
  const base = groundOf(game, inside);
  if (inside.collapse) return turn ? fallStep(game).events : [];
  const heart = heartOf(base);
  if (!heart.hexes.some(inside.memory.isWalked) || !fallsAt(game.world.seedNumber, base, inside.at)) return [];
  inside.collapse = startCollapse(base, inside.position);
  return [{
    type: 'collapseBegins', ...placeOf(game, inside.at), kind: base.kind,
    wait: inside.collapse.wait, lead: COLLAPSE.lead, rings: ringsOf(base).last + 1,
    steps: walkSteps(insideLayout(game), inside.position, base.mouth),
  }, ...sleeperFlees(game)];
}

/** Steps along the floor of `layout` from `a` to `b` (Infinity if there is no way). */
function walkSteps(layout, a, b) {
  const seen = new Map([[`${a.q},${a.r}`, 0]]);
  const queue = [a];
  for (let i = 0; i < queue.length; i++) {
    const h = queue[i];
    const d = seen.get(`${h.q},${h.r}`);
    if (hexEquals(h, b)) return d;
    for (const n of DIRECTIONS.map((x) => ({ q: h.q + x.q, r: h.r + x.r }))) {
      if (seen.has(`${n.q},${n.r}`) || !layout.isWalkable(n)) continue;
      seen.set(`${n.q},${n.r}`, d + 1);
      queue.push(n);
    }
  }
  return Infinity;
}

/**
 * The fall in the place the wanderer is in, for the map and the readout,
 * or null where nothing is coming down:
 * `{ kind, fallen, next, wait, ended, falling, heart }`.
 *  - `fallen`: the hexes come down (rubble now);
 *  - `next`: the hexes that come down on the next step that brings a ring
 *    down (empty once the fall has stopped);
 *  - `wait`: steps before that ring falls (0: the very next step);
 *  - `ended`: it stopped on the wanderer (caught); `falling`: rings are still to fall;
 *  - `heart`: the heart's middle, where it began.
 */
export function collapseOf(game) {
  const inside = game.interior;
  if (!inside?.collapse) return null;
  const base = groundOf(game, inside);
  const c = inside.collapse;
  const falling = isFalling(base, c);
  // Steps that take the wanderer no further from the heart they can still afford (null: safe, at the mouth or once it stops).
  const spare = falling && !hexEquals(inside.position, base.mouth) ? ringsOf(base).of(inside.position) - c.fallen + c.wait : null;
  return {
    spare,
    kind: base.kind,
    fallen: fallenOf(base, c),
    next: nextToFall(base, c),
    wait: c.wait,
    ended: c.ended,
    falling: isFalling(base, c),
    heart: heartOf(base).at,
  };
}

/** Does the place at `at` come down when its heart is opened? (Fixed by the seed: systems/collapse.js fallsAt.) */
export function fallsWhenOpened(game, at) {
  const base = interiorLayout(game, at);
  return !!base && fallsAt(game.world.seedNumber, base, at);
}

/** Open chamber `chamber`, just stepped into for the first time: its scene, and what opening it costs (see the header). */
function openChamber(game, chamber) {
  const inside = game.interior;
  const poi = game.world.poiAt(inside.at);
  const place = placeOf(game, inside.at);
  const heart = insideLayout(game).chambers[chamber].heart;
  const seen = inside.opened.map((o) => o.event).filter((id) => id !== null);
  if (!inside.opened.length) {
    // The first room spends the site, even when the player goes straight to the heart.
    const id = inside.ruinRooms ? inside.ruinRooms[chamber] : siteEventOf(game, poi);
    const used = game.changes.poiUsesTaken(poi);
    inside.opened.push({ chamber, event: id });
    if (!id) {
      game.changes.recordPoiUse(poi, poi.uses - used);
      return [{ type: 'chamberEntered', ...place, chamber, heart, event: null, depth: 1 }];
    }
    // A door stood at before (systems/script.js) is not explored again: walking back to it earns nothing.
    const again = isTriedDoor(game, poi);
    openScene(game, poi, id);
    return [
      { type: 'interacted', ...place, use: used + 1, left: 0, found: {}, event: id, ...(again ? { again: true } : {}) },
      { type: 'chamberEntered', ...place, chamber, heart, event: id, depth: 1 },
    ];
  }
  const id = inside.ruinRooms ? inside.ruinRooms[chamber] : chamberRoom(game, inside.at, seen, { chamber, heart });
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
  const inside = game.interior;
  const c = inside.collapse;
  // Out ahead of a fall still coming down: the place is behind you, and you are the last to see it.
  const escaped = c && !c.ended
    ? [{ type: 'collapseEscaped', ...placeOf(game, inside.at), kind: insideLayout(game).kind, fallen: fallenOf(groundOf(game, inside), c).length }]
    : [];
  return { ok: true, events: [...escaped, ...putOutOfInterior(game)] };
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
  const events = [{ type: 'interiorLeft', ...place, opened: inside.opened.length, rooms: layout.rooms, ...(inside.claimed.length ? { nooks: inside.claimed.length } : {}), ...(leftBe ? { leftBe: true } : {}) }];
  if (inside.opened.length) {
    const entered = layout.chambers.filter((c) => c.hexes.some(inside.memory.isWalked)).length;
    events.push({ type: 'interiorWalked', ...place, entered, rooms: layout.rooms, sealed: inside.opened.length > entered });
  }
  rememberNooks(game, layout);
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
 * The chambers of the cave or ruin the wanderer is in, as they stand:
 * `{ index, at, hexes, heart, opened, event, hint, tell }` (`event` what it held once opened;
 * `hint` and `tell` previewed for unopened chambers so the player can read a room before stepping in).
 * Empty on the map.
 */
export function chambersOf(game) {
  const inside = game.interior;
  if (!inside) return [];
  const layout = insideLayout(game);
  const poi = game.world.poiAt(inside.at);
  const seen = inside.opened.map((o) => o.event).filter((id) => id !== null);
  const firstEvent = !inside.ruinRooms && !inside.opened.length ? siteEventOf(game, poi) : null;
  const previewSeen = !inside.opened.length && firstEvent ? [firstEvent] : seen;
  const base = groundOf(game, inside);
  return layout.chambers.map((c) => {
    const o = inside.opened.find((x) => x.chamber === c.index);
    // A chamber not opened whose floor has all come down is lost (`lost`): there is no walking into it.
    const lost = !o && c.hexes.every((h) => isFallen(base, inside.collapse, h));
    const id = o ? o.event : inside.ruinRooms ? inside.ruinRooms[c.index]
      : firstEvent && c.index === 0 ? firstEvent
        : chamberRoom(game, inside.at, previewSeen, { chamber: c.index, heart: c.heart });
    const ev = EVENTS.byId[id];
    return {
      index: c.index,
      at: c.at,
      hexes: c.hexes,
      heart: c.heart,
      opened: !!o,
      event: o?.event ?? null,
      ...(layout.warded?.(c.at) ? { warded: true } : {}),
      ...(ev?.tell === 'warden' ? { ring: ringAt(game.world, inside.at) } : {}),
      hint: o ? null : ev?.hint ?? null,
      tell: tellOfEvent(id, { heart: c.heart, kind: layout.kind }),
      ...(lost ? { lost: true } : {}),
    };
  });
}

/**
 * The alcoves and side cells of the place the wanderer is in, as they stand:
 * `{ index, at, kind, claimed }`. Empty on the map.
 */
export function nooksOf(game) {
  const inside = game.interior;
  if (!inside) return [];
  const layout = insideLayout(game);
  const claimed = inside.claimed ?? [];
  const base = groundOf(game, inside);
  // A nook not claimed that the fall has buried is lost (`lost`).
  return (layout.nooks ?? []).map((n) => {
    const lost = !claimed.includes(n.index) && isFallen(base, inside.collapse, n.at);
    return { index: n.index, at: n.at, kind: n.kind, claimed: claimed.includes(n.index), ...(lost ? { lost: true } : {}) };
  });
}

// ---------------------------------------------------------------- saves

/** Check the deal against the site and actual visits. Never re-roll against the player's later Wake or finds. */
function validRuinRooms(game, layout, { at, opened }, ids) {
  if (!Array.isArray(ids) || ids.length !== layout.rooms) return false;
  const site = siteEventOf(game, game.world.poiAt(at));
  // In a pre-assignment save the first scene could be in any room. That room has already been opened.
  if (ids[0] !== site && (!opened.length || opened[0].event !== site)) return false;
  if (opened.some(({ chamber, event }) => event !== null && ids[chamber] !== event)) return false;
  const used = new Set();
  for (const c of layout.chambers) {
    const id = ids[c.index];
    const visited = opened.find((o) => o.chamber === c.index);
    if (id === null && visited?.event === null) continue; // Sealed before room plans were saved.
    const ev = typeof id === 'string' && Object.hasOwn(EVENTS.byId, id) && EVENTS.byId[id];
    if (!ev || used.has(id) || !ev.sites.includes('ruins') || ev.manual || ev.followUp) return false;
    used.add(id);
    if (id === site) continue;
    if (ev.unique || ev.puzzle || !!ev.heart !== c.heart || !ev.tiers.includes(tierOf(game.world, at))) return false;
    // Older games could already have met a later-expedition visitor in a side room.
    if (!visited && ev.minExpedition && ev.minExpedition > game.expedition.number) return false;
  }
  return true;
}

/** The save form of `game.interior` (see the header), or null on the map. */
export function serializeInterior(interior) {
  if (!interior) return null;
  return {
    version: INTERIOR_LAYOUT_VERSION,
    at: [interior.at.q, interior.at.r],
    position: [interior.position.q, interior.position.r],
    memory: interior.memory.serialize(),
    opened: interior.opened.map((o) => [o.chamber, o.event]),
    ...(interior.ruinRooms ? { ruinRooms: [...interior.ruinRooms] } : {}),
    claimed: [...(interior.claimed ?? [])],
    raised: !!interior.raised,
    woken: !!interior.woken,
    collapse: interior.collapse ? [interior.collapse.fallen, interior.collapse.wait, interior.collapse.ended ? 1 : 0] : null,
  };
}

/**
 * Rebuild `game.interior` from its save form, for a `game` otherwise
 * restored (its world, player, changes, battle and scene). Never
 * half-applies: `game` is not changed.
 * @returns {{ ok: true, interior: object | null } | { ok: false, error: string }}
 */
export function restoreInterior(saved, game) {
  const fail = (error) => ({ ok: false, error });
  if (saved === null) return game.scene?.nook === undefined ? { ok: true, interior: null } : fail('a scene of a cave or a ruin is under way outside it');
  if (!isPlain(saved)) return fail('the cave the wanderer is in is malformed');
  if (saved.version !== INTERIOR_LAYOUT_VERSION) return fail('the save was made inside a cave that is laid out differently now');
  if (!isPair(saved.at) || !isPair(saved.position)) return fail('the cave the wanderer is in is malformed');
  const at = { q: saved.at[0], r: saved.at[1] };
  if (typeof saved.raised !== 'boolean' || typeof saved.woken !== 'boolean') return fail('the save does not say how the cave’s gates or its sleeper stand');
  const layout = groundOf(game, { at, raised: saved.raised });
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

  // The nooks claimed so far (optional in older v45 saves).
  const rawClaimed = saved.claimed ?? [];
  if (!Array.isArray(rawClaimed) || rawClaimed.length > (layout.nooks?.length ?? 0)) return fail('the cave’s claimed nooks are malformed');
  const claimed = [];
  for (const idx of rawClaimed) {
    if (!Number.isSafeInteger(idx) || !layout.nooks?.[idx] || claimed.includes(idx)) return fail('the cave’s claimed nooks are malformed');
    claimed.push(idx);
  }

  // A place coming down (systems/collapse.js): only one that falls, only once its heart is walked into, and never under the wanderer.
  let collapse = null;
  if (saved.collapse !== null) {
    const c = saved.collapse;
    const bad = () => fail('the fall in the cave is malformed');
    if (!Array.isArray(c) || c.length !== 3 || !c.every(Number.isSafeInteger)) return bad();
    const [fallen, wait, ended] = c;
    if (fallen < 0 || fallen > ringsOf(layout).last + 1 || wait < 0 || wait > COLLAPSE.lead + 2 * (ringsOf(layout).last + 1) || (fallen > 0 && wait > 0) || (ended !== 0 && ended !== 1)) return bad();
    if (!fallsAt(game.world.seedNumber, layout, at)) return fail('a cave that stands is coming down');
    if (!heartOf(layout).hexes.some(m.isWalked)) return fail('a cave is coming down before its heart was opened');
    collapse = { fallen, wait, ended: ended === 1 };
    if (isFallen(layout, collapse, position)) return fail('the wanderer stands in the rubble');
  }
  const interior = { at, position, memory: m, opened, claimed, raised: saved.raised, woken: saved.woken, collapse };
  if (layout.kind === 'ruin') {
    const ids = saved.ruinRooms === undefined ? planRuin(game, layout, at, opened) : saved.ruinRooms;
    if (!validRuinRooms(game, layout, interior, ids)) return fail('the ruin’s rooms do not match its chambers');
    interior.ruinRooms = Object.freeze([...ids]);
  } else if (saved.ruinRooms !== undefined) return fail('a cave cannot hold a ruin’s rooms');
  const misfit = mechanismsProblem({ ...game, interior });
  if (misfit) return fail(misfit);
  const sight = sightInside(game, layout.kind);
  m.showHexes(litFrom(collapsedLayout(layout, collapse), position, sight), sight);
  return { ok: true, interior };
}
