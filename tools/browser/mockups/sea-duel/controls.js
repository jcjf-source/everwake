import { shotPath } from './pass.js';
import { GATES, SAILS, CROSS, clamp } from './courses.js';
import { HULL, FOE, SHOT_MIN, SHOT_MAX, WEAPONS, windows } from './duel.js';
import { alternatives } from './layout.js';
import { icon } from './icons.js';

export const get=id=>document.getElementById(id);
const text=(id,s)=>{get(id).textContent=s;};
const shown=(id,visible)=>{get(id).hidden=!visible;};
const gauge=(id,n,total)=>{get(id).style.width=100*n/total+'%';};
const pct=n=>100*(n-SHOT_MIN)/(SHOT_MAX-SHOT_MIN);
const turn=n=>'Turn '+String(n).padStart(2,'0');
const ringNames=['Inner','Middle','Outer'];
const lessons={
  rings:['I · Rings','Pick the ring you want to finish on. Both ships carry on round the same centre. The inner ring turns you faster. Try Inner with the harpoon at 60% to slip inside the corsair’s first volley.'],
  helm:['II · Free helm','Drag the gold wheel across the sea, or steer with the rudder. Negative angles turn to port. Reef the sails for a short pass or set full sail to carry on farther. Your next turn begins on this heading.'],
  gates:['III · Tide gates','Choose a glowing gap. Foam sheds 20 extra Wake. Crest adds 4 damage once you pass through it at 46%. Shelter blocks 6 damage. The current after each gate sets your next heading.'],
};
export const prompts={
  rings:'Choose a ring. Finish clear of the striped water.',
  helm:'Drag the wheel to bend your course. Trim the sails to change its length.',
  gates:'Pick a gap in the swell. Each current bends your course.',
};
const rudder=n=>n===0?'Dead ahead':Math.abs(n)+'° '+(n<0?'port':'starboard');
export function describe(p) {
  if(p.collision!==null) return 'Collision course. Choose a different heading.';
  if(p.trapped) return 'No room to turn next. Choose a wider pass.';
  const {shot,order}=p;
  const window=order.weapon==='brace'?'Braced':shot.hits?shot.rake?'Stern hit':shot.arc.label+' hit':shot.miss;
  const risk=p.breach?'Breach at 100 Wake':p.sunk?'Return fire stopped':
    p.hurt?'In the volley':p.danger?'Volley blocked':'Clear at exit';
  return [window,Math.round(shot.range)+' m',risk].join(' · ');
}

function firingTrack(p) {
  const {order,shot}=p;
  const hold=order.weapon==='brace';
  const slots=windows(p,order.weapon);
  get('fire').value=order.fire;
  get('fire').disabled=hold;
  get('align').disabled=hold || shot.hits || !slots.length;
  text('align',hold?'Holding':shot.hits?'In arc':slots.length?'Line up':'No shot');
  text('percent',hold?'—':order.fire+'%');
  const ranges=[];
  get('windows').replaceChildren(...slots.map(({from,to,damage})=>{
    const s=document.createElement('span');
    s.style.left=pct(from)+'%';
    s.style.width=(pct(to)-pct(from))+'%';
    if(damage>WEAPONS[order.weapon].power) s.className='strong';
    const last=ranges.at(-1);
    if(last && last.to===from-1) last.to=to;
    else ranges.push({from,to});
    return s;
  }));
  const name=ranges.map(({from,to})=>(from===to?from:from+'–'+to)+'%').join(' or ');
  const advice=hold?'Block 9 · Mend up to 3':!slots.length?'Change heading or weapon':
    (shot.miss?shot.miss+' · ':'Window ')+name;
  text('advice',advice);
  get('fire').setAttribute('aria-valuetext',order.fire+'% of course, '+advice);
  get('advice').className=shot.hits?'teal':hold?'':'gold';
}

export function scores(p,now=null) {
  const {state:s,next}=p;
  const {hp,foe,wake}=now??s;
  text('hp',hp+' / '+HULL);
  text('foe',foe+' / '+FOE);
  gauge('hpGauge',hp,HULL);
  gauge('foeGauge',foe,FOE);
  text('round',turn(s.round));
  text('wake',now?'Wake '+wake:p.breach?'Breach · 9 damage':'Wake '+s.wake+' → '+next.wake);
  get('wake').className=!now && p.breach?'red':'';
  text('threat',foe===0?'Sunk':'Salvo · '+p.incoming.power+' at exit');
}

