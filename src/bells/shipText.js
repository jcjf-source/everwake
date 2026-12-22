import { BANNERS } from '../data/banners.js';
import { OFFICERS } from '../data/company.js';
import { FIGUREHEADS } from '../data/convoys.js';
import { SYSTEMS, PARTS, chargeLimit } from '../data/shipyard.js';

export function fittingUsage(s,id) {
  const p=PARTS[id];
  if(!p.uses) return 'Passive';
  return (s.bells?'Automatic':p.cost+' crew')+' · '+chargeLimit(s,id)+' per fight'+(s.etched?.includes(id)?' · Pearl':'');
}
const effects={
  keel:'+3 maximum hull',point:'+1 damage with bow weapons',guns:'+2 Broadside damage and +1 to other weapon cards that fire to the side',
  struts:'+1 guard from Brace',pump:'+1 hull per repair',felt:'Powder adds 2 less Wake, down to 3 per shot',
};
export const systemText=(s,key)=>s.bells && effects[key] || SYSTEMS[key][1];
const mates={
  edda:'Stern hits deal 3 more damage.',tamsin:'Repairs restore 4 more hull.',
  asha:'Broadside deals 4 extra damage. Other side weapon cards deal 2 more.',
  holt:'Each bow hit restores 2 hull at the end of the turn.',venn:'Reduce the striped attack by 1.',
};
export const mateText=(s,id)=>s.bells && mates[id] || OFFICERS[id].sea;
export function bannerText(s,i,n) {
  if(s.bells) {
    if(i===1) return 'Repair cards restore '+n+' more hull.';
    if(i===2) return 'Stern hits grant '+2*n+' guard.';
    if(i===3) return 'Broadside deals 4 extra damage for the first '+n+' turns.';
  }
  return BANNERS[i].perk(n);
}
export function prowText(s,i,n) {
  if(s.bells) {
    if(i===0) return 'Bow hits to the stern grant '+2*n+' guard.';
    if(i===3) return 'Broadside after a bow hit this turn deals '+3*n+' more damage.';
    if(i===4) return 'The first turn card each round restores '+n+' hull.';
  }
  return FIGUREHEADS[i][1](n);
}
