/**
 * What the Wake's bands do to the wild (W06; design:
 * docs/EXPLORATION_REWORK.md §5.2, built on G09's threat table), and the
 * enemy stats that depend on where an enemy lives (G10 distance tiers,
 * world/tiers.js).
 *
 * Every effect here is *derived* from the Wake (systems/wake.js: 0 between
 * expeditions), the enemy's type and its home hex. Nothing is stored on
 * the enemy, so Quiet in the Inner Wilds is exactly the world as generated:
 *
 * | Band      | Effect                                                          |
 * |-----------|-----------------------------------------------------------------|
 * | Stirring  | enemies notice you from BAND_EFFECTS.detectBonus hex further, capped at your sight radius without Cartographer |
 * | Restless  | a line-up of two beyond sight after each site (`bandSpawns`, data/encounters.js; three from Surging), never the same twice running; boars charge from BAND_EFFECTS.boarChargeBonus further; skeletons leave their ruins: each keeps watch at a *post* beside any ruin within BAND_EFFECTS.skeletonRoamRange of its home (`postOf`); enemies deal BAND_EFFECTS.damage.restless more |
 * | Surging   | enemies deal BAND_EFFECTS.damage.surging more instead           |
 * | Breaking  | `items` from sites are doubled (systems/sites.js, systems/pois.js); travel costs health (systems/wake.js) |
 *
 * Each band includes the ones below it. Later tasks add the rest of §5.2
 * (travel events W07, waystone waves W09, the Hound W10, anomalies W11).
 *
 * Tiers (G10): an enemy whose home is in the Mid Wilds or the Deep Frontier
 * has its tier's health and damage bonus (`enemyMaxHealth`, `enemyAttackOf`).
 *
 * Simulation only (no DOM).
 */
import { ENEMY_TYPES, ownNumbers } from '../data/enemies.js';
import { itemDef, SLOTS } from '../data/items.js';
import { AFFIXES, AFFIX_IDS, CHAMPION, ELITE, ELITE_FROM, rankedHealth, together } from '../data/elites.js';
import { BAND_EFFECTS, GUARDIAN, SEALED } from '../data/expeditionTuning.js';
import { sealedFoe } from './keepers.js';
import { GUARD } from '../data/guards.js';
import { effectsOf } from '../data/upgrades.js';
import { RESEARCH } from '../data/research.js';
import { hasTool } from './tools.js';
import { sightRadiusOf } from './expedition.js';
import { DIRECTIONS, hexDistance, hexesInRange, hexKey, hexNeighbor } from '../world/hex.js';
import { hashInts } from '../core/rng.js';
import { tierDefOf, tierIndexOf, tierOf } from '../world/tiers.js';
import { LINEUP_COUNT, PACK, lineupFor } from '../data/encounters.js';
import { inSanctuaryWard } from './enemies.js';
import { atBand, bandIndexOf, wakeOf } from './wake.js';
import { heartPower } from './hearts.js';
import { weatherHush } from './weather.js';
import { addTransient, canSpawnAt, freeNeighbour } from './spawns.js';

const POST_SALT = 0x5a1e7051;
const SPAWN_SALT = 0x0d0a5e11;

/**
 * How close the player must be for `enemy` to notice them: its type's
 * range, +BAND_EFFECTS.detectBonus from Stirring, never beyond the player's
 * sight without Cartographer (so anything that notices you is in sight, and
 * learning to see farther never makes you easier to notice), less the Pathfinder
 * upgrade (Task 12) and the weather's hush (rain and wind cover your steps:
 * systems/weather.js), never below 1.
 */
export function detectRangeOf(game, enemy) {
  const base = ENEMY_TYPES[enemy.type].detectRange + (atBand(game, 'stirring') ? BAND_EFFECTS.detectBonus : 0);
  const { sight, stealth } = effectsOf(game);
  // (…and the Mire-breath, a Heart in the socket: systems/hearts.js; and the Filter mask.)
  return Math.max(1, Math.min(sightRadiusOf(game) - sight, base) - stealth - weatherHush(game) - heartPower(game, 'mirefog') - (hasTool(game, 'mask') ? RESEARCH.maskHush : 0));
}

/** How far `enemy` charges from (hexes in a straight line), or 0 for a type that does not charge. */
export function chargeOf(game, enemy) {
  const def = ENEMY_TYPES[enemy.type];
  if (!def.charge) return 0;
  return def.charge + (atBand(game, 'restless') ? BAND_EFFECTS.boarChargeBonus : 0);
}

/** Does `enemy` (a roster enemy, or a spawn) roam in a pack (data/encounters.js PACKS)? */
export const inPack = (enemy) => enemy.pack !== undefined && enemy.pack !== null;

const ELITE_SALT = 0x51ed270b;

/**
 * The affixes `enemy` carries if it is an elite (one) or a champion (two;
 * data/elites.js), or null for a plain enemy. Part of the world: a hash of
 * the seed and its home, for enemies the world placed (`{ type, home,
 * transient? }`); never a transient enemy, the Hound, a guardian or a keeper, and none within
 * ELITE_FROM hexes of the sanctuary. A new list each call.
 */
