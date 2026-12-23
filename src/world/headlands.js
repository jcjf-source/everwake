/** The twelve headlands keep the old beach and grow inland around it.
 * Generate these before depth, reefs, resources and patrols. A headland
 * occupies real walking hexes and has the same outline on land and at sea. */
import { LANDFALLS, landfall } from '../data/landfalls.js';
import { SHATTERED_COAST } from '../data/reach.js';
import { hexDistance, hexKey, hexNeighbors, hexesInRange } from './hex.js';
import { hashInts } from '../core/rng.js';
import { findPath } from './pathfinding.js';

const origin={q:0,r:0};
// Number, depth and rotation of the bays cut into each region's coast.
const bays=[[3,1.6,.5],[2,2.1,.8],[6,1.6,0],[3,1.1,2],[5,1.8,1],[4,1.7,.6]];

export function headlands(islands,noise,radius) {
  for(const [sea,{ruin,deep}] of LANDFALLS.entries()) for(const id of [ruin,deep]) {
    const p=islands.find(t=>t.id===id);
    const {centre:c,land}=p;
    const beach=p.landing.land;
    const [lobes,cut,phase]=bays[sea];
    const reach=id===ruin?9:11;
    const near=islands.filter(t=>t!==p && hexDistance(t.centre,c)<34);
    const blocked=new Set();
    for(const other of near) for(const h of other.land) {
      if(hexDistance(h,c)>18) continue;
      for(const n of hexesInRange(h,4)) blocked.add(hexKey(n));
    }
    const seen=new Set(land.map(hexKey));
    for(const h of land) for(const n of hexNeighbors(h)) {
      const key=hexKey(n);
      if(seen.has(key)) continue;
      seen.add(key);
      const d=hexDistance(n,c);
      if(d>13 || blocked.has(key)) continue;
      const r=hexDistance(n,origin);
      if(r>radius-5 || r<=SHATTERED_COAST.abyssRadius+5) continue;
      // Keep the east approach open beyond each landing.
      if(n.q>=beach.q-1 && Math.abs(n.r-beach.r)<=2) continue;
      const y=n.r-c.r, x=n.q-c.q+y*.5;
      const angle=Math.atan2(y*.866,x);
      const edge=reach+cut*Math.cos(angle*lobes+phase+(id===ruin?0:Math.PI))+
        noise(n.q*.26,n.r*.26)*1.4;
      if(d<=edge) land.push(n);
    }
  }
}

// A ruin is on the way inland, a dungeon is deep in the hills.
// Keep a distinct, tappable point even on a small pre-expansion coast.
export function inlandRoads(w,sites) {
  const landmarks={};
  for(const p of w.islands) {
    const pair=landfall(p.id);
    if(!pair) continue;
    const ruin=p.id===pair.ruin;
    const beach=p.landing.land;
    const points=sites[p.id].map(t=>t.at);
    const score=h=>{
      const space=Math.min(...points.map(t=>hexDistance(t,h)),hexDistance(beach,h));
      if(!space) return -Infinity;
      const distance=hexDistance(h,beach);
      const fit=ruin?-Math.abs(4-distance):distance;
      return Math.min(space,4)*16+fit*3+(w.resourceAt(h)?-3:0)+hashInts(w.seedNumber,h.q,h.r,532)%3;
    };
    const cells=hexesInRange(p.centre,13).filter(h=>w.tileAt(h)?.island===p.id && w.isWalkable(h));
    const at=cells.reduce((a,b)=>score(a)>=score(b)?a:b);
    const roads=[beach,points[1],points[2]].map(to=>findPath(at,to,{
      costOf:h=>w.tileAt(h)?.island===p.id && w.isWalkable(h)?1:Infinity,
    }).path);
    landmarks[p.id]={id:p.id+'.inland',at,ruin,name:ruin?pair.landmark:pair.dungeon,roads};
  }
  return landmarks;
}
