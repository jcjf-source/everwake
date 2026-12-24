import { fittingText } from '../bells/shipFit.js';
import { fittingUsage } from '../bells/shipText.js';
import { PARTS, hullOf } from '../data/shipyard.js';
import { tab } from './fleetParts.js';
import { fittingMark, fittingFamily } from '../render/fittingArt.js';

function insignia(p) {
  const [name,tone]=fittingFamily(p);
  return `<div class="part-type" style="color:${tone}">${fittingMark(p.id)}${name}</div>`;
}

export function locker(s,menu,{selected,group}) {
  // At sea the forge fits what is aboard, and nothing is sold.
  const market=!!s.shore;
  if(!market) group='owned';
  const limit=hullOf(s).slots;
  // Open on what can be done: a spare for an empty slot, or else the market.
  group??=s.slots.length<limit && s.parts.some(id=>!s.slots.includes(id))?'owned':'market';
  const rows=menu.filter(o=>o.id.startsWith('part.'));
  function section(id) {
    const p=PARTS[id];
    return s.parts.includes(id)?'owned':p.legend||p.sunken||p.sea>s.chains?'locked':'market';
  }
  const name=selected && PARTS[selected].name;
  const slotBar=Array.from({length:limit},(_,i)=>{
    const id=s.slots[i];
    return id ? `<button data-slot="${id}" aria-pressed="${id===selected}">
      <small>${i+1} · ${PARTS[id].uses?s.bells?'Automatic':'Active':'Passive'}</small>${PARTS[id].name}</button>` :
      `<button data-group="owned"><small>${i+1}</small>Empty</button>`;
  }).join('');
  const tabs=Object.entries(market?{owned:'Owned',market:'Market',locked:'Locked'}:{}).map(([value,label])=>
    `<button data-group="${value}" aria-pressed="${value===group}">${label}</button>`).join('');
  const cards=rows.map(o=>({o,id:o.id.slice(5)}))
    .filter(({id})=>selected ? s.parts.includes(id)&&!s.slots.includes(id) : group==='all'||section(id)===group)
    .sort((a,b)=>Number(s.slots.includes(b.id))-Number(s.slots.includes(a.id)))
    .map(({o,id})=>{
      const p=PARTS[id], inUse=s.slots.includes(id);
      const swap=selected && menu.find(x=>x.id==='swap.'+selected+'.'+id);
      const action=swap||o;
      const disabled=action.disabled;
      const usage=fittingUsage(s,p.id);
      return `<button class="fitting ${inUse?'installed':''}" data-order="${action.id}" ${disabled?'disabled':''}>
        ${insignia(p)}<strong>${p.name}</strong><small>${usage}</small><span>${fittingText(s,id)}</span><b>${action.hint}</b></button>`;
    }).join('');
  return `<h3>Fittings · ${s.slots.length}/${limit}</h3>
    <div class="fleet-slots">${slotBar}</div>
    ${selected?`<p><b>${name}</b> · ${fittingText(s,selected)} Choose another owned fitting to swap.</p>
      <div class="fleet-grid"><button data-order="part.${selected}">Remove ${name}</button><button data-clear-slot>Cancel</button></div>`
      :s.bells?'<p>Fittings trigger automatically. Charges refill each fight. Choose a slot to swap a fitting. Change the cards in your hand at Captain’s deck.</p>':'<p>Choose a slot to change it. Active cards refill each fight. Passive fittings are always in effect.</p>'}
    ${selected?'<div class="sea-title">Available replacements</div>':'<div class="locker-filter">'+tabs+'</div>'}
    <div class="fleet-grid">${cards||(selected?'<p>No spare fittings.</p>'+(market?'<button data-group="market">Visit market</button>':''):'<p>No fittings in this group.</p>')}</div>
    ${market && s.pearls && !selected?'<div class="fleet-grid">'+tab('dives','Diving bell · '+s.pearls+(s.pearls===1?' pearl':' pearls'))+'</div>':''}`;
}
