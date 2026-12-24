import { fittingText } from '../bells/shipFit.js';
import { fittingUsage } from '../bells/shipText.js';
import { bellStatus, airSupply, liftStatus, wreckSeals, symbols, deeper } from '../systems/diving.js';
import { LIFT_AIR, LIFT_WAKE, SUNKEN, wrecksRecovered } from '../data/sunkenGear.js';
import { availableMarks } from '../world/seaChart.js';
import { moored } from '../systems/fleet.js';
import { SEAS, portName } from '../data/archipelago.js';
import { hexDistance } from '../world/hex.js';
import { bellLines, iconOf } from '../render/bellLines.js';

const icon=key=>`<svg aria-hidden="true" viewBox="-19 -19 38 38" style="color:${symbols[key].colour}">${iconOf(key)}</svg>`;
const lanes=['Left','Middle','Right'];

export function diveList(game,menu,buttons) {
  const {world:w,ship:s}=game;
  const dist=m=>hexDistance(s.at,m.at),walk=s.shore && !moored(game);
  const sites=availableMarks(w,s).filter(m=>m.type==='dive').sort((a,b)=>dist(a)-dist(b));
  const bell=menu.find(o=>o.id==='bell');
  const active=menu.filter(o=>o.id.startsWith('etch.'));
  const recover=s.taken.filter(k=>k.startsWith('dive-')).length;
  const finds=SUNKEN.filter(p=>s.parts.includes(p.id)).length;
  return `<h3>Soundings · ${recover}/42 wrecks</h3>
    <div class="bell-yard"><b>${airSupply(s)} air · ${s.pearls??0} pearls</b>${bell?buttons([bell]):''}</div>
    <p>Search supply sites ashore. Lower the bell at a blue triangle. Open both gold seals and reach the bottom to lift a fitting. Each sea has one to find.</p>
    <div class="bell-ledger">${SUNKEN.map(p=>{
      const marks=sites.filter(m=>m.sea===p.sea);
      const have=s.parts.includes(p.id);
      const rebuild=menu.filter(o=>o.id==='rebuild.'+p.id);
      const nearest=sites[0]?.sea===p.sea;
      const tally=wrecksRecovered(s,p.sea);
      const ready=(s.bell??0)>=p.bell;
      if(s.chains<p.sea && !have) return `<div class="bell-sealed">${SEAS[p.sea].name} · Sealed</div>`;
      return `<details ${nearest||rebuild.length?'open':''} style="--sea:${SEAS[p.sea].colour}">
        <summary>${SEAS[p.sea].name} · ${tally}/7
          <small>${p.name} · ${have?'In locker':!ready?'Needs bell '+p.bell:marks.length+' charted'}</small>
        </summary>
        <p>${fittingText(s,p.id)}</p>
        ${rebuild.length?buttons(rebuild):''}
        <div class="fleet-grid">${marks.map(m=>{
          const kit=wreckSeals(w,m).reserve[0][1]-airSupply(s);
          const air=have||!ready?'':kit>5?' · Upgrade bell':kit>0?' · Kit needed':' · No kit needed';
          return `<button data-lead="${m.id}" ${walk?'disabled':''}><strong>${portName(m.port)}</strong>
            <small>${walk?'Walk to your ship first':(s.shore?'Cast off':'Plot')+' · '+dist(m)+' nm'}</small><small>${deeper(m)*10} fathoms${air}</small></button>`;
        }).join('')}</div>
      </details>`;
    }).join('')}</div>
    <div class="sea-title">${finds}/6 fittings recovered · ${sites.length} wrecks charted</div>
    <p>After seven hauls in a sea, the shipyard can rebuild a missed fitting. Inlay your active fittings with pearl for one extra charge per fight.</p>
    ${bell?'<div class="fleet-grid">'+buttons(active)+'</div>':'<p>Return to a secure dock for upgrades.</p>'}`;
}

export function recoveryPlan(stats,status) {
  const {part,owned,ready,keys,missed,short,kit,rated}=status;
  if(owned) return 'In locker · Strongbox at '+stats.rows.length*10+' fathoms';
  if(!rated) return 'Needs bell '+part.bell+' · You can still take the haul';
  if(ready) return 'Seals open · Lift for '+LIFT_AIR+' extra air and +'+LIFT_WAKE+' Wake';
  if(missed || !Number.isFinite(short)) return 'Seal out of reach · Surface for loot or cut free to retry';
  if(short>0) return kit && short<=5?keys+'/2 gold seals · Pump needed for lift':'Short '+short+' air for the lift · Ordinary haul only';
  return keys===2?'Both seals open · Reach the bottom':'Pass through both gold diamonds · '+keys+'/2 seals';
}

