import { fittingText } from '../bells/shipFit.js';
import { LEGENDS, hasClue, legendId, revealed } from '../data/legends.js';
import { SEAS, inText, portName } from '../data/archipelago.js';
import { PARTS } from '../data/shipyard.js';
import { moored } from '../systems/fleet.js';
import { LOST_GEAR, gearLeads } from '../bells/salvage.js';
import { modOwned } from '../bells/armoury.js';

function lead(game,id,label) {
  const {ship:s}=game;
  const local=s.shore===id.split('.')[0];
  const docked=!s.shore || moored(game);
  const sign=local?'Open island':!s.shore?'Plot course':docked?'Cast off':'Return to ship first';
  return `<button data-lead="${id}" ${local||docked?'':'disabled'}><strong>${label}</strong><small>${sign}</small></button>`;
}

export function lostGearBook(game) {
  const s=game.ship;
  const current=LOST_GEAR.findLast(m=>m.sea<=s.chains && !modOwned(s,m));
  return `<h3>Lost gear</h3><p>Search the supplies ashore and salvage the wreck at sea in either order.
    Wrecks add 15 Wake. At a secure dock, open Captain’s deck → Armoury → Treasures to fit your find.</p>`+
    LOST_GEAR.map(m=>{
      const owned=modOwned(s,m);
      if(!owned && m.sea>s.chains) return `<p class="log-line">${m.name} · Reach ${inText(SEAS[m.sea].name)}</p>`;
      const steps=gearLeads(s,m);
      const progress=owned?'Recovered':steps.filter(t=>t.done).length+'/2';
      const buttons=steps.map(t=>owned || t.done?`<p class="log-line">✓ ${t.label}</p>`:lead(game,t.id,t.label)).join('');
      return `<details class="legend" ${current===m?'open':''}><summary>${m.name} · ${progress}</summary>
        <p>${SEAS[m.sea].name} · ${m.story}</p><p><b>${m.effect}</b></p><div class="leads">${buttons}</div></details>`;
    }).join('');
}

export function legendBook(game,tale) {
  const {ship:s}=game;
  return '<h3>Legends of the Reach</h3><p>Gather the clues in any order. Follow the star to take a unique fitting for your ship.</p>'+
    LEGENDS.map((legend,i)=>{
      if (i>s.chains) return '<p class="log-line">'+legend.title+' · Reach '+inText(SEAS[i].name)+'</p>';
      const mark=legendId(i), part=PARTS[legend.reward];
      const done=s.taken.includes(mark);
      const progress=legend.steps.filter(([id])=>hasClue(s,id)).length;
      const steps=legend.steps.map(([id,line])=>{
        if (hasClue(s,id)) return '<p class="log-line">✓ '+line+'</p>';
        const [port,kind]=id.split(/[.-]/);
        const what=id.includes('.') ? (kind==='0'?'Search supplies':'Secure dock') : (kind==='3'?'Salvage wreck':'Hunt patrol');
        return lead(game,id,what+' · '+portName(port));
      }).join('');
      return `<details class="legend" ${i===(tale??Math.min(s.chains,5))&&!done?'open':''}>
        <summary>${legend.title} · ${done?'Recovered':progress+'/3'}</summary>
        <p>${legend.start}</p><div class="leads">${steps}</div>
        ${done?'<p>'+legend.end+'</p>':revealed(s,i)?lead(game,mark,'✦ '+legend.target):''}
        <p><b>${part.name}</b> · ${fittingText(s,part.id)}</p></details>`;
    }).join('');
}
