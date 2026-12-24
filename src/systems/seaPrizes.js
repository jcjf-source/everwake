/** The first blockade and seventh patrol in each sea award a choice
 * from its fitting pool. Derive outstanding prizes from the chart so
 * closing a menu or changing ships can never discard an unclaimed one. */
import { SEAS, REGIONS } from '../data/archipelago.js';
import { PARTS, hullOf, onSale } from '../data/shipyard.js';
import { maxHull } from './naval.js';

export function earnedPrizes(s) {
  const taken=new Set(s.taken);
  const list=[];
  for (let i=0;i<SEAS.length;i++) {
    const ports=REGIONS[i];
    if (ports.some(id=>taken.has(id))) list.push(2*i);
    let n=0;
    for (const id of ports) n+=Number(taken.has(id+'-1'))+Number(taken.has(id+'-2'));
    if (n>=7) list.push(2*i+1);
  }
  return list;
}

export function seaPrize(s) {
  const pending=earnedPrizes(s).filter(k=>!s.claimed?.includes(k));
  if (!pending.length) return null;
  const key=pending[0], sea=Math.floor(key/2);
  // Offer local gear first. Older unclaimed patterns fill empty places.
  const eligible=Object.values(PARTS).filter(p=>!p.legend && !p.sunken && p.sea<=sea && !s.parts.includes(p.id) && onSale(s,p.id));
  const cards=eligible.sort((a,b)=>b.sea-a.sea).slice(0,3);
  return {key,sea,cards,count:pending.length,price:8+sea*6};
}

export function prizeOrders(s) {
  const prize=seaPrize(s);
  if (!prize) return [];
  const {key,cards,price}=prize;
  const menu=[{id:'claim.'+key+'.silver',label:'Sell the prize',hint:'+'+price+' silver'}];
  for (const p of cards) {
    const id='claim.'+key+'.'+p.id+'.';
    menu.push({id:id+'store',label:'Keep in locker',hint:'Fit at a secure dock'});
    if (s.slots.length<hullOf(s).slots) menu.push({id:id+'fit',label:'Fit now',hint:'Use a free slot'});
    else for (const old of s.slots) menu.push({id:id+old,label:'Replace '+PARTS[old].name,hint:'Old part goes to locker'});
  }
  return menu;
}

export function claimPrize(s,order) {
  const [,key,id,slot]=order.split('.');
  const {price}=seaPrize(s);
  (s.claimed??=[]).push(+key);
  if (id==='silver') {
    s.bank+=price;
    s.note='Prize sold. +'+price+' silver.';
    return;
  }
  const old=maxHull(s);
  s.parts.push(id);
  if (slot==='fit') s.slots.push(id);
  else if (slot!=='store') s.slots[s.slots.indexOf(slot)]=id;
  if (maxHull(s)!==old) s.hull=Math.min(s.hull,maxHull(s));
  s.note=PARTS[id].name+(slot==='store'?' added to the locker.':' fitted aboard.');
}