function routeOrder(t,stats,status) {
  const active=t.cost<=stats.air;
  const gain=t.cost<0?'+'+(-t.cost)+' air':'−'+t.cost+' air';
  const prize=[t.pearls&&'+'+t.pearls+' pearls',t.noise&&'+'+t.noise+' Wake',t.silver&&'+'+t.silver+' silver'].filter(Boolean);
  const mark=status.owned?'':t.seal?'Seal':status.missed||!status.rated?'':!Number.isFinite(t.lift)?'Miss seal':'';
  const cost=active?t.margin<0?(-t.margin)+' short to rise':t.margin? t.margin+' spare':'Just enough':'Need air';
  return `<button class="bell-choice" style="grid-column:${t.lane+1}" data-order="dive.${t.lane}"
      ${active?'':'disabled'} ${t.seal&&!status.owned?'data-lock':''} ${t.margin<0?'data-risk':''}>
    <b>${lanes[t.lane]}${mark?' · '+mark:''}</b>
    ${icon(t.key)}<strong>${t.title}</strong>
    <span>${gain}${prize.length?' · '+prize.join(' · '):''}</span>
    <small>${cost}</small>
  </button>`;
}

function instrument(stats,s) {
  const air=stats.air;
  const limit=Math.max(airSupply(s)+(s.dive.pumped?5:0),air);
  return `<div class="bell-air ${air<stats.level?'alert':''}">
    <strong>Air ${air}</strong><span>Rise ${stats.level}</span>
    <i role="meter" aria-label="Air" aria-valuemin="0" aria-valuemax="${limit}" aria-valuenow="${air}">
      ${Array.from({length:limit},(_,i)=>`<b class="${i>=air?'empty':i<stats.level?'return':'free'}"></b>`).join('')}
    </i></div>`;
}

export function showDive(game,dialog,menu,buttons,ask) {
  const {world:w,ship:s}=game;
  const stats=bellStatus(w,s);
  const status=liftStatus(s,stats);
  const {part,owned,ready}=status;
  const {level,rows,pearls,silver,noise,mark,paths}=stats;
  const wake=Math.min(99,s.wake+noise);
  const get=sel=>dialog.querySelector(sel);
  const moves=menu.filter(o=>['dive.rise','dive.pump','dive.lift','dive.cut'].includes(o.id));
  const bottom=level===rows.length;
  const cash=`<strong>${pearls} pearls · ${silver} silver</strong><span class="${wake>=70?'alert':''}">Wake ${s.wake}${wake!==s.wake?' → '+wake:''}</span>`;
  get('.bell-map').innerHTML=bellLines(stats,status,s);
  get('.bell-map').toggleAttribute('data-paused',ask==='dive.cut');
  get('.sea-stats').innerHTML=instrument(stats,s);
  const action=ask==='dive.cut'?`<div class="bell-abandon">
      <strong>Leave the haul behind?</strong><p>The wreck stays open. You lose this dive’s pearls and silver.${s.dive.pumped?' The repair kit stays spent.':''}</p>
      <button data-cancel>Stay below</button> <button data-confirm>Cut free</button></div>`:
    `<div class="bell-options">${paths.map(t=>routeOrder(t,stats,status)).join('')}</div>
    <div class="bell-tools">${buttons(moves)}</div>`;
  get('.fleet-pages').innerHTML=`<div class="bell-panel" style="--sea:${SEAS[mark.sea].colour}">
    <div class="bell-port"><h3>${portName(mark.port)}</h3><b>${level*10} fathoms</b></div>
    <div class="bell-take">${cash}</div>
    ${action}
    <div class="bell-prize" ${ready?'data-ready':''}>
      <small>${part.place} · ${fittingUsage(s,part.id)}</small>
      <h4>${part.name}${owned?' · Recovered':''}</h4>
      <p>${fittingText(s,part.id)}</p>
      <i>${part.story}</i>
    </div>
    <p class="bell-guide">Follow the gold diamonds to free the fitting, then reach the strongbox. Reserve ${LIFT_AIR} extra air for the lift and expect ${LIFT_WAKE} Wake.</p>
    <p class="bell-guide">Each row costs one air to rise. The move cost includes the sideways pull. A pump uses one repair kit. Surface to bank the haul and close this wreck. The strongbox at the bottom adds 4 pearls and ${12+3*mark.sea} silver.</p>
    <details><summary>Read the soundings</summary><div class="bell-key">
      ${Object.entries(symbols).map(([key,item])=>`<span>${icon(key)}${item.title}</span>`).join('')}</div></details>
  </div>`;
  get('.sea-context').innerHTML=`<strong>${bottom?'Strongbox recovered':'Row '+level+'/'+rows.length}</strong><span>${recoveryPlan(stats,status)}</span>`;
  get('.sea-orders').innerHTML='';
  if(ask==='dive.cut') {
    get('.bell-abandon [data-cancel]').focus();
  }
}
