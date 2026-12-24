import { waterAt } from '../world/seaRegions.js';
import { arrivalAdvice } from './seaRules.js';
/** The overworld owns the camera, input and travel timer. These decisions
 * only describe the boat's route, what to show and which order to issue. */
import { hexDistance, hexEquals, hexNeighbor } from '../world/hex.js';
import { availableMarks, cleared, mooring, nextLeg, seaPath, unlocked } from '../world/seaChart.js';
import { deepSailing } from '../world/seaLanes.js';
import { speedFactor, thunderAt } from '../world/seaHazards.js';
import { inSight, leviathan, roamers, seaMark } from '../world/seaLife.js';
import { capacity, hullOf } from '../data/shipyard.js';
import { courseLabel, courseWater, dangerText, flowText, sailingSpeed, seaWatch, watchPoint } from './seaOutlook.js';
import { destination as convoyPort } from '../data/convoys.js';
import { docksNeeded, flagship, inWords, regionOf, REGIONS } from '../data/archipelago.js';
import { canDock, fleetOrders, markGain, markName, patrolSpoils, progressIn } from '../systems/fleet.js';
import { charted, hails, signalStop } from '../systems/seaSignals.js';
import { coastRoutes, firstVoyage, prizeHeld } from '../systems/firstChain.js';
import { FOES, maxHull } from '../systems/naval.js';
export { maxHull };
import { seaPrize } from '../systems/seaPrizes.js';
import { pilotOrder } from './harbour.js';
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

// How close the nearest thing worth looking at is, in miles. Danger counts
// two miles sooner. Only a new mile can change the answer, and the map asks
// for the pace on every frame.
const SIGHTS=['signal','wreck','spring'];
const looks=new WeakMap();
function nearestSight(w,s) {
  const key=[s.miles,s.at.q,s.at.r,s.taken.length].join();
  const known=looks.get(s);
  if(known?.key===key) return known.miles;
  const range=h=>hexDistance(s.at,h);
  let miles=Infinity;
  const see=n=>{if(n<miles) miles=n;};
  for(const m of availableMarks(w,s)) if(SIGHTS.includes(m.type)) see(range(m.at));
  for(const m of inSight(w,s)) see(Math.min(range(m.cutter.at),range(m.at)-2));
  const whale=leviathan(w,s);
  if(whale) see(range(whale.at)-2);
  if(deepSailing(s)) for(const eye of w.chart.lanes.centres) if(eye.sea<=s.chains) see(range(eye.at)-2);
  for(let i=1,h=s.at;i<=6;i++) {
    h=hexNeighbor(h,s.bow??0);
    if(thunderAt(w,s,h,s.miles+i)) {see(i-2);break;}
  }
  looks.set(s,{key,miles});
  return miles;
}

/** A passage builds speed over the first few miles, and eases off again by
 * anything worth a look. Don't round a quiet ship up to whole knots, or slow
 * a fast hull on empty water. A current still shows beside a whirlpool. */
