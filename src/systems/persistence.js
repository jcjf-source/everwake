/**
 * The save format (Task 13): the whole game as versioned JSON.
 *
 *   {
 *     format: 'everwake-save', version: 20, savedAt: ISO time,
 *     world:      { seed, radius, sanctuary, versions: { terrain, resources, pois, enemies } },
 *     clock:      clock.js serializeClock
 *     memory:     mapMemory.js serialize (known, walked and sighted hexes)
 *     sight:      last sight radius
 *     changes:    worldChanges.js serialize (spent nodes, used places, site events)
 *     journal:    journal.js serialize
 *     enemies:    enemies.js serialize (position, health, mode per spawn; transient enemies)
 *     player:     { position, health, maxHealth, background (format 32: data/wanderer.js), inventory: { items, equipped }, pouch: [{ id, charges }], spare? (found cards waiting for room, the same), relics: [{ id, slotted }],
 *                   deck: { techniques: [id], honed: [id], cut: { id: n } } (the run deck, format 21: systems/deck.js) }
 *     expedition: { number, status, startTurn, knownAtStart, tally, wake, wakeCarry, hurtCarry, waiting? (a new game not yet set out),
 *                   travelCarry, travelChecks, travelMet } (the travel state since W07, format 14)
 *     battle:     battle.js serialize (the battle under way), or null
 *     scene:      systems/sites.js serializeScene (the site scene under way), or null
 *     progress:   { insight, upgrades, history: [report…], blueprints: [id], prepared: { card: n }, knownRelics: [id],
 *                   masteryCopies?: { technique: n }, attuned: [hex], studied: [kind], probed: [hex], lore: [id], leads: [lead], remains: [remains] }
 *                   (the waystones attuned, W09, format 15; anomaly knowledge, W11, format 16;
 *                   lore, leads and remains, W12, format 17: systems/leads.js;
 *                   research: { project: level }, W13, format 18: systems/research.js)
 *     (expedition.wakeCarry, format 18: units of a Wake, systems/wake.js WAKE_UNITS)
 *     (battle, format 15: a waystone's hold; format 20: no arena; format 21: energy and statuses, battle.js save version 7)
 *     (progress.glyphs, .inscriptions, .shut, .familiar; scene.delve; expedition.camped: format 22)
 *     (progress.quests: the quests done, systems/quests.js, format 37)
 *     (progress.bearings: bearings on anomaly fields, systems/fieldBearings.js; absent before the first)
 *     log:        the capped game log
 *     interior:   systems/interior.js serializeInterior (inside a cave or a ruin: where, what has been seen and
 *                 walked there, the chambers opened and a ruin's optional room plan), or null on the map (format 45)
 *   }
 *
 * **Older saves are carried over, not converted:** only SAVE_VERSION loads
 * as it is. A save from CARRY_FROM up keeps the wanderer's progress, pack,
 * pouch and relics, and its world is laid out anew from the seed
 * (systems/saveCarry.js): the carried game is saved in this version's form
 * and loaded with every check below, and the result says `carried`. Any
 * other version is refused with a reason. A task that changes what is saved
 * bumps the version and changes the format freely, but one that changes the
 * form of `progress` or the pack must convert it in saveCarry.js or raise
 * CARRY_FROM.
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
 * `restoreGame` never throws and never half-applies. A rejected save is
 * reported with a reason (`error`) the UI can show; it is never changed or
 * deleted here (see systems/saveSlot.js).
 *
 * Simulation only (no DOM).
 */
