/** Restoring Lantern Isle. What each building offers next, what it costs
 * and what is short, for the harbour's own page to draw. Building goes
 * through the turn system like any other order (fleet.js). */
import { BUILDINGS, LAMP } from '../data/harbour.js';
import { BUILDING_IDS, lampLit, restored, works } from '../data/harbourLevels.js';
import { OFFICERS, drills, recruited } from '../data/company.js';
import { cleared, mooring } from '../world/seaChart.js';
import { hexDistance } from '../world/hex.js';
import { portName } from '../data/archipelago.js';
import { berthOrder } from './shipyard.js';
import { isInt, isPlain } from './saveValues.js';

const many=(n,one)=>n+' '+one+(n===1?'':'s');
const purse=s=>({silver:s.bank,pearls:s.pearls??0,drills:drills(s)});
const units={silver:n=>n+' silver',pearls:n=>many(n,'pearl'),drills:n=>many(n,'drill')};
const quote=sums=>Object.entries(units).filter(([k])=>sums[k]).map(([k,say])=>say(sums[k])).join(' · ');

// The lamp needs the whole island standing and the Leviathan gone. A later
// tide has seen it sunk once already.
function lampLock(s) {
  const sunk=s.finished || s.season>0;
  if(restored(s)) return sunk?null:'Sink the Leviathan';
  return sunk?'Restore all five buildings':'Restore all five, then sink the Leviathan';
}
function offer(s,id,name,step,locked) {
  const held=purse(s),price={silver:step.silver,pearls:step.pearls??0,drills:step.drills??0};
  const short=Object.fromEntries(Object.keys(price).map(k=>[k,Math.max(0,price[k]-held[k])]));
  return {order:'build.'+id,name,verb:step.verb,text:step.text,price,cost:quote(price),
    short,missing:quote(short),locked,ready:!locked && !quote(short)};
}

/** Every building, in order, and the lamp last:
 *  - `level`, `steps`: how many steps are done, out of how many
 *  - `services`: what the finished steps do now
 *  - `picture`: its file in assets/ui/reach/harbour, without ".webp"
 *  - `next`: null once it is finished, or `{order, verb, text, price, cost,
 *    short, missing, locked, ready}`. `order` is the fleet order to run,
 *    `cost` "300 silver · 30 pearls · 8 drills", `missing` the same for what
 *    is short ('' if nothing), `locked` why it can't be started yet or null. */
export function harbourPlan(s) {
  const plan=BUILDING_IDS.map(id=>{
    const {name,steps}=BUILDINGS[id],level=works(s,id),step=steps[level];
    const locked=step && !s.season && s.chains<step.chains?'Break '+many(step.chains,'chain'):null;
    return {id,name,level,steps:steps.length,services:steps.slice(0,level).map(t=>t.text),
      picture:id+(step?'-ruin':'-whole'),
      next:step?offer(s,id,name,step,locked):null};
  });
  const lit=lampLit(s);
  return [...plan,{id:'lamp',name:LAMP.name,level:Number(lit),steps:1,services:lit?[LAMP.text]:[],
    picture:lit?'lamp-whole':'beacon-whole',
    next:lit?null:offer(s,'lamp',LAMP.name,LAMP,lampLock(s))}];
}
/** The cheapest repair the captain could pay for now, or null. For the line
 * at another dock that says it is worth sailing home. */
export const readyRepair=s=>harbourPlan(s).map(b=>b.next).filter(n=>n?.ready)
  .sort((a,b)=>a.price.silver-b.price.silver)[0]??null;

// Only at home. The lamp is not offered before the rest is standing.
export function harbourOrders(s) {
  if(s.shore!=='harbour') return [];
  return harbourPlan(s).filter(b=>b.next && (b.id!=='lamp' || restored(s))).map(({id,name,next})=>
    berthOrder(next.order,id==='lamp'?next.verb:name+' · '+next.verb,next.locked??next.cost,!next.ready));
}
export function build(s,id) {
  const h=s.harbour??={};
  const step=id==='lamp'?LAMP:BUILDINGS[id].steps[works(s,id)];
  s.bank-=step.silver;
  if(step.pearls) s.pearls-=step.pearls;
  if(id==='lamp') h.lamp=true;
  else h[id]=works(s,id)+1;
  s.note=step.verb+' · Done. '+step.text;
}

