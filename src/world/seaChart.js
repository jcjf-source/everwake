/** Static features for the long campaign. Only the preview registers this map. */
import { hashInts } from '../core/rng.js';
import { ARCHIPELAGO, REGIONS, SEAS, docksNeeded, regionOf, flagship } from '../data/archipelago.js';
import { createReachWorld } from './reach.js';
import { hexDistance, hexKey, hexesInRange, hexRing, hexEquals } from './hex.js';
import { placeSignals } from './signalLanes.js';
import { findPath } from './pathfinding.js';
import { LEGENDS, revealed, legendId } from '../data/legends.js';
import { STORIES } from '../data/islandStories.js';
import { COMPANIES, SHORE_STRENGTH } from '../data/enemies/shoreTypes.js';
import { squallAt, patrolRange, indexBeacons, MAX_PATROL_RANGE } from './seaWeather.js';
import { seaStep } from './seaHazards.js';
import { activeTracks, roamer, roamingContact } from './seaLife.js';
import { detour, interceptBypass, wayOut } from './seaDetour.js';
import { CONVOYS } from '../data/convoys.js';
import { rangeOf } from '../data/shipyard.js';
import { chartLanes } from './seaLanes.js';
import { headlands, inlandRoads } from './headlands.js';

export const port = (world,id) => world.islands.find(i=>i.id===id);
export const mooring = (world,id) => port(world,id).landing.water;
export const cleared = (s,id) => id==='harbour' || s.sites.includes(id+'.3');
export const unlocked = (s,id) => regionOf(id)<=s.chains;
export const near = (a,b) => hexDistance(a,b)<=1;

/** The chart drawn for a new voyage. A save says which one its islands, line-ups and patrols came from, and keeps it:
 * 2 is the first coastline, 3 grew the story islands, 4 has the line-ups, the shore strength and the guardians kept
 * out of sight below. */
export const CHART=4;

/** Sentinels teach one half of a captain's pattern at a time: a beast of
 * the island first, then one soldier. The last guard of an outpost is the
 * pair, and the captain of a fortress has the moves of both. */
export function shoreWatch(id,index,roll,chart=CHART) {
  if (!index) return [];
  const sea=regionOf(id), port=REGIONS[sea].indexOf(id);
  const [one,two,chief]=COMPANIES[sea];
  const lead=port%2?two.id:one.id;
  const back=port%2?one.id:two.id;
  const wild=SEAS[sea].land;
  const beast=wild[roll%wild.length];
  if (index===1) return [flagship(id) || chart<4 && port%3===2?back:beast];
  if (index===2) return [lead];
  if (flagship(id)) return [chief.id];
  if (chart>=4) return [lead,back];
  if (sea===0 || sea===1 && port<3) return [back];
  return port%3===2?[lead,back]:[back,beast];
}

/** This captain has yet to win a dock. */
export const firstLanding=s=>!s.season && !s.chains && !s.sites.some(id=>id.endsWith('.3'));

/** The islands whose pair of last guards has beaten this captain. An oath still asks for both. */
const routed=(s,site)=>{
  const id=site.id.split('.')[0];
  return !!s.routed?.includes(id) && !s.sworn?.includes(id);
};

/** Who stands at a site for this captain. The first dock they ever win, wherever it is, has a single last guard:
 * the pair waits until they have seen what one soldier does. A pair that has beaten them leaves one behind, so no
 * captain meets the same losing fight again and again. */
export const shoreGuard=(s,site)=>site.index===3 && site.foes.length>1 && (firstLanding(s) || routed(s,site))?site.foes.slice(-1):site.foes;

/** `ship.routed` in a save: islands still to be won that have a pair to thin out. */
export const routedFits=(s,w)=>s.routed===undefined || Array.isArray(s.routed) && new Set(s.routed).size===s.routed.length
  && s.routed.every(id=>typeof id==='string' && Object.hasOwn(w.chart.sites,id) && w.chart.sites[id][3].foes.length>1 && !cleared(s,id));

