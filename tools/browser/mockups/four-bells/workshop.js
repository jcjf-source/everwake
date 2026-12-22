import { SEAS } from '../../../../src/data/archipelago.js';
import { commands } from '../../../../src/bells/cards.js';
import { baseCards } from '../../../../src/bells/loadouts.js';
import { equipment, gearOf } from '../../../../src/bells/equipment.js';
import { grade, MODS, MOUNTS, QUALITY, sockets, stockOrder, rigOf, fittedDeck, setupFor, shipBook } from '../../../../src/bells/armoury.js';
import { shipFit } from '../../../../src/bells/shipFit.js';
import { art } from './art.js';

export function openWorkshop(port,library) {
  document.getElementById('game').hidden=true;
  document.body.classList.add('campaign','docked');
  const ship=port.read();
  const deck=fittedDeck(ship);
  const setup={...setupFor(ship,Math.min(5,ship.chains),undefined,deck),mods:deck.mods};
  function save(draft) {
    const {signature,legend,mods,lead}=draft;
    return port.run('outfit',{...gearOf(draft),signature,legend,mods,lead,cards:baseCards(draft),tuned:draft.tuned??null});
  }
  library(setup,rigOf(deck),shipBook(ship),save,'gear',port);
  port.ready();
}

export const draftKit=(s,draft)=>commands(rigOf(draft),{...draft,fit:shipFit(s,draft)});
export const missingGear=(s,preset)=>equipment({...preset,hullId:s.hullId}).slice(1).filter(m=>grade(s,m.id)<0);

function purchase(s,id) {
  const order=stockOrder(s,id);
  if(!order) return '';
  if(order.locked) return '<em>Rare · Break the first chain</em>';
  const {step,price}=order;
  const verb=step?'Improve to '+QUALITY[step]:'Buy';
  return `<button data-buy="${id}" data-price="${price}" ${price>s.bank?'disabled':''}>${verb} · ${price}</button>`;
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
  const mounts=equipment(draft);
  const slots=sockets(s),used=draft.mods.length;
  const quality=(m,level)=>{
    const fitted=mounts.includes(m);
    const preview=level===0 || level===1;
    const better=preview?draftKit({...s,bells:{...s.bells,levels:{...s.bells.levels,[m.id]:level+1}}},draft):kit;
    return `<article class="from-${m.type}">
      <h3>${m.name}<small class="rank${level}">${QUALITY[level]??'Unowned'}</small></h3>
      <p>${m.style}</p>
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
    const own=s.bells.mods.includes(m.id),active=draft.mods.includes(m.id);
    const full=used>=slots && !active;
    return `<article class="${m.price?'from-fitting':'from-legendary'}">
      <h3>${art(m.icon)} ${m.name}</h3><p>${m.short??m.effect}</p>
      <footer>${own?`<button data-socket="${m.id}" aria-pressed="${active}" ${full?'disabled':''}>${active?'Remove':full?'Slots full':'Fit upgrade'}</button>`:
        m.price?purchase(s,m.id):`<em>Defeat ${SEAS[m.sea].boss}</em>`}</footer>
    </article>`;
  };
  return `<div class="supplyHead"><strong>${s.bank} silver</strong><span>Purchases are immediate. Save your deck to equip gear.</span>
    <button data-scroll="upgrades">Upgrades · ${used}/${slots} ↓</button></div>
    <h4>Weapons &amp; fittings <span>One of each · Each supplies two cards</span></h4>
    <div class="supplies">${MOUNTS.map(m=>quality(m,grade(s,m.id))).join('')}</div>
    <h4 id="upgradesTitle">Upgrades · ${used}/${slots} <span>Choose what to carry on this ship</span></h4>
    <div class="supplies upgrades">${MODS.filter(m=>m.price).map(upgrade).join('')}</div>
    <h4>Guardian relics <span>Use the same upgrade slots</span></h4>
    <div class="supplies relics">${MODS.filter(m=>!m.price).map(upgrade).join('')}</div>`;
}
