/** The expanded hand is an optional view. Inspect even passive and
 * spent fittings. Only the final play button issues a fleet order. */
import { PARTS, chargeLimit } from '../data/shipyard.js';
import { cardsUsed, fittingPreview, incoming, orders } from '../systems/naval.js';
import { fittingFamily, fittingMark } from '../render/fittingArt.js';

const stat=(name,from,to,tone='')=>`<div class="card-stat"><small>${name}</small>
  <span class="${tone}">${from===to?'':from+' → '}<b>${to}</b></span></div>`;

const band=(a,b)=>a===b?a:a+'–'+b;

export function cardForecast(s,id) {
  const range=fittingPreview(s,id);
  if (!range) return '';
  const {quiet:q,loud:l,low,high}=range;
  const b=s.battle;
  const before=incoming(s);
  const breach=q.breach || l.breach;
  const backlash=b.kind==='leviathan' && s.wake+high>=100;
  const certain=s.wake+low>=100;
  const danger=backlash || breach;
  const wake=s.finished?band(q.wake,l.wake):high?band(s.wake+low,s.wake+high):q.wake;
  const loss=q.pending?.loss;
  const highLoss=l.pending?.loss;
  const total=loss==null?'—':highLoss==null?loss:band(loss,highLoss);
  const result=q.outcome==='won'?'Finishing blow':q.outcome==='sunk'?'Ship lost':
    q.under?'Driven under':q.breach?'Breach':q.pending?.save?'Heartwood holds':
    loss>=q.hull?'Sinking at round end':loss===0?'Safe at round end':'At round end';
  const changes=[];
  if(b.weak!==q.weak || b.pos+b.facing!==q.bow)
    changes.push(q.weak===q.bow?'Bow on ◆ '+(q.bow+1):b.weak!==q.weak?'◆ to lane '+(q.weak+1):'Bow to '+(q.bow+1));
  if(q.hp<b.hp) changes.push((b.hp-q.hp)+' damage');
  if(q.guard!==b.guard) changes.push(q.guard+' guard');
  const mended=s.damage.filter((fault,i)=>fault && !q.damage[i]).length;
  if(mended) changes.push(mended+' station'+(mended>1?'s':'')+' mended');
  if(q.pending?.chain?.rang && !before.chain?.rang) changes.push('Chain rings');
  if(q.pending?.wave?.riding && !before.wave?.riding) changes.push('Ride the breaker');
  if(q.pending?.growth) changes.push('Vines heal foe '+q.pending.growth);
  if(l.pending?.toll) changes.push((q.pending?.toll?'Bell':'Possible bell')+' −'+l.pending.toll+' hull');
  if(q.pending?.escortLoss) changes.push('Tender −'+q.pending.escortLoss);
  const modal=certain?'will':'may';
  const warning=breach?'The Leviathan '+modal+' breach at 100 Wake.':
    backlash?'Undertow '+modal+' take 10 hull at 100 Wake.'+(l.hull<=0?' Lethal even on a kill.':''):'';
  const tollRisk=highLoss>loss && l.pending?.toll;
  const tone=(a,b)=>a===b?'':a<b?'good':'bad';
  const hull=q.hull===l.hull?q.hull:band(l.hull,q.hull);
  return `<div class="card-effect">${changes.join(' · ')}</div>
    <div class="card-projection">
      ${stat('Crew',b.crew,q.crew)}
      ${stat('Wake',s.wake,wake,danger?'bad':!high && s.wake>wake?'good':'')}
      ${stat('Hull',s.hull,hull,tone(s.hull,l.hull))}
      ${stat('Incoming',before.loss,total,loss==null?'':tone(highLoss??loss,before.loss))}
    </div>
    <div class="card-result ${danger || loss>=q.hull || highLoss>=l.hull?'bad':''}">${warning || (tollRisk?'At 70 Wake the bell can raise incoming damage to '+highLoss+'.':result==='At round end'?'Ending after this costs '+loss+' hull.':result)}</div>`;
}

function face(s,p,order) {
  const [,ink]=fittingFamily(p);
  const spent=order && !order.charges;
  const state=!order?'Passive':spent?'Spent':order.reason?'Blocked':order.charges+' left';
  return `<button data-fit="${p.id}" style="--ink:${ink}" aria-pressed="false"
    class="fitting-face ${!order?'passive':order.disabled?'unavailable':''}">
    <span class="plate">${fittingMark(p.id)}</span>
    <span class="card-title">${p.name}</span>
    <span class="card-count">${order?p.cost+' crew · ':''}${state}</span>
  </button>`;
}

export function fittingDetail(s,p,order) {
  const [name,ink]=fittingFamily(p);
  const heading=[p.legend||name,order?order.charges+'/'+chargeLimit(s,p.id)+' '+(chargeLimit(s,p.id)===1?'charge':'charges'):'Passive',s.etched?.includes(p.id)?'Pearl':''];
  const label=order?.reason ?? 'Always active';
  return `<div class="fitting-read" style="--ink:${ink}">
    <div class="card-origin">${heading.filter(Boolean).join(' · ')}</div>
    <h3>${p.name}</h3><p>${p.text}</p>
    ${!order || order.disabled?`<div class="card-reason">${label}</div>`:cardForecast(s,p.id)}
    ${order?`<button data-order="${p.id}" ${order.disabled?'disabled':''} class="play-fitting ${order.risk?'risky':''}">Play · ${p.cost} crew</button>`:''}
  </div>`;
}

export function showHand(dialog,s) {
  if(!s.battle || s.battle.breach || !s.slots?.length) return;
  const menu=orders(s);
  const active=id=>menu.find(o=>o.id===id && o.charges!==undefined);
  const first=s.slots.find(id=>active(id) && !active(id).disabled)??s.slots[0];
  const panel=document.createElement('dialog');
  panel.className='fitting-hand';
  panel.setAttribute('aria-labelledby','fitting-name');
  panel.innerHTML=`<div class="hand-top">
      <div><h2 id="fitting-name">Ship fittings</h2>
        <span>${s.battle.crew} crew · ${cardsUsed(s.battle)}/2 cards played</span></div>
      <button data-dismiss-post>Back to battle</button>
    </div>
    <div class="hand-layout">
      <div class="hand-faces">${s.slots.map(id=>face(s,PARTS[id],active(id))).join('')}</div>
      <div class="hand-detail" aria-live="polite">${s.slots.map(id=>
        `<div data-details="${id}">${fittingDetail(s,PARTS[id],active(id))}</div>`).join('')}</div>
    </div>`;
  function choose(id) {
    for(const card of panel.querySelectorAll('[data-fit]')) card.setAttribute('aria-pressed',card.dataset.fit===id);
    // Size the dialog for the largest forecast so that the cards
    // don't move under the pointer when the selected entry changes.
    for(const answer of panel.querySelectorAll('[data-details]')) {
      answer.inert=answer.dataset.details!==id;
      answer.setAttribute('aria-hidden',answer.inert);
    }
  }
  choose(first);
  dialog.append(panel);
  panel.addEventListener('close',()=>panel.remove(),{once:true});
  panel.addEventListener('click',e=>{
    const card=e.target.closest('[data-fit]');
    if (!card) return;
    e.stopPropagation();
    choose(card.dataset.fit);
  });
  panel.showModal();
}
