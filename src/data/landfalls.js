/** A pair of inhabited islands in each sea. Either end can be found first.
 * IDs are also the stable save keys. Other ports keep the four-site assault. */
export const LANDFALLS = [
  { town:'tide', settlement:'Netwalk', deep:'pines', dungeon:'The Lung Below' },
  { town:'rafts', settlement:'Cradle Row', deep:'log', dungeon:'Pinlight Warren' },
  { town:'floe', settlement:'Last Post', deep:'rink', dungeon:'The Reverse Keep' },
  { town:'flint', settlement:'Kindle Quay', deep:'anvil', dungeon:'The Counterforge' },
  { town:'mint', settlement:'Dyers’ Rest', deep:'copper', dungeon:'The Root Choir' },
  { town:'brass', settlement:'Seamstress Hill', deep:'keel', dungeon:'The Hungry Crypt' },
];

export const landfall = id => LANDFALLS.find(a=>a.town===id || a.deep===id);
