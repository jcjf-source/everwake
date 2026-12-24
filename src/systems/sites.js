/**
 * Site scenes (W03; design: docs/EXPLORATION_REWORK.md §6): where the
 * event engine (systems/events.js, pure) meets the game. Which event a
 * site holds, opening its scene, taking an option, and applying what the
 * outcome does.
 *
 * **Which event.** A site's event is drawn when the player discovers it
 * (W05: sighted from afar, or its hex seen or mapped; `noteSiteEvent`), so
 * its hint can be shown before they arrive, or else the first time they
 * use it; not at world generation, so later Wake gates can apply. By a seeded
 * hash of the site, from the events that fit its kind and distance tier
 * (data/events.js EVENTS). Events met this expedition are not drawn again
 * while others fit, and unique ones never come back in this world. The
 * draw is recorded in the world changes (world/worldChanges.js
 * `siteEvent`), with the expedition it was met on. A site used before it
 * had events (a save from before W03), or one no event fits (Deep Frontier
 * ruins, for now), keeps its find table (systems/pois.js).
 *
 * **The scene** is `game.scene` while it lasts:
 *   `{ at, id, step, stage: 'choose' | 'battle' | 'pick', after, pick }`
 * and, for a travel event (W07, systems/travelEvents.js), also
 * `travel: true, key`: `at` is where the player stood when it happened,
 * there is no site to spend, and its randomness comes from `key` (a
 * seeded hash of the expedition and the check) instead of the site's hex.
 * (`at` the site's hex, `id` the event in front of the player, `step` how
 * many options have been taken here, `after` while a battle it started is
 * under way or a reward pick is up: `{ option, outcome, from }`, the
 * effects still to apply; `pick` while a pick is up (W04):
 * `{ pool, choices }`, else null).
 * (A scene of what stands beside the rooms inside, a sleeper or a strongbox,
 * carries `nook`, the layout's nook it is of: systems/mechanisms.js. The
 * site is spent already, and it is not left be.)
 * Opening one spends the site at once (all its uses), because a scene
 * can't be left without answering it: every event has an option with no
 * requirements, and while the scene is up the turn pipeline accepts only
 * `eventChoose`, `eventPick` and on the open stair `stairStep` (anything else is
 * `inScene`). Taking an option or a pick is not a turn: no time passes and
 * nothing reacts.
 *
 * **Effects** apply in order (APPLIED_EFFECTS):
 *  - `reward` (W04): a pick of 1 of 3 from the pool for the site's tier
 *    (W13: one tier richer at a gated site, `rewardTierOf`)
 *    (systems/rewards.js drawPick, seeded by site, step and effect). The
 *    scene waits (`stage: 'pick'`) until the player takes one or none
 *    (`eventPick`, `pickReward`: a `rewardPicked` event), then the
 *    outcome's remaining effects apply;
 *  - `relic` (W04): that relic, carried, and slotted if a slot is free
 *    (nothing if it is carried already);
 *  - `items` (doubled at Breaking, W06: systems/bands.js bandItems; what
 *    an option costs is not), `heal` (up to full health), `damage` (at 0
 *    health the player is defeated, as in a battle, and the scene ends);
 *  - `wake` (W06): raises the Wake by that much, or lowers it
 *    (systems/wake.js raiseWake; a `wake` event, source 'event');
 *  - `card` (into the pouch, or left behind when it is full), `blueprint`;
 *  - `reveal`: maps the land around the site; places in it are discovered;
 *  - `spawn`: a hunting enemy appears beside the site (it engages on your
 *    next turn); nothing if there is no room;
 *  - `battle`: the enemies appear beside the player and a battle starts
 *    (systems/battleFlow.js). The scene waits (`stage: 'battle'`); when the
 *    battle is won, the outcome's remaining effects apply (`continueScene`).
 *    Fled or lost, the scene ends with them unclaimed;
 *  - `chain`: the scene goes on to a follow-up event at the same site.
 *  - `pass`: the pass is opened for good: its site is spent, and a
 *    `passOpened { at, poi, name, guardian }` event says so.
 *  - `study` (W11): an anomaly kind is studied (systems/anomalies.js);
 *  - `lore` (W12): a lore fragment is recorded; `lead` (W12): a lead's
 *    site is placed and its circle marked (systems/leads.js).
 * Without a chain, a battle or a pick, the scene ends. An effect the game
 * can't apply is refused by `unappliedEffects` (a test keeps EVENTS free
 * of them).
 *
 * **Going deeper.** Ruins and caves have more than one room (data/pois.js
 * `rooms`, by distance tier). Such a site's scene carries `delve: { depth,
 * max, seen }`: the room the player is in (1 for the first, which is the
 * site's own event), how many it has, and the events met in it. When a
 * room is done and there are more, the way on is offered as a pick
 * (`stage: 'pick'`, pool `rooms`, choices `{ room: eventId }`, `after:
 * null`): each choice shows only that room's hint. Taking one costs
 * DELVE.wake and makes that event the scene; taking none leaves the site.
 * Rooms are not repeated within an expedition while others fit
 * (`tally.rooms` records those entered, and a site's own event is never
 * one of them), and the **last** room of a site is drawn from its hearts
 * (data/events.js `heart`) when one fits: going all the way in leads
 * somewhere.
 * From room DELVE.richFrom on, finds are a tier richer (`rewardTierOf`).
 * **Caves and ruins are walked** (systems/interior.js): the rooms are the
 * chambers of a place, each opening as it is stepped into. Ruins deal
 * their rooms on entry and caves draw as they go. No way on is
 * offered there; a shut door closes the chambers not yet opened, and leaving
 * the place be puts the wanderer out of it. Every site with rooms is walked
 * now, so the way-on pick above is no longer reached in play.
 *
 * **Doors.** An event with `puzzle: 'door'` (systems/script.js) is shown
 * with the mark of the ring it stands in and its four watchwords written
 * into its speaking options (`eventFor`). Speaking the ring's own takes
 * the option's first outcome; any other takes its second and shuts the
 * door until the land next turns over.
 *
 * **Spoils.** A fight won offers a technique (systems/deck.js): one of
 * three, or none. After a battle a scene started, the scene shows that
 * pick first (`stage: 'pick'`, pool `technique`, `after` still naming
 * the battle effect) and then goes on. After any other battle a scene of
 * its own holds it: `{ at, spoils: true, key, id: null, step: 0, stage:
 * 'pick', after: null, pick }`, which ends when the pick is taken.
 * **What a fight pays depends on the fight** (data/expeditionTuning.js
 * SPOILS; `spoilsKindOf` says it before the fight): a lone plain beast pays
 * supplies, a pick from the `satchel` pool, and every SPOILS.techniqueEvery-th (by distance tier)
 * such win a technique instead (`tally.beastWins` counts them); a guard, an
 * elite, a fight a scene started or one with more than one enemy always
 * pays a technique.
 * **Rarity.** A technique pick reads as further out the higher the Wake
 * (SPOILS.rarityStep), and after SPOILS.pity picks running with nothing
 * rare in them the next holds a rare (`tally.dryPicks`).
 * **The trade.** A technique taken after a plain fight (no elite, no
 * guard) is followed by one more pick, pool `cut`: a gear card of the
 * player's choice to put out of the deck for it, or none (systems/deck.js
 * tradeable), so the deck changes shape instead of only growing. The scene
 * carries `trade: true` while the technique pick that would lead to it is up.
 * **A sentry of the Reach** (systems/fleet.js) pays a captain who has
 * FULL_DECK cards or more in the land deck neither: the pick is pool
 * `sentry`, a swap, a hone or silver, so the deck stops growing. The last
 * guard of an island and a captain still offer techniques.
 * **Mastery:** when a site's guard fell in that fight (data/guards.js), the
 * spoils scene carries `master: true`, and once the technique pick is
 * answered it goes on to a second pick, pool `master` (systems/deck.js): a
 * technique in the deck to master, or none. With no technique to offer
 * first, the mastery pick is the scene's only one.
 *
 * **The pass** (data/pois.js `pass`; systems/pois.js) is the one site a
 * scene does not spend: `openPassScene` opens its scene as often as the
 * player likes, and only the `pass` effect, after its guardian's battle is
 * won, spends it. A guardian's battle with no room for it ends the scene
 * with nothing given.
 *
 * W12: a lead's site (systems/leads.js searchLead) opens a scene with
 * `lead: id` instead: `at` is the lead's site, which is not a place on the
 * map, and nothing is spent here (the lead is marked done).
 *
 * Simulation only (no DOM).
 */
