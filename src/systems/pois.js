/**
 * Points of interest: what is where (baseline plus world changes), discovery,
 * what is in reach, whether an interaction is allowed, and what it does.
 *
 * Discovery: a POI is discovered when its hex first becomes known, by sight
 * (the turn pipeline passes each step's newly seen hexes to `discoverIn`)
 * or by knowledge (a shrine maps the land around it). A `discovered` event
 * goes to the log and the journal, and sighting one interrupts travel.
 * Being discovered is therefore "its hex is mapped", or (W05) "it has been
 * sighted from afar" (systems/sighting.js: map memory pins it), whichever
 * came first; `sightIn` discovers what the player can sight from where
 * they stand (`discovered` with `sighted: true`), and `discoverIn` skips a
 * site already sighted, so each is discovered once.
 *
 * W05: when a site that holds events (systems/sites.js) is discovered, its
 * event is drawn and recorded then (`noteSiteEvent`), so its hint can be
 * shown before the player gets there; the `discovered` event names it
 * (`event: id`).
 *
 * Interaction: one `interact` action (src/core/actions.js), one turn, from
 * the POI's hex or a neighbour (INTERACT_REACH, as for gathering). Each use
 * is recorded in the persistent world changes; a POI with no uses left is
 * searched / opened / read for good. What a use yields is fixed by the world
 * seed (poiPlacement.rollFindEntry) and the POI's distance tier (G10), not
 * chosen at the time. Since G12 a find may be a charged card (into the
 * pouch, or left behind if it is full: a `cardFound` event follows) or a
 * blueprint (a `blueprintLearned` event, systems/blueprints.js); reading a
 * shrine may also teach a blueprint. Which blueprint depends on those
 * already known, so it is picked when learned, by a seeded hash.
 *
 * Since W03 a site with an event (systems/sites.js: the ruins of the Inner
 * and Mid Wilds) opens its scene instead of rolling a find: the use spends
 * the site, and the `interacted` event names the event (`event: id`) and
 * finds nothing itself. What the scene gives comes with its choices.
 *
 * The pass (data/pois.js `pass`): known from the first day (`knowPass`:
 * pinned on the map like a sighted site), it is used from beside it like
 * any site, but opening its scene spends nothing (systems/sites.js
 * openPassScene): it is `held` until its guardian falls, and open after.
 *
 * Guards (data/guards.js): a site may be held by an enemy standing beside
 * it. While its guard lives, using the site starts the fight with it
 * instead (a `guardChallenged` event, then the battle's): nothing of the
 * site is used, and no site Wake is paid (systems/wake.js). With the guard
 * down, the site is used like any other. `poiState` names the guard and
 * how it reads against the player now (systems/threat.js), once the hex it
 * stands on is on the map.
 *
 * A cave or a ruin (systems/interior.js) is walked into instead: using it puts the
 * wanderer inside (`interiorEntered`), and its scene opens, and the site is
 * spent, when its first chamber is stepped into.
 *
 * Simulation only (no DOM).
 */
import { POI_TYPES } from '../data/pois.js';
import { rollFindEntry, shrineLesson, findBlueprintPick } from '../world/poiPlacement.js';
import { lootItems, lootKind } from '../data/items.js';
import { hexDistance, hexEquals, hexNeighbor, hexesInRange, DIRECTIONS } from '../world/hex.js';
import { takeItems, packFullEvent } from './inventory.js';
import { tierOf, tierIndexOf } from '../world/tiers.js';
import { findCard } from './pouch.js';
import { pickBlueprint, learnBlueprint } from './blueprints.js';
import { siteEventOf, openScene, openPassScene, noteSiteEvent, keepsUntilTaken } from './sites.js';
import { touchWaystone, isAttuned } from './waystones.js';
import { siteInSight } from './sighting.js';
import { bandItems } from './bands.js';
import { MASTERY, SHIFT } from '../data/expeditionTuning.js';
import { SIGHTING } from '../data/sighting.js';
import { siteGuards } from './enemies.js';
import { canGrowMastery, masteryLeft, heldProofs } from './deck.js';
import { threatOf } from './threat.js';
import { startBattle } from './battleFlow.js';
import { SITE_TERMS, termsInForce } from '../data/battleModifiers.js';
import { hasTool, toolsOf } from './tools.js';
import { heartStateOf } from './heartfall.js';
import { crackedSeals, inKeep, keeperMark, keeperRage, keepersOf, sealsOf } from './keepers.js';
import { countryDef } from '../data/countries.js';
import { isWalkedInto, enterInterior, insideKindOf } from './interior.js';

