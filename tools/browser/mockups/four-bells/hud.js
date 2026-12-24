import { PARTS } from '../../../../src/data/shipyard.js';
import { POSTS } from '../../../../src/bells/roles.js';
import { LOST_GEAR } from '../../../../src/bells/salvage.js';
import { phaseOf } from '../../../../src/bells/rivals.js';
import { bankText } from '../../../../src/bells/combos.js';
import { orderWork } from '../../../../src/bells/orderCards.js';
import { MARKS } from '../../../../src/bells/tactics.js';
import { HULLS, tierOf } from '../../../../src/data/hulls.js';
import { SEAS } from '../../../../src/data/archipelago.js';
import { SEA_RULES } from '../../../../src/data/seaRules.js';
import { RIVALS, finalSea, liveRule, crossingAdvice, limitFor } from '../../../../src/bells/crossing.js';
import { art, engrave } from './art.js';
import { BELLS, STATIONS, FAULT } from '../../../../src/bells/cards.js';
import { clamp } from '../sea-duel/courses.js';
import { HULL } from '../../../../src/bells/battle.js';
import { renderFan, layout } from './hand.js';
import { inspectOrder, orderEffect, orderHint, orderKind } from './outcomes.js';
import { changeHint, labelSpot, landing } from './courseGuide.js';
import { OPENING } from '../../../../src/bells/deck.js';

export const get=id=>document.getElementById(id);

const on=(el,v)=>el.setAttribute('aria-pressed',String(!!v));
const text=(el,v)=>{if(el.textContent!==v) el.textContent=v;};
const pin=[],slot=[],station={};
let lastFrame='';

export function build(cardOrders=false) {
  engrave();
  if(cardOrders) {
    document.body.classList.add('card-orders');
    get('pins').hidden=true;
    get('trace').parentElement.hidden=true;
    get('water').setAttribute('aria-label','Both ships sail automatically as your cards resolve.');
    get('hand').setAttribute('aria-label','Hand of order cards');
    get('commit').firstElementChild.innerHTML=art('bell');
    get('numbers').setAttribute('role','group');
    const plate=document.createElement('span');
    plate.id='armour';
    plate.hidden=true;
    get('foe').before(plate);
  }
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
    if(cardOrders) continue;
    const b=document.createElement('button');
    b.className='pin';
    b.dataset.bell=i;
    b.title=name+' · Select order';
    b.setAttribute('aria-label',b.title);
    b.innerHTML='<span>'+bell+'</span>';
    const leader=document.createElement('i');
    get('pins').prepend(leader);
    get('pins').append(b);
    pin.push({el:b,leader});
  }
  for(const [id,name] of Object.entries(STATIONS)) {
    const button=document.createElement('span');
    button.dataset.station=id;
    button.innerHTML=art({guns:'cannon',helm:'wheel',bow:'harpoon'}[id])+name;
    get('stations').append(button);
    station[id]=button;
  }
}

export function compare(trial,follow,plan) {
  const tip=get('inspect');
  tip.hidden=!trial;
  for(const [i,el] of slot.entries()) el.classList.toggle('peek',trial?.focus===i);
  if(plan?.state.cardOrders===true) {
    const forecast=trial && !trial.reason?trial:plan;
    headers(forecast);
    totals(forecast,forecast!==plan);
    if(!trial) return;
    tip.innerHTML='<b>If played</b> '+inspectOrder(trial);
    tip.classList.toggle('danger',!!trial.reason || trial.breach || trial.next.outcome==='lost');
    return;
  }
  if(!trial) return;
  const intent=trial.reason?'':changeHint(trial);
  const e=trial.events[trial.focus];
  const moving=e.turn || e.cmd?.extra;
  const result=trial.reason || (moving && !trial.breach?
    (trial.sunk?'Sinking shot':landing(trial).label):
    (trial.breach?'Breach · ':'')+trial.dealt+' dealt · '+trial.taken+' taken · '+trial.next.wake+' Wake');
  const combo=follow && moving?follow.name+' hits for '+follow.dealt+' at '+BELLS[follow.index]:'';
  const trigger=trial.interrupted?'Interrupt':e.cmd?.aided?'Crew −1':e.cmd?.silent?'Silenced':e.combo;
  tip.innerHTML='<b>If played</b> '+[trigger,intent,result,combo].filter(Boolean).join(' · ');
  tip.classList.toggle('danger',!!trial.reason || trial.breach);
}

