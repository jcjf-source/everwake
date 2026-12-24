/** The fixed geography under the moving sea. Join ports with tidal runs
 * and lay a deeper current between two whirlpools in each sea.
 * Nothing here consumes campaign randomness or moves the 277 chart marks. */
import { hashInts } from '../core/rng.js';
import { hexDistance, hexesInRange, hexKey, hexRing, hexLine } from './hex.js';
import { findPath } from './pathfinding.js';
import { REGIONS } from '../data/archipelago.js';

export const RIM=4;
const names=[
  ['Widow’s Knot','The Bellmouth'],['The Sawmill','Raftbreaker'],
  ['Mirror Pool','Cold Spiral'],['Black Flue','The Smelter'],
  ['Vine Well','The Green Throat'],['The Last Waltz','Mourner’s Well'],
];
// Two shipping lanes per region, in REGIONS order.
const crossings=[[0,5,1,3],[0,5,3,6],[0,1,2,5],[0,4,3,6],[0,1,2,4],[0,2,3,5]];
const tides=[['gulls','tide','harbour','pines'],['rafts','tar','oar','log'],
  ['rink','gale','white','choir'],['slag','smoke','anvil','ore'],
  ['fern','copper','mint','fang'],['keel','vigil','brass','cross']];

function place(w,sea,which,a,b,avoid,centres) {
  const line=hexLine(a,b);
  const middle=line[Math.floor(line.length/2)];
  const choices=hexesInRange(middle,17).filter(h=>w.isSailable(h) &&
    w.distanceFromShore(h)>2 && hexDistance(h,{q:0,r:0})>17 &&
    centres.every(m=>hexDistance(h,m.at)>2*RIM+1));
  const score=h=>hexDistance(middle,h)*4+hashInts(w.seedNumber,h.q,h.r,sea+which)%13;
  choices.sort((x,y)=>score(x)-score(y));
  const clear=h=>w.isSailable(h) && !avoid.has(hexKey(h));
  const at=choices.find(h=>hexesInRange(h,3).every(clear)) ??
    choices.find(h=>hexesInRange(h,2).every(clear));
  if(!at) return null;
  const spin=which===0?1:-1;
  return {at,sea,spin,name:names[sea][which]};
}

function lane(w,start,end,blocked,back) {
  return findPath(start,end,{costOf:h=>{
    const key=hexKey(h);
    if(!w.isSailable(h) || blocked.has(key)) return Infinity;
    return 1+(back?.has(key)?6:0)+(w.distanceFromShore(h)<2?2:0);
  }}).path;
}

function direction(a,b) {
  const u=b.q-a.q+(b.r-a.r)*.5,v=(b.r-a.r)*Math.sqrt(3)/2;
  const d=Math.hypot(u,v)||1;
  return {u:u/d,v:v/d};
}

// One continuous migration around the pillars. The creature can cross
// locked waters but never surfaces in a harbour or in the great vortex.
function migration(w,centres,blocked,tracks) {
  const path=[];
  // The long passage crosses local hunting grounds. Prefer a separate
  // channel between crossings so a cutter is rarely under the shadow.
  const shoals=new Set();
  for(const t of tracks) for(const h of t.path) {
    for(const n of hexesInRange(h,3)) shoals.add(hexKey(n));
  }
  const marks=[[0,1],[1,1],[4,1],[5,1],[3,-1],[2,-1],[2,1]]
    .map(([sea,spin])=>centres.find(e=>e.sea===sea && e.spin===spin)?.at).filter(Boolean);
  if(marks.length<3) return [];
  for(const [i,start] of marks.entries()) {
    const run=lane(w,start,marks[(i+1)%marks.length],blocked,shoals);
    if(!run) return [];
    path.push(...run.slice(0,-1));
  }
  return path;
}

// The hunter that roams each sea's deep water, never of the kind that guards its chain.
const ROAMERS=['reef','raider','eel','corsair','eel','ghost'];

