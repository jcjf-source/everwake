/**
 * Threat levels (G09; design: docs/EXPEDITION_DECK.md §4.2–4.3 and
 * docs/EXPEDITION_REWORK.md §2) and the enemy stats that depend on where an
 * enemy lives (G10 distance tiers, world/tiers.js).
 *
 * Every effect here is *derived* from `game.expedition.threat` (0 between
 * expeditions), the enemy's type and its home hex. Nothing is stored on the
 * enemy, so threat 0 in the Inner Wilds is exactly the world as it was:
 *
 * | Threat | Effect                                                         |
 * |--------|----------------------------------------------------------------|
 * | 1+     | enemies notice you from THREAT.detectBonus hex further, capped at your sight radius |
 * | 2+     | extra spawns each dawn beyond your sight (systems/dawn.js)     |
 * | 3+     | those wolves come in pairs; boars charge from THREAT.boarChargeBonus hex further |
 * | 4+     | skeletons leave their ruins: each keeps watch at a *post* beside any ruin within THREAT.skeletonRoamRange of its home, a new one each night (`postOf`) |
 * | 5+     | enemies deal +1 damage per level above THREAT.damageAbove       |
 *
 * Tiers (G10): an enemy whose home is in the Mid Wilds or the Deep Frontier
 * has its tier's health and damage bonus (`enemyMaxHealth`, `enemyAttackOf`).
 *
 * The ambush chance for a night's camp is here too (`ambushChance`); the
 * roll and the battle it starts are in systems/night.js.
 *
 * Simulation only (no DOM).
 */
import { ENEMY_TYPES } from '../data/enemies.js';
import { THREAT } from '../data/expeditionTuning.js';
import { effectsOf } from '../data/upgrades.js';
import { SIGHT_RADIUS } from '../world/mapMemory.js';
import { DIRECTIONS, hexDistance, hexKey, hexNeighbor } from '../world/hex.js';
import { hashInts } from '../core/rng.js';
import { tierDefOf } from '../world/tiers.js';
import { inSanctuaryWard } from './enemies.js';

const POST_SALT = 0x5a1e7051;

/** The threat level now: the expedition's, or 0 between expeditions. */
export const threatOf = (game) => (game.expedition?.status === 'active' ? game.expedition.threat ?? 0 : 0);

/** The player's sight radius (the base plus Cartographer). */
const sightOf = (game) => SIGHT_RADIUS + effectsOf(game).sight;

/**
 * How close the player must be for `enemy` to notice them: its type's
 * range, +THREAT.detectBonus from threat 1, never beyond the player's sight
 * (so anything that notices you is in sight), less the Pathfinder upgrade
 * (Task 12), never below 1.
 */
export function detectRangeOf(game, enemy) {
  const base = ENEMY_TYPES[enemy.type].detectRange + (threatOf(game) >= 1 ? THREAT.detectBonus : 0);
  return Math.max(1, Math.min(sightOf(game), base) - effectsOf(game).stealth);
}

/** How far `enemy` charges from (hexes in a straight line), or 0 for a type that does not charge. */
export function chargeOf(game, enemy) {
  const def = ENEMY_TYPES[enemy.type];
  if (!def.charge) return 0;
  return def.charge + (threatOf(game) >= THREAT.packsFrom ? THREAT.boarChargeBonus : 0);
}

/** `enemy`'s maximum health: its type's, plus its home tier's bonus (G10). Needs only the world. */
export const enemyMaxHealth = (world, enemy) => ENEMY_TYPES[enemy.type].health + tierDefOf(world, enemy.home).health;

/** Extra damage every enemy deals at this threat (THREAT.damageAbove). */
export const threatDamage = (threat) => Math.max(0, threat - THREAT.damageAbove);

/** `enemy`'s attack now: its type's, plus its home tier's bonus (G10) and the threat's (5+). */
export const enemyAttackOf = (game, enemy) => ENEMY_TYPES[enemy.type].attack
  + tierDefOf(game.world, enemy.home).damage + threatDamage(threatOf(game));

// ---------------------------------------------------------------- skeleton posts

/** Per world: the hexes beside ruins a roaming skeleton may keep watch on, in a stable order. */
const ruinPosts = new WeakMap();
function postsBesideRuins(world) {
  let posts = ruinPosts.get(world);
  if (posts) return posts;
  const seen = new Set();
  posts = [];
  for (const p of world.pois ?? []) {
    if (p.type !== 'ruins') continue;
    for (let i = 0; i < DIRECTIONS.length; i++) {
      const h = hexNeighbor(p, i);
      const k = hexKey(h);
      if (seen.has(k) || !world.has(h) || !world.isWalkable(h) || world.poiAt?.(h) || inSanctuaryWard(world, h)) continue;
      const t = world.tileAt(h).terrain;
      if (t === 'shallowWater' || t === 'deepWater') continue;
      seen.add(k);
      posts.push({ q: h.q, r: h.r });
    }
  }
  posts.sort((a, b) => a.r - b.r || a.q - b.q);
  ruinPosts.set(world, posts);
  return posts;
}

/**
 * Where `enemy` keeps watch: its home, except a skeleton at threat
 * THREAT.skeletonsRoamFrom or more, which watches beside any ruin within
 * THREAT.skeletonRoamRange of its home, chosen per night from (seed, id,
 * expedition, nights). Its AI walks there when idle and goes back there
 * (not home) when it gives up a chase (systems/enemies.js).
 */
export function postOf(game, enemy) {
  if (enemy.type !== 'skeleton' || threatOf(game) < THREAT.skeletonsRoamFrom) return enemy.home;
  const near = postsBesideRuins(game.world).filter((h) => hexDistance(h, enemy.home) <= THREAT.skeletonRoamRange);
  if (near.length === 0) return enemy.home;
  const x = game.expedition;
  const pick = hashInts((game.world.seedNumber ?? 0) ^ POST_SALT, enemy.id, x.number, x.nights) % (near.length + 1);
  return pick === near.length ? enemy.home : near[pick];
}

// ---------------------------------------------------------------- ambushes

/**
 * The chance (0..1) that tonight's camp at `site` (systems/night.js
 * campSite) is ambushed at threat `threat`: THREAT.ambushChance for the
 * site's risk, plus THREAT.ambushPerThreat per level, at most
 * THREAT.ambushMax. Never on sanctuary ground.
 */
export function ambushChance(risk, threat) {
  const base = THREAT.ambushChance[risk] ?? 0;
  if (base === 0) return 0;
  return Math.min(THREAT.ambushMax, base + THREAT.ambushPerThreat * threat);
}
