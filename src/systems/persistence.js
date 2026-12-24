/**
 * A save contains one shared campaign and a snapshot for each visited zone.
 * The campaign owns the seed, active zone ID, player and permanent progress,
 * clock, log and current expedition (including battle, scene and interior).
 * Each zone owns its world baseline, position, map memory and sight, changes,
 * journal, enemies and location-specific progress. See zoneState.js.
 *
 * Format 52 kept the first land and the character together. Separate them
 * before checking the map. Formats 50 and 51 use saveCarry.js instead.
 *
 * One change of the land is fitted in place: the lake and the mountains round
 * two of the keeps (terrain 6; systems/saveMoats.js).
 *
 * **Checks** are there so a damaged save can't crash the game, not to
 * prove it is a game that could have happened: every part rebuilds through
 * its own restore (which checks its own shape), the world must be the one
 * the save was made in, the player must stand somewhere they can, the
 * pouch and the relics must be valid, and a battle or scene under way must
 * fit the game (battleFitProblem, sceneProblem). Reports in the history
 * and the tally are only checked to be objects, apart from the insight a
 * report banked (the Company's Ledger counts it) and the insight the tally
 * has taken back from remains, been boosted by the Wake or made safe.
 *
 * The world itself is not saved: it is regenerated from the seed, and the
 * save records which generator versions made it (and where its sanctuary
 * is) so that a save is never applied to a different baseline.
 *
 * **The Reach's half** can't always be read: the public game has no second map, and a later version may have moved
 * past what a voyage holds. Neither may cost a player the first land.
 *  - A build without the Reach keeps that half as it is (`game.keptZone`, written back unchanged by every later
 *    save) and plays on in the first land. A captain who was below is back at the pass (zoneTravel.js surfaceSave).
 *  - With `mend: true` (loading the slot or a file; never the check before a save is written) a voyage over today's
 *    limits is brought within them, a fight whose rules have changed starts over, and a voyage that still can't be
 *    read is kept in the same way. What was done comes back as `mended` (lines for the player) or `aside` (why).
 * Without `mend` the check is strict: anything that doesn't fit is refused.
 *
 * `restoreGame` never throws and never half-applies. A rejected save is
 * reported with a reason (`error`) the UI can show; it is never changed or
 * deleted here (see systems/saveSlot.js).
 *
 * Simulation only (no DOM).
 */
import { FIRST_LAND, DROWNED_REACH } from '../data/zones.js';
import { createZoneWorld, reachAccess } from '../world/zones.js';
import { normalizeSeed } from '../world/seed.js';
import { hexEquals } from '../world/hex.js';
import { serializeClock, restoreClock } from '../core/clock.js';
import { POUCH, WAKE } from '../data/expeditionTuning.js';
import { WAKE_UNITS, wakeOf } from './wake.js';
import { inSanctuaryWard } from './enemies.js';
import { SANCTUARY_RECOVERY } from './combat.js';
import { createPlayer } from '../entities/player.js';
import { createInventory } from './inventory.js';
import { SLOTS, slotOf, itemDef } from '../data/items.js';
import { UPGRADE_IDS, maxLevel, upgradeEffects, effectsOf } from '../data/upgrades.js';
import { LOG_LIMIT } from '../core/game.js';
import { restoreBattle } from './battle.js';
import { battleFitProblem } from './battleFlow.js';
import { chargeOf, enemyAttackBefore, enemyAttackOf } from './bands.js';
import { pouchProblem, spareProblem } from './pouch.js';
import { CHARGED_CARD_IDS } from '../data/battleCards.js';
import { blueprintsProblem } from './blueprints.js';
import { deckProblem, techniquesProblem, masteredProblem, masteryCopiesProblem, honedMasteryProblem, secondNatureProblem, provenProblem, deckChoiceKind, isProven, heldProofs, canRankUp, masteryTier, rankTier } from './deck.js';
import { POI_TYPE_IDS } from '../data/pois.js';
import { houndProblem } from './hound.js';
import { heartProblem } from './heartfall.js';
import { heartsProblem } from './hearts.js';
import { wildsongProblem } from './wildsongSave.js';
import { wakestormProblem } from './wakestorm.js';
import { sceneProblem, serializeScene } from './sites.js';
import { serializeInterior, restoreInterior } from './interior.js';
import { LEG_UNITS } from './travelEvents.js';
import { EVENTS } from '../data/events.js';
import { isPassOpen, relicsProblem, knownRelicsProblem, relicSlotsOf } from './relics.js';
import { researchProblem } from './research.js';
import { wandererProblem } from './wanderer.js';
import { BACKGROUND_BY_ID } from '../data/wanderer.js';
import { heldTrophies } from '../data/trophies.js';
import { QUEST_IDS, restoreQuestProgress } from './quests.js';
import { CARRY_FROM, carryGame, splitLegacyProgress } from './saveCarry.js';
import { fitToMoats } from './saveMoats.js';
import { ZONE_PROGRESS_KEYS } from './progression.js';
import { clone, isInt, isPlain, isHex, fail } from './saveValues.js';
import { serializeZone, restoreZone } from './zoneState.js';
import { restoreMapMemory } from '../world/mapMemory.js';
import { restoreInactive, harbourProblem, leaveFight, surfaceSave } from './zoneTravel.js';

