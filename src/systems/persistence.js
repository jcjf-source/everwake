/**
 * The save format (Task 13; format 13 replaced stamina, nights and threat
 * with the Wake): the whole game as versioned, validated JSON.
 *
 *   {
 *     format: 'everwake-save', version: 13, savedAt: ISO time,
 *     world:      { seed, radius, sanctuary, versions: { terrain, resources, pois, enemies } },
 *     clock:      clock.js serializeClock
 *     memory:     mapMemory.js serialize (known and walked hexes)
 *     sight:      last sight radius
 *     changes:    worldChanges.js serialize (spent nodes, used places, site events)
 *     journal:    journal.js serialize
 *     enemies:    enemies.js serialize (position, health, mode per spawn; transient enemies, G09)
 *     player:     { position, health, maxHealth, inventory: { items, equipped }, pouch: [{ id, charges }], relics: [{ id, slotted }] }
 *     expedition: { number, status, startTurn, knownAtStart, tally, wake, wakeCarry, hurtCarry }
 *     battle:     battle.js serialize (the battle under way), or null
 *     scene:      systems/sites.js serializeScene (the site scene under way), or null
 *     progress:   { insight, upgrades, history: [report…], blueprints: [id], prepared: { card: n }, knownRelics: [id] }
 *     log:        the capped game log
 *   }
 *
 * Saves from version 5 on load. Versions 1–4 (Task 13 to G07, before the
 * battle scene) are refused with a reason (G14 removed their migrations).
 * Version 5 carried the movement deck (G03–G08; it is dropped); the
 * tally's `stride`, `cards` and `foundCards` are dropped, and old
 * reports keep their `stride` and `cards` counts. Version 7 (G09, G10)
 * added transient enemies (in the enemies' own version 2), each battle
 * enemy's strength (battle version 2) and the tally's deepest tier (older
 * saves take it from `farthest`); between expeditions there is no
 * transient enemy. Version 8 (G11) added the battle
 * pouch (`player.pouch`; older saves load with an empty one) and the
 * charged instances of a battle under way (battle version 3). A pouch must
 * name charged cards, with charges in range, within its capacity, and a
 * saved battle's instances must match it (systems/battleFlow.js). Version
 * 9 (G12, G13) added the blueprints known (`progress.blueprints`: charged
 * card ids, each once; older saves know BLUEPRINTS.start), the cards
 * crafted at the sanctuary since the last expedition ended
 * (`progress.prepared`, empty during an expedition; older saves have none),
 * and the tally's `cardsFound`, `cardsLeft`, `crafted` and `blueprints`
 * (older tallies start them empty; older reports have none). Version 10
 * (G14) added the tally's `ambushes` and `cardsUsed` (charges played per
 * charged card; older tallies start at none), and a report's insight may
 * have a `depth` part. Version 11 (W03) added site events: the event
 * drawn for each site (world changes version 3; older saves have none, so
 * a ruins already searched keeps its finds) and the scene under way
 * (`scene`; older saves have none). A recorded event must be one that can
 * appear at its site, on an expedition that has happened, at a site whose
 * uses are spent (since version 12, or one discovered and unused); a scene
 * must fit the game (systems/sites.js sceneProblem).
 * Version 12 (W04) added relics: those carried (`player.relics`, each
 * once, at most RELIC_SLOTS slotted; none after a defeat) and those whose
 * catch is known (`progress.knownRelics`); a battle's relic rules (battle
 * version 4, which must match the relics slotted) and a scene's reward
 * pick (`scene.pick`). Older saves load with no relics, none known, no
 * rules and no pick; a pouch card may now hold one charge more than a new
 * one (an Ember Tooth's). Version 12 (W05) also added sighted sites (map
 * memory version 3; version 2 loads with none), and site events drawn on
 * discovery.
 * Version 13 (W06) replaced stamina, fatigue, hunger, nights, threat and
 * the pending dawn of a night ambush with the Wake (`wake`, `wakeCarry`,
 * `hurtCarry`; systems/wake.js) and the tally's `stamina` and
 * `ambushes` with `peakWake`; old reports keep theirs. An older save
 * (`toWake`) has no Wake to convert: an expedition under way in it is
 * ended on load as a return (the pack is kept; a battle or a scene under
 * way is dropped, the site stays spent), and its report is filed. Endurance
 * was cut, so levels of it are refunded as insight (`withoutEndurance`).
 *
 * Cross-checks: the Wake is whole numbers, its carries within range, and no
 * higher than the tally's peak; the pouch fits its capacity (Bandolier
 * included); between expeditions there is no battle, no transient enemy,
 * and the Wake is 0; walked ground is known ground (world/mapMemory.js).
 *
 * The world itself is not saved: it is regenerated from the seed, and the
 * save records which generator versions made it (and where its sanctuary
 * is) so that a save is never applied to a different baseline. Everything
 * else in the game object is saved, including an expedition under way, so a
 * reload resumes exactly where the player stood, mid-chase if need be.
 *
 * `restoreGame` validates every part, and how the parts fit together,
 * before building anything: it never throws and never half-applies. A
 * rejected save is reported with a reason (`error`) the UI can show; it is
 * never changed or deleted here (see systems/saveSlot.js).
 *
 * Simulation only (no DOM).
 */
