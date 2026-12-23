import { HULLS, tierOf } from '../data/hulls.js';
import { INDEX, legendary, regular, isPrize, signatureFor, validBase, ORDER_SLOTS } from './catalogue.js';
import { SIGNATURES } from './specialCards.js';
import { SIZE, kind } from './deck.js';
import { known } from './rewards.js';
import { equipment, validGear, gearFields, sourceFor } from './equipment.js';

export const CORE=ORDER_SLOTS;
export const CAPTAIN=['port','pump','guns','charge','brace','guns:2'];
export const PRESETS=[
  {name:'Standard',text:'Ship’s own gear and six general orders. Two Broadsides.',cards:CAPTAIN.map(kind)},
  {name:'Silent hunt',text:'Shed Wake and fire quiet bow shots.',weapon:'ballista',fitting:'winches',
    cards:['fog','lee','needle','pump','brace','thorn']},
  {name:'Gun line',text:'Open with a cheap shot and bring up the long guns.',weapon:'cannon',fitting:'locker',lead:'orders',
    cards:['flare','pump','port','guns','guns','relief']},
  {name:'Oak & iron',text:'Repair before firing. Carry guard between turns.',weapon:'ballista',fitting:'locker',
    cards:['tar','lee','thorn','timbers','guns','firstLight']},
  {id:'chain',name:'Chain fire',text:'Land small hits, then finish with a heavy volley.',weapon:'swivels',fitting:'sails',lead:'orders',
    cards:['pump','dart','scatter','splinter','relief','barb']},
  {name:'Night watch',text:'Bank assistance and damage for a fourth-bell strike.',weapon:'cannon',fitting:'winches',lead:'orders',
    cards:['quench','shadows','lastLight','requiem','watchGun','bosun']},
];

export function chainTrial() {
  const s=pickHull({sea:0,approach:'full',voyage:false},1);
  return useBuild(s,null,PRESETS.find(p=>p.id==='chain'));
}

export function copies(ids) {
  const counts=new Map();
  return ids.map(id=>{
    const n=(counts.get(id)??0)+1;
    counts.set(id,n);
    return n===1?id:id+':'+n;
  });
}

export function validPack(cards,extra,slots=CORE) {
  if(!Array.isArray(cards) || cards.length<slots || cards.length>slots+extra ||
     cards.some(k=>typeof k!=='string')) return false;
  const ids=cards.map(kind);
  return validBase(ids.slice(0,slots),slots) &&
    copies(ids).every((key,i)=>key===cards[i] && (i<slots || isPrize(ids[i])));
}
export const baseCards=s=>(s.cards??CAPTAIN).slice(0,CORE).map(kind);
export const trophies=s=>(s.cards??CAPTAIN).slice(CORE).map(kind);
export const ordinary=cards=>cards.filter(k=>regular(kind(k)));
export const kitCards=s=>equipment(s).flatMap(part=>part.cards.map(c=>c.id));
export const sizeOf=s=>(s.cards??CAPTAIN).length+kitCards(s).length+Number(!!s.signature)+Number(!!s.legend);

export const eligibleHulls=s=>HULLS.filter(h=>!s.voyage || tierOf(h.id).chains<=s.sea);
export function cycleHull(s,step) {
  const berths=eligibleHulls(s);
  const i=berths.findIndex(h=>h.id===s.hullId);
  return pickHull(s,berths[(i+step+berths.length)%berths.length].id);
}

export function pickHull(s,hullId) {
  const signature=signatureFor(s.signature,hullId)?s.signature:
    s.signature===null?null:SIGNATURES[hullId][0].id;
  return {...s,hullId,signature};
}

export function canUse(s,log,id) {
  if(!Object.hasOwn(INDEX,id)) return false;
  const c=INDEX[id];
  if(sourceFor(c) || c.rarity==='ship' || c.rarity==='signature' && s.hullId!==c.hullId) return false;
  return !s.voyage || known(log,id);
}

export function setBase(s,log,ids) {
  if(!validBase(ids) || ids.some(id=>!canUse(s,log,id))) return null;
  const cards=copies([...ids,...trophies(s)]);
  if(!validPack(cards,s.campaign?1:s.voyage?s.sea:0)) return null;
  const next={...s,cards};
  if(s.opening?.length) next.opening=[cards.at(-1)];
  return next;
}

