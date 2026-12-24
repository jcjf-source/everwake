import { COAST_END, COAST_LINES, COAST_MORNING, KEEPER_NOTES } from '../data/keeperNotes.js';
import { portName } from '../data/archipelago.js';
import { cleared } from '../world/seaChart.js';
import { coastPorts, coastRoutes, nextLandfall, nextSite, onCoast, sentriesToGo } from '../systems/firstChain.js';
import { atYard } from '../systems/fleet.js';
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

export function departure(game) {
  const {ship:s}=game;
  if(!onCoast(s) || s.bounty || s.convoy) return '';
  if(coastPorts(s).length && s.miles) return '';
  const first=nextLandfall(game);
  return first?`<button class="coast-course" data-landfall="${first.id}"><strong>Cast off &amp; plot</strong>
    <small>${first.name} · ~${first.distance} nm</small></button>`:'';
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
  const count=Math.min(4,ports);
  const title=s.chains?'Chain broken':count===4?'The Sunken Crown':'The missing keepers';
  const text=s.chains?s.finished?COAST_MORNING:COAST_END:
    cleared(s,'crown')?'Challenge the Keeper of the Shoals from the Crown dock.':COAST_LINES[count];
  const canLeave=!s.shore || atYard(game);
  const routes=canLeave && !s.chains && (log || !departure(game))?coastRoutes(game).filter(r=>r.distance).slice(0,log?6:2):[];
  const notes=log && s.sites.filter(id=>id.endsWith('.3')).map(id=>keeperEntry(s,id.split('.')[0])).join('');
  const launch=s.shore?'Cast off &amp; plot':'Plot a course';
  const head=`<div class="coast-head"><strong>${title}</strong>${lamps(count,4)}<span>${count}/4</span></div>`;
  const body=`<p>${text}</p>${!count?'<p>Choose any four islands. Break the blockade, beat a sentry, then the last guard ashore.</p>':''}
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
  const task=n===0?'Search for supplies or take the harder oath':
    n===3?'Beat the last guard to open the dock':
    'Beat the sentry'+(sentriesToGo(s)===1?', then the last guard':'');
  return `<div class="coast-next"><b>${mission[n].name}</b> · ${task}.</div>`;
}
