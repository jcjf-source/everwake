/** Stable save IDs and generation settings. */
export const FIRST_LAND = Object.freeze({
  id: 'firstLand',
  radius: 85,
  regionScale: 1.5,
  // The outer rings are sea below this elevation and cliffs above it.
  rimMin: 3,
  rimMax: 6,
  cliffElevation: 0.6,
  // Small test maps have no pass and start near the centre.
  passMinRadius: 24,
  sanctuaryReach: 14,
});

/**
 * The public game's door at the foot of the stair. Reading a save made in the Reach never depends on it: in a build
 * that has the Reach's code, shutting this again only hides the way down, and a captain already below can still load,
 * play and climb back. (Until that code is shipped the public game has no second map at all, open or shut: it keeps
 * a save's Reach as it is, systems/persistence.js. The playtest is always open: world/zones.js registerReach.)
 */
export const REACH_OPEN = false;

export const DROWNED_REACH = Object.freeze({
  id: 'drownedReach',
  radius: 100,
});
