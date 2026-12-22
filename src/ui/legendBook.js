import { fittingText } from '../bells/shipFit.js';
import { LEGENDS, hasClue, legendId, revealed } from '../data/legends.js';
import { SEAS, portName } from '../data/archipelago.js';
import { PARTS } from '../data/shipyard.js';
import { moored } from '../systems/fleet.js';

export function legendBook(game,tale) {
  const {ship:s}=game;
  function lead(id,label) {
    const local=s.shore===id.split('.')[0];
    const docked=!s.shore || moored(game);
    const sign=local?'Open island':!s.shore?'Plot course':docked?'Cast off':'Return to ship first';
    return `<button data-lead="${id}" ${local||docked?'':'disabled'}><strong>${label}</strong><small>${sign}</small></button>`;
  }
  return '<h3>Legends of the Reach</h3><p>Gather the clues in any order. Follow the star to take a unique fitting for your ship.</p>'+
    LEGENDS.map((legend,i)=>{
      if (i>s.chains) return '<p class="log-line">'+legend.title+' · Reach '+SEAS[i].name+'</p>';
      const mark=legendId(i), part=PARTS[legend.reward];
      const done=s.taken.includes(mark);
      const progress=legend.steps.filter(([id])=>hasClue(s,id)).length;
      const steps=legend.steps.map(([id,line])=>{
        if (hasClue(s,id)) return '<p class="log-line">✓ '+line+'</p>';
        const [port,kind]=id.split(/[.-]/);
        const what=id.includes('.') ? (kind==='0'?'Search supplies':'Secure dock') : (kind==='3'?'Salvage wreck':'Hunt patrol');
        return lead(id,what+' · '+portName(port));
      }).join('');
      return `<details class="legend" ${i===(tale??Math.min(s.chains,5))&&!done?'open':''}>
        <summary>${legend.title} · ${done?'Recovered':progress+'/3'}</summary>
        <p>${legend.start}</p><div class="leads">${steps}</div>
        ${done?'<p>'+legend.end+'</p>':revealed(s,i)?lead(mark,'✦ '+legend.target):''}
        <p><b>${part.name}</b> · ${fittingText(s,part.id)}</p></details>`;
    }).join('');
}