import { createWorld } from '../world/world.js';
import { normalizeSeed } from '../world/seed.js';
import { hexEquals } from '../world/hex.js';
import { serializeClock, restoreClock } from '../core/clock.js';
import { POUCH, WAKE } from '../data/expeditionTuning.js';
import { EIGHTHS } from './wake.js';
import { restoreMapMemory, SIGHT_RADIUS } from '../world/mapMemory.js';
import { restoreWorldChanges } from '../world/worldChanges.js';
import { restoreJournal } from './journal.js';
import { restoreEnemies } from './enemies.js';
import { createPlayer } from '../entities/player.js';
import { createInventory } from './inventory.js';
import { ITEM_IDS, SLOTS, slotOf } from '../data/items.js';
import { ENEMY_TYPE_IDS } from '../data/enemies.js';
import { UPGRADE_IDS, maxLevel, effectAt, upgradeEffects } from '../data/upgrades.js';
import { sightRadiusOf, finishExpedition } from './expedition.js';
import { LOG_LIMIT } from '../core/game.js';
import { restoreBattle } from './battle.js';
import { battleFitProblem } from './battleFlow.js';
import { TIERS } from '../data/expeditionTuning.js';
import { tierIndexAt } from '../world/tiers.js';
import { pouchProblem } from './pouch.js';
import { CHARGED_CARD_IDS } from '../data/battleCards.js';
import { blueprintsProblem, startingBlueprints } from './blueprints.js';
import { sceneProblem, serializeScene } from './sites.js';
import { EVENTS } from '../data/events.js';
import { relicsProblem, knownRelicsProblem } from './relics.js';

export const SAVE_FORMAT = 'everwake-save';
export const SAVE_VERSION = 13;

/** The oldest save format that still loads (G14 removed the migrations for 1–4). */
export const OLDEST_SAVE_VERSION = 5;

/** The widest sight a player can have (base plus every Cartographer level). */
const MAX_SIGHT = SIGHT_RADIUS + effectAt('cartographer', maxLevel('cartographer'));

const clone = (x) => JSON.parse(JSON.stringify(x));
const copyHex = (h) => ({ q: h.q, r: h.r });
/** Generator versions that together make a world's baseline. */
const worldVersions = (w) => ({
  terrain: w.generatorVersion, resources: w.resourceLayoutVersion, pois: w.poiLayoutVersion, enemies: w.enemyLayoutVersion,
});

/** The save form of `game` (plain JSON data). */
export function serializeGame(game, { savedAt = new Date().toISOString() } = {}) {
  const w = game.world;
  const p = game.player;
  return {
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
      position: copyHex(p.position), health: p.health, maxHealth: p.maxHealth,
      inventory: { items: { ...p.inventory.items }, equipped: { ...p.inventory.equipped } },
      pouch: (p.pouch ?? []).map((c) => ({ id: c.id, charges: c.charges })),
      relics: (p.relics ?? []).map((r) => ({ id: r.id, slotted: r.slotted })),
    },
    expedition: clone(game.expedition),
    battle: game.battle ? game.battle.serialize() : null,
    scene: serializeScene(game.scene),
    progress: clone(game.progress),
    log: clone(game.log),
  };
}

