import { BELLS } from '../../../../src/bells/cards.js';
import { landing } from './courseGuide.js';
import { art } from './art.js';

// Movement only. A rehearsal samples the exact two paths without running
// the combat clock or touching the hand, history, or selected bell.
export function previewTime(seconds,reduced=false) {
  const leg=1.18;
  const index=Math.min(3,Math.floor(seconds/leg));
  const progress=Math.min(1,(seconds-index*leg)/.79);
  const u=reduced?1:progress*progress*(3-2*progress);
  return {index,t:(index+u)/4,done:seconds>=4*leg+1};
}

export function describeBell(p,i) {
  const e=p.events[i];
  let action=e.cmd?.name??'Sail forward';
  if(e.cmd?.board) action+=' · '+e.gap+' m · '+e.dealt+' damage';
  if(e.shot) action+=' · '+(e.dealt?e.dealt+' damage':e.shot.miss);
  else if(e.turn) action+=' · '+(e.turn<0?'turn left':'turn right')+(e.cmd.bonus?' · +'+e.cmd.bonus+' next hit':'');
  else if(e.cmd?.extra) action+=e.cmd.extra>0?' · faster · '+e.guard+' guard':' · slow down';
  else if(e.cancelled) action+=' · held fire';
  else if(e.fixed.length) action+=' · repaired';
  else if(e.cmd?.guard) action+=' · '+e.cmd.guard+' guard';
  if(e.cmd?.aided) action+=' · Crew −1';
  if(e.follow) action+=' · '+e.follow.name+' +'+e.follow.bonus;
  if(e.cmd?.silent) action+=' · Silenced';
  if(i===3) action+=' · '+landing(p).label;
  return 'Preview '+BELLS[i]+' · '+action;
}

export function rehearsal(get,redraw) {
  const button=get('trace'),steps=get('steps'),caption=get('routeLine');
  const controls=Array.from(steps.children);
  const slots=Array.from(get('bells').children);
  let active=null;
  function toggleUI(playing) {
    get('game').classList.toggle('tracing',playing);
    get('traceLabel').textContent=playing?'Stop':'Preview';
    button.firstElementChild.innerHTML=art(playing?'stop':'play');
    button.setAttribute('aria-pressed',String(playing));
    button.title=playing?'End preview (Esc)':'Watch both ships sail without spending a turn (P)';
    steps.hidden=caption.hidden=!playing;
    redraw();
  }
  function start(p) {
    active={p,elapsed:0,paused:null,frame:null};
    for(const [i,b] of controls.entries()) {
      const desc=describeBell(p,i);
      b.title=desc;
      b.setAttribute('aria-label',desc);
    }
    toggleUI(true);
  }
  function stop() {
    if(!active) return;
    active=null;
    for(const el of slots) el.classList.remove('visiting');
    toggleUI(false);
  }
  function seek(i) {
    if(!active) return;
    active.paused=i;
    redraw();
  }
  for(const [i,b] of controls.entries()) b.onclick=()=>seek(i);
  function advance(dt,reduced) {
    if(!active) return null;
    const {p,paused}=active;
    active.elapsed+=dt;
    const time=paused===null?previewTime(active.elapsed,reduced):{index:paused,t:(paused+1)/4};
    if(time.done) {stop();return null;}
    if(active.frame?.focus!==time.index) {
      active.frame={...p,focus:time.index,tracing:true};
      caption.textContent=describeBell(p,time.index);
      for(const [i,b] of controls.entries()) {
        b.setAttribute('aria-pressed',String(i===time.index));
        slots[i].classList.toggle('visiting',i===time.index);
      }
    }
    return {p:active.frame,t:time.t,playing:paused===null};
  }
  return {start,stop,advance,get active(){return !!active;}};
}
