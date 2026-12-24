import { waterAt } from '../world/seaRegions.js';
import { arrivalAdvice } from './seaRules.js';
/** The overworld owns the camera, input and travel timer. These decisions
 * only describe the boat's route, what to show and which order to issue. */
import { hexDistance, hexEquals } from '../world/hex.js';
import { availableMarks, cleared, mooring, nextLeg, seaPath, unlocked } from '../world/seaChart.js';
import { inSight, roamers, seaMark } from '../world/seaLife.js';
import { capacity, hullOf } from '../data/shipyard.js';
import { courseLabel, courseWater, dangerText, flowText, sailingSpeed, seaWatch } from './seaOutlook.js';
import { destination as convoyPort } from '../data/convoys.js';
import { docksNeeded, flagship, inWords, regionOf, REGIONS } from '../data/archipelago.js';
import { canDock, fleetOrders, markName, progressIn } from '../systems/fleet.js';
import { hails, signalStop } from '../systems/seaSignals.js';
import { coastRoutes, firstVoyage, prizeHeld } from '../systems/firstChain.js';
import { FOES, maxHull } from '../systems/naval.js';
export { maxHull };
import { seaPrize } from '../systems/seaPrizes.js';
import { readiness } from '../systems/seaReadiness.js';
import { beaconAt, BEACON_HUSH, quietDeep } from '../world/seaWeather.js';

export function shelterName(w,s) {
  if (quietDeep(s,s.at)) return 'Quiet deep · −3 Wake/nm';
  const b=beaconAt(w,s,s.at);
  return b && b.name+' light · −'+BEACON_HUSH+' Wake/nm';
}

const same=(a,b)=>!!a && !!b && hexEquals(a,b);
const mooredAt=(w,h)=>w.islands.find(p=>same(p.landing.water,h));
export const canSteer=s=>s?.shore===null && !s.battle && !s.dive;

/** A passage builds speed over the first few miles. Don't round a quiet
 * ship up to whole knots, or cap the last few refits on a fast hull. */
export function pace(s,steps,w) {
  const cruise=2700/sailingSpeed(s,w).speed;
  return Math.round(cruise+130*Math.max(0,1-steps/5));
}

export function nameAt(w,s,h) {
  const island=mooredAt(w,h) ?? (w.tileAt(h)?.island && w.islandAt(h));
  if (island) return island.name;
  if (same(h,s.flotsam?.at)) return 'Lost cargo';
  const mark=availableMarks(w,s).find(m=>same(h,m.at));
  return mark?markName(mark):w.terrainAt(h)?.name ?? 'Open water';
}

/** Preview the same water and interceptions that the individual steps use.
 * Keep the final destination through a fight, stop or page reload. */
export function plan(game,to,route=null) {
  const {world:w,ship:s}=game;
  if (!canSteer(s) || !to || same(s.at,to)) return null;
  const path=route ?? seaPath(w,s,to);
  if (!path || path.length<2) return null;
  const forecast=nextLeg(w,s,path,path.length-1);
  const {contact,chase,stop,at,storm,wake,hull,foundered}=forecast.at(-1);
  const water=courseWater(w,s,to,path,forecast);
  const destination={...path.at(-1),...(to.track?{track:to.track}:{}),...(water.skirt?{skirt:true}:{})};
  const danger=contact?FOES[contact.kind].name:chase?'Pursuit':null;
  const alongside=!danger && !foundered && !stop && roamers(w,s,s.miles+forecast.length)
    .find(m=>hexDistance(m.at,at)<=1);
  const roaming=contact?.roaming?contact:alongside || null;
  const subject=contact ?? roaming ?? (!foundered && !chase && same(at,destination) && availableMarks(w,s)
    .find(m=>same(m.at,at) && ['abyss','legend'].includes(m.type)));
  const lookout=subject?readiness({...s,hull,wake},subject):null;
  const sea=subject?.sea??waterAt(w,s,at);
  const arrival={sea,storm,wake,quiet:s.quiet};
  // A patrol can be the very same species as the beast chasing a cutter.
  // Distinguish this earlier battle from reaching the rescue.
  const intervening=to.track && contact && contact.id!==to.track;
  const label=intervening && (contact.roaming?'Other hunter':contact.type==='guard'?'Blockade':'Patrol');
  const warning=label?label+' · '+danger:danger || (stop && !same(at,destination)?stop.name:null);
  const target=roaming && (roaming.id===to.track || hexDistance(roaming.at,destination)<=1);
  const tracked=to.track && seaMark(w,s,to.track);
  const name=tracked?FOES[tracked.kind].name:target?FOES[roaming.kind].name:nameAt(w,s,destination);
  const flare=roaming && seaMark(w,s,roaming.id)?.left;
  const nextFlare=flare && forecast.length>=flare;
  const rescue=roaming?.rescue?(nextFlare?'Next flare · ':'Save ')+roaming.cutter.name+' · +'+roaming.rescue+' silver':
    flare?'Flare expires before contact':'';
  const light=forecast.find(step=>step.beacon);
  const course={water,foundered,stopIn:forecast.length,roaming,rescue};
  const detail=[dangerText(course),name,(path.length-1)+' nm',rescue,
    alongside?'Engage when alongside':target?'Contact in '+forecast.length+' nm':
    warning && warning!==name?warning+' in '+forecast.length+' nm':null,
    subject || chase?arrivalAdvice(sea,arrival,!!s.bells):null,
    lookout?.issues.length?lookout.label+' · '+lookout.issues[0]:null,
    light && (light.beacon===name?'Beacon shelter':light.beacon+' light'),
    water.skirt?'Bypass':null,flowText(water),
    forecast.some(step=>step.storm)?'Squall':null].filter(Boolean).join(' · ');
  return {...course,destination,path:path.slice(1),name,detail,intercept:danger?at:null,
    warning,lookout,arrival,signal:signalStop(w,s,forecast),stormIn:forecast.findIndex(step=>step.storm)+1};
}