import { studyAnomaly } from './anomalies.js';
import { liftHeart, heartStateOf } from './heartfall.js';
import { HEARTS } from '../data/anomalies.js';
import { HEART_STATE_TEXT, STEP_AWAY } from '../data/events/anomaly.js';
import { learnLore, giveLead, leadAt } from './leads.js';
import { leadDef } from '../data/leads.js';
import { EVENTS } from '../data/events.js';
import { STAIR_LANDINGS } from '../data/events/pass.js';
import { returnHome } from './expedition.js';
import { drawEvent, resolveOption, eventContextOf, missingFor } from './events.js';
import { hashInts } from '../core/rng.js';
import { hexDistance, hexEquals } from '../world/hex.js';
import { tierOf, tierIndexOf, TIER_IDS } from '../world/tiers.js';
import { isGated } from './tools.js';
import { takeItems, packFullEvent, removeItem } from './inventory.js';
import { drawPick, takeChoice, choiceKind } from './rewards.js';
import { masteryTier, teachTechnique, deckChoiceProblem, drawDeckPick, tradeable, canTakeTechnique, heldProofs, deckSize, spareCard, FULL_DECK } from './deck.js';
import { doorChoices, knowsGlyph, learnGlyph, copyInscription, shutDoor, openDoor } from './script.js';
import { glyphDef } from '../data/glyphs.js';
import { POI_TYPES } from '../data/pois.js';
import { DELVE, WAKE, SPOILS } from '../data/expeditionTuning.js';
import { carriesRelic, gainRelic } from './relics.js';
import { wardenHealth } from './keepers.js';
import { PICK_POOL_IDS, PICK_SIZE } from '../data/rewards.js';
import { relicDef, RELIC_IDS } from '../data/relics.js';
import { itemDef } from '../data/items.js';
import { isChargedCard, BATTLE_CARDS, RARITIES } from '../data/battleCards.js';
import { findCard } from './pouch.js';
import { pickBlueprint, learnBlueprint } from './blueprints.js';
import { discoverIn, sightLair } from './pois.js';
import { freeNeighbour, addTransient } from './spawns.js';
import { bandItems, bandRewardBonus } from './bands.js';
import { packOf } from './enemies.js';
import { weatherOf } from './weather.js';
import { raiseWake, settleWake, atBand } from './wake.js';
import { startBattle } from './battleFlow.js';
import { defeat } from './combat.js';
import { ENEMY_TYPES } from '../data/enemies.js';
import { putOutOfInterior, sealInterior } from './interior.js';
import { nookChosen, nookLeft } from './mechanisms.js';
import { INSIDE_EVENTS } from '../data/events/inside.js';

/** The effects this task applies in the game. */
export const APPLIED_EFFECTS = Object.freeze(['reward', 'items', 'heal', 'damage', 'wake', 'settle', 'card', 'blueprint', 'teach', 'glyph', 'inscription', 'relic', 'reveal', 'spawn', 'battle', 'chain', 'study', 'lift', 'lead', 'lore', 'pass', 'home']);

const SALT = 0x5c3e7e01;
const TRAVEL_SALT = 0x7a3e11c5;
const copy = (h) => ({ q: h.q, r: h.r });
const seedOf = (game) => ((game.world.seedNumber ?? 0) ^ SALT) >>> 0;

const NOOK_SALT = 0x2d9b4c17;
/**
 * The scene's randomness for draw `n`: by its site's hex, or (W07) by a travel event's key. One of a nook inside
 * (systems/mechanisms.js): by the site, the nook and the expedition, nothing that a reload or a wait changes.
 */
const sceneHash = (game, s, n) => {
  if (s.travel || s.spoils) return hashInts((seedOf(game) ^ TRAVEL_SALT) >>> 0, s.key, 0, n);
  if (s.nook !== undefined) return hashInts((seedOf(game) ^ NOOK_SALT) >>> 0, s.at.q * 31 + s.nook, s.at.r * 31 + (game.expedition?.number ?? 0), n);
  return hashInts(seedOf(game), s.at.q, s.at.r, n);
};

/** Effects of an event (and its follow-ups' own) that the game can't apply yet, as `kind` names. */
export function unappliedEffects(event) {
  const kinds = new Set();
  for (const o of event.options) for (const out of o.outcomes) for (const e of out.effects) {
    const [kind] = Object.keys(e);
    if (!APPLIED_EFFECTS.includes(kind)) kinds.add(kind);
  }
  return [...kinds];
}

/**
 * The event of the site `poi`: the one recorded for it, else the one it
 * would draw now, else null (it keeps its finds: see the header). Draws
 * from `game.events` when a game has its own set (tests and the simulation
 * can leave out site events to exercise the find tables; never saved),
 * else from EVENTS.
 */
export function siteEventOf(game, poi) {
  const recorded = game.changes.siteEvent(poi);
  if (recorded) return recorded.id;
  if (game.changes.poiUsesTaken(poi) > 0) return null;
  const number = game.expedition?.number ?? 0;
  const met = game.changes.siteEvents();
  return drawEvent(game.events ?? EVENTS, {
    site: poi.type,
    tier: tierOf(game.world, poi),
    country: game.world.countryAt?.(poi) ?? null,
    wake: game.expedition?.wake ?? 0,
    expedition: Math.max(1, number),
    // (The rooms entered this expedition count as met too: a room is not then some other site's first scene.)
    used: [...met.filter((e) => e.expedition === number).map((e) => e.id), ...(game.expedition?.tally?.rooms ?? [])],
    seenUnique: met.map((e) => e.id).filter((id) => EVENTS.byId[id]?.unique),
    // W11: an anomaly's heart draws its own kind's event.
    anomaly: poi.type === 'anomaly' ? game.world.anomalyFieldAt?.(poi)?.kind ?? null : null,
  }, hashInts(seedOf(game), poi.q, poi.r, 0));
}

/**
 * A site has just been discovered (W05, systems/pois.js): if it holds
 * events and has none recorded, draw its event now and record it, so its
 * hint can be shown before the player arrives. Returns the event id, or
 * null (no events here, or already used before events).
 */
export function noteSiteEvent(game, poi) {
  const recorded = game.changes.siteEvent(poi);
  if (recorded) return recorded.id;
  const id = siteEventOf(game, poi);
  if (id) game.changes.recordSiteEvent(poi, id, game.expedition?.number ?? 1);
  return id;
}

/**
 * Open the scene of `id` at the site `poi` (systems/pois.js interactWith,
 * after recording the use): record the event and spend the site.
 */
export function openScene(game, poi, id) {
  const left = poi.uses - game.changes.poiUsesTaken(poi);
  // (A field's heart is spent only when its Heart is lifted: the `lift` effect.)
  if (left > 0 && !keepsUntilTaken(poi)) game.changes.recordPoiUse(poi, left);
  // A ruin can be explored in any order. Its advertised event stays in the first wing.
  const advertised = game.interior?.ruinRooms?.[0] ?? id;
  if (!game.changes.siteEvent(poi)) game.changes.recordSiteEvent(poi, advertised, game.expedition?.number ?? 1);
  if (id !== advertised) rememberRoom(game, poi, id);
  game.scene = { at: copy(poi), id, step: 0, stage: 'choose', after: null, pick: null };
  const rooms = roomsOf(game, poi);
  if (rooms > 1) game.scene.delve = { depth: 1, max: rooms, seen: [id] };
  // Every site opened makes its kind a little more familiar (ui/poiText.js: hints from afar).
  if (game.progress) game.progress.familiar = { ...(game.progress.familiar ?? {}), [poi.type]: (game.progress.familiar?.[poi.type] ?? 0) + 1 };
}

/** Is `poi` a site its scene does not spend (the pass, until its guardian falls; a field's heart, until its Heart is lifted)? */
export const keepsUntilTaken = (poi) => ['pass', 'anomaly'].includes(POI_TYPES[poi.type].effect);

