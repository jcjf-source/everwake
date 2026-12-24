import { gearFields, validGear, sourceFor } from './equipment.js';
import { ROLE_CARDS, ROLES_BY_ID } from './roles.js';
import { HULLS } from '../data/hulls.js';
import { SEAS, inText } from '../data/archipelago.js';
import { ALL, INDEX, isPrize, legendary, signatureFor, validBase, ORIGINAL } from './catalogue.js';
import { LEGENDS } from './specialCards.js';
import { APPROACHES } from './crossing.js';

// These deeds are checked against committed passes, never the cards in
// an uncommitted forecast. Rewinding removes that pass from the record.
const feats=[
  ['Earn reef cover on two turns.',passes=>passes.filter(p=>p.cover>0).length>=2],
  ['Hit twice on the same turn.',passes=>passes.some(p=>p.shots.filter(e=>e.dealt>0).length>=2)],
  ['Land a bow hit before firing guns on the same turn.',passes=>passes.some(p=>{
    const bow=p.shots.find(e=>e.dealt && e.cmd.station==='bow');
    return bow && p.shots.some(e=>e.index>bow.index && e.cmd.station==='guns');
  })],
  ['Fire Broadside at 60 Wake or more.',passes=>passes.some(p=>p.shots.some(
    e=>e.id==='guns' && (p.events[e.index-1]?.wake??p.state.wake)>=60))],
  ['Win without letting the vines heal the enemy.',passes=>passes.every(p=>!p.growth)],
  ['Win without paying a toll.',passes=>passes.every(p=>!p.toll)],
];
export const DEEDS=LEGENDS.map(({id},i)=>{
  const course=APPROACHES[i-feats.length],sea=Math.min(i,SEAS.length-1);
  const [goal,done]=feats[i]??['Defeat the Admiral with '+course?.name+'.',(_,s)=>s.approach===course.id];
  return {id,sea,goal,done,...(course?{rival:'admiral'}:{})};
});

// In the standalone voyage the Admiral is the only Mourning Sea rival.
// In the campaign the same waters contain ordinary patrols as well.
export const availableDeed=(deed,state)=>!deed.rival || !state.campaign || state.rival?.kind===deed.rival;

export const MASTERY=[0,1,3];
const venue=c=>c.sea??({ghost:0,salvage:4,thunder:3})[c.id];
export const blankLog=()=>({ships:HULLS.map(()=>0),clears:SEAS.map(()=>0),learned:[],favourites:HULLS.map(()=>null)});

export function known(log,id) {
  const c=INDEX[id];
  if(!c) return false;
  if(c.rarity==='signature') return log.ships[c.hullId]>=MASTERY[c.rank];
  if(isPrize(id) || legendary(id)) return log.learned.includes(id);
  return true;
}

export function requirement(log,id) {
  const special=ROLE_CARDS.get(id);
  if(special) return HULLS[special.owner].name+' · '+ROLES_BY_ID.get(special.role).name+' only.';
  const c=INDEX[id];
  const source=sourceFor(c);
  if(source) return 'Supplied by '+source.name+'. '+source.style;
  if(c.rarity==='signature') {
    const name=HULLS[c.hullId].name;
    return known(log,id)?name+' only':name+' · '+log.ships[c.hullId]+'/'+MASTERY[c.rank]+' victories';
  }
  if(legendary(id)) {
    const {sea,goal}=DEEDS[c.index];
    return SEAS[sea].name+' · '+goal;
  }
  if(isPrize(id)) return 'Win in '+inText(SEAS[venue(c)].name)+' and take this prize.';
  return c.rarity==='ship'?'Supplied by every ship.':'Available in the shipyard.';
}

