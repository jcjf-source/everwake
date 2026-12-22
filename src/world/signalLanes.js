import { SIGNAL_LIST, HAIL_RANGE } from '../data/seaSignals.js';
import { hashInts } from '../core/rng.js';
import { waterAt } from './seaRegions.js';
import { hexDistance, hexKey, hexesInRange } from './hex.js';
import { findPath } from './pathfinding.js';

// Generate last. A signal must never displace a saved patrol, dive or
// landing. Pick a clear stretch beside a normal full-sail course, where
// the lookout can hail it without forcing a stop or a detour.
export function placeSignals(w,marks,occupied,add) {
  const water=id=>w.islands.find(p=>p.id===id).landing.water;
  for(const signal of SIGNAL_LIST) {
    const path=findPath(water(signal.a),water(signal.b),{costOf:h=>w.isSailable(h)?1:Infinity}).path;
    const middle=Math.floor(path.length/2);
    const roll=hashInts(w.seedNumber,signal.sea,middle,420);
    const candidates=new Map();
    for(const step of path) for(const h of hexesInRange(step,2)) candidates.set(hexKey(h),h);
    let best=-Infinity,at;
    for(const h of candidates.values()) {
      if(occupied.has(hexKey(h)) || !w.isSailable(h) || w.tileAt(h)?.island) continue;
      const local=waterAt(w,{chains:6},h)===signal.sea;
      const dock=Math.min(...w.islands.map(p=>hexDistance(p.landing.water,h)));
      const clearance=Math.min(...marks.map(m=>hexDistance(m.at,h)));
      const fromRoute=Math.min(...path.map(p=>hexDistance(p,h)));
      const score=Number(local)*1400+Number(dock>HAIL_RANGE)*800
        +Math.min(dock,7)*35+Math.min(clearance,4)*22
        -Math.abs(fromRoute-1)*14-hexDistance(path[middle],h)*5+hashInts(roll,h.q,h.r,31)%9;
      if(score>best) { at=h;best=score; }
    }
    if(!at) throw Error('No clear water for '+signal.id);
    add({...signal,at});
  }
}