/**
 * Record the original site event even for a carried save with only the
 * unlock. Once the guardian has fallen, go straight to the walk.
 */
export function openPassScene(game, poi) {
  const guardian = POI_TYPES[poi.type].event;
  if (!game.changes.siteEvent(poi)) game.changes.recordSiteEvent(poi, guardian, game.expedition?.number ?? 1);
  const id = game.changes.poiUsesTaken(poi) ? 'stairDescent' : guardian;
  game.scene = { at: copy(poi), id, step: 0, stage: 'choose', after: null, pick: null };
  return id;
}

/** How many rooms the site `poi` has (1: no going deeper); a great ruin goes deeper still. */
export const roomsOf = (game, poi) => (POI_TYPES[poi.type]?.rooms?.[tierOf(game.world, poi)] ?? 1)
  + (poi.great ? POI_TYPES[poi.type].great?.rooms ?? 0 : 0);

/** The word a glyph means, as a door's option says it: "Sleep". */
const spoken = (id) => { const w = glyphDef(id).word; return w[0].toUpperCase() + w.slice(1); };

/** What leaving a site be does, and how its option says so. */
const SETTLE = Object.freeze({ settle: WAKE.leaveSettle });
export const LEAVE_HINT = 'The land settles';

/**
 * Leaving a site be, at a site's first choice (not a travel event's, a
 * lead's, a pass's, a later room's or a follow-up's): it forgoes all the
 * site holds (opening it spent it) and the Wake settles by WAKE.leaveSettle
 * (systems/wake.js settleWake: never below its floor). The event's own way
 * of walking away (its first option that asks nothing and does nothing)
 * becomes it; an event with none gets LEAVE_OPTION as its last. Its effects
 * are plain, so no pick or battle ever waits on it (`after` only names the
 * event's options, which keep their places).
 */
export const LEAVE_OPTION = Object.freeze({
  label: 'Leave it be',
  risk: LEAVE_HINT,
  outcomes: Object.freeze([Object.freeze({
    weight: 1,
    text: 'You take nothing and leave it as you found it. Walking away, you feel the land settle behind you.',
    effects: Object.freeze([SETTLE]),
  })]),
});

/** May the player leave scene `s`'s site be (`LEAVE_OPTION`)? */
export function canLeaveBe(game, s) {
  if (!s || s.step !== 0 || s.travel || s.lead || s.spoils || s.nook !== undefined || (s.delve && s.delve.depth > 1)) return false;
  if (EVENTS.byId[s.id]?.noLeave) return false;
  const poi = game.world.poiAt(s.at);
  return !!poi && !keepsUntilTaken(poi) && game.expedition?.status === 'active';
}

/**
 * The event of scene `s` as the player meets it. Most are their data; a
 * warden door (`puzzle: 'door'`) has its ring's mark written into its text
 * (with the word, once that glyph is known) and its four watchwords into
 * its speaking options. A site's first choice normally offers leaving it be.
 */
export function eventFor(game, s) {
  let event = EVENTS.byId[s.id];
  if (event?.puzzle === 'door') {
    const door = doorChoices(game, s.at);
    const ring = glyphDef(door.ring);
    const mark = knowsGlyph(game, door.ring) ? `${ring.mark} (“${ring.word}”)` : ring.mark;
    event = {
      ...event,
      text: event.text.replace('{ring}', mark),
      options: event.options.map((o) => (o.speak === undefined ? o : { ...o, label: `Say: ${door.choices[o.speak].map(spoken).join(', ')}` })),
    };
  }
  // Heartfall: a heart's scene says how its Heart is now, and names the lift by its Heart (rank II while it blazes).
  if (event?.anomaly && !s.travel && !s.lead) {
    const state = heartStateOf(game);
    const taken = game.world.poiAt(s.at) && game.changes.poiUsesTaken(s.at) > 0;
    const lifts = (o) => o.outcomes.some((x) => x.effects.some((e) => 'lift' in e));
    const away = event.options.some((o) => !o.requires && o.outcomes.every((x) => x.effects.length === 0));
    event = {
      ...event,
      text: taken ? event.text : `${event.text} ${HEART_STATE_TEXT[state]}`,
      options: event.options.map((o) => (lifts(o) ? { ...o, label: `Lift the ${HEARTS[event.anomaly].name}${state === 'blazing' ? ' (blazing)' : ''}` } : o)).concat(away ? [] : [STEP_AWAY]),
    };
  }
  if (event && canLeaveBe(game, s) && !event.puzzle) {
    const away = event.options.findIndex((o) => !o.requires && !o.speak && o.outcomes.every((x) => x.effects.length === 0));
    const options = [...event.options];
    if (away < 0) options.push(LEAVE_OPTION);
    else options[away] = { ...options[away], risk: LEAVE_HINT, outcomes: options[away].outcomes.map((x) => ({ ...x, effects: [SETTLE] })) };
    // This one option takes the player out of the whole ruin. Later rooms can simply be left alone.
    if (game.interior?.ruinRooms) {
      const i = away < 0 ? options.length - 1 : away;
      options[i] = { ...options[i], label: 'Leave the ruins' };
    }
    event = { ...event, options };
  }
  return event;
}

/**
 * The rooms the way on from scene `s` offers now: up to DELVE.choices
 * events that fit the site and haven't been met in it, seeded by the site
 * and the depth. Never a unique event, a door, a follow-up or a manual one.
 */
function roomChoices(game, s) {
  const fits = roomsThatFit(game, s.at, s.delve.seen, s.delve.depth + 1 >= s.delve.max);
  const out = [];
  for (let i = 0; i < DELVE.choices && fits.length; i++) {
    out.push({ room: fits.splice(sceneHash(game, s, 0x20000 + s.delve.depth * 64 + i) % fits.length, 1)[0].id });
  }
  return out;
}

/**
 * The rooms that could come next at the site at `at`, where the events
 * `seen` have been met: those that fit its kind, tier and the Wake. `last`:
 * the room is the site's last (its heart, when one fits; the rooms before
 * it never are). Never a unique event, a door, a follow-up or a manual one.
 */
function roomsThatFit(game, at, seen, last) {
  const poi = game.world.poiAt(at);
  const tier = tierOf(game.world, at);
  const wake = game.expedition?.wake ?? 0;
  const number = game.expedition?.number ?? 0;
  const all = EVENTS.list.filter((d) => !d.followUp && !d.manual && !d.unique && !d.puzzle
    && d.sites.includes(poi.type) && d.tiers.includes(tier) && !seen.includes(d.id)
    && (d.minExpedition === undefined || Math.max(1, number) >= d.minExpedition)
    && (d.countries === undefined || d.countries.includes(game.world.countryAt?.(at)))
    && (d.minWake === undefined || wake >= d.minWake) && (d.maxWake === undefined || wake <= d.maxWake));
  const hearts = all.filter((d) => d.heart);
  const rooms = last && hearts.length ? hearts : all.filter((d) => !d.heart);
  // Not a scene already met this expedition (as a room, or as a site's own), while others fit.
  const met = new Set([...(game.expedition?.tally?.rooms ?? []), ...game.changes.siteEvents().filter((e) => e.expedition === number).map((e) => e.id)]);
  const unmet = rooms.filter((d) => !met.has(d.id));
  return unmet.length ? unmet : [...rooms];
}

/**
 * The room that chamber `chamber` of the walked cave at `at` holds
 * (systems/interior.js), drawn as it is stepped into: one of those that
 * fit, by the site and the chamber; null when none fits (the chamber is
 * bare). `heart`: it is the cave's heart.
 */
export function chamberRoom(game, at, seen, { chamber, heart }) {
  const fits = roomsThatFit(game, at, seen, heart);
  return fits.length ? fits[hashInts(seedOf(game), at.q, at.r, 0x30000 + chamber) % fits.length].id : null;
}

/** The site's own event is recorded separately, even if it is reached after another room. */
function rememberRoom(game, poi, id) {
  const tally = game.expedition?.tally;
  if (tally && game.changes.siteEvent(poi)?.id !== id) tally.rooms = [...(tally.rooms ?? []), id];
}