export function effect(e) {
  if(!e.cmd) return 'Coast';
  if(e.error) return e.error;
  if(e.cancelled) return 'Held fire';
  if(e.cmd.board) return e.dealt+' hit · '+(e.cmd.suppress?'Fire stopped':'Boarded');
  if(e.shot) return e.dealt?e.dealt+(e.shot.rake?' stern':' hit'):e.shot.miss;
  if(e.fixed.length) return e.fixed.map(s=>STATIONS[s]).join(' + ')+' fixed';
  if(e.cmd.fix) return e.heal?'+'+e.heal+' hull':'Sound hull';
  return e.cmd.effect;
}

function renderTrack(p,at=-1,playing=false) {
  const orders=p.state.cardOrders===true;
  for(const e of p.events) {
    const i=e.index,el=slot[i],active=i===(playing?at:p.focus);
    const resting=playing || p.used>=p.hands.length;
    const name=e.cmd?.name??(orders?playing?'Pass':active?'Pick a card':'':resting?'Sail':'Open');
    const info=orders?e.cmd?orderEffect(e):'':e.cmd?effect(e):resting?'Forward':active?'Pick a card':'Sail on';
    const bad=!!(e.error || e.breach || (e.shot && !e.shot.hits));
    const button=el.firstElementChild;
    const reward=e.dealt?e.dealt+' hit':e.cmd?.bonus?'+'+e.cmd.bonus+' next hit':
      e.cmd?.shield?e.cmd.shield*(4-i)+' guard':e.cmd?.guard?e.cmd.guard+' guard':e.cmd?.next?'Banked':'';
    const crew=e.crew.split('').map(c=>`<i>${c}</i>`).join('');
    el.classList.toggle('filled',!!e.cmd);
    el.classList.toggle('combo',!!(e.combo || e.follow || e.salvage || e.cmd?.aided || e.cmd?.silent) && !e.error);
    el.classList.toggle('active',active);
    el.classList.toggle('bad',bad);
    el.classList.toggle('passed',playing && i<at);
    on(button,active);
    const post=e.cmd?.staffed?POSTS[e.cmd.staffed].name+' · −1 crew':'';
    const salvage=e.salvage?.map(id=>LOST_GEAR.find(m=>m.id===id).name).join(' + ');
    button.setAttribute('aria-label',['Bell '+BELLS[i],name,info,e.crew?'Crew '+e.crew:'',post,salvage].filter(Boolean).join(' · '));
    button.disabled=playing;
    if(orders) {
      el.dataset.kind=e.cmd?orderKind(e.cmd):'';
      el.querySelector('.assigned').innerHTML=`<strong>${name}</strong><span>${info}</span>`;
    } else {
      el.querySelector('.assigned').innerHTML=`<strong>${name}</strong><span>${crew||info}${reward && crew?'<em>'+reward+'</em>':''}</span>`;
    }
    el.querySelector('.remove').hidden=!e.cmd||playing;
    button.title=['Bell '+BELLS[i],name,info,e.combo,e.follow?e.follow.name+' +'+e.follow.bonus:'',e.cmd?.aided?'Crew −1':'',e.cmd?.silent?'Silenced':'',
      post,salvage,e.cmd?'Tap to return':''].filter(Boolean).join(' · ');
    if(orders) continue;
    const node=pin[i].el;
    on(node,active);
    node.classList.toggle('set',!!e.cmd);
    node.classList.toggle('bad',bad);
    node.title='Bell '+BELLS[i]+' · '+name+' · Select order';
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
  const maximum=s.maxHull??HULL;
  const hull=HULLS[s.hullId],region=SEAS[s.sea];
  get('duel').hidden=!!region || s.level===1;
  text(get('commandName'),hull?.name??'Storm Brig');
  text(get('rivalName'),s.rival?.name??RIVALS[s.sea]?.name??'Red Corsair');
  const rule=get('waterRule');
  rule.hidden=!region;
  if(region) {
    const short=region.name.replace(/^The /,'').split(' ')[0];
    rule.style.setProperty('--tint',region.colour);
    rule.title=tierOf(s.hullId).label+' · '+hull.name+' · '+SEA_RULES[s.sea].name+' · '+crossingAdvice(s.sea,s.approach,s.cardOrders);
    const prefix=s.campaign?s.rival.stages>1?'Phase '+(phaseOf(s)+1)+'/'+s.rival.stages:'Sea '+s.level:s.voyage?s.level+'/'+SEAS.length:'Trial';
    get('seaName').innerHTML=s.cardOrders===true?'<span>'+prefix+' · </span>'+region.name:
      prefix+' · '+short+'<span>'+region.name.slice(region.name.indexOf(short)+short.length)+'</span>';
    text(get('ruleText'),liveRule(p));
    rule.classList.toggle('danger',!!(p.toll || p.growth));
  }
  text(get('duel'),'Duel '+s.level);
  get('hull').innerHTML=now.hp+' <span>/ '+maximum+'</span>';
  get('foe').innerHTML=now.foe+' <span>/ '+s.maxFoe+'</span>';
  meter('playerBar',now.hp,projected.hp,maximum);
  get('playerBar').toggleAttribute('data-low',now.hp<=maximum/3);
  meter('enemyBar',now.foe,projected.foe,s.maxFoe);
  const wake=now.wake+(projected.wake!==now.wake?' → '+projected.wake:'');
  get('wake').innerHTML=art('wave')+' Wake '+wake+(!current && p.breach?' · Breach!':'');
  get('wake').style.setProperty('--wake',Math.min(1,projected.wake/100));
  get('wake').classList.toggle('danger',(!current&&p.breach)||projected.wake>=70);
  const a=p.incoming;
  const status=get('enemyOrder');
  if(s.cardOrders===true) {
    const stopped=!p.reason && (p.stopped || p.transition || p.sunk);
    const line=!now.foe?'Defeated':stopped?p.sunk?'Sinking':p.transition?'Phase broken':'Attack stopped':
      'Attack '+a.power+' → '+STATIONS[a.station];
    status.innerHTML=art(stopped?'check':'target')+line;
    status.classList.toggle('safe',stopped || !p.reason && !p.hurt);
    // An open plate is struck through. A boost in hand goes through a shut one.
    const {armour,trait}=s.rival??{};
    const plate=get('armour');
    plate.hidden=!armour || !now.foe;
    if(!plate.hidden) {
      const last=current?p.events[Math.max(0,current.index??0)]:p.events[3];
      const open=!trait?.sealed && p.shots.some(e=>e.index<=last.index) || last.bonus>0;
      plate.innerHTML=art('brace')+armour;
      plate.classList.toggle('open',open);
      plate.title=open?'Armour '+armour+' · Your next hit ignores it':'Takes '+armour+' off '+(trait?.sealed?'every hit':'your first hit each turn')+'. A boosted hit ignores it.';
    }
    status.title='After your orders the enemy attacks for '+a.power+'. Any unblocked damage hits your '+STATIONS[a.station].toLowerCase()+'.';
    return;
  }
  if(s.rival) {
    const attack=p.windup?.ready?'Strike':s.rival.attack;
    status.innerHTML=(!now.foe?'Defeated':p.stopped && !p.reason?'Fire stopped':`${attack} ${a.power} · ${STATIONS[a.station]}`)+art('target');
    status.title=(p.windup?.ready?p.windup.name:s.rival.style)+' Strikes after bell IV. Armour '+s.rival.armour+'.';
    return;
  }
  get('enemyOrder').innerHTML=(!now.foe?'Sinking':`Salvo ${a.power} after IV · ${STATIONS[a.station]}`)+art('target');
}

function crew(p,progress=null) {
  const now=progress??p.events[3];
  const free=p.hands.length-now.used;
  const post=POSTS[p.state.fit?.post];
  const note=post?'One sailor at '+post.name+' saves 1 crew on '+(p.state.cardOrders===true?orderWork(p.state.fit.post):post.work)+'.':'';
  get('crew').innerHTML='Crew <b>'+Math.max(0,free)+'/'+p.hands.length+'</b> <span>free</span>';
  get('crew').title=note;
  get('sailors').innerHTML=p.hands.split('').map(c=>{
    const e=p.events.find(e=>e.crew.includes(c));
    const busy=e && (!progress || e.index<=progress.index);
    return `<b class="${busy?'busy':''}" title="${busy?BELLS[e.index]+' · '+e.cmd.name:'Ready'}">${c}</b>`;
  }).join('')+(post?`<span class="posted-hand${post.name.length>5?' long':''}" title="${note}">+1 ${post.name}</span>`:'');
  for(const [id,el] of Object.entries(station)) {
    const fault=now.faults.includes(id);
    const risk=!progress && p.damage===id && p.next.faults.includes(id);
    const auto=!progress && (p.damage===id || fault) && !p.next.faults.includes(id);
    const repaired=auto || !fault && p.state.faults.includes(id) && !risk;
    const away=p.boarding?.cmd.station===id && (!progress || progress.index>=p.boarding.index);
    el.classList.toggle('away',away);
    el.classList.toggle('threat',risk);
    el.classList.toggle('fix',repaired);
    el.classList.toggle('broken',fault && !auto);
    el.title=risk?'Hit after IV · '+FAULT[id]+' next turn':away?'Away boarding until next turn':auto?'Automatic repair after IV':fault?FAULT[id]+' · Play Patch or a repair card':repaired?'Repair planned':STATIONS[id]+' ready';
    el.setAttribute('aria-label',STATIONS[id]+' · '+el.title);
  }
}

const chain=['pump','reefRun','scatter','splinter'];
const lessons=[
  'Chain fire · Play Pump out to clear your flooded guns.',
  'Play Reef run to turn left and line up both guns.',
  'Play Scattershot. Its hit adds 3 to your next hit.',
  'Finish with Splinter storm. The first hit unlocks 11 extra damage.',
];
function chainHint({state,order}) {
  if(state.voyage || state.round!==1 || state.sea!==0 || state.approach!=='full' ||
    state.deck.traded || order.keep || !chain.every(id=>state.deck.hand.includes(id))) return '';
  const step=order.slots.findIndex(item=>!item);
  if(step<0 || order.slots.some((item,i)=>i<step?item?.id!==chain[i]:!!item)) return '';
  return lessons[step];
}

export function tip(p) {
  if(p.reason) return p.reason;
  if(p.next.outcome==='lost') return (p.breach?'Wake breach · ':'')+(p.state.cardOrders===true?'These orders':'This course')+' will sink your ship.';
  if(p.state.hold && p.next.hp===1 && p.hurt) return 'Your hull stops at 1. The Leviathan cannot sink you here.';
  if(p.next.saved && !p.state.saved) return 'Heartwood will save you on 1 hull. It only works once per battle.';
  if(p.breach) return (p.breaches>1?p.breaches+' breaches':'Breach at 100 Wake')+' · '+(9*p.breaches)+' damage from below';
  if(p.next.outcome==='won') return 'Sinking shot · their return fire will fall silent.';
  if(p.transition) return 'Phase broken · their attack is cancelled. Save your remaining shots.';
  if(p.next.tender && p.next.tender.hp<p.state.tender.hp) return 'Tender −'+(p.state.tender.hp-p.next.tender.hp)+' hull. Keep one crew free or raise 3 guard.';
  if(p.drag) return 'The deep pulls you under · '+p.drag+' hull lost after IV. Finish the fight.';
  if(p.toll) return 'The bell takes '+p.toll+' hull through guard. Leave one hand free.';
  if(p.growth) return 'Vines restore '+p.growth+' enemy hull after IV. Repair a station first.';
  // A station about to break matters more. Her rule stays on the board either way.
  if(p.thorns && !(p.damage && p.next.faults.includes(p.damage))) return 'Her thorns cost you '+p.thorns+' hull. Boost a hit to avoid them.';
  if(p.boarding) return p.boarding.cmd.name+' at '+BELLS[p.boarding.index]+' · '+STATIONS[p.boarding.cmd.station]+' crew away until next turn.'+(p.stopped?' Enemy fire stopped.':'');
  if(p.stopped) return p.windup.name+' interrupted. No return fire this turn.';
  if(p.state.cardOrders===true) return orderHint(p);
  if(p.windup?.ready && p.danger && p.hurt) return p.windup.name+' · '+p.windup.answer+' or turn clear of the stripes.';
  const miss=p.shots.find(e=>!e.shot.hits);
  if(miss) {
    if(p.events.some(e=>e.index>miss.index && e.turn)) return 'You fire before you turn. Try moving the turn card ahead of the shot.';
    return miss.shot.miss==='Out of range'?'Too far away. Try firing at a closer bell.':'Your shot points away from the target. Turn or move the shot.';
  }
  if(p.state.campaign && p.blast && !p.hurt) {
    const id=p.calls.find(id=>['mist','ink','mirror','pennant','ward','ballast'].includes(id));
    if(id) return PARTS[id].name+' blocks this hit. '+(p.danger?'Turn clear or add guard to save the charge.':'Add guard to save the charge.');
  }
  const hint=chainHint(p);
  if(hint) return hint;
  const lesson=p.state.sea==null && p.state.round===1 && OPENING.every(key=>p.state.deck.hand.includes(key));
  const [first,second,third]=p.order.slots;
  if(!p.order.slots.some(Boolean)) {
    if(p.state.carry) return 'Carried over · '+bankText(p.state.carry);
    if(lesson) return 'You sail forward. Play Pump out, then Hook left to dodge and set up your guns.';
    if(p.state.faults.includes('helm')) return 'Jammed helm. Play Patch or a repair card before a turn.';
    if(p.state.mark) return MARKS[p.state.mark].name+' · '+MARKS[p.state.mark].effect+' this turn.';
    return p.danger?'Finish outside the stripes. Try a Tack card or block the salvo.':
      p.chase?'Clear of the stripes. Their bow gun can still reach you.':'You finish clear. Play a card to line up a shot.';
  }
  if(!p.dealt && p.used<p.hands.length && lesson) {
    if(first?.id==='left' && (!second || second.id==='charge')) return 'Your bow is in line. Try Harpoon and Brace for a quiet pass.';
    if(!p.events[3].faults.includes('guns') && second?.id==='port' && !third) return 'Hook left adds 3 damage. Play Broadside at III.';
    if(!p.events[3].faults.includes('guns') && second?.id==='left' && !third) return 'A sharp turn lines up your bow. Play Harpoon at III.';
    if(first?.id==='pump' && !second) return 'Hook left sets up Broadside. Tack left sets up Harpoon.';
  }
  if(p.damage && !p.next.faults.includes(p.damage)) return STATIONS[p.damage]+' will be hit and automatically repaired after IV.';
  if(p.damage) return 'Salvo will hit the '+STATIONS[p.damage].toLowerCase()+'. Turn out of the stripes or block the shot.';
  if(p.chase && p.hurt) return 'Their bow gun hits for '+p.blast+' within '+(p.state.reach??270)+' m. Add guard or sail farther.';
  if(p.interrupted) return p.windup.name+' prevented. This turn’s ordinary attack still fires.';
  if(p.next.carry) return 'Next turn · '+bankText(p.next.carry);
  if(p.next.mark) return 'Next turn · '+MARKS[p.next.mark].name+' · '+MARKS[p.next.mark].effect+'.';
  const last=p.events[3];
  if(p.order.slots.includes(null)) {
    if(last.silence) return 'The next powder shot adds no Wake.';
    if(last.assist) return 'The next paid card costs 1 less crew.';
  }
  if(p.blast && !p.hurt) return 'Guard absorbs all '+p.blast+' incoming damage.';
  return 'You finish clear and keep this heading next turn.';
}

function totals(p,preview=false) {
  const numbers=get('numbers');
  numbers.classList.toggle('previewing',preview);
  numbers.innerHTML=`<span>Deal <b>${p.dealt}</b></span>${p.state.cardOrders===true?'<span>Guard <b>'+p.guard+'</b></span>':''}<span>Take <b>${p.taken}</b></span>`;
  if(p.state.cardOrders===true) {
    numbers.title=[preview?'If played':'Planned',p.dealt+' damage',p.guard+' guard',p.taken+' taken',
      p.heal?'+'+p.heal+' repaired':'',p.thorns?p.thorns+' from thorns':'',p.next.hp+' hull left'].filter(Boolean).join(' · ');
    numbers.setAttribute('aria-label',numbers.title);
  }
}

export function renderPlan(p,history,over=false,mode='') {
  get('game').dataset.phase=over?'over':'plot';
  get('end').hidden=!over;
  lastFrame='';
  headers(p,over?p.next:null);
  get('back').disabled=get('replay').disabled=!history.length;
  get('clear').disabled=!p.order.slots.some(Boolean);
  get('fleet').disabled=get('waterRule').disabled=false;
  get('dock').disabled=over;
  get('dock').classList.toggle('vacant',!!p.state.voyage && Object.values(p.rig).filter(Boolean).length<limitFor(p.state));
  const count=Object.values(p.rig).filter(Boolean).length;
  get('upgrades').hidden=!count;
  text(get('upgrades'),String(count));
  if(over) {
    const won=p.next.outcome==='won';
    const last=finalSea(p.state),trial=p.state.sea!=null && !p.state.voyage;
    get('claim').hidden=!won;
    text(get('claim'),p.state.campaign?'Choose spoils':last?'Claim spoils':trial?'Sea trials':'Take a card');
    get('again').classList.toggle('primary',!won);
    text(get('resultLine'),'Turn '+p.state.round+' · '+(won?'Victory':'Defeat'));
    const title=p.state.rival?p.state.rival.name+' defeated':last?'Six seas cleared':p.state.sea!=null?RIVALS[p.state.sea].name+' sinks':'The corsair sinks';
    text(get('result'),won?title:'Lost to the Reach');
    text(get('report'),(won?p.next.hp+' hull left':p.next.foe+' enemy hull left')+' · '+p.next.wake+' Wake · '+history.reduce((n,p)=>n+p.dealt,0)+' damage dealt');
    return;
  }
  renderTrack(p);
  renderFan(p,mode);
  crew(p);
  get('trace').disabled=!!p.reason;
  totals(p);
  get('commit').disabled=!!p.reason;
  const normal=p.state.cardOrders===true?p.order.slots.some(Boolean)?'Resolve turn':'Pass turn':'Sail four bells';
  const label=p.reason?'Revise orders':p.next.outcome==='lost'?'Risk sinking':p.breach?'Risk breach':normal;
  text(get('sailText'),label);
  const advice=tip(p);
  text(get('hint'),advice);
  get('hint').classList.toggle('danger',!!(p.reason || p.breach || p.next.outcome==='lost'));
  get('hint').title=advice;
  const status=p.state.cardOrders===true?' '+get('enemyOrder').textContent+'. Guard '+p.guard+'.':'';
  text(get('reader'),'Bell '+BELLS[p.focus]+'. '+advice+status+' Deal '+p.dealt+', take '+p.taken+', Wake '+p.next.wake);
}

export function setCamera(deck,flat) {
  get('view').hidden=!!flat;
  get('flat').hidden=!flat;
  on(get('low'),deck);
  on(get('high'),!deck);
}

// Keep bells in sailing order when a sharp bend projects two positions
// less than a button width apart. A hairline joins any offset button
// to its true position, including IV on a return past the starting ship.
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
  for(let i=3;i>=0;i--) {
    const a=coords[i],fixed=coords.slice(i+1);
    const clear=x=>(a.y>=header+16 || x>=edge+16 && x<=w-edge-16) &&
      (!start || Math.hypot(x-start.x,a.y-start.y)>=23) &&
      fixed.every(q=>Math.hypot(q.x-x,q.y-a.y)>=gap-1);
    if(clear(a.x)) continue;
    for(let j=1;j<=5;j++) {
      const r=i===3?j*23:j*gap;
      const x=[a.x+r,a.x-r].find(x=>x>=20 && x<=w-20 && clear(x));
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
    pin[3].el.setAttribute('aria-label','Bell IV · Finish · '+label+'. Select order.');
  }
  const ships=[zone.start,view.project(p.state.enemy,18)];
  const label=labelSpot(coords,ships,w,h,tag.offsetWidth,tag.offsetHeight,zone);
  tag.style.transform='translate('+label.x+'px,'+label.y+'px)';
}
// The bars keep their corners while the ships circle, so each ship flies a
// name of its own on the water.
function pennants(view,p,hidden) {
  const sea=get('sea');
  let own=get('ownPennant');
  if(!own) {
    sea.insertAdjacentHTML('beforeend','<span id="ownPennant" class="pennant" aria-hidden="true">You</span><span id="foePennant" class="pennant" aria-hidden="true"></span>');
    own=get('ownPennant');
  }
  const foe=get('foePennant');
  own.hidden=foe.hidden=hidden;
  if(hidden) return;
  text(foe,p.state.rival.name);
  const boxes=[...sea.querySelectorAll('.ship')].map(e=>({x:e.offsetLeft,y:e.offsetTop,r:e.offsetLeft+e.offsetWidth,b:e.offsetTop+e.offsetHeight}));
  for(const [tag,at] of [[own,p.state.player],[foe,p.state.enemy]]) {
    const q=view.project(at,18),w=tag.offsetWidth,h=tag.offsetHeight;
    const x=Math.max(4,Math.min(sea.clientWidth-w-4,q.x-w/2));
    let y=Math.max(4,Math.min(sea.clientHeight-h-4,q.y-h-14));
    // Under the bars it would be lost: then it hangs below the hull.
    if(boxes.some(b=>x<b.r && x+w>b.x && y<b.b && y+h>b.y)) y=Math.min(sea.clientHeight-h-4,Math.max(q.y+16,...boxes.filter(b=>x<b.r && x+w>b.x).map(b=>b.b+3)));
    tag.style.transform='translate('+Math.round(x)+'px,'+Math.round(y)+'px)';
  }
}
export function movePins(view,p,hidden) {
  if(p.state.cardOrders===true) return pennants(view,p,hidden);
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
  get('dock').disabled=get('fleet').disabled=get('waterRule').disabled=true;
  get('movie').hidden=false;
  lastFrame=key;
  text(get('pause'),paused?'Resume':'Pause');
  const e=p.events[b.index];
  const now={...p.state,...e,index:b.index,used:e?.used??0};
  if(volley && !b.landed) now.foe+=volley.dealt;
  if(b.struck) {
    const beforeBreach=p.state.hp+p.heal-p.hurt-p.toll-p.drag-p.thorns;
    now.hp=p.breach && !b.breached?Math.max(p.next.hp,beforeBreach):p.next.hp;
    now.foe=p.next.foe;
    now.faults=p.next.faults;
  }
  headers(p,now);
  crew(p,now);
  renderTrack(p,b.index,true);
  const orders=p.state.cardOrders===true;
  let msg=e?BELLS[b.index]+' · '+(e.cmd?.name??(orders?'Pass':'Coast')):'Under way';
  if(e?.cmd && !e.shot && !e.cmd.board) msg+=' · '+(orders?orderEffect(e):effect(e));
  if(e?.cmd?.board && !b.landed) msg=STATIONS[e.cmd.station]+' crew crossing'+(orders?'':' · '+e.gap+' m');
  if(e===volley && b.landed) msg=volley.sunk?(e.cmd.board?'Ship taken':'Sinking shot'):
    orders?e.cmd.name+' · '+orderEffect(e)+(e.shot?.rake?' · Boosted':''):effect(e);
  if(e?.follow && b.landed) msg+=' · '+e.follow.name+' +'+e.follow.bonus;
  const rival=p.state.rival?.name??RIVALS[p.state.sea]?.name??'Corsair';
  if(e?.combo && (!e.shot || b.landed)) msg+=' · '+e.combo;
  if(e?.flood && b.landed) msg+=' · Guns flooded';
  if(!p.sunk && b.salvo>=0) msg=p.chase?'Bow gun fires':p.windup?.ready?p.windup.name:rival+' fires';
  if(b.struck) msg=p.transition?'Next phase · attack cancelled':p.sunk?rival+' sunk':p.stopped?'Enemy attack stopped':p.hurt?'Hit · −'+p.hurt+' hull':p.blast?'Volley blocked':'Clear of the salvo';
  if(b.struck && p.next.primed) msg+=' · '+p.windup.name+' next turn';
  if(b.struck && p.interrupted && !p.stopped) msg+=' · Wind-up broken';
  if(b.struck && p.toll) msg+=' · Bell −'+p.toll;
  if(b.struck && p.drag) msg+=' · Deep −'+p.drag;
  if(b.struck && p.damage) msg+=' · '+STATIONS[p.damage]+(p.next.faults.includes(p.damage)?' damaged':' repaired');
  if(b.struck && p.growth) msg+=' · Vines +'+p.growth;
  if(b.struck && p.regrown) msg+=' · Heals '+p.regrown;
  if(b.struck && p.thorns) msg+=' · Thorns −'+p.thorns;
  if(b.breached) msg='Breach · −'+(9*p.breaches)+' hull';
  if(p.next.outcome==='dived' && b.sink>0) msg='The Leviathan dives';
  if(b.struck && (!p.breach || b.breached) && p.next.saved && !p.state.saved) msg='Heartwood · survived on 1 hull';
  text(get('narration'),(replay?'Replay · ':'')+msg);
}

export function impacts(view,p,frame) {
  const host=get('splashes');
  if(!frame) {if(host.firstChild) host.replaceChildren();return;}
  const {beat:b,volley}=frame;
  const fresh=volley && b.impact>=0 && b.impact<1.05;
  const enemy=b.strike>=0 && b.strike<1.03 && !p.sunk && !p.transition && !p.stopped;
  const hit=b.breached?b.breach:enemy?b.strike:fresh?b.impact:-1;
  if(hit<0 || hit>1.05) {if(host.firstChild) host.replaceChildren();return;}
  const at=b.breached||enemy?p.end:volley.target;
  const q=view.project(at,19);
  const foe=!b.breached && !enemy;
  const loss=p.hurt+p.toll+p.drag+p.thorns;
  const saved=p.next.saved && !p.state.saved && (b.breached || enemy && !p.breach);
  const label=saved || enemy && p.state.hold && p.next.hp===1?'1 hull':b.breached?'−'+(9*p.breaches):enemy?loss?'−'+loss:p.blast?'Guard':'Clear':volley.dealt?'−'+volley.dealt:'Miss';
  if(!host.firstChild) host.append(document.createElement('strong'));
  const el=host.firstElementChild;
  text(el,label);
  el.className=foe?'deal':'hurt';
  const x=clamp(q.x,50,get('sea').clientWidth-50),y=clamp(q.y,88,get('sea').clientHeight-72);
  el.style.transform='translate('+x+'px,'+y+'px) translate(-50%,-'+(50+82*hit)+'%)';
  el.style.opacity=clamp((1.05-hit)*3,0,1);
}