/**
 * Parse saved text and restore it (restoreGame). Never throws.
 * @returns {{ ok: true, game: object, savedAt: string | null } | { ok: false, error: string }}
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
 * Validate a save and rebuild the game from it. Never throws, never
 * half-applies.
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
  const items = bundleProblem(inv.items, ITEM_IDS, `${name} items`);
  if (items) return items;
  if (!isPlain(inv.equipped)) return `${name} equipment must be an object`;
  for (const [slot, id] of Object.entries(inv.equipped)) {
    if (!SLOTS.includes(slot)) return `${name} has unknown slot ${slot}`;
    if (id !== null && slotOf(id) !== slot) return `${name} cannot wear ${id} as ${slot}`;
  }
  return null;
}

const CARD_TALLY_BUNDLES = ['cardsFound', 'cardsLeft', 'crafted', 'cardsUsed'];
const TALLY_COUNTS = ['steps', 'farthest', 'places', 'explored', 'peakWake', 'battlesWon', 'battlesFled', 'deepest'];
const REPORT_COUNTS_SINCE_G03 = ['stride', 'cards', 'stamina', 'nights', 'battlesWon', 'battlesFled', 'ambushes', 'peakWake'];
/** Causes other than an enemy: hunger (G05 to W05), the Wake (W06). */
const OTHER_CAUSES = ['hunger', 'wake'];
const REPORT_COUNTS = ['startTurn', 'endTurn', 'turns', 'steps', 'farthest', 'mapped', 'places', 'explored'];
const INSIGHT_PARTS = ['mapping', 'places', 'explored', 'enemies', 'total'];

function tallyProblem(t, name) {
  if (!isPlain(t)) return `${name} must be an object`;
  for (const k of TALLY_COUNTS) if (!isInt(t[k])) return `${name} ${k} must be a whole number`;
  if (t.deepest >= TIERS.length) return `${name} deepest tier is impossible`;
  return bundleProblem(t.gathered, ITEM_IDS, `${name} gathered`)
    ?? bundleProblem(t.found, ITEM_IDS, `${name} found`)
    ?? bundleProblem(t.defeated, ENEMY_TYPE_IDS, `${name} defeated`)
    ?? cardTallyProblem(t, name, true);
}

/**
 * Problem with the charged-card parts of a tally or report (G12–G14), or
 * null: cards found, cards left behind, cards crafted, charges used
 * (`{ id: n }` of charged cards) and blueprints learned. `required`: a
 * tally must have them all; a report has each only if it was made since
 * the save version that added it (9, or 10 for `cardsUsed`).
 */
function cardTallyProblem(t, name, required) {
  for (const k of CARD_TALLY_BUNDLES) {
    if (!required && !(k in t)) continue;
    const problem = bundleProblem(t[k], CHARGED_CARD_IDS, `${name} ${k}`);
    if (problem) return problem;
  }
  if (!required && !('blueprints' in t)) return null;
  const bp = blueprintsProblem(t.blueprints);
  return bp ? `${name} ${bp}` : null;
}