/**
 * Has the player opened enough sites of `type` to read one from afar (its event's own hint)?
 * A kind never seen from afar (a chest: data/sighting.js) is found underfoot, so it is always plain.
 */
export const isFamiliar = (game, type) => !Object.hasOwn(SIGHTING, type) || (game.progress?.familiar?.[type] ?? 0) >= SHIFT.familiar;

/** Hexes away from a POI that the player may use it from. */
export const INTERACT_REACH = 1;

/**
 * @typedef {{ q: number, r: number }} Hex
 * @typedef {{ at: Hex, poi: { q: number, r: number, type: string, name: string, uses: number },
 *   def: object, used: number, left: number }} PoiState
 */

/**
 * The POI at `h` as it is now, or null if there is none. Ignores fog: the
 * UI asks only about mapped hexes.
 * @returns {PoiState | null}
 */
export function poiState(game, h) {
  const poi = game.world.poiAt ? game.world.poiAt(h) : null;
  if (!poi) return null;
  const used = game.changes.poiUsesTaken(h);
  // W05: the event recorded for it (its hint is shown before it is used), or null.
  const event = game.changes.siteEvent(h)?.id ?? null;
  // W09: whether a waystone is attuned.
  const attuned = poi.type === 'waystone' ? isAttuned(game, poi) : undefined;
  return {
    at: { q: poi.q, r: poi.r }, poi, def: POI_TYPES[poi.type], used, left: Math.max(0, poi.uses - used), event,
    familiar: isFamiliar(game, poi.type), ...(attuned !== undefined ? { attuned } : {}),
    // A held site: who holds it, and how the fight reads now (once the guard's own hex is on the map).
    ...guardOf(game, poi),
    // A fallen keep: the keeper of one of the stair's seals that holds it still (known from the first day: `knowKeeps`).
    ...keeperAt(game, poi),
    ...needsOf(game, poi),
    // A pass is held by its guardian until it is opened.
    // (`foot`: where its stair comes up to it, so its model can face that way.)
    ...(POI_TYPES[poi.type].effect === 'pass' ? { held: poi.uses - used > 0, foot: game.world.pass?.foot ?? null, cracked: crackedSeals(game), seals: sealsOf(game) } : {}),
    // Heartfall: a field's heart, by its kind, and how its Heart is now (sleeping, lit or blazing: systems/heartfall.js).
    ...(poi.type === 'anomaly' ? { kind: game.world.anomalyFieldAt?.(poi)?.kind ?? null, heart: heartStateOf(game) } : {}),
    // A cave that is walked into when it is used (systems/interior.js): its button says Enter.
    ...(isWalkedInto(game, poi) ? { enters: true } : {}),
    // A cave walked and spent: how far in the wanderer went, as the journal has it.
    ...(insideKindOf(poi.type) && used >= poi.uses ? walkedOf(game, poi) : {}),
  };
}

/** `{ walked: { entered, rooms, sealed } }` for a cave the journal says was walked (its latest `interiorWalked`), else `{}`. */
function walkedOf(game, poi) {
  const entries = game.journal?.entries ?? [];
  for (let i = entries.length - 1; i >= 0; i--) {
    const e = entries[i];
    if (e.type === 'interiorWalked' && e.at.q === poi.q && e.at.r === poi.r) return { walked: { entered: e.entered, rooms: e.rooms, sealed: !!e.sealed } };
  }
  return {};
}

/**
 * `{ guard: { id, type, elite, health, maxHealth, threat, masters } }` for a site whose guard stands on
 * mapped ground, else `{}`. A keeper is known once its gate is mapped.
 * `masters`: there is room for a proof or a technique to rank up.
 * A proof already in the deck can earn insight even with all places taken.
 */
function guardOf(game, poi) {
  const e = siteGuards(game, poi)[0];
  if (!e || !game.memory?.isKnown?.(inKeep(e) ? poi : e.position)) return {};
  const masters = canGrowMastery(game, poi);
  // `terms`: what the place does to the fight (data/battleModifiers.js), told before it is chosen.
  return { guard: {
    id: e.id, type: e.type, elite: e.elite ? [...e.elite] : null, health: e.health, maxHealth: e.maxHealth, threat: threatOf(game, e),
    pouch: (game.player.pouch ?? []).reduce((n, c) => n + c.charges, 0), masters, ...(masters && !masteryLeft(game) ? { rankOnly: true } : {}),
    ...(heldProofs(game).length ? { proofInsight: MASTERY.proofInsight } : {}),
    terms: termsInForce(SITE_TERMS[poi.type] ?? [], toolsOf(game)),
  } };
}