import { anomalyKnowledgeProblem } from './anomalies.js';
import { createWorld } from '../world/world.js';
import { normalizeSeed } from '../world/seed.js';
import { hexEquals } from '../world/hex.js';
import { serializeClock, restoreClock } from '../core/clock.js';
import { POUCH, WAKE } from '../data/expeditionTuning.js';
import { WAKE_UNITS } from './wake.js';
import { restoreMapMemory, SIGHT_RADIUS } from '../world/mapMemory.js';
import { restoreWorldChanges } from '../world/worldChanges.js';
import { restoreJournal } from './journal.js';
import { inSanctuaryWard, restoreEnemies } from './enemies.js';
import { SANCTUARY_RECOVERY } from './combat.js';
import { createPlayer } from '../entities/player.js';
import { createInventory } from './inventory.js';
import { SLOTS, slotOf, itemDef } from '../data/items.js';
import { UPGRADE_IDS, maxLevel, effectAt, upgradeEffects, effectsOf } from '../data/upgrades.js';
import { sightRadiusOf } from './expedition.js';
import { LOG_LIMIT } from '../core/game.js';
import { restoreBattle } from './battle.js';
import { battleFitProblem } from './battleFlow.js';
import { enemyAttackBefore, enemyAttackOf } from './bands.js';
import { pouchProblem, spareProblem } from './pouch.js';
import { CHARGED_CARD_IDS } from '../data/battleCards.js';
import { blueprintsProblem } from './blueprints.js';
import { deckProblem, techniquesProblem, masteredProblem, masteryCopiesProblem, honedMasteryProblem, secondNatureProblem, provenProblem, deckChoiceKind, isProven, heldProofs, canRankUp, masteryTier, rankTier } from './deck.js';
import { attunedProblem } from './waystones.js';
import { leadsProblem } from './leads.js';
import { bearingsProblem } from './fieldBearings.js';
import { scriptProblem } from './script.js';
import { POI_TYPE_IDS } from '../data/pois.js';
import { houndProblem } from './hound.js';
import { heartProblem } from './heartfall.js';
import { heartsProblem } from './hearts.js';
import { lordsProblem } from './lords.js';
import { wildsongProblem } from './wildsongSave.js';
import { wakestormProblem } from './wakestorm.js';
import { sceneProblem, serializeScene } from './sites.js';
import { serializeInterior, restoreInterior } from './interior.js';
import { LEG_UNITS } from './travelEvents.js';
import { EVENTS } from '../data/events.js';
import { relicsProblem, knownRelicsProblem, relicSlotsOf } from './relics.js';
import { researchProblem } from './research.js';
import { groundOf } from './tools.js';
import { wandererProblem } from './wanderer.js';
import { BACKGROUND_BY_ID, giftOf } from '../data/wanderer.js';
import { QUEST_IDS, restoreQuestProgress } from './quests.js';
import { CARRY_FROM, carryGame } from './saveCarry.js';
import { fitToMoats } from './saveMoats.js';

export const SAVE_FORMAT = 'everwake-save';
export const SAVE_VERSION = 52; // 52: the armour's and the charm's new affixes, the dead riders and the vigil retuned (what an unopened chest or an elite leaves changed; a saved fight's player may have `wick`, `parry` and `spare`). 51: sealed ground (enemy layout 13: one keep in each Mid Wilds country, its keeper by seed; a saved fight: battle save 18, an enemy's `sealed`). 50: the countries' creatures and packs (enemy layout 12; a saved fight: battle save 16). 49: the countries (progress.countries, .trophies, expedition.lands; worlds are laid out anew). 48: a ruin's gates and winch, a cave's sleeper (interior.raised, .woken; their scenes carry `nook`; interior layouts 2). 47: a cave or ruin can come down behind the wanderer (interior.collapse: [fallen, wait, ended], or null). 46: ruins are walked as caves are (a ruin's scene opens in its first room; the journal's `caveWalked` is `interiorWalked`). 45: caves are walked (interior: where the wanderer is inside one, or null; a cave's scene opens in its first chamber, not at its mouth). 44: the keepers of the stair's seals (enemy layout 8: three great ruins are held by a keeper; their keeps are pinned from the first day; a saved roster would not match). 43: every set of remains is kept (progress.remains is a list), the Wake boost and insight made safe at waystones (tally.boost, .secured, .securedOf; a report's insight.wake and .secured). 42: Heartfall (progress.hearts, expedition.heart, a Heart with the remains; a field's heart is spent by lifting its Heart, not by opening its scene, and its scenes changed). 41: Sidestep is Dodge, for 2 energy (a saved fight: battle save 15; the card's id changed). 40: loot that changes what you do (a saved fight: battle save 14; gear rolls riders and links, rarity by what a piece carries, legendaries, Kindled techniques: what an unopened chest or an elite leaves changed). 39: Glow and weapon skills (a saved fight: battle save 13; the sword's Cleave, the hatchet's Chop and the spear's Set the Spear leave their decks). 38: the bar and two cards (a saved fight: battle save 12; decks of 3 staples; firstEnergy is firstQuick). 37: a new wanderer's first quests (progress.quests). 36: the December review (lone beasts retuned and given traits, the terms of a fight, spoils by fight, the trade, hearts): a saved fight, roster or scene would not match. 35: enemies retuned (longer fights) and champions kept from some pairs: a saved fight or roster would not match. 34: waystones attune on first touch, Wayfarer, the nearest to the pass in the tally and reports. 33: a defeat banks half its insight and leaves the rest with the remains (progress.remains.insight; a report's insight.banked, which the Company's Ledger counts; tally.recovered). 32: the wanderer (progress.wanderer, player.background). 31: off-hand pieces and charms in the gear rolls. 30: gear rolled with affixes in chests, ruins and enemies' loot (what an unopened one holds changed). 29: the sanctuary by the south-west wall, and the tiers and waystones that follow from it

