/** Stable save IDs and generation settings. Only the first land has a map so far. */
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

export const DROWNED_REACH = Object.freeze({
  id: 'drownedReach',
  radius: 100,
});
