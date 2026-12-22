import { regionOf } from '../data/archipelago.js';
import { hexDistance } from './hex.js';

// A port owns its blockades, legends and convoy fights. For open water
// use the nearest unlocked anchorage. Cache only static geography so a
// new chain, a new tide or a loaded save can change the result.
const ports=new WeakMap();
export function waterAt(w,s,h=s.at) {
  let list=ports.get(w);
  if(!list) {
    list=w.islands.map(p=>({at:p.landing.water,sea:regionOf(p.id)}));
    ports.set(w,list);
  }
  let sea=0,best=Infinity;
  for(const p of list) {
    if(p.sea>s.chains) continue;
    const d=hexDistance(p.at,h);
    if(d<best) {best=d;sea=p.sea;}
  }
  return sea;
}