function courses(p) {
  const {order,state}=p;
  const {mode}=state;
  const drag=mode==='helm',gates=mode==='gates';
  text('moveTitle',gates?'Gate':drag?'Helm':'Ring');
  text('handling',drag?rudder(order.course)+' · '+SAILS[order.sail]+' m':
    gates?GATES[order.course].name+' current':['Gain angle','Hold course','Keep range'][order.course]);
  shown('paths',!drag);
  shown('rudder',drag);
  get('arc').value=order.course;
  get('arc').setAttribute('aria-valuetext',rudder(order.course));
  for(const button of get('paths').children) {
    const i=+button.dataset.path;
    if(button.dataset.design===mode) continue;
    button.dataset.design=mode;
    button.innerHTML=gates?'<span>'+(i+1)+' · '+GATES[i].name+'</span><em>'+GATES[i].effect+'</em>':
      '<b>'+(i+1)+'</b><span>'+ringNames[i]+'</span>';
  }
  for(const [selector,key] of [['mode',mode],['path',order.course],['sail',order.sail],['weapon',order.weapon]]) {
    for(const b of document.querySelectorAll('button[data-'+selector+']')) {
      b.setAttribute('aria-pressed',b.dataset[selector]===String(key));
    }
  }
  const [title,lesson]=lessons[mode];
  get('lesson').innerHTML='<b>'+title+'</b><p>'+lesson+'</p>';
}

export function showPlan(p,canUndo,completed,hint) {
  const {order,state,shot}=p;
  get('lab').dataset.mode=state.mode;
  get('lab').dataset.phase=completed?'over':'plot';
  shown('orders',!completed);
  shown('progress',false);
  shown('finish',completed);
  get('undo').disabled=get('replay').disabled=!canUndo;
  scores(p,completed?p.next:null);
  courses(p);
  text('orientation',order.weapon==='brace'?'Guard':order.weapon==='iron'?'Quiet · Bow':'Loud · '+shot.arc.label);
  firingTrack(p);
  const blocked=p.collision!==null || p.trapped;
  text('deal',blocked?'—':p.dealt);
  text('take',blocked?'—':p.taken);
  get('take').className=p.taken?'':'clear';
  get('go').toggleAttribute('data-warning',p.breach || p.taken>=state.hp);
  get('go').disabled=blocked;
  const action=p.trapped?'Too close':blocked?'Collision':order.weapon==='brace'?'Sail & brace':!shot.hits?'Fire wide':'Sail & fire';
  get('go').querySelector('span').textContent=action;
  if(completed) {
    text('lastTurn',turn(state.round)+' · '+lessons[state.mode][0]);
    text('result',p.next.outcome==='lost'?'Lost to the Reach':'The corsair sinks');
    text('summary','Storm Brig · '+p.next.hp+' hull remaining · '+p.next.wake+' Wake');
    text('live',get('result').textContent+'. '+get('summary').textContent+'.');
    showHint('');
    return;
  }
  showHint(blocked?describe(p):hint??describe(p));
  text('live',turn(state.round)+'. '+describe(p)+'. Deal '+p.dealt+', take '+p.taken+'.');
}
export function showHint(s) {
  text('hint',s);
  shown('hint',!!s);
}

export function showCamera(close) {
  get('deck').setAttribute('aria-pressed',close);
  get('above').setAttribute('aria-pressed',!close);
  get('field').dataset.lens=close?'deck':'high';
}

export function playback(p,playing,ticking) {
  get('lab').dataset.phase='sailing';
  shown('orders',false);
  shown('progress',true);
  shown('finish',false);
  get('undo').disabled=get('replay').disabled=true;
  scores(p,p.state);
  showHint('');
  text('action',(playing?'Replay · ':'')+turn(p.state.round));
  text('event',ticking);
  gauge('elapsed',0,1);
}
export function playStatus(p,beat,note) {
  const {state:s,next}=p;
  const hp=Math.max(0,s.hp+p.heal-(beat.struck?p.hurt:0)-(beat.breached?9:0));
  const foe=beat.landed?next.foe:s.foe;
  const foamed=p.gate===GATES[0] && beat.t>=CROSS;
  const wake=Math.max(0,s.wake+(beat.fired?WEAPONS[p.order.weapon].noise:0)-(foamed?20:0));
  scores(p,{hp,foe,wake:beat.breached?next.wake:wake});
  text('event',note);
  gauge('elapsed',beat.elapsed,beat.length);
}

