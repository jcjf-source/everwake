/** The first chain's panel for the five seas after it: what to look for from
 * the water, the lamps, and each island's closing line once it is yours.
 * What a keeper left in a fortress goes with the other keepers' notes, in the
 * first coast's book (firstChain.js), so that the six read together. */
import { SEA_TALES } from '../data/seaTales.js';
import { STORIES } from '../data/islandStories.js';
import { SEAS, REGIONS, docksNeeded, flagship, portName, withThe } from '../data/archipelago.js';
import { cleared, mooring } from '../world/seaChart.js';
import { hexDistance } from '../world/hex.js';
import { moored, progressIn } from '../systems/fleet.js';
import { lamps } from './firstChain.js';

function lead(game,id,line) {
  const {ship:s,world:w}=game;
  const distance=hexDistance(s.at,mooring(w,id));
  const away=!s.shore || moored(game);
  const hint=s.shore===id?'Open island':!away?'Walk to dock':(s.shore?'Cast off &amp; plot':'Plot a course')+' · ~'+distance+' nm';
  return `<button class="coast-course" data-lead="${id}.3" ${away || s.shore===id?'':'disabled'}>
    <strong>${portName(id)}</strong><span>${line}</span><small>${hint}</small></button>`;
}

const told=id=>{
  return `<div class="coast-entry"><b>${portName(id)}</b><p>${STORIES[id].close}</p></div>`;
};

/** What the panel says now, from the docks held and never from a saved step. */
export function taleLine(s,sea) {
  const tale=SEA_TALES[sea],end=REGIONS[sea].at(-1);
  if(s.chains>sea) return tale.end;
  if(cleared(s,end)) return 'Challenge '+withThe(SEAS[sea].boss)+' from '+withThe(portName(end))+' dock.';
  return progressIn(s,sea)>=docksNeeded(sea)?tale.fortress:tale.open;
}

export function seaTale(game,sea,log=false) {
  const {ship:s}=game,tale=SEA_TALES[sea];
  if(!s.bells || !tale || sea>s.chains) return '';
  const row=REGIONS[sea],done=sea<s.chains;
  const docks=row.filter(id=>!flagship(id) && cleared(s,id)).length,need=docksNeeded(sea);
  const ready=progressIn(s,sea)>=need;
  // A dock names the next one or two. The log keeps every line, found or not.
  const ahead=Object.entries(tale.leads).filter(([id])=>!cleared(s,id));
  if(!done && ready && !cleared(s,row.at(-1))) ahead.unshift([row.at(-1),'The chain runs ashore here.']);
  const leads=(log?ahead:ahead.slice(0,ready?1:2)).map(([id,line])=>lead(game,id,line));
  const found=log?row.filter(id=>cleared(s,id)).map(told).join(''):'';
  const body=`<p>${taleLine(s,sea)}</p>${found}
    ${leads.length?'<div class="tale-leads">'+leads.join('')+'</div>':''}
    ${log?'':'<button class="coast-log" data-tab="log">Read the log</button>'}`;
  return done?`<details class="coast-book"><summary>${tale.title} · ${docks}/${row.length-1}</summary>${body}</details>`:
    `<section class="coast-book"><div class="coast-head"><strong>${tale.title}</strong>${lamps(Math.min(need,docks),need)}
      <span>${Math.min(need,docks)}/${need}</span></div>${body}</section>`;
}

/** Every sea reached so far, the latest first. The first coast has its own book. */
export const seaTales=game=>SEA_TALES.map((_,i)=>i).reverse().map(i=>seaTale(game,i,true)).join('');
