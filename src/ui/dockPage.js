/** The first page at a dock: what to do next, and what she carries. */
import { saveLine } from './voyageSave.js';
import { fittingText } from '../bells/shipFit.js';
import { mateText, prowText } from '../bells/shipText.js';
import { canTune } from '../bells/tuning.js';
import { fittedDeck } from '../bells/armoury.js';
import { SEAS, portName } from '../data/archipelago.js';
import { PARTS, hullOf } from '../data/shipyard.js';
import { OFFICERS, drills, mate } from '../data/company.js';
import { BANNERS } from '../data/banners.js';
import { destination, FIGUREHEADS } from '../data/convoys.js';
import { hasDock } from '../systems/firstChain.js';
import { deckButton } from './crewOrders.js';
import { seaBrief } from './seaRules.js';
import { launchButton } from './launch.js';
import { dockHulls } from './shipwright.js';
import { lookoutButton } from './lookout.js';
import { stationsButton } from './stations.js';
import { lastWatchPanel } from './lastWatch.js';
import { signalButton } from './signals.js';
import { coastBook, departure, seaOpened } from './firstChain.js';
import { seaTale } from './seaTale.js';
import { harbourOffer } from './harbour.js';
import { buttons, tab, text } from './fleetParts.js';

export function dockPage({game,options,sighting},menu) {
  const {world:w,ship:s}=game;
  const boss=menu.find(o=>o.id==='boss'),tune=canTune(s) && !fittedDeck(s).tuned;
  const plot=departure(game,!tune);
  // Nothing sailed yet: a ship to choose, somewhere to go, and the deck.
  if (s.bells && !options.showAll && !hasDock(s) && !s.miles && !s.kills) return `${dockHulls(s,menu,true)}
    <div class="fleet-grid">${plot}${deckButton(s,w.shipping.bells)}</div>
    <p class="save-line">${text(saveLine(options.saveStatus?.()))} Export a file from the Log for a copy to keep.</p>`;
  return `${seaOpened(game)}${dockHulls(s,menu)}
    <div class="fleet-grid">${boss?`<button ${tune?'':'class="coast-course" '}data-order="boss"><strong>${boss.label}</strong><small>${boss.hint}</small></button>`:''}${plot}${buttons(menu.filter(o=>o.id==='cast' || o.id==='rest' && !plot || o.id==='refit'&&!o.disabled),boss || plot || tune?'':'cast')}
    ${deckButton(s,w.shipping.bells)}
    ${tab('locker','Fittings · '+s.slots.length+'/'+hullOf(s).slots)}${tab('systems','Systems')}</div>
    ${harbourOffer(s,menu)}
    ${lastWatchPanel(s,true)}
    ${s.miles?coastBook(game)+seaTale(game,s.chains)+signalButton(game):''}
    ${plot?'<div class="fleet-grid">'+buttons(menu.filter(o=>o.id==='rest'))+'</div>':''}
    ${seaBrief(s.convoy?.sea??s.chains,null,s)}
    ${launchButton(s)}${stationsButton(s)}${lookoutButton(s,sighting())}
    ${s.chains?'<p>'+tab('escorts',s.convoy?'Next · '+portName(destination(s.convoy)):'Escort a convoy')+' '+tab('prows','Figureheads')+'</p>':''}
    ${s.prow!=null?'<p><b>'+FIGUREHEADS[s.prow][0]+'</b> · '+prowText(s,s.prow,s.carvings[s.prow])+'</p>':''}
    <div class="sea-title">First mate · ${OFFICERS[mate(s)].name}${s.banner!=null?' · '+BANNERS[s.banner].name:''}</div>
    <p>${mateText(s,mate(s))} ${drills(s)>0 ? 'You have '+drills(s)+' crew drills.':''}</p>
    <div class="sea-title">On board</div>${s.slots.map(id=>'<p class="log-line"><b>'+PARTS[id].name+'</b> · '+fittingText(s,id)+'</p>').join('')}
    <p>${SEAS[Math.min(5,s.chains)].lore}</p>
    <div class="fleet-grid">${tab('progress','Regional charts')}<button data-export>Export campaign</button></div>
    <p class="save-line">${text(saveLine(options.saveStatus?.()))} Export a file for a copy to keep.</p>`;
}
