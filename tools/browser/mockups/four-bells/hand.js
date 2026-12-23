import { sourceFor } from '../../../../src/bells/equipment.js';
import { POSTS } from '../../../../src/bells/roles.js';
import { RARITY } from '../../../../src/bells/patterns.js';
import { handSlots, peekScale, CARD_RATIO } from '../../../../src/ui/handLayout.js';
import { suggest } from '../../../../src/bells/battle.js';
import { art } from './art.js';
import { vignette } from './illustrations.js';
import { orderEffect, orderKind } from './outcomes.js';
import { kind, inHand, unplayed } from '../../../../src/bells/deck.js';
import { BELLS, FAULT, SHIP, STATIONS, aboard, nextOpen, pick, played } from '../../../../src/bells/cards.js';

const el=id=>document.getElementById(id);
const motion=()=>!matchMedia('(prefers-reduced-motion: reduce)').matches;
const subjects={Guns:'rust',Sail:'azure',Powder:'amber',Repair:'sea',Guard:'violet',Bow:'sea',Crew:'copper'};

// On a phone the badge already contains the exact primary effect. Reserve
// the foot of the card for a combo or secondary effect instead of repeating
// a base number which may disagree with it.
function compactRule(c) {
  const secondary=c.effect.split(' · ').filter(s=>!/^\d+ (hit|damage|guard)$|^Next hit \+\d+$/.test(s));
  if(c.power && c.guard) return c.guard+' guard';
  if(c.power && c.hit?.guard) return c.hit.guard+' guard';
  if(c.bonus && c.guard) return '+'+c.bonus+' next hit';
  if(c.power && c.hit?.bonus) return '+'+c.hit.bonus+' next hit';
  if(c.assist) return 'Assist';
  if(c.fix && c.heal) return '+'+c.heal+' hull';
  if(secondary.length && secondary[0].length<=19) return secondary[0];
  if(c.noise) return (c.noise>0?'+':'−')+Math.abs(c.noise)+' Wake';
  return STATIONS[c.station]??c.suit;
}
export function face(key,kit,spent=false,preview=false) {
  const id=kind(key),c=kit[id];
  const tag=c.station==='guns'?'Loud':c.station==='bow'?'Quiet':c.suit;
  const stamp=spent?'Spent':preview?'Preview':c.tuned?'Tuned':c.role?'Role':c.grade===2?'Rare gear':c.grade===1?'Fine gear':c.rarity==='legendary'?'1 use':c.rarity==='signature'?'Signature':
    ['rare','uncommon','hull','weapon','fitting'].includes(c.rarity)?RARITY[c.rarity]:'';
  const noise=c.noise && c.power?(c.noise>0?'+':'−')+Math.abs(c.noise)+' Wake':'';
  const note=noise||tag;
  const design=id==='left' && c.icon==='brace'?'shelter':id==='right' && c.icon==='bell'?'rally':id;
  const density=c.text.length>63?' dense':c.text.length>47?' long':'';
  return `<span class="portrait${spent?' spent':''} ${subjects[c.suit]} ${c.rarity==='ship'?'aboard-card':c.rarity}${density}${c.tuned?' tuned':''}">
    <span class="scene">${vignette(design)}<span class="order-value"></span></span>
    <span class="denom${c.staffed?' posted':''}"${c.staffed?' title="'+POSTS[c.staffed].name+' · 1 less crew"':''}><span>${c.cost}</span>${art('sailor')}</span>
    ${stamp?'<span class="badge">'+stamp+'</span>':''}
    <span class="caption">${c.name}</span>
    <span class="rule-text">${c.text}</span>
    <span class="abridged">${c.effect}</span>
    <span class="suit">${art(c.icon)}${note}</span>
    <span class="bookmark">Kept</span>
  </span>`;
}

const centre=box=>({x:box.left+box.width/2,y:box.top+box.height/2});
function fly(node,start,finish,delay=0) {
  if(!motion() || !start.width || !finish.width) return;
  const ghost=node.cloneNode(true);
  ghost.setAttribute('aria-hidden','true');
  ghost.classList.add('flight');
  document.body.append(ghost);
  const width=Math.max(start.width,finish.width,120);
  ghost.style.width=width+'px';
  const place=(box,rot)=>{
    const {x,y}=centre(box);
    return 'translate('+x+'px,'+y+'px) translate(-50%,-50%) rotate('+rot+'deg) scale('+box.width/width+')';
  };
  const trip=ghost.animate([{transform:place(start,-8),opacity:.98},{transform:place(finish,3),opacity:.57}],
    {duration:265,delay,fill:'both',easing:'cubic-bezier(.22,.72,.35,1)'});
  trip.onfinish=trip.oncancel=()=>ghost.remove();
}

