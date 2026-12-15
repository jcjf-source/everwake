/**
 * Sighting (W05; design: docs/EXPLORATION_REWORK.md §4): how far away each
 * kind of site can be seen, further than the land around it, and what the
 * player sees of it through the fog. Gameplay data only; the rules are in
 * systems/sighting.js and the words in ui/poiText.js.
 *
 * `range`: the hex distance a site of the type is sighted from, with a
 * clear line of sight (no `blocksSight` terrain between: dense forest,
 * mountains). `hills`: how much further it is sighted from when the player
 * stands on hills. A type with no entry (the chest) is only found by seeing
 * its hex, as before W05. An anomaly (W11) is sighted by its heart.
 */
export const SIGHTING = Object.freeze({
  ruins: Object.freeze({ range: 8, hills: 2 }),
  camp: Object.freeze({ range: 6, hills: 0 }),
  shrine: Object.freeze({ range: 6, hills: 0 }),
  cave: Object.freeze({ range: 5, hills: 0 }),
  waystone: Object.freeze({ range: 8, hills: 2 }), // W09
  lair: Object.freeze({ range: 11, hills: 4 }), // what rules a country is seen from a long way off
  lookout: Object.freeze({ range: 10, hills: 3 }),
  anomaly: Object.freeze({ range: 4, hills: 0 }), // W11: a shimmer
});

/** The furthest any site can be sighted from (for bounding the search around the player). */
export const MAX_SIGHTING = Math.max(...Object.values(SIGHTING).map((s) => s.range + s.hills));

/** The terrain a player must stand on for a type's `hills` bonus. */
export const HILL_TERRAIN = Object.freeze(['hills']);