function reportProblem(r, i, turn) {
  const name = `expedition report ${i + 1}`;
  if (!isPlain(r)) return `${name} is not an object`;
  if (r.number !== i + 1) return `${name} has the wrong number`;
  for (const k of REPORT_COUNTS) if (!isInt(r[k])) return `${name} ${k} must be a whole number`;
  for (const k of REPORT_COUNTS_SINCE_G03) if (k in r && !isInt(r[k])) return `${name} ${k} must be a whole number`;
  if ('deepest' in r && !isInt(r.deepest, 0, TIERS.length - 1)) return `${name} deepest tier is impossible`;
  if (r.endTurn < r.startTurn || r.turns !== r.endTurn - r.startTurn || r.endTurn > turn) return `${name} has impossible turns`;
  if (r.outcome !== 'returned' && r.outcome !== 'defeated') return `${name} has unknown outcome ${r.outcome}`;
  if (r.cause !== null && !(r.outcome === 'defeated' && (ENEMY_TYPE_IDS.includes(r.cause) || OTHER_CAUSES.includes(r.cause)))) return `${name} has an impossible cause`;
  const parts = bundleProblem(r.gathered, ITEM_IDS, `${name} gathered`)
    ?? bundleProblem(r.found, ITEM_IDS, `${name} found`)
    ?? bundleProblem(r.defeated, ENEMY_TYPE_IDS, `${name} defeated`)
    ?? packProblem(r.pack, `${name} pack`)
    ?? cardTallyProblem(r, name, false);
  if (parts) return parts;
  if (!isPlain(r.insight) || !INSIGHT_PARTS.every((k) => isInt(r.insight[k]))) return `${name} insight is malformed`;
  if ('depth' in r.insight && !isInt(r.insight.depth)) return `${name} insight is malformed`;
  const sum = r.insight.mapping + r.insight.places + r.insight.explored + r.insight.enemies + (r.insight.depth ?? 0);
  if (sum !== r.insight.total) return `${name} insight does not add up`;
  return null;
}

function progressProblem(p, turn) {
  if (!isPlain(p)) return 'progress must be an object';
  if (!isInt(p.insight)) return 'insight must be a whole number';
  if (!isPlain(p.upgrades)) return 'upgrades must be an object';
  for (const [id, level] of Object.entries(p.upgrades)) {
    if (!UPGRADE_IDS.includes(id)) return `unknown upgrade ${id}`;
    if (!isInt(level, 1, maxLevel(id))) return `upgrade ${id} has impossible level ${level}`;
  }
  const bp = blueprintsProblem(p.blueprints);
  if (bp) return bp;
  const prepared = bundleProblem(p.prepared, CHARGED_CARD_IDS, 'cards crafted at the sanctuary');
  if (prepared) return prepared;
  const known = knownRelicsProblem(p.knownRelics);
  if (known) return known;
  if (!Array.isArray(p.history)) return 'expedition history must be a list';
  for (let i = 0; i < p.history.length; i++) {
    const problem = reportProblem(p.history[i], i, turn);
    if (problem) return problem;
  }
  return null;
}

function expeditionProblem(x, { turn, known, history }) {
  if (!isPlain(x)) return 'expedition must be an object';
  if (!isInt(x.number, 1)) return 'expedition number must be at least 1';
  if (x.status !== 'active' && x.status !== 'ended') return `unknown expedition status ${x.status}`;
  if (!isInt(x.startTurn, 0, turn)) return 'expedition start turn is impossible';
  if (!isInt(x.knownAtStart, 0, known)) return 'expedition start map count is impossible';
  const finished = x.status === 'ended' ? x.number : x.number - 1;
  if (history.length !== finished) return `expedition ${x.number} does not match ${history.length} reports`;
  if (!isInt(x.wake)) return 'expedition Wake must be a whole number';
  if (!isInt(x.wakeCarry, 0, EIGHTHS - 1) || !isInt(x.hurtCarry, 0, WAKE.hurtCost - 1)) return 'expedition Wake carries are out of range';
  if (x.status === 'ended' && (x.wake !== 0 || x.wakeCarry !== 0 || x.hurtCarry !== 0)) return 'the Wake must be 0 between expeditions';
  const tally = tallyProblem(x.tally, 'expedition tally');
  if (tally) return tally;
  if (x.wake > x.tally.peakWake) return 'expedition Wake is above its peak';
  return null;
}

