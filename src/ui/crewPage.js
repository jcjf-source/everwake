/** The company's pages: first mate, banners, and the drills that hone or cut a card. */
import { bannerText, mateText } from '../bells/shipText.js';
import { SEAS } from '../data/archipelago.js';
import { OFFICERS, drills, mate, renown, landingRules, landingRank } from '../data/company.js';
import { bannerRank, honours } from '../data/banners.js';
import { deckSize } from '../systems/deck.js';
import { launchButton } from './launch.js';
import { stationsButton } from './stations.js';
import { buttons, face, tab } from './fleetParts.js';

const matching=(menu,prefix)=>menu.filter(o=>o.id.startsWith(prefix+'.'));

export function crewPage(s,menu) {
  const rank=renown(s), perks=landingRules(s);
  return `<h3>Company · Rank ${rank}/6</h3>
    <p>Every port and naval win builds experience. The launch can bring rank ${landingRank(s)} ashore.</p>
    ${launchButton(s)}
    <p>Start with ${perks.startWard} Ward · Guard +${perks.guardPlus} · Block +${perks.blockPlus} · Glow +${perks.glowStart} · Basic attack Burn ${perks.attackBurn}</p>
    <div class="fleet-grid">${tab('hone','Hone cards · '+drills(s))}${tab('cut','Cut cards')}</div>
    <div class="sea-title">Ship banners · ${s.honours?.length??0} oaths kept</div>
    ${tab('banners','Choose a banner')}
    ${s.bells?'':stationsButton(s)}
    <div class="sea-title">Choose a first mate</div>
    <div class="fleet-grid">${matching(menu,'mate').map(o=>{
      const key=o.id.slice(5), person=OFFICERS[key];
      return face(o,person.trade,mateText(s,key)+'<br>Ashore · '+person.land,key===mate(s)?'installed':'');
    }).join('')}</div>`;
}

export function bannersPage(s,menu) {
  return '<h3>Ship banners</h3><p>Search an island before engaging its sentries to swear an oath. Keep one, three and six oaths in the same sea to raise a banner’s rank. Only one can fly.</p>'+
    tab('crew','Back to crew')+'<div class="fleet-grid">'+matching(menu,'banner').map((o,i)=>{
      const rank=bannerRank(s,i);
      return face(o,SEAS[i].name+' · '+honours(s,i)+'/7',bannerText(s,i,rank||1),s.banner===i?'installed':'');
    }).join('')+'</div>';
}

/** `mode` is hone or cut. */
export function drillsPage(game,menu,mode) {
  const {ship:s}=game;
  return `<h3>${deckSize(game)} cards · ${drills(s)} drills</h3>
    <p>Each new outpost and every fourth naval victory earns a drill.
    ${mode==='hone'?'Spend one to hone every copy for this expedition. The improved effect is shown.':'Spend one to remove one copy from your expedition deck.'}</p>
    <div class="fleet-grid">${tab('crew','Back to crew')}${mode==='hone'?tab('cut','Cut cards'):tab('hone','Hone cards')}</div>
    <div class="sea-title">${mode==='hone'?'Hone a card':'Cut a card'}</div>
    <div class="fleet-grid">${buttons(matching(menu,mode)) || '<p>No eligible cards.</p>'}</div>`;
}
