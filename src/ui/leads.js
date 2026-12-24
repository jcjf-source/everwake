/** One list of where to sail, nearest first: the islands, lights, dives,
 * legends, promises and contracts that used to have a page each. Every kind
 * keeps its page for the details, one tap behind its row. A row sets the
 * course, and casts off first at a dock. */
import { LEGENDS, hasClue, legendId, revealed } from '../data/legends.js';
import { SEAS, REGIONS, docksNeeded, flagship, inText, portName, regionOf } from '../data/archipelago.js';
import { QUESTS, earned, progressAt } from '../data/islandQuests.js';
import { SIGNAL_LIST } from '../data/seaSignals.js';
import { CONVOYS, destination } from '../data/convoys.js';
import { LOST_GEAR, gearLeads } from '../bells/salvage.js';
import { modOwned } from '../bells/armoury.js';
import { availableMarks, cleared, mooring } from '../world/seaChart.js';
import { waterAt } from '../world/seaRegions.js';
import { hexDistance } from '../world/hex.js';
import { moored, objective, progressIn } from '../systems/fleet.js';
import { charted } from '../systems/seaSignals.js';
import { hasDock } from '../systems/firstChain.js';
import { FOES } from '../systems/naval.js';
import { questCount } from './islandJobs.js';
import { goal } from './firstChain.js';
import { lightList } from './seaPage.js';
import { tabShown } from './fleetTabs.js';

const KINDS={island:['Islands','Island'],light:['Lights','Light'],dive:['Dives','Dive'],legend:['Legends','Legend'],story:['Stories','Story'],contract:['Contracts','Contract']};
const PAGE={island:'ports',light:'signals',dive:'dives',legend:'legends',gear:'salvage',story:'stories'};
const NEAR=5;

/** The sea a captain is in, or the one that is next. */
export const seaOf=({world:w,ship:s})=>Math.min(s.chains,5,s.shore==='harbour'?s.chains:s.shore?regionOf(s.shore):waterAt(w,s));

/** What a missing find asks for: supplies or a dock ashore, a wreck or a patrol at sea. */
function step(id) {
  const [port,n]=id.split(/[.-]/),name=portName(port);
  return id.includes('.')?(n==='0'?'Supplies on ':'The dock on ')+inText(name):(n==='3'?'Wreck off ':'Patrol off ')+inText(name);
}

/** Everything still to sail for, nearest first. */
export function leads(game) {
  const {world:w,ship:s}=game,rows=[];
  const marks=new Map(w.chart.marks.map(m=>[m.id,m]));
  const at=id=>id.includes('.')?mooring(w,id.split('.')[0]):marks.get(id).at;
  const add=(kind,id,sea,name,what,more={})=>rows.push({kind,id,sea,name,what,distance:hexDistance(s.at,at(id)),page:PAGE[kind],...more});
  const nearest=ids=>ids.reduce((a,b)=>hexDistance(s.at,at(b))<hexDistance(s.at,at(a))?b:a);
  const open=availableMarks(w,s);
  REGIONS.forEach((ports,sea)=>{
    if(sea>s.chains) return;
    for(const id of ports) {
      if(flagship(id) && progressIn(s,sea)<docksNeeded(sea)) continue;
      if(!cleared(s,id)) add('island',id+'.3',sea,portName(id),s.taken.includes(id)?'Open beach':FOES[marks.get(id).kind].name);
      else if(!s.sites.includes(id+'.0')) add('island',id+'.0',sea,portName(id),'Supplies left ashore');
    }
  });
  if(s.bells) for(const m of w.chart.marks) {
    if(m.type==='signal' && m.sea<=s.chains && !s.signals?.[m.id] && charted(game,m)) add('light',m.id,m.sea,m.name,'A light on the water',{tale:m.sea});
  }
  for(const m of open) if(m.type==='dive') add('dive',m.id,m.sea,portName(m.port),'Wreck to dive');
  if(hasDock(s) || !s.bells) {
    LEGENDS.forEach((legend,i)=>{
      const mark=legendId(i);
      if(i>s.chains || s.taken.includes(mark)) return;
      if(revealed(s,i)) return add('legend',mark,i,legend.target,legend.title+' · All clues found',{tale:i});
      const left=legend.steps.map(([id])=>id).filter(id=>!hasClue(s,id) && marksOpen(s,id)),id=left.length && nearest(left);
      if(id) add('legend',id,i,legend.title,'Clue '+(legend.steps.filter(([x])=>hasClue(s,x)).length+1)+'/3 · '+step(id),{tale:i});
    });
    if(s.bells) for(const item of LOST_GEAR) {
      if(item.sea>s.chains || modOwned(s,item)) continue;
      const left=gearLeads(s,item).filter(t=>!t.done).map(t=>t.id);
      if(left.length) add('legend',nearest(left),item.sea,item.name,(3-left.length)+'/2 · '+step(nearest(left)),{page:PAGE.gear});
    }
    for(const q of QUESTS) {
      if(q.region>s.chains || earned(s,q)) continue;
      const {choice,step:n,haul}=progressAt(s,q);
      const stops=[!choice || q[choice].route[n]?q.ruin+'.0':'',haul?'':q.deep+'.0'].filter(Boolean);
      if(stops.length) add('story',nearest(stops),q.region,q.title,'Promise · '+portName(nearest(stops).split('.')[0]));
    }
  }
  if(s.bounty) add('contract',s.bounty,marks.get(s.bounty).sea,FOES[marks.get(s.bounty).kind].name,'Your contract',{page:'bounties'});
  if(s.convoy) add('contract',destination(s.convoy)+'.3',s.convoy.sea,CONVOYS[s.convoy.sea][s.convoy.rank][0],'Your convoy · '+portName(destination(s.convoy)),{page:'escorts'});
  return rows.sort((a,b)=>a.distance-b.distance);
}
// A flagship's own finds wait for its beach like everything else on it.
const marksOpen=(s,id)=>{
  const port=id.split(/[.-]/)[0];
  return !flagship(port) || progressIn(s,regionOf(port))>=docksNeeded(regionOf(port));
};

