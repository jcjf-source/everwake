import { art, engrave } from './art.js';
import { BELLS, CREW, STATIONS, FAULT } from './cards.js';
import { clamp, step } from '../sea-duel/courses.js';
import { HULL } from './battle.js';
import { renderFan, layout } from './hand.js';
import { vignette } from './illustrations.js';
import { changeHint, labelSpot, landing } from './courseGuide.js';
import { OPENING } from './deck.js';

export const get=id=>document.getElementById(id);

const on=(el,v)=>el.setAttribute('aria-pressed',String(!!v));
const text=(el,v)=>{if(el.textContent!==v) el.textContent=v;};
const pin=[],slot=[],station={};
let lastFrame='';

export function build() {
  engrave();
  document.querySelector('.weapon-art').innerHTML=vignette('iron');
  new ResizeObserver(layout).observe(get('hand'));
  for(const [i,bell] of BELLS.entries()) {
    const name='Bell '+bell;
    const a=document.createElement('div');
    a.className='slot';
    a.dataset.index=i;
    a.innerHTML=`<button class="bell" data-slot="${i}"><span class="numeral">${bell}</span><span class="assigned"></span></button>
      <button class="remove" aria-label="Remove bell ${bell}" data-remove="${i}">${art('close')}</button>`;
    get('bells').append(a);
    slot.push(a);
    const b=document.createElement('button');
    b.className='pin';
    b.dataset.bell=i;
    b.title=name+(i===3?' · Drag to steer':' · Select order');
    b.setAttribute('aria-label',b.title);
    b.innerHTML=i===3?art('wheel'):'<span>'+bell+'</span>';
    const leader=document.createElement('i');
    get('pins').prepend(leader);
    get('pins').append(b);
    pin.push({el:b,leader});
  }
  for(const [id,name] of Object.entries(STATIONS)) {
    const button=document.createElement('button');
    button.dataset.station=id;
    button.innerHTML=art({guns:'cannon',helm:'wheel',bow:'harpoon'}[id])+name;
    get('stations').append(button);
    station[id]=button;
  }
}

export function compare(trial) {
  const tip=get('inspect');
  tip.hidden=!trial;
  for(const [i,el] of slot.entries()) el.classList.toggle('peek',trial?.focus===i);
  if(!trial) return;
  const intent=trial.reason?'':changeHint(trial);
  const e=trial.events[trial.focus];
  const moving=e.turn || e.cmd?.extra;
  const result=trial.reason || (moving && !trial.breach?
    (trial.sunk?'Sinking shot':trial.danger?'Finish in the stripes':trial.chase?'In bow gun range':'Finish clear of fire'):
    (trial.breach?'Breach · ':'')+trial.dealt+' dealt · '+trial.taken+' taken · '+trial.next.wake+' Wake');
  tip.innerHTML='<b>If played</b> '+(intent?intent+' &nbsp; ':'')+result;
  tip.classList.toggle('danger',!!trial.reason || trial.breach);
}

export function effect(e) {
  if(!e.cmd) return 'Coast';
  if(e.error) return e.error;
  if(e.cancelled) return 'Held fire';
  if(e.shot) return e.dealt?e.dealt+(e.shot.rake?' stern':' hit'):e.shot.miss;
  if(e.fixed.length) return e.fixed.map(s=>STATIONS[s]).join(' + ')+' fixed';
  if(e.cmd.fix) return e.heal?'+'+e.heal+' hull':e.cmd.noise?'−10 Wake':'Sound hull';
  return e.cmd.effect;
}

