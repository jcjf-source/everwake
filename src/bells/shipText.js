import { BANNERS } from '../data/banners.js';
import { OFFICERS } from '../data/company.js';
import { FIGUREHEADS } from '../data/convoys.js';
import { SYSTEMS, PARTS, chargeLimit } from '../data/shipyard.js';
import { aimedContact } from './tactics.js';

export function fittingUsage(s,id) {
  const p=PARTS[id];
  if(!p.uses) return 'Passive';
  return (s.bells?'Automatic':p.cost+' crew')+' · '+chargeLimit(s,id)+' per fight'+(s.etched?.includes(id)?' · Pearl':'');
}
const effects={
  keel:'+3 maximum hull',point:'+1 damage with bow weapons',guns:'+2 Broadside damage and +1 to other side weapons, except Chain shot and Storm volley',
  struts:'+1 guard from Brace',pump:'+1 hull per repair',felt:'Powder adds 2 less Wake, down to 3 per shot',
};
export const systemText=(s,key)=>s.bells && effects[key] || SYSTEMS[key][1];
const mates={
  edda:'Boosted hits deal 3 more damage.',tamsin:'Repairs restore 4 more hull.',
  asha:'Broadside deals 4 extra damage. Other side weapons deal 2 more, except Chain shot and Storm volley.',
  holt:'Each bow hit restores 2 hull at the end of the turn.',venn:'Reduce enemy fire by 1.',
};
export function mateText(s,id) {
  if(aimedContact(s)) {
    if(id==='edda') return 'Stern hits deal 3 more damage.';
    if(id==='venn') return 'Reduce the striped attack by 1.';
  }
  return s.bells && mates[id] || OFFICERS[id].sea;
}
export function bannerText(s,i,n) {
  if(s.bells) {
    if(i===1) return 'Repair cards restore '+n+' more hull.';
    if(i===2) return (aimedContact(s)?'Stern':'Boosted')+' hits grant '+2*n+' guard.';
    if(i===3) return 'Broadside deals 4 extra damage for the first '+n+' turns.';
  }
  return BANNERS[i].perk(n);
}
export function prowText(s,i,n) {
  if(s.bells) {
    if(i===0) return (aimedContact(s)?'Bow hits to the stern':'Boosted bow hits')+' grant '+2*n+' guard.';
    if(i===3) return 'Broadside after a bow hit this turn deals '+3*n+' more damage.';
    if(i===4) return 'The first '+(aimedContact(s)?'turn':'helm')+' card each round restores '+n+' hull.';
  }
  return FIGUREHEADS[i][1](n);
}
