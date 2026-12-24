/** The captain's log: the story so far, and on its own page the voyage in figures. */
import { playtest, saveLine } from './voyageSave.js';
import { beacons } from '../world/seaWeather.js';
import { objective } from '../systems/fleet.js';
import { LEGENDS, legendId } from '../data/legends.js';
import { questCount, lanternLog } from './islandJobs.js';
import { timeLog } from './seaLog.js';
import { lastWatchPanel } from './lastWatch.js';
import { coastBook } from './firstChain.js';
import { seaTales } from './seaTale.js';
import { tabShown } from './fleetTabs.js';
import { buttons, tab, text } from './fleetParts.js';

export function storyPage(game) {
  const {ship:s}=game;
  const found=LEGENDS.filter((_,i)=>s.taken.includes(legendId(i))).length;
  return `<h3>Captain’s log</h3><p>${objective(s)}</p>
    ${seaTales(game)}${coastBook(game,true)}${lanternLog(s)}
    <div class="fleet-grid">${tab('stories','Promises kept · '+questCount(s)+'/6')}
    ${tabShown(s,'legends')?tab('legends','Legends found · '+found+'/6'):''}</div>`;
}

export function recordPage({game,options},menu) {
  const {world:w,ship:s}=game;
  const count=(n,label)=>n+' '+label+(n===1?'':'s');
  return `<h3>Record</h3>
    <div class="fleet-summary">Tide ${s.season+1} · ${s.miles} nm · ${count(s.kills,'naval win')} · ${count(s.contracts,'contract')} · ${count(s.losses,'rescue')}</div>
    <p>${s.visits.length-1}/42 islands visited · ${s.sites.length}/168 sites cleared · ${s.chains}/6 chains broken · ${count(s.victories,'Leviathan')} slain · ${beacons(w,s).length}/18 beacons lit</p>
    <p class="save-line">${text(saveLine(options.saveStatus?.()))} Export campaign for a copy to keep. Menu → Import save loads it again.</p>
    <div class="fleet-grid"><button data-export>Export campaign</button>
    ${s.finished?tab('dawn','Replay the first morning'):''}
    ${s.chains?tab('sever','Replay chain '+s.chains):''}
    ${playtest() && s.shore==='harbour'?'<button data-trial>Skiff trial</button>':''}</div>
    ${timeLog(s)}${lastWatchPanel(s)}
    ${s.reports.map(note=>'<p class="log-line">'+text(note)+'</p>').join('')}
    <div class="fleet-grid">${buttons(menu.filter(o=>o.id==='tow'))}</div>`;
}