export const SAVE_FORMAT = 'everwake-save';
export const SAVE_VERSION = 53; // Campaign and zone snapshots.
// 52: the armour's and the charm's new affixes, the dead riders and the vigil retuned (what an unopened chest or an elite leaves changed; a saved fight's player may have `wick`, `parry` and `spare`). 51: sealed ground (enemy layout 13: one keep in each Mid Wilds country, its keeper by seed; a saved fight: battle save 18, an enemy's `sealed`). 50: the countries' creatures and packs (enemy layout 12; a saved fight: battle save 16). 49: the countries (progress.countries, .trophies, expedition.lands; worlds are laid out anew). 48: a ruin's gates and winch, a cave's sleeper (interior.raised, .woken; their scenes carry `nook`; interior layouts 2). 47: a cave or ruin can come down behind the wanderer (interior.collapse: [fallen, wait, ended], or null). 46: ruins are walked as caves are (a ruin's scene opens in its first room; the journal's `caveWalked` is `interiorWalked`). 45: caves are walked (interior: where the wanderer is inside one, or null; a cave's scene opens in its first chamber, not at its mouth). 44: the keepers of the stair's seals (enemy layout 8: three great ruins are held by a keeper; their keeps are pinned from the first day; a saved roster would not match). 43: every set of remains is kept (progress.remains is a list), the Wake boost and insight made safe at waystones (tally.boost, .secured, .securedOf; a report's insight.wake and .secured). 42: Heartfall (progress.hearts, expedition.heart, a Heart with the remains; a field's heart is spent by lifting its Heart, not by opening its scene, and its scenes changed). 41: Sidestep is Dodge, for 2 energy (a saved fight: battle save 15; the card's id changed). 40: loot that changes what you do (a saved fight: battle save 14; gear rolls riders and links, rarity by what a piece carries, legendaries, Kindled techniques: what an unopened chest or an elite leaves changed). 39: Glow and weapon skills (a saved fight: battle save 13; the sword's Cleave, the hatchet's Chop and the spear's Set the Spear leave their decks). 38: the bar and two cards (a saved fight: battle save 12; decks of 3 staples; firstEnergy is firstQuick). 37: a new wanderer's first quests (progress.quests). 36: the December review (lone beasts retuned and given traits, the terms of a fight, spoils by fight, the trade, hearts): a saved fight, roster or scene would not match. 35: enemies retuned (longer fights) and champions kept from some pairs: a saved fight or roster would not match. 34: waystones attune on first touch, Wayfarer, the nearest to the pass in the tally and reports. 33: a defeat banks half its insight and leaves the rest with the remains (progress.remains.insight; a report's insight.banked, which the Company's Ledger counts; tally.recovered). 32: the wanderer (progress.wanderer, player.background). 31: off-hand pieces and charms in the gear rolls. 30: gear rolled with affixes in chests, ruins and enemies' loot (what an unopened one holds changed). 29: the sanctuary by the south-west wall, and the tiers and waystones that follow from it

/** The save form of `game` (plain JSON data). */
export function serializeGame(game, { savedAt = new Date().toISOString() } = {}) {
  const p = game.player;
  const activeZone = game.world.zoneId;
  const zones = { [activeZone]: serializeZone(game) };
  const other = game.inactiveZone ?? game.keptZone;
  if (other) zones[other.id] = JSON.parse(other.json);
  return {
    format: SAVE_FORMAT,
    version: SAVE_VERSION,
    savedAt,
    seed: game.seed,
    activeZone,
    zones,
    clock: serializeClock(game.clock),
    player: {
      health: p.health, maxHealth: p.maxHealth, background: p.background ?? null,
      inventory: { items: { ...p.inventory.items }, equipped: { ...p.inventory.equipped } },
      pouch: (p.pouch ?? []).map((c) => ({ id: c.id, charges: c.charges })),
      ...(p.spare?.length ? { spare: p.spare.map((c) => ({ id: c.id, charges: c.charges })) } : {}),
      relics: (p.relics ?? []).map((r) => ({ id: r.id, slotted: r.slotted })),
      deck: { techniques: [...(p.deck?.techniques ?? [])], honed: [...(p.deck?.honed ?? [])], cut: { ...(p.deck?.cut ?? {}) }, ...(p.deck?.aside?.length ? { aside: [...p.deck.aside] } : {}) },
    },
    expedition: clone(game.expedition),
    battle: game.battle ? game.battle.serialize() : null,
    scene: serializeScene(game.scene),
    progress: clone(game.progress),
    log: clone(game.log),
    interior: serializeInterior(game.interior),
  };
}