function renderTrack(p,at=-1,playing=false) {
  for(const e of p.events) {
    const i=e.index,el=slot[i],active=i===(playing?at:p.focus);
    const resting=playing || p.used>=CREW.length;
    const name=e.cmd?.name??(resting?'Sail':'Open');
    const info=e.cmd?effect(e):resting?'Forward':active?'Pick a card':'Sail on';
    const bad=!!(e.error || e.breach || (e.shot && !e.shot.hits));
    const button=el.firstElementChild;
    const crew=e.crew.split('').map(c=>`<i>${c}</i>`).join('');
    el.classList.toggle('filled',!!e.cmd);
    el.classList.toggle('active',active);
    el.classList.toggle('bad',bad);
    el.classList.toggle('passed',playing && i<at);
    on(button,active);
    button.setAttribute('aria-label','Bell '+BELLS[i]+' · '+name+' · '+info+(e.crew?' · Crew '+e.crew:''));
    button.disabled=playing;
    el.querySelector('.assigned').innerHTML=`<strong>${name}</strong><span>${crew||info}</span>`;
    el.querySelector('.remove').hidden=!e.cmd||playing;
    button.title='Bell '+BELLS[i]+' · '+name+' · '+info+(e.cmd?' · Tap to return':'');
    const node=pin[i].el;
    on(node,active);
    node.classList.toggle('set',!!e.cmd);
    node.classList.toggle('bad',bad);
    node.title=button.title+(i===3?' · Drag to steer':'');
  }
}

function meter(id,hp,next,max) {
  const el=get(id),now=hp*100/max,later=next*100/max;
  el.firstElementChild.style.width=now+'%';
  const change=el.lastElementChild;
  change.style.left=Math.min(now,later)+'%';
  change.style.width=Math.abs(later-now)+'%';
  change.classList.toggle('heal',later>now);
}

function headers(p,current=null) {
  const s=p.state,now=current??s,projected=current??p.next;
  text(get('round'),String(s.round).padStart(2,'0'));
  get('duel').hidden=s.level===1;
  text(get('duel'),'Duel '+s.level);
  get('hull').innerHTML=now.hp+' <span>/ '+HULL+'</span>';
  get('foe').innerHTML=now.foe+' <span>/ '+s.maxFoe+'</span>';
  meter('playerBar',now.hp,projected.hp,HULL);
  meter('enemyBar',now.foe,projected.foe,s.maxFoe);
  const wake=now.wake+(projected.wake!==now.wake?' → '+projected.wake:'');
  get('wake').innerHTML=art('wave')+' Wake '+wake+(!current && p.breach?' · Breach!':'');
  get('wake').classList.toggle('danger',(!current&&p.breach)||projected.wake>=70);
  const a=p.incoming;
  get('enemyOrder').innerHTML=(!now.foe?'Sinking':`Salvo ${a.power} after IV · ${STATIONS[a.station]}`)+art('target');
}

function crew(p,progress=null) {
  const now=progress??p.events[3];
  const free=CREW.length-now.used;
  get('crew').innerHTML='Crew <b>'+Math.max(0,free)+'/4</b> <span>free</span>';
  get('sailors').innerHTML=CREW.split('').map(c=>{
    const e=p.events.find(e=>e.crew.includes(c));
    const busy=e && (!progress || e.index<=progress.index);
    return `<b class="${busy?'busy':''}" title="${busy?BELLS[e.index]+' · '+e.cmd.name:'Ready'}">${c}</b>`;
  }).join('');
  for(const [id,el] of Object.entries(station)) {
    const fault=now.faults.includes(id);
    const repaired=!fault && p.state.faults.includes(id);
    el.disabled=!!progress || !fault;
    el.classList.toggle('fix',repaired);
    el.classList.toggle('broken',fault);
    el.title=fault?FAULT[id]+' · Emergency repair, 1 crew':repaired?'Repair planned':STATIONS[id]+' ready';
    el.setAttribute('aria-label',STATIONS[id]+' · '+el.title);
  }
}