/** A keep retains its architecture after the seal above its door has broken. */
function keeperAt(game, poi) {
  if (poi.type !== 'ruins') return {};
  const e = keepersOf(game).find((k) => k.site.q === poi.q && k.site.r === poi.r);
  return e ? { hall: keeperMark(e.type), ...(e.health > 0 ? { keeper: e.type, startingRage: keeperRage(game, e) } : {}) } : {};
}

/** `{ needs: tool }` for a keep behind water or mountains, or a site they cut off (world/keepMoats.js), whose tool the player has not made yet, else `{}`. */
export function needsOf(game, h) {
  const ring = game.world.moatAt?.(h);
  return ring && [ring.keep, ...ring.pocket].some((x) => hexEquals(x, h)) && !hasTool(game, ring.tool) ? { needs: ring.tool } : {};
}

/** The `discovered` event for `poi`, drawing its site event first (W05). */
function discovered(game, p, sighted) {
  const from = game.player.position;
  const event = noteSiteEvent(game, p);
  return {
    type: 'discovered', at: { q: p.q, r: p.r }, poi: p.type, name: p.name, from: { q: from.q, r: from.r },
    ...(sighted ? { sighted: true } : {}), ...(event ? { event } : {}),
    // Until its kind is familiar, only what any such place looks like is told (ui/poiText.js).
    ...(isFamiliar(game, p.type) ? {} : { familiar: false }),
  };
}

/**
 * The pass is known from the first day (core/game.js createGame): pinned
 * on the map as a sighted site is, with its scene's hint. Returns its
 * `discovered` event (`sighted` and `known`), or nothing: no pass in this
 * world, or it is on the map already.
 */
export function knowPass(game) {
  const at = game.world.pass?.at;
  const poi = at ? game.world.poiAt(at) : null;
  if (!poi || !game.memory.markSighted || game.memory.isKnown(at) || game.memory.isSighted(at)) return [];
  if (!game.changes.siteEvent(poi)) game.changes.recordSiteEvent(poi, POI_TYPES[poi.type].event, game.expedition?.number ?? 1);
  game.memory.markSighted(at);
  return [{ ...discovered(game, poi, true), known: true }];
}

/**
 * The keeps of the keepers of the stair's seals are known from the first
 * day too (core/game.js createGame; systems/keepers.js): each is pinned on
 * the map as a sighted site is. Returns their `discovered` events
 * (`sighted`, `known`, and `keep`: the keeper's type), the nearest first;
 * none for a keep already on the map.
 */
export function knowKeeps(game) {
  if (!game.memory.markSighted || !game.world.poiAt) return [];
  const from = game.player.position;
  const keeps = keepersOf(game).filter((k) => k.health > 0).map((k) => ({ poi: game.world.poiAt(k.site), keep: k.type }))
    .filter(({ poi }) => poi && !game.memory.isKnown(poi) && !game.memory.isSighted(poi));
  keeps.sort((a, b) => hexDistance(a.poi, from) - hexDistance(b.poi, from) || a.poi.r - b.poi.r || a.poi.q - b.poi.q);
  return keeps.map(({ poi, keep }) => {
    game.memory.markSighted(poi);
    return { ...discovered(game, poi, true), known: true, keep, ...needsOf(game, poi) };
  });
}

/**
 * The lair of country `id`'s lord, pinned on the map as a sighted site is
 * (systems/lords.js: from a lookout, or known from the first day). Returns
 * its `discovered` event (`sighted`, `known`, `lord`: its type), or
 * nothing: no lair, its lord fallen, or it is on the map already.
 */
export function sightLair(game, id) {
  const poi = game.world.lairs?.find((l) => l.country === id);
  if (!poi || !game.memory.markSighted || game.memory.isKnown(poi) || game.memory.isSighted(poi)) return [];
  game.memory.markSighted(poi);
  return [{ ...discovered(game, poi, true), known: true, lord: countryDef(id).lord }];
}

/**
 * `discovered` events for the POIs on `hexes` (hexes that just became
 * known), nearest to the player first, but not for sites already sighted
 * (W05: they were discovered then). Draws the event of each site with
 * events (see the header).
 * @returns {Array<{ type: 'discovered', at: Hex, poi: string, name: string, from: Hex, event?: string }>}
 */
