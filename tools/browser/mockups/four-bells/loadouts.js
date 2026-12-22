import { INDEX, legendary, regular, isPrize, signatureFor, validBase } from './catalogue.js';
import { SIGNATURES } from './specialCards.js';
import { STARTER, SIZE, kind } from './deck.js';
import { known } from './rewards.js';

export const CORE=STARTER.length;
export const PRESETS=[
  {name:'Original',text:'The familiar twelve. Two Broadsides and a balanced crew.',cards:STARTER.map(kind)},
  {name:'Silent hunt',text:'Lose Wake, turn and fire through the bow.',
    cards:['fog','lee','needle','pump','brace','weather','grapnel','dart','needle','charge','relief','mend']},
  {name:'Gun line',text:'Repair the guns, turn a side to the target and spend Wake.',
    cards:['pump','port','guns','flare','boiler','star','guns','bucket','snap','felt','relief','charge']},
  {name:'Oak & iron',text:'Fix the ship before firing. Carry guard between turns.',
    cards:['tar','lee','thorn','timbers','guns','grapnel','planks','lastLight','mend','thorn','port','firstLight']},
  {id:'chain',name:'Chain fire',text:'Land small hits, then finish with a heavy volley.',
    cards:['pump','dart','scatter','splinter','relief','port','barb','star','choir','salvors','barb','screen']},
  {name:'Night watch',text:'Bank assistance and damage for a fourth-bell strike.',
    cards:['quench','shadows','lastLight','requiem','firstLight','relief','watchGun','mend','port','toll','bosun','tuning']},
];

// A direct link to a reproducible deckbuilding lesson. This is an
// ordinary trial, so the player can change cards or start a new duel.
export function chainTrial() {
  const build=PRESETS.find(p=>p.id==='chain');
  return pickHull({sea:0,approach:'full',voyage:false,cards:copies(build.cards)},1);
}

export function copies(ids) {
  const counts=new Map();
  return ids.map(id=>{
    const n=(counts.get(id)??0)+1;
    counts.set(id,n);
    return n===1?id:id+':'+n;
  });
}

export function validPack(cards,extra) {
  if(!Array.isArray(cards) || cards.length<CORE || cards.length>CORE+extra ||
     cards.some(k=>typeof k!=='string')) return false;
  const ids=cards.map(kind);
  return validBase(ids.slice(0,CORE)) &&
    copies(ids).every((key,i)=>key===cards[i] && (i<CORE || isPrize(ids[i])));
}
export const baseCards=s=>(s.cards??STARTER).slice(0,CORE).map(kind);
export const trophies=s=>(s.cards??STARTER).slice(CORE).map(kind);
export const ordinary=cards=>cards.filter(k=>regular(kind(k)));
export const sizeOf=s=>(s.cards??STARTER).length+Number(!!s.signature)+Number(!!s.legend);

export function pickHull(s,hullId) {
  const signature=signatureFor(s.signature,hullId)?s.signature:
    s.signature===null?null:SIGNATURES[hullId][0].id;
  return {...s,hullId,signature};
}

export function canUse(s,log,id) {
  if(!Object.hasOwn(INDEX,id)) return false;
  const c=INDEX[id];
  if(c.rarity==='ship' || c.rarity==='signature' && s.hullId!==c.hullId) return false;
  return !s.voyage || known(log,id);
}

export function setBase(s,log,ids) {
  if(ids.length!==CORE || ids.some(id=>!canUse(s,log,id) || !regular(id))) return null;
  const cards=copies([...ids,...trophies(s)]);
  if(!validPack(cards,s.voyage?s.sea:0)) return null;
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
export const favourite=s=>({cards:baseCards(s),signature:s.signature??null,legend:s.legend??null});
export function missingFor(s,log,build) {
  const ids=[...build.cards,build.signature,build.legend].filter(Boolean);
  return [...new Set(ids.filter(id=>!canUse(s,log,id)))];
}
export function useBuild(s,log,build) {
  if(missingFor(s,log,build).length) return null;
  const next=setBase(s,log,build.cards);
  if(!next || build.signature===undefined) return next;
  return {...next,signature:build.signature,legend:build.legend};
}

// The voyage owns the normal deck. A signature and a legend travel in
// separate slots. They cannot multiply on a retry or a change of hull.
// Rewards are dealt first. The trial also guarantees the chosen legend.
export function pack(s) {
  if(!s.signature && !s.legend && s.opening!==undefined) return s;
  const core=s.cards??STARTER;
  const extra=[s.signature,s.legend].filter(Boolean);
  const cards=[...core,...extra];
  const open=[...(s.opening??[])];
  if(s.signature) open.push(s.signature);
  if(s.legend && !s.voyage) open.push(s.legend);
  if(s.opening===undefined) open.push(...core.slice(0,SIZE));
  return {...s,cards,opening:open.slice(0,SIZE)};
}
