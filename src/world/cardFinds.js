/**
 * Movement cards found on the ground (G06; design: docs/EXPEDITION_DECK.md
 * §3). Part of the world's definition: whether a hex holds a card, and
 * which, is fixed by the world seed and the hex, like resource nodes and POI
 * finds. Pure.
 *
 * A hex is rolled only the first time it is ever walked (the turn pipeline,
 * core/game.js, checks G01's walked set before marking it), so walking a hex
 * again, or on a later expedition, finds nothing, and finds can't be farmed.
 *
 * The roll: `hashInts(seed ^ SALT, q, r, FIND_TAG)` as a fraction of 2³²
 * below FIND_CHANCE (deckTuning, 0.12) finds a card. The terrain decides
 * which, in this order:
 *  - shallow water, a river hex, or a hex next to a river: Wade;
 *  - hills or rocky ground: Climb;
 *  - next to ruins (or on them): Scout;
 *  - grassland: Walk or Second Wind (a second hash, GRASS_TAG: 1 in 3 is
 *    Second Wind);
 *  - anything else: Walk.
 * Ruins come after the ground rules so that the river and the hills keep
 * their own cards.
 */
import { hashInts } from '../core/rng.js';
import { DIRECTIONS, hexNeighbor } from './hex.js';
import { FIND_CHANCE } from '../data/deckTuning.js';

/** Bump if the roll or the terrain rules change (finds already taken stay taken). */
export const CARD_FIND_VERSION = 1;

const SALT = 0x0cad5f1d;
const FIND_TAG = 6061;
const GRASS_TAG = 6062;
const TWO_32 = 2 ** 32;

/**
 * The card the ground at a hex gives, if it gives one.
 * @param {{ terrain: string, river?: boolean }} tile
 * @param {{ tile: { terrain: string, river?: boolean } | null, poi: { type: string } | null }[]} neighbours
 * @param {{ type: string } | null} [poi] a POI on the hex itself
 * @param {number} grassHash a hash for the grassland choice
 */
export function cardForGround(tile, neighbours, poi = null, grassHash = 0) {
  if (tile.terrain === 'shallowWater' || tile.river || neighbours.some((n) => n.tile?.river)) return 'wade';
  if (tile.terrain === 'hills' || tile.terrain === 'rocky') return 'climb';
  if (poi?.type === 'ruins' || neighbours.some((n) => n.poi?.type === 'ruins')) return 'scout';
  if (tile.terrain === 'grassland') return grassHash % 3 === 0 ? 'secondWind' : 'walk';
  return 'walk';
}

/**
 * Does the hex `h` hold a card, and which? Seeded on (seed, q, r, tag).
 * @param {number} seedNumber the world seed (uint32)
 * @param {{ q: number, r: number }} h
 * @param {{ terrain: string, river?: boolean }} tile
 * @param {{ tile: object | null, poi: object | null }[]} neighbours
 * @param {{ type: string } | null} [poi]
 * @returns {string | null} a movement card id, or null
 */
export function rollCardFind(seedNumber, h, tile, neighbours, poi = null) {
  const s = (seedNumber ^ SALT) >>> 0;
  if (hashInts(s, h.q, h.r, FIND_TAG) / TWO_32 >= FIND_CHANCE) return null;
  return cardForGround(tile, neighbours, poi, hashInts(s, h.q, h.r, GRASS_TAG));
}

/** `rollCardFind` for a hex of `world` (its tile, neighbours and places). Null off the map. */
export function cardFindAt(world, h) {
  const tile = world.tileAt(h);
  if (!tile) return null;
  const neighbours = DIRECTIONS.map((_, i) => {
    const n = hexNeighbor(h, i);
    return { tile: world.tileAt(n), poi: world.poiAt?.(n) ?? null };
  });
  return rollCardFind((world.seedNumber ?? 0) >>> 0, h, tile, neighbours, world.poiAt?.(h) ?? null);
}
