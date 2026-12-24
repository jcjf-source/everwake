import { HULLS, hullOf } from '../data/shipyard.js';
import { SEAS } from '../data/archipelago.js';
import { isInt, isPlain } from '../systems/saveValues.js';
import { equipment, WEAPONS, FITTINGS } from './equipment.js';
import { isPrize, legendary, signatureFor, validBase } from './catalogue.js';
import { tuneFits } from './tuning.js';
import { ROLES_BY_ID, POSTS } from './roles.js';
import { roleCost, roleFits, roleProgress } from './progression.js';
import { gearFound, LOST_GEAR } from './salvage.js';
import { REFITS } from './cards.js';
import { orderRefit } from './orderCards.js';
import { CAPTAIN, copies, pickHull } from './loadouts.js';
import { known } from './rewards.js';
import { kind } from './deck.js';

// A hull includes its own two mounts. A salvaged, bought or improved mount
// belongs to the fleet. The captain's six orders and sockets stay in the berth.
export const MOUNTS=[...WEAPONS,...FITTINGS];
export const QUALITY=['Common','Fine','Rare'];
export const RELICS=[
  {id:'eye',name:'Keeper’s eye',icon:'seal',effect:'Start each duel with 5 guard and a crew assist.'},
  {id:'mantle',name:'Timber mantle',icon:'brace',effect:'Gain 3 guard with the first helm card each round.'},
  {id:'choir',name:'Choir shell',icon:'wave',effect:'Silence the first powder shot of each round.'},
  {id:'kiln',name:'Heart of the kiln',icon:'barrel',effect:'At 60+ Wake, each hit deals 5 extra damage.'},
  {id:'root',name:'Maw root',icon:'repair',effect:'Repair 3 hull after each round in which you land a hit.'},
  {id:'flag',name:'Admiral’s pennant',icon:'sail',effect:'One extra sailor every round.'},
].map((item,sea)=>({...item,sea}));
export const MODS=[...REFITS.map((item,i)=>({...orderRefit(item),price:[22,16,15,18][i]})),...RELICS,...LOST_GEAR];
export const sockets=(s,id=s.hullId)=>Math.min(4,Math.floor(hullOf(s,id).slots/2));
export const makeBook=()=>({
  levels:{}, mods:[], builds:HULLS.map(()=>null), learned:[], clears:SEAS.map(()=>0), bonus:null,
});
export function shipBook(s) {
  return {ships:s.hullWins??HULLS.map(()=>0),clears:s.bells.clears,learned:s.bells.learned,favourites:s.bells.builds};
}
export function fittedDeck(s,hullId=s.hullId) {
  const stock=s.bells.builds[hullId];
  if(stock) return stock;
  const [hull]=equipment({hullId});
  return {weapon:hull.weapon,fitting:hull.fitting,cards:CAPTAIN.map(kind),lead:'ship',mods:[],
    signature:pickHull({},hullId).signature,legend:null};
}
export const grade=(s,id,hullId=s.hullId)=>s.bells.levels[id]??(
  equipment({hullId}).slice(1).some(part=>part.id===id)?0:-1);