export function tip(p) {
  if(p.reason) return p.reason;
  if(p.breach) return 'Breach at 100 Wake · 9 damage from below';
  if(p.next.outcome==='won') return 'Sinking shot · their return fire will fall silent.';
  if(p.next.outcome==='lost') return 'This course will sink the brig.';
  const miss=p.shots.find(e=>!e.shot.hits);
  if(miss) {
    if(p.events.some(e=>e.index>miss.index && e.turn)) return 'You fire before you turn. Try moving the turn card ahead of the shot.';
    return miss.shot.miss==='Out of range'?'Too far away. Try firing at a closer bell.':'Your shot points away from the target. Turn or move the shot.';
  }
  const lesson=p.state.round===1 && OPENING.every(key=>p.state.deck.hand.includes(key));
  if(!p.order.slots.some(Boolean) && lesson && p.order.course===0) return 'You sail forward automatically. Try Pump out, then Hard port to dodge.';
  if(!p.order.slots.some(Boolean) && p.state.faults.includes('helm')) return 'Your helm is jammed. Repair it to make a full turn.';
  if(!p.order.slots.some(Boolean)) return p.danger?'Finish outside the stripes. Turn with a blue card or use Steer.':
    p.chase?'Clear of the stripes. Their bow gun can still reach you.':'Your course is clear. Play a card to line up a shot.';
  if(!p.dealt && p.used<4 && lesson) {
    if(p.events[3].faults.includes('guns')) return 'Your guns are flooded. Play Pump out before firing.';
    if(p.order.course===0 && p.events[1].turn && !p.order.slots[2]) return 'Turning at II clears the stripes. Try Broadside at III.';
    if(p.order.course===0 && p.order.slots[0] && !p.order.slots[1]) return 'Play Hard port at II to turn left and dodge the salvo.';
  }
  if(p.damage) return 'Salvo will hit the '+STATIONS[p.damage].toLowerCase()+'. Steer out of the stripes or brace.';
  if(p.chase && p.hurt) return 'Outside the stripes, but close enough for their bow gun to hit.';
  if(p.blast && !p.hurt) return 'Guard absorbs all '+p.blast+' incoming damage.';
  return 'You finish clear and keep this heading next turn.';
}

export function renderPlan(p,history,over=false,mode='') {
  get('game').dataset.phase=over?'over':'plot';
  get('end').hidden=!over;
  const fix=get('repair'),fault=p.events[3].faults[0];
  fix.hidden=over || !fault;
  if(fault) {
    fix.dataset.fault=fault;
    fix.innerHTML=art('repair')+'Repair '+fault+' <b>1'+art('sailor')+'</b>';
    fix.title=FAULT[fault]+' '+fault+' · Queue an emergency repair for 1 crew';
  }
  lastFrame='';
  headers(p,over?p.next:null);
  get('back').disabled=get('replay').disabled=!history.length;
  get('clear').disabled=!p.order.slots.some(Boolean);
  get('dock').disabled=over;
  const count=Object.values(p.rig).filter(Boolean).length;
  get('upgrades').hidden=!count;
  text(get('upgrades'),String(count));
  if(over) {
    const won=p.next.outcome==='won';
    get('claim').hidden=!won;
    get('again').classList.toggle('primary',!won);
    text(get('resultLine'),'Turn '+p.state.round+' · '+(won?'Victory':'Defeat'));
    text(get('result'),won?'The corsair sinks':'Lost to the Reach');
    text(get('report'),(won?p.next.hp+' hull left':p.next.foe+' enemy hull left')+' · '+p.next.wake+' Wake · '+history.reduce((n,p)=>n+p.dealt,0)+' damage dealt');
    return;
  }
  renderTrack(p);
  renderFan(p,mode);
  crew(p);
  const helm=get('steer');
  const limit=Math.max(...p.events.map(e=>e.limit));
  helm.min=-limit;
  helm.max=limit;
  helm.value=p.order.course;
  const turn=Number(helm.value);
  const side=turn<0?'left':'right';
  const heading=turn?Math.abs(turn)+'° '+side:'Centre';
  text(get('rudder'),turn?(turn<0?'Left':'Right'):'Steer');
  get('openHelm').classList.toggle('turned',turn!==0);
  get('openHelm').setAttribute('aria-label','Steer · rudder '+heading.toLowerCase());
  for(const button of get('helmPanel').querySelectorAll('[data-course]')) on(button,+button.dataset.course*limit===turn);
  get('trace').disabled=!!p.reason;
  text(get('angle'),heading);
  helm.setAttribute('aria-valuetext',heading);
  helm.title='Rudder · up to '+limit+'°'+(limit<p.limit?' until repaired':'');
  text(get('length'),Math.round(p.length)+' m');
  get('numbers').innerHTML=`<span>Deal <b>${p.dealt}</b></span><span>Take <b>${p.taken}</b></span>`;
  get('commit').disabled=!!p.reason;
  const label=p.reason?'Revise orders':p.breach?'Risk breach':'Sail four bells';
  text(get('sailText'),label);
  text(get('hint'),tip(p));
  get('hint').classList.toggle('danger',!!(p.reason || p.breach || p.next.outcome==='lost'));
  get('hint').title=tip(p);
  text(get('reader'),'Bell '+BELLS[p.focus]+'. '+tip(p)+' Deal '+p.dealt+', take '+p.taken+', Wake '+p.next.wake);
}