/**
 * Open room `id` of the site `poi` as the scene, walked into
 * (systems/interior.js), after the rooms `seen`: what taking the way on
 * does (`pickReward`, pool `rooms`), DELVE.wake and all. Returns the Wake's events.
 */
export function openRoom(game, poi, id, seen) {
  rememberRoom(game, poi, id);
  game.scene = { at: copy(poi), id, step: 0, stage: 'choose', after: null, pick: null, delve: { depth: seen.length + 1, max: roomsOf(game, poi), seen: [...seen, id] } };
  return raiseWake(game, DELVE.wake, 'deeper');
}

/**
 * The room the player is in is done: offer the way on if the site has
 * more rooms (a `deeperOffered { at, depth }` event is added to `events`),
 * else the scene ends.
 */
function endRoom(game, events) {
  const s = game.scene;
  const d = s.delve;
  // (Inside a walked cave the way on is walked: systems/interior.js.)
  if (d && d.depth < d.max && !game.interior) {
    const choices = roomChoices(game, s);
    if (choices.length) {
      s.stage = 'pick';
      s.pick = { pool: 'rooms', choices };
      s.after = null;
      events.push({ type: 'deeperOffered', at: copy(s.at), depth: d.depth });
      return;
    }
  }
  game.scene = null;
}

/**
 * Open the travel event `id` where the player stands (W07,
 * systems/travelEvents.js): no site is spent; `key` seeds its outcomes.
 */
export function openTravelScene(game, id, key) {
  game.scene = { at: copy(game.player.position), travel: true, key: key >>> 0, id, step: 0, stage: 'choose', after: null, pick: null };
}

/**
 * Open the event `id` of lead `lead` at its site `at` (W12,
 * systems/leads.js searchLead): the site is the lead's, not a map place.
 */
export function openLeadScene(game, lead, id, at) {
  game.scene = { at: copy(at), lead, id, step: 0, stage: 'choose', after: null, pick: null };
}

/**
 * The technique pick a fight won at `at` offers, drawn now (seeded by the
 * place and the turn): `{ pool: 'technique', choices }`, or null when
 * there is nothing to offer. `reward`: an elite or a champion fell in it,
 * so one of the techniques is of that rarity or better (data/elites.js).
 */
function spoilsPick(game, at, reward = null) {
  const key = hashInts(seedOf(game), at.q, at.r, 0x5901 + game.clock.turn) >>> 0;
  const t = game.expedition?.tally ?? null;
  // The Wake's step (rarer the further you have pushed), and the pity after a run of picks with nothing rare in them.
  const rarityStep = atBand(game, 'surging') ? SPOILS.rarityStep.surging : atBand(game, 'restless') ? SPOILS.rarityStep.restless : 0;
  const pity = !reward && (t?.dryPicks ?? 0) >= SPOILS.pity ? 'rare' : null;
  const choices = drawPick(game, 'technique', tierOf(game.world, at), (n) => hashInts(key, n, 0, 7), { ...(reward || pity ? { minRarity: reward ?? pity } : {}), rarityStep });
  if (!choices.length) return null;
  if (t) t.dryPicks = choices.some((c) => RARITIES.indexOf(BATTLE_CARDS[c.technique].rarity) >= RARITIES.indexOf('rare')) ? 0 : (t.dryPicks ?? 0) + 1;
  return { key, pick: { pool: 'technique', choices }, ...(pity ? { pity: true } : {}) };
}

/** The supplies a lone beast pays (SPOILS): a pick from the `satchel` pool for the place's tier, or null. */
function suppliesPick(game, at) {
  const key = hashInts(seedOf(game), at.q, at.r, 0x5a7c + game.clock.turn) >>> 0;
  const choices = drawPick(game, 'satchel', tierOf(game.world, at), (n) => hashInts(key, n, 0, 13));
  return choices.length ? { key, pick: { pool: 'satchel', choices, spoils: true } } : null;
}

/** What a sentry of the Reach leaves a captain whose land deck is full: the rarest technique the fight would have offered,
 * for a card that then leaves the deck; a hone; or `silver` in the ship's bank. */
function sentryPick(game, at, silver) {
  const drawn = spoilsPick(game, at);
  const key = drawn?.key ?? hashInts(seedOf(game), at.q, at.r, 0x5e47 + game.clock.turn) >>> 0;
  const rarity = (c) => RARITIES.indexOf(BATTLE_CARDS[c.technique].rarity);
  const best = drawn?.pick.choices.filter((c) => canTakeTechnique(game, c.technique)).sort((a, b) => rarity(b) - rarity(a))[0]?.technique;
  const out = best && spareCard(game, best);
  const hone = drawDeckPick(game, 'hone', (n) => hashInts(key, n, 0, 17)).slice(0, 1);
  return { key, pick: { pool: 'sentry', choices: [...(out ? [{ swap: best, for: out }] : []), ...hone, { silver }] } };
}

/** The trade a technique just taken offers (see the header): `{ pool: 'cut', choices, trade: true }` over the deck's gear cards, or null when the deck is too small. */
function tradePick(game) {
  const choices = tradeable(game).map((id) => ({ cut: id }));
  return choices.length ? { pool: 'cut', choices, trade: true } : null;
}

/**
 * What a fight with roster enemy `enemy` alone would pay, before it is
 * fought (for its readout): `technique` (a guard, an elite, or the lone
 * beast whose turn it is: SPOILS.techniqueEvery), `pack` (one whose pack is
 * with it: a technique too, for the lot of them) or `supplies`. A fight
 * that others join pays a technique whatever this says.
 */
export function spoilsKindOf(game, enemy) {
  if (enemy.site || enemy.elite || ENEMY_TYPES[enemy.type].guardian) return 'technique';
  if (packOf(game, enemy).length > 1) return 'pack';
  return ((game.expedition?.tally?.beastWins ?? 0) + 1) % SPOILS.techniqueEvery[tierOf(game.world, enemy.position)] === 0 ? 'technique' : 'supplies';
}

/** One insight alternative for a proven card, without displacing a new proof or rank. */
function masteryPick(game, s) {
  const choices = drawDeckPick(game, 'master', (n) => hashInts(s.key, n, 0, 11), 0, masteryTier(game, s));
  const proven = heldProofs(game);
  if (proven.length) choices.push({ proofInsight: proven[hashInts(s.key, 0, 0, 13) % proven.length] });
  return choices.length ? { pool: 'master', choices } : null;
}

/**
 * A fight won outside any scene (systems/battleFlow.js endBattle): open the
 * spoils scene where the player stands. Returns `spoilsOffered { at }`, or
 * nothing when there is nothing to offer. `master`: a site's guard fell in
 * it, so a mastery pick follows the technique pick (see the header); with
 * no technique to offer, `masteryOffered { at }` and the mastery pick alone.
 * `lone`: it was one plain beast (not the Hound) and nothing else, which pays
 * supplies most times (see the header: Spoils). `silver`: it was a sentry
 * of the Reach, and that is what one pays a captain whose deck is full.
 */
export function offerSpoils(game, { reward = null, guardId, master = guardId !== undefined, lone = false, silver = 0 } = {}) {
  if (game.scene) return [];
  const at = copy(game.player.position);
  // A lone plain beast pays supplies, and every SPOILS.techniqueEvery-th of them a technique (see the header).
  let supplies = false;
  const t = game.expedition?.tally ?? null;
  if (!reward && !master && lone && t) {
    t.beastWins = (t.beastWins ?? 0) + 1;
    supplies = t.beastWins % SPOILS.techniqueEvery[tierOf(game.world, at)] !== 0;
  }
  const full = silver > 0 && deckSize(game) >= FULL_DECK;
  const drawn = full ? sentryPick(game, at, silver) : (supplies ? suppliesPick(game, at) : null) ?? spoilsPick(game, at, reward);
  if (drawn) {
    const pool = drawn.pick.pool;
    // A technique from a plain fight can be traded for a gear card (not an elite's or a guard's: those add on top).
    const trade = pool === 'technique' && !reward && !master;
    game.scene = { at, spoils: true, ...(guardId !== undefined ? { guardId } : {}), key: drawn.key, id: null, step: 0, stage: 'pick', after: null, pick: drawn.pick, ...(master ? { master: true } : {}), ...(trade ? { trade: true } : {}) };
    return [{ type: 'spoilsOffered', at: copy(at), pool, ...(reward ? { elite: true, reward } : {}), ...(master ? { master: true } : {}), ...(drawn.pity ? { pity: true } : {}) }];
  }
  if (!master) return [];
  const scene = { at, spoils: true, ...(guardId !== undefined ? { guardId } : {}), key: hashInts(seedOf(game), at.q, at.r, 0x5901 + game.clock.turn) >>> 0, id: null, step: 0, stage: 'pick', after: null, pick: null };
  scene.pick = masteryPick(game, scene);
  if (!scene.pick) return [];
  game.scene = scene;
  return [{ type: 'masteryOffered', at: copy(at) }];
}