/** `scout` is the lookout's button, for a captain at a dock with a fight ahead. */
export function leadsPage(game,kind,home,scout='') {
  const {ship:s}=game,all=leads(game),sea=seaOf(game);
  const ready=!s.shore || moored(game);
  const kinds=Object.keys(KINDS).filter(k=>all.some(r=>r.kind===k));
  const filter=kinds.includes(kind)?kind:'all';
  const verb=s.shore?'Cast off':'Plot';
  const row=r=>{
    const here=!!s.shore && r.id.split('.')[0]===s.shore && r.id.includes('.');
    const away=here?'On this island':!ready?'Walk to your ship first':verb+' · ~'+r.distance+' nm';
    // A dock's work has its own page only where there is a dock.
    const page=['bounties','escorts'].includes(r.page) && !home?null:r.page;
    return `<div class="sea-lead"><button data-lead="${r.id}" ${here || ready?'':'disabled'}><small>${KINDS[r.kind][1]}</small>
      <strong>${r.name}</strong><span>${r.what}</span><small>${away}</small></button>
      ${page?`<button class="lead-more" data-tab="${page}" ${r.tale!=null?'data-tale="'+r.tale+'"':''} aria-label="More about ${r.name}">›</button>`:''}</div>`;
  };
  const rows=all.filter(r=>filter==='all' || r.kind===filter);
  const near=rows.filter(r=>r.sea===sea),rest=near.slice(NEAR);
  const fold=(title,list)=>list.length?`<details class="legend lead-fold"><summary>${title} · ${list.length}</summary>${list.map(row).join('')}</details>`:'';
  const next=goal(game);
  const wreck=s.flotsam && ready?`<div class="sea-lead"><button data-wreck><small>Yours</small><strong>Your wreck</strong>
    <span>${s.flotsam.cargo} cargo still afloat</span><small>${verb} · ~${hexDistance(s.at,s.flotsam.at)} nm</small></button></div>`:'';
  const chip=(id,name)=>`<button data-kind="${id}" aria-pressed="${id===filter}">${name}</button>`;
  const book=(id,name)=>tabShown(s,id)?`<button data-tab="${id}">${name}</button>`:'';
  return `<h3>Leads</h3><p>${objective(s)}</p>
    ${next && ready?`<button class="coast-course lead-next" data-landfall="${next.id}"><strong>${s.shore?'Cast off &amp; plot':'Plot'} · ${next.name}</strong>
      <small>Your next goal · ~${next.distance} nm</small></button>`:''}
    ${scout}${ready?'':'<p>Walk back to your ship to set a course.</p>'}
    ${kinds.length>1?`<div class="lead-kinds" role="group" aria-label="Show">${chip('all','All')}${kinds.map(k=>chip(k,KINDS[k][0])).join('')}</div>`:''}
    <div class="sea-title">${SEAS[sea].name}</div>
    ${wreck}${near.slice(0,NEAR).map(row).join('') || (wreck?'':'<p>Nothing left to find in this sea.</p>')}
    ${fold('More in '+inText(SEAS[sea].name),rest)}
    ${SEAS.map((x,i)=>i===sea?'':fold(x.name,rows.filter(r=>r.sea===i))).join('')}
    ${filter==='light' || filter==='all'?lightList(game):''}
    <div class="sea-title">All of each kind</div>
    <div class="fleet-grid lead-books">${book('ports','Islands')}
      ${s.bells?book('signals','Lights · '+Object.keys(s.signals??{}).length+'/'+SIGNAL_LIST.length):''}
      ${book('dives','Dives')}${book('legends','Legends · '+LEGENDS.filter((_,i)=>s.taken.includes(legendId(i))).length+'/6')}
      ${s.bells?book('salvage','Lost gear · '+LOST_GEAR.filter(m=>modOwned(s,m)).length+'/'+LOST_GEAR.length):''}
      ${book('stories','Island stories · '+questCount(s)+'/6')}${book('progress','Regional charts')}</div>`;
}