export const FLOOR=220, EASY=420;
export function pace(s,steps,w) {
  const {speed,flow}=sailingSpeed(s,w);
  const cruise=2700/speed;
  const near=w && !s.shore && !s.battle?Math.max(0,Math.min(1,(8-nearestSight(w,s))/4)):0;
  const slow=near?Math.max(cruise,FLOOR,cruise+(EASY/speedFactor(flow)-cruise)*near):cruise;
  return Math.round(slow+130*Math.max(0,1-steps/5));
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
  const fight=contact?.type==='hunt'?{name:FOES[contact.kind].name,reward:patrolSpoils(s,contact)}:null;
  const course={water,foundered,stopIn:forecast.length,roaming,rescue,fight};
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

/** Something already on the chart, close enough to the line to be worth a
 * stop: what it pays, and what it adds to the passage. Worked out once for
 * each course, and only for a course that is being looked at. */
const DETOUR=6;
const byName={wreck:'By the wreck',spring:'By the shelter',signal:'By the light',dive:'By the dive'};
const calls=new WeakMap();
export function callBy(game,preview) {
  if(!preview || preview.escape || preview.destination.track || preview.foundered) return null;
  if(!calls.has(preview)) calls.set(preview,findCall(game,preview));
  return calls.get(preview);
}
function findCall(game,preview) {
  const {world:w,ship:s}=game;
  const direct=preview.path.length,end=preview.destination;
  const extra=m=>hexDistance(s.at,m.at)+hexDistance(m.at,end)-direct;
  const choices=availableMarks(w,s).filter(m=>byName[m.type] && !same(m.at,end) && hexDistance(m.at,s.at)>1 &&
    extra(m)<=DETOUR && (m.type!=='signal' || m.id!==preview.signal?.id && charted(game,m) && hexDistance(m.at,s.at)>4))
    .map(mark=>({mark,gain:markGain(s,mark)})).filter(c=>c.gain)
    .map(c=>({...c,score:c.gain.worth-1.5*Math.max(0,extra(c.mark))})).sort((a,b)=>b.score-a.score);
  for(const {mark} of choices.slice(0,3)) {
    const out=seaPath(w,s,mark.at);
    if(!out || out.length<2) continue;
    // Never a trap: the run to it has to be as clean as a bypass.
    const leg=nextLeg(w,s,out,out.length-1);
    if(leg.some(step=>step.danger || step.contact || step.chase || step.stop)) continue;
    // Quote the stop as the ship will find it, not as she lies now.
    const {hull,wake}=leg.at(-1),gain=markGain({...s,hull,wake},mark);
    if(!gain) continue;
    const back=seaPath(w,{...s,at:mark.at},{q:end.q,r:end.r});
    const more=out.length-1+(back?.length??Infinity)-1-direct;
    if(more<=DETOUR) return {mark,label:byName[mark.type],cost:more>0?'+'+more+' nm':'on the way',hint:gain.hint};
  }
  return null;
}
function visit(game,by,port) {
  const course=plan(game,by.mark.at);
  if(!course || course.water.harm || course.intercept) return null;
  course.by=by;
  course.escape=port;
  course.water.other={label:'Return to route',to:port};
  course.detail=by.label+' · '+course.path.length+' nm · '+by.hint+' · Then resume '+nameAt(game.world,game.ship,port);
  return course;
}
export function callCourse(game,preview) {
  const by=callBy(game,preview);
  return by && visit(game,by,preview.destination);
}
/** The same orders after a change of sail: the port, or the stop on the way. */
export const replot=(game,route)=>route?.by && visit(game,route.by,route.escape) ||
  plan(game,route?.escape??route?.destination);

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

// A flare is only worth promising while the ship can still reach it, by the
// straight line or the way round. Ask again after a mile or a change of sail.
const flares=new WeakMap();
export function chaseOrder(game,chase) {
  const {target,name}=chase,s=game.ship;
  if(!target.rescue) return {text:'Intercept',where:name};
  const key=[target.id,s.miles,s.at.q,s.at.r,s.quiet,s.hull,s.wake].join();
  if(flares.get(s)?.key!==key) {
    const course=plotIntercept(game,target.id);
    const pays=route=>route?.roaming?.id===target.id && route.roaming.rescue>0;
    const order=!course?null:pays(course) || course.water.other && pays(changeCourse(game,course))?
      {text:'Save',where:target.cutter.name}:{text:'Hunt',where:name+' · flare will be out',late:true};
    flares.set(s,{key,order});
  }
  return flares.get(s).order;
}

/** What the Waterline has to show from here, for its button and its camera.
 * The lens picks its own subject, so the button must name that one. */
export function lookout(game,preview) {
  const {world:w,ship:s}=game,watch=seaWatch(w,s);
  if(preview?.water?.hazards[0]?.in!==1 && !watch.chase) return null;
  const subject=watchPoint(w,s,preview,0,watch);
  return subject?.landfall?null:subject;
}

// Four orders fill two rows on a phone. The Waterline always has the last.
const MOST=4;
export function actions(game,preview,travelling,suggest=true) {
  const {ship:s,world:w}=game;
  const list=[];
  const order=(id,text,where='',kind='helm',lead=false)=>({id,kind,text,where,...(lead?{lead}:{}),label:[text,where].filter(Boolean).join(' · ')});
  const add=(...parts)=>list.push(order(...parts));
  const signal=hails(w,s)[0];
  const hail=lead=>{if(signal) add('signals','Hail',signal.name,'signal',lead);};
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
  const {hazards:[hit]=[],other,quiet}=preview?.water??{};
  const stopped=hit?.in===1;
  const menu=fleetOrders(game).filter(o=>!o.disabled);
  // What it mends, as every other repair says. At half hull or less it comes
  // straight after the course, however many orders there are.
  const mend=menu.some(o=>o.id==='kit'),low=mend && s.hull<=maxHull(s)/2;
  const gain=Math.min(10,maxHull(s)-s.hull);
  const kit=()=>{if(mend && !list.some(o=>o.id==='kit')) add('kit','Repair',gain?'+'+gain+' hull':'Mends the damage','kit');};
  if (preview) {
    const {fight}=preview;
    add('go',courseLabel(preview),hit?hit.name+' · '+hit.in+' nm':fight?preview.stopIn+' nm · '+fight.reward:preview.name,'sail-route');
    if(low) kit();
    if(other) add('detour',other.label,other.cost,'detour');
    // Sail lowered saves the ship and the kit: a quiet run is only priced
    // when she lives through it.
    if(quiet) add('rig','Run quiet',quiet.text,'quiet');
    if(preview.foundered) kit();
  }
  // With no course yet, the first button says where to go, or to land where
  // there is still something to do.
  const next=!preview && suggest && !shipTasks(game) && bearing(game);
  const heading=next && !same(next,s.at);
  if(heading) add('bearing','Plot course',nameAt(w,s,next)+' · ~'+hexDistance(s.at,next)+' nm','plot',true);
  if(low) kit();
  // With a course laid, the berth she is lying in is old news, unless
  // the island still has work to do.
  const berth=w.islands.find(p=>same(p.landing.water,s.at));
  const work=berth && (!cleared(s,berth.id) || flagship(berth.id) && regionOf(berth.id)===s.chains);
  const nearby=menu.filter(o=>o.id==='defend' || o.id==='recover' || o.id.startsWith('mark.') || o.id==='land' && (!preview || work));
  // Lying at a stop with something to give, the lit order is the stop. The
  // course that called there is still laid, and lights up again after it.
  const here=preview && availableMarks(w,s).find(m=>same(m.at,s.at) && byName[m.type] && markGain(s,m));
  for (const o of nearby.slice(0,2)) {
    const called=!!here && o.id==='mark.'+here.id;
    const label=o.id==='defend'?'Tender':called || ['land','recover'].includes(o.id) || o.label==='Hunt'?o.hint:'';
    add(o.id,o.label,label,o.id==='land'?'land':'contact',called || o.id==='land' && !preview && !heading);
  }
  hail(!!here && here.id===signal?.id);
  // (On the first voyage Sail itself stops there: helm.js.)
  if (preview?.signal && !signal && !firstVoyage(s) && !stopped)
    add('sail-hail','Sail & hail','A light · '+preview.signal.miles+' nm','sail-hail');
  // The fight's own report sends the captain here for a fitting.
  if (!prizeHeld(s) && seaPrize(s)) add('prizes','Prizes','','prizes');
  const call=!stopped && list.length<MOST-1 && callBy(game,preview);
  if (call) add('call',call.label,call.cost+' · '+call.hint,'call');
  const {chase}=seaWatch(w,s);
  const hunt=chase && !chase.near && !preview?.roaming && list.length<MOST-1 && chaseOrder(game,chase);
  if (hunt) add('intercept',hunt.text,hunt.where,'intercept');
  if (preview?.lookout) {
    const foe=preview.lookout;
    add('lookout','Scout',foe.over?'Outmatched':foe.health+' hull','contact');
  }
  if (!preview?.foundered) kit();
  // Last of all, so it never takes the place of a way out of danger.
  const pilots=list.length<MOST-1 && pilotOrder(w,s);
  if (pilots) add('pilot','Call a pilot',pilots.to,'pilot');
  const view=lookout(game,preview);
  return [...list.slice(0,MOST-1),order('waterline',view?'Watch':'Waterline',view?.name??'','waterline')];
}
