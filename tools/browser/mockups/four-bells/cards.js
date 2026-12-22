import { kind } from './deck.js';

export const CREW='ABCD';
export const BELLS=['I','II','III','IV'];
export const STATIONS={helm:'Helm',guns:'Guns',bow:'Bow'};
export const FAULT={helm:'Jammed',guns:'Flooded',bow:'Snared'};
export const REFITS=[
  {id:'drill',name:'Veteran gunners',icon:'cannon',effect:'Broadside costs 1 crew and deals 12 damage instead of 9.'},
  {id:'winch',name:'Barbed iron',icon:'harpoon',effect:'Harpoon deals 10 instead of 7. Reach increases from 252 to 302 m.'},
  {id:'pumps',name:'Chain pumps',icon:'pump',effect:'Each repair restores 3 extra hull. Emergency repairs still use a bell.'},
  {id:'tiller',name:'Long tiller',icon:'wheel',effect:'Steer up to 65° either way instead of 42°. Turn cards still add their full bend.'},
];
export function fittings(upgraded=false) {
  return Object.fromEntries(REFITS.map(({id})=>[id,upgraded]));
}

const job=(name,suit,icon,effect,text,properties)=>({name,suit,icon,effect,text,cost:1,...properties});
const turn=(name,bend,bonus={})=>{
  const dir=bend<0?'port':'starboard';
  const move=(Math.abs(bend)<30?'Veer ':'Turn ')+(dir==='port'?'left':'right');
  return job(name,'Sail',bend<0?'left':'right',move,move+' at this bell.'+(bonus.noise?' Shed '+(-bonus.noise)+' Wake.':''),
    {bend,station:'helm',...bonus});
};

export function commands(rig) {
  const restore=rig.pumps?3:0;
  const shot=rig.drill?12:9,bolt=rig.winch?10:7;
  return {
    guns:job('Broadside','Guns','cannon',shot+' damage','Fire to either side for '+shot+' damage.',
      {cost:rig.drill?1:2,power:shot,range:322,half:31,station:'guns',noise:27}),
    snap:job('Chain shot','Guns','chain','5 hit · 3 guard','Deal 5 from the side. Block 3 damage.',
      {power:5,range:286,half:42,station:'guns',noise:11,guard:3}),
    iron:job('Harpoon','Bow','harpoon',bolt+' damage','Fire ahead for '+bolt+' damage.',
      {power:bolt,range:rig.winch?302:252,half:51,station:'bow',noise:-9}),
    charge:job('Double charge','Powder','barrel','+4 next hit','Add 4 damage to your next hit this turn.',{bonus:4}),
    brace:job('Brace','Guard','brace','10 guard','Block 10 damage this turn.',{guard:10}),
    screen:job('Take cover','Guard','brace','6 guard','Block 6 damage. Shed 12 Wake.',{guard:6,noise:-12}),
    pump:job('Pump out','Repair','pump','Fix one · +'+(2+restore)+' hull','Fix one station. Restore '+(2+restore)+' hull.',{heal:2+restore,fix:1}),
    mend:job('Mend hull','Repair','repair','Fix one · +'+(4+restore)+' hull','Restore '+(4+restore)+' hull. Fix one station.',{heal:4+restore,fix:1}),
    patch:job('Patch','Repair','repair','Repair station','Repair a damaged station.',{heal:restore,fix:1}),
    port:turn('Hard port',-54),star:turn('Hard starboard',54),
    slip:turn('Slip away',-26,{noise:-15}),
    run:job('Full sail','Sail','sail','+14 m per bell','Sail 14 m further each bell from now on.',{extra:14,station:'helm'}),
    ghost:turn('Ghost tack',-42,{noise:-18,cost:0,prize:true}),
    salvage:job('Dry dock','Repair','repair','Fix all · +6 hull','Repair all stations and restore 6 hull.',{heal:6,fix:3,prize:true}),
    thunder:job('Storm volley','Guns','cannon','16 damage','Fire to either side for 16 damage.',{power:16,range:354,half:37,station:'guns',noise:32,prize:true}),
  };
}

export const blank=()=>[null,null,null,null];
export const initial=()=>({course:0,slots:blank(),keep:null});
export const pick=key=>({card:key,id:kind(key)});
export const weapon=()=>({id:'iron'});
export const patch=station=>({id:'patch',station});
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
// The wheel can be inspecting an occupied bell. A click then plays on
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