/**
 * Parse saved text and restore it (restoreGame). Never throws.
 * @returns {{ ok: true, game: object, savedAt: string | null, carried?: object, mended?: string[], aside?: { error: string }, surfaced?: true }
 *   | { ok: false, error: string, outdated?: true }} `outdated`: whole, but from a version too old to carry over.
 */
export function parseSave(text, opts) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, error: 'the save is not valid JSON (it may have been cut short)' };
  }
  return restoreGame(data, opts);
}

/**
 * Check a save and rebuild the game from it. Never throws, never
 * half-applies. A save from an older version that can be carried over
 * (systems/saveCarry.js) comes back with `carried: { from, dropped, keepers }`.
 * `opts.mend`: put right what an update has changed in the Reach (the header, "The Reach's half").
 */
export function restoreGame(data, opts = {}) {
  const result = tryRestore(data, opts);
  if (result.ok || !opts.mend) return result;
  const calm = callOffFight(data);
  if (calm) {
    const r = tryRestore(calm, opts);
    if (r.ok) return { ...r, mended: [...(r.mended ?? []), FIGHT_CHANGED] };
  }
  // The voyage can't be read. The first land still may be: keep the Reach's half whole beside it.
  const reach = data?.zones?.[DROWNED_REACH.id];
  if (!isPlain(reach) || result.outdated) return result;
  const land = tryRestore(data, { ...opts, kept: { json: JSON.stringify(reach) } });
  return land.ok ? { ...land, aside: { error: result.error } } : result;
}

function tryRestore(data, opts) {
  try {
    return restore(data, opts);
  } catch (err) {
    return { ok: false, error: `the save could not be read (${err?.message ?? err})` };
  }
}

const FIGHT_CHANGED = 'The rules changed. The sentries wait for you to start the fight again.';

/**
 * A save made during a fight ashore in the Reach, with the fight called off, or null. A land battle is saved as it
 * stands, with no record of how it began, so when its enemies, cards or party no longer match the game it can't be
 * rebuilt. The crew steps back, nothing is won or lost, and the sentries still hold their ground. Only a fight that
 * is where the wanderer is, with the health they have, is one the rules could have changed.
 */
function callOffFight(data) {
  const zone = data?.zones?.[DROWNED_REACH.id];
  const { battle, player } = data ?? {};
  if (!reachAccess() || data?.activeZone !== DROWNED_REACH.id || !isPlain(battle) || !isPlain(zone?.enemies) || !zone.ship?.raid) return null;
  if (!isHex(battle.origin) || !isHex(zone.position) || !hexEquals(battle.origin, zone.position)) return null;
  if (battle.outcome !== null || battle.player?.health !== player?.health || battle.player?.maxHealth !== player?.maxHealth) return null;
  return { ...data, battle: null, scene: null, zones: { ...data.zones, [DROWNED_REACH.id]: leaveFight(zone, FIGHT_CHANGED) } };
}

// ---------------------------------------------------------------- checks

/** Problem with a `{ id: count ≥ 1 }` bundle whose ids must be in `ids`, or null. */
function bundleProblem(b, ids, name) {
  if (!isPlain(b)) return `${name} must be an object`;
  for (const [id, n] of Object.entries(b)) {
    if (!ids.includes(id)) return `${name} names unknown ${id}`;
    if (!isInt(n, 1)) return `${name} ${id} must be a positive whole number`;
  }
  return null;
}

/** Problem with a pack `{ items, equipped }`, or null. */
function packProblem(inv, name) {
  if (!isPlain(inv)) return `${name} must be an object`;
  const items = bundleProblem(inv.items, { includes: (id) => !!itemDef(id) }, `${name} items`);
  if (items) return items;
  if (!isPlain(inv.equipped)) return `${name} equipment must be an object`;
  for (const [slot, id] of Object.entries(inv.equipped)) {
    if (!SLOTS.includes(slot)) return `${name} has unknown slot ${slot}`;
    if (id !== null && slotOf(id) !== slot) return `${name} cannot wear ${id} as ${slot}`;
  }
  return null;
}