export function changeCourse(game,preview) {
  const next=preview?.water?.other;
  if(!next) return null;
  const course=plan(game,next.to,next.path);
  if(next.returnTo && course) {
    course.escape=next.returnTo;
    course.water.other={label:'Return to route',to:next.returnTo};
    course.detail='Break away · '+course.path.length+' nm · Then resume '+preview.name;
  }
  return course;
}

export function plotIntercept(game,id) {
  const {world:w,ship:s}=game;
  const mark=inSight(w,s).find(m=>m.id===id);
  if(!mark || hexDistance(mark.at,s.at)<=1) return null;
  return plan(game,{...mark.at,track:id});
}

export function tap(game,h,preview,travelling,inspect=false) {
  const {ship:s,world:w}=game;
  if (!canSteer(s)) return {kind:'orders'};
  if (!h) return {kind:travelling?'stop':'clear'};
  if(!inspect && hails(w,s).some(m=>same(m.at,h))) return {kind:'hail'};
  const roving=inSight(w,s).find(m=>same(m.at,h) || same(m.cutter.at,h));
  if(roving && !same(h,s.at) && !same(h,preview?.destination) && !same(h,travelling)) {
    const next=plotIntercept(game,roving.id);
    if(next) return {kind:'preview',preview:next};
  }
  // The tidal fringe can be waded through on foot and sailed through by boat.
  const island=w.tileAt(h)?.island && w.islandAt(h);
  const to=island?.landing.water ?? h;
  if (travelling && (same(to,s.at) || same(to,travelling))) return {kind:'stop'};
  if (same(to,s.at)) {
    if (!inspect && island && canDock(s,island.id)) return {kind:'land'};
    return {kind:'here'};
  }
  if (!w.isSailable(to)) return {kind:'blocked',at:h,
    message:w.tileAt(h)?.sea==='reef'?'Coral reef · Choose open water.':'No passage through these waters.'};
  if (island && !unlocked(s,island.id)) return {kind:'blocked',at:h,message:island.name+' is sealed. Break its chain first.'};
  if (island && flagship(island.id) && progressIn(s,regionOf(island.id))<docksNeeded(regionOf(island.id)))
    return {kind:'blocked',at:h,message:'Secure '+inWords(docksNeeded(regionOf(island.id)))+' islands in this sea to open '+island.name+'.'};
  if (!inspect && !travelling && same(preview?.destination,to)) return {kind:'travel',preview};
  const next=plan(game,to);
  if (!next) return {kind:'blocked',at:h,message:'No clear water route.'};
  return {kind:!inspect && (travelling || hexDistance(s.at,to)===1 && !next.water.harm)?'travel':'preview',preview:next};
}

/** A suggestion, never an automatic destination. Contracts take priority,
 * then the nearest unfinished outpost, the fortress and finally the eye. */