function playerProblem(p, world, version, pouchCapacity) {
  if (!isPlain(p)) return 'player must be an object';
  if (!isHex(p.position) || !world.has(p.position) || !world.isWalkable(p.position)) return 'player stands where they cannot';
  if (!isInt(p.maxHealth, 1)) return 'player maximum health must be at least 1';
  if (!isInt(p.health, 1, p.maxHealth)) return 'player health is impossible';
  if (version >= 8) {
    const pouch = pouchProblem(p.pouch, pouchCapacity);
    if (pouch) return pouch;
  }
  if (version >= 12) {
    const relics = relicsProblem(p.relics);
    if (relics) return relics;
  }
  return packProblem(p.inventory, 'pack');
}

function logProblem(log) {
  if (!Array.isArray(log) || log.length > LOG_LIMIT) return `log must be a list of at most ${LOG_LIMIT} entries`;
  return log.every((e) => isPlain(e) && typeof e.type === 'string') ? null : 'log entries must be events';
}

/**
 * Recorded uses must belong to a generated node or place and not exceed
 * what it holds. A recorded site event must fit its site, at a site whose
 * uses are spent (W03) or, since W05, one the player has discovered (its
 * hex known or sighted): events are drawn on discovery. Sighted sites must
 * be places of this world.
 */
function changesProblem(saved, world, memory) {
  for (const [q, r, taken] of saved.gathered ?? []) {
    const node = world.resourceAt({ q, r });
    if (!node || taken > node.uses) return `gathers recorded at ${q}, ${r} do not fit this world`;
  }
  for (const [q, r, taken] of saved.pois ?? []) {
    const poi = world.poiAt({ q, r });
    if (!poi || taken > poi.uses) return `place uses recorded at ${q}, ${r} do not fit this world`;
  }
  const used = new Map((saved.pois ?? []).map(([q, r, taken]) => [`${q},${r}`, taken]));
  for (const [q, r, id] of saved.events ?? []) {
    const poi = world.poiAt({ q, r });
    const event = Object.hasOwn(EVENTS.byId, id) ? EVENTS.byId[id] : null;
    const spent = used.get(`${q},${r}`) === poi?.uses;
    const found = memory.isKnown({ q, r }) || memory.isSighted({ q, r });
    if (!poi || !event || !event.sites.includes(poi.type) || !(spent || (found && !used.has(`${q},${r}`)))) {
      return `the site event recorded at ${q}, ${r} does not fit this world`;
    }
  }
  for (const h of memory.sightedHexes()) if (!world.poiAt(h)) return `a site sighted at ${h.q}, ${h.r} is not in this world`;
  return null;
}

/** Migrate version 5–6 tallies: the movement deck's counts go (v5) and the deepest tier comes from the farthest point (v7). */
function migrateExpedition(raw, data) {
  if (!isPlain(raw) || !isPlain(raw.tally)) return raw;
  const t = { ...raw.tally };
  delete t.stride;
  delete t.cards;
  delete t.foundCards;
  if (data.version < 7 && !('deepest' in t)) t.deepest = isInt(t.farthest) ? tierIndexAt(t.farthest) : 0;
  return { ...raw, tally: t };
}

/**
 * Saves before version 9 (G12, G13): the tally gains its charged-card
 * parts, empty; before version 10 (G14) its charges used, none.
 */
function withCardTally(ex, data) {
  if (data.version >= 10 || !isPlain(ex) || !isPlain(ex.tally)) return ex;
  const t = data.version < 9 ? { cardsFound: {}, cardsLeft: {}, crafted: {}, blueprints: [], ...ex.tally } : { ...ex.tally };
  return { ...ex, tally: { cardsUsed: {}, ...t } };
}

const OLD_CLOCK_FIELDS = ['nights', 'threat', 'hungry', 'fatigue', 'stamina', 'dayStamina', 'dawnPending'];

/**
 * Saves before version 13 (W06): the day clock and threat go, and the
 * Wake comes in at 0 (its peak too); the tally's stamina and ambushes go.
 * `endOnLoad`: the expedition was under way, so it ends as a return once
 * the game is built (restore).
 */
function toWake(ex, data) {
  if (data.version >= 13 || !isPlain(ex)) return { expedition: ex, endOnLoad: false };
  const out = { ...ex, wake: 0, wakeCarry: 0, hurtCarry: 0 };
  for (const k of OLD_CLOCK_FIELDS) delete out[k];
  if (isPlain(ex.tally)) {
    const t = { ...ex.tally, peakWake: 0 };
    delete t.stamina;
    delete t.ambushes;
    out.tally = t;
  }
  return { expedition: out, endOnLoad: ex.status === 'active' };
}

