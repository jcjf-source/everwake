import { works, lampLit } from '../data/harbourLevels.js';
import { waterAt } from './seaRegions.js';
import { GLASS, VERDIGRIS } from '../data/seaRules.js';
import { hexDistance, hexesInRange, hexKey } from './hex.js';

// The light belongs to a finished convoy route. Only the footprint is
// static. Whether a lamp is burning comes from the saved delivery count.
export const BEACON_RANGE=7;
export const LAMP_RANGE=10;
// How far a lit mooring shelters the sea for this captain. Rules, charts and
// every text ask here: the great lamp on Lantern Isle carries them further.
export const beaconRange=s=>lampLit(s)?LAMP_RANGE:BEACON_RANGE;
export const BEACON_HUSH=2;
export function indexBeacons(islands,routes) {
  const lights=[],water=new Map();
  for(const [sea,lists] of routes.entries()) for(const [rank,[,,ports]] of lists.entries()) {
    const id=ports.at(-1);
    const {landing,name}=islands.find(p=>p.id===id);
    const light={id,sea,rank,name,at:landing.water,land:landing.land};
    lights.push(light);
    for(const h of hexesInRange(light.at,LAMP_RANGE)) {
      const key=hexKey(h);
      if(!water.has(key)) water.set(key,[]);
      water.get(key).push(light);
    }
  }
  return {lights,water};
}
// The third convoy of a sea ends at its fortress. With the beam raised, that
// light burns from the moment the fortress's guardian has fallen.
export const burning=(s,b)=>(s?.delivered?.[b.sea]??0)>b.rank ||
  b.rank===2 && works(s,'beacon')===2 && s.chains>b.sea;
export const beacons=(w,s)=>w?.chart?.beacons?.lights.filter(b=>burning(s,b))??[];
export function beaconAt(w,s,h) {
  if(!s || !h) return null;
  const nearby=w?.chart?.beacons?.water.get(hexKey(h));
  return nearby?.find(b=>burning(s,b) && hexDistance(b.at,h)<=beaconRange(s))??null;
}

// After the hunt the water between the pillars becalms a vessel.
// Marked enemies still hear sound elsewhere in the archipelago.
export const quietDeep=(s,h)=>!!s?.finished && !!h && hexDistance(h,{q:0,r:0})<=18;

export const sheltered=(w,s,h)=>quietDeep(s,h) || !!beaconAt(w,s,h);
export const stormy=(s,w)=>!sheltered(w,s,s.at) && (s.storm || s.wake>=70);

/** The sea moves only as the ship covers distance. Each front is
 * continuous over adjacent hexes. Preview and execution sample the
 * same field at the mile on which the ship will reach a given hex. */
export function squallStrength(w,h,mile) {
  const beat=mile/60;
  const x=h.q+h.r*.5, y=h.r*.866;
  const a=(w.seedNumber&255)/41;
  const b=((w.seedNumber>>>8)&255)/41;
  return Math.sin(x*.14+y*.07+a-beat)+Math.cos(y*.205-b+beat*.61)
    +.46*Math.sin(x*.34-y*.28+b+beat*.29);
}
export function squallAt(w,h,mile,s) {
  return !(s && sheltered(w,s,h)) && squallStrength(w,h,mile)>1.02;
}
export function weatherStep(w,s,at,mile,wake,tide=0) {
  if (quietDeep(s,at)) return {wake:Math.max(0,wake-3),storm:false};
  const light=beaconAt(w,s,at);
  if(light) return {wake:Math.max(0,wake-BEACON_HUSH),storm:false,beacon:light.name};
  const squall=squallAt(w,at,mile);
  const sea=waterAt(w,s,at);
  const vines=sea===VERDIGRIS && w.tileAt(at)?.sea==='kelp' && s.damage.some(Boolean);
  const change=s.quiet ? -(mile%2) : Number(mile%(sea===GLASS?3:6)===0)+(vines?2:0);
  const next=Math.max(0,Math.min(99,wake+change+tide));
  return {wake:next,storm:squall||next>=70};
}
export const MAX_PATROL_RANGE=3;
export const patrolRange=(s,wake)=>s.quiet ? Number(wake>=70) : wake>=70 ? MAX_PATROL_RANGE:1;