export function eliteOf(world, enemy) {
  // (One of a pack is never ranked: the pack is the fight. data/encounters.js PACK.)
  if (!world?.sanctuary || enemy.transient || inPack(enemy) || ENEMY_TYPES[enemy.type].hunter || ownNumbers(enemy.type)) return null;
  const { q, r } = enemy.home;
  if (hexDistance(enemy.home, world.sanctuary) < ELITE_FROM) return null;
  const s = ((world.seedNumber ?? 0) ^ ELITE_SALT) >>> 0;
  const tier = tierIndexOf(world, enemy.home);
  const unit = (n) => (hashInts(s, q, r, n) >>> 0) / 0x100000000;
  const pick = (n, of) => (hashInts(s, q, r, n) >>> 0) % of;
  // The affixes this kind of creature can carry: one that keeps to itself never rallies.
  // (Shrouded is rolled apart, below: the affixes a world already gave stay as they were.)
  const rolled = AFFIX_IDS.filter((id) => id !== 'shrouded');
  const ids = ENEMY_TYPES[enemy.type].health >= AFFIXES.rallying.lone ? rolled.filter((id) => id !== 'rallying') : rolled;
  const count = ids.length;
  // Shrouded (data/elites.js): beyond the Inner Wilds, a share of the ranked carry it in place of an affix they would have had.
  const shroud = tier >= AFFIXES.shrouded.from && unit(6) < AFFIXES.shrouded.chance;
  if (unit(3) < CHAMPION.chance[tier]) {
    const first = pick(4, count);
    let second = (first + 1 + pick(5, count - 1)) % count;
    // A pair kept apart this near home (data/elites.js KEPT_APART): the next affix along instead.
    while (!together(ids[first], ids[second], tier)) {
      second = (second + 1) % count;
      if (second === first) second = (second + 1) % count;
    }
    return [ids[first], shroud ? 'shrouded' : ids[second]];
  }
  if (unit(1) >= ELITE.chance[tier]) return null;
  return [shroud ? 'shrouded' : ids[pick(2, count)]];
}

/** A type whose numbers are its own, as this world has them: the lost companies are stronger on newer charts of the Reach (world/seaChart.js). */
const ownStrength = (world, type) => world?.companies?.[type] ?? ENEMY_TYPES[type];

/**
 * `enemy`'s maximum health: its type's, plus its home tier's bonus (G10), times GUARD.health if it holds a
 * site (`enemy.site`, data/guards.js) or PACK.health if it roams in a pack (`enemy.pack`), times its rank's share for an elite or a champion. Needs only the world.
 */
export const enemyMaxHealth = (world, enemy) => (ownNumbers(enemy.type) || ENEMY_TYPES[enemy.type].shore
  ? ownStrength(world, enemy.type).health // a guardian's numbers are its own, and a keeper's (data/enemies.js)
  : rankedHealth(Math.round((ENEMY_TYPES[enemy.type].health + tierDefOf(world, enemy.home).health) * (enemy.site ? GUARD.health : inPack(enemy) ? PACK.health : 1)), eliteOf(world, enemy)));

/** Extra damage every enemy deals now (from Restless, and more from Surging). */
export const bandDamage = (game) => (atBand(game, 'surging') ? BAND_EFFECTS.damage.surging : atBand(game, 'restless') ? BAND_EFFECTS.damage.restless : 0);

/**
 * What `enemyAttackOf` gave before Restless hit harder (2026-12-21: 1 from Surging, nothing below). A fight saved
 * then holds these numbers; persistence.js brings them up to date rather than refuse the save.
 */
export const enemyAttackBefore = (game, enemy) => enemyAttackOf(game, enemy)
  - (ENEMY_TYPES[enemy.type].guardian ? 0 : bandDamage(game) - (atBand(game, 'surging') ? 1 : 0));

/** `enemy`'s attack now: its type's, plus its home tier's bonus (G10) and the band's (Restless+), and GUARD.attack if it holds a site. (One of a pack has no tier bonus, and PACK.attack less.) At home in sealed ground (systems/keepers.js sealedFoe), SEALED.damage more. */
export const enemyAttackOf = (game, enemy) => (ENEMY_TYPES[enemy.type].guardian
  // A guardian: no tier bonus; the Wake gives it a little for each band above Quiet instead.
  ? ENEMY_TYPES[enemy.type].attack + bandIndexOf(game) * GUARDIAN.attackPerBand
  // A keeper of the stair's seals, or a country's lord: its own attack, and what the band gives every enemy.
  : ownNumbers(enemy.type) || ENEMY_TYPES[enemy.type].shore ? ownStrength(game.world, enemy.type).attack + bandDamage(game)
  : ENEMY_TYPES[enemy.type].attack + bandDamage(game) + (inPack(enemy) ? -PACK.attack : tierDefOf(game.world, enemy.home).damage + (enemy.site ? GUARD.attack : 0))
    + (sealedFoe(game, enemy) ? SEALED.damage : 0));