/** Saves before version 13 (W06): Endurance levels are gone, and the insight they cost comes back. */
function withoutEndurance(progress, data) {
  if (data.version >= 13 || !isPlain(progress) || !isPlain(progress.upgrades) || !Object.hasOwn(progress.upgrades, 'endurance')) return progress;
  const ENDURANCE_COSTS = [30, 60, 100]; // its costs before W06 (data/upgrades.js)
  const level = progress.upgrades.endurance;
  const upgrades = { ...progress.upgrades };
  delete upgrades.endurance;
  const refund = isInt(level, 1, ENDURANCE_COSTS.length) ? ENDURANCE_COSTS.slice(0, level).reduce((a, b) => a + b, 0) : 0;
  return { ...progress, upgrades, insight: isInt(progress.insight) ? progress.insight + refund : progress.insight };
}

/** Saves before version 12 (W04): no relics known. */
function withKnownRelics(progress, data) {
  if (data.version >= 12 || !isPlain(progress)) return progress;
  return { knownRelics: [], ...progress };
}

/** Saves before version 9 (G12, G13): the starting blueprints, and no cards crafted at the sanctuary. */
function withBlueprints(progress, data) {
  if (data.version >= 9 || !isPlain(progress)) return progress;
  return { blueprints: startingBlueprints(), prepared: {}, ...progress };
}

// ---------------------------------------------------------------- restore

