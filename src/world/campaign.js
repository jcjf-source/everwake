/** Only installed by the local launcher. Keep the public game's import
 * graph and the seven-island generator used for old saves independent. */
import { chartWorld } from './seaChart.js';
import { fleetCheck, fleetApply, settleShore } from '../systems/fleet.js';
import { fleetFits } from '../systems/fleetSave.js';
import { landingRules } from '../data/company.js';
export { originalHarbour } from './reach.js';

export function createReachWorld(seed,radius) {
  return Object.freeze({ ...chartWorld(seed,radius), shipping:{fleetCheck,fleetApply,settleShore,fleetFits,landingRules} });
}