export function chartLanes(w,marks) {
  const centres=[],flow=new Map(),tracks=[],arrows=[],ports=new Set();
  const blocked=new Set(marks.map(m=>hexKey(m.at)));
  for(const island of w.islands) for(const h of hexesInRange(island.landing.water,2)) {
    ports.add(hexKey(h));
    blocked.add(hexKey(h));
  }
  const berth=id=>w.islands.find(p=>p.id===id).landing.water;
  function current(path,sea,margin) {
    for(let i=margin;i<path.length-margin;i++) {
      const at=path[i];
      const vector={...direction(path[i-2],path[i+2]),sea};
      for(const h of hexesInRange(at,1)) {
        if(w.isSailable(h) && !ports.has(hexKey(h))) flow.set(hexKey(h),vector);
      }
      if((i-margin)%3===0 && !ports.has(hexKey(at))) arrows.push({at,...vector});
    }
  }
  for(const [sea,ids] of tides.entries()) for(const i of [0,2]) {
    const route=findPath(berth(ids[i]),berth(ids[i+1]),{costOf:h=>w.isSailable(h)?1:Infinity});
    if(route.path) current(route.path,sea,4);
  }
  for(const [sea,pairs] of crossings.entries()) {
    const eyes=[];
    for(const which of [0,1]) {
      const [a,b]=pairs.slice(which*2,which*2+2).map(i=>berth(REGIONS[sea][i]));
      const eye=place(w,sea,which,a,b,blocked,centres);
      if(eye) {eyes.push(eye);centres.push(eye);}
    }
    if(eyes.length<2) continue;
    const [a,b]=eyes.map(e=>e.at);
    const run=lane(w,a,b,blocked);
    if(!run) continue;
    const wide=new Set();
    current(run,sea,RIM+1);
    for(const at of run) for(const h of hexesInRange(at,2)) wide.add(hexKey(h));
    const back=lane(w,b,a,blocked,wide);
    if(back) tracks.push({id:'roam-'+sea,sea,...(w.generatorVersion<4?{}:{kind:ROAMERS[sea]}),path:[...run.slice(0,-1),...back.slice(0,-1)]});
  }
  for(const eye of centres) {
    const {at,spin,sea}=eye;
    for(let radius=0;radius<=RIM;radius++) {
      const ring=hexRing(at,radius);
      for(const [i,h] of ring.entries()) {
        if(!w.isSailable(h) || ports.has(hexKey(h))) continue;
        const d=direction(at,h);
        const vector={u:-d.v*spin,v:d.u*spin};
        flow.set(hexKey(h),{...vector,eye,radius,sea});
        if(radius===3 && i%3===0) arrows.push({at:h,...vector,eye,sea});
      }
    }
  }
  const visible=arrows.filter(a=>{
    const v=flow.get(hexKey(a.at));
    return a.eye || !v.eye && a.u*v.u+a.v*v.v>.85;
  });
  return {centres,flow,tracks,arrows:visible,ports,migration:migration(w,centres,blocked,tracks)};
}

// The first voyage teaches the helm before an outpost opens deep sailing.
export const deepSailing=s=>!!(s.chains || s.season || s.sites?.some(id=>id.endsWith('.3')));
export const openSea=(w,s,h)=>deepSailing(s) && !w.chart.lanes.ports.has(hexKey(h));

export function currentAt(w,s,at) {
  const flow=w.chart.lanes.flow.get(hexKey(at));
  return flow && flow.sea<=s.chains && deepSailing(s)?flow:null;
}

// A tangential approach rides the rim. Even a strong cross-current cannot
// force an unplanned step into a reef, a blockade or a different landing.
export function drift(from,to,flow) {
  if(!flow || flow.radius<=1) return 0;
  const dx=to.q-from.q+(to.r-from.r)/2,dz=(to.r-from.r)*Math.sqrt(3)/2;
  const dot=flow.u*dx+flow.v*dz;
  return dot>.42?1:dot<-.42?-1:0;
}
