import { hexDistance, hexNeighbor } from '../world/hex.js';
import { inSight, leviathan } from '../world/seaLife.js';
import { FOES } from '../systems/naval.js';
import { currentAt } from '../world/seaLanes.js';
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
      water.other={label:'Bypass',cost:delta?(delta>0?'+':'')+delta+' nm':'Same distance',to:{...direct,skirt:true},path:bypass};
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
  const total=route.water.hazards.reduce((v,h)=>v+(h.in>done?h.harm:0),0);
  const later=total>hit.harm?(route.foundered?' · Lethal route':' · −'+total+' total'):'';
  return hit.name+' · '+loss+' '+(n===1?'next mile':'in '+n+' nm')+later;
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

export function compassPoint(from,to) {
  const dz=to.r-from.r,dx=to.q-from.q+dz/2;
  const octant=Math.round(Math.atan2(dx,-dz*Math.sqrt(3)/2)*4/Math.PI);
  return ['N','NE','E','SE','S','SW','W','NW'][(octant+8)%8];
}

export function seaWatch(w,s) {
  const target=inSight(w,s)[0];
  const shadow=leviathan(w,s);
  const range=m=>hexDistance(s.at,m.at);
  const bearing=m=>range(m)?compassPoint(s.at,m.at)+' · '+range(m)+' nm':'Alongside';
  const chase=target && {
    target,near:range(target)<=1,bearing:bearing(target),name:FOES[target.kind].name,
    payout:target.rescue?'+'+target.rescue+' silver · '+target.left+' nm left':'',
  };
  const wash=shadow && range(shadow)<=36
    ?'Leviathan · '+bearing(shadow)+' · '+(s.quiet?'Wake avoided':'Run quiet to slip past'):'';
  return {chase,wash};
}

export function watchPoint(w,s,course,done,watch=seaWatch(w,s)) {
  const hit=course?.water?.hazards.find(h=>h.in>done);
  if(hit && hit.in-done<=12) {
    const eye=currentAt(w,s,hit.at)?.eye;
    if(hit.kind==='pool' && eye) return {at:eye.at,name:eye.name,high:true};
    if(hit.kind==='wash') return {at:leviathan(w,s).at,name:'Leviathan'};
    return {at:hit.at,name:'Lightning'};
  }
  if(watch.chase) {
    const {at,cutter}=watch.chase.target;
    const middle={q:(at.q+cutter.at.q)/2,r:(at.r+cutter.at.r)/2};
    return {at:middle,name:watch.chase.name};
  }
  if(watch.wash) return {at:leviathan(w,s).at,name:'Leviathan'};
  const eye=currentAt(w,s,s.at)?.eye;
  return eye?{at:eye.at,name:eye.name,high:true}:null;
}