/**
 * `n` of item `id` at Breaking: BAND_EFFECTS.breakingRewards times as many, but never past what can be carried
 * of it (a healing item's `carry`: no more potions are offered than fit in the pack), nor fewer than `n`.
 */
const breakingAmount = (id, n) => Math.max(n, Math.min(n * BAND_EFFECTS.breakingRewards, itemDef(id)?.carry ?? Infinity));

/** Items from sites at Breaking: `items` multiplied by BAND_EFFECTS.breakingRewards, up to what can be carried (a copy; as given below it). */
export function bandItems(game, items) {
  if (!atBand(game, 'breaking')) return items;
  return Object.fromEntries(Object.entries(items).map(([id, n]) => [id, breakingAmount(id, n)]));
}

/** Items in a reward pick at Breaking: stackable supplies/materials/samples are doubled (up to what can be carried), gear stays singular. */
export function bandPickItems(game, items) {
  if (!atBand(game, 'breaking')) return { ...items };
  return Object.fromEntries(Object.entries(items).map(([id, n]) => [
    id, SLOTS.includes(itemDef(id)?.kind) ? n : breakingAmount(id, n),
  ]));
}

/** Extra reward pick choice offered at Breaking (on top of Hollow Coin). */
export const bandPickExtra = (game) => (atBand(game, 'breaking') ? 1 : 0);

/** Extra reward tier richness at Surging and above (+1 tier for site finds). */
export const bandRewardBonus = (game) => (atBand(game, 'surging') ? 1 : 0);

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
 * Where `enemy` keeps watch: its home, except a skeleton from Restless on,
 * which watches beside any ruin within BAND_EFFECTS.skeletonRoamRange of
 * its home, chosen from (seed, id, expedition, sites visited), so it moves
 * on as the player works through the sites. Its AI walks there when idle
 * and goes back there (not home) when it gives up a chase (systems/enemies.js).
 */
export function postOf(game, enemy) {
  // (A site's guard never leaves it: data/guards.js.)
  if (enemy.site || enemy.type !== 'skeleton' || !atBand(game, 'restless')) return enemy.home;
  const near = postsBesideRuins(game.world).filter((h) => hexDistance(h, enemy.home) <= BAND_EFFECTS.skeletonRoamRange);
  if (near.length === 0) return enemy.home;
  const x = game.expedition;
  const pick = hashInts((game.world.seedNumber ?? 0) ^ POST_SALT, enemy.id, x.number, x.tally.explored) % (near.length + 1);
  return pick === near.length ? enemy.home : near[pick];
}

// ---------------------------------------------------------------- spawns

const spawnedEvent = (e, pair) => ({ type: 'enemySpawned', id: e.id, enemy: e.type, at: { q: e.position.q, r: e.position.r }, transient: true, pair, unseen: true });

/**
 * The extra spawns after a site (Restless and above): `enemySpawned`
 * events. What comes is a **line-up** (data/encounters.js): a pair at
 * Restless, three at Surging and above, from the table for the distance
 * tier of the hex it comes to, walked through site by site so that no
 * line-up comes twice in a row (`lineupFor`; the walk is seeded by the
 * world and the expedition). The first of them is sought on
 * BAND_EFFECTS.spawnTries seeded hexes 1..BAND_EFFECTS.spawnBeyondSight
 * beyond your sight, from (seed, expedition, sites visited, spawn, try);
 * the others stand beside it (`pair: true`), as many as find room. `unseen`: how the readout knows them from a scene's.
 * None below Restless.
 */
export function bandSpawns(game) {
  if (!atBand(game, 'restless')) return [];
  const x = game.expedition;
  const sight = sightRadiusOf(game);
  const here = game.player.position;
  const seed = ((game.world.seedNumber ?? 0) ^ SPAWN_SALT) >>> 0;
  const band = atBand(game, 'surging') ? 'surging' : 'restless';
  const start = hashInts(seed, x.number, 0, 0x11e) % LINEUP_COUNT;
  const stride = hashInts(seed, x.number, 0, 0x57d);
  const events = [];
  for (let i = 0; i < BAND_EFFECTS.spawnsPerSite; i++) {
    const salt = hashInts(seed, x.number, x.tally.explored, i);
    for (let t = 0; t < BAND_EFFECTS.spawnTries; t++) {
      const roll = hashInts(salt, t, 0, 0);
      const d = sight + 1 + (roll % BAND_EFFECTS.spawnBeyondSight);
      const ring = hexesInRange(here, d).filter((h) => hexDistance(h, here) === d);
      const h = ring[(roll >>> 8) % ring.length];
      if (!canSpawnAt(game, h)) continue;
      const lineup = lineupFor(band, tierOf(game.world, h), x.tally.explored + i, start, stride);
      events.push(spawnedEvent(addTransient(game, lineup[0], h), false));
      for (let j = 1; j < lineup.length; j++) {
        const n = freeNeighbour(game, h, salt + j);
        if (n) events.push(spawnedEvent(addTransient(game, lineup[j], n), true));
      }
      break;
    }
  }
  return events;
}
