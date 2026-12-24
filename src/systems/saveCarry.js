/**
 * Carrying a save over from an older version of Everwake (systems/persistence.js).
 *
 * The world is not saved: it is laid out again from the seed. So when a new
 * version lays the land out differently (where the keeps are, what guards a
 * ruin, what scenes a site deals), a save made on the old layout no longer
 * fits it. Rather than refuse it, `carryGame` keeps what the wanderer has
 * earned and lays the world out anew around it:
 *
 *  - kept: `progress` (insight, upgrades, research, the ledger, quests,
 *    masteries, waystones attuned, remains, trophies…), and the pack, the
 *    pouch and the relics as they were;
 *  - kept on the new layout: the keepers that had fallen (by type: an old keep
 *    is told by the journal's `discovered { keep }`, and whether its keeper
 *    fell by the old roster, whose ids each world keeps for its spawns), the
 *    lords whose trophies are held, and the stair if it had been opened;
 *  - laid out again: the map, the journal, the land's spent sites, the
 *    enemies. The wanderer is at the sanctuary between expeditions;
 *  - let go: an expedition under way (what it had found and earned so far,
 *    and a Heart carried), a fight or a scene under way, a found card waiting
 *    for room in the pouch.
 *
 * It only builds the game: persistence.js saves it in the current form and
 * loads that with every check, so a carried save that would not fit is
 * refused as any other.
 *
 * **Which versions:** 50 and 51. Version 52 already fits the current map
 * and is migrated in place by persistence.js. A new version
 * that changes the form of `progress` or of the pack, pouch, relics or deck
 * must either convert the old form here or raise CARRY_FROM to itself.
 *
 * Simulation only (no DOM).
 */
import { createGame } from '../core/game.js';
import { createPlayer } from '../entities/player.js';
import { createInventory } from './inventory.js';
import { createExpedition, maxHealthOf } from './expedition.js';
import { startingDeck } from './deck.js';
import { wandererOf } from './wanderer.js';
import { trophiesOf } from './lords.js';
import { heldTrophies } from '../data/trophies.js';
import { keepersOf } from './keepers.js';
import { bearingsThatFit } from './fieldBearings.js';
import { relicDef } from '../data/relics.js';
import { hexEquals } from '../world/hex.js';
import { KEEPERS } from '../data/expeditionTuning.js';
import { ZONE_PROGRESS_KEYS } from './progression.js';

/** The oldest save version that can be carried over (50: the countries' creatures and packs). */
export const CARRY_FROM = 50;

const isPlain = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const clone = (x) => JSON.parse(JSON.stringify(x));

/** Formats 50–52 kept both kinds of progress in one object. Leave the source untouched. */
export function splitLegacyProgress(old) {
  const progress = { ...old };
  const zoneProgress = {};
  for (const key of ZONE_PROGRESS_KEYS) {
    if (!Object.hasOwn(progress, key)) continue;
    zoneProgress[key] = progress[key];
    delete progress[key];
  }
  return { progress, zoneProgress };
}

/**
 * The keeper types that had fallen in an old save, for `world` (the new layout): `[type…]`.
 * Each old keep is pinned in the journal with its keeper (`discovered { keep }`); its keeper is the spawn whose
 * site is that keep, and the old roster gives its health by id. Where the roster can't be read that way (a
 * different count of spawns), the quest for the seals stands for the seals it needs, the first keeps' first.
 */
export function fallenKeepers(data, world, game) {
  const keeps = (data.journal?.entries ?? []).filter((e) => e?.type === 'discovered' && typeof e.keep === 'string' && e.at);
  const list = Array.isArray(data.enemies?.list) ? data.enemies.list : null;
  const spawns = world.enemySpawns ?? [];
  if (list && list.length === spawns.length) {
    const health = new Map(list.filter(Array.isArray).map(([id, , , h]) => [id, h]));
    const fallen = [];
    for (const k of keeps) {
      const spawn = spawns.find((s) => s.site && hexEquals(s.site, k.at));
      if (spawn && Number.isFinite(health.get(spawn.id)) && health.get(spawn.id) <= 0 && !fallen.includes(k.keep)) fallen.push(k.keep);
    }
    return fallen;
  }
  if (!data.progress?.quests?.includes?.('seals')) return [];
  return keepersOf(game).slice(0, KEEPERS.needed).map((k) => k.type);
}

/** Uses of the pass recorded in an old save (the stair opened), or 0. */
function passUses(data, world) {
  const at = world.pass?.at;
  const row = at && (data.changes?.pois ?? []).find((p) => Array.isArray(p) && p[0] === at.q && p[1] === at.r);
  return row && Number.isSafeInteger(row[2]) && row[2] > 0 ? row[2] : 0;
}

/**
 * Build a game of this version from an old save `data` on `world` (the world its seed makes now).
 * @returns {{ ok: true, game: object, carried: { from: number, dropped: boolean, keepers: string[] } }
 *   | { ok: false, error: string }}
 *   `dropped`: an expedition under way was let go.
 */
export function carryGame(data, world) {
  const { progress, expedition, player: was } = data;
  if (!isPlain(progress) || !Array.isArray(progress.history)) return { ok: false, error: 'its progress can’t be read' };
  if (!isPlain(expedition) || !isPlain(was) || !isPlain(was.inventory)) return { ok: false, error: 'its wanderer can’t be read' };

  const game = createGame(world);
  Object.assign(game, splitLegacyProgress(clone(progress)));
  // A bearing on a field that is not there any more is let go.
  if (game.zoneProgress.bearings) game.zoneProgress.bearings = bearingsThatFit(game.zoneProgress.bearings, world);

  // Between expeditions: the last one ended. An expedition under way is let go (it is not reported); on the first
  // there is nothing to be between, so the wanderer is at the sanctuary at the start of it, as on a new world.
  const done = progress.history.length;
  const dropped = expedition.status !== 'ended';
  if (done > 0) game.expedition = { ...createExpedition(game, done), status: 'ended' };

  // The wanderer, as a new expedition would make them (systems/expedition.js beginExpedition), with what they had.
  const relics = Array.isArray(was.relics) ? clone(was.relics) : [];
  const relicHealth = relics.filter((r) => r?.slotted).reduce((n, r) => n + (relicDef(r.id)?.rules.maxHealth ?? 0), 0);
  const equipped = isPlain(was.inventory.equipped) ? was.inventory.equipped : {};
  game.player = createPlayer(world.sanctuary, {
    maxHealth: maxHealthOf(game) + relicHealth,
    inventory: createInventory({ items: { ...was.inventory.items }, equipped: Object.fromEntries(Object.entries(equipped).filter(([, id]) => id !== null)) }),
    pouch: Array.isArray(was.pouch) ? clone(was.pouch) : [],
    relics,
    deck: startingDeck(game),
    background: wandererOf(game).background,
    trophies: heldTrophies(game.progress),
  });

  // What had fallen for good: the keepers (by type) and the lords whose trophies are held.
  const keepers = fallenKeepers(data, world, game);
  for (const k of keepersOf(game)) if (keepers.includes(k.type)) k.health = 0;
  const lords = trophiesOf(game);
  for (const e of game.enemies.list) if (!e.transient && lords.includes(e.type)) e.health = 0;
  // The stair, if it had been opened (systems/relics.js isPassOpen).
  const pass = passUses(data, world);
  if (pass) game.changes.recordPoiUse(world.pass.at, pass);

  game.log.push({ type: 'saveCarried', from: data.version, dropped, keepers: keepers.length });
  return { ok: true, game, carried: { from: data.version, dropped, keepers } };
}
