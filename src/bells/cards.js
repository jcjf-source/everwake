import { ABOARD, addDesigns } from './catalogue.js';
import { HULLS } from '../data/hulls.js';
import { CINDER, HEAT } from '../data/seaRules.js';
import { storm } from './crossing.js';
import { kind } from './deck.js';
import { canBoard, PARTIES, PARTY_IDS } from './boarding.js';
import { staff } from './roles.js';
import { prepareOrderCards } from './orderCards.js';

export const CREW='ABCD';
export const BELLS=['I','II','III','IV'];
export const STATIONS={helm:'Helm',guns:'Guns',bow:'Bow'};
export const FAULT={helm:'Jammed',guns:'Flooded',bow:'Snared'};
export const REFITS=[
  {id:'drill',name:'Veteran gunners',icon:'cannon',short:'Guns +3 · 1 crew',effect:'Broadside costs 1 crew and deals 12 damage instead of 9.'},
  {id:'winch',name:'Harpoon winch',icon:'harpoon',short:'Iron +3 · +50 m',effect:'Harpoon deals 8 instead of 5. Reach increases from 252 to 302 m.'},
  {id:'pumps',name:'Chain pumps',icon:'pump',short:'Repairs +3 hull',effect:'Each repair restores 3 extra hull. Emergency repairs still use a bell.'},
  {id:'tiller',name:'Braced rigging',icon:'sail',short:'Tacks +3 guard',effect:'Tack left and Tack right each block 3 damage as you turn.'},
];
export function fittings(upgraded=false) {
  return Object.fromEntries(REFITS.map(({id})=>[id,upgraded]));
}

const job=(name,suit,icon,effect,text,properties)=>({name,suit,icon,effect,text,cost:1,...properties});
const turn=(name,bend,properties={})=>{
  const left=bend<0;
  const move=(Math.abs(bend)===90?'Turn sharply ':'Turn ')+(left?'left':'right');
  const extra=properties.bonus?' +'+properties.bonus+' to your next hit this turn.':
    properties.guard?' Block '+properties.guard+' damage.':properties.noise?' Shed '+(-properties.noise)+' Wake.':'';
  const short=properties.bonus?'Turn · +'+properties.bonus+' hit':properties.guard?'Turn · '+properties.guard+' guard':move;
  return job(name,'Sail',left?'left':'right',short,move+'.'+extra,{bend,station:'helm',...properties});
};

// These cards are supplied by the ship, independently of the draw pile.
// Each has a single copy per pass. Patch wakes up when a station is damaged.
export const SHIP=ABOARD.slice(0,3);
export function shipCards(state) {
  const cards=state.faults.length || state.sea===CINDER && !storm(state)?[...SHIP,'patch']:SHIP;
  return canBoard(state)?[...cards,...PARTY_IDS]:cards;
}
export const aboard=id=>({ship:id,id});
export const played=(order,id)=>order.slots.findIndex(item=>item?.ship===id);

// Planning tries many bell arrangements against the same kit. Build
// one immutable set per relevant combination, independent of the hand.
const kits=()=>({cache:new Map(),perShip:new WeakMap()});
const sailingKits=kits(),orderKits=kits();
export function commands(rig,state={}) {
  const {cache,perShip}=state.cardOrders===true?orderKits:sailingKits;
  const key=[state.hullId,state.sea===CINDER,storm(state),canBoard(state),...REFITS.map(r=>!!rig[r.id])].join('/');
  // A fitted ship's stats stay fixed from first contact until settlement.
  if(state.fit) {
    const held=perShip.get(state.fit);
    if(held?.key===key) return held.kit;
  } else if(cache.has(key)) return cache.get(key);
  const kit=prepare(rig,state);
  for(const card of Object.values(kit)) Object.freeze(card);
  Object.freeze(kit);
  if(state.fit) perShip.set(state.fit,{key,kit});
  else cache.set(key,kit);
  return kit;
}

