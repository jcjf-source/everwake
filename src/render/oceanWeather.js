import { hexDistance, hexesInRange } from '../world/hex.js';
import { deepSailing } from '../world/seaLanes.js';
import { leviathan } from '../world/seaLife.js';
import { thunderAt } from '../world/seaHazards.js';
import { squallStrength } from '../world/seaWeather.js';

// Sample on a new mile, never on an animation frame. Dark rain fills
// the body of the front. Only its local peaks carry a lightning flash.
export function oceanWeather({world:w,ship:s}) {
  if(!s || s.shore || !deepSailing(s)) return null;
  const {arrows,centres}=w.chart.lanes;
  const unlocked=m=>m.sea<=s.chains;
  const storm=[];
  for(const h of hexesInRange(s.at,22)) {
    if(thunderAt(w,s,h,s.miles) && w.isSailable(h))
      storm.push({at:h,power:squallStrength(w,h,s.miles),range:hexDistance(h,s.at)});
  }
  storm.sort((a,b)=>b.power-a.power || a.range-b.range);
  const peaks=[];
  for(const cell of storm) {
    if(peaks.every(m=>hexDistance(m.at,cell.at)>6)) peaks.push(cell);
  }
  return {storm,peaks,arrows:arrows.filter(unlocked),pools:centres.filter(unlocked),shadow:leviathan(w,s)};
}

export const offsetAt=(h,x,y)=>({q:h.q+x-y/Math.sqrt(3),r:h.r+2*y/Math.sqrt(3)});
export function heading({at,next}) {
  const v=(next.r-at.r)*Math.sqrt(3)/2;
  return Math.atan2(v,next.q-at.q+(next.r-at.r)*.5);
}
