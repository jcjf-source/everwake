import { hexNeighbor } from '../world/hex.js';
import { escapeCourse, saferCourse } from '../world/seaChart.js';
import { routeSummary, ahead, speedFactor } from '../world/seaHazards.js';
import { knots } from '../data/shipyard.js';

export function sailingSpeed(s,w) {
  const moving=w && !s.shore && s.bow!=null && s.crossing>0;
  const flow=moving?ahead(w,s,hexNeighbor(s.at,(s.bow+3)%6),s.at):0;
  return {flow,speed:knots(s)*speedFactor(flow)};
}

export function courseWater(w,s,to,path,forecast) {
  const water=routeSummary(forecast);
  const first=water.hazards[0];
  const direct={q:to.q,r:to.r};
  if(to.skirt && !first) {
    water.other={label:'Direct route',to:direct};
    water.skirt=true;
  } else if(first) {
    const bypass=to.skirt?null:saferCourse(w,s,direct);
    if(bypass) {
      const delta=bypass.length-path.length;
      water.other={label:'Bypass',cost:(delta>0?'+':'')+delta+' nm',to:{...direct,skirt:true},path:bypass};
    } else {
      const escape=escapeCourse(w,s,direct);
      if(escape) water.other={label:'Break away',cost:escape.length-1+' nm',to:escape.at(-1),path:escape,returnTo:direct};
    }
  }
  return water;
}

export function dangerText(route,done=0) {
  const hit=route?.water?.hazards.find(h=>h.in>done);
  if(!hit) return '';
  const n=hit.in-done;
  const loss=route.foundered && route.stopIn===hit.in?'Will sink':'−'+hit.harm+' hull';
  return hit.name+' · '+loss+' '+(n===1?'next mile':'in '+n+' nm');
}

export function courseLabel(route) {
  const hit=route?.water?.hazards[0];
  if(hit?.in===1) return route.foundered && route.stopIn===1?'Risk sinking':'Risk −'+hit.harm+' hull';
  return route?.escape?'Sail clear':route?.water?.skirt?'Sail bypass':'Sail';
}

export function flowText(water) {
  const {withFlow,against}=water;
  return [withFlow && withFlow+' nm with current',against && against+' nm against'].filter(Boolean).join(' · ');
}