function progressProblem(p) {
  if (!isPlain(p)) return 'progress must be an object';
  if (ZONE_PROGRESS_KEYS.some((k) => Object.hasOwn(p, k))) return 'zone progress stored on the character';
  if (!isInt(p.insight)) return 'insight must be a whole number';
  if (!isPlain(p.upgrades)) return 'upgrades must be an object';
  for (const [id, level] of Object.entries(p.upgrades)) {
    if (!UPGRADE_IDS.includes(id)) return `unknown upgrade ${id}`;
    if (!isInt(level, 1, maxLevel(id))) return `upgrade ${id} has impossible level ${level}`;
  }
  return wandererProblem(p.wanderer)
    ?? researchProblem(p.research)
    ?? blueprintsProblem(p.blueprints)
    ?? techniquesProblem(p.techniques)
    ?? masteredProblem(p.mastered, p.techniques, p.secondNature)
    ?? masteryCopiesProblem(p.masteryCopies, p.mastered)
    ?? honedMasteryProblem(p.honedMastery, p.mastered)
    ?? secondNatureProblem(p.secondNature, p.mastered)
    ?? provenProblem(p.proven, p.techniques, p.mastered)
    ?? bundleProblem(p.prepared, CHARGED_CARD_IDS, 'cards crafted at the sanctuary')
    ?? knownRelicsProblem(p.knownRelics)
    ?? heartsProblem(p.hearts)
    ?? familiarProblem(p.familiar)
    ?? (Array.isArray(p.quests) && p.quests.every((id) => QUEST_IDS.includes(id)) && new Set(p.quests).size === p.quests.length ? null : 'quests done must be a list of quests, each once')
    ?? (Array.isArray(p.history) && p.history.every(isPlain) ? null : 'expedition history must be a list of reports')
    ?? (p.history.every((r) => isPlain(r.insight) && isInt(r.insight.banked)) ? null : 'a report’s banked insight must be a whole number')
    ?? (p.history.every((r) => r.passNearest === null || isInt(r.passNearest)) ? null : 'a report’s nearest to the pass must be a whole number or null');
}

/** Problem with the saved count of sites opened by kind, or null. */
function familiarProblem(f) {
  if (!isPlain(f)) return 'site familiarity must be an object';
  for (const [type, n] of Object.entries(f)) if (!POI_TYPE_IDS.includes(type) || !isInt(n, 1)) return 'site familiarity must count sites by kind';
  return null;
}

function expeditionProblem(x, history, world) {
  if (!isPlain(x)) return 'expedition must be an object';
  if (!isInt(x.number, 1)) return 'expedition number must be at least 1';
  if (x.status !== 'active' && x.status !== 'ended') return `unknown expedition status ${x.status}`;
  if (!isInt(x.startTurn) || !isInt(x.knownAtStart)) return 'expedition start is malformed';
  if (!isPlain(x.tally)) return 'expedition tally must be an object';
  if (x.tally.recovered !== undefined && !isInt(x.tally.recovered, 1)) return 'expedition tally’s recovered insight must be a whole number';
  // The Wake boost (in hundredths of a point) and the insight a waystone has made safe (systems/waystones.js).
  for (const k of ['boost', 'secured', 'securedOf', 'proofInsight']) {
    if (x.tally[k] !== undefined && !isInt(x.tally[k])) return `expedition tally’s ${k} must be a whole number`;
  }
  // Reach the pass: the nearest the expedition came to the pass (null on a map without one).
  if (x.tally.passNearest !== null && !isInt(x.tally.passNearest)) return 'expedition nearest to the pass must be a whole number or null';
  if (!isInt(x.wake)) return 'expedition Wake must be a whole number';
  if (!isInt(x.wakeCarry, 0, WAKE_UNITS - 1) || !isInt(x.hurtCarry, 0, WAKE.hurtCost - 1)) return 'expedition Wake carries are out of range';
  // W07: travel events.
  if (!isInt(x.travelCarry, 0, LEG_UNITS - 1) || !isInt(x.travelChecks)) return 'expedition travel checks are out of range';
  if (!Array.isArray(x.travelMet) || x.travelMet.some((id) => !EVENTS.byId[id]?.sites.includes('travel'))) return 'expedition travel events are not travel events';
  // W10: the Hound.
  const hound = houndProblem(x.hound);
  if (hound) return hound;
  // The Wakestorm (absent in a save from before it: not yet come).
  const storm = wakestormProblem(x.wakestorm);
  if (storm) return storm;
  if (typeof x.camped !== 'boolean') return 'expedition camp must be true or false';
  // Heartfall: the Heart carried, and its field's waking ground.
  const heart = heartProblem(x.heart, world, x.status);
  if (heart) return heart;
  // A new game still at the sanctuary screen (core/game.js isWaiting): only expedition 1, only under way.
  if (x.waiting !== undefined && (x.waiting !== true || x.number !== 1 || x.status !== 'active')) return 'expedition waiting is only for a new game';
  // W11: steps in Mirefog towards the next lost health.
  if (x.mireCarry !== undefined && !isInt(x.mireCarry, 0, 99)) return 'expedition Mirefog steps are out of range';
  const finished = x.status === 'ended' ? x.number : x.number - 1;
  if (history.length !== finished) return `expedition ${x.number} does not match ${history.length} reports`;
  return null;
}

