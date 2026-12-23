import { hexDistance, hexEquals, hexKey, hexesInRange, hexNeighbor } from './hex.js';
import { churning } from './seaHazards.js';
import { patrolRange } from './seaWeather.js';
import { findPath } from './pathfinding.js';

// A forecast knows the exact time of arrival. A* initially knows only a
// lower bound, so check each candidate in full before offering it as safe.
// Block any place where the moving front caught up and try a wider line.
export function detour(w,s,to,marks,verify) {
  const avoid=new Set();
  for(const m of marks) {
    if(m.type!=='hunt' && m.type!=='guard') continue;
    const reach=m.type==='guard'?0:patrolRange(s,s.wake);
    if(hexDistance(m.at,to)<=reach) continue;
    for(const h of hexesInRange(m.at,reach)) avoid.add(hexKey(h));
  }
  for(const island of w.islands) avoid.add(hexKey(island.landing.water));
  const blocked=new Set();
  for(let attempt=0;attempt<4;attempt++) {
    const {path}=findPath(s.at,to,{maxExpanded:8400,costOf:h=>{
      if(!w.isSailable(h) || blocked.has(hexKey(h))) return Infinity;
      if(hexEquals(h,to)) return 1;
      if(avoid.has(hexKey(h))) return 85;
      return churning(w,s,h,s.miles+hexDistance(s.at,h))?32:1;
    }});
    if(!path) break;
    const bad=verify(path);
    if(!bad) return path;
    if(hexEquals(bad,to)) break;
    for(const h of hexesInRange(bad,attempt?1:0)) {
      if(!hexEquals(h,to)) blocked.add(hexKey(h));
    }
  }
  return null;
}

// When the destination itself lies in the storm, offer a short escape
// instead. A return to open water keeps the original destination.
export function wayOut(w,s,to,verify) {
  const queue=[[s.at]],seen=new Set([hexKey(s.at)]);
  for(const path of queue) {
    const here=path.at(-1);
    const neighbours=Array.from({length:6},(_,i)=>hexNeighbor(here,i));
    neighbours.sort((a,b)=>hexDistance(a,to)-hexDistance(b,to));
    for(const h of neighbours) {
      if(!w.isSailable(h) || seen.has(hexKey(h)) || hexEquals(h,to)) continue;
      seen.add(hexKey(h));
      const run=[...path,h];
      const mile=s.miles+path.length;
      if(verify(run)) continue;
      if(!churning(w,s,h,mile) && (path.length>=2 || churning(w,s,s.at,s.miles))) return run;
      if(path.length<6) queue.push(run);
    }
  }
  return null;
}
