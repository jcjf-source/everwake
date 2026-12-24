import { SEAS, withThe } from '../../../../src/data/archipelago.js';
import { commands } from '../../../../src/bells/cards.js';
import { orderStyle } from '../../../../src/bells/orderCards.js';
import { baseCards } from '../../../../src/bells/loadouts.js';
import { equipment, gearOf } from '../../../../src/bells/equipment.js';
import { grade, modOwned, MODS, MOUNTS, QUALITY, sockets, stockOrder, rigOf, fittedDeck, setupFor, shipBook } from '../../../../src/bells/armoury.js';
import { LOST_GEAR, gearLeads } from '../../../../src/bells/salvage.js';
import { shipFit } from '../../../../src/bells/shipFit.js';
import { art } from './art.js';

export function deckChoice(draft) {
  const {signature,legend,mods,lead,role,post}=draft;
  return {...gearOf(draft),signature,legend,mods,lead,cards:baseCards(draft),tuned:draft.tuned??null,
    ...(role?{role,post}:{})};
}

export function openWorkshop(port,library) {
  document.getElementById('game').hidden=true;
  document.body.classList.add('campaign','docked');
  const ship=port.read();
  const deck=fittedDeck(ship);
  const setup={...setupFor(ship,Math.min(5,ship.chains),undefined,deck),mods:deck.mods};
  function save(draft,price) {
    return port.run('outfit',{...deckChoice(draft),price});
  }
  library(setup,rigOf(deck),shipBook(ship),save,'gear',port);
  port.ready();
}

export const draftKit=(s,draft)=>commands(rigOf(draft),{...draft,fit:shipFit(s,draft)});
export const missingGear=(s,preset)=>equipment({...preset,hullId:s.hullId}).slice(1).filter(m=>grade(s,m.id)<0);

// The workshop's bench on Lantern Isle opens the deck at sea. Nothing is sold there.
export const afloat=s=>!s.shore;
function purchase(s,id) {
  if(afloat(s)) return '';
  const order=stockOrder(s,id);
  if(!order) return '';
  if(order.locked) return '<em>Rare · Break the first chain</em>';
  const {step,price}=order;
  const gear=!step && MOUNTS.some(m=>m.id===id);
  const verb=step?'Improve to '+QUALITY[step]:gear?'Buy &amp; fit':'Buy';
  return `<button data-buy="${id}" ${gear?'data-fit':''} data-price="${price}" ${price>s.bank?'disabled':''}>${verb} · ${price}</button>`;
}

function improvement(card,next) {
  const stats=[
    ['damage',card.power,next.power],['hull',card.heal,next.heal],['guard',card.guard,next.guard],
    ['next hit',card.bonus,next.bonus],['guard next turn',card.next?.guard,next.next?.guard],
  ];
  return stats.filter(([,before,after])=>after>before)
    .map(([name,before,after])=>`<b>+${after-before} ${name}</b>`).join(' · ');
}

export function shop(s,draft,kit) {
  const mounts=equipment(draft),sea=afloat(s);
  const slots=sockets(s),used=draft.mods.length;
  const quality=(m,level)=>{
    const fitted=mounts.includes(m);
    const preview=!sea && (level===0 || level===1);
    const better=preview?draftKit({...s,bells:{...s.bells,levels:{...s.bells.levels,[m.id]:level+1}}},draft):kit;
    return `<article class="from-${m.type}">
      <h3>${m.name}<small class="rank${level}">${QUALITY[level]??'Unowned'}</small></h3>
      <p>${orderStyle(m)}</p>
      ${m.cards.map(({id})=>{
        const card=kit[id],next=better[id];
        const delta=improvement(card,next);
        return `<div class="gearCard">${art(card.icon)}<div><strong>${card.name}</strong>
          <small>${card.cost}${card.cost!==next.cost?' → '+next.cost:''} crew</small>
          <span>${card.effect}${delta?' · '+delta:''}</span></div></div>`;
      }).join('')}
      <footer>${level>=0?`<button data-wear="${m.id}" aria-pressed="${fitted}" ${fitted?'disabled':''}>${fitted?'Fitted':'Fit pair'}</button>`:''}${purchase(s,m.id)}</footer>
    </article>`;
  };
  const upgrade=m=>{
    const own=modOwned(s,m),active=draft.mods.includes(m.id);
    const full=used>=slots && !active;
    const route=m.wreck && !own?gearLeads(s,m).map(t=>
      `<span class="gear-lead${t.done?' found':''}">${t.done?'✓ ':''}${t.label}</span>`).join(''):'';
    return `<article class="${m.price?'from-fitting':'from-legendary'}">
      <h3>${art(m.icon)} ${m.name}</h3><p>${m.short??m.effect}</p>
      <footer>${own?`<button data-socket="${m.id}" aria-pressed="${active}" ${full?'disabled':''}>${active?'Remove':full?'No place free':'Fit treasure'}</button>`:
        m.price?purchase(s,m.id):route||`<em>Defeat ${withThe(SEAS[m.sea].boss)}</em>`}</footer>
    </article>`;
  };
  const aboard=list=>sea?list.filter(m=>modOwned(s,m)):list;
  const [bought,lost,relics]=[MODS.filter(m=>m.price),LOST_GEAR,MODS.filter(m=>!m.price && !m.wreck)].map(aboard);
  const gear=sea?MOUNTS.filter(m=>grade(s,m.id)>=0):MOUNTS;
  return `<div class="supplyHead"><strong>${s.bank} silver</strong><span>${sea?'Nothing is sold at sea. Fit what you own, then save your deck.':'Bought at once. Save your deck to sail with it.'}</span>
    <button data-scroll="upgrades">Treasures · ${used}/${slots} ↓</button></div>
    <h4>Weapons &amp; deck gear <span>One of each · Each supplies two cards</span></h4>
    <div class="supplies">${gear.map(m=>quality(m,grade(s,m.id))).join('')}</div>
    <h4 id="upgradesTitle">Treasures · ${used}/${slots} <span>Choose what to carry on this ship</span></h4>
    <div class="supplies upgrades">${bought.map(upgrade).join('')||(lost.length+relics.length?'':'<p>No treasures aboard.</p>')}</div>
    ${!lost.length?'':`<h4 id="lostGearTitle">Lost gear <span>Find both parts in any order · Follow routes in the voyage log under Lost gear</span></h4>
    <div class="supplies relics lost-gear">${lost.map(upgrade).join('')}</div>`}
    ${!relics.length?'':`<h4>Guardian relics <span>These take the same treasure places</span></h4>
    <div class="supplies relics">${relics.map(upgrade).join('')}</div>`}`;
}
