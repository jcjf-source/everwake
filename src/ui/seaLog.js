import { seaBrief } from './seaRules.js';
import { SEAS, REGIONS, portName, flagship, docksNeeded } from '../data/archipelago.js';
import { LEGENDS } from '../data/legends.js';
import { availableMarks, mooring, cleared } from '../world/seaChart.js';
import { moored, progressIn } from '../systems/fleet.js';
import { hexDistance } from '../world/hex.js';
import { FOES } from '../systems/naval.js';
import { activeTime } from '../systems/voyageTime.js';

const actions={guard:'Blockade',hunt:'Patrol',spring:'Shelter',wreck:'Wreck',dive:'Dive'};

function duration(ms) {
  const seconds=Math.floor(ms/1000);
  const hours=Math.floor(seconds/3600), minutes=Math.floor(seconds/60)%60;
  return (hours?hours+'h ':'')+minutes+'m '+seconds%60+'s';
}

export function timeLog(s) {
  const t=s.playtime;
  if (!t) return '';
  const labels=['First dock',...SEAS.map(sea=>sea.boss),'Leviathan'];
  return `<details class="legend voyage-time">
    <summary>Active time · ${duration(activeTime(t))}${t.partial?' · Partial tide':''}</summary>
    <p>Naval combat · ${duration(t.naval)}<br>Land combat · ${duration(t.land)}<br>
    Sailing · ${duration(t.sailing)}<br>Diving · ${duration(t.diving)}<br>
    Ashore and in port · ${duration(t.ashore)}</p>
    ${t.splits.map((value,i)=>value===null?'':'<p class="log-line">'+labels[i]+' · '+duration(value)+'</p>').join('')}
    <p>${t.partial?'Timing started partway through this tide. ':''}Counts time between orders. Hidden tabs and gaps over two minutes are skipped. Your next tide starts a fresh record.</p>
  </details>`;
}

/** Work backwards from the actual discoveries, including hauls made
 * without taking a bounty. A lead chooses a course without spending a leg. */
export function seaLog(game) {
  const {world:w,ship:s}=game;
  const ready=!s.shore || moored(game);
  const open=availableMarks(w,s);
  const taken=new Set([...s.taken,...Object.keys(s.signals??{})]);
  const entries=w.chart.marks.filter(m=>m.type!=='signal' || s.bells);
  const logged=entries.filter(m=>taken.has(m.id));
  const distance=at=>hexDistance(s.at,at);
  function lead(id,name,at) {
    const here=s.shore===id.split('.')[0];
    const hint=here?'Open island':!ready?'Walk to dock':(s.shore?'Cast off':'Plot course')+' · '+distance(at)+' nm';
    return `<button data-lead="${id}" ${here||ready?'':'disabled'}><strong>${name}</strong><small>${hint}</small></button>`;
  }
  return `<h3>Regional charts</h3>
    <p>${logged.length}/${entries.length} sea encounters · ${s.sites.length}/168 island sites</p>
    <p>Choose a lead to plot the nearest unfinished encounter of that kind. From a dock this also casts off. Collect a supply chart to reveal a dive.</p>
    ${SEAS.map((sea,i)=>{
      if (i>s.chains) return '<p class="log-line">'+sea.name+' · Sealed</p>';
      const row=REGIONS[i], ports=progressIn(s,i), need=docksNeeded(i);
      const all=entries.filter(m=>m.sea===i);
      const done=all.filter(m=>taken.has(m.id));
      const pending=open.filter(m=>m.sea===i).sort((a,b)=>distance(a.at)-distance(b.at));
      const unfinished=row.filter(id=>!cleared(s,id) && (!flagship(id) || ports>=need));
      const nearest=ids=>ids.sort((a,b)=>distance(mooring(w,a))-distance(mooring(w,b)))[0];
      const island=nearest(unfinished);
      const cache=nearest(row.filter(id=>!s.sites.includes(id+'.0') && (!flagship(id)||ports>=need)));
      const sites=s.sites.filter(id=>row.includes(id.split('.')[0])).length;
      const beacon=ports>=need && !cleared(s,row.at(-1))?row.at(-1):null;
      const boss=i<s.chains?'Chain broken':sea.boss;
      return `<details class="legend" ${i===Math.min(5,s.chains)?'open':''}>
        <summary>${sea.name} · ${ports}/7 docks</summary>
        ${seaBrief(i,null,s)}
        <p>${boss} · ${done.length}/${all.length} at sea · ${sites}/28 ashore · ${s.delivered?.[i]??0}/3 convoys</p>
        <div class="fleet-grid">
          ${beacon?lead(beacon+'.3','Fortress · '+portName(beacon),mooring(w,beacon)):''}
          ${island && island!==beacon?lead(island+'.3','Island · '+portName(island),mooring(w,island)):''}
          ${cache?lead(cache+'.0','Supplies · '+portName(cache),mooring(w,cache)):''}
          ${Object.entries(actions).map(([type,name])=>{
            const target=pending.find(m=>m.type===type);
            const count=done.filter(m=>m.type===type).length;
            const total=all.filter(m=>m.type===type).length;
            if (!target) return '<p class="log-line">'+name+' · '+count+'/'+total+'</p>';
            return lead(target.id,name+' '+count+'/'+total+' · '+(type==='hunt'?FOES[target.kind].name:portName(target.port)),target.at);
          }).join('')}
          ${s.bells?'<button data-tab="signals" data-tale="'+i+'">Signals · '+done.filter(m=>m.type==='signal').length+'/3</button>':''}
          ${pending.filter(m=>m.type==='legend').map(m=>lead(m.id,LEGENDS[i].target,m.at)).join('')}
        </div></details>`;
    }).join('')}
    ${open.filter(m=>m.type==='abyss').map(m=>lead(m.id,'Face the Leviathan',m.at)).join('')}`;
}