let previous=null,lastDeal='',raised=null;
const mapButtons=()=>new Map([...el('hand').children].map(b=>[b.dataset.card,b]));
export function lift(button) {
  if(raised===button) return;
  raised?.classList.remove('inspect');
  raised=button;
  button?.classList.add('inspect');
  const buttons=[...el('hand').children];
  const i=buttons.indexOf(button);
  const cw=buttons[0]?.offsetWidth??0;
  for(const [j,b] of buttons.entries()) {
    b.classList.toggle('inspect',i===j);
    b.style.setProperty('--part',(i<0?0:Math.sign(j-i)*.12*cw)+'px');
  }
}
export function layout() {
  const root=el('hand');
  const w=root.clientWidth,h=root.clientHeight;
  if(!w||!h) return;
  const n=root.childElementCount;
  // Keep all five titles visible. Let the cards breathe on a wide
  // deck, then tuck just the rules below the neighbour on a phone.
  const orders=document.body.classList.contains('card-orders');
  const short=orders && matchMedia('(min-width:761px) and (max-height:585px),(min-width:540px) and (max-height:535px)').matches;
  const cw=Math.round(Math.min((h-3)/(short?1.08:CARD_RATIO+.2),Math.max(104,w*(w>=585?.197:.209)),w*(orders?.195:.265),228));
  const room=w-cw*(orders?.19:.267);
  const slots=handSlots(n,{centreX:w/2,baseY:(h-.2*cw)/2+1,cardWidth:cw,room});
  if(n>1) {
    const gap=slots[1].x-slots[0].x;
    const step=Math.min((orders?1:.97)*cw,(room-cw)/(n-1));
    slots.forEach((s,i)=>{s.x+=(step-gap)*(i-(n-1)/2);});
  }
  const step=n>1?slots[1].x-slots[0].x:cw;
  root.classList.toggle('tight',step<cw*.91 || cw<110);
  root.style.setProperty('--tuck',Math.max(0,100*(1-step/cw))+'%');
  const scale=Math.max(peekScale(cw),Math.min(2.8,180/cw));
  root.style.setProperty('--rise',(-Math.max(.16,(scale-1)*.51)*100)+'%');
  root.style.setProperty('--cw',cw+'px');
  root.style.setProperty('--zoom',scale);
  const left=root.getBoundingClientRect().left;
  for(const [i,b] of [...root.children].entries()) {
    const s=slots[i];
    b.style.setProperty('--x',s.x+'px');
    b.style.setProperty('--y',s.y+'px');
    b.style.setProperty('--r',(orders?s.r*.69:s.r)+'deg');
    const x=left+s.x,half=cw*scale/2;
    b.style.setProperty('--nudge',(Math.max(half+6,Math.min(innerWidth-half-6,x))-x)+'px');
  }
}

function dealFrom(button,source,delay) {
  if(!motion() || !source.width) return;
  const b=button.getBoundingClientRect();
  const a=centre(source),c=centre(b);
  const target=getComputedStyle(button).transform;
  button.animate([
    {transform:'translate('+(a.x-c.x)+'px,'+(a.y-c.y)+'px) '+target+' rotateY(-72deg) scale(.37)',opacity:0},
    {opacity:.98,offset:.4},{transform:target,opacity:1},
  ],{duration:320,delay,fill:'backwards',easing:'cubic-bezier(.18,.78,.37,1)'});
}

// Called for both the queued plan and a tentative manoeuvre. A tap
// and its damage badge must refer to the exact same open bell.
function readiness(p,item,at) {
  if(at<0) return {issue:'Full'};
  const choice=suggest(p,item);
  if(!choice) return {issue:'Unavailable'};
  const e=choice.trial.events[choice.index];
  const cmd=e.cmd;
  if(e.error) {
    const fault=Object.values(FAULT).find(label=>e.error.startsWith(label));
    const away=e.error.includes('crew away');
    return {cmd,issue:fault??(away?'Crew away':e.error.includes('crew')?'No crew':'Intact'),miss:!!fault || away};
  }
  if(e.cancelled) return {issue:'Held',cmd};
  if(p.state.cardOrders===true) {
    if(choice.trial.reason) return {cmd,issue:'Revise'};
    return {label:orderEffect(e),cmd,follow:e.follow};
  }
  if(e.shot && !choice.trial.reason) {
    const {index,dealt}=e;
    if(dealt) return {hit:true,label:BELLS[index]+' · '+dealt+(e.follow?' hit ✦':' hit'),index,dealt,cmd,follow:e.follow};
    return {miss:true,label:e.shot.miss==='Out of range'?'Too far':'Miss',cmd};
  }
  if(item.id==='patch' && e.fixed.length) return {label:'Fix '+STATIONS[e.fixed[0]],cmd};
  return {cmd};
}