/** The ordinary ships of a sea. Until its guardian has fallen nothing of the guardian's kind is met there. */
export const seaFoes=(w,sea,fallen=false)=>w.generatorVersion<4 || fallen?SEAS[sea].foes:
  SEAS[sea].foes.filter(kind=>kind!==SEAS[sea].guardian);

function shoreSites(w,p) {
  const beach = p.landing.land;
  const cells = hexesInRange(p.centre,14).filter(h=>w.tileAt(h)?.island===p.id && w.isWalkable(h));
  const chosen = [beach];
  // Separate discoveries even on the little islands. Leave the beach free.
  return STORIES[p.id].names.map((name,index)=>{
    const score = h => Math.min(...chosen.map(t=>hexDistance(h,t)))*16
      + hashInts(w.seedNumber,h.q,h.r,index)%15;
    const at = cells.reduce((a,b)=>score(a)>=score(b) ? a : b);
    chosen.push(at);
    const roll = hashInts(w.seedNumber,at.q,at.r,index);
    const foes=shoreWatch(p.id,index,roll,w.generatorVersion);
    return { id:p.id+'.'+index, index, name, at, foes };
  });
}

// A chase can consider thousands of alternatives. Index fixed geography
// once, preserving chart order where patrols overlap. The current chain,
// kills and Wake still decide whether each of those patrols can engage.
function indexPassages(w,marks) {
  const index=new Map();
  function entry(h) {
    const tile=w.tileAt(h);
    if(!index.has(tile)) index.set(tile,{hunts:[]});
    return index.get(tile);
  }
  for(const p of w.islands) entry(p.landing.water).port=p;
  for(const m of marks) {
    if(m.type==='guard') entry(m.at).guard=m;
    if(m.type==='hunt') for(const h of hexesInRange(m.at,MAX_PATROL_RANGE)) {
      if(w.isSailable(h)) entry(h).hunts.push(m);
    }
  }
  return index;
}

export function chartWorld(seed,radius,terrainVersion=CHART) {
  const drawn = createReachWorld(seed,radius,ARCHIPELAGO,terrainVersion===2?null:headlands);
  const w = terrainVersion>=2 && terrainVersion<CHART ? drawn : { ...drawn, generatorVersion:CHART, companies:SHORE_STRENGTH };
  const sites = {}, marks = [], occupied = new Set();
  const add = m => { marks.push(m); occupied.add(hexKey(m.at)); };
  for (const p of w.islands) {
    if (p.id==='harbour') continue;
    const sea = regionOf(p.id);
    const foes = seaFoes(w,sea);
    const berth = p.landing.water;
    sites[p.id] = shoreSites(w,p);
    const species = i => foes[hashInts(w.seedNumber,p.centre.q,p.centre.r,i)%foes.length];
    add({ id:p.id, port:p.id, at:berth, type:'guard', sea, kind:species(0) });
    for (let i=1;i<=4;i++) {
      const choices = hexRing(p.centre,10+i).filter(h=>w.isSailable(h)
        && !occupied.has(hexKey(h)) && w.islands.every(other=>hexDistance(other.landing.water,h)>3));
      if (!choices.length) continue;
      // Moor a water cask on the near side of the training crossing.
      // Keep one patrol in sight, off the direct course to Gull Rock.
      let at = choices[hashInts(w.seedNumber,berth.q,berth.r,i)%choices.length];
      if (w.generatorVersion>=3 && p.id==='gulls' && (i===1 || i===4)) {
        const start=w.islands[0].landing.water;
        const target=i===1?{q:start.q+9,r:start.r-4}:{q:start.q+4,r:start.r};
        for(const h of choices) if(hexDistance(target,h)<hexDistance(target,at)) at=h;
      }
      add({id:p.id+'-'+i,at,port:p.id,sea,type:i<=2 ? 'hunt' : i===3 ? 'wreck':'spring',kind:species(i)});
    }
  }
  const eye = hexRing({q:0,r:0},14).find(h=>w.isSailable(h) && !occupied.has(hexKey(h)));
  add({id:'abyss',at:eye,sea:6,type:'abyss',kind:'leviathan'});
  LEGENDS.forEach(({kind},sea)=>{
    const end=port(w,REGIONS[sea].at(-1));
    const choices=hexRing(end.centre,17).filter(h=>w.isSailable(h) && !occupied.has(hexKey(h))
      && w.islands.every(p=>hexDistance(p.landing.water,h)>2));
    const at=choices[hashInts(w.seedNumber,sea,37)%choices.length];
    add({id:legendId(sea),sea,at,type:'legend',kind});
  });
  // Soundings come last so adding a dive cannot displace an old patrol.
  for (const p of w.islands.filter(p=>p.id!=='harbour')) {
    const radius=ARCHIPELAGO.find(t=>t.id===p.id).extent+5;
    const choices=hexRing(p.centre,radius).filter(h=>w.isSailable(h) && !occupied.has(hexKey(h))
      && w.islands.every(other=>hexDistance(other.landing.water,h)>2));
    const at=choices[hashInts(w.seedNumber,p.centre.q,p.centre.r,731)%choices.length];
    add({id:'dive-'+p.id,at,port:p.id,sea:regionOf(p.id),type:'dive'});
  }
  placeSignals(w,marks,occupied,add);
  return { ...w, chart:{sites,marks,inland:inlandRoads(w,sites),beacons:indexBeacons(w.islands,CONVOYS),
    lanes:chartLanes(w,marks),passages:indexPassages(w,marks)} };
}