/** The widest sight a player can have (base plus every Cartographer level, Wayfinder, and Mountain vantage). */
const MAX_SIGHT = SIGHT_RADIUS + effectAt('cartographer', maxLevel('cartographer')) + giftOf('wayfinder').sight + 2;

const clone = typeof globalThis.structuredClone === 'function'
  ? (x) => globalThis.structuredClone(x)
  : (x) => JSON.parse(JSON.stringify(x));
const copyHex = (h) => ({ q: h.q, r: h.r });
/** Generator versions that together make a world's baseline. */
const worldVersions = (w) => ({
  terrain: w.generatorVersion, resources: w.resourceLayoutVersion, pois: w.poiLayoutVersion, enemies: w.enemyLayoutVersion,
  anomalies: w.anomalyLayoutVersion, // W11
});

/** The save form of `game` (plain JSON data). */
export function serializeGame(game, { savedAt = new Date().toISOString() } = {}) {
  const w = game.world;
  const p = game.player;
  const save = {
    format: SAVE_FORMAT,
    version: SAVE_VERSION,
    savedAt,
    world: { seed: w.seed, radius: w.radius, sanctuary: copyHex(w.sanctuary), versions: worldVersions(w) },
    clock: serializeClock(game.clock),
    memory: game.memory.serialize(),
    sight: game.memory.sight ?? sightRadiusOf(game),
    changes: game.changes.serialize(),
    journal: game.journal.serialize(),
    enemies: game.enemies.serialize(),
    player: {
      position: copyHex(p.position), health: p.health, maxHealth: p.maxHealth, background: p.background ?? null,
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
  return save;
}

/**
 * Parse saved text and restore it (restoreGame). Never throws.
 * @returns {{ ok: true, game: object, savedAt: string | null, carried?: object } | { ok: false, error: string }}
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
 */
export function restoreGame(data, { radius, makeWorld = createWorld }) {
  try {
    return restore(data, radius, makeWorld);
  } catch (err) {
    return { ok: false, error: `the save could not be read (${err?.message ?? err})` };
  }
}

// ---------------------------------------------------------------- checks

const isInt = (n, min = 0, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(n) && n >= min && n <= max;
const isPlain = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const isHex = (h) => isPlain(h) && Number.isSafeInteger(h.q) && Number.isSafeInteger(h.r);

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
    ?? lordsProblem(p)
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

/** `ground`: where the player may stand (W13: systems/tools.js groundOf, the tools researched); `relicSlots`: with the Relic case. */
function playerProblem(p, ground, pouchCapacity, relicSlots) {
  if (!isPlain(p)) return 'player must be an object';
  if (!isHex(p.position) || !ground.has(p.position) || !ground.isWalkable(p.position)) return 'player stands where they cannot';
  if (!isInt(p.maxHealth, 1)) return 'player maximum health must be at least 1';
  if (!isInt(p.health, 1, p.maxHealth)) return 'player health is impossible';
  if (p.background !== null && !Object.hasOwn(BACKGROUND_BY_ID, p.background)) return `unknown background ${p.background}`;
  return pouchProblem(p.pouch, pouchCapacity) ?? spareProblem(p.spare, p.pouch, pouchCapacity) ?? relicsProblem(p.relics, relicSlots) ?? deckProblem(p.deck) ?? packProblem(p.inventory, 'pack');
}

function logProblem(log) {
  if (!Array.isArray(log) || log.length > LOG_LIMIT) return `log must be a list of at most ${LOG_LIMIT} entries`;
  return log.every((e) => isPlain(e) && typeof e.type === 'string') ? null : 'log entries must be events';
}

/** Recorded uses must belong to a generated node or place and not exceed what it holds. */
function changesProblem(saved, world) {
  for (const [q, r, taken] of saved.gathered ?? []) {
    const node = world.resourceAt({ q, r });
    if (!node || taken > node.uses) return `gathers recorded at ${q}, ${r} do not fit this world`;
  }
  for (const [q, r, taken] of saved.pois ?? []) {
    const poi = world.poiAt({ q, r });
    if (!poi || taken > poi.uses) return `place uses recorded at ${q}, ${r} do not fit this world`;
  }
  return null;
}

// ---------------------------------------------------------------- restore

function restore(data, radius, makeWorld) {
  const fitted = data?.version === SAVE_VERSION ? fitToMoats(data, (seed) => makeWorld(seed, radius), radius) : null;
  if (!fitted) return restoreFitted(data, radius, makeWorld);
  // From before two keeps lay behind water and mountains: the same world but for those. A fight on ground that changed no
  // longer fits and is let go, with its scene; where something else doesn't, what the wanderer has earned is carried over.
  const made = () => fitted.world;
  const r = restoreFitted(fitted.data, radius, made);
  if (r.ok) return r;
  if (fitted.data.battle) {
    const calm = restoreFitted({ ...fitted.data, battle: null, scene: null }, radius, made);
    if (calm.ok) return calm;
  }
  const carried = carry(fitted.data, radius, made, 'the save is from before two of the keeps lay behind water and mountains');
  return carried.ok ? carried : r;
}

/** Restore a save made on this version's land (or carry an older one over). */
function restoreFitted(data, radius, makeWorld) {
  const fail = (error) => ({ ok: false, error });
  if (!isPlain(data) || data.format !== SAVE_FORMAT) return fail('this is not an Everwake save');
  if (data.version !== SAVE_VERSION) {
    const refused = `the save is from another version of Everwake (save format ${data.version}, this one reads ${SAVE_VERSION}); start a new world`;
    if (!isInt(data.version, CARRY_FROM, SAVE_VERSION - 1)) return fail(refused);
    return carry(data, radius, makeWorld, refused);
  }

  const w = data.world;
  if (!isPlain(w)) return fail('world is missing');
  const seed = normalizeSeed(w.seed);
  if (!seed.ok || seed.seed !== w.seed) return fail('world seed is not valid');
  if (w.radius !== radius) return fail(`map size ${w.radius} does not match this version's ${radius}`);
  const world = makeWorld(seed.seed, radius);
  const want = worldVersions(world);
  if (!isPlain(w.versions) || Object.keys(want).some((k) => w.versions[k] !== want[k])) {
    return fail('the save was made with a different world generator');
  }
  if (!isHex(w.sanctuary) || !hexEquals(w.sanctuary, world.sanctuary)) return fail('the world does not match the save (sanctuary moved)');

  const clock = restoreClock(data.clock);
  if (!clock.ok) return fail(clock.error);
  const memory = restoreMapMemory(data.memory, radius);
  if (!memory.ok) return fail(memory.error);
  const changes = restoreWorldChanges(data.changes);
  if (!changes.ok) return fail(changes.error);
  const changeFit = changesProblem(data.changes, world);
  if (changeFit) return fail(changeFit);
  const journal = restoreJournal(data.journal);
  if (!journal.ok) return fail(journal.error);
  const enemies = restoreEnemies(data.enemies, world.enemySpawns ?? [], world);
  if (!enemies.ok) return fail(enemies.error);

  const { progress, expedition } = data;
  const problem = progressProblem(progress)
    ?? attunedProblem(progress.attuned, world)
    ?? anomalyKnowledgeProblem(progress, world)
    ?? leadsProblem(progress, world)
    ?? bearingsProblem(progress.bearings, world)
    ?? scriptProblem(progress, world)
    ?? familiarProblem(progress.familiar)
    ?? playerProblem(data.player, groundOf({ world, progress, player: data.player }), POUCH.capacity + effectsOf({ progress }).pouch, relicSlotsOf({ progress }))
    ?? expeditionProblem(expedition, progress.history, world)
    ?? logProblem(data.log);
  if (problem) return fail(problem);
  if (!isInt(data.sight, 0, MAX_SIGHT)) return fail('sight radius is impossible');
  const pos = data.player.position;
  if (enemies.enemies.at(pos)) return fail('an enemy stands on the player');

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
    trophies: progress.trophies,
    inventory: createInventory({
      items: { ...inv.items },
      equipped: Object.fromEntries(Object.entries(inv.equipped).filter(([, id]) => id !== null)),
    }),
  });
  player.health = data.player.health;
  const game = {
    world, player, memory: memory.memory, changes: changes.changes, journal: journal.journal, clock: clock.clock,
    log: clone(data.log), enemies: enemies.enemies, progress: clone(progress), expedition: clone(expedition),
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
      return { attack: foe && e.attack === enemyAttackBefore(game, foe) ? enemyAttackOf(game, foe) : e.attack, charge: e.charge };
    });
    const misfit = battleFitProblem(battle, game);
    if (misfit) return fail(misfit);
  }
  game.memory.showSight(player.position, data.sight);
  restoreQuestProgress(game);
  return { ok: true, game, savedAt: typeof data.savedAt === 'string' ? data.savedAt : null };
}

