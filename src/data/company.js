import { sworn } from './banners.js';
import { oathAt } from './islandStories.js';
import { DEEDS, deedRules } from './islandDeeds.js';
import { harbourDrills } from './harbour.js';
import { launchDrills, launchRules } from './launch.js';
import { QUESTS, earned } from './islandQuests.js';

/** A first mate goes ashore with the landing party. Every mate brings a
 * naval specialty and modifies ordinary Everwake battle rules. */
export const OFFICERS = {
  bryn:{name:'Bryn',trade:'Boatswain',sea:'Open with 3 guard.',land:'Guard also gives 2 Ward.',rules:{guardWard:2}},
  edda:{name:'Edda',trade:'Harpooner',sea:'Weak-point harpoons deal 3 more.',land:'Basic attacks bleed for 2.',rules:{attackBleed:2}},
  tamsin:{name:'Tamsin',trade:'Shipwright',port:'moss',sea:'Damage control restores 4 more hull.',land:'Keep unspent Block.',rules:{keepBlock:true}},
  fenn:{name:'Fenn',trade:'Wrecker',port:'tar',sea:'Burn 8 less Wake per powder shot.',land:'The first two cards are quick.',rules:{firstQuick:2}},
  orra:{name:'Orra',trade:'Bell diver',port:'snow',sea:'First watch gets two extra crew.',land:'Start with 3 Focus. Draw one more card.',rules:{startFocus:3,draw:1}},
  asha:{name:'Asha',trade:'Gunner',port:'anvil',sea:'Broadsides hit for 2 more per lane.',land:'Basic attacks burn for 4.',rules:{attackBurn:4}},
  holt:{name:'Holt',trade:'Apothecary',port:'vine',sea:'Each harpoon hit repairs 2 hull.',land:'Skills grant 5 Ward.',rules:{skillWard:5}},
  venn:{name:'Venn',trade:'Defector',port:'vigil',sea:'Reduce enemy power by 1.',land:'Start with 1 extra energy per turn.',rules:{energy:1}},
};
export const mate = s => s.mate ?? 'bryn';
export const shoreMate = s => s.shoreMate ?? mate(s);
export const officerAt = id => Object.keys(OFFICERS).find(k=>OFFICERS[k].port===id);
export const recruited = (s,id) => !OFFICERS[id].port || s.season>0 && s.recruits?.includes(id)
  || s.sites.includes(OFFICERS[id].port+'.3');
const outposts = s => (s.priorPorts??0)+s.sites.filter(k=>k.endsWith('.3')).length;
export const renown = s => Math.min(6,Math.floor((s.kills+outposts(s)*2)/15));
export const drills = s => outposts(s) + Math.floor(s.kills/4) - (s.trained??0) - launchDrills(s) - harbourDrills(s);
// A save made mid-battle before launches existed finishes with its original rules.
export const landingRank = s => s.raid && s.launch==null ? renown(s) : Math.min(renown(s),1+(s.launch??0));

/** The long voyage starts at the pass with an ordinary traveller's deck.
 * Experienced landing parties bring supplies even far from home. */
export function landingRules(s) {
  const level=landingRank(s);
  const rules={
    startWard:3+level, guardPlus:Math.min(4,level), blockPlus:Math.floor((level+1)/2),
    glowStart:Math.min(2,level), attackBurn:level, firstQuick:Number(level>=2),
    startFocus:Math.floor(level/2), draw:Number(level>=3), attackExpose:Number(level>=4),
  };
  const favours=s.isles?QUESTS.filter(q=>earned(s,q)==='land').map(q=>q.land.rules):[];
  // What a deed cost and gave counts in the fight with that island's last guard only.
  if(s.raid && s.raid===s.shore+'.3' && s.deeds?.includes(s.shore)) favours.push(deedRules(DEEDS[s.shore]));
  for(const perks of [OFFICERS[shoreMate(s)].rules,launchRules(s),...favours]) {
    for(const [key,n] of Object.entries(perks)) rules[key]=n===true ? true : (rules[key]??0)+n;
  }
  if (sworn(s)) Object.assign(rules,oathAt(s.shore).rules);
  return rules;
}