export function seaPath(w,s,dest) {
  if (!dest || !Number.isInteger(dest.q) || !Number.isInteger(dest.r) || !w.isSailable(dest)) return null;
  if(dest.track) return interceptCourse(w,s,dest.track,!!dest.skirt);
  if(dest.skirt && !hexEquals(dest,s.at)) {
    const path=saferCourse(w,s,dest);
    if(path) return path;
  }
  if (!s.quiet) return findPath(s.at,dest,{costOf:h=>w.isSailable(h) ? 1 : Infinity}).path ?? null;
  const risk=new Set(),costs=new Map();
  for (const m of availableMarks(w,s)) if (m.type==='hunt' || m.type==='guard') {
    for (const at of hexesInRange(m.at,m.type==='hunt'?patrolRange(s,s.wake,m.sea):0)) risk.add(w.tileAt(at));
  }
  return findPath(s.at,dest,{costOf:h=>{
    const tile=w.tileAt(h);
    if(!tile) return Infinity;
    const known=costs.get(tile);
    if(known!=null) return known;
    const cost=w.isSailable(h)?1+(risk.has(tile)?80:0)+(squallAt(w,h,s.miles,s)?1:0):Infinity;
    costs.set(tile,cost);
    return cost;
  }}).path??null;
}

// Offer the captain a clear run, or a short bearing away from danger.
// The helmsman never calls an unplanned battle a safe alternative.
export function saferCourse(w,s,to) {
  return detour(w,s,to,availableMarks(w,s),path=>{
    const leg=nextLeg(w,s,path,path.length-1);
    return leg.find(step=>step.danger || (step.contact || step.stop || step.chase) && !hexEquals(step.at,to))?.at;
  });
}
export function escapeCourse(w,s,to) {
  return wayOut(w,s,to,path=>nextLeg(w,s,path,path.length-1)
    .some(step=>step.danger || step.contact || step.chase || step.stop));
}

// A detour to a moving target needs the same per-mile checks as an
// ordinary voyage, including the Wake accumulated on that particular path.
function forecastStep(w,s) {
  const active=new Set(availableMarks(w,s));
  const tracks=activeTracks(w,s);
  return (from,at,i)=>{
    const weather=seaStep(w,s,from.at,at,s.miles+i,from.wake);
    const wake=weather.wake,hull=Math.max(0,from.hull-(weather.danger?.harm??0));
    if(!hull) return {at,...weather,hull,foundered:true};
    const here=w.chart.passages.get(w.tileAt(at));
    const contact=here?.guard && active.has(here.guard)?here.guard:
      here?.hunts.find(m=>active.has(m) && hexDistance(at,m.at)<=patrolRange(s,wake,m.sea))
        ?? roamingContact(w,s,tracks,at,s.miles+i,wake);
    const stop=here?.port;
    const chase=!s.finished && !weather.beacon && !stop && wake>=70 && s.crossing+i>=18;
    return {at,...weather,hull,contact,stop,chase};
  };
}

