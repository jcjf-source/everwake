import { incoming, issue, lanes, orders, STATIONS, LANES } from '../systems/naval.js';
import { breakerText } from '../systems/breakers.js';
import { chainText } from '../systems/fallingChain.js';
import { intentOf, intentText, submerged } from '../systems/navalIntents.js';

const moves=['left','turn','right','guard'];

// Exercise this watch's actual steering costs, flags, protection and
// forecast. Only deterministic orders are available on the practice board.
// Dropping the board is enough to discard the entire sequence.
export function practicePosition(ship,sequence) {
  if(!ship.battle || ship.battle.breach) return null;
  const copy=structuredClone(ship);
  for(const id of sequence) {
    if(!moves.includes(id) || !issue(copy,id)) return null;
  }
  return copy;
}

function water(s,f) {
  const b=s.battle;
  const positions=lanes(b);
  const amber=intentOf(b);
  return Array.from({length:LANES},(_,i)=>{
    const post=positions.indexOf(i);
    const marks=[
      b.targets.includes(i) && ['fire','Fire'],
      amber?.lane===i && ['amber','!'],
      f.wave?.lane===i && ['wave',f.wave.riding?'Ride':'Wave'],
      f.chain?.lane===i && ['chain','Chain'],
      b.escortLane===i && s.convoy?.hp && ['tender','Tow'],
    ].filter(Boolean);
    const enemy=!submerged(b) && Math.abs(b.enemy-i)<=1;
    return `<div><b class="${enemy?'enemy':''}">${enemy && i===b.weak?'◆':i+1}</b>
      <div>${marks.map(([kind,name])=>'<span class="'+kind+'">'+name+'</span>').join('')}</div>
      <strong class="${post>=0?s.damage[post]?'fault':'ship':''}">${STATIONS[post]??'·'}</strong></div>`;
  }).join('');
}

export function practiceBoard(s,sequence=[]) {
  const b=s.battle,f=incoming(s),menu=orders(s);
  const action=id=>menu.find(o=>o.id===id);
  const aim=o=>o.disabled?'—':o.hit;
  const labels=['Port','Turn','Starboard','Brace'];
  const keys=moves.map((id,i)=>{
    const o=action(id);
    return `<button type="button" data-practice="${id}" ${o.disabled?'disabled':''}>${labels[i]} <b>${o.cost}</b></button>`;
  }).join('');
  const alert=[intentText(b),breakerText(f.wave),chainText(f.chain),f.escortLoss?'Tender −'+f.escortLoss:''].filter(Boolean);
  return `<div class="helm-practice">
    <div class="practice-head"><strong>Round ${b.round} · Practice</strong>
      <span>${b.crew} crew · ${b.guard} guard</span></div>
    <div class="practice-sea" aria-label="Enemy and station lanes">${water(s,f)}</div>
    <div aria-live="polite" class="practice-reading">
      <strong class="${f.loss?'alert':''}">${f.loss>=s.hull?'Sinks':f.loss?'−'+f.loss+' hull':'Hull safe'}</strong>
      <span>Harpoon ${aim(action('spear'))} · Guns ${aim(action('guns'))}</span>
    </div>
    <div class="practice-keys">${keys}<button type="button" data-practice="undo" ${sequence.length?'':'disabled'}>Undo</button></div>
    <small>${sequence.length?sequence.map(id=>labels[moves.indexOf(id)]).join(' → '):'Try a move here. Your ship stays put.'}</small>
    ${alert.map(msg=>'<p>'+msg+'</p>').join('')}
  </div>`;
}

export function tryHeading(board,s,steps,id,focus) {
  const next=id==='undo'?steps.slice(0,-1):steps.concat(id);
  const copy=practicePosition(s,next);
  if(!copy) return;
  steps.splice(0,steps.length,...next);
  board.innerHTML=practiceBoard(copy,next);
  if(focus) {
    const same=Array.from(board.querySelectorAll('[data-practice]:enabled')).find(b=>b.dataset.practice===id);
    (same??board.querySelector('button:enabled'))?.focus({preventScroll:true});
  }
}
