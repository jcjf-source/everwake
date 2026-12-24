import { hexDistance } from './hex.js';
import { deepSailing } from './seaLanes.js';
import { hunterRange, sheltered } from './seaWeather.js';

// The charts drawn before each track carried its own.
const hunters=['reef','kraken','siren','eel','hydra','siren'];
const cutters=['Little Tern','Kiln Finch','Snow Petrel','Cinder Kite','Reed Warbler','Night Heron'];
// Its wake spreads as the chains that held it part.
export const washOf=s=>s.chains>=5?5:s.chains>=3?4:3;

// Position belongs to sailed distance. Looking through the glass, thinking
// through a hand, closing the tab and restoring a contact all hold the watch.
const mod=(n,count)=>(n%count+count)%count;
function pose(path,index) {
  return {at:path[mod(index,path.length)],next:path[mod(index+1,path.length)]};
}
function indexOf(track,mile) {
  return Math.floor(mile/2)+Math.floor(track.path.length*2/3)+track.sea*7;
}

export function roamer(track,s,mile=s.miles) {
  const {path,sea,id}=track;
  const index=indexOf(track,mile);
  // The cutter gains on the open leg and loses ground on the other.
  // She flies a flare for half a watch, then escapes into the haze.
  const phase=mod(mile+sea*7+s.season*32,64);
  const ahead=3+Math.floor((Math.abs(phase-32)+2*(mile%2))/4);
  const distress=phase>=16 && phase<48;
  return {id,sea,type:'hunt',kind:track.kind??hunters[sea],roaming:true,...pose(path,index),
    cutter:{...pose(path,index+ahead),name:cutters[sea]},
    rescue:distress?8+sea*4:0,left:distress?48-phase:0};
}

export function activeTracks(w,s) {
  if(!deepSailing(s)) return [];
  return w.chart.lanes.tracks.filter(t=>t.sea<=s.chains && !s.taken.includes(t.id));
}

export function courseOptionsFit(w,s,to) {
  return (to?.skirt===undefined || to.skirt===true) &&
    (to?.track===undefined || activeTracks(w,s).some(t=>t.id===to.track));
}

export function roamers(w,s,mile=s.miles) {
  return activeTracks(w,s).map(t=>roamer(t,s,mile));
}

// Only the six generated tracks are legal additional quarry IDs. Include
// taken ones in this lookup so a previous kill can be validated on restore.
export function seaMark(w,s,id) {
  const fixed=w.chart.marks.find(m=>m.id===id);
  if(fixed || typeof id!=='string' || !id.startsWith('roam-') || !deepSailing(s)) return fixed;
  const t=w.chart.lanes.tracks.find(t=>t.id===id && t.sea<=s.chains);
  return t && roamer(t,s);
}

export function roamingContact(w,s,tracks,at,mile,wake) {
  if(!tracks.length || sheltered(w,s,at)) return;
  if(s.quiet && wake<70) return;
  const reach=hunterRange(s,wake);
  for(const t of tracks) {
    const h=t.path[mod(indexOf(t,mile),t.path.length)];
    if(hexDistance(at,h)<=reach) return roamer(t,s,mile);
  }
}

export function inSight(w,s) {
  const distance=m=>hexDistance(s.at,m.at);
  return roamers(w,s).filter(m=>distance(m)<=(m.rescue?30:s.storm?12:21))
    .sort((a,b)=>Number(!!b.rescue)-Number(!!a.rescue) || distance(a)-distance(b));
}

// The dark back is a passing threat, never a shortcut to the final fight.
export function leviathan(w,s,mile=s.miles) {
  if(!s.chains || s.finished) return null;
  const path=w.chart.lanes.migration;
  return path.length?pose(path,mile+Math.floor(path.length*.3)+s.season*71):null;
}

export function inWash(w,s,h,mile) {
  const shadow=leviathan(w,s,mile);
  return !!shadow && hexDistance(h,shadow.at)<=washOf(s);
}
