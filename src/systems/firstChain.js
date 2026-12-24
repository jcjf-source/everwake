import { REGIONS, docksNeeded, inText, portName, sentriesNeeded } from '../data/archipelago.js';
import { STORIES } from '../data/islandStories.js';
import { cleared, mooring } from '../world/seaChart.js';
import { hexDistance, hexEquals } from '../world/hex.js';

const coast=REGIONS[0],crown=coast.at(-1);
const outposts=coast.slice(0,-1);
export const onCoast=s=>!!s.bells && !s.chains;
export const coastPorts=s=>outposts.filter(id=>cleared(s,id));
const openCoast=s=>coastPorts(s).length>=docksNeeded(0);
const guards=(s,id)=>[1,2].filter(n=>!s.sites.includes(id+'.'+n));
/** Sentries still to beat before an island's last guard will fight. The one place that rule is kept. */
export const sentriesToGo=(s,id=s.shore)=>Math.max(0,guards(s,id).length-2+(s.sworn?.includes(id)?2:sentriesNeeded(id)));

// Use the actual ship, moorings and unfinished sites. No tutorial cursor
// to go stale when a captain changes course, is towed home or imports a save.
export function coastRoutes({world:w,ship:s}) {
  if(!onCoast(s)) return [];
  const crownOpen=openCoast(s);
  if(crownOpen && s.shore===crown) return [];
  const ids=crownOpen?[crown]:outposts.filter(id=>!cleared(s,id));
  return ids.map(id=>{
    const at=mooring(w,id);
    const open=s.taken.includes(id);
    const distance=hexDistance(s.at,at);
    const posts=guards(s,id).length;
    // Finish an open beach before suggesting a new fight. Offer Gull Rock
    // as the first lesson only until the player has made their first port.
    const priority=open?posts-3:id==='gulls' && s.visits.length===1?0:1;
    return {id,name:portName(id),at,distance,open,priority};
  }).sort((a,b)=>a.priority-b.priority || a.distance-b.distance);
}

export function coastObjective(s) {
  const id=s.shore,ports=coastPorts(s).length;
  if(id && id!=='harbour' && !cleared(s,id)) {
    const todo=guards(s,id),names=STORIES[id].names;
    const left=sentriesToGo(s,id);
    if(!left) return 'Beat the last guard at '+names[3]+' to open the dock.';
    if(left===1) return (todo.length===1?'Last sentry · ':'Beat a sentry · ')+names[todo[0]];
    return 'Get past both sentries on '+inText(portName(id))+'.';
  }
  if(cleared(s,crown)) return id===crown?'Challenge the Keeper of the Shoals at the dock.':'Return to the Crown to face the Keeper of the Shoals.';
  if(openCoast(s)) return s.taken.includes(crown)?'Take the Crown lantern.':'Break the blockade at the Crown.';
  const open=outposts.find(p=>s.taken.includes(p) && !cleared(s,p));
  if(open) return 'Secure the beach on '+inText(portName(open))+'.';
  if(!ports) return 'Gull Rock · Break the blockade';
  return 'Shattered Coast · '+ports+'/'+docksNeeded(0)+' docks secured';
}

// One suggested walk at a time. Supplies are optional, including after
// a sentry. A player can still take either sentry first or return aboard.
export function nextSite(s) {
  const id=s.shore;
  if(!onCoast(s) || !id || cleared(s,id)) return null;
  if(!s.sites.some(key=>key.startsWith(id+'.'))) return 0;
  return sentriesToGo(s,id)?guards(s,id)[0]:3;
}

export function nextLandfall(game) {
  const first=coastRoutes(game)[0];
  return first && !hexEquals(first.at,game.ship.at)?first:null;
}