/** The event in front of the player, or null (none, or a battle the scene started is under way, or a pick is up). */
export function sceneEvent(game) {
  return game.scene && game.scene.stage === 'choose' ? eventFor(game, game.scene) : null;
}

/** The reward pick in front of the player (W04): `{ pool, choices }`, or null. */
export function scenePick(game) {
  return game.scene && game.scene.stage === 'pick' ? game.scene.pick : null;
}

/**
 * May the player take option `option` of the scene now? Changes nothing.
 * Refusals: `noScene`, `noOption`, `unmet` (with `missing`).
 */
export function checkChoose(game, option) {
  const event = sceneEvent(game);
  if (!event) return { ok: false, reason: 'noScene' };
  if (!Number.isInteger(option) || !event.options[option]) return { ok: false, reason: 'noOption' };
  const missing = missingFor(event.options[option], eventContextOf(game));
  return missing.length ? { ok: false, reason: 'unmet', missing } : { ok: true };
}

/**
 * May the player take choice `choice` of the pick now (an index, or null
 * for nothing)? Changes nothing. Refusals: `noPick`, `noChoice`.
 */
export function checkPick(game, choice) {
  const pick = scenePick(game);
  if (!pick) return { ok: false, reason: 'noPick' };
  if (choice !== null && !(Number.isInteger(choice) && choice >= 0 && choice < pick.choices.length)) return { ok: false, reason: 'noChoice' };
  const c = choice === null ? null : pick.choices[choice];
  if (c?.proofInsight && (!game.scene.spoils || pick.pool !== 'master' || !heldProofs(game).includes(c.proofInsight))) return { ok: false, reason: 'noChoice' };
  if (c?.technique && !canTakeTechnique(game, c.technique)) return { ok: false, reason: 'noChoice' };
  if (c?.swap && !canTakeTechnique(game, c.swap)) return { ok: false, reason: 'noChoice' };
  if (c?.master && deckChoiceProblem(c, game)) return { ok: false, reason: 'noChoice' };
  return { ok: true };
}

/**
 * Take choice `choice` of the pick (checked; null takes nothing), then the
 * outcome's remaining effects. Returns `rewardPicked { at, poi, name,
 * event, pool, choice, picked, applied, found }` (`picked` the choice
 * taken, or null; `applied` what it and the remaining effects did, as for
 * `eventResolved`), then the events of what it gave (`cardFound`,
 * `relicFound`) and of the remaining effects.
 */
export function pickReward(game, choice) {
  const s = game.scene;
  const place = placeOf(game);
  const picked = choice === null ? null : s.pick.choices[choice];
  const head = { type: 'rewardPicked', ...place, event: s.id, pool: s.pick.pool, choice, picked: picked && JSON.parse(JSON.stringify(picked)), applied: [], found: {} };
  const events = [];
  // The way on (going deeper): into the room chosen, for more Wake, or out.
  if (s.pick.pool === 'rooms') {
    if (!picked) {
      game.scene = null;
      return [head];
    }
    s.delve.depth += 1;
    s.delve.seen.push(picked.room);
    // Entered: not offered again this expedition while other rooms fit (roomChoices).
    if (game.expedition?.tally) game.expedition.tally.rooms = [...(game.expedition.tally.rooms ?? []), picked.room];
    s.id = picked.room;
    s.stage = 'choose';
    s.pick = null;
    s.after = null;
    const before = game.expedition.wake;
    const woke = raiseWake(game, DELVE.wake, 'deeper');
    head.applied.push({ kind: 'room', event: picked.room, depth: s.delve.depth, wake: game.expedition.wake - before });
    return [head, ...woke];
  }
  if (picked) {
    const t = takeChoice(game, picked, { at: copy(s.at), poi: place.poi, name: place.name });
    head.applied.push(t.applied);
    for (const [id, n] of Object.entries(t.found)) head.found[id] = (head.found[id] ?? 0) + n;
    events.push(...t.events);
  } else if (s.spoils && s.pick.pool === 'technique') {
    // Skipping a post-fight technique rewards keeping a tight deck with a small recovery and Insight.
    const healed = Math.min(2, Math.max(0, game.player.maxHealth - game.player.health));
    game.player.health += healed;
    if (game.progress) game.progress.insight = (game.progress.insight ?? 0) + 2;
    head.applied.push({ kind: 'skipSpoils', heal: healed, insight: 2 });
  }
  // The trade: a technique just taken from a plain fight can push a gear card out of the deck (see the header).
  if (s.trade) {
    const taken = !!picked && s.pick.pool === 'technique';
    delete s.trade;
    const trade = taken ? tradePick(game) : null;
    if (trade) {
      s.pick = trade;
      return [head, ...events, { type: 'tradeOffered', at: copy(s.at), technique: picked.technique }];
    }
  }
  // The spoils of a fight outside any scene: a mastery pick next if a guard fell (and the deck holds something
  // to master, the technique just taken included), else nothing more to do.
  if (s.spoils) {
    const next = s.master ? masteryPick(game, s) : null;
    if (next) {
      delete s.master;
      s.pick = next;
      return [head, ...events, { type: 'masteryOffered', at: copy(s.at) }];
    }
    game.scene = null;
    return [head, ...events];
  }
  const { option, outcome, from } = s.after;
  s.stage = 'choose';
  s.after = null;
  s.pick = null;
  const effects = EVENTS.byId[s.id].options[option].outcomes[outcome].effects;
  return [head, ...events, ...applyEffects(game, effects, from, { option, outcome }, head)];
}

/** Where the scene is, as its events say it: the site, or (W07) `poi: 'travel'` named by the event. */
const placeOf = (game) => {
  const s = game.scene;
  if (s.spoils) return { at: copy(s.at), poi: 'battle', name: 'After the fight' };
  if (s.travel) return { at: copy(s.at), poi: 'travel', name: EVENTS.byId[s.id].title };
  if (s.lead) return { at: copy(s.at), poi: 'lead', name: leadDef(s.lead).name };
  const poi = game.world.poiAt(s.at);
  return { at: copy(s.at), poi: poi.type, name: poi.name };
};

/**
 * Take option `option` (checked). Returns the events: `eventResolved
 * { at, poi, name, event, option, label, outcome, text, chain, applied, found }`
 * first (`applied`: what each effect did, see applyEffects; `found`: the
 * items it gave), then those of its effects (`cardFound`, `blueprintLearned`,
 * `discovered`, `enemySpawned`, `battleStarted`, `defeated`).
 */
