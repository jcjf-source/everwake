import { hexDistance, hexEquals, hexKey, hexesInRange, hexNeighbor } from './hex.js';
import { churning } from './seaHazards.js';
import { patrolRange } from './seaWeather.js';
import { findPath } from './pathfinding.js';
import { roamer } from './seaLife.js';

// A forecast knows the exact time of arrival. A* initially knows only a
// lower bound, so check each candidate in full before offering it as safe.
// Block any place where the moving front caught up and try a wider line.
export function detour(w,s,to,marks,verify) {
  const avoid=new Set();
  for(const m of marks) {
    if(m.type!=='hunt' && m.type!=='guard') continue;
    const reach=m.type==='guard'?0:patrolRange(s,s.wake,m.sea);
    if(hexDistance(m.at,to)<=reach) continue;
    for(const h of hexesInRange(m.at,reach)) avoid.add(w.tileAt(h));
  }
  for(const island of w.islands) avoid.add(w.tileAt(island.landing.water));
  // A* probes the same tile from several neighbours and again on a
  // wider pass. Cache its estimate for this plot only. The tile is
  // immutable, whereas the pathfinder reuses the probe coordinates.
  const costs=new Map();
  function costOf(h) {
    const tile=w.tileAt(h);
    if(!tile) return Infinity;
    const known=costs.get(tile);
    if(known!=null) return known;
    const cost=!w.isSailable(h)?Infinity:hexEquals(h,to)?1:avoid.has(tile)?85:
      churning(w,s,h,s.miles+hexDistance(s.at,h))?32:1;
    costs.set(tile,cost);
    return cost;
  }
  for(let attempt=0;attempt<4;attempt++) {
    const {path}=findPath(s.at,to,{maxExpanded:8400,costOf});
    if(!path) break;
    const bad=verify(path);
    if(!bad) return path;
    if(hexEquals(bad,to)) break;
    for(const h of hexesInRange(bad,attempt?1:0)) {
      if(!hexEquals(h,to)) costs.set(w.tileAt(h),Infinity);
    }
  }
  return null;
}

// A longer passage can leave a hunter miles beyond the original target.
// Search by arrival mile, discarding dangerous and interrupted approaches.
// Each tile is visited at most once. No waiting or loops to run the clock.
export function interceptBypass(w,s,track,step) {
  const seen=new Set([w.tileAt(s.at)]);
  let front=[{at:s.at,wake:s.wake,hull:s.hull}];
  for(let i=1;front.length && i<=64;i++) {
    const target=roamer(track,s,s.miles+i).at;
    const next=[];
    for(const from of front) for(let d=0;d<6;d++) {
      const at=hexNeighbor(from.at,d),tile=w.tileAt(at);
      if(!tile || seen.has(tile) || !w.isSailable(at)) continue;
      const move=step(from,at,i);
      if(move.danger || move.stop || move.chase || move.contact && move.contact.id!==track.id) continue;
      if(move.contact || hexDistance(at,target)<=1) {
        const path=[at];
        for(let p=from;p;p=p.previous) path.push(p.at);
        return path.reverse();
      }
      seen.add(tile);
      next.push({at,hull:move.hull,wake:move.wake,previous:from});
    }
    front=next;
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
