import { techniqueText } from '../bells/shipFit.js';
import { STATION_NAMES, STATION_SKILLS, watchOf, stationPower } from '../data/stations.js';
import { hullOf } from '../data/shipyard.js';
import { helmPreview, minNoise, maxNoise, orders } from '../systems/naval.js';
import { stationOrders } from '../systems/stations.js';
import { intentOf } from '../systems/navalIntents.js';

const paths=[
  'M12 2V22M2 12H22M5 5L19 19M5 19L19 5M20 12A8 8 0 1 0 4 12A8 8 0 1 0 20 12M15 12A3 3 0 1 0 9 12A3 3 0 1 0 15 12',
  'M4 15L2 11L17 3L20 8L11 14M7 14A3.5 3.5 0 1 0 7 21A3.5 3.5 0 1 0 7 14M10 18H22M15 4L18 9',
  'M3 21L18 6M12 6L21 3L18 12L16 8ZM3 14L10 21M6 16L8 18',
];
const emblem=i=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+paths[i]+'"/></svg>';
const aboard=(s,i)=>STATION_SKILLS[watchOf(s)[i]]?.name;

export function stationsButton(s) {
  const n=watchOf(s).filter(Boolean).length;
  const possible=stationOrders(s).some(o=>!o.disabled && !o.owned);
  return `<button class="stations-link" data-tab="stations">${emblem(0)}<span>Station techniques
    <small>${n}/3 assigned · ${possible?'Training available':'View training'}</small></span></button>`;
}

export function stationsPage(s,menu) {
  const skills=Object.values(STATION_SKILLS);
  const costs=menu.filter(o=>o.id.startsWith('train.'));
  const panel=(skill)=>{
    const o=costs.find(x=>x.id==='train.'+skill.id);
    const power=s.bells?0:stationPower(s,skill.id);
    const assigned=watchOf(s).includes(skill.id);
    return `<button class="station-training" data-order="${o.id}" aria-pressed="${assigned}" ${o.disabled?'disabled':''}>
      <strong>${skill.name}</strong>
      <b>${s.bells?'Automatic':skill.cost?skill.cost+' crew':'Free call'}${power?' · '+power+' base hit':''}</b>
      <span>${s.bells?techniqueText(s,skill.id):skill.text}</span><small>${o.hint}</small>
    </button>`;
  };
  return `<div class="station-yard"><h3>Station techniques</h3>
    <p>Train once for the fleet. A new hull inherits these assignments. Switch between learned techniques at any secure dock.</p>
    <p>${s.bells?'Assigned techniques improve your cards automatically. Train one for each station. They use no card or fitting slots.':'Tap a working station to call its technique. You can call one station per round and each station once per fight. Calls use no fitting slots.'}</p>
    <div class="station-roll">${STATION_NAMES.map((name,i)=>`<span>${emblem(i)}${name}<b>${aboard(s,i)??'Vacant'}</b></span>`).join('')}</div>
    ${STATION_NAMES.map((name,i)=>`<h4>${name} · ${hullOf(s).name}</h4>
      <div class="fleet-grid">${skills.filter(k=>k.station===i).map(panel).join('')}</div>`).join('')}
    <div class="fleet-grid"><button data-tab="systems">Systems</button><button data-tab="crew">Crew</button></div>
  </div>`;
}

// Inspecting a station is free. Commit only after the player has seen the
// consequences, especially the destination of an automatic helm order.
export function stationBrief(s,o) {
  const choice=helmPreview(s,o.id);
  const noise=maxNoise(s,o.id);
  const movement=choice?'Bow to lane '+(o.move.pos+o.move.facing+1)+' · '+
    (choice.sinks?'Lethal':choice.loss?'−'+choice.loss+' hull':'Hull safe')+' at round end':'';
  const costs=[o.cost+' crew',o.hit?o.hit+' hit':'',noise?'+'+minNoise(s,o.id)+'–'+noise+' Wake':'Quiet'].filter(Boolean);
  if(choice?.escortLoss) costs.push('Tender −'+choice.escortLoss);
  const current=o.key==='lines'?intentOf(s.battle):null;
  const warning=o.risk?(s.battle.kind==='leviathan'?'May cost 10 hull':'May trigger a breach'):'';
  return `<small>${STATION_NAMES[o.station]} · Once per fight</small><h3 id="station-name">${o.label}</h3>
    <strong>${costs.join(' · ')}</strong>
    <p>${o.hint}</p>${movement?'<p class="direction">'+movement+'</p>':''}
    ${current?'<p class="direction">Stop '+current.name+'</p>':''}
    ${warning?'<p class="alert">'+warning+'</p>':''}
    <div class="station-answer"><button data-dismiss-post>Cancel</button>
      <button data-order="${o.id}">Give order</button></div>`;
}

export function showStation(dialog,s,id) {
  const order=orders(s).find(o=>o.station!=null && o.id===id && !o.disabled);
  if(!order) return;
  const panel=document.createElement('dialog');
  panel.className='station-brief';
  panel.setAttribute('aria-labelledby','station-name');
  panel.innerHTML=stationBrief(s,order);
  dialog.append(panel);
  panel.addEventListener('close',()=>panel.remove(),{once:true});
  panel.showModal();
}
