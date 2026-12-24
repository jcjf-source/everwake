import { pendingHand } from '../data/seaSignals.js';
import { chargeLimit, PARTS } from '../data/shipyard.js';
import { colours } from '../data/banners.js';
import { prowRank } from '../data/convoys.js';
import { watchOf } from '../data/stations.js';
import { fittedDeck } from './armoury.js';
import { roleFor } from './roles.js';
import { CLOUD } from './support.js';
import { aimedContact } from './tactics.js';
import { REFITS } from './cards.js';
import { seaGift } from '../data/islandQuests.js';

// Existing campaign fittings use their charges automatically on the first
// eligible card or incoming strike. Keep all gear effects on the forecast.
export const PART_RULES={
  barb:'Bow weapons deal 1 more damage.',
  mist:'Block up to '+CLOUD.mist+' damage that gets through guard. One cloud per turn.',
  flare:'Your first hit of the round deals 3 more damage.',
  patch:'On a repair, clear every fault and recover 5 more hull.',
  double:'A bow hit adds 5 damage and gives an assist next round.',
  net:'Free a jammed helm before drawing the next hand.',
  ram:'After a weapon hit, later weapon hits this turn deal 7 more damage.',
  saw:'Fix one station at the end of each round.',
  ward:'Raise 8 guard when a shot would hurt the ship.',
  lens:'Boosted hits deal 4 extra damage.',
  still:'At 60+ Wake after a bell, shed 34 Wake.',
  spark:'A powder hit deals 8 additional damage.',
  reload:'A side hit banks two crew assists for the next turn.',
  brace:'Begin with 6 additional guard.',
  mortar:'The first side hit deals 15 extra damage and adds 10 Wake.',
  spring:'The first helm card each round gives 1 guard.',
  ink:'Block up to '+CLOUD.ink+' damage that gets through guard. One cloud per turn.',
  coral:'Recover 2 hull at the end of every round.',
  echo:'After a hit gain 3 assists next round. Adds 9 Wake.',
  siphon:'Bow hits shed 6 more Wake.',
  relic:'The first hit below half enemy health deals 24 extra damage. Adds 12 Wake.',
  star:'Begin the fight with 2 extra crew.',
  chainmail:'Guns work while flooded.',
  anchor:'The first repair clears all stations, adds 9 guard and banks a crew assist.',
  sun:'A hit adds 16 damage and clears all faults.',
  hook:'Bow hits deal 6 more damage.',
  ribs:'Survive a lethal blow on 1 hull once per duel.',
  mirror:'Block a damaging salvo and add up to 15 to your next hit.',
  quench:'When you repair, clear flooding, gain 6 guard and shed 25 Wake.',
  graft:'A boosted hit restores 4 hull and sheds 8 Wake.',
  pennant:'Cancel a damaging volley and bank two assists.',
  leadline:'Clear a jammed helm before drawing the next hand. Your first hit next turn deals 10 more damage.',
  ballast:'Against a hit, gain 3 guard plus 4 per damaged station.',
  needle:'Bow hits deal 7 more damage and ignore armour.',
  maul:'A side hit breaks armour and deals 10 extra damage. Adds 8 Wake.',
  bloodcoral:'On a repair above 12 Wake, spend 12 Wake to heal 9 more hull.',
  knell:'A side hit deals 12 extra damage plus up to 10 from guard. Adds 10 Wake.',
};
const oldRules={
  ram:'Hits within 142 m deal 7 more damage.',lens:'Stern hits deal 4 extra damage.',
  spring:'The first turn card each round gives 1 guard.',graft:'A stern hit restores 4 hull and sheds 8 Wake.',
  mist:'Cancel an incoming striped salvo that would get through guard.',
  ink:'Cancel an unguarded salvo or bow shot.',
  wheel:'The first turn card each round adds 2 to the next hit.',
  surf:'The first turn card each round grants 3 guard.',
  grape:'Side hits within 142 m deal 4 more damage.',
  mantle:'Gain 3 guard with the first turn card each round.',
  leadline:'Clear a jammed helm before drawing the next hand.',
  dirge:'Interrupt an enemy wind-up or strike to bank +8 damage and a crew assist for next turn.',
  grapple:'Board from 50 m farther away. Stacks with Hooked and a Deck hand.',
};
export function fittingText(s,id) {
  if(aimedContact(s) && oldRules[id]) return oldRules[id];
  return s.bells && PART_RULES[id] || PARTS[id].text;
}
export function upgradeText(s,mod) {
  if(aimedContact(s)) return oldRules[mod.id]??REFITS.find(m=>m.id===mod.id)?.short??mod.effect;
  return mod.short??mod.effect;
}
export const techniqueText=(s,id)=>aimedContact(s) && oldRules[id] || TECHNIQUES[id];
export const TECHNIQUES={
  wheel:'The first helm card each round adds 2 to the next hit.',
  surf:'The first helm card each round grants 3 guard.',
  grape:'After a weapon hit, later gun hits this turn deal 4 more damage.',
  felt:'The first loud shot of each round makes 12 less Wake.',
  lines:'Bow hits grant 2 guard.',
  lance:'Bow hits ignore armour.',
};

export function shipFit(s,build=fittedDeck(s)) {
  const gear=Object.fromEntries(s.slots.map(id=>[id,chargeLimit(s,id)||true]));
  const mods=Object.fromEntries(build.mods.map(id=>[id,true]));
  const skills=Object.fromEntries(watchOf(s).filter(Boolean).map(id=>[id,true]));
  const ranks=s.ranks,mate=s.mate??'bryn';
  const hand=Number(!!pendingHand(s));
  const role=roleFor(s.hullId,build.role);
  return {gear,mods,skills,tuned:build.tuned??null,
    ...(role?{role:role.id,post:build.post??role.post}:{}),
    still:s.finished,levels:{...s.bells.levels},
    bow:ranks.point+Number(!!gear.barb),guns:ranks.guns+2*Number(mate==='asha'),
    pump:ranks.pump+4*Number(mate==='tamsin')+colours(s,1),brace:ranks.struts,
    quiet:2*ranks.felt+8*Number(mate==='fenn')+2*colours(s,0),
    guard:4*hand+3*Number(mate==='bryn')+6*Number(!!gear.brace)+5*Number(!!mods.eye)+4*Number(seaGift(s,'brass')),
    stern:3*Number(mate==='edda')+4*Number(!!gear.lens),mend:2*Number(mate==='holt'),
    crew:hand+2*Number(mate==='orra')+2*Number(!!gear.star),watch:colours(s,5),
    ward:2*colours(s,2),burn:colours(s,3),braceHeal:colours(s,4),
    king:2*prowRank(s,0),oak:2*prowRank(s,1),petrel:5*prowRank(s,2),
    hound:3*prowRank(s,3),serpent:prowRank(s,4),moth:prowRank(s,5)};
}
