/** The captain's log: how far the voyage has come, and what it has left behind. */
import { playtest, saveLine } from './voyageSave.js';
import { beacons } from '../world/seaWeather.js';
import { objective } from '../systems/fleet.js';
import { LOST_GEAR } from '../bells/salvage.js';
import { modOwned } from '../bells/armoury.js';
import { questCount, lanternLog } from './islandJobs.js';
import { timeLog } from './seaLog.js';
import { lookoutButton } from './lookout.js';
import { lastWatchPanel } from './lastWatch.js';
import { signalButton } from './signals.js';
import { coastBook } from './firstChain.js';
import { seaTales } from './seaTale.js';
import { lightList } from './seaPage.js';
import { buttons, tab, text } from './fleetParts.js';

export function journal({game,options,sighting},menu) {
  const {world:w,ship:s}=game;
  const count=(n,label)=>n+' '+label+(n===1?'':'s');
  return `<h3>Captain’s log</h3><p>${objective(s)}</p>
    ${signalButton(game)}
    ${seaTales(game)}${coastBook(game,true)}
    ${lookoutButton(s,sighting())}
    <div class="fleet-summary">Tide ${s.season+1} · ${s.miles} nm · ${count(s.kills,'naval win')} · ${count(s.contracts,'contract')} · ${count(s.losses,'rescue')}</div>
    <p>${s.visits.length-1}/42 islands visited · ${s.sites.length}/168 sites cleared · ${s.chains}/6 chains broken · ${count(s.victories,'Leviathan')} slain</p>
    <div class="fleet-grid">${tab('progress','Regional charts')}
    ${tab('stories','Island stories · '+questCount(s)+'/6')}
    ${s.bells?tab('salvage','Lost gear · '+LOST_GEAR.filter(m=>modOwned(s,m)).length+'/'+LOST_GEAR.length):''}
    <button data-export>Export campaign</button>
    ${s.finished?tab('dawn','Replay the first morning'):''}
    ${s.chains?tab('sever','Replay chain '+s.chains):''}
    ${playtest() && s.shore==='harbour'?'<button data-trial>Skiff trial</button>':''}${buttons(menu.filter(o=>['tow','season','abandon'].includes(o.id)))}</div>
    ${lanternLog(s)}${timeLog(s)}${lastWatchPanel(s)}
    <p>${beacons(w,s).length}/18 beacons lit. Visit Pilots at any secure dock to escort a tender.</p>
    ${lightList(game)}
    <p>Each sea awards a prize for breaking its first blockade and another for defeating seven marked patrols.</p>
    ${s.flotsam?'<p>Salvage · '+s.flotsam.cargo+' cargo is still afloat. Cast off and plot for your wreck. The next cargo wreck will replace it.</p>':''}
    <p class="save-line">${text(saveLine(options.saveStatus?.()))} Export campaign for a copy to keep. Menu → Import save loads it again.</p>
    ${s.reports.map(note=>'<p class="log-line">'+text(note)+'</p>').join('')}`;
}
