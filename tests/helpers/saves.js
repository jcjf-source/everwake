/** Reverse the format-53 field moves to exercise older saves at different points in play. */
export function singleWorldSave(save, version = 52) {
  const { zones, activeZone, seed, player, progress, ...campaign } = save;
  const { position, progress: local, ...map } = zones[activeZone];
  return { ...campaign, version, ...map, player: { ...player, position }, progress: { ...progress, ...local } };
}