export function bearing(game) {
  const {world:w,ship:s}=game;
  if (s.convoy) return mooring(w,convoyPort(s.convoy));
  if (s.bounty) return w.chart.marks.find(m=>m.id===s.bounty)?.at;
  if (s.finished) return mooring(w,'harbour');
  if (s.chains===REGIONS.length) return w.chart.marks.find(m=>m.id==='abyss').at;
  const coast=coastRoutes(game)[0];
  if (coast) return coast.at;
  if (!cleared(s,'gulls') && !s.chains) return mooring(w,'gulls');
  const ports=REGIONS[s.chains];
  if (progressIn(s,s.chains)>=docksNeeded(s.chains)) return mooring(w,ports.at(-1));
  const goals=ports.slice(0,-1).filter(id=>!cleared(s,id)).map(id=>mooring(w,id));
  return goals.reduce((a,b)=>hexDistance(s.at,a)<=hexDistance(s.at,b)?a:b);
}

/** Is there anything left to go ashore for at this mooring? */
function shipTasks({world:w,ship:s}) {
  const id=mooredAt(w,s.at)?.id;
  if(!id || !canDock(s,id)) return false;
  return !cleared(s,id) || s.cargo>0 || s.hull<maxHull(s) || flagship(id) && regionOf(id)===s.chains;
}

export function status(game) {
  const {ship:s}=game;
  const {speed,flow}=sailingSpeed(s,game.world);
  return {hull:maxHull(s),name:hullOf(s).name,cargo:'Cargo '+s.cargo+'/'+capacity(s)+' · '+s.bank+' silver',
    rig:(s.quiet?'Quiet ':'Full ')+Math.round(speed*10)/10+' kt'+(flow>0?' ↑':flow<0?' ↓':'')};
}

export function actions(game,preview,travelling,suggest=true) {
  const {ship:s}=game;
  const list=[];
  function add(id,text,where='',kind='helm',lead=false) {
    list.push({id,kind,text,where,...(lead?{lead}:{}),label:[text,where].filter(Boolean).join(' · ')});
  }
  const signal=hails(game.world,s)[0];
  const hail=()=>{if(signal) add('signals','Hail',signal.name,'signal');};
  if (travelling) {
    add('stop','Stop sailing','','stop-sail');
    add('waterline','Waterline','','waterline');
    hail();
    return list;
  }
  if (!canSteer(s)) {
    add('orders',s.dive?'Resume dive':'Resume fight','','sail');
    return list;
  }
  if (preview) {
    const hit=preview.water?.hazards[0],other=preview.water?.other;
    add('go',courseLabel(preview),hit?hit.name+' · '+hit.in+' nm':preview.name,'sail-route');
    if(other) add('detour',other.label,other.cost,'detour');
  }
  if (preview?.lookout) {
    const foe=preview.lookout;
    add('lookout','Scout',foe.over?'Outmatched':foe.health+' hull','contact');
  }
  if (preview) add('waterline','Waterline','','waterline');
  // (On the first voyage Sail itself stops there: helm.js.)
  if (preview?.signal && !signal && !firstVoyage(s) && preview.water?.hazards[0]?.in!==1)
    add('sail-hail','Sail & hail','A light · '+preview.signal.miles+' nm','sail-hail');
  const menu=fleetOrders(game).filter(o=>!o.disabled);
  // With no course yet, the first button says where to go, or to land where
  // there is still something to do.
  const next=!preview && suggest && !shipTasks(game) && bearing(game);
  const heading=next && !same(next,s.at);
  if(heading) add('bearing','Plot course',nameAt(game.world,s,next)+' · ~'+hexDistance(s.at,next)+' nm','plot',true);
  const nearby=menu.filter(o=>o.id==='defend' || o.id==='recover' || o.id.startsWith('mark.') || o.id==='land');
  for (const o of nearby.slice(0,2)) {
    const label=o.id==='defend'?'Tender':['land','recover'].includes(o.id) || o.label==='Hunt'?o.hint:'';
    add(o.id,o.label,label,o.id==='land'?'land':'contact',o.id==='land' && !preview && !heading);
  }
  hail();
  if (!prizeHeld(s) && seaPrize(s)) add('prizes','Prizes','','prizes');
  if ((list.length<3 || preview?.foundered) && menu.some(o=>o.id==='kit')) add('kit','Repair',String(s.repairs),'kit');
  if (!preview && list.length<3) add('waterline','Waterline','','waterline');
  const {chase}=seaWatch(game.world,s);
  if (chase && !chase.near && !preview?.roaming && list.length<5)
    add('intercept',chase.target.rescue?'Save':'Intercept',chase.target.rescue?chase.target.cutter.name:chase.name,'intercept');
  return list;
}
