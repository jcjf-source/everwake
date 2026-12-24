import { commands } from '../bells/cards.js';
import { fittedDeck, rigOf, setupFor } from '../bells/armoury.js';
import { shipFit, techniqueText } from '../bells/shipFit.js';
import { MAX_RANK, SYSTEMS, rankLimit, upgradeCost, knots, capacity } from '../data/shipyard.js';
import { maxHull, maxNoise, harpoonDamage, salvoDamage, braceValue, repairValue } from '../systems/naval.js';
import { stationsButton } from './stations.js';
import { STATION_SKILLS, trained } from '../data/stations.js';

// Read the captain's fitted numbers. The gun deck quotes a full, unarmoured
// broadside. The bow quotes a direct hit, including the first mate's bonus.
const specifications={
  keel:['Maximum hull',maxHull,'M3 11L12 15L21 11L17 19H7ZM12 3V15M5 9L12 5L19 9'],
  point:['Weak-point hit',s=>harpoonDamage(s,true),'M3 21L18 6M12 6L21 3L18 12L16 8ZM3 14L10 21'],
  guns:['Three-lane hit',s=>salvoDamage(s,3,true),'M4 15L2 11L17 3L20 8L11 14M7 14A3.5 3.5 0 1 0 7 21A3.5 3.5 0 1 0 7 14M10 18H22'],
  struts:['Guard per brace',braceValue,'M12 2L21 5V10Q21 17 12 22Q3 17 3 10V5ZM7 9L12 5L17 9M12 5V17'],
  pump:['Damage control',repairValue,'M12 2Q5 11 5 15A7 7 0 0 0 19 15Q19 11 12 2ZM12 11V18M9 14.5H15'],
  silks:['Knots under sail',s=>Number(knots(s).toFixed(1)),'M12 2V18M9 5L3 14H9ZM15 7L21 14H15ZM2 18L6 21H17L22 18Z'],
  hold:['Cargo capacity',capacity,'M3 7L12 3L21 7V18L12 22L3 18ZM3 7L12 11L21 7M12 11V22M8 5L17 9V13'],
  felt:['Max broadside Wake',s=>maxNoise(s,'guns'),'M3 9H7L12 4V20L7 15H3ZM16 9Q19 12 16 15M21 5L15 19'],
};

function readCards(s) {
  const ship=fittedDeck(s);
  return commands(rigOf(ship),{...setupFor(s,Math.min(5,s.chains),0),fit:shipFit(s,ship)});
}
const cards={
  point:['Harpoon damage',s=>readCards(s).iron.power],
  guns:['Broadside damage',s=>readCards(s).guns.power],
  struts:['Guard from Brace',s=>readCards(s).brace.guard],
  pump:['Pump out healing',s=>readCards(s).pump.heal],
  felt:['Wake per Broadside',s=>readCards(s).guns.noise],
};
const spec=(s,id)=>s.bells && cards[id] || specifications[id];
export function nextRank(s,id) {
  const rank=s.ranks[id],read=spec(s,id)[1];
  const current=read(s);
  if(rank>=MAX_RANK) return {rank,current,next:null,cost:null,need:0};
  const next=read({...s,ranks:{...s.ranks,[id]:rank+1}});
  return {rank,current,next,cost:upgradeCost(s,id),need:Math.max(0,rank+1-rankLimit(s))};
}

export function shipSystems(s,menu) {
  let total=0;
  const rows=menu.filter(o=>o.id.startsWith('raise.')).map(o=>{
    const id=o.id.slice(6);
    const [name]=SYSTEMS[id];
    const [label]=spec(s,id),line=specifications[id][2];
    const {rank,current,next,cost,need}=nextRank(s,id);
    const limit=rankLimit(s);
    const taught=Object.values(STATION_SKILLS).filter(k=>k.system===id).sort((a,b)=>a.rank-b.rank);
    const skill=!s.bells && taught.find(k=>!trained(s,k.id));
    total+=rank;
    const pips=Array.from({length:MAX_RANK},(_,i)=>i<rank?'raised':i<limit?'open':'sealed');
    const call=next===null?'Fully upgraded':need?'Break '+need+' more chain'+(need===1?'':'s'):
      cost+' silver'+(s.bank<cost?' · '+(cost-s.bank)+' short':'');
    return `<button data-order="${o.id}" class="system-part" ${o.disabled?'disabled':''}>
      <span><svg aria-hidden="true" viewBox="0 0 24 24"><path d="${line}"/></svg><strong>${name}</strong>
        <small>${rank}/${MAX_RANK}</small></span>
      <i class="teeth" aria-hidden="true">${pips.map(state=>'<i class="'+state+'"></i>').join('')}</i>
      <span class="system-reading">${label}</span>
      <span class="system-value">${current}${next===null?'':'<b> → '+next+'</b>'}</span>
      <span class="system-price">${call}</span>
      ${s.bells?taught.map(k=>'<small class="system-training"><b>'+(rank>=k.rank?'✓ ':'Rank '+k.rank+' · ')+k.name+'</b> '+techniqueText(s,k.id)+'</small>').join(''):''}
      ${skill?'<small class="system-training">'+(rank>=skill.rank?'Unlocked':'Rank '+skill.rank)+' · '+skill.name+'</small>':''}
    </button>`;
  });
  return `<div class="systems-book"><h3>Systems</h3>
    <p>${total} rank${total===1?'':'s'} across the fleet. Each broken chain raises the limit by one, up to rank ${MAX_RANK}.${s.bells?' Some ranks teach the crew a technique. It is free and always at work.':''}</p>
    ${s.bells?'':stationsButton(s)}
    <div class="fleet-grid">${rows.join('')}</div>
    <p>Figures include your current fittings and mate. ${s.bells?'Card values assume the current sea and approach, before bonuses and enemy armour.':'The battery estimate assumes all three lanes hit an unarmoured target. Each Planking rank takes one force off a breaker, down to two.'} Baffles lower Wake. Every second sail rank extends sight.</p>
  </div>`;
}