export function setCamera(deck,flat) {
  get('view').hidden=!!flat;
  get('flat').hidden=!flat;
  on(get('low'),deck);
  on(get('high'),!deck);
}

// Keep bells in sailing order when a sharp bend projects two positions
// less than a button width apart. A hairline joins any offset button
// to its true position, and the wheel stays on the end of the course.
export function locateBells(points,w,h,{edge=0,header=0,start=null}={}) {
  const compact=w<760 || h<425;
  const gap=compact?30:32;
  const coords=points.map(v=>({...v}));
  for(let n=0;n<6;n++) {
    for(let i=3;i>=0;i--) {
      const q=coords[i];
      for(let j=3;j>i;j--) {
        const b=coords[j];
        const dx=q.x-b.x,dy=q.y-b.y;
        const d=Math.hypot(dx,dy);
        const shift=gap+(j===3?5:0)-d;
        if(shift>0) {
          q.x+=d>0?shift*dx/d:-shift;
          q.y+=d>0?shift*dy/d:0;
        }
      }
      q.x=clamp(q.x,20,w-(i===3?24:20));
      const inHeader=q.x<edge+16 || q.x>w-edge-16;
      q.y=clamp(q.y,inHeader?header+16:42,h-(w<=760?86:61));
    }
  }
  // At the lower edge a vertical push can run into the controls.
  // In that case use the nearest clear slot to either side.
  for(let i=2;i>=0;i--) {
    const a=coords[i],fixed=coords.slice(i+1);
    const clear=x=>(a.y>=header+16 || x>=edge+16 && x<=w-edge-16) &&
      (!start || Math.hypot(x-start.x,a.y-start.y)>=23) &&
      fixed.every(q=>Math.hypot(q.x-x,q.y-a.y)>=gap-1);
    if(clear(a.x)) continue;
    for(let j=1;j<=4;j++) {
      const x=[a.x+j*gap,a.x-j*gap].find(x=>x>=20 && x<=w-20 && clear(x));
      if(x!==undefined) {a.x=x;break;}
    }
  }
  return coords;
}
let marked;
function showFinish(view,p,coords,w,h,zone) {
  const tag=get('arrival');
  if(marked!==p) {
    marked=p;
    const {label,tone}=landing(p);
    text(tag.lastElementChild,label);
    tag.dataset.tone=tone;
    pin[3].el.setAttribute('aria-label','Bell IV · Finish · '+label+'. Drag to steer.');
  }
  const ships=[zone.start,view.project(p.state.enemy,18)];
  const label=labelSpot(coords,ships,w,h,tag.offsetWidth,tag.offsetHeight,zone);
  tag.style.transform='translate('+label.x+'px,'+label.y+'px)';
}
export function movePins(view,p,hidden) {
  get('pins').hidden=hidden;
  if(hidden) return;
  const w=get('sea').clientWidth,h=get('sea').clientHeight;
  const badge=get('sea').querySelector('.ship');
  const zone={edge:badge.offsetLeft+badge.offsetWidth+3,header:badge.offsetTop+badge.offsetHeight+3,
    start:view.project(p.state.player,10),top:w<=760?59:9,bottom:w<=760?70:54};
  const points=p.events.map(e=>view.project(e.at));
  const coords=locateBells(points.map((q,i)=>{
    if(i===3) return q;
    // Set the bell numbers on the outside of the curve, so a straight
    // passage remains visible right back to the sails.
    const last=view.project(p.sail((i+.78)/4)),next=view.project(p.sail((i+1.22)/4));
    const a=Math.atan2(next.y-last.y,next.x-last.x);
    const r=(w<760?24:32)*(p.turn>0?-1:1);
    return {x:q.x-r*Math.sin(a),y:q.y+r*Math.cos(a)};
  }),w,h,zone);
  const button=get('repair');
  if(!button.hidden && !p.tracing) {
    const n={helm:-21,bow:22,guns:0}[button.dataset.fault];
    const q=view.project(step(p.state.player,p.state.player.h,n),10);
    const width=button.offsetWidth;
    const pos=q.x>w/2?1:-1;
    const x=clamp(q.x+pos*(w<600?24:57)-(pos<0?width:0),7,w-width-7);
    const bottom=h-(w<760?97:83);
    const near=coords.filter(c=>c.x>=x-20 && c.x<=x+width+20);
    const below=Math.max(q.y-2,...near.map(c=>c.y+19));
    const y=clamp(below,w<760?57:77,bottom);
    // On very short screens the station itself remains a repair button.
    button.style.visibility=near.some(c=>Math.abs(c.y-y)<18)?'hidden':'';
    button.classList.toggle('right',pos>0);
    button.style.transform='translate('+x+'px,'+y+'px)';
  }
  showFinish(view,p,coords,w,h,zone);
  for(const [i,point] of coords.entries()) {
    const {leader,el}=pin[i];
    const dx=points[i].x-point.x,dy=points[i].y-point.y;
    const d=Math.hypot(dx,dy);
    const offset='translate('+point.x+'px,'+point.y+'px)';
    el.style.transform=offset+' translate(-50%,-50%)';
    leader.hidden=d<12;
    if(!leader.hidden) leader.style.transform=offset+' rotate('+Math.atan2(dy,dx)+'rad) scaleX('+d+')';
  }
}

