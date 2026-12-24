/** How much of Lantern Isle stands again, as the save records it:
 * `ship.harbour = {refuge, forge, beacon, chart, yard: 1|2, lamp: true}`,
 * absent until the first repair. Read by the weather and the map, so the
 * words and prices stay apart in harbour.js. */
export const BUILDING_IDS=['refuge','forge','beacon','chart','yard'];
export const works=(s,id)=>s?.harbour?.[id]??0;
export const restored=s=>BUILDING_IDS.every(id=>works(s,id)===2);
export const lampLit=s=>!!s?.harbour?.lamp;

/** The slipway trains a crew for every ship in the fleet. Roles, posts and
 * refits all count wins this way. Signature cards still ask for real ones. */
export const SLIPWAY_WINS=5;
export const winsOn=(s,i=s.hullId)=>Math.max(s.hullWins?.[i]??0,
  works(s,'yard')===2 && s.fleet.includes(i)?SLIPWAY_WINS:0);

/** Which carving of each landmark on the island to draw (carvedCoast.js). */
export const isleLook=s=>({lighthouse:lampLit(s)?3:works(s,'beacon'),cottages:works(s,'refuge')});
