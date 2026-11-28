/**
 * Dawn (the last step of the nightly tick, systems/night.js) and the
 * enemies a night brings (G09).
 *
 * `breakDawn` is the same for every night: after an undisturbed camp it runs
 * at once; after a night ambush (README decision 22) it runs when the
 * battle ends in a win or a flee (systems/battleFlow.js endBattle), from
 * the `dawnPending` the camp left on the expedition. Either way:
 *  - unspent stamina is lost, and stamina refills to `dawnStamina`
 *    (fatigue taken from the day's ceiling, Endurance included);
 *  - at threat THREAT.extraSpawnsFrom or more, THREAT.extraSpawnsPerDawn
 *    extra beasts appear beyond your sight, on seeded hexes their type
 *    suits (`threatSpawns`); from THREAT.packsFrom a wolf comes with a
 *    second. They are *transient*: removed when the expedition ends.
 *
 * Placement follows the world's spawn rules: walkable dry land, not on a
 * point of interest, outside the sanctuary ward, on no one's hex.
 *
 * Simulation only (no DOM).
 */
import { BASE_STAMINA, MIN_DAY_STAMINA, NIGHT, THREAT } from '../data/expeditionTuning.js';
import { ENEMY_TYPES, ENEMY_TYPE_IDS } from '../data/enemies.js';
import { effectsOf } from '../data/upgrades.js';
import { SIGHT_RADIUS } from '../world/mapMemory.js';
import { DIRECTIONS, hexDistance, hexEquals, hexesInRange, hexNeighbor } from '../world/hex.js';
import { hashInts, toUnit } from '../core/rng.js';
import { inSanctuaryWard } from './enemies.js';
import { threatOf } from './threat.js';
import { maxStaminaOf } from './stamina.js';

const SPAWN_SALT = 0x0d0a5e11;

/**
 * Daily stamina granted at the next dawn: fatigue and the penalties come off
 * `max`, the day's ceiling (systems/stamina.js maxStaminaOf: BASE_STAMINA
 * plus Endurance), never below MIN_DAY_STAMINA.
 */
export function dawnStamina(fatigue, hungry, rest, max = BASE_STAMINA) {
  const raw = max - fatigue - (hungry ? NIGHT.hungryStaminaPenalty : 0) - (rest ? NIGHT.restStaminaPenalty : 0);
  return Math.max(MIN_DAY_STAMINA, raw);
}

const isWater = (t) => t === 'deepWater' || t === 'shallowWater';

/** May a new enemy appear on `h` now? (walkable dry land, no POI, outside the ward, nobody there) */
export function canSpawnAt(game, h) {
  const w = game.world;
  if (!w.has(h) || !w.isWalkable(h) || isWater(w.tileAt(h).terrain) || w.poiAt?.(h)) return false;
  if (inSanctuaryWard(w, h) || hexEquals(h, game.player.position)) return false;
  return !game.enemies.at(h);
}

/**
 * The roaming type that suits `h` best (wolf or boar by habitat, with a
 * seeded jitter as in world/enemyPlacement.js), or null if none lives there.
 */
export function beastFor(game, h, salt) {
  const terrain = game.world.tileAt(h)?.terrain;
  let best = null;
  ENEMY_TYPE_IDS.forEach((id, i) => {
    const suit = ENEMY_TYPES[id].habitat[terrain] ?? 0;
    if (suit <= 0) return;
    const score = suit * (0.6 + 0.8 * toUnit(hashInts(salt, h.q, h.r, 20 + i)));
    if (!best || score > best.score) best = { id, score };
  });
  return best ? best.id : null;
}

/** The first neighbour of `h` (in a seeded rotation) a new enemy may appear on, or null. */
export function freeNeighbour(game, h, salt) {
  const start = hashInts(salt, h.q, h.r, 5) % DIRECTIONS.length;
  for (let i = 0; i < DIRECTIONS.length; i++) {
    const n = hexNeighbor(h, (start + i) % DIRECTIONS.length);
    if (canSpawnAt(game, n)) return n;
  }
  return null;
}

/** Add a transient enemy of `type` at `at` (G09). Returns it. */
export function addTransient(game, type, at, mode = 'idle') {
  return game.enemies.add(type, at, game.enemies.nextId, { transient: true, mode });
}

const spawnedEvent = (e, pair) => ({ type: 'enemySpawned', id: e.id, enemy: e.type, at: { q: e.position.q, r: e.position.r }, transient: true, pair });

/**
 * This dawn's extra spawns (threat 2+): `enemySpawned` events. Each is
 * sought on THREAT.spawnTries seeded hexes 1..THREAT.spawnBeyondSight
 * beyond your sight, from (seed, expedition, night, spawn, try). None at
 * lower threat.
 */
export function threatSpawns(game) {
  const threat = threatOf(game);
  if (threat < THREAT.extraSpawnsFrom) return [];
  const x = game.expedition;
  const sight = SIGHT_RADIUS + effectsOf(game).sight;
  const here = game.player.position;
  const seed = ((game.world.seedNumber ?? 0) ^ SPAWN_SALT) >>> 0;
  const events = [];
  for (let i = 0; i < THREAT.extraSpawnsPerDawn; i++) {
    const salt = hashInts(seed, x.number, x.nights, i);
    for (let t = 0; t < THREAT.spawnTries; t++) {
      const roll = hashInts(salt, t, 0, 0);
      const d = sight + 1 + (roll % THREAT.spawnBeyondSight);
      const ring = hexesInRange(here, d).filter((h) => hexDistance(h, here) === d);
      const h = ring[(roll >>> 8) % ring.length];
      if (!canSpawnAt(game, h)) continue;
      const type = beastFor(game, h, salt);
      if (!type) continue;
      const e = addTransient(game, type, h);
      events.push(spawnedEvent(e, false));
      if (type === 'wolf' && threat >= THREAT.packsFrom) {
        const n = freeNeighbour(game, h, salt);
        if (n) events.push(spawnedEvent(addTransient(game, 'wolf', n), true));
      }
      break;
    }
  }
  return events;
}

/**
 * Dawn breaks (see the header): `[dawn { day, night, stamina, lost, hungry,
 * rested, fatigue }, ...enemySpawned]`.
 */
export function breakDawn(game, rest) {
  const x = game.expedition;
  const lost = x.stamina;
  const next = dawnStamina(x.fatigue, x.hungry, rest, maxStaminaOf(game));
  x.stamina = next;
  x.dayStamina = next;
  const night = x.nights;
  return [
    { type: 'dawn', day: night + 1, night, stamina: next, lost, hungry: x.hungry, rested: rest, fatigue: x.fatigue },
    ...threatSpawns(game),
  ];
}