export function discoverIn(game, hexes) {
  if (!game.world.poiAt || hexes.length === 0) return [];
  const from = game.player.position;
  const found = [];
  for (const h of hexes) {
    const poi = game.world.poiAt(h);
    if (poi && !game.memory.isSighted?.(h)) found.push(poi);
  }
  found.sort((a, b) => hexDistance(a, from) - hexDistance(b, from) || a.r - b.r || a.q - b.q);
  return found.map((p) => discovered(game, p, false));
}

/**
 * Sight the sites the player can see from afar now (W05,
 * systems/sighting.js): each is pinned in map memory and discovered
 * (`discovered` with `sighted: true`), nearest first.
 */
export function sightIn(game) {
  if (!game.memory.markSighted) return [];
  return siteInSight(game).map((p) => {
    game.memory.markSighted(p);
    return discovered(game, p, true);
  });
}

/**
 * Sight every site within `range` of the player that is not yet discovered,
 * whatever lies between (the Noon-seed, systems/hearts.js): pinned and
 * discovered as `sightIn` does, nearest first. Nothing for range 0.
 */
export function sightWithin(game, range) {
  if (!(range > 0) || !game.memory.markSighted || !game.world.poiAt) return [];
  const from = game.player.position;
  const found = [];
  for (const h of hexesInRange(from, range)) {
    if (!game.world.has(h) || game.memory.isKnown(h) || game.memory.isSighted(h)) continue;
    const poi = game.world.poiAt(h);
    if (poi) found.push(poi);
  }
  found.sort((a, b) => hexDistance(a, from) - hexDistance(b, from) || a.r - b.r || a.q - b.q);
  return found.map((p) => {
    game.memory.markSighted(p);
    return discovered(game, p, true);
  });
}

/**
 * Has this expedition opened `key` already? Noted if not. For the places opening does not spend (a field's heart, the held
 * pass, a waystone's hold): only the first time is exploring (`again`: systems/expedition.js recordTurn), or standing there
 * and opening it over and over would earn insight each time.
 */
export function openedBefore(game, key) {
  const t = game.expedition?.tally;
  if (!t) return false;
  if (t.heartsOpened?.includes(key)) return true;
  t.heartsOpened = [...(t.heartsOpened ?? []), key]; // (named for the first of them)
  return false;
}

/**
 * May the player use the POI at `at` now? Changes nothing. Reasons are
 * checked in this order, so nothing about an unmapped hex leaks.
 * @returns {{ ok: true, state: PoiState }
 *   | { ok: false, reason: 'outside' | 'unexplored' | 'noPoi' | 'tooFar' | 'spent' }}
 */
export function checkInteract(game, at) {
  if (!game.world.has(at)) return { ok: false, reason: 'outside' };
  if (!game.memory.isKnown(at)) return { ok: false, reason: 'unexplored' };
  const state = poiState(game, at);
  if (!state) return { ok: false, reason: 'noPoi' };
  if (hexDistance(game.player.position, at) > INTERACT_REACH) return { ok: false, reason: 'tooFar' };
  if (state.left <= 0 && state.def.effect !== 'pass') return { ok: false, reason: 'spent' };
  return { ok: true, state };
}

/**
 * Use the POI at `at` once (already validated): record the use, then apply
 * its effect. Finds go into the inventory; a shrine maps the land within its
 * reveal radius, which may discover more POIs (their events follow).
 * @returns {Array<object>} an `interacted` event, then a `cardFound` or
 *   `blueprintLearned` one if the use gave a card or taught a blueprint (G12),
 *   then any `discovered` ones:
 *   `{ type: 'interacted', at, poi, name, use, left, found?: { item: n }, card?: id,
 *     blueprint?: id | null, revealed?: n }` (`blueprint: null`: a blueprint
 *   find with nothing left to learn)
 */
