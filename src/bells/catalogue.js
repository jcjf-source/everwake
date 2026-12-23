import { tuneCard } from './tuning.js';
import { improve } from './improve.js';
import { SUPPLIED } from './equipment.js';
import { roleFor } from './roles.js';
import { SEA_CARDS } from './seaCards.js';
import { SIGNATURES, LEGENDS } from './specialCards.js';

export const OPENERS=['pump','port','guns','charge','brace'];
export const ORIGINAL=[...OPENERS,'star','guns:2','mend','screen','run','slip','snap'];
export const LESSON_REWARDS=['ghost','salvage','thunder'];
export const ABOARD=['left','right','iron','patch'];
const original={
  helm:['left','right','port','star','slip','run','ghost'],
  iron:['iron'],powder:['guns','snap','charge','thunder'],
  ward:['brace','screen'],repair:['pump','mend','patch','salvage'],
};

// One entry per design. A second physical copy (such as guns:2) never
// creates a new design, unlock, illustration or legendary use.
const old=Object.entries(original).flatMap(([school,ids])=>ids.map(id=>({id,school,
  rarity:ABOARD.includes(id)?'ship':LESSON_REWARDS.includes(id)?'rare':'starter'})));
const newOrders=[
  ...SUPPLIED,
  ...SEA_CARDS.flatMap((cards,sea)=>cards.map((c,i)=>({...c,sea,
    rarity:i<3?'common':i<6?'uncommon':'rare'}))),
  ...SIGNATURES.flatMap((cards,hullId)=>cards.map((c,rank)=>({...c,rarity:'signature',hullId,rank}))),
  ...LEGENDS.map((c,index)=>({...c,rarity:'legendary',index})),
];
export const ALL=[...old,...newOrders];
export const INDEX=Object.fromEntries(ALL.map(c=>[c.id,c]));
export const designs=rarity=>ALL.filter(c=>c.rarity===rarity).map(c=>c.id);
export const regular=id=>Object.hasOwn(INDEX,id) && ['starter','common','uncommon','rare'].includes(INDEX[id].rarity);
export const ORDER_SLOTS=6;
export function validBase(ids,slots=ORDER_SLOTS) {
  if(!Array.isArray(ids) || ids.length!==slots) return false;
  const count=new Map();
  for(const id of ids) {
    if(typeof id!=='string' || !regular(id) || count.get(id)===2) return false;
    count.set(id,(count.get(id)??0)+1);
  }
  return true;
}
export const isPrize=id=>Object.hasOwn(INDEX,id) && ['rare','uncommon'].includes(INDEX[id].rarity);
export const signatureFor=(id,hullId)=>typeof id==='string' && INDEX[id]?.rarity==='signature' && INDEX[id].hullId===hullId;
export const legendary=id=>typeof id==='string' && INDEX[id]?.rarity==='legendary';

export function addDesigns(kit,hull,restore,fit) {
  for(const {id,school,rarity} of old) Object.assign(kit[id],{id,school,rarity});
  const role=fit?.role && roleFor(hull.id,fit.role);
  for(const c of role?[...newOrders,role.card]:newOrders) {
    const card=kit[c.id]={...c};
    if(c.rarity==='hull' && fit?.tuned===c.id) tuneCard(card);
    if(c.school==='iron') card.power+=hull?.bolt??0;
    if(c.fix) card.heal+=restore;
    if(fit) improve(card,fit);
    for(const key of ['text','effect']) {
      card[key]=card[key].replaceAll('{power}',card.power).replaceAll('{heal}',card.heal);
    }
    if(c.rarity==='rare') card.prize=true;
  }
}
