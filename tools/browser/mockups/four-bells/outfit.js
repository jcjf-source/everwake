import { grade, QUALITY, sockets, MODS } from '../../../../src/bells/armoury.js';
import { canTune, tuningNote } from '../../../../src/bells/tuning.js';
import { afloat, draftKit } from './workshop.js';
import { shipFit } from '../../../../src/bells/shipFit.js';
import { maxHull } from '../../../../src/systems/naval.js';
import { HULLS } from '../../../../src/data/hulls.js';
import { hullTraits, crewFor } from '../../../../src/bells/crossing.js';
import { orderStyle, orderWork } from '../../../../src/bells/orderCards.js';
import { art } from './art.js';
import { portrait } from './profiles.js';
import { face } from './hand.js';
import { RARITY } from '../../../../src/bells/patterns.js';
import { choices, equipment, sourceFor, HULL_CARDS } from '../../../../src/bells/equipment.js';
import { roleFor, POSTS } from '../../../../src/bells/roles.js';
import { SPECIALISE_WINS } from '../../../../src/bells/progression.js';
import { winsOn } from '../../../../src/data/harbourLevels.js';
import { cycleHull, baseCards, pack } from '../../../../src/bells/loadouts.js';
import { deal, kind } from '../../../../src/bells/deck.js';

const icons={ballista:'harpoon',cannon:'cannon',swivels:'chain',sails:'sail',locker:'repair',winches:'anchor'};
const names=(cards,kit)=>cards.map(c=>kit[c.id].name).join(' + ');

export function gearSummary(s,kit) {
  const [hull,weapon,fitting]=equipment(s);
  return `<span class="hullPair">${art('anchor')} Hull · ${names(hull.cards,kit)}</span>
    <span class="gearNames">${art(icons[weapon.id])} ${weapon.name} ${art(icons[fitting.id])} ${fitting.name} ›</span>`;
}

export function sourceList(s) {
  return equipment(s).map(({type,name})=>`<button class="from-${type}" data-mount="${type}">
    <span>${RARITY[type]}</span>${name} ›</button>`).join('');
}

function shipPicker(s,berth) {
  const ship=HULLS[s.hullId];
  const arrow=(step,text,glyph)=>{
    if(berth) return '';
    const other=HULLS[cycleHull(s,step).hullId].name;
    return `<button data-step="${step}" aria-label="${text} ship · ${other}" title="${other}">${glyph}</button>`;
  };
  const state=berth?{...s,fit:shipFit(berth,s),hp:berth.hull,maxHull:maxHull(berth)}:s;
  return `<div class="vesselArt">
    ${arrow(-1,'Previous','‹')}${portrait(ship.id)}
    <span>${berth?.hull??ship.health} hull<br>${crewFor({...state,round:1}).length} ${s.post?'free + 1 '+POSTS[s.post].name:'crew'}</span>
    ${arrow(1,'Next','›')}
  </div>`;
}

function column(part,kit,draft,berth) {
  const {type,name,style,cards}=part;
  const fixed=type==='hull';
  const label=fixed?'Fixed pair':berth?QUALITY[grade(berth,part.id)]:'Ship default';
  return `<section id="mount-${type}" class="mount from-${type}" aria-label="${RARITY[type]}">
    <div class="sourceHeading">
      <small>${RARITY[type]}</small>
      ${fixed && berth?`<button id="tuneHull">${draft.tuned?'Change tuning':'Tune a hull card'} ›</button>`:fixed || berth || draft[type]==null?`<span>${label}</span>`:
        `<button data-stock="${type}" aria-label="Use each ship’s default ${type}">Use default</button>`}
    </div>
    <h3>${name}</h3>
    ${fixed?shipPicker(draft,berth):
      `<div class="mountOptions" role="group" aria-label="Choose ${type}">
        ${choices(type).filter(p=>!berth || !afloat(berth) || grade(berth,p.id)>=0).map(p=>berth && grade(berth,p.id)<0?
          `<button data-shop="${p.id}" class="unowned" title="Buy ${p.name} in the armoury">${art(icons[p.id])}<span>${p.name} ›</span></button>`:
          `<button data-${type}="${p.id}" aria-pressed="${part===p}"
          title="${names(p.cards,kit)}" aria-label="${p.name} · ${names(p.cards,kit)}">
          ${art(icons[p.id])}<span>${p.name}</span></button>`).join('')}
      </div>`}
    <div class="pair">
      ${cards.map(({id})=>`<button data-inspect="${id}" aria-label="Inspect ${kit[id].name}">${face(id,kit)}</button>`).join('')}
    </div>
    <p>${fixed?hullTraits(draft):draft.cardOrders?orderStyle(part):style}</p>
  </section>`;
}