function playerProblem(p, pouchCapacity, relicSlots) {
  if (!isPlain(p)) return 'player must be an object';
  if (!isInt(p.maxHealth, 1)) return 'player maximum health must be at least 1';
  if (!isInt(p.health, 1, p.maxHealth)) return 'player health is impossible';
  if (p.background !== null && !Object.hasOwn(BACKGROUND_BY_ID, p.background)) return `unknown background ${p.background}`;
  return pouchProblem(p.pouch, pouchCapacity) ?? spareProblem(p.spare, p.pouch, pouchCapacity) ?? relicsProblem(p.relics, relicSlots) ?? deckProblem(p.deck) ?? packProblem(p.inventory, 'pack');
}

function logProblem(log) {
  if (!Array.isArray(log) || log.length > LOG_LIMIT) return `log must be a list of at most ${LOG_LIMIT} entries`;
  return log.every((e) => isPlain(e) && typeof e.type === 'string') ? null : 'log entries must be events';
}

// ---------------------------------------------------------------- restore

/** Reorganise a single-world save, then run every current validation on it. */
function migrate52(data) {
  const { world, memory, sight, changes, journal, enemies, player: old, ...campaign } = data;
  const { position, ...player } = old;
  const { progress, zoneProgress } = splitLegacyProgress(data.progress);
  const zone = { world, position, memory, sight, changes, journal, enemies, progress: zoneProgress };
  return {
    ...campaign, version: SAVE_VERSION, seed: world?.seed, activeZone: FIRST_LAND.id,
    zones: { [FIRST_LAND.id]: zone }, player, progress,
  };
}

// The expanded coast keeps the old island, its fordable fringe and its
// original timber. Check every position and change on the new map too.
function expandHarbour(zones) {
  const reach = zones[DROWNED_REACH.id];
  const v = reach?.world?.versions;
  if (v?.terrain !== 1 || v.resources !== 1 || v.pois !== 1 || v.enemies !== 1 || v.anomalies !== 1) return zones;
  if (!isHex(reach.position) || typeof reach.world.seed !== 'string') return zones;
  const original = reachAccess().originalHarbour(reach.world.seed);
  const gathers = reach.changes?.gathered;
  if (!original.isWalkable(reach.position) || !Array.isArray(gathers)
      || gathers.some(g => !Array.isArray(g) || g[0] !== original.timber.q || g[1] !== original.timber.r)) return zones;
  const world = { ...reach.world, versions: { ...v, terrain: 2, resources: 2 } };
  return { ...zones, [DROWNED_REACH.id]: { ...reach, world } };
}

