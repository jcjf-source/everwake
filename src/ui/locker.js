import { PARTS, hullOf, chargeLimit } from '../data/shipyard.js';

const categories=[
  ['Diving bell','#91f2da','M2 20H22M4 20L6 9Q12 0 18 9L20 20M12 3V1M9 13A3 3 0 1 0 15 13A3 3 0 1 0 9 13',Object.values(PARTS).filter(p=>p.sunken).map(p=>p.id)],
  ['Harpoon','#9ad9cd','M3 21L19 5M12 5L21 3L19 12L15 9L12 5M3 14L10 21',['barb','double','lens','flare','hook','graft','siphon']],
  ['Ordnance','#ffad84','M5 16L2 11L17 3L20 9L12 13M5 19H22M8 14A3 3 0 1 0 8 20A3 3 0 1 0 8 14Z',['mortar','spark','relic','salt','reload','ram','sun']],
  ['Defence','#9dd6ff','M12 2L21 6V11Q21 17 12 22Q3 17 3 11V6ZM12 6V18M7 11H17',['oak','ward','brace','anchor','ribs','net','mirror','chainmail']],
  ['Repairs','#c2dd95','M4 4L10 10L7 13L2 8ZM17 3L21 7L7 21L3 17ZM14 14L21 21',['patch','saw','coral','quench','doctor']],
  ['Seamanship','#eac3ff','M12 2V16H3L12 3M15 6L21 16H15ZM2 19H22L18 22H6Z',[]],
];

function insignia(p) {
  const [name,tone,path]=categories.find(row=>row[3].includes(p.id))??categories.at(-1);
  return `<div class="part-type" style="color:${tone}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>${name}</div>`;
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