// Project each impact at its actual position on the sea in either view.
export function impacts(view,p,b) {
  const el=get('flashes');
  if(!b) {
    if(el.childElementCount) el.replaceChildren();
    return;
  }
  const pop=(key,at,age,s,colour)=>{
    let node=get(key);
    if(age<0 || age>1.17) {node?.remove();return;}
    if(!node) {
      node=document.createElement('span');
      node.id=key;
      node.className=colour;
      node.textContent=s;
      el.append(node);
    }
    const rise=s==='Miss'?5:43;
    const {x,y}=view.project(at,rise+age*16);
    node.style.left=clamp(x,57,el.clientWidth-57)+'px';
    node.style.top=clamp(y,88,el.clientHeight-32)+'px';
    node.style.opacity=clamp((1.17-age)/.55,0,1);
  };
  if(p.order.weapon!=='brace') {
    pop('volley',shotPath(p,false).target,b.impact,p.dealt?'−'+p.dealt:'Miss',p.dealt?'teal':'');
  }
  if(!p.sunk) pop('answer',shotPath(p,true).target,b.strike,
    p.hurt?'−'+p.hurt:p.blast?'Blocked':'Miss',p.hurt?'red':'');
  if(p.breach) pop('breach',p.end,b.breach,'−9','red');
  if(p.gate) {
    const age=(b.t-CROSS)*6;
    if(age>0 && b.landed && b.impact<=1.17) get('current')?.remove();
    else pop('current',p.sail(CROSS),age,p.gate.effect,'gold');
  }
}

// Pins track the same projected points as the gold line. Keep their hit
// targets apart in portrait without sliding them along the path.
export function markers(p,select) {
  const el=get('marks');
  const mode=p.state.mode;
  const drag=mode==='helm';
  const opts=drag?[{course:p.order.course,end:p.end}]:alternatives(p);
  // Keep a live touch's original element mounted as the course bends.
  // Replacing it mid-drag loses the touchend event on some browsers.
  if(el.dataset.view!==mode) {
    el.replaceChildren();
    el.dataset.view=mode;
  }
  const tiles=opts.map(({course,end},i)=>{
    const existing=el.children[i];
    if(existing) {
      existing.setAttribute('aria-pressed',String(course===p.order.course));
      return {b:existing,at:end};
    }
    const b=document.createElement('button');
    b.className='pin'+(drag?' drag':'');
    b.type='button';
    b.dataset.pin=String(i);
    const gates=mode==='gates';
    if(gates) b.style.setProperty('--gate',GATES[i].colour);
    const label=drag?'Drag the wheel on the sea':gates?GATES[i].name+' gate':ringNames[i]+' ring';
    if(drag) {b.tabIndex=-1;b.setAttribute('aria-hidden','true');}
    b.setAttribute('aria-label',label);
    b.setAttribute('aria-pressed',String(course===p.order.course));
    b.title=label;
    b.innerHTML='<span>'+(drag?icon('wheel'):i+1)+'</span>';
    if(!drag) b.addEventListener('click',()=>select(course));
    el.append(b);
    return {b,at:end};
  });
  const pos=[];
  return (view,off)=>{
    if(el.hidden!==off) el.hidden=off;
    if(off) return;
    const field=el.getBoundingClientRect();
    for(let i=0;i<tiles.length;i++) {
      const {at,b}=tiles[i];
      const point=view.project(at);
      const scale=field.width<=560?39:46;
      let x=point.x;
      const y=point.y;
      for(let j=0;j<i;j++) {
        const dz=y-pos[j].y;
        if(Math.abs(dz)<scale && Math.hypot(pos[j].x-x,dz)<scale) {
          x=pos[j].x+(x<pos[j].x?-1:1)*Math.sqrt(scale**2-dz**2);
        }
      }
      x=clamp(x,22,field.width-22);
      pos[i]={x,y};
      b.style.left=x+'px';
      b.style.top=y+'px';
    }
  };
}
