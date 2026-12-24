/** Only installed by the local launcher. Keep the public game's import
 * graph and the seven-island generator used for old saves independent. */
import { chartWorld } from './seaChart.js';
import { fleetCheck, fleetApply, settleShore, sentryPay, atYard } from '../systems/fleet.js';
import { portName } from '../data/archipelago.js';
import { fleetFits } from '../systems/fleetSave.js';
import { settleFleet } from '../systems/fleetSettle.js';
import { landingRules } from '../data/company.js';
import { HULLS } from '../data/hulls.js';
export { originalHarbour } from './reach.js';
export { settleOnLoad } from '../systems/homecoming.js';
export const shipName = ship => HULLS[ship.hullId]?.name;

// From the mast the lookout can pick out an island long before reaching
// its beach. Squalls close the horizon. Each rank of Sails clears one more mile. A landing restores walking sight.
export const mastSight=s=>s?.shore===null ? (s.storm?8:12)+s.ranks.silks : null;

export function createReachWorld(seed,radius,bells=false,terrainVersion) {
  return Object.freeze({ ...chartWorld(seed,radius,terrainVersion), shipping:{bells,fleetCheck,fleetApply,settleShore,sentryPay,fleetFits,settleFleet,landingRules,mastSight,safeDock} });
}

/** A dock the crew holds: where the deck and the relics may be changed in the Reach. */
const safeDock=g=>atYard(g)?{kind:'dock',name:portName(g.ship.shore)}:null;