/** The actual portion of the course that an order can cover. Never
 * sail past a mooring or contact that the chart says will interrupt. */
export function nextLeg(w,s,path,limit=rangeOf(s)) {
  if (!path?.length) return [];
  const step=forecastStep(w,s),steps=[];
  let previous={at:path[0],wake:s.wake,hull:s.hull};
  for(const at of path.slice(1,1+limit)) {
    previous=step(previous,at,steps.length+1);
    steps.push(previous);
    if(previous.foundered || previous.contact || previous.stop || previous.chase) break;
  }
  return steps;
}

// Aim for a future position, including the turns around land. A cutter
// moves more slowly than the boat. Quiet captains can pull alongside
// and choose to fight. Any earlier stop still appears in the forecast.
export function interceptCourse(w,s,id,skirt=false) {
  const t=activeTracks(w,s).find(track=>track.id===id);
  if(!t) return null;
  const start=hexDistance(s.at,roamer(t,s).at);
  if(start<=1) return null;
  if(skirt) {
    const safe=saferIntercept(w,s,id);
    if(safe) return safe;
  }
  let closest=null,best=Infinity;
  const seen=new Set();
  for(let i=Math.max(1,Math.floor(start/2));i<=start*3+36;i++) {
    const m=roamer(t,s,s.miles+i);
    if(hexDistance(s.at,m.at)>i+1 || seen.has(m.at)) continue;
    seen.add(m.at);
    const path=seaPath(w,s,m.at);
    if(!path || path.length<2) continue;
    const arrival=roamer(t,s,s.miles+path.length-1);
    const miss=hexDistance(arrival.at,m.at);
    if(miss<best) {
      best=miss;
      closest=path;
      if(miss<=1) break;
    }
  }
  // In a narrow channel a quiet plot can change sides of an island
  // between two forecasts. Aim alongside instead of leaving a gap.
  if(best<=1 || skirt) return closest;
  return saferIntercept(w,s,id)??closest;
}

export function saferIntercept(w,s,id) {
  const track=activeTracks(w,s).find(t=>t.id===id);
  return track && interceptBypass(w,s,track,forecastStep(w,s));
}

/** Match the inspection and the encounter. Until the player gets there,
 * use the site itself as the approach, as the Walk button does. */
export function shoreLineup(game,site) {
  const at=near(game.player.position,site.at)?game.player.position:site.at;
  const hosts=hexesInRange(at,3).filter(h=>!hexEquals(h,at)
    && game.world.tileAt(h)?.island===game.ship.shore && game.world.isWalkable(h))
    .sort((a,b)=>hexDistance(a,site.at)-hexDistance(b,site.at));
  return shoreGuard(game.ship,site).map((type,i)=>({type,home:hosts[i],transient:true}));
}

export function landPath(game,dest) {
  const id = game.ship.shore;
  return findPath(game.player.position,dest,{costOf:h=>game.world.tileAt(h)?.island===id
    && game.world.isWalkable(h) ? 1 : Infinity}).path ?? null;
}

export function availableMarks(w,s) {
  return w.chart.marks.filter(m=>m.sea<=s.chains && !s.taken.includes(m.id)
    && (m.type!=='signal' || (s.bells && !s.signals?.[m.id]))
    && (m.type!=='legend' || revealed(s,m.sea))
    && (m.type!=='dive' || s.sites.includes(m.port+'.0'))
    && !(m.type==='guard' && flagship(m.id) && REGIONS[m.sea].filter(id=>cleared(s,id)).length<docksNeeded(m.sea)));
}
