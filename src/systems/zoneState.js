/** The same map snapshot is used for changing zones and for saving a campaign. */
import { createZoneWorld, playableZone, zoneSeed } from '../world/zones.js';
import { hexEquals } from '../world/hex.js';
import { giftOf } from '../data/wanderer.js';
import { effectAt, maxLevel } from '../data/upgrades.js';
import { createMapMemory, restoreMapMemory, SIGHT_RADIUS } from '../world/mapMemory.js';
import { createWorldChanges, restoreWorldChanges } from '../world/worldChanges.js';
import { createJournal, restoreJournal } from './journal.js';
import { createEnemies, restoreEnemies } from './enemies.js';
import { createZoneProgress, ZONE_PROGRESS_KEYS } from './progression.js';
import { groundOf } from './tools.js';
import { sightRadiusOf } from './expedition.js';
import { attunedProblem } from './waystones.js';
import { bearingsProblem } from './fieldBearings.js';
import { leadsProblem } from './leads.js';
import { scriptProblem } from './script.js';
import { lordsProblem } from './lords.js';
import { anomalyKnowledgeProblem } from './anomalies.js';
import { clone, isInt, isPlain, isHex, fail } from './saveValues.js';

/** The active zone's generated map and mutable state. Only the active map is live. */
export function createZoneState(world) {
  return {
    world, memory: createMapMemory(world.radius), changes: createWorldChanges(), journal: createJournal(),
    enemies: createEnemies(world.enemySpawns ?? [], world), zoneProgress: createZoneProgress(),
  };
}

/** Base, full Cartographer and Wayfinder, before the best vantage in each world. */
const MAX_FLAT_SIGHT = SIGHT_RADIUS + effectAt('cartographer', maxLevel('cartographer')) + giftOf('wayfinder').sight;

const copyHex = (h) => ({ q: h.q, r: h.r });
/** Generator versions that together make a world's baseline. */
const worldVersions = (w) => ({
  terrain: w.generatorVersion, resources: w.resourceLayoutVersion, pois: w.poiLayoutVersion, enemies: w.enemyLayoutVersion,
  anomalies: w.anomalyLayoutVersion, // W11
});

/** Capture the active map without storing its generated tiles or a copy of the character. */
export function serializeZone(game) {
  const w = game.world;
  return {
    world: { seed: w.seed, radius: w.radius, sanctuary: copyHex(w.sanctuary), versions: worldVersions(w) },
    position: copyHex(game.player.position),
    ...(game.ship ? { ship:clone(game.ship) } : {}),
    memory: game.memory.serialize(),
    sight: game.memory.sight ?? sightRadiusOf(game),
    changes: game.changes.serialize(),
    journal: game.journal.serialize(),
    enemies: game.enemies.serialize(),
    progress: clone(game.zoneProgress),
  };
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

/**
 * Check one zone of a save and build its state. With `opts.mend` (a save being loaded, not one being written) a ship
 * over today's limits is brought within them (systems/fleetSettle.js) and `settled` lists what was changed. `sight` is
 * the reach of the last look about, cut back too where the lookout no longer sees as far.
 */
export function restoreZone(data, seed, id, progress, opts = {}) {
  const radius = opts.radius ?? playableZone(id).radius;
  const w = data.world;
  if (!isPlain(w)) return fail('world is missing');
  if (w.seed !== zoneSeed(seed, id)) return fail('world seed does not match the zone');
  if (w.radius !== radius) return fail(`map size ${w.radius} does not match this version's ${radius}`);
  const world = createZoneWorld(seed, id, { ...opts, terrainVersion:w.versions?.terrain });
  const want = worldVersions(world);
  if (!isPlain(w.versions) || Object.keys(want).some((k) => w.versions[k] !== want[k])) {
    return fail('the save was made with a different world generator');
  }
  if (!isHex(w.sanctuary) || !hexEquals(w.sanctuary, world.sanctuary)) return fail('the world does not match the save (sanctuary moved)');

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

  const zoneProgress = data.progress;
  if (!isPlain(zoneProgress) || Object.keys(zoneProgress).some((k) => !ZONE_PROGRESS_KEYS.includes(k))) {
    return fail('invalid zone progress');
  }
  const problem = attunedProblem(zoneProgress.attuned, world)
    ?? lordsProblem(progress, zoneProgress)
    ?? anomalyKnowledgeProblem(progress, zoneProgress, world)
    ?? leadsProblem(progress, zoneProgress, world)
    ?? bearingsProblem(zoneProgress.bearings, world)
    ?? scriptProblem(progress, zoneProgress, world);
  if (problem) return fail(problem);
  const position = data.position;
  if (!isHex(position) || !world.has(position)) return fail('player stands where they cannot');
  let { ship } = data;
  let settled;
  if (ship !== undefined && !world.shipping?.fleetFits(ship, world, position)) {
    settled = opts.mend ? world.shipping?.settleFleet?.(ship, world, position) : null;
    if (!settled) return fail('invalid ship or mooring');
    ship = settled.ship;
  }
  const maxSight=Math.max(MAX_FLAT_SIGHT + (world.maxVantage ?? 2), world.shipping?.mastSight?.(ship) ?? 0);
  if (!isInt(data.sight, 0, opts.mend ? undefined : maxSight)) return fail('sight radius is impossible');
  const sight = Math.min(data.sight, maxSight);
  const ground = groundOf({ world, progress, player: { position } });
  if (!ground.isWalkable(position) && ship?.shore !== null) return fail('player stands where they cannot');
  if (enemies.enemies.at(position)) return fail('an enemy stands on the player');
  const state = {
    world, memory: memory.memory, changes: changes.changes, journal: journal.journal,
    enemies: enemies.enemies, zoneProgress: clone(zoneProgress),
    ...(ship ? { ship:clone(ship) } : {}),
  };
  return { ok: true, state, sight, ...(settled ? { settled: settled.notes } : {}) };
}
