import { hexDistance, hexEquals, hexNeighbor } from '../world/hex.js';
import { inSight, leviathan, seaMark } from '../world/seaLife.js';
import { FOES } from '../systems/naval.js';
import { currentAt } from '../world/seaLanes.js';
import { escapeCourse, nextLeg, saferCourse, saferIntercept, seaPath } from '../world/seaChart.js';
import { routeSummary, ahead, speedFactor } from '../world/seaHazards.js';
import { knots } from '../data/shipyard.js';

export function sailingSpeed(s,w) {
  const moving=w && !s.shore && s.bow!=null && s.crossing>0;
  const flow=moving?ahead(w,s,hexNeighbor(s.at,(s.bow+3)%6),s.at):0;
  return {flow,speed:knots(s)*speedFactor(flow)};
}

// Does the leg end in a fight or a berth the captain did not choose?
// A patrol plotted on purpose is the destination, not an obstacle.
function waylaid(to,path,last) {
  if(to.track) return !!(last.stop || last.chase || last.contact && last.contact.id!==to.track);
  const end=path.at(-1);
  return !!(last.contact || last.chase) && !hexEquals(last.at,end) && !(last.contact && hexEquals(last.contact.at,end));
}

// The same bearing with the sails down, priced as it would really be sailed:
// a quiet helmsman may pick another line altogether.
function quietly(w,s,to,water,trapped) {
  if(s.quiet) return null;
  const ship={...s,quiet:true};
  const path=seaPath(w,ship,to);
  if(!path || path.length<2) return null;
  const leg=nextLeg(w,ship,path,path.length-1);
  const last=leg.at(-1),{harm}=routeSummary(leg);
  if(last.foundered) return null;
  const loss=harm?'−'+harm+' hull':'';
  if(water.hazards.length) return harm<water.harm?{harm,text:loss||'no damage'}:null;
  return trapped && !waylaid(to,path,last)?{harm,text:['no fight',loss].filter(Boolean).join(' · ')}:null;
}

export function courseWater(w,s,to,path,forecast) {
  const water=routeSummary(forecast);
  const first=water.hazards[0];
  const last=forecast.at(-1);
  const blocked=waylaid(to,path,last);
  const direct={...path.at(-1),...(to.track?{track:to.track}:{})};
  if(to.skirt && !first && !blocked) {
    water.other={label:'Direct route',to:direct};
    water.skirt=true;
  } else if(first || blocked) {
    const bypass=to.skirt?null:to.track?saferIntercept(w,s,to.track):saferCourse(w,s,direct);
    if(bypass) {
      const delta=bypass.length-path.length;
      let cost=delta?(delta>0?'+':'')+delta+' nm':'Same distance';
      if(to.track) {
        const {left}=seaMark(w,s,to.track);
        const miles=bypass.length-1;
        cost=miles+' nm'+(left && miles>=left?' · Flare expires':'');
      }
      water.other={label:'Bypass',cost,to:{...direct,...bypass.at(-1),skirt:true},path:bypass};
    } else if(first) {
      const escape=escapeCourse(w,s,direct);
      if(escape) water.other={label:'Break away',cost:escape.length-1+' nm',to:escape.at(-1),path:escape,returnTo:direct};
    }
    if(first?.in===1 || blocked && !water.other) water.quiet=quietly(w,s,direct,water,blocked);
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
  if(route?.fight && !hit) return 'Fight '+route.fight.name;
  if(route?.by) return 'Sail';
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
  const track=course?.destination?.track;
  // Look inland on the final approach. Imminent damage and a deliberate
  // chase still take priority over the silhouette of the port.
  if(!track && w.chart.inland) {
    const p=w.islands.find(i=>w.chart.inland[i.id] && hexDistance(i.landing.water,s.at)<=10 &&
      (course?hexDistance(i.landing.water,course.destination)===0:hexDistance(i.landing.water,s.at)<=4));
    if(p) return {at:p.centre,name:w.chart.inland[p.id].name,landfall:true};
  }
  const chase=track?inSight(w,s).find(m=>m.id===track):watch.chase?.target;
  if(chase) {
    const {at,cutter}=chase;
    const middle={q:(at.q+cutter.at.q)/2,r:(at.r+cutter.at.r)/2};
    return {at:middle,name:FOES[chase.kind].name};
  }
  if(watch.wash) return {at:leviathan(w,s).at,name:'Leviathan'};
  const eye=currentAt(w,s,s.at)?.eye;
  return eye?{at:eye.at,name:eye.name,high:true}:null;
}