function restore(data, opts) {
  if (!isPlain(data) || data.format !== SAVE_FORMAT) return fail('this is not an Everwake save');
  if (data.version === 52) {
    if (!isPlain(data.player) || !isPlain(data.progress)) return fail('missing player or progress');
    data = migrate52(data);
  } else if (data.version !== SAVE_VERSION) {
    const refused = `the save is from another version of Everwake (save format ${data.version}, this one reads ${SAVE_VERSION}); start a new world`;
    // Older, not broken: the recovery screen says which (ui/saveText.js recoveryText).
    const outdated = isInt(data.version, 1, SAVE_VERSION - 1) ? { outdated: true } : {};
    if (!isInt(data.version, CARRY_FROM, 51)) return { ...fail(refused), ...outdated };
    const r = carry(data, opts, refused);
    return r.ok ? r : { ...r, ...outdated };
  }

  const held = keepReach(data, opts);
  if (held) {
    const { [DROWNED_REACH.id]: _, ...zones } = data.zones;
    const below = data.activeZone === DROWNED_REACH.id;
    if (below && !isPlain(zones[FIRST_LAND.id])) return fail('this save has only the Drowned Reach, which this version cannot open');
    const r = restore(below ? surfaceSave({ ...data, zones }) : { ...data, zones }, opts);
    if (!r.ok) return r;
    r.game.keptZone = held;
    return { ...r, ...(below ? { surfaced: true } : {}) };
  }

  const { seed, activeZone, progress } = data;
  const zones = isPlain(data.zones) ? expandHarbour(data.zones) : null;
  const normalized = normalizeSeed(seed);
  if (!normalized.ok || normalized.seed !== seed) return fail('world seed is not valid');
  const land = FIRST_LAND.id, reach = DROWNED_REACH.id;
  if (!isPlain(zones) || !isPlain(zones[land]) || (activeZone !== land && activeZone !== reach) ||
      Object.keys(zones).some(id => (id !== land && id !== reach) || !isPlain(zones[id])) ||
      !Object.hasOwn(zones, activeZone) || zones[activeZone].paused !== undefined) return fail('missing or invalid active zone');
  const sharedProblem = progressProblem(progress);
  if (sharedProblem) return fail(sharedProblem);
  // The first land changed in both format 52 and early format 53 saves.
  // A supplied generator only describes the active map.
  const landOpts = activeZone === land ? opts : {};
  data = { ...data, zones };
  const fitted = fitToMoats(data, seed => createZoneWorld(seed, land, landOpts), landOpts.radius ?? FIRST_LAND.radius);
  if (!fitted) return restoreFitted(data, opts, landOpts);
  const made = { ...landOpts, makeWorld: () => fitted.world };
  const result = restoreFitted(fitted.data, opts, made);
  if (result.ok || activeZone !== land) return result;

  // A battle on changed ground can lose its terms or an enemy's old home.
  if (fitted.battleDisplaced) {
    const calm = restoreFitted({ ...fitted.data, battle: null, scene: null }, opts, made);
    if (calm.ok) return calm;
  }
  // Only carry over a scene displaced by the new terrain. A malformed
  // snapshot elsewhere must never silently reset a player's expedition.
  const at = data.interior?.at ?? data.scene?.at;
  if (!isHex(at) || !fitted.world.moatAt(at)) return result;
  const map = fitted.data.zones[land];
  const previous = { ...fitted.data, ...map, progress: { ...progress, ...map.progress } };
  const carried = carry(previous, made, 'the save is from before two of the keeps lay behind water and mountains', zones[reach]);
  return carried.ok ? carried : result;
}

/**
 * The Reach's half of `data` to be carried along unread, or null when it is to be read: in a build without the Reach,
 * and where `opts.kept` is that very text (what this game could not read when it was loaded).
 */
function keepReach(data, { kept }) {
  const zone = isPlain(data.zones) ? data.zones[DROWNED_REACH.id] : undefined;
  if (!isPlain(zone) || (reachAccess() && !kept)) return null;
  const json = JSON.stringify(zone);
  if (reachAccess() && json !== kept.json) return null;
  const memory = restoreMapMemory(zone.memory, DROWNED_REACH.radius);
  return { id: DROWNED_REACH.id, json, knownCount: memory.ok ? memory.memory.knownCount : 0, ...(kept?.copied ? { copied: true } : {}) };
}