export function movieState(p,seq,frame,replay,paused) {
  const {beat:b,volley}=frame;
  const bar=get('progress');
  bar.style.width=100*b.elapsed/seq.duration+'%';
  const key=[b.index,b.landed,b.salvo>=0,b.struck,b.breached,paused].join('/');
  if(key===lastFrame) return;
  get('game').dataset.phase='movie';
  get('end').hidden=true;
  get('dock').disabled=true;
  get('movie').hidden=false;
  lastFrame=key;
  text(get('pause'),paused?'Resume':'Pause');
  const e=p.events[b.index];
  const now={...p.state,...e,index:b.index,used:e?.used??0};
  if(volley && !b.landed) now.foe+=volley.dealt;
  if(b.struck) {now.hp=Math.max(0,now.hp-p.hurt);now.faults=p.next.faults;}
  if(b.breached) now.hp=p.next.hp;
  headers(p,now);
  crew(p,now);
  renderTrack(p,b.index,true);
  let msg=e?BELLS[b.index]+' · '+(e.cmd?.name??'Coast'):'Under way';
  if(e?.cmd && !e.shot) msg+=' · '+effect(e);
  if(e?.shot && b.landed) msg=volley.sunk?'Sinking shot':effect(e);
  if(!p.sunk && b.salvo>=0) msg=p.chase?'Bow gun fires':'Corsair fires';
  if(b.struck) msg=p.sunk?'Corsair sunk':p.hurt?'Hit · −'+p.hurt+' hull':p.blast?'Volley blocked':'Clear of the salvo';
  if(b.breached) msg='Breach · −9 hull';
  text(get('narration'),(replay?'Replay · ':'')+msg);
}

export function impacts(view,p,frame) {
  const host=get('splashes');
  if(!frame) {if(host.firstChild) host.replaceChildren();return;}
  const {beat:b,volley}=frame;
  const fresh=volley && b.impact>=0 && b.impact<1.05;
  const enemy=b.strike>=0 && b.strike<1.03 && !p.sunk;
  const hit=b.breached?b.breach:enemy?b.strike:fresh?b.impact:-1;
  if(hit<0 || hit>1.05) {if(host.firstChild) host.replaceChildren();return;}
  const at=b.breached||enemy?p.end:volley.target;
  const q=view.project(at,19);
  const foe=!b.breached && !enemy;
  const label=b.breached?'−9':enemy?p.hurt?'−'+p.hurt:p.blast?'Guard':'Clear':volley.dealt?'−'+volley.dealt:'Miss';
  if(!host.firstChild) host.append(document.createElement('strong'));
  const el=host.firstElementChild;
  text(el,label);
  el.className=foe?'deal':'hurt';
  const x=clamp(q.x,50,get('sea').clientWidth-50),y=clamp(q.y,88,get('sea').clientHeight-72);
  el.style.transform='translate('+x+'px,'+y+'px) translate(-50%,-'+(50+82*hit)+'%)';
  el.style.opacity=clamp((1.05-hit)*3,0,1);
}
