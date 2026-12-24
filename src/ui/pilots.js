import { prowText } from '../bells/shipText.js';
import { SEAS, inText, portName } from '../data/archipelago.js';
import { BEACON_HUSH, beaconRange, burning } from '../world/seaWeather.js';
import { FIGUREHEADS, CONVOYS, nextConvoy, convoyStart, destination, routeOf, tenderHull } from '../data/convoys.js';

export function convoyLead(s,menu,buttons) {
  if (!s.convoy) return '';
  const c=s.convoy;
  const defend=menu.filter(o=>o.id==='defend');
  return `<div class="convoy-lead">
    <strong>${CONVOYS[c.sea][c.rank][0]} · ${c.stage+1}/${routeOf(c).length}</strong>
    <span>Tender ${c.hp}/${tenderHull(c)}</span>
    ${defend.length?buttons(defend):'<button data-dest="'+destination(c)+'">Plot for '+inText(portName(destination(c)))+'</button>'}</div>`;
}

/** Banner and figurehead share a page in the tabs. */
export const colours=(tab,on)=>`<div class="fleet-grid page-pair">${[['banners','Banners'],['prows','Figureheads']].map(([id,name])=>id===on?'<button disabled aria-current="page">'+name+'</button>':tab(id,name)).join('')}</div>`;

export function pilots(s,menu,buttons,tab) {
  const matches=type=>menu.filter(o=>o.id.startsWith(type+'.'));
  return `<h3>Pilot passage</h3>
    <p>The pilots are wanderers whose lanterns went out on the stair. They sleep in their boat at Lantern Isle and row out when you call.</p>
    <p>Each fallen guardian opens three convoys. Deliver the tender for a stronger figurehead and a beacon at the final mooring.
    Within ${beaconRange(s)} nm, the light keeps squalls and pursuit away and lowers Wake by ${BEACON_HUSH} per mile.</p>
    <p>${s.convoy?'Finish the escort or release the convoy under Convoys to use pilot passage.':
      'Unload before taking a free passage between secure anchorages.'}</p>
    <div class="fleet-grid">${buttons(matches('passage')) || (s.convoy?'':'<p>Secure another island first.</p>')}</div>`;
}

export function escorts(s,menu,buttons,tab) {
  return `<h3>Convoys</h3>${tab('prows','View figureheads')}
    <p>Joining takes you to the start port. Cast off and defend the tender near each landing.
    ${s.bells?'Leave one crew free or build 3 guard each turn to shield it.':'Cover its blue lane or spend one crew to signal it.'} Your crew can repair your ship at cleared anchorages between fights.
    If the tender falls, the route starts over.</p>
    ${s.convoy?'<p>Current escort · '+CONVOYS[s.convoy.sea][s.convoy.rank][0]+' · next stop '+inText(portName(destination(s.convoy)))+'</p>'+buttons(menu.filter(o=>o.id==='abandon')):''}
    ${SEAS.map((sea,i)=>{
      const run=nextConvoy(s,i);
      const n=s.delivered?.[i]??0;
      return `<div class="legend"><div class="sea-title">${sea.name} · ${n}/3</div>
        ${run?`<p><b>${run[0]}</b> · ${run[1]}</p>
        <p>${[convoyStart(i),...run[2]].map(portName).join(' → ')}</p>
        <p>${FIGUREHEADS[i][0]} · Rank ${n+1} · ${n?'Unlock carving':'Free figurehead'}<br>
        ${burning(s,{sea:i,rank:n})?'The beacon is already lit':'Light the beacon'} at ${inText(portName(run[2].at(-1)))}.</p>
        ${buttons(menu.filter(o=>o.id==='escort.'+i))}`:'All three routes secured.'}</div>`;
    }).join('')}`;
}

export function prows(s,menu,buttons,tab) {
  return `<h3>Figureheads</h3>${colours(tab,'prows')}
    <p>Mount one carving at a time. It travels with you between hulls and leaves every fitting slot free.</p>
    ${FIGUREHEADS.map(([name],i)=>{
      const desc=n=>prowText(s,i,n);
      const rank=s.carvings?.[i]??0;
      return `<div class="legend"><div class="sea-title">${name} · ${rank}/3</div>
        <p>${SEAS[i].name} · ${desc(rank||1)}</p>
        ${rank && rank<3?'<p>Next · '+desc(rank+1)+'</p>':''}
        <div class="fleet-grid">${buttons(menu.filter(o=>o.id==='prow.'+i||o.id==='carve.'+i))}</div></div>`;
    }).join('')}`;
}