function restoreFitted(data, opts, landOpts) {
  const { seed, activeZone, progress, expedition, zones } = data;
  const land = FIRST_LAND.id, reach = DROWNED_REACH.id;
  // Check the other map first and release it before building the live one.
  const other = activeZone === land ? reach : land;
  let inactiveZone;
  const mended = [];
  if (Object.hasOwn(zones, other)) {
    const result = restoreInactive(zones[other], seed, other, progress, { ...(other === land ? landOpts : {}), mend: opts.mend, cached: opts.inactiveZone });
    if (!result.ok) return result;
    inactiveZone = result.inactive;
    mended.push(...(result.settled ?? []));
  }
  const zone = zones[activeZone];
  const restoredZone = restoreZone(zone, seed, activeZone, progress, activeZone === land ? landOpts : opts);
  if (!restoredZone.ok) return restoredZone;
  mended.push(...(restoredZone.settled ?? []));
  if (activeZone === land && inactiveZone && !isPassOpen(restoredZone.state)) return fail('the stair to the harbour is closed');
  if (activeZone === reach) {
    const issue = harbourProblem(data);
    if (issue) return fail(issue);
  }
  const { world } = restoredZone.state;
  const clock = restoreClock(data.clock);
  if (!clock.ok) return fail(clock.error);
  const pos = zone.position;
  // Between expeditions no card waits for room in the pouch. Older saves could bring one home (systems/expedition.js).
  if (expedition?.status === 'ended' && isPlain(data.player)) data = { ...data, player: { ...data.player, spare: undefined } };
  const problem = playerProblem(data.player, POUCH.capacity + effectsOf({ progress }).pouch, relicSlotsOf({ progress }))
    ?? expeditionProblem(expedition, progress.history, world)
    ?? logProblem(data.log);
  if (problem) return fail(problem);

  let battle = null;
  if (!('battle' in data)) return fail('the save does not say whether a battle is under way');
  if (data.battle !== null) {
    const restored = restoreBattle(data.battle, world.seedNumber >>> 0);
    if (!restored.ok) return fail(restored.error);
    battle = restored.battle;
  }
  if (!('scene' in data)) return fail('the save does not say whether a scene is under way');

  const inv = data.player.inventory;
  const player = createPlayer(pos, {
    maxHealth: data.player.maxHealth,
    pouch: data.player.pouch,
    spare: data.player.spare,
    relics: data.player.relics,
    deck: data.player.deck,
    background: data.player.background,
    trophies: heldTrophies(progress),
    inventory: createInventory({
      items: { ...inv.items },
      equipped: Object.fromEntries(Object.entries(inv.equipped).filter(([, id]) => id !== null)),
    }),
  });
  player.health = data.player.health;
  const game = {
    ...restoredZone.state, seed, player, clock: clock.clock,
    ...(inactiveZone ? { inactiveZone } : {}),
    log: clone(data.log), progress: clone(progress), expedition: clone(expedition),
    battle, scene: null, interior: null,
  };
  // A save made in the Wolf Stones' old reliquary has spent the site but
  // taken nothing yet. Resume at the collar so the teeth can still be taken.
  let scene = data.scene;
  if (scene?.id === 'lairWolfStones' && scene.stage === 'pick' && scene.step === 1 && scene.pick?.pool === 'reliquary'
    && scene.after?.option === 0 && scene.after.outcome === 0 && scene.after.from === 1) {
    scene = { ...scene, stage: 'choose', step: 0, pick: null, after: null };
  }
  // Older guard picks could include repeat proofs and ranks beyond the local tier.
  // Keep valid choices in order and convert carried repeats to one insight offer.
  if (scene?.spoils === true && scene.stage === 'pick' && scene.pick?.pool === 'master' && Array.isArray(scene.pick.choices)) {
    const old = scene.pick.choices;
    const tier = masteryTier(game, scene);
    const choices = old.filter((c) => deckChoiceKind(c) !== 'master' ||
      (!isProven(game, c.master) && !(scene.guardId === undefined && canRankUp(game, c.master) && tier < rankTier(game, c.master))));
    if (choices.length < old.length) {
      const held = heldProofs(game);
      const repeat = old.find((c) => deckChoiceKind(c) === 'master' && held.includes(c.master));
      if (repeat && !choices.some((c) => c?.proofInsight)) choices.push({ proofInsight: repeat.master });
      scene = choices.length ? { ...scene, pick: { ...scene.pick, choices } } : null;
    }
  }
  const sceneIssue = sceneProblem(scene, game);
  if (sceneIssue) return fail(sceneIssue);
  game.scene = scene === null ? null : clone(scene);
  if (!('interior' in data)) return fail('the save does not say whether the wanderer is inside a cave');
  const inside = restoreInterior(data.interior, game);
  if (!inside.ok) return fail(inside.error);
  game.interior = inside.interior;
  const songIssue = wildsongProblem(game);
  if (songIssue) return fail(songIssue);
  // Earlier v50 saves could be inside an undiscovered ruin. Keep its new
  // plan stable even if Wake or discoveries change before the first room.
  if (game.interior?.ruinRooms && !game.changes.siteEvent(game.interior.at)) {
    game.changes.recordSiteEvent(game.interior.at, game.interior.ruinRooms[0], game.expedition.number);
  }
  // (After the scene and the inside: a battle is fought on the scene's terms and the hex's, systems/battleFlow.js fightTermsOf.)
  if (battle) {
    // Older saves could heal the map player just after a challenge started.
    // Resume with the health the fight used, only for that logged recovery.
    const hp = battle.player().health;
    if (battle.turn() === 1 && player.health > hp && inSanctuaryWard(world, player.position)) {
      const start = game.log.findLastIndex((e) => e.type === 'battleStarted');
      const amount = Math.min(SANCTUARY_RECOVERY, player.maxHealth - hp);
      if (start >= 0 && player.health === hp + amount && game.log.slice(start + 1).some((e) =>
        e.type === 'recovered' && e.amount === amount && e.health === player.health && e.maxHealth === player.maxHealth)) {
        player.health = hp;
      }
    }
    // A fight saved under the older band damage goes on at the strength the bands give now.
    battle.matchStrength((e) => {
      const foe = game.enemies.list.find((x) => x.id === e.id && x.type === e.type);
      return { attack: foe && (world.harbour || e.attack === enemyAttackBefore(game, foe)) ? enemyAttackOf(game, foe) : e.attack, charge: foe && world.harbour ? chargeOf(game, foe) : e.charge };
    });
    const misfit = battleFitProblem(battle, game);
    if (misfit) return fail(misfit);
  }
  game.memory.showSight(player.position, restoredZone.sight);
  restoreQuestProgress(game);
  // What a voyage is owed from before it was paid for (nothing in a build without the Reach).
  const owed = opts.mend ? reachAccess()?.settleOnLoad?.(game) : null;
  if (owed) mended.push(owed);
  return { ok: true, game, savedAt: typeof data.savedAt === 'string' ? data.savedAt : null, ...(mended.length ? { mended } : {}) };
}

