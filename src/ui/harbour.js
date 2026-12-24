/** Lantern Isle's own page, and what its buildings add to the others: the
 * officers under Crew and on a beach, the pilots and the bench at sea, and
 * the line at a dock that says the island can be mended. Only the campaign
 * loads this. The pictures are named in css/harbour.css.
 * `buildingPanel` draws one building from its row of harbourPlan. It needs
 * nothing of the dock: any host that runs a button's data-order can show it. */
import { mateText } from '../bells/shipText.js';
import { portName } from '../data/archipelago.js';
import { OFFICERS, drills, mate, shoreMate } from '../data/company.js';
import { works } from '../data/harbourLevels.js';
import { benchShut, harbourPlan, pilotCalls, pilotShut, readyRepair } from '../systems/harbour.js';
import { maxHull } from '../systems/naval.js';
import { cleared } from '../world/seaChart.js';
import { buttons, face } from './fleetParts.js';

const many=(n,one)=>n+' '+one+(n===1?'':'s');
const matching=(menu,kind)=>menu.filter(o=>o.id.startsWith(kind+'.'));

/** The tab. A chain opens the first repairs, so it waits for one, as the
 * rest of the yard waits for a dock. */
export const harbourKnown=s=>s.chains>0 || s.season>0 || !!s.harbour;

function repair({order,verb,text,cost,short,missing,locked,ready}) {
  return `<p>${text}</p><button data-order="${order}" ${ready?'':'disabled'}><strong>${verb}</strong>
    <small>${cost}</small>${locked?`<small>${locked}</small>`:missing?`<small class="harbour-short">${missing} short</small>`:''}</button>${
    !locked && short.drills?'<p class="harbour-how">Each new dock and every fourth win at sea earns a drill.</p>':''}`;
}
// These two second steps take the place of the first. The others add to it.
const WIDER=['forge','chart'];
export function buildingPanel({id,name,level,steps,services,picture,next}) {
  const pips=Array.from({length:steps},(_,i)=>`<i class="${i<level?'done':''}"></i>`).join('');
  const lamp=id==='lamp';
  return `<article class="harbour-card${lamp && !level?' unlit':''}" data-building="${id}">
    <i class="harbour-still" data-still="${picture}" aria-hidden="true"></i>
    <div class="harbour-name"><h4>${name}</h4>
      <span class="harbour-pips" role="img" aria-label="${lamp?(level?'Lit':'Not lit'):level+' of '+many(steps,'repair')+' done'}">${pips}</span>
      ${next?'':`<b>${lamp?'Lit':'Restored'}</b>`}</div>
    ${(WIDER.includes(id)?services.slice(-1):services).map(text=>`<p class="harbour-done">${text}</p>`).join('')}
    ${next?repair(next):''}
  </article>`;
}
/** What there is to spend. */
export const harbourPurse=s=>`<p class="harbour-purse">Aboard · ${s.bank} silver · ${many(s.pearls??0,'pearl')} · ${many(drills(s),'drill')}</p>`;
export function harbourPage(s) {
  return `<div class="harbour-book"><h3>Harbour</h3>
    <p>Repairs here change how you sail. They do not make the ship stronger.</p>
    ${harbourPurse(s)}
    ${harbourPlan(s).map(buildingPanel).join('')}</div>`;
}

/** At another dock: the cheapest repair the purse covers, and the free way
 * home to it. Pilots take no cargo from a dock, so a hold is emptied first. */
export function harbourOffer(s,menu) {
  const next=s.shore!=='harbour' && harbourKnown(s) && readyRepair(s);
  const passage=next && menu.find(o=>o.id==='passage.harbour');
  if(!passage) return '';
  const first=passage.disabled;
  return `<button class="harbour-offer" data-order="${first?'rest':passage.id}" ${first?'':'data-then="harbour"'}>
    <strong>${portName('harbour')} · ${next.verb}, ${next.cost}</strong>
    <small>${first?'Unload first, then take the free passage':'Free passage home'}</small></button>`;
}

/** One first mate does both jobs until the cottages' windows are lit. */
export function officers(s,menu) {
  const list=(kind,text,chosen)=>`<div class="fleet-grid officer-cards">${matching(menu,kind).map(o=>{
    const id=o.id.slice(kind.length+1);
    return face(o,OFFICERS[id].trade,text(id),id===chosen?'installed':'');
  }).join('')}</div>`;
  if(!matching(menu,'ashore').length) return `<div class="sea-title">Choose a first mate</div>
    ${list('mate',id=>mateText(s,id)+'<br>Ashore · '+OFFICERS[id].land,mate(s))}`;
  return `<div class="sea-title">At sea · ${OFFICERS[mate(s)].name}</div>${list('mate',id=>mateText(s,id),mate(s))}
    <div class="sea-title">Ashore · ${OFFICERS[shoreMate(s)].name}</div>${list('ashore',id=>OFFICERS[id].land,shoreMate(s))}`;
}
/** With the roofs mended, the same choice beside the ship on any beach. */
export const beachOfficers=(s,menu)=>cleared(s,s.shore) || !matching(menu,'mate').length?'':
  `<details class="legend shore-officers"><summary>Change officers · ${OFFICERS[shoreMate(s)].name} ashore</summary>${officers(s,menu)}</details>`;

/** The pilots, for a captain who has the chart room. `order` is the one
 * dock they go to, or null when there is a choice or a refusal. */
export function pilotCall(world,s) {
  if(!works(s,'chart')) return null;
  const why=pilotShut(s),docks=pilotCalls(world,s);
  if(why || !docks.length) return {why:why??'You are lying off your nearest dock.',docks:[]};
  const [near]=docks,any=works(s,'chart')>1;
  return {docks,order:any?null:near.id,to:any?many(docks.length,'dock'):near.label,hint:any?'':near.hint};
}
/** Worth a place on the map's own row: someone will come, and there is a
 * hold or a hull to bring in. */
export function pilotOrder(world,s) {
  const call=(s.cargo>0 || s.hull<maxHull(s)) && pilotCall(world,s);
  return call && call.docks.length?call:null;
}
export function pilotPage(world,s) {
  const call=pilotCall(world,s);
  return `<h3>Call a pilot</h3><p>${call?.why??'They row out and bring the ship in. You keep your cargo.'}</p>
    <div class="fleet-grid">${buttons(call?.docks??[])}<button data-tab="view">Look to sea</button></div>`;
}
/** Beside Field repair, wherever that is offered at sea. */
export function harbourAtSea(world,s) {
  if(s.shore) return '';
  const call=pilotCall(world,s),shut=benchShut(s),rows=[];
  const row=(attrs,name,hint,off)=>rows.push(`<button class="harbour-order" ${attrs} ${off?'disabled':''}><strong>${name}</strong><small>${hint}</small></button>`);
  if(call) row(call.order?`data-order="${call.order}"`:'data-tab="pilot"','Call a pilot',call.why??[call.to,call.hint].filter(Boolean).join(' · '),!!call.why);
  if(works(s,'forge') && s.bells) row('data-crew-deck','Captain’s deck',shut??(works(s,'forge')>1?'Swap cards':'Once this voyage'),!!shut);
  if(works(s,'forge')>1) row('data-tab="locker"','Fittings','Swap gear',false);
  return rows.join('');
}
/** Pages opened at sea that no tab of the chart leads to. */
export const openAtSea=(s,page)=>!s.shore && (page==='pilot' && works(s,'chart')>0 || page==='locker' && works(s,'forge')>1);