export function chooseOption(game, option) {
  const s = game.scene;
  const event = eventFor(game, s);
  // A door: the ring's own watchword takes the first outcome, any other the second (and shuts it).
  const speak = event.options[option]?.speak;
  const right = speak === undefined ? null : doorChoices(game, s.at).answer === speak;
  const r = resolveOption(event, option, eventContextOf(game), right === null ? sceneHash(game, s, 1 + s.step) : right ? 0 : 1);
  if (!r.ok) throw new Error(`a checked scene option was refused (${r.reason})`);
  // A door left be: nothing is spent and the Wake does not settle (nothing was given up). It waits, on the map.
  if (event.puzzle === 'door' && speak === undefined) {
    const head = {
      type: 'eventResolved', ...placeOf(game), event: s.id, option, label: event.options[option].label,
      outcome: r.outcome, text: r.text, chain: r.chain, applied: [{ kind: 'doorLeft' }], found: {}, door: 'left',
    };
    shutDoor(game, s.at);
    game.changes.reopenPoi(s.at);
    game.scene = null;
    if (game.interior) game.interior.opened = []; // (nothing walked: the place is as it was)
    return [head, ...putOutOfInterior(game, { leftBe: true })];
  }
  if (right === false) {
    shutDoor(game, s.at);
    // A door that shut is the end of the place: there is no way further in past it (endRoom).
    delete s.delve;
    sealInterior(game);
  }
  if (right === true) openDoor(game, s.at);
  s.step += 1;
  const effects = event.options[option].outcomes[r.outcome].effects;
  if (s.nook !== undefined) nookChosen(game, s, effects);
  const head = {
    type: 'eventResolved', ...placeOf(game), event: s.id, option, label: event.options[option].label,
    outcome: r.outcome, text: r.text, chain: r.chain, applied: [], found: {},
    ...(right === null ? {} : { door: right ? 'opened' : 'shut' }),
  };
  const events = [head, ...applyEffects(game, effects, 0, { option, outcome: r.outcome }, head)];
  if (s.nook !== undefined && !effects.length) nookLeft(game, s);
  // Said last, after what it cost: the door is on the map, to be tried again (systems/script.js doorsToTry).
  if (right === false) head.applied.push({ kind: 'doorShut' });
  return events;
}

/**
 * After a battle the scene started (systems/battleFlow.js endBattle, with
 * its outcome): won, the outcome's remaining effects apply (an
 * `eventContinued { at, poi, name, event, applied, found }` event, then
 * theirs); fled or lost, the scene ends (`eventAbandoned { at, poi, name,
 * event, outcome }`).
 */
export function continueScene(game, outcome, { reward = null } = {}) {
  const s = game.scene;
  if (!s || s.stage !== 'battle') return [];
  const { option, outcome: picked, from } = s.after;
  const place = placeOf(game);
  if (outcome !== 'won') {
    game.scene = null;
    return [{ type: 'eventAbandoned', ...place, event: s.id, outcome }];
  }
  // The spoils first: the pick waits with `after` still naming the battle, and pickReward goes on from there.
  const drawn = spoilsPick(game, s.at, reward);
  if (drawn) {
    s.stage = 'pick';
    s.pick = drawn.pick;
    if (!reward) s.trade = true;
    return [{ type: 'spoilsOffered', at: copy(s.at), pool: 'technique', ...(reward ? { elite: true, reward } : {}), ...(drawn.pity ? { pity: true } : {}) }];
  }
  s.stage = 'choose';
  s.after = null;
  s.pick = null;
  const head = { type: 'eventContinued', ...place, event: s.id, applied: [], found: {} };
  const effects = EVENTS.byId[s.id].options[option].outcomes[picked].effects;
  return [head, ...applyEffects(game, effects, from, { option, outcome: picked }, head)];
}

/** A free hex beside `h` for a new enemy, else one beside a neighbour of the player, else null. */
function roomBeside(game, h, salt) {
  return freeNeighbour(game, h, salt) ?? freeNeighbour(game, game.player.position, salt + 1);
}

/**
 * Apply `effects` from index `from` on, recording what each did in
 * `head.applied` (and items given in `head.found`):
 *   `{ kind: 'items', items }`, `{ kind: 'heal' | 'damage', amount }`,
 *   `{ kind: 'reward', pool, offered }` (a pick of `offered` choices is up),
 *   `{ kind: 'card', card, left? }`, `{ kind: 'blueprint', blueprint }` (null: nothing left to learn),
 *   `{ kind: 'relic', relic, slotted }` (`slotted` null: carried already, nothing found),
 *   `{ kind: 'reveal', mapped }`, `{ kind: 'spawn', enemy, at }` (`at` null: no room),
 *   `{ kind: 'battle', enemies }` (empty: no room, no fight);
 * and, once a pick is taken, the choice's own (systems/rewards.js takeChoice).
 * Stops at a battle or a pick (the rest waits for it) or a defeat.
 * @returns {object[]} the effects' own events
 */
/**
 * The tier a scene's reward picks draw from: its site's distance tier, or
 * W13, at a gated site (systems/tools.js isGated: reached only with the
 * Raft or the Picks), the next tier out (the Deep Frontier's own at most).
 * A keep behind water or mountains (world/keepMoats.js) is no richer for it: its keeper pays.
 * Travel scenes and lead sites use their tier as it is.
 */
export function rewardTierOf(game, s) {
  const tier = tierOf(game.world, s.at);
  // A gated site, a deeper room, a site searched at Surging+, or an anomaly heart in a storm is a tier richer.
  const poi = !s.travel && !s.lead && !s.spoils ? game.world.poiAt?.(s.at) : null;
  const stormAnomaly = poi?.type === 'anomaly' && weatherOf(game).kind === 'storm' ? 1 : 0;
  const richer = (poi && isGated(game.world, s.at) && !game.world.moatAt?.(s.at) ? 1 : 0)
    + (s.delve && s.delve.depth >= DELVE.richFrom ? 1 : 0)
    + (!s.travel && !s.spoils ? bandRewardBonus(game) : 0)
    + stormAnomaly;
  return TIER_IDS[Math.min(TIER_IDS.indexOf(tier) + richer, TIER_IDS.length - 1)];
}

