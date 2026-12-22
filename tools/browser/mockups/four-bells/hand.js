import { handSlots, peekScale, CARD_RATIO } from '../../../../src/ui/handLayout.js';
import { suggest } from './battle.js';
import { art } from './art.js';
import { vignette } from './illustrations.js';
import { kind, inHand, unplayed } from './deck.js';
import { BELLS, CREW, FAULT, SHIP, STATIONS, aboard, nextOpen, pick, played } from './cards.js';

const el=id=>document.getElementById(id);
const motion=()=>!matchMedia('(prefers-reduced-motion: reduce)').matches;
const subjects={Guns:'rust',Sail:'azure',Powder:'amber',Repair:'sea',Guard:'violet',Bow:'sea'};
export function face(key,kit) {
  const id=kind(key),c=kit[id];
  const tag=c.prize?'Prize':c.station==='guns'?'Loud':id==='iron'?'Quiet':c.suit;
  const noise=c.noise && c.power?(c.noise>0?'+':'−')+Math.abs(c.noise)+' Wake':'';
  const note=noise||tag;
  return `<span class="portrait ${subjects[c.suit]} ${c.prize?'rare':''}">
    <span class="scene">${vignette(id)}</span>
    <span class="denom">${c.cost}${art('sailor')}</span>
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
  const cw=Math.round(Math.min((h-3)/(CARD_RATIO+.2),Math.max(104,w*(w>=585?.197:.209)),w*.265,228));
  const room=w-cw*.267;
  const slots=handSlots(n,{centreX:w/2,baseY:(h-.2*cw)/2+1,cardWidth:cw,room});
  if(n>1) {
    const gap=slots[1].x-slots[0].x;
    const step=Math.min(.97*cw,(room-cw)/(n-1));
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
    b.style.setProperty('--r',s.r+'deg');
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

// The tiny badge is the actual shot at the bell a tap would choose.
// It includes range, angle, stern and the next-hit bonuses in the queue.
function shotBadge(p,item,at) {
  if(at<0 || !p.kit[item.id].power) return null;
  const choice=suggest(p,item);
  if(!choice) return null;
  const {trial,index}=choice;
  const e=trial.events[index];
  if(e.error || e.cancelled) return null;
  return {hit:!!e.dealt,label:e.dealt?BELLS[index]+' · '+e.dealt+' hit':e.shot.miss==='Out of range'?'Too far':'Miss'};
}

function create(key,p) {
  const button=document.createElement('button');
  button.className='held';
  button.dataset.card=key;
  button.dataset.command=kind(key);
  button.innerHTML=face(key,p.kit);
  return button;
}

// A small, stable rack next to the fan. These use the same illustrated
// faces and drag targets, but stay out of the draw and discard piles.
function renderShip(p,refresh,newTurn,at,free) {
  const root=el('shipCards');
  const next=p.events[at-1]?.faults??p.state.faults;
  for(const [i,id] of [...SHIP,'patch'].entries()) {
    const c=p.kit[id];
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
    const dormant=id==='patch' && used<0 && !p.events[3].faults.length;
    const shot=used<0?shotBadge(p,aboard(id),at):null;
    const broken=next.includes(c.station) && !shot;
    const issue=dormant?'Sound':at<0?'Full':broken?FAULT[c.station]:free<c.cost?'No crew':'';
    const note=used>=0?'Bell '+BELLS[used]:issue||shot?.label||(id==='patch'?'Fix '+STATIONS[p.events[3].faults[0]]:'');
    b.lastElementChild.classList.toggle('ready',!!shot?.hit);
    b.lastElementChild.classList.toggle('miss',!!shot && !shot.hit);
    b.lastElementChild.textContent=note;
    b.disabled=dormant;
    b.classList.toggle('unready',!!issue && used<0);
    b.setAttribute('aria-pressed',String(used>=0));
    b.setAttribute('aria-label',used>=0?'Recall '+c.name+' from '+note:
      c.name+' · '+c.cost+' crew · '+c.text+(note?' '+note:'')+' Returns every turn.');
  }
}

export function renderFan(p,mode) {
  const {deck}=p.state;
  const held=inHand(deck,p.order);
  const old=mapButtons();
  const newTurn=!previous || previous.state.round!==p.state.round || previous.state.level!==p.state.level ||
    previous.state.outcome!==p.state.outcome || previous.state.deck.cards!==deck.cards;
  const fit=JSON.stringify(p.rig);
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
  const at=nextOpen(p.order,p.focus);
  const before=p.events[at-1]?.faults??p.state.faults;
  const free=CREW.length-p.used;
  const enter=[];
  for(const [i,key] of held.entries()) {
    const b=old.get(key)??create(key,p);
    const c=p.kit[kind(key)];
    if(refresh && old.has(key)) {
      b.innerHTML=face(key,p.kit);
    }
    const shot=shotBadge(p,pick(key),at);
    const broken=before.includes(c.station) && !shot;
    const issue=at<0?'All bells full':broken?FAULT[c.station]:c.cost>free?'Short crew':'';
    const badge=shot?.label??(broken?issue:'');
    if(badge) {
      if(!b.querySelector('.card-state')) b.insertAdjacentHTML('beforeend','<span class="card-state"></span>');
      b.lastElementChild.className='card-state '+(shot?.hit?'ready':'miss');
      b.lastElementChild.textContent=badge;
    } else b.querySelector('.card-state')?.remove();
    b.setAttribute('aria-label',c.name+' · '+c.cost+' crew · '+c.text+(badge?' '+badge:''));
    b.classList.toggle('unready',!!issue && !mode);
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
  renderShip(p,refresh,newTurn,at,free);
  el('toolHint').hidden=!mode;
  el('toolHint').textContent=mode==='keep'?'Choose one card to carry into the next hand.':'Choose one unkept card to discard and draw again.';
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
