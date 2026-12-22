import { PARTS, hullOf, chargeLimit } from '../data/shipyard.js';
import { fittingMark, fittingFamily } from '../render/fittingArt.js';

function insignia(p) {
  const [name,tone]=fittingFamily(p);
  return `<div class="part-type" style="color:${tone}">${fittingMark(p.id)}${name}</div>`;
}

export function locker(s,menu,{selected,group}) {
  const limit=hullOf(s).slots;
  const rows=menu.filter(o=>o.id.startsWith('part.'));
  function section(id) {
    const p=PARTS[id];
    return s.parts.includes(id)?'owned':p.legend||p.sunken||p.sea>s.chains?'locked':'market';
  }
  const name=selected && PARTS[selected].name;
  const slotBar=Array.from({length:limit},(_,i)=>{
    const id=s.slots[i];
    return id ? `<button data-slot="${id}" aria-pressed="${id===selected}">
      <small>${i+1} · ${PARTS[id].uses?'Active':'Passive'}</small>${PARTS[id].name}</button>` :
      `<button data-group="owned"><small>${i+1}</small>Empty</button>`;
  }).join('');
  const tabs=Object.entries({all:'All',owned:'Owned',market:'Market',locked:'Locked'}).map(([value,label])=>
    `<button data-group="${value}" aria-pressed="${value===group}">${label}</button>`).join('');
  const cards=rows.map(o=>({o,id:o.id.slice(5)}))
    .filter(({id})=>selected ? s.parts.includes(id)&&!s.slots.includes(id) : group==='all'||section(id)===group)
    .sort((a,b)=>Number(s.slots.includes(b.id))-Number(s.slots.includes(a.id)))
    .map(({o,id})=>{
      const p=PARTS[id], inUse=s.slots.includes(id);
      const swap=selected && menu.find(x=>x.id==='swap.'+selected+'.'+id);
      const action=swap||o;
      const disabled=action.disabled;
      const usage=p.uses?p.cost+' crew · '+chargeLimit(s,p.id)+' per fight'+(s.etched?.includes(id)?' · Pearl':''):'Passive';
      return `<button class="fitting ${inUse?'installed':''}" data-order="${action.id}" ${disabled?'disabled':''}>
        ${insignia(p)}<strong>${p.name}</strong><small>${usage}</small><span>${p.text}</span><b>${action.hint}</b></button>`;
    }).join('');
  return `<h3>Fittings · ${s.slots.length}/${limit}</h3>
    <div class="fleet-slots">${slotBar}</div>
    ${selected?`<p><b>${name}</b> · ${PARTS[selected].text} Choose another owned card to swap.</p>
      <div class="fleet-grid"><button data-order="part.${selected}">Remove ${name}</button><button data-clear-slot>Cancel</button></div>`
      :'<p>Choose a slot to change it. Active cards refill each fight. Passive fittings are always in effect.</p>'}
    ${selected?'<div class="sea-title">Available replacements</div>':'<div class="locker-filter">'+tabs+'</div>'}
    <div class="fleet-grid">${cards||(selected?'<p>No spare fittings.</p><button data-group="market">Visit market</button>':'<p>No fittings in this group.</p>')}</div>`;
}
