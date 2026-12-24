import { rivalFor, salvoAt } from '../bells/rivals.js';
/** Intelligence available to the lookout. Nothing here reads an encounter
 * seed, reveals the weak lane, or changes the path the player selected. */
import { SEAS } from '../data/archipelago.js';
import { LEGENDS } from '../data/legends.js';
import { SURFACING, scarred } from './surfacing.js';
import { hullOf } from '../data/shipyard.js';
import { FOES, maxHull, targetLanes } from './naval.js';
import { enemyHull, armourRating, enemyGunnery } from './seaThreat.js';

export function engagement(s,m) {
  // The same beast wherever it comes up, a long way short of its strength at the red eye.
  if(m.type===SURFACING.id) return {rank:SURFACING.rank+(s.season??0)*2,boss:true};
  const convoy=m.type==='convoy'?s.convoy:null;
  const rank=m.sea+(s.season??0)*2+(convoy?.rank??0);
  const boss=['boss','abyss','legend'].includes(m.type) || (convoy?.rank===2 && convoy.stage===3);
  const early=!s.season && m.sea===0;
  // How gently the card fights treat this captain (bells/rivals.js).
  const ease=early && !s.chains && !s.kills?2:Number(early);
  return {rank,boss,ease};
}

export function guardian(sea) {
  if (sea===SEAS.length) return {type:'abyss',kind:'leviathan',sea};
  return {type:'boss',kind:SEAS[sea].guardian,sea};
}

export function callSign(m) {
  if(m.type==='boss') return SEAS[m.sea].boss;
  if(m.type==='legend') return LEGENDS[m.sea].target;
  return FOES[m.kind].name;
}

// Sailing estimates are advice, not gates. A captain can take a modest
// refitted ship into the deep, using either the battery or the harpoon.
export function readiness(s,m) {
  const {rank,boss,ease}=engagement(s,m);
  const foe=FOES[m.kind];
  const depth=Math.min(6,rank);
  const need={
    hull:(boss?[28,34,41,48,55,65,74]:[18,24,30,36,43,51,58])[depth],
    weapons:Math.min(6,depth+(boss?2:0)),
    slots:Math.min(8,depth+2+Number(boss)),
  };
  const gun=Math.max(s.ranks.guns,s.ranks.point);
  const fault=s.damage.some(Boolean);
  const over=s.hull*4<need.hull*3 || gun+2<need.weapons || s.slots.length+2<need.slots;
  const issues=[];
  if(s.hull<need.hull) issues.push(maxHull(s)>=need.hull?'Repair hull':'Raise hull or refit');
  if(gun<need.weapons) issues.push((s.ranks.guns>s.ranks.point?'Battery':'Bow weapons')+' rank '+need.weapons);
  if(s.slots.length<need.slots) issues.push(hullOf(s).slots<need.slots?'Refit for '+need.slots+' slots':'Fill spare slots');
  if(fault) issues.push('Mend stations');
  const label=over?'Outmatched':issues.length?'Risky':'In reach';
  if(s.bells) {
    const r=rivalFor({...m,ease},rank,boss,callSign(m),foe.hp);
    const firepower=r.power-Number(s.mate==='venn');
    r.hp=scarred(s,m.type,r.hp);
    const {power}=salvoAt({round:1,rival:r,firepower,wake:s.wake});
    return {rank,boss,need,issues,over,label,gun,mark:m,name:r.name,kind:m.kind,
      health:r.hp,armour:r.armour,targets:[],power,rival:r};
  }
  const opening=foe.pattern[0];
  const power=foe.power+Number(opening===1)+enemyGunnery(rank,boss)-Number(s.mate==='venn');
  return {
    rank,boss,need,issues,over,label,gun,mark:m,name:callSign(m),kind:m.kind,
    health:scarred(s,m.type,enemyHull(foe.hp,rank,boss)),armour:armourRating({rank,boss,phase:0}),
    targets:targetLanes(3,opening),power:Math.max(1,power),
  };
}
