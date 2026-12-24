import { COAST_END, COAST_LINES, COAST_MORNING, KEEPER_NOTES } from '../data/keeperNotes.js';
import { SEAS, docksNeeded, flagship, inText, inWords, portName, regionOf } from '../data/archipelago.js';
import { cleared } from '../world/seaChart.js';
import { hexDistance, hexEquals } from '../world/hex.js';
import { coastPorts, coastRoutes, nextSite, onCoast, sentriesToGo } from '../systems/firstChain.js';
import { atYard, progressIn } from '../systems/fleet.js';
import { refitProgress } from '../systems/shipyard.js';
import { bearing, nameAt } from './sailing.js';
import { FOES } from '../systems/naval.js';

export function lamps(count,need) {
  return '<span class="coast-lamps" aria-hidden="true">'+Array.from({length:need},(_,i)=>i+1).map(i=>
    '<i class="'+(i<=count?'lit':'')+'"></i>').join('')+'</span>';
}

function course(game,route) {
  const {id,name,open,distance}=route;
  const m=game.world.chart.marks.find(mark=>mark.id===id);
  const watch=open?'Open beach':FOES[m.kind].name;
  return `<button class="coast-course" data-landfall="${id}"><strong>${name}</strong>
    <small>${watch} · ~${distance} nm</small></button>`;
}

/** The next island to take, in any sea: the one the task card names. */
export function nextPort(game) {
  const {world:w,ship:s}=game;
  if(!s.bells || s.bounty || s.convoy || s.finished || s.chains>=SEAS.length) return null;
  const at=bearing(game),island=at && w.islands.find(p=>hexEquals(p.landing.water,at));
  return island && island.id!==s.shore?{id:island.id,name:island.name,at,distance:hexDistance(s.at,at)}:null;
}
/** Where the task card sends a captain, in any sea, as something to sail to:
 * an island by its id, or a mark on the chart. */
export function goal(game) {
  const {world:w,ship:s}=game;
  if(s.finished && !s.bounty && !s.convoy) return null;
  const at=bearing(game);
  if(!at || hexEquals(at,s.at)) return null;
  const place=w.islands.find(p=>hexEquals(p.landing.water,at)) ?? w.chart.marks.find(m=>hexEquals(m.at,at));
  return place && {id:place.id,name:nameAt(w,s,at),at,distance:hexDistance(s.at,at)};
}
/** `lit` unless something at the dock comes first: one beacon to a page. */
export function departure(game,lit=true) {
  const first=game.ship.bells && goal(game);
  return first?`<button ${lit?'class="coast-course" ':''}data-landfall="${first.id}"><strong>Cast off &amp; plot</strong>
    <small>${first.name} · ~${first.distance} nm</small></button>`:'';
}

/** Said once, at the dock where a chain has just fallen: what is new, and where to go. */
export function seaOpened(game) {
  const {ship:s}=game;
  if(!s.bells || s.chains!==1 || s.season || !flagship(s.shore) || regionOf(s.shore) || progressIn(s,1)) return '';
  const {grade,wins,price,goal}=refitProgress(s);
  const news=[goal!==null && wins>=goal && s.chains>=grade?'enlarge your ship for '+price+' silver':'','buy rare gear',
    'mend Lantern Isle','sail '+inText(SEAS[1].name)].filter(Boolean);
  return `<p class="coast-next"><b>The first chain is broken.</b> New: ${news.join(', ')}.</p>`;
}

export function keeperEntry(s,id) {
  const entry=KEEPER_NOTES[id];
  if(!s.bells || !entry || !cleared(s,id)) return '';
  return `<div class="coast-entry"><b>${entry[0]} · ${portName(id)}</b><p>${entry[1]}</p></div>`;
}

// The log keeps each fragment even when the recent reports roll over.
export function coastBook(game,log=false) {
  const {ship:s}=game;
  if(!s.bells || (s.chains && !log)) return '';
  const ports=coastPorts(s).length;
  const need=docksNeeded(0),count=Math.min(need,ports);
  const title=s.chains?'Chain broken':count===need?portName('crown'):'The missing keepers';
  const text=s.chains?s.finished?COAST_MORNING:COAST_END:
    cleared(s,'crown')?'Challenge the Keeper of the Shoals from the Crown dock.':COAST_LINES[count===need?COAST_LINES.length-1:count];
  const canLeave=!s.shore || atYard(game);
  // The dock's lit order already names the first of them.
  const named=log?null:nextPort(game)?.id;
  const routes=canLeave && !s.chains?coastRoutes(game).filter(r=>r.distance && r.id!==named).slice(0,log?6:2):[];
  const notes=log && s.sites.filter(id=>id.endsWith('.3')).map(id=>keeperEntry(s,id.split('.')[0])).join('');
  const launch=s.shore?'Cast off &amp; plot':'Plot a course';
  const head=`<div class="coast-head"><strong>${title}</strong>${lamps(count,need)}<span>${count}/${need}</span></div>`;
  const body=`<p>${text}</p>${!count?'<p>Choose any '+inWords(need)+' islands. Break the blockade, beat a sentry, then the last guard ashore.</p>':''}
    ${routes.length?`<b>${launch}</b><div class="fleet-grid">${routes.map(route=>course(game,route)).join('')}</div>`:''}
    ${log?notes:'<button class="coast-log" data-tab="log">Read the log</button>'}`;
  return s.chains?`<details class="coast-book"><summary>The missing keepers · ${ports}/6</summary>${body}</details>`:
    `<section class="coast-book">${head}${body}</section>`;
}

export function shoreHint(game,mission,dock) {
  const {ship:s}=game;
  if(!onCoast(s)) return '';
  if(cleared(s,s.shore)) {
    return (dock?'':'<button class="coast-course" data-walk="dock">Walk back to your ship</button>');
  }
  const n=nextSite(s);
  const task=n===0?'Search it for supplies':n===3?'Beat the last guard to open the dock':
    'Beat the sentry'+(sentriesToGo(s)===1?', then the last guard':'');
  return `<div class="coast-next"><b>${mission[n].name}</b> · ${task}.</div>`;
}
