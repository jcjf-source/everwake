import { HULLS } from '../data/hulls.js';
import { roleFor } from './roles.js';
import { canTune } from './tuning.js';

export const SPECIALISE_WINS=2, VETERAN_WINS=5;

// Victories follow the hull, even when a new tide resets the chain count.
// Switching roles and changing a trained sailor's post are free in port.
export function roleProgress(ship,role) {
  const tier=HULLS[role.owner].tier;
  const wins=ship.hullWins?.[role.owner]??0;
  const price=[24,38,54][tier-1];
  const owned=ship.bells?.roles?.includes(role.id)??false;
  const available=ship.fleet.includes(role.owner) && canTune(ship) && wins>=SPECIALISE_WINS;
  const chains=2*tier-1;
  const veteran=available && wins>=VETERAN_WINS && (ship.season>0 || ship.chains>=chains);
  return {wins,price,owned,cost:owned?0:price,available,chains,veteran};
}

export function roleFits(ship,build,hullId,buying) {
  if(build.role==null) return build.post==null;
  const role=roleFor(hullId,build.role);
  if(!role || !build.tuned) return false;
  const {available,owned,veteran}=roleProgress(ship,role);
  return available && (owned || buying) &&
    (build.post===role.post || veteran && build.post===role.veteran);
}

export function roleCost(ship,build) {
  const role=roleFor(ship.hullId,build.role);
  return role?roleProgress(ship,role).cost:0;
}