function applyEffects(game, effects, from, ref, head) {
  const s = game.scene;
  const p = game.player;
  const where = placeOf(game);
  const place = { q: s.at.q, r: s.at.r, type: where.poi, name: where.name };
  const events = [];
  const gain = (items) => {
    const { taken, left } = takeItems(p.inventory, items); // what doesn't fit is left behind, and said so
    for (const [id, n] of Object.entries(taken)) head.found[id] = (head.found[id] ?? 0) + n;
    const full = packFullEvent(left, s.at);
    if (full) events.push(full);
  };
  const learn = (u32) => {
    const id = pickBlueprint(game, tierIndexOf(game.world, s.at), u32);
    if (id) events.push(learnBlueprint(game, id, place));
    return id;
  };
  const salt = (i) => sceneHash(game, s, 1000 + s.step * 16 + i);
  let chain = null;
  for (let i = from; i < effects.length; i++) {
    const [kind, v] = Object.entries(effects[i])[0];
    switch (kind) {
      case 'reward': {
        // W04: a pick of 1 of 3; the rest of the outcome waits for it.
        const base = 0x10000 + s.step * 1024 + i * 128;
        const choices = drawPick(game, v, rewardTierOf(game, s), (n) => sceneHash(game, s, base + n));
        head.applied.push({ kind, pool: v, offered: choices.length });
        if (!choices.length) break;
        s.stage = 'pick';
        s.pick = { pool: v, choices };
        s.after = { option: ref.option, outcome: ref.outcome, from: i + 1 };
        return events;
      }
      case 'relic': {
        if (carriesRelic(game, v)) { head.applied.push({ kind, relic: v, slotted: null }); break; }
        const e = gainRelic(game, v, where);
        events.push(e);
        head.applied.push({ kind, relic: v, slotted: e.slotted });
        break;
      }
      case 'items': {
        const given = {};
        for (const [id, n] of Object.entries(v)) {
          if (n > 0) given[id] = n;
          else removeItem(p.inventory, id, -n);
        }
        // W06: at Breaking, what a site gives is doubled.
        const more = bandItems(game, given);
        for (const [id, n] of Object.entries(more)) gain({ [id]: n });
        const items = { ...v, ...more };
        head.applied.push({ kind, items });
        break;
      }
      case 'wake': {
        const before = game.expedition.wake;
        events.push(...raiseWake(game, v, 'event'));
        head.applied.push({ kind, amount: game.expedition.wake - before });
        break;
      }
      // Leaving a site be (LEAVE_OPTION): told as a change of Wake.
      case 'settle': {
        const before = game.expedition.wake;
        events.push(...settleWake(game, v, 'leave'));
        head.applied.push({ kind: 'wake', amount: game.expedition.wake - before });
        break;
      }
      case 'heal': {
        const amount = Math.max(0, Math.min(v, p.maxHealth - p.health));
        p.health += amount;
        head.applied.push({ kind, amount });
        break;
      }
      case 'damage': {
        const amount = Math.min(v, p.health);
        p.health -= amount;
        head.applied.push({ kind, amount });
        if (p.health <= 0) {
          game.scene = null;
          events.push(defeat(game, null));
          return events;
        }
        break;
      }
      case 'card': {
        const e = findCard(game, v, where);
        events.push(e);
        head.applied.push({ kind, card: v, ...(e.left ? { left: true } : {}) });
        break;
      }
      case 'blueprint':
        head.applied.push({ kind, blueprint: learn(salt(i)) });
        break;
      case 'glyph': {
        // A glyph of the wardens' script, known for good (systems/script.js).
        const e = learnGlyph(game, salt(i), where);
        if (e) events.push(e);
        head.applied.push({ kind, glyph: e ? e.glyph : null });
        break;
      }
      case 'inscription': {
        // The inscription here, copied into the journal as it is seen.
        const c = copyInscription(game, s.at, where);
        events.push(...c.events);
        head.applied.push({ kind, ring: c.ring, already: c.already });
        break;
      }
      case 'teach': {
        // A technique learned for good: it can turn up after fights from now on (systems/deck.js).
        const e = teachTechnique(game, tierIndexOf(game.world, s.at), salt(i), where);
        if (e) events.push(e);
        head.applied.push({ kind, technique: e ? e.technique : null });
        break;
      }
      case 'reveal': {
        const { newly } = game.memory.reveal(s.at, v);
        head.applied.push({ kind, mapped: newly.length });
        events.push(...discoverIn(game, newly));
        // From a lookout the lair of the country's lord can be made out, however far (systems/lords.js).
        const from = game.world.poiAt?.(s.at);
        if (from?.type === 'lookout') events.push(...sightLair(game, from.country));
        break;
      }
      case 'study': {
        // W11: an anomaly kind is studied.
        const studied = studyAnomaly(game, v, s.at);
        head.applied.push({ kind, anomaly: v, already: studied.length === 0 });
        events.push(...studied);
        break;
      }
      case 'lore': {
        // W12: a fragment, kept for good.
        const read = learnLore(game, v, where);
        head.applied.push({ kind, lore: v, already: read.length === 0 });
        events.push(...read);
        break;
      }
      case 'lead': {
        // W12: the lead's site is placed and its circle marked.
        const given = giveLead(game, v, where);
        head.applied.push({ kind, lead: v, placed: given.placed, already: given.already });
        events.push(...given.events);
        break;
      }
      case 'spawn': {
        const h = roomBeside(game, s.at, salt(i));
        if (!h) { head.applied.push({ kind, enemy: v, at: null }); break; }
        const e = addTransient(game, v, h, 'hunting');
        head.applied.push({ kind, enemy: v, at: copy(h) });
        events.push({ type: 'enemySpawned', id: e.id, enemy: e.type, at: copy(h), transient: true, pair: false });
        break;
      }
      case 'battle': {
        const foes = [];
        v.enemies.forEach((type, j) => {
          const h = roomBeside(game, p.position, salt(i) + j);
          if (h) foes.push(addTransient(game, type, h, 'hunting'));
        });
        // With every seal broken (systems/keepers.js) a guardian comes to its fight already failing.
        for (const e of foes) {
          if (!ENEMY_TYPES[e.type].guardian) continue;
          const health = wardenHealth(game, e.maxHealth);
          if (health >= e.health) continue;
          e.health = health;
          events.push({ type: 'guardianFailing', id: e.id, enemy: e.type, health, maxHealth: e.maxHealth });
        }
        head.applied.push({ kind, enemies: foes.map((e) => e.type) });
        // No room for a guardian: nothing of what beating it gives is given.
        if (foes.length < v.enemies.length && v.enemies.some((type) => ENEMY_TYPES[type].guardian)) {
          for (const e of foes) game.enemies.remove(e);
          head.applied[head.applied.length - 1].enemies = [];
          game.scene = null;
          return events;
        }
        if (!foes.length) break;
        s.stage = 'battle';
        s.after = { option: ref.option, outcome: ref.outcome, from: i + 1 };
        events.push(...startBattle(game, foes));
        return events;
      }
      case 'home':
        head.applied.push({ kind });
        events.push(...returnHome(game));
        break;
      case 'pass': {
        // The pass is opened for good: its site is spent now, not when its scene was opened.
        const poi = game.world.poiAt(s.at);
        const left = poi.uses - game.changes.poiUsesTaken(poi);
        if (left > 0) game.changes.recordPoiUse(poi, left);
        head.applied.push({ kind });
        events.push({ type: 'passOpened', at: copy(s.at), poi: poi.type, name: poi.name, guardian: POI_TYPES[poi.type].guardian });
        break;
      }
      case 'lift': {
        // Heartfall: the Heart is lifted and the site spent; its field begins to wake (systems/heartfall.js).
        const poi = game.world.poiAt(s.at);
        const left = poi.uses - game.changes.poiUsesTaken(poi);
        if (left > 0) game.changes.recordPoiUse(poi, left);
        const lifted = liftHeart(game, s.at);
        head.applied.push({ kind, heart: lifted[0].kind, rank: lifted[0].rank });
        events.push(...lifted);
        break;
      }
      case 'chain':
        chain = v;
        break;
      default:
        throw new Error(`effect ${kind} is not applied yet`);
    }
  }
  if (chain) {
    s.id = chain;
    s.stage = 'choose';
    s.after = null;
    s.pick = null;
  } else if (effects.some((e) => 'settle' in e)) {
    game.scene = null; // left be: no way on, the site is done with
    events.push(...putOutOfInterior(game, { leftBe: true })); // (and from inside a walked cave, the wanderer is out of it)
  } else endRoom(game, events);
  return events;
}

// ---------------------------------------------------------------- saves

const isPlain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isNat = (v) => Number.isSafeInteger(v) && v >= 0;

/** The follow-ups event `id` can chain to, directly or through another follow-up. */
function chainsFrom(id) {
  const found = new Set();
  const queue = [id];
  while (queue.length) {
    const event = EVENTS.byId[queue.pop()];
    for (const o of event?.options ?? []) {
      for (const out of o.outcomes) {
        for (const e of out.effects) {
          if (e.chain && !found.has(e.chain)) { found.add(e.chain); queue.push(e.chain); }
        }
      }
    }
  }
  return found;
}

/**
 * Problem with a saved pick's choices (W04), or null: 1 to the most a pick
 * can offer, each a well-formed choice (systems/rewards.js), none twice,
 * and no relic the player already carries.
 */
function choicesProblem(choices, game, guard = false, sentry = false) {
  if (!Array.isArray(choices) || choices.length < 1 || choices.length > PICK_SIZE + RELIC_IDS.length) return 'the pick must offer 1 or more choices';
  const seen = new Set();
  let offeredInsight = false;
  for (const c of choices) {
    const kind = choiceKind(c);
    if (kind === 'proofInsight') {
      if (!guard || offeredInsight || !heldProofs(game).includes(c.proofInsight)) return 'only one proven technique in the deck can offer insight at a guard';
      offeredInsight = true;
    } else if (kind === 'items') {
      const entries = isPlain(c.items) ? Object.entries(c.items) : [];
      if (!entries.length || entries.some(([item, n]) => !itemDef(item) || !Number.isSafeInteger(n) || n < 1)) return 'a pick choice holds impossible items';
    } else if (kind === 'card') {
      if (!isChargedCard(c.card)) return 'a pick choice holds an unknown card';
    } else if (kind === 'relic') {
      if (!relicDef(c.relic)) return 'a pick choice holds an unknown relic';
      if (carriesRelic(game, c.relic)) return 'a pick offers a relic already carried';
    } else if (kind === 'silver') {
      if (!sentry || !Number.isSafeInteger(c.silver) || c.silver < 1 || c.silver > 40) return 'a pick offers silver that no sentry pays';
    } else if (kind === 'swap') {
      const dp = !sentry ? 'a swap is only offered by a sentry' : c.swap === c.for ? 'a pick swaps a card for itself'
        : deckChoiceProblem({ technique: c.swap }, game) ?? deckChoiceProblem({ cut: c.for }, game);
      if (dp) return dp;
    } else {
      const dp = deckChoiceProblem(c, game);
      if (dp) return dp;
    }
    const key = JSON.stringify(c);
    if (seen.has(key)) return 'a pick offers the same choice twice';
    seen.add(key);
  }
  return null;
}

