/** One ruin and one dungeon per sea. Either end can be found first.
 * IDs are also the stable save keys. Other ports keep the four-site assault. */
export const LANDFALLS = [
  { ruin:'tide', landmark:'The Broken Span', deep:'pines', dungeon:'The Lung Below' },
  { ruin:'rafts', landmark:'The Split Keel', deep:'log', dungeon:'Pinlight Warren' },
  { ruin:'floe', landmark:'The Last Post', deep:'rink', dungeon:'The Reverse Keep' },
  { ruin:'flint', landmark:'The Blind Kiln', deep:'anvil', dungeon:'The Counterforge' },
  { ruin:'mint', landmark:'The Drowned Loom', deep:'copper', dungeon:'The Root Choir' },
  { ruin:'brass', landmark:'The Fallen Standard', deep:'keel', dungeon:'The Hungry Crypt' },
];

export const landfall = id => LANDFALLS.find(a=>a.ruin===id || a.deep===id);