export function showBadges(p,preview=false) {
  const at=nextOpen(p.order,p.focus);
  let follow=null;
  for(const b of el('rack').querySelectorAll('[data-command]')) {
    const {command:id,card,ship}=b.dataset;
    const c=p.kit[id];
    const used=ship?played(p.order,id):p.order.slots.findIndex(item=>item?.card===card);
    if(preview && (!c.power || used>=0)) continue;
    const dormant=id==='patch' && used<0 && !p.events[3].faults.length;
    const info=used>=0?{label:'Bell '+BELLS[used]}:dormant?{issue:'Intact'}:
      readiness(p,ship?aboard(ship):pick(card),at);
    const {label,issue,hit,miss}=info;
    const shown=info.cmd??c;
    const coin=b.querySelector('.denom');
    coin.firstElementChild.textContent=shown.cost;
    coin.classList.toggle('discount',shown.cost<c.cost);
    b.classList.toggle('synergy',!!(shown.triggered || shown.silent || info.follow));
    if(c.power) {
      const note=b.querySelector('.suit');
      const noise=shown.silent?'Silent':shown.noise?(shown.noise>0?'+':'−')+Math.abs(shown.noise)+' Wake':'Quiet';
      if(note.lastChild.textContent!==noise) note.lastChild.textContent=noise;
    }
    const badge=b.lastElementChild;
    badge.className='card-state'+(hit?' ready':miss?' miss':'');
    badge.textContent=label || ((ship || miss || p.state.cardOrders===true && !el('rack').dataset.mode) && issue) || '';
    if(p.state.cardOrders===true) {
      b.dataset.kind=orderKind(c);
      b.querySelector('.order-value').textContent=badge.textContent;
      if(card) b.querySelector('.abridged').textContent=shown.silent?'Silent':compactRule(shown);
    }
    b.classList.toggle('linked',!!hit && preview);
    b.classList.toggle('unready',!!issue && (ship || !el('rack').dataset.mode));
    if(preview && hit && (!follow || info.dealt>follow.dealt)) follow={...info,name:c.name};
    if(!preview) {
      b.disabled=dormant;
      const origin=sourceFor(c);
      const description=c.name+(c.tuned?' · Tuned':'')+' · '+(origin?origin.name+' · ':'')+shown.cost+' crew · '+
        (c.staffed?POSTS[c.staffed].name+' saves 1 crew. ':'')+c.text+(shown.silent?' Silenced.':'');
      const note=info.follow?label+' · '+info.follow.name+' bonus included':label||issue;
      b.setAttribute('aria-label',used>=0?'Recall '+c.name+' from '+label:
        description+(note?' '+note:'')+(ship?' Returns every turn.':''));
    }
  }
  return follow;
}

function create(key,p) {
  const button=document.createElement('button');
  button.className='held';
  button.dataset.card=key;
  button.dataset.command=kind(key);
  button.innerHTML=face(key,p.kit)+'<span class="card-state"></span>';
  return button;
}

// A small, stable rack next to the fan. These use the same illustrated
// faces and drag targets, but stay out of the draw and discard piles.
function renderShip(p,refresh,newTurn) {
  const root=el('shipCards');
  for(const [i,id] of [...SHIP,'patch'].entries()) {
    let b=root.children[i];
    if(!b) {
      b=document.createElement('button');
      b.className='aboard';
      b.dataset.ship=b.dataset.command=id;
      b.setAttribute('aria-keyshortcuts',['Q','E','H','R'][i]);
      root.append(b);
    }
    if(refresh || !b.firstChild) b.innerHTML=face(id,p.kit)+'<span class="card-state"></span>';
    const used=played(p.order,id);
    const old=previous?played(previous.order,id):-1;
    const tab=el('bells').children[Math.max(used,old)];
    if(!newTurn && used!==old && tab && (used<0 || old<0)) {
      const box=b.getBoundingClientRect(),slot=tab.getBoundingClientRect();
      fly(b.firstElementChild,used<0?slot:box,used<0?box:slot);
    }
    b.setAttribute('aria-pressed',String(used>=0));
  }
}