/** Why the workshop's bench is shut at sea, or null when it is open. The
 * first step packs one change of deck for each voyage. A dock needs none. */
export function benchShut(s) {
  if(!works(s,'forge')) return 'Clear the bench in the workshop on Lantern Isle first.';
  if(s.shore || s.dive || s.battle) return 'Only at sea, with no enemy alongside.';
  return works(s,'forge')<2 && s.harbour.bench===s.trip?'You have changed your deck once this voyage.':null;
}
/** Why no pilot will come out, or null. They won't row into a squall, to a
 * hunted ship or for a tender, so a loud hold still has to be sailed home. */
export function pilotShut(s) {
  if(!works(s,'chart')) return 'Mend the dome of the chart room on Lantern Isle first.';
  if(s.shore || s.dive || s.battle) return 'Only at sea, with no enemy alongside.';
  if(s.convoy) return 'Pilots will not leave the tender behind.';
  if(s.wake>=70) return 'Pilots stay in at 70 Wake or more.';
  if(s.storm) return 'Pilots stay in during a squall.';
  return works(s,'chart')<2 && s.harbour.pilot===s.trip?'You have called a pilot once this voyage.':null;
}
/** The docks a pilot would take the ship to now, nearest first. */
export function pilotDocks(w,s) {
  if(pilotShut(s)) return [];
  const away=id=>hexDistance(s.at,mooring(w,id));
  const docks=s.visits.filter(id=>cleared(s,id)).sort((a,b)=>away(a)-away(b));
  // Already lying off it: the captain can simply go ashore.
  return (works(s,'chart')<2?docks.slice(0,1):docks).filter(away);
}
export const pilotCalls=(w,s)=>pilotDocks(w,s).map(id=>
  berthOrder('pilot.'+id,portName(id),hexDistance(s.at,mooring(w,id))+' nm · Cargo kept'));

/** What the island does for the captain at this moment, one row for each
 * service a finished step has given: `{id, text, open, why}`. */
export function harbourServices(s) {
  const why={forge:benchShut,chart:pilotShut};
  return harbourPlan(s).filter(b=>b.level).map(({id,name,services})=>{
    const shut=why[id]?.(s)??null;
    return {id,name,text:services.at(-1),open:!shut,why:shut};
  });
}

// What goes with the fleet into the next tide. The voyage count starts
// again, so a bench or a pilot already used must not outlive it.
export function harbourCarry(s) {
  const {bench,pilot,...built}=s.harbour??{};
  return {...(s.harbour?{harbour:built}:{}),...(s.shoreMate?{shoreMate:s.shoreMate}:{})};
}

export function harbourFits(s) {
  const h=s.harbour;
  if(h===undefined) return s.shoreMate===undefined;
  if(!isPlain(h)) return false;
  const known={...Object.fromEntries(BUILDING_IDS.map(id=>[id,n=>isInt(n,1,2) &&
      (s.season>0 || s.chains>=BUILDINGS[id].steps[n-1].chains)])),
    lamp:on=>on===true && restored(s) && !lampLock(s),
    bench:trip=>isInt(trip,1,s.trip) && works(s,'forge')>0,
    pilot:trip=>isInt(trip,1,s.trip) && works(s,'chart')>0};
  if(!Object.entries(h).every(([key,value])=>Object.hasOwn(known,key) && known[key](value))) return false;
  return s.shoreMate===undefined || works(s,'refuge')===2 && typeof s.shoreMate==='string' &&
    Object.hasOwn(OFFICERS,s.shoreMate) && recruited(s,s.shoreMate);
}