function restore(data, radius, makeWorld) {
  const fail = (error) => ({ ok: false, error });
  if (!isPlain(data) || data.format !== SAVE_FORMAT) return fail('this is not an Everwake save');
  if (Number.isSafeInteger(data.version) && data.version > SAVE_VERSION) return fail(`the save was made by a newer version of Everwake (save format ${data.version})`);
  if (Number.isSafeInteger(data.version) && data.version >= 1 && data.version < OLDEST_SAVE_VERSION) {
    return fail(`the save is too old to load (save format ${data.version}, from before the battle scene); start a new game`);
  }
  if (!Number.isSafeInteger(data.version) || data.version < OLDEST_SAVE_VERSION) return fail(`unsupported save format ${data.version}`);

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
  const turn = clock.clock.turn;
  const memory = restoreMapMemory(data.memory, radius);
  if (!memory.ok) return fail(memory.error);
  const changes = restoreWorldChanges(data.changes);
  if (!changes.ok) return fail(changes.error);
  const changeFit = changesProblem(data.changes, world, memory.memory);
  if (changeFit) return fail(changeFit);
  const journal = restoreJournal(data.journal);
  if (!journal.ok) return fail(journal.error);
  for (const e of journal.journal.entries) {
    if (e.turn > turn || !world.poiAt(e.at)) return fail('journal entries do not fit this world');
  }
  const enemies = restoreEnemies(data.enemies, world.enemySpawns ?? [], world);
  if (!enemies.ok) return fail(enemies.error);

  const { expedition, endOnLoad } = toWake(withCardTally(data.version < 7 ? migrateExpedition(data.expedition, data) : data.expedition, data), data);
  // Version 5 reports may carry the movement deck's `foundCards`: dropped.
  const progress = withoutEndurance(withKnownRelics(withBlueprints(isPlain(data.progress) && Array.isArray(data.progress.history) && data.version < 6
    ? {
        ...data.progress,
        history: data.progress.history.map((r) => {
          if (!isPlain(r) || !('foundCards' in r)) return r;
          const copy = { ...r };
          delete copy.foundCards;
          return copy;
        }),
      }
    : data.progress, data), data), data);

  const progressIssue = progressProblem(progress, turn);
  if (progressIssue) return fail(progressIssue);
  // G14: the pouch's ceiling the upgrades owned allow (systems/pouch.js pouchCapacityOf).
  const effects = upgradeEffects(progress.upgrades);
  const problem = playerProblem(data.player, world, data.version, POUCH.capacity + effects.pouch)
    ?? expeditionProblem(expedition, { turn, known: memory.memory.knownCount, history: progress.history })
    ?? logProblem(data.log);
  if (problem) return fail(problem);

  // Allow older saves whose sight included Scout (+2) to clamp gracefully if < 6, or reject impossible sight on v6.
  const maxAllowedSight = data.version < 6 ? MAX_SIGHT + 2 : MAX_SIGHT;
  if (!isInt(data.sight, 0, maxAllowedSight)) return fail('sight radius is impossible');
  const pos = data.player.position;
  if (enemies.enemies.at(pos)) return fail('an enemy stands on the player');
  if (expedition.status === 'ended' && !hexEquals(pos, world.sanctuary)) return fail('between expeditions the player must be at the sanctuary');
  if (expedition.status === 'ended' && enemies.enemies.list.some((e) => e.transient)) return fail('transient enemies are saved between expeditions');
  // After a defeat the pouch holds at most what was crafted since (G13).
  const craftedSince = Object.values(progress.prepared).reduce((a, b) => a + b, 0);
  if (data.version >= 8 && expedition.status === 'ended' && progress.history.at(-1)?.outcome === 'defeated' && data.player.pouch.length > craftedSince) {
    return fail('the pouch is kept after a defeat');
  }
  const relics = data.version >= 12 ? data.player.relics : [];
  if (expedition.status === 'ended' && progress.history.at(-1)?.outcome === 'defeated' && relics.length > 0) {
    return fail('relics are kept after a defeat');
  }

  let battle = null;
  let strength = true;
  if (!('battle' in data)) return fail('the save does not say whether a battle is under way');
  // W06: an expedition ended on load drops the battle it was in (its enemies' strength came from threat).
  if (data.battle !== null && !endOnLoad) {
    const restored = restoreBattle(data.battle, world.seedNumber >>> 0);
    if (!restored.ok) return fail(restored.error);
    battle = restored.battle;
    strength = data.battle.version !== 1; // a battle saved before enemies carried their own strength
  }
  if (battle && expedition.status !== 'active') return fail('a battle is under way between expeditions');
  if (expedition.status === 'active' && Object.keys(progress.prepared).length > 0) return fail('cards crafted at the sanctuary are saved during an expedition');
  if (data.version >= 11 && !('scene' in data)) return fail('the save does not say whether a scene is under way');
  const scene = data.version >= 11 && !endOnLoad ? data.scene : null;
  if (changes.changes.siteEvents().some((e) => e.expedition > expedition.number)) return fail('a site event is recorded on an expedition still to come');

  const inv = data.player.inventory;
  const player = createPlayer(pos, {
    maxHealth: data.player.maxHealth,
    pouch: data.version >= 8 ? data.player.pouch : [],
    relics,
    inventory: createInventory({
      items: { ...inv.items },
      equipped: Object.fromEntries(Object.entries(inv.equipped).filter(([, id]) => id !== null)),
    }),
  });
  player.health = data.player.health;
  const game = {
    world, player, memory: memory.memory, changes: changes.changes, journal: journal.journal, clock: clock.clock,
    log: clone(data.log), enemies: enemies.enemies, progress: clone(progress), expedition: clone(expedition),
    battle, scene: null,
  };
  if (battle) {
    const misfit = battleFitProblem(battle, game, { strength });
    if (misfit) return fail(misfit);
  }
  const sceneIssue = sceneProblem(scene, game);
  if (sceneIssue) return fail(sceneIssue);
  game.scene = scene === null ? null : clone(scene);
  if (endOnLoad) {
    // W06: the expedition under way when the Wake came in ends as a return; the player is home.
    finishExpedition(game, { type: 'returned', number: expedition.number });
    game.player.position = copyHex(world.sanctuary);
  }
  game.memory.showSight(game.player.position, Math.min(data.sight, MAX_SIGHT));
  return { ok: true, game, savedAt: typeof data.savedAt === 'string' ? data.savedAt : null };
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