/**
 * An older save carried over (systems/saveCarry.js): its world laid out anew, the game built there saved in this
 * version's form and restored with every check. Refused, with why, where that can't be done.
 */
function carry(data, opts, refused, reach) {
  const fail = (why) => ({ ok: false, error: `${refused} (it could not be carried over: ${why})` });
  const radius = opts.radius ?? FIRST_LAND.radius;
  const w = data.world;
  const seed = isPlain(w) ? normalizeSeed(w.seed) : { ok: false };
  if (!seed.ok || seed.seed !== w.seed) return fail('its world seed is not valid');
  if (w.radius !== radius) return fail(`its map size ${w.radius} is not this version's ${radius}`);
  const world = createZoneWorld(seed.seed, FIRST_LAND.id, opts);
  if (!isHex(w.sanctuary) || !hexEquals(w.sanctuary, world.sanctuary)) return fail('its sanctuary has moved');
  const built = carryGame(data, world);
  if (!built.ok) return fail(built.error);
  const next = serializeGame(built.game, { savedAt: typeof data.savedAt === 'string' ? data.savedAt : undefined });
  if (reach) next.zones[DROWNED_REACH.id] = reach;
  const r = restore(next, { radius, makeWorld: () => world });
  return r.ok ? { ...r, carried: built.carried } : fail(r.error);
}

/**
 * What a save holds, for the start and confirm dialogs:
 * `{ seed, expedition, status, wake, turn, insight, upgrades, mapped, total, places, voyage }`. `voyage`: a ship in
 * the Reach, aboard or waiting there (`voyageOf`), or null.
 */
export function gameSummary(game) {
  const other = game.inactiveZone ?? game.keptZone;
  return {
    seed: game.seed,
    activeZone: game.world.zoneId,
    expedition: game.expedition.number,
    status: game.expedition.status,
    wake: wakeOf(game),
    turn: game.clock.turn,
    insight: game.progress.insight,
    upgrades: Object.values(game.progress.upgrades).reduce((a, b) => a + b, 0),
    mapped: game.memory.knownCount,
    total: game.memory.totalCount,
    places: game.journal.entries.filter((e) => e.type === 'discovered').length,
    voyage: voyageOf(game.ship ?? (other ? JSON.parse(other.json).ship : null)),
  };
}

/** How far a ship has come: `{ chains, tide, miles, silver, ship }` (`ship`: its name, where the build knows it), or null. */
function voyageOf(ship) {
  if (!isPlain(ship) || ![ship.chains, ship.season, ship.miles, ship.bank].every((n) => isInt(n))) return null;
  return { chains: ship.chains, tide: ship.season + 1, miles: ship.miles, silver: ship.bank, ship: reachAccess()?.shipName?.(ship) ?? null };
}

/**
 * A save's text at a glance, without rebuilding it: `{ seed, turn, expedition, savedAt, voyage }`, or null. For the
 * question between two tabs, where neither game may be touched and the answer can't wait for a world to be made.
 */
export function glance(raw) {
  try {
    const d = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!isPlain(d) || !isInt(d.clock?.turn) || !isInt(d.expedition?.number)) return null;
    return {
      seed: d.seed ?? d.world?.seed ?? null, turn: d.clock.turn, expedition: d.expedition.number,
      savedAt: typeof d.savedAt === 'string' ? d.savedAt : null, voyage: voyageOf(d.zones?.[DROWNED_REACH.id]?.ship),
    };
  } catch {
    return null;
  }
}

/**
 * Is `there` the game `here` a little later (both from `glance`)? Then it can take its place unasked. Another world, or
 * the same one from further back, was put there by a choice made elsewhere, which this tab's player may not want.
 */
export const isLater = (here, there) => !!here && !!there && here.seed === there.seed && there.expedition >= here.expedition &&
  there.turn >= here.turn && (there.voyage?.miles ?? 0) >= (here.voyage?.miles ?? 0);
