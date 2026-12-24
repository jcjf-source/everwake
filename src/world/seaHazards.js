import { hexDistance } from './hex.js';
import { currentAt, drift, openSea } from './seaLanes.js';
import { inWash } from './seaLife.js';
import { sheltered, squallStrength, weatherStep } from './seaWeather.js';
import { waterAt } from './seaRegions.js';
import { WATERS } from '../data/seaWaters.js';

// A squall can hide a thunderhead. Lightning hits on entry, then on every
// sixth sailed mile still inside under full sail. Lower the rig to escape.
export const THUNDER=1.86;
export const THROAT_DAMAGE=6, BOLT_DAMAGE=4, WASH_DAMAGE=8, POOL_WAKE=8;
const thunders=rule=>rule.lightning && rule.squall<THUNDER;
export const thunderAt=(w,s,h,mile)=>squallStrength(w,h,mile)>THUNDER &&
  openSea(w,s,h) && !sheltered(w,s,h) && thunders(WATERS[waterAt(w,s,h)]);

export const speedFactor=flow=>flow>0?1.38:flow<0?.72:1;
export const ahead=(w,s,from,to)=>drift(from,to,currentAt(w,s,to));

function hazard(s,kind,name,power) {
  const raw=s.quiet?Math.ceil(power/2):power;
  return {kind,name,harm:Math.max(1,raw-Math.floor(s.ranks.keel/3))};
}

export function dangerAt(w,s,from,at,mile,stream=currentAt(w,s,at)) {
  if(!openSea(w,s,at) || sheltered(w,s,at)) return null;
  if(!s.quiet && inWash(w,s,at,mile) && !inWash(w,s,from,mile-1))
    return hazard(s,'wash','Leviathan wake',WASH_DAMAGE);
  if(stream?.radius<=1 && hexDistance(from,stream.eye.at)>1)
    return hazard(s,'pool',stream.eye.name,THROAT_DAMAGE);
  if(thunderAt(w,s,at,mile) && (!s.quiet && !(mile%6) || !thunderAt(w,s,from,mile-1)))
    return hazard(s,'storm','Lightning',BOLT_DAMAGE);
  return null;
}

// The forecast passes the previous position explicitly. No sampled effect
// ever mutates the player or depends on how quickly an animation runs.
export function seaStep(w,s,from,at,mile,wake) {
  const stream=currentAt(w,s,at);
  const flow=drift(from,at,stream);
  const danger=dangerAt(w,s,from,at,mile,stream);
  const tide=(flow>0?-2:flow<0?(s.quiet?1:2):0)+(danger?.kind==='pool'?POOL_WAKE:0);
  return {...weatherStep(w,s,at,mile,wake,tide),flow,danger};
}

export function routeSummary(steps) {
  let withFlow=0,against=0,harm=0;
  const hazards=[];
  for(const [i,step] of steps.entries()) {
    if(step.flow>0) withFlow++;
    if(step.flow<0) against++;
    if(step.danger) {
      hazards.push({...step.danger,at:step.at,in:i+1});
      harm+=step.danger.harm;
    }
  }
  return {withFlow,against,harm,hazards};
}

export const churning=(w,s,h,mile)=>currentAt(w,s,h)?.radius<=1 || thunderAt(w,s,h,mile)
  || !s.quiet && inWash(w,s,h,mile);
