/** The pages for the water: the chart's orders, the islands and the beacons.
 * `panel` is what ui/fleet.js has in hand: {game, options, way, sighting, prompt}. */
import { waterAt } from '../world/seaRegions.js';
import { seaBrief } from './seaRules.js';
import { beacons, beaconRange, BEACON_HUSH } from '../world/seaWeather.js';
import { hexDistance, hexEquals } from '../world/hex.js';
import { port, cleared } from '../world/seaChart.js';
import { SEAS, REGIONS, docksNeeded, inWords, regionOf, flagship } from '../data/archipelago.js';
import { stranded } from '../data/wanderers.js';
import { moored, progressIn } from '../systems/fleet.js';
import { FOES } from '../systems/naval.js';
import { convoyLead } from './pilots.js';
import { chaseOrder } from './sailing.js';
import { courseLabel, seaWatch } from './seaOutlook.js';
import { deepSailing } from '../world/seaLanes.js';
import { readingWater } from './seaGuide.js';
import { lookoutButton } from './lookout.js';
import { signalButton } from './signals.js';
import { harbourAtSea } from './harbour.js';
import { buttons, prizeRow, text } from './fleetParts.js';

export function islands(game) {
  const {world:w,ship:s}=game,dock=s.shore && moored(game);
  const picks = [port(w,'harbour'),...REGIONS.flat().map(id=>port(w,id))];
  return SEAS.map((sea,i)=>{
    const places=picks.filter(p=>regionOf(p.id)===i);
    const open=i<=s.chains;
    return `<div class="sea-title" style="color:${sea.colour}">${i+1} · ${sea.name} · ${progressIn(s,i)}/7</div>
      <p>${text(sea.lore)}</p>${seaBrief(i,null,s)}<div class="fleet-grid">${places.map(p=>{
        const need=flagship(p.id) && progressIn(s,i)<docksNeeded(i);
        const guard=w.chart.marks.find(m=>m.id===p.id);
        const label=cleared(s,p.id) ? 'Safe anchorage' : !open ? 'Sealed' : need ? 'Needs '+inWords(docksNeeded(i))+' docks'
          : s.taken.includes(p.id) ? 'Open beach' : FOES[guard.kind].name;
        const ally=stranded(s,p.id);
        return `<button ${s.shore?'data-lead="'+p.id+'.3"':'data-dest="'+p.id+'"'} ${!open || need || s.shore && !dock && s.shore!==p.id ? 'disabled':''}><strong>${flagship(p.id)?'◆ ':''}${p.name}</strong>
          <small>${label} · ${hexDistance(s.at,p.landing.water)} nm away</small>
          ${w.chart.inland[p.id]?'<small>'+w.chart.inland[p.id].name+'</small>':''}
          ${ally && open ? '<small>Unlit lantern'+(s.visits.includes(p.id)?' · '+ally.name:'')+'</small>' : ''}</button>`;
      }).join('')}</div>`;
  }).join('')+(s.chains===6&&!s.finished ? '<button data-lead="abyss" '+(s.shore && !dock?'disabled':'')+'>The Black Abyss · Leviathan</button>' : '');
}

export function lightList(game) {
  const {world:w,ship:s}=game;
  const lights=beacons(w,s);
  if (!lights.length) return '';
  const distance=b=>hexDistance(b.at,s.at);
  const dock=s.shore && !moored(game);
  const lead=b=>{
    const here=s.shore===b.id || !s.shore && !distance(b);
    const action=here?'Here':dock?'Walk to the ship':s.shore?'Cast off & plot':'Plot course';
    return `<button data-lead="${b.id}.light" ${here || dock?'disabled':''}><strong>${b.name}</strong>
      <small>${distance(b)} nm · ${action}</small></button>`;
  };
  return `<details class="legend coast-lights"><summary>Beacon routes</summary>
    <p>Within ${beaconRange(s)} nm of a lit mooring, lose ${BEACON_HUSH} Wake per mile. No squalls or pursuit.
    Patrols and blockades still fight. Powder can still call a breach while the Leviathan lives.</p>
    <div class="fleet-grid">${lights.sort((a,b)=>distance(a)-distance(b)).map(lead).join('')}</div></details>`;
}

export function courseButton(crossing) {
  if (!crossing) return '';
  const {other,harm}=crossing.water;
  const label=courseLabel(crossing);
  return `<button class="sail-leg" data-sail ${label.startsWith('Risk')?'data-risk':''}>${label==='Sail'?'Sail on the map':label}
    <small class="${harm || crossing.intercept?'alert':''}">${crossing.detail}</small></button>`+
    (other?`<button data-bypass>${other.label}<small>${other.cost || 'Compare courses'}${other.returnTo?' · On the map':''}</small></button>`:'');
}

export const contacts=menu=>menu.filter(o=>o.id==='land'||o.id==='recover'||o.id.startsWith('mark.'));

function watch(game) {
  const {world:w,ship:s}=game;
  if(!deepSailing(s)) return '';
  const {chase,wash}=seaWatch(w,s);
  const offer=chase && !chase.near && chaseOrder(game,chase);
  return `${wash?'<p class="alert">'+wash+'</p>':''}
    ${offer?`<button data-intercept="${chase.target.id}">Intercept ${chase.name} · ${chase.bearing}
      <small>${offer.late?'Flare will be out':chase.payout?'Save '+chase.target.cutter.name+' · '+chase.payout:'Hunting beyond the patrols'}</small></button>`:''}
    <details class="legend"><summary>Reading the water</summary>${readingWater()}</details>`;
}

export function seaPage({game,way,sighting,prompt},menu) {
  const {world:w,ship:s}=game;
  const here=w.islands.find(i=>hexEquals(i.landing.water,s.at));
  const contact=contacts(menu);
  const crossing=way();
  const steer=courseButton(crossing);
  const arrival=crossing?.arrival;
  const study=crossing?.lookout || contact.some(o=>o.id.startsWith('mark.'));
  return `<h3>${here?.name ?? 'At sea'}</h3>
    ${prizeRow(s)}${convoyLead(s,menu,buttons)}
    <div class="fleet-grid">${buttons(contact)}${steer}
      ${!steer && !contact.length ? '<button data-tab="leads">Choose destination</button>':''}
      <button data-tab="view">Look to sea</button>
      ${buttons(menu.filter(o=>o.id==='kit'||o.id==='rig'))}${harbourAtSea(w,s)}</div>
    ${signalButton(game)}
    ${watch(game)}
    ${study?lookoutButton(s,sighting()):''}
    ${seaBrief(arrival?.sea??waterAt(w,s),arrival,s)}
    <p>${prompt || (steer ? 'Gold shows your course to the first stop. Dark patches are squalls.' : 'Choose an island or tap the water for a longer passage. Drag to pan.')}</p>
    ${s.bounty ? '<button data-mark="'+s.bounty+'">Track bounty</button>' : ''}
    ${s.flotsam && !contact.some(o=>o.id==='recover')?'<button data-wreck>Plot for your wreck · '+s.flotsam.cargo+' cargo</button>':''}
    ${!s.kills ? '<button data-dest="gulls">Plot for Gull Rock</button>' : ''}
    <div class="fleet-grid">${buttons(menu.filter(o=>o.id==='tow'))}</div>`;
}