export function equip(s,log,id,slot) {
  if(!canUse(s,log,id)) return null;
  const special=legendary(id)?'legend':signatureFor(id,s.hullId)?'signature':null;
  if(special) return {...s,[special]:s[special]===id?null:id};
  if(!Number.isInteger(slot) || slot<0 || slot>=CORE) return null;
  const ids=baseCards(s);
  ids[slot]=id;
  return setBase(s,log,ids);
}

// A favourite records only the player's choices. Earned extra copies,
// the next hand, approach and refits belong to the current voyage.
export function favourite(s) {
  const gear=gearFields(s);
  if(!gear.weapon) delete gear.weapon;
  if(!gear.fitting) delete gear.fitting;
  if(gear.lead==='ship') delete gear.lead;
  return {cards:baseCards(s),signature:s.signature??null,legend:s.legend??null,...gear};
}

// Both halves of an old twelve-card favourite remain available.
export function savedOrders(saved) {
  if(!saved) return [];
  if(saved.cards.length===CORE) return [{...saved,name:'Saved deck'}];
  return [0,1].map(i=>({...saved,cards:saved.cards.slice(i*CORE,(i+1)*CORE),
    name:'Saved deck '+(i+1),lead:'orders'}));
}
export function missingFor(s,log,build) {
  const ids=[...build.cards,build.signature,build.legend].filter(Boolean);
  return [...new Set(ids.filter(id=>!canUse(s,log,id)))];
}
export function useBuild(s,log,build) {
  if(!build || !validBase(build.cards) || !validGear(build) ||
    (build.signature!=null && !signatureFor(build.signature,s.hullId)) ||
    (build.legend!=null && !legendary(build.legend)) || missingFor(s,log,build).length) return null;
  const next=setBase(s,log,build.cards);
  if(!next) return null;
  const parts={weapon:build.weapon??null,fitting:build.fitting??null,lead:build.lead??'ship'};
  const special=build.signature===undefined?{}:{signature:build.signature,legend:build.legend};
  return {...next,...parts,...special};
}

// Rebuild equipment for every deployment. No loaned card travels in
// the player's orders, crosses to another hull or becomes a prize.
export function pack(s) {
  const core=s.cards??CAPTAIN;
  if(!validGear(s) || !validPack(core,s.campaign?1:s.voyage?s.sea:0)) throw Error('Incompatible ship cards');
  const parts=equipment(s);
  const bound=parts.flatMap(part=>part.cards.map(c=>c.id));
  const cards=[...bound,...core,...[s.signature,s.legend].filter(Boolean)];
  const open=[...(s.opening??[])];
  if(s.signature) open.push(s.signature);
  if(s.legend && !s.voyage) open.push(s.legend);
  // Ship first keeps the weapon and fitting. The other hull card
  // follows them when the opening has room, ahead of captain orders.
  const leaders=parts.map(part=>part.cards[0].id);
  if(s.campaign && s.tuned && parts[0].cards.some(c=>c.id===s.tuned)) {
    leaders[0]=s.tuned;
    const second=parts[0].cards.find(c=>c.id!==s.tuned).id;
    if(s.role) leaders.splice(1,0,second);
    else leaders.push(second);
  }
  let orders=core.slice(0,CORE);
  // The stock Skiff opens with a boost and needs a full block. The
  // Cutter already guards and needs a way to boost its guns. Give every
  // stock hull the missing option without moving a captain's chosen lead.
  if(s.cardOrders===true && s.lead!=='orders' && CAPTAIN.every((key,i)=>orders[i]===key)) {
    const boost=INDEX[leaders[0]].bonus;
    const first=boost?'brace':'charge';
    orders=[first,...orders.filter(id=>id!==first)];
  }
  const lead=s.lead==='orders'?orders:[...leaders,...orders];
  // A fresh shuffle keeps just the special cards. On later legs a prize
  // leads the hand, followed by one lead card and a shuffled draw.
  if(s.opening===undefined) open.push(...lead);
  else if(s.opening.length===1 && isPrize(kind(s.opening[0]))) open.push(...lead.slice(0,s.role && s.lead!=='orders'?2:1));
  return {...s,cards,opening:open.slice(0,SIZE)};
}
