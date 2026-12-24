/** The first page at a dock: what sank you, what to do next, and what your
 * silver will buy. Everything else has a page of its own. */
import { saveLine } from './voyageSave.js';
import { canTune } from '../bells/tuning.js';
import { fittedDeck } from '../bells/armoury.js';
import { hullOf } from '../data/shipyard.js';
import { hasDock } from '../systems/firstChain.js';
import { maxHull } from '../systems/naval.js';
import { deckButton } from './crewOrders.js';
import { dockHulls } from './shipwright.js';
import { lookoutButton } from './lookout.js';
import { lastWatchPanel } from './lastWatch.js';
import { coastBook, departure, seaOpened } from './firstChain.js';
import { seaTale } from './seaTale.js';
import { affordLine } from './afford.js';
import { harbourOffer } from './harbour.js';
import { buttons, prizeRow, text } from './fleetParts.js';

/** Unload and repair, when there is anything to do, saying what it will do. */
function repair({ship:s,player},menu) {
  const o=menu.find(o=>o.id==='rest'),hurt=maxHull(s)-s.hull,fix=hurt || s.damage.some(Boolean);
  if(!o || !fix && !s.cargo && player.health>=player.maxHealth) return '';
  const label=fix?s.cargo?'Repair &amp; unload':'Repair':s.cargo?'Unload':'Rest the crew';
  const gains=[hurt?'+'+hurt+' hull':fix?'Mends the damage':'',s.cargo?s.cargo+' cargo → silver':'',player.health<player.maxHealth?'Heals you':''];
  return `<button data-order="rest"><strong>${label}</strong><small>${gains.filter(Boolean).join(' · ')}</small></button>`;
}

export function dockPage({game,options,sighting},menu) {
  const {world:w,ship:s}=game;
  // The task card asks for a tuned card on the first coast alone, so that is
  // where it is lit (ui/reachTask.js). Later it is one more thing to do here.
  const boss=menu.find(o=>o.id==='boss'),tune=!s.chains && !s.season && canTune(s) && !fittedDeck(s).tuned;
  const plot=departure(game,!tune);
  const deck=deckButton(s,w.shipping.bells,tune);
  // Nothing sailed yet: a ship to choose, somewhere to go, and the deck.
  if (s.bells && !options.showAll && !hasDock(s) && !s.miles && !s.kills) return `<div class="first-dock">${dockHulls(s,menu,true)}
    <div class="fleet-grid">${plot}${deck}</div></div>
    <p class="save-line">${text(saveLine(options.saveStatus?.()))} Export a file from the Log for a copy to keep.</p>`;
  const sailed=s.miles || s.season;
  const face=boss?`<button ${tune?'':'class="coast-course" '}data-order="boss"><strong>${boss.label}</strong><small>${boss.hint}</small></button>`:'';
  return `${seaOpened(game)}${lastWatchPanel(s,true)}
    ${sailed?'<h3>'+hullOf(s).name+'</h3>':dockHulls(s,menu)}
    <div class="fleet-grid">${face}${tune?'':plot}${tune?deck:''}${repair(game,menu)}${tune?plot:''}
      ${buttons(menu.filter(o=>o.id==='cast'),boss || plot || tune?'':'cast')}</div>
    ${affordLine(s,menu)||harbourOffer(s,menu)}${prizeRow(s)}
    ${tune?'':'<div class="fleet-grid">'+deck+'</div>'}
    ${boss?lookoutButton(s,sighting()):''}
    ${sailed?dockHulls(s,menu):''}
    ${s.miles?coastBook(game)+seaTale(game,s.chains):''}
    <div class="fleet-grid">${buttons(menu.filter(o=>o.id==='season'))}</div>`;
}