// A chart and wreck collected before this version already count. Record
// them permanently before the next tide resets the discovery lists.
export const modOwned=(s,item)=>s.bells.mods.includes(item.id) || !!item.wreck && gearFound(s,item);
export const workshopPrice=(s,id)=>{
  const level=grade(s,id);
  return level<0?(WEAPONS.some(w=>w.id===id)?12:8):level===0?18:level===1?48:null;
};
export function stockOrder(s,id) {
  const item=MOUNTS.find(m=>m.id===id);
  const mod=MODS.find(m=>m.id===id);
  if(item) {
    const step=grade(s,id)+1;
    if(step>2) return null;
    const price=workshopPrice(s,id);
    // The first chain opens the best quality. A free find obeys this too.
    return {id,name:item.name,step,price,locked:step===2 && !s.chains && !s.season};
  }
  if(mod?.price && !modOwned(s,mod)) return {id,name:mod.name,price:mod.price};
  return null;
}
export function buy(s,item) {
  s.bank-=item.price;
  if(item.step==null) s.bells.mods.push(item.id);
  else s.bells.levels[item.id]=item.step;
  s.note=item.name+' · '+item.price+' silver spent. '+(item.step?'Both cards improved.':'Available across the fleet.');
}
export function validBuild(s,build,hullId=s.hullId,buying=false) {
  if(!isPlain(build) || !tuneFits(s,build.tuned,hullId) || !roleFits(s,build,hullId,buying) ||
    !validBase(build.cards) || !['ship','orders'].includes(build.lead)) return false;
  for(const [type,items] of [['weapon',WEAPONS],['fitting',FITTINGS]]) {
    const id=build[type];
    if(!items.some(item=>item.id===id) || grade(s,id,hullId)<0) return false;
  }
  const book=shipBook(s);
  if(!build.cards.every(id=>known(book,id)) ||
     build.signature!==null && (!signatureFor(build.signature,hullId) || !known(book,build.signature)) ||
     build.legend!==null && (!legendary(build.legend) || !known(book,build.legend))) return false;
  return Array.isArray(build.mods) && build.mods.length<=sockets(s,hullId) &&
    new Set(build.mods).size===build.mods.length && build.mods.every(id=>MODS.some(m=>m.id===id && modOwned(s,m)));
}
// Only saving a quoted draft buys a role. Reject a stale price (including
// a second submit), a second hull's role, or an unearned alternate post.
export function canSetDeck(s,build) {
  if(!validBuild(s,build,s.hullId,true)) return false;
  const cost=roleCost(s,build);
  return (build.price??0)===cost && s.bank>=cost;
}
export function setDeck(s,build) {
  const {cards,weapon,fitting,lead,signature,legend,mods,tuned,role,post}=build;
  const cost=roleCost(s,build);
  if(cost) {
    s.bank-=cost;
    (s.bells.roles??=[]).push(role);
  }
  s.bells.builds[s.hullId]={weapon,fitting,lead,signature,legend,cards:cards.slice(),mods:mods.slice(),
    ...(tuned?{tuned}:{}),...(role?{role,post}:{})};
  const active=equipment({hullId:s.hullId})[0].cards.find(card=>card.id===tuned);
  s.note=HULLS[s.hullId].name+' ready. '+(active?active.name+' tuned. ':'')+
    (role?ROLES_BY_ID.get(role).name+' · '+POSTS[post].name+' posted. ':'')+
    (cost?cost+' silver spent. ':'')+'Six orders and '+mods.length+'/'+sockets(s)+' treasures fitted.';
}
export function rigOf(build) {
  return Object.fromEntries(REFITS.map(r=>[r.id,build.mods.includes(r.id)]));
}
export function setupFor(s,sea,seed,build=fittedDeck(s)) {
  const {weapon,fitting,lead,signature,legend}=build;
  const ids=build.cards.slice();
  if(s.bells.bonus) ids.push(s.bells.bonus);
  const cards=copies(ids);
  return {hullId:s.hullId,sea,approach:s.storm?'storm':s.quiet?'quiet':'full',seed,
    voyage:true,campaign:true,cardOrders:true,weapon,fitting,lead,signature,legend,cards,
    ...(build.tuned?{tuned:build.tuned}:{}),
    ...(build.role?{role:build.role,post:build.post}:{}),
    ...(s.bells.bonus?{opening:[cards.at(-1)]}:{})};
}

export function bookFits(s) {
  const b=s.bells;
  if(b===undefined) return true;
  const list=(arr,limit,ok)=>Array.isArray(arr) && arr.length<=limit &&
    new Set(arr).size===arr.length && arr.every(id=>typeof id==='string' && ok(id));
  if(!isPlain(b) || !isPlain(b.levels) || !Object.entries(b.levels).every(([id,n])=>
    MOUNTS.some(m=>m.id===id) && isInt(n,0,s.chains || s.season?2:1))) return false;
  if(!list(b.mods,MODS.length,id=>MODS.some(m=>m.id===id &&
    (m.price || s.season || (m.wreck?gearFound(s,m):m.sea<s.chains))))) return false;
  if(b.roles!==undefined && !list(b.roles,ROLES_BY_ID.size,id=>ROLES_BY_ID.has(id) &&
    roleProgress(s,ROLES_BY_ID.get(id)).available)) return false;
  if(!list(b.learned,64,id=>legendary(id) || isPrize(id)) ||
     b.bonus!==null && (!b.learned.includes(b.bonus) || !isPrize(b.bonus))) return false;
  if(!Array.isArray(b.clears) || b.clears.length!==SEAS.length ||
    !b.clears.every((n,i)=>isInt(n,0,s.kills) && (!n || s.season || i<=s.chains)) ||
    b.clears.reduce((sum,n)=>sum+n,0)>s.kills) return false;
  return Array.isArray(b.builds) && b.builds.length===HULLS.length &&
    b.builds.every((build,id)=>build===null || s.fleet.includes(id) && validBuild(s,build,id));
}