export function renderFan(p,mode) {
  const {deck}=p.state;
  const held=inHand(deck,p.order);
  const old=mapButtons();
  const newTurn=!previous || previous.state.round!==p.state.round || previous.state.level!==p.state.level ||
    previous.state.outcome!==p.state.outcome || previous.state.deck.cards!==deck.cards;
  const fit=JSON.stringify([p.rig,p.state.hullId,p.state.sea,p.state.approach]);
  const refresh=lastDeal!==fit;
  const tabs=[...el('bells').children];
  for(const [key,b] of old) {
    if(!newTurn && held.includes(key)) continue;
    const pos=p.order.slots.findIndex(x=>x?.card===key);
    if(!newTurn) {
      const dest=(pos<0?el('discardPile'):tabs[pos]).getBoundingClientRect();
      fly(b.firstElementChild,b.firstElementChild.getBoundingClientRect(),dest);
    }
    b.remove();
    old.delete(key);
  }
  const enter=[];
  for(const [i,key] of held.entries()) {
    const b=old.get(key)??create(key,p);
    if(refresh && old.has(key)) b.innerHTML=face(key,p.kit)+'<span class="card-state"></span>';
    b.classList.toggle('stowed',p.order.keep===key);
    b.setAttribute('aria-pressed',String(p.order.keep===key));
    b.setAttribute('aria-keyshortcuts',String(i+1));
    if(!old.has(key)) {
      el('hand').insertBefore(b,el('hand').children[i]??null);
      const from=!newTurn && previous?previous.order.slots.findIndex(x=>x?.card===key):-1;
      const anchor=from>=0?tabs[from]:key===previous?.order.keep?el('keep'):el('drawPile');
      enter.push({button:b,anchor});
    }
  }
  el('drawCount').textContent=deck.draw.length;
  el('discardCount').textContent=deck.discard.length;
  el('drawPile').classList.toggle('empty',!deck.draw.length);
  el('discardPile').classList.toggle('empty',!deck.discard.length);
  el('drawPile').setAttribute('aria-label','Draw pile, '+deck.draw.length+' cards');
  el('discardPile').setAttribute('aria-label','Discard pile, '+deck.discard.length+' cards');
  const top=deck.discard.at(-1)??'';
  if(refresh || top!==el('lastDiscard').dataset.top) {
    el('lastDiscard').innerHTML=top?face(top,p.kit):'';
    el('lastDiscard').dataset.top=top;
  }
  el('rack').dataset.mode=mode;
  el('keep').setAttribute('aria-pressed',String(mode==='keep'||!!p.order.keep));
  el('keepLabel').textContent=p.order.keep?'Release':mode==='keep'?'Cancel':'Keep';
  el('trade').setAttribute('aria-pressed',String(mode==='trade'));
  el('tradeLabel').textContent=deck.traded?'Traded':mode==='trade'?'Cancel':'Trade';
  el('trade').disabled=deck.traded || !unplayed(deck,p.order).length;
  renderShip(p,refresh,newTurn);
  showBadges(p);
  el('toolHint').hidden=!mode;
  el('toolHint').textContent=mode==='keep'?'Keep a drawn card for the next turn.':'Trade a drawn card for a new one.';
  if(newTurn || enter.length || held.length!==previous?.count) {
    layout();
    if(deck.cycles>(previous?.cycles??0) && motion()) {
      el('drawPile').animate([{transform:'rotate(-8deg)'},{transform:'rotate(9deg)'},{transform:'none'}],{duration:375});
    }
    enter.forEach(({button,anchor},i)=>dealFrom(button,anchor.getBoundingClientRect(),i*47));
  }
  previous={order:p.order,state:p.state,count:held.length,cycles:deck.cycles};
  lastDeal=fit;
}

export function collect(p) {
  if(!motion()) return;
  const discard=el('discardPile').getBoundingClientRect(),keep=el('keep').getBoundingClientRect();
  let i=0;
  for(const [key,b] of mapButtons()) {
    const node=b.firstElementChild;
    fly(node,node.getBoundingClientRect(),p.order.keep===key?keep:discard,30*i++);
  }
}