/**
 * An older save carried over (systems/saveCarry.js): its world laid out anew, the game built there saved in this
 * version's form and restored with every check. Refused, with why, where that can't be done.
 */
function carry(data, radius, makeWorld, refused) {
  const fail = (why) => ({ ok: false, error: `${refused} (it could not be carried over: ${why})` });
  const w = data.world;
  const seed = isPlain(w) ? normalizeSeed(w.seed) : { ok: false };
  if (!seed.ok || seed.seed !== w.seed) return fail('its world seed is not valid');
  if (w.radius !== radius) return fail(`its map size ${w.radius} is not this version's ${radius}`);
  const world = makeWorld(seed.seed, radius);
  if (!isHex(w.sanctuary) || !hexEquals(w.sanctuary, world.sanctuary)) return fail('its sanctuary has moved');
  const built = carryGame(data, world);
  if (!built.ok) return fail(built.error);
  const r = restore(serializeGame(built.game, { savedAt: typeof data.savedAt === 'string' ? data.savedAt : undefined }), radius, () => world);
  return r.ok ? { ...r, carried: built.carried } : fail(r.error);
}

/**
 * What a save holds, for the start and confirm dialogs:
 * `{ seed, expedition, status, wake, turn, insight, upgrades, mapped, total, places }`.
 */
export function gameSummary(game) {
  return {
    seed: game.world.seed,
    expedition: game.expedition.number,
    status: game.expedition.status,
    wake: game.expedition.status === 'active' ? game.expedition.wake : 0,
    turn: game.clock.turn,
    insight: game.progress.insight,
    upgrades: Object.values(game.progress.upgrades).reduce((a, b) => a + b, 0),
    mapped: game.memory.knownCount,
    total: game.memory.totalCount,
    places: game.journal.entries.filter((e) => e.type === 'discovered').length,
  };
}
