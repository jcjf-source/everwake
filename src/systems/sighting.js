/**
 * Sighting sites from afar (W05; design: docs/EXPLORATION_REWORK.md §4).
 *
 * A site (data/sighting.js SIGHTING: ruins, camps, shrines, caves) can be
 * seen from further away than the land around it: within its type's range
 * of the player (more from hills and with Cartographer), with a clear line of sight. The line runs
 * hex to hex (world/hex.js hexLine); any hex strictly between the player
 * and the site whose terrain `blocksSight` (dense forest, mountains) hides
 * it, so hills and clearings matter. Line of sight reads the generated
 * terrain, which is fine: what the player learns is only that the site is
 * there, never the land in between.
 *
 * A sighted site is **pinned**: map memory records its hex (`markSighted`)
 * although the ground there is still unknown, so it is drawn as a
 * silhouette in the fog and can be travelled towards (systems/movement.js
 * planTowards). Sighting a site discovers it (systems/pois.js `sightIn`):
 * a `discovered` event with `sighted: true`, which interrupts travel and is
 * written in the journal, as finding it by seeing its hex always was. A
 * site is discovered once, whichever comes first.
 *
 * Simulation only (no DOM).
 */
import { SIGHTING, MAX_SIGHTING, HILL_TERRAIN } from '../data/sighting.js';
import { TERRAIN } from '../data/terrain.js';
import { effectsOf } from '../data/upgrades.js';
import { hexDistance, hexesInRange, hexLine } from '../world/hex.js';
import { weatheredSighting } from './weather.js';

/** Is the line from `from` to `to` clear (no `blocksSight` terrain strictly between them, all on the map)? */
export function lineOfSight(world, from, to) {
  const line = hexLine(from, to);
  for (let i = 1; i < line.length - 1; i++) {
    const t = world.tileAt(line[i]);
    if (!t || TERRAIN[t.terrain].blocksSight) return false;
  }
  return true;
}

/**
 * How far a site of `type` is sighted from by a player standing on
 * `standing` (a tile), `bonus` hexes further (Cartographer), or null if the
 * type is never sighted from afar.
 */
export function sightingRange(type, standing, bonus = 0) {
  const s = Object.hasOwn(SIGHTING, type) ? SIGHTING[type] : null;
  if (!s) return null;
  return s.range + (standing && HILL_TERRAIN.includes(standing.terrain) ? s.hills : 0) + bonus;
}

/**
 * The sites the player can sight from where they stand now that they had
 * not discovered yet (their hex unknown and not already pinned), nearest
 * first. Changes nothing.
 * @returns {object[]} the sites (world POIs)
 */
export function siteInSight(game) {
  const world = game.world;
  if (!world.poiAt) return [];
  const from = game.player.position;
  const standing = world.tileAt(from);
  const bonus = effectsOf(game).sight;
  const reach = MAX_SIGHTING + bonus;
  const out = [];
  if (world.pois) {
    const fq = from.q;
    const fr = from.r;
    for (let i = 0; i < world.pois.length; i++) {
      const poi = world.pois[i];
      if (Math.abs(poi.q - fq) > reach || Math.abs(poi.r - fr) > reach) continue;
      const dist = hexDistance(from, poi);
      if (dist > reach) continue;
      if (game.memory.isKnown(poi) || game.memory.isSighted(poi)) continue;
      const range = sightingRange(poi.type, standing, bonus);
      // Rain, fog and storm hide far sites (systems/weather.js).
      if (range === null || dist > weatheredSighting(game, range)) continue;
      if (lineOfSight(world, from, poi)) out.push(poi);
    }
  } else {
    for (const h of hexesInRange(from, reach)) {
      if (!world.has(h)) continue;
      const poi = world.poiAt(h);
      if (!poi || game.memory.isKnown(h) || game.memory.isSighted(h)) continue;
      const range = sightingRange(poi.type, standing, bonus);
      // Rain, fog and storm hide far sites (systems/weather.js).
      if (range === null || hexDistance(from, h) > weatheredSighting(game, range)) continue;
      if (lineOfSight(world, from, h)) out.push(poi);
    }
  }
  return out.sort((a, b) => hexDistance(a, from) - hexDistance(b, from) || a.r - b.r || a.q - b.q);
}