function prepare(rig,state) {
  const hull=HULLS[state.hullId];
  const heat=state.sea===CINDER?HEAT:0;
  const fit=state.fit;
  const restore=(rig.pumps?3:0)+(fit?.pump??0);
  const shot=(rig.drill?12:9)+3*(hull?.salvo??0)+heat+2*(fit?.guns??0);
  const bolt=(rig.winch?8:5)+(hull?.bolt??0)+(fit?.bow??0);
  const guard=rig.tiller?3:0;
  const block=10+(fit?.brace??0);
  const snap=5+Number(!!fit?.gear.salt)*5;
  const kit={
    left:turn('Tack left',-90,{guard}),right:turn('Tack right',90,{guard}),
    guns:job('Broadside','Guns','cannon',shot+' damage','Fire to either side for '+shot+' damage.'+(heat && !storm(state)?' Floods guns.':''),
      {cost:rig.drill?1:2,power:shot,range:322,half:31,station:'guns',noise:27}),
    snap:job('Chain shot','Guns','chain',snap+' hit · 3 guard','Deal '+snap+' from the side. Block 3 damage.',
      {power:snap,range:286,half:42,station:'guns',noise:11,guard:3}),
    iron:job('Harpoon','Bow','harpoon',bolt+' hit · −9 Wake','Fire ahead for '+bolt+'. Shed 9 Wake.',
      {power:bolt,range:rig.winch?302:252,half:51,station:'bow',noise:-9}),
    charge:job('Double charge','Powder','barrel','+4 next hit','Add 4 damage to your next hit this turn.',{bonus:4}),
    brace:job('Brace','Guard','brace',block+' guard','Block '+block+' damage this turn.',{guard:block}),
    screen:job('Take cover','Guard','brace','6 guard','Block 6 damage. Shed 12 Wake.',{guard:6,noise:-12}),
    pump:job('Pump out','Repair','pump','Fix one · +'+(2+restore)+' hull','Fix one station. Restore '+(2+restore)+' hull.',{heal:2+restore,fix:1}),
    mend:job('Mend hull','Repair','repair','Fix one · +'+(4+restore)+' hull','Restore '+(4+restore)+' hull. Fix one station.',{heal:4+restore,fix:1}),
    patch:job('Patch','Repair','repair','Fix one','Fix one station.'+(restore?' Restore '+restore+' hull.':''),{heal:restore,fix:1}),
    port:turn('Hook left',-54,{bonus:3}),star:turn('Hook right',54,{bonus:3}),
    slip:job('Reef sails','Sail','sail','Slow · −15 Wake','Slow down for the rest of this turn. Shed 15 Wake.',{extra:-18,station:'helm',noise:-15}),
    run:job('Full sail','Sail','sail','Fast · 2 guard per bell','Sail faster. Block 2 per bell from now on.',{extra:14,shield:2,station:'helm'}),
    ghost:turn('Ghost tack',-42,{noise:-18,cost:0,prize:true}),
    salvage:job('Dry dock','Repair','repair','Fix all · +'+(6+restore)+' hull','Repair all stations and restore '+(6+restore)+' hull.',{heal:6+restore,fix:3,prize:true}),
    thunder:job('Storm volley','Guns','cannon','16 damage','Fire to either side for 16 damage.',{power:16,range:354,half:37,station:'guns',noise:32,prize:true}),
  };
  addDesigns(kit,hull,restore,fit);
  if(canBoard(state)) for(const card of PARTIES) kit[card.id]={...card};
  const orders=state.cardOrders===true;
  if (hull) {
    if(hull.turn) {
      if(!orders) kit.left.cost=0;
      kit.right.cost=0;
    }
    if(!orders && hull.precision) kit.iron.text+=' Stern hit +'+hull.precision+'.';
    if(!orders && hull.drain) kit.iron.text+=' Hits shed '+hull.drain+' more Wake.';
    if(heat && !storm(state)) kit.guns.effect=shot+' hit · Flood guns';
    for(const c of Object.values(kit)) {
      if(hull.shift && c.school==='helm' && c.rarity!=='ship') c.cost=0;
      if(c.noise>0) c.noise=Math.max(3,c.noise+(storm(state)?6:0)-(hull.hush??0)-(fit?.quiet??0));
    }
  }
  if(orders) prepareOrderCards(kit,hull,fit,heat && !storm(state));
  if(hull && fit?.post) for(const card of Object.values(kit)) staff(card,fit.post,orders);
  return kit;
}

export const blank=()=>[null,null,null,null];
export const initial=()=>({slots:blank(),keep:null});
export const pick=key=>({card:key,id:kind(key)});
export function put(o,index,item) {
  const slots=o.slots.slice();
  slots[index]=item;
  return {...o,slots,keep:item?.card===o.keep?null:o.keep};
}
export function swap(o,a,b) {
  const slots=o.slots.slice();
  [slots[a],slots[b]]=[slots[b],slots[a]];
  return {...o,slots};
}
// The player can be inspecting an occupied bell. A click then plays on
// the next open bell, wrapping around. Only a deliberate drop replaces.
export function nextOpen(order,focus) {
  for(let step=0;step<BELLS.length;step++) {
    const i=(focus+step)%BELLS.length;
    if(!order.slots[i]) return i;
  }
  return -1;
}
export function place(order,index,item) {
  const next=put(order,index,item);
  const empty=nextOpen(next,index);
  return {order:next,index,focus:empty<0?index:empty};
}
