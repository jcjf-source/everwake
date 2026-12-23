import { angle, bearing, distance } from './geometry.js';
import { autoSail } from './autoSail.js';
import { phaseOf, salvoAt } from './rivals.js';

// The sea renderer needs the muzzle side, gun positions, and a line of
// flight. Attach them only after the deck has resolved all weapon hits.
export function cardPass(state,events) {
  const {sail,enemy}=autoSail(state,events);
  for(const e of events) {
    const at=e.at=sail(e.t),target=e.target=enemy(e.t);
    if(!e.shot) continue;
    const h=bearing(at,target),range=distance(at,target);
    const label=e.cmd.station==='bow'?'Bow':angle(h-at.h)>0?'Starboard':'Port';
    Object.assign(e.shot,{at,target,range,arc:{at,h,near:0,far:range,half:0,label}});
  }
  const at=enemy(1),h=bearing(at,sail(1));
  return {sail,enemy,incoming:{...salvoAt(state,phaseOf(state)),at,h}};
}