export function interactWith(game, at) {
  const { poi, def, used } = poiState(game, at);
  // A held site: the fight with its guard comes first, and nothing of the site is used.
  const guards = siteGuards(game, poi);
  if (guards.length) {
    const g = guards[0];
    return [
      { type: 'guardChallenged', at: { q: at.q, r: at.r }, poi: poi.type, name: poi.name, id: g.id, enemy: g.type, ...(g.elite ? { elite: [...g.elite] } : {}) },
      ...startBattle(game, guards),
    ];
  }
  // A cave is walked into (systems/interior.js): nothing of it is used until a chamber inside is opened.
  if (isWalkedInto(game, poi)) {
    const entered = enterInterior(game, poi);
    if (entered.ok) return entered.events;
  }
  // W09: a waystone is never spent; the first touch attunes it, and after that activating it starts a hold (systems/waystones.js).
  if (def.effect === 'waystone') return touchWaystone(game, poi);
  // The pass: its scene, as often as the player likes; only its guardian's fall spends it.
  if (def.effect === 'pass') {
    const id = openPassScene(game, poi);
    // The open stair is repeatable. Walking it again earns no site insight.
    const held = used < poi.uses;
    // (Nor does looking at its warden a second time on the same expedition: the scene can be opened as often as you like.)
    const again = !held || openedBefore(game, `${poi.q},${poi.r}`);
    return [{
      type: 'interacted', at: { q: at.q, r: at.r }, poi: poi.type, name: poi.name,
      use: poi.uses, left: poi.uses - used, found: {}, event: id, held, ...(again ? { again: true } : {}),
    }];
  }
  // W03: a site with an event opens its scene (systems/sites.js), which spends it. Since W08
  // every site type has events, shrines included; the finds and the shrine's reveal below are
  // left for a site used before it had events (a save from before W03).
  const scene = siteEventOf(game, poi);
  if (scene) {
    openScene(game, poi, scene);
    // Heartfall: a field's heart is not spent by looking (only by lifting its Heart), and coming back to it
    // on the same expedition is not exploring it again (`again`: systems/expedition.js recordTurn).
    if (keepsUntilTaken(poi)) {
      const again = openedBefore(game, `${poi.q},${poi.r}`);
      return [{ type: 'interacted', at: { q: at.q, r: at.r }, poi: poi.type, name: poi.name, use: used + 1, left: poi.uses - used, found: {}, event: scene, held: true, ...(again ? { again: true } : {}) }];
    }
    return [{ type: 'interacted', at: { q: at.q, r: at.r }, poi: poi.type, name: poi.name, use: used + 1, left: 0, found: {}, event: scene }];
  }
  game.changes.recordPoiUse(at, 1);
  const left = poiState(game, at).left;
  const event = { type: 'interacted', at: { q: at.q, r: at.r }, poi: poi.type, name: poi.name, use: used + 1, left };
  const seed = game.world.seedNumber ?? 0;
  const tier = tierIndexOf(game.world, poi);
  const where = { at: { q: poi.q, r: poi.r }, poi: poi.type, name: poi.name };
  if (def.effect === 'finds') {
    const entry = rollFindEntry(seed, poi, used, tierOf(game.world, poi));
    const found = bandItems(game, lootItems(entry)); // W06: doubled at Breaking
    const { taken, left } = takeItems(game.player.inventory, found); // what doesn't fit stays where it lay
    event.found = taken;
    const full = packFullEvent(left, at);
    const head = full ? [event, full] : [event];
    const kind = lootKind(entry);
    // G12: a charged card goes into the pouch (or is left behind); a blueprint is learned if any is left to learn.
    if (kind === 'card') {
      event.card = entry.card;
      return [...head, findCard(game, entry.card, where)];
    }
    if (kind === 'blueprint') {
      const id = pickBlueprint(game, tier, findBlueprintPick(seed, poi, used));
      event.blueprint = id;
      return id ? [...head, learnBlueprint(game, id, poi)] : head;
    }
    return head;
  }
  // 'reveal': knowledge of the land around the shrine, and perhaps a blueprint (G12).
  const { newly } = game.memory.reveal(at, def.revealRadius);
  event.revealed = newly.length;
  const lesson = shrineLesson(seed, poi);
  const id = lesson.teaches ? pickBlueprint(game, tier, lesson.pick) : null;
  const learned = id ? [learnBlueprint(game, id, poi)] : [];
  return [event, ...learned, ...discoverIn(game, newly)];
}

/**
 * POIs the player can use right now, the own hex first, then the
 * neighbours in DIRECTIONS order (E, NE, NW, W, SW, SE).
 * @returns {Array<PoiState & { direction: number | null }>}
 */
export function interactOptions(game) {
  const out = [];
  const here = game.player.position;
  const candidates = [{ h: here, direction: null }, ...DIRECTIONS.map((_, i) => ({ h: hexNeighbor(here, i), direction: i }))];
  for (const { h, direction } of candidates) {
    if (!checkInteract(game, h).ok) continue;
    out.push({ ...poiState(game, h), direction });
  }
  return out;
}