// Compute the opening through the real seeded deal. Viewing or comparing
// choices never advances the voyage's seed or touches the battle in progress.
export function outfitPanel(draft,kit,berth) {
  const parts=equipment(draft);
  const deck=pack(draft);
  const {hand}=deal(deck);
  const draws=berth?hand.length-deck.opening.length:0;
  const lead=draft.lead??'ship';
  const shuffle=draft.opening?.length===0;
  const summary=baseCards(draft).map(id=>kit[id].name).join(' · ');
  const role=roleFor(draft.hullId,draft.role);
  const wins=berth?winsOn(berth,draft.hullId):0;
  return `${berth && draft.tuned?`<button id="specialise"><b>${role?.name??'Ship roles'}</b>
    <span>${role?POSTS[draft.post].name+' · −1 crew on '+orderWork(draft.post):wins<SPECIALISE_WINS?wins+'/'+SPECIALISE_WINS+' wins on this hull':'Choose a hull card and a crew post'}</span>
    <strong>Compare roles ›</strong></button>`:''}
    <div id="mounts">${parts.map(p=>column(p,kit,draft,berth)).join('')}</div>
    ${berth?`<button id="editSockets" data-shop="upgrades"><b>Treasures · ${draft.mods.length}/${sockets(berth)}</b>
      ${draft.mods.map(id=>MODS.find(m=>m.id===id).name).join(' · ')||'No treasures fitted'}<strong>Armoury ›</strong></button>`:''}
    <div class="opening">
      <div class="openingTitle">
        <h3>${draws?'Opening hand · '+draws+' drawn at sea':'Opening hand'}</h3>
        ${shuffle?'<small>Shuffled</small>':`<div id="leadChoice" role="group" aria-label="Opening priority">
          <button data-lead="ship" aria-pressed="${lead==='ship'}">Ship first</button>
          <button data-lead="orders" aria-pressed="${lead==='orders'}">Orders first</button>
        </div>`}
      </div>
      <div id="openingList" role="group" aria-label="Your first five cards">${hand.map((key,i)=>{
        if(berth && i>=deck.opening.length) return `<button disabled class="randomDraw">
          ${art('stars')}<span><em>At sea</em>Draw a card</span></button>`;
        const card=kit[kind(key)],origin=sourceFor(card);
        const tag=card.tuned?'Tuned hull':card.role?role.name:origin?.name??(card.rarity==='signature'?'Signature':card.rarity==='legendary'?'Legend':
          draft.opening?.includes(key)?'Prize':'Order');
        return `<button data-inspect="${card.id}" class="from-${origin?.type??card.rarity}">
          ${art(card.icon)}<span><em>${tag}</em>${card.name}</span><strong>${card.cost}</strong></button>`;
      }).join('')}</div>
    </div>
    <button id="chooseOrders"><b>Six orders</b><span>${summary}</span><strong>Edit orders ›</strong></button>`;
}

export function tuningPanel(ship,draft) {
  const hull=HULL_CARDS[draft.hullId];
  const role=roleFor(hull.id,draft.role);
  const ready=canTune(ship);
  const lead=draft.lead==='orders'?'Orders first keeps your captain’s orders ahead of the hull cards.':role?
    'Ship first deals the tuned card and role card together.':'Ship first deals the tuned card, then the other hull card if there’s room after gear.';
  const options=hull.cards.map(({id})=>{
    const active=draft.tuned===id;
    const kit=draftKit(ship,{...draft,tuned:id});
    const action=!ready?'Secure a dock':active?'Selected · Undo':draft.tuned?'Switch to this card':'Choose this card';
    return `<button data-tune="${id}" aria-pressed="${active}" ${ready?'':'disabled'}>
      <span class="tune-card">${face(id,kit,false,!active)}</span>
      <span class="tune-copy"><span>${tuningNote(id,draft.cardOrders)}</span><strong>${action}</strong></span></button>`;
  }).join('');
  return `<div class="tune-panel">
    <div class="tune-mast">${portrait(hull.id)}<div><small>${hull.name} · Hull cards</small>
    <h3>${ready?'Tune one card':'Open your first dock'}</h3></div></div>
    <p>${role?role.name+' replaces the untuned card. Undo tuning to return to the original pair and release the posted sailor.':ready?'Keep both cards. Save your deck to improve one. Swap for free at any secure dock.':
      'Win a dock on any island to tune a card on each hull for free.'}</p>
    <div class="tune-options">${options}</div>
    <p>${lead} Your six order slots stay free for other cards.</p>
    <button id="backToShip">‹ Ship &amp; gear</button>
    ${ready?`<button id="tuneRole">Compare ship roles ›</button>`:''}
  </div>`;
}