// Give every table a rare, an uncommon and a third local card. Prefer
// unseen rewards in each group. The same victory always offers the same
// choices, even after inspection or reloading at the harbour.
export function offers(log,sea) {
  const pool=ALL.filter(c=>isPrize(c.id) && venue(c)===sea);
  const turn=log.clears[sea]%pool.length;
  const order=pool.slice(turn).concat(pool.slice(0,turn));
  const remaining=order.sort((a,b)=>Number(known(log,a.id))-Number(known(log,b.id)));
  const take=rarity=>remaining.splice(remaining.findIndex(c=>c.rarity===rarity),1)[0].id;
  return [take('uncommon'),take('rare'),remaining[0].id];
}

export function victory(log,state,passes) {
  if(!state.voyage || state.outcome!=='won' || !passes?.length) return null;
  const {sea,hullId}=state;
  const gifts=DEEDS.filter(d=>d.sea===sea && !known(log,d.id) && availableDeed(d,state) && d.done(passes,state)).map(d=>d.id);
  const signature=ALL.find(c=>c.hullId===hullId && MASTERY[c.rank]===log.ships[hullId]+1);
  if(signature) gifts.push(signature.id);
  return {sea,hullId,gifts,options:offers(log,sea)};
}

export function collectVictory(log,award,choice) {
  if(!award || choice!==null && !award.options.includes(choice)) return null;
  const {hullId,sea,gifts}=award;
  const learned=new Set(log.learned);
  if(choice) learned.add(choice);
  for(const id of gifts) if(legendary(id)) learned.add(id);
  const ships=log.ships.slice(),clears=log.clears.slice();
  ships[hullId]++;
  clears[sea]++;
  return {...log,ships,clears,learned:[...learned]};
}

export function readLog(raw) {
  const log=blankLog();
  try {
    const data=JSON.parse(raw);
    const count=n=>Number.isSafeInteger(n) && n>0 && n<1000000?n:0;
    const earned=Array.isArray(data?.learned)?data.learned:[];
    log.learned=[...new Set(earned.filter(id=>typeof id==='string' && (isPrize(id)||legendary(id))))];
    log.ships=log.ships.map((_,i)=>count(data?.ships?.[i]));
    log.clears=log.clears.map((_,i)=>count(data?.clears?.[i]));
    log.favourites=log.favourites.map((_,i)=>{
      const build=data?.favourites?.[i]??{};
      const {cards,signature=null,legend=null}=build;
      if((!validBase(cards) && !validBase(cards,ORIGINAL.length)) || !validGear(build) ||
         signature!==null && !signatureFor(signature,i) ||
         legend!==null && !legendary(legend)) return null;
      return {cards,signature,legend,...gearFields(build)};
    });
  } catch { /* Discard damaged data without touching campaign saves. */ }
  return log;
}

const KEY='everwake.fourBells.collection.1';
export const exportLog=log=>JSON.stringify({format:KEY,...log},null,2);

// Never drop existing unlocks, add wins twice or overwrite a saved build
// when a collection comes from a different preview or browser.
function merge(current,incoming) {
  const max=(list,other)=>list.map((v,i)=>Math.max(v,other[i]));
  return {
    ships:max(current.ships,incoming.ships),clears:max(current.clears,incoming.clears),
    learned:[...new Set([...current.learned,...incoming.learned])],
    favourites:current.favourites.map((build,i)=>build??incoming.favourites[i]),
  };
}
export function importLog(log,raw) {
  try {
    const data=JSON.parse(raw);
    if(data.format!==KEY || !Array.isArray(data.learned) ||
      !Array.isArray(data.ships) || data.ships.length!==HULLS.length ||
      !Array.isArray(data.clears) || data.clears.length!==SEAS.length) return null;
    return merge(log,readLog(raw));
  } catch {return null;}
}

export function loadLog() {
  try {return readLog(localStorage.getItem(KEY));} catch {return blankLog();}
}
export function saveLog(log) {
  try {
    Object.assign(log,merge(log,loadLog()));
    localStorage.setItem(KEY,JSON.stringify(log));
    return true;
  } catch {return false;}
}
