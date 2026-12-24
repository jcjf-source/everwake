/** One line on the dock for a captain with silver to spend: the best thing it
 * will buy today, and the page that sells it. */
import { ROLES } from '../bells/roles.js';
import { nextUnownedTier, roleProgress } from '../bells/progression.js';
import { PARTS, SYSTEMS, hullOf, rankLimit, upgradeCost } from '../data/shipyard.js';
import { tierHulls } from '../data/hulls.js';
import { drills } from '../data/company.js';
import { LAUNCH, launchLimit } from '../data/launch.js';

/** {text, detail, tab?, berth?, deck?} or null. A free fit comes before anything that costs.
 * With nothing to buy for the ship, Lantern Isle's repairs have the line (harbourOffer, ui/harbour.js). */
export function afford(s,menu) {
  const buy=(name,silver,more)=>({text:'You can afford '+name,detail:silver+' silver of your '+s.bank,...more});
  const spare=s.slots.length<hullOf(s).slots && s.parts.find(id=>!s.slots.includes(id));
  if(spare) return {text:'Fit '+PARTS[spare].name,detail:'You own it, and a fitting slot is free',tab:'locker'};
  const tier=nextUnownedTier(s);
  if(tier && s.chains>=tier.chains && s.bank>=tier.price) return buy('a '+tier.label+' ship',tier.price,{tab:'ships',berth:tierHulls(tier.tier)[0].id});
  const refit=menu.find(o=>o.id==='refit');
  if(refit && !refit.disabled) return {...buy('a refit',parseInt(refit.hint),{tab:'ships',berth:s.hullId}),stays:true};
  if(s.bells) {
    const role=ROLES[s.hullId].map(r=>({r,p:roleProgress(s,r)}));
    const open=role.every(({p})=>!p.owned) && role.find(({p})=>p.available && s.bank>=p.cost);
    if(open) return buy('a ship role',open.p.cost,{deck:'roles'});
  }
  const next=LAUNCH[s.launch??0];
  if(next && (s.launch??0)<launchLimit(s) && s.bank>=next.silver && drills(s)>=next.drills) return buy('a better launch',next.silver,{tab:'launch'});
  const system=Object.keys(SYSTEMS).filter(id=>s.ranks[id]<rankLimit(s) && upgradeCost(s,id)<=s.bank)
    .sort((a,b)=>upgradeCost(s,a)-upgradeCost(s,b))[0];
  return system?buy(SYSTEMS[system][0]+' '+(s.ranks[system]+1),upgradeCost(s,system),{tab:'systems'}):null;
}

export function affordLine(s,menu) {
  const best=afford(s,menu);
  if(!best) return '';
  const to=best.deck?`data-crew-deck="${best.deck}"`:`data-tab="${best.tab}" ${best.berth!=null?'data-berth="'+best.berth+'"':''}`;
  return `<button class="afford-line" ${to}><strong>${best.text}</strong><small>${best.detail}</small></button>`;
}