/**
 * Does a restored scene fit the rest of the restored game? A problem
 * (string) or null. It needs an active expedition, a site in reach whose
 * event is recorded, a known event that can appear there, a battle
 * under way exactly when it waits for one (`after` naming a battle
 * effect), and a pick exactly when it waits for one (W04: `after` naming
 * a reward effect of the pick's pool). Saves from before W04 have no
 * `pick` (read as null).
 */
export function sceneProblem(scene, game) {
  if (scene === null) return null;
  if (!isPlain(scene)) return 'the scene must be an object or null';
  if (game.expedition?.status !== 'active') return 'a scene is saved between expeditions';
  const { at, id, step, stage, after } = scene;
  if (!isPlain(at) || !Number.isSafeInteger(at.q) || !Number.isSafeInteger(at.r)) return 'the scene has no site';
  if (id === 'stairDescent' || id === 'stairOpen') {
    if (stage !== 'choose' || !game.world.pass || !hexEquals(game.world.pass.at, at) || !game.changes.poiUsesTaken(at)) return 'the stair is not open';
  }
  if (scene.landing !== undefined && (id !== 'stairDescent' || !isNat(scene.landing) || scene.landing >= STAIR_LANDINGS.length)) return 'invalid stair landing';
  const pick = scene.pick ?? null;
  // The trade waits only behind a technique pick (see the header).
  if (scene.trade !== undefined && (scene.trade !== true || stage !== 'pick' || !isPlain(pick) || pick.pool !== 'technique' || scene.master !== undefined)) return 'the scene’s trade is malformed';
  if (scene.spoils !== undefined) {
    // The spoils of a fight outside any scene: a technique pick where the player stands, and nothing else.
    if (scene.spoils !== true || !Number.isSafeInteger(scene.key) || scene.key < 0 || scene.key > 0xffffffff) return 'the spoils scene is malformed';
    if (id !== null || step !== 0 || stage !== 'pick' || after !== null) return 'the spoils scene is malformed';
    if (!game.world.has(at) || game.battle) return 'the spoils scene is out of place';
    if (scene.master !== undefined && scene.master !== true) return 'the spoils scene is malformed';
    // (A mastery pick comes after the technique pick, so none is still owed while it is up.)
    // (A lone beast's supplies, a technique, the trade for it, or the mastery pick; a mastery still owed waits behind a technique pick only.)
    if (!isPlain(pick) || !(['technique', 'satchel', 'cut'].includes(pick.pool) || (pick.pool === 'sentry' && game.ship?.shore) || (pick.pool === 'master' && scene.master === undefined))) return 'the spoils scene’s pick is malformed';
    if (scene.master !== undefined && pick.pool !== 'technique') return 'the spoils scene’s pick is malformed';
    if (scene.guardId !== undefined && !game.enemies.list.some((e) => e.id === scene.guardId && e.site && e.health <= 0)) return 'invalid guard in spoils';
    return choicesProblem(pick.choices, { ...game, scene }, pick.pool === 'master', pick.pool === 'sentry');
  }
  const event = Object.hasOwn(EVENTS.byId, id) ? EVENTS.byId[id] : null;
  // (A nook's scene is checked against the place it is in by systems/mechanisms.js mechanismsProblem.)
  if ((scene.nook !== undefined) !== INSIDE_EVENTS.some((e) => e.id === id)) return 'the scene is not of a nook, or its nook is missing';
  // Going deeper: only at a site with rooms, and within them.
  if (scene.delve !== undefined) {
    const d = scene.delve;
    const poi = scene.travel === undefined && scene.lead === undefined ? game.world.poiAt(at) : null;
    if (!poi || !isPlain(d) || !Number.isSafeInteger(d.depth) || d.depth < 1 || d.max !== roomsOf(game, poi) || d.depth > d.max) return 'the scene’s rooms do not fit its site';
    // The scene is in the last room met, or in a follow-up that room chains to.
    if (!Array.isArray(d.seen) || d.seen.length !== d.depth || d.seen.some((x) => !EVENTS.byId[x]?.sites.includes(poi.type)) || !(d.seen.at(-1) === id || chainsFrom(d.seen.at(-1)).has(id))) return 'the scene’s rooms are not rooms of its site';
  }
  if (scene.travel !== undefined) {
    // W07: a travel event happens where the player stood; there is no site.
    if (scene.travel !== true || !Number.isSafeInteger(scene.key) || scene.key < 0 || scene.key > 0xffffffff) return 'the travel scene is malformed';
    if (!game.world.has(at)) return 'the travel scene is off the map';
    if (!event || !event.sites.includes('travel')) return 'the scene names an event that cannot be there';
  } else if (scene.lead !== undefined) {
    // W12: a lead's site, searched (so done) and in reach.
    const lead = leadAt(game, at);
    if (!lead || lead.id !== scene.lead || !lead.done) return 'the lead scene is not at a searched lead site';
    if (!event || event.id !== leadDef(lead.id).event) return 'the scene names an event that cannot be there';
    if (hexDistance(at, game.player.position) > 1) return 'the scene is out of reach';
  } else {
    const poi = game.world.poiAt(at);
    if (!poi || !game.changes.siteEvent(at)) return 'the scene is not at a site with an event';
    if (!event || !event.sites.includes(poi.type)) return 'the scene names an event that cannot be there';
    // (A pass is spent only when its guardian falls, part-way through its scene.)
    // (…and a field's heart only when its Heart is lifted.)
    if (!keepsUntilTaken(poi) && game.changes.poiUsesTaken(at) !== poi.uses) return 'the scene is at a site not yet used';
    if (hexDistance(at, game.player.position) > 1) return 'the scene is out of reach';
  }
  if (!isNat(step)) return 'the scene step must be a whole number';
  if (stage === 'choose') {
    if (after !== null || pick !== null) return 'a scene waiting for a choice has nothing pending';
    if (game.battle) return 'a battle is under way in a scene that waits for a choice';
    return null;
  }
  if (stage === 'pick') {
    if (game.battle) return 'a battle is under way in a scene that waits for a pick';
    if (isPlain(pick) && pick.pool === 'rooms') {
      // The way on: rooms of this site not yet met in it, and nothing pending.
      const d = scene.delve;
      if (!d || after !== null || d.depth >= d.max) return 'the way on is offered where there is none';
      const poi = game.world.poiAt(at);
      if (!Array.isArray(pick.choices) || pick.choices.length < 1 || pick.choices.length > DELVE.choices) return 'the way on must offer rooms';
      const rooms = pick.choices.map((c) => (isPlain(c) && Object.keys(c).length === 1 ? c.room : null));
      if (rooms.some((x) => !EVENTS.byId[x]?.sites.includes(poi.type) || d.seen.includes(x)) || new Set(rooms).size !== rooms.length) return 'the way on offers rooms that are not this site’s';
      return null;
    }
    if (!isPlain(pick) || !PICK_POOL_IDS.includes(pick.pool)) return 'the scene’s pick is malformed';
    const effects = isPlain(after) ? event.options[after.option]?.outcomes[after.outcome]?.effects : null;
    // A pick follows its reward effect, or (the spoils) a battle effect, with a technique pick.
    // (…or the trade for the technique just taken: a cut.)
    const fits = (e) => e.reward === pick.pool || ('battle' in e && (pick.pool === 'technique' || pick.pool === 'cut'));
    if (!effects || !isNat(after.from) || after.from < 1 || after.from > effects.length || !fits(effects[after.from - 1])) {
      return 'the scene’s pending effects do not fit its event';
    }
    return choicesProblem(pick.choices, game);
  }
  if (stage !== 'battle') return 'unknown scene stage';
  if (pick !== null) return 'a scene waiting for a battle has a pick up';
  if (!game.battle) return 'the scene waits for a battle that is not under way';
  const effects = isPlain(after) ? event.options[after.option]?.outcomes[after.outcome]?.effects : null;
  if (!effects || !isNat(after.from) || after.from < 1 || after.from > effects.length || !('battle' in effects[after.from - 1])) {
    return 'the scene’s pending effects do not fit its event';
  }
  return null;
}

/** The save form of a scene (plain data), or null. */
export const serializeScene = (scene) => (scene ? JSON.parse(JSON.stringify(scene)) : null);
