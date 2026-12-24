/** Only installed by the local launcher. Keep the public game's import
 * graph and the seven-island generator used for old saves independent. */
import { chartWorld } from './seaChart.js';
import { fleetCheck, fleetApply, settleShore } from '../systems/fleet.js';
import { fleetFits } from '../systems/fleetSave.js';
import { landingRules } from '../data/company.js';
export { originalHarbour } from './reach.js';

// From the mast the lookout can pick out an island long before reaching
// its beach. Squalls close the horizon. Each rank of Sails clears one more mile. A landing restores walking sight.
export const mastSight=s=>s?.shore===null ? (s.storm?8:12)+s.ranks.silks : null;

export function createReachWorld(seed,radius,bells=false,terrainVersion) {
  return Object.freeze({ ...chartWorld(seed,radius,terrainVersion), shipping:{bells,fleetCheck,fleetApply,settleShore,fleetFits,landingRules,mastSight} });
}
