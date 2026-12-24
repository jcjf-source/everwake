/** Which pages of the ship's dialog a captain has, and under which tab
 * (ui/fleet.js). A page keeps its own id wherever it stands. */
import { HULLS } from '../data/shipyard.js';
import { drills, mate } from '../data/company.js';
import { hasDock } from '../systems/firstChain.js';
import { harbourKnown, openAtSea } from './harbour.js';

// Until the first dock is won most of the yard is no use, so its tabs wait for
// it. Whatever a captain already owns, from an older save or a tide before,
// keeps its page. The menu's "Show everything" holds nothing back.
const crew=s=>drills(s)>0 || !!s.trained || !!s.launch || mate(s)!=='bryn' || !!s.honours?.length || !!s.recruits?.length;
const convoys=s=>!!s.convoy || !!s.delivered?.some(Boolean);
const carved=s=>s.prow!=null || !!s.carvings?.some(Boolean);
const OWNS={
  ships:s=>s.fleet.some(i=>HULLS[i].price) || s.refits?.some(Boolean),
  systems:s=>Object.values(s.ranks).some(Boolean),
  locker:s=>s.parts.length>3,
  crew,launch:crew,hone:crew,
  pilots:s=>convoys(s) || carved(s),
  bounties:s=>!!s.bounty || s.contracts>0,
  legends:s=>s.taken.some(id=>id.startsWith('legend-')),
  dives:s=>!!s.bell || s.pearls>0 || !!s.etched?.length || s.sites.some(id=>id.endsWith('.0')),
};
// And these wait for something to put on them, first dock or not.
const LATER={
  harbour:harbourKnown,
  escorts:s=>s.chains>0 || s.season>0 || convoys(s),
  banners:s=>s.chains>0 || s.season>0 || !!s.honours?.length || s.banner!=null || carved(s),
};
export const tabShown=(s,id,showAll=false)=>{
  if(showAll || !s.bells) return true;
  if(LATER[id]) return LATER[id](s);
  return hasDock(s) || !OWNS[id] || OWNS[id](s);
};

/** A tab, its name, and the pages on it in order. The first one opens. */
const LOG=[['leads','Leads'],['log','Story'],['record','Record']];
const DOCK=[
  ['Dock',[['deck','Dock']]],
  ['Harbour',[['harbour','Harbour']]],
  ['Island',[['island','Island']]],
  ['Ship',[['locker','Fittings'],['systems','Systems'],['ships','Hulls']]],
  ['Crew',[['crew','Mates'],['launch','Landing'],['hone','Drills'],['banners','Colours']]],
  ['Work',[['bounties','Contracts'],['escorts','Convoys'],['pilots','Passage']]],
  ['Log',LOG],
];
/** Lantern Isle, where it is drawn in 3D: the same pages, by the place they
 * are done at (ui/isleHome.js). A building has a page of its own too,
 * `isle-` and its id, which opens from the building. */
const HOME=[
  ['Pier',[['deck','Dock'],['bounties','Contracts']],'boat'],
  ['Shipyard',[['ships','Hulls'],['systems','Systems']],'yard'],
  ['Workshop',[['locker','Fittings']],'forge'],
  ['Charts',[['leads','Leads'],['escorts','Convoys'],['pilots','Passage']],'chart'],
  ['Light',[['signals','Lights']],'beacon'],
  ['Cottages',[['crew','Mates'],['launch','Landing'],['hone','Drills'],['banners','Colours']],'refuge'],
  ['Hearth',[['log','Story'],['record','Record']],'fire'],
];
const BUILT=['yard','forge','chart','beacon','refuge'];
const homeTabs=(s,shown,mode)=>HOME.map(([name,pages,place])=>({name,place,pages:pages.filter(([id])=>shown(id) && (id!=='signals' || hasDock(s)))}))
  .filter(t=>t.pages.length || BUILT.includes(t.place) && (harbourKnown(s) || mode==='isle-'+t.place));
/** The place's tab for this captain, or undefined while there is nothing to do there. */
export const homeTab=(s,place,showAll=false)=>homeTabs(s,id=>tabShown(s,id,showAll),'').find(t=>t.place===place);
const SEA=[['Chart',[['deck','Chart']]],['Leads',[['leads','Leads']]],['Log',LOG.slice(1)]];
const BEACH=[['Island',[['island','Island']]],['Log',LOG]];
/** A page opened from another keeps that one's place in the tabs. */
const UNDER={prizes:'deck',stations:'systems',cut:'hone',prows:'banners',progress:'leads',ports:'leads',signals:'leads',
  legends:'leads',salvage:'leads',dives:'leads',stories:'leads',lookout:'leads'};
const CARDS=['signals','salvage'];

/** Where `mode` stands: the tabs, the one it is on, its page there, and the
 * page to show, which is another one when this captain cannot open it. */
export function shelf(s,mode,{yard,showAll=false,home=false}) {
  // A building's page needs the island. Without it, the page of all of them.
  if(!home && mode.startsWith('isle-')) mode='harbour';
  // A button on a page may lead to one whose tab still waits for a dock.
  const shown=id=>tabShown(s,id,showAll) || yard && id===mode && !!OWNS[id];
  const tabs=home?homeTabs(s,shown,mode):(!s.shore?SEA:yard?DOCK:BEACH).map(([name,pages])=>({name,pages:pages.filter(([id])=>shown(id))}))
    .filter(t=>t.pages.length && t.name!==(s.shore==='harbour'?'Island':'Harbour'));
  if(home) {
    const place=mode.startsWith('isle-') && tabs.find(t=>'isle-'+t.place===mode);
    if(place) return {tabs,tab:place,page:mode,mode};
    if(mode==='harbour' && shown(mode)) return {tabs,tab:tabs[0],page:mode,mode};
  }
  const find=id=>tabs.find(t=>t.pages.some(([page])=>page===id));
  // Lantern Isle's help at sea stands under the chart it is called from.
  const under=id=>openAtSea(s,id)?'deck':home && hasDock(s) && id==='signals'?id:UNDER[id]??id;
  const page=under(mode);
  const known=find(page) && (shown(mode) || openAtSea(s,mode)) && (s.bells?mode!=='stations':!CARDS.includes(mode));
  const open=known || mode==='view' && !s.shore?mode:tabs[0].pages[0][0];
  const base=under(open);
  return {tabs,tab:find(base),page:base,mode:open};
}

/** The tabs along the top. Log keeps its old name for the page it opens on. */
export const topTabs=({tabs,tab})=>tabs.map(t=>{
  const id=t.pages[0][0];
  return `<button data-tab="${t.name==='Log'?'log':id}" ${t.name==='Log'?'data-open="'+id+'"':''} ${t===tab?'aria-current="page"':''}>${t.name}</button>`;
}).join('');
/** The pages on this tab, at the head of each of them. A building's own page (`isle-…`) names even a single one. */
export const pageTabs=({tab,page,mode})=>!tab?.pages.length || tab.pages.length<2 && page===tab.pages[0][0]?'':
  `<nav class="page-tabs" aria-label="${tab.name}">${tab.pages.map(([id,name])=>
    `<button data-tab="${id}" ${id===page?'aria-current="'+(id===mode?'page':'true')+'"':''}>${name}</button>`).join('')}</nav>`;
