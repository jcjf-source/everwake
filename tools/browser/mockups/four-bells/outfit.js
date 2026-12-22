import { HULLS } from '../../../../src/data/hulls.js';
import { HULL_TRAITS, crewFor } from '../../../../src/bells/crossing.js';
import { art } from './art.js';
import { portrait } from './profiles.js';
import { face } from './hand.js';
import { RARITY } from '../../../../src/bells/patterns.js';
import { choices, equipment, sourceFor } from '../../../../src/bells/equipment.js';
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

function shipPicker(s) {
  const ship=HULLS[s.hullId];
  const arrow=(step,text,glyph)=>{
    const other=HULLS[cycleHull(s,step).hullId].name;
    return `<button data-step="${step}" aria-label="${text} ship · ${other}" title="${other}">${glyph}</button>`;
  };
  return `<div class="vesselArt">
    ${arrow(-1,'Previous','‹')}${portrait(ship.id)}
    <span>${ship.health} hull<br>${crewFor({...s,round:1}).length} crew</span>
    ${arrow(1,'Next','›')}
  </div>`;
}

function column(part,kit,draft) {
  const {type,name,style,cards}=part;
  const fixed=type==='hull';
  const label=fixed?'Fixed pair':'Ship default';
  return `<section id="mount-${type}" class="mount from-${type}" aria-label="${RARITY[type]}">
    <div class="sourceHeading">
      <small>${RARITY[type]}</small>
      ${fixed || draft[type]==null?`<span>${label}</span>`:
        `<button data-stock="${type}" aria-label="Use each ship’s default ${type}">Use default</button>`}
    </div>
    <h3>${name}</h3>
    ${fixed?shipPicker(draft):
      `<div class="mountOptions" role="group" aria-label="Choose ${type}">
        ${choices(type).map(p=>`<button data-${type}="${p.id}" aria-pressed="${part===p}"
          title="${names(p.cards,kit)}" aria-label="${p.name} · ${names(p.cards,kit)}">
          ${art(icons[p.id])}<span>${p.name}</span></button>`).join('')}
      </div>`}
    <div class="pair">
      ${cards.map(({id})=>`<button data-inspect="${id}" aria-label="Inspect ${kit[id].name}">${face(id,kit)}</button>`).join('')}
    </div>
    <p>${fixed?HULL_TRAITS[part.id]:style}</p>
  </section>`;
}

// Compute the opening through the real seeded deal. Viewing or comparing
// choices never advances the voyage's seed or touches the battle in progress.
export function outfitPanel(draft,kit) {
  const parts=equipment(draft);
  const {hand}=deal(pack(draft));
  const lead=draft.lead??'ship';
  const shuffle=draft.opening?.length===0;
  const summary=baseCards(draft).map(id=>kit[id].name).join(' · ');
  return `<div id="mounts">${parts.map(p=>column(p,kit,draft)).join('')}</div>
    <div class="opening">
      <div class="openingTitle">
        <h3>Opening hand</h3>
        ${shuffle?'<small>Shuffled</small>':`<div id="leadChoice" role="group" aria-label="Opening priority">
          <button data-lead="ship" aria-pressed="${lead==='ship'}">Ship first</button>
          <button data-lead="orders" aria-pressed="${lead==='orders'}">Orders first</button>
        </div>`}
      </div>
      <div id="openingList" role="group" aria-label="Your first five cards">${hand.map(key=>{
        const card=kit[kind(key)],origin=sourceFor(card);
        const tag=origin?.name??(card.rarity==='signature'?'Signature':card.rarity==='legendary'?'Legend':
          draft.opening?.includes(key)?'Prize':'Order');
        return `<button data-inspect="${card.id}" class="from-${origin?.type??card.rarity}">
          ${art(card.icon)}<span><em>${tag}</em>${card.name}</span><strong>${card.cost}</strong></button>`;
      }).join('')}</div>
    </div>
    <button id="chooseOrders"><b>Six orders</b><span>${summary}</span><strong>Edit orders ›</strong></button>`;
}
