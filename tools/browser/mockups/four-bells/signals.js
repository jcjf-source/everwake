import { aboard, BELLS, STATIONS } from '../../../../src/bells/cards.js';
import { suggest } from '../../../../src/bells/battle.js';
import { distance } from '../../../../src/bells/geometry.js';
import { MARKS, remaining } from '../../../../src/bells/tactics.js';
import { PARTIES, boardReady, canBoard, boardReach, shipTarget } from '../../../../src/bells/boarding.js';
import { art } from './art.js';
import { vignette } from './illustrations.js';

const get=id=>document.getElementById(id);
const done='<button id="done" class="primary">Back aboard</button>';
const gap=e=>Math.ceil(distance(e.at,e.target));

// A few words for the strip. The panel has the whole sentence.
const brief={
  bow:'a bow hit',bowPair:'two bow hits',earlyPair:'two hits by II',bowBoost:'boosted bow hit',
  coldGuns:'fire no guns',restraint:'two cards or fewer',pair:'two hits',triple:'three hits',
  volley:'two boosted hits',walls:'two guard cards',hard:'one hit for 20+',boosted:'a boosted hit',
  early:'a hit by II',quickBow:'bow hit by II',quiet:'30 Wake or less',
};
function counterPrompt(p) {
  const {counter,answer,ready}=p.windup;
  // Cards only count on the turn the strike is due.
  if(p.state.cardOrders===true && !ready) return 'To stop it · '+brief[counter];
  const left=remaining(p.windup,p);
  if(left && left<remaining(p.windup,{shots:[],events:[]})) {
    const kind=({volley:'boosted hit',walls:'guard card',bowPair:'bow hit'})[counter]??'hit';
    return left+' more '+kind+(left===1?'':'s')+' to stop';
  }
  if(p.state.cardOrders===true) return 'To stop it · '+brief[counter];
  if(counter==='pair') return 'Stop with two hits';
  if(counter==='turn') return !p.reason && p.events.some(e=>e.bend)?'1 more turn to stop':'Turn twice to stop';
  if(counter==='quiet') return '≤30 Wake · No breach';
  return answer+' to stop';
}

function signal(p) {
  const w=p.windup;
  if(!w) return null;
  const cards=p.state.cardOrders===true;
  const title=w.name+(w.ready?' · Now':' · Turn '+(p.state.round+1))+
    (cards && !w.ready?'<i> · +'+w.extra+' to '+STATIONS[w.station]+'</i>':'');
  if(p.reason) return [title,w.answer,'warn'];
  if(p.sunk || p.transition) return [title,'Attack cancelled','safe'];
  if(p.interrupted) return [title,w.ready?'Strike stopped':'Wind-up broken','safe'];
  if(w.ready && !p.danger) return [title,p.chase?'Evaded · Bow '+p.blast:'Evaded · Clear',p.chase?'warn':'safe'];
  return [title,counterPrompt(p),w.ready?'due':'warn'];
}

function signalNotes(p) {
  const w=p.windup;
  if(!w) return '';
  const when=w.ready?'after IV this turn':'on turn '+(p.state.round+1);
  const answer=w.answer;
  if(p.state.cardOrders===true) {
    const attack=w.ready?'The strike deals '+p.incoming.power+' damage this turn.':
      'The strike adds '+w.extra+' damage next turn. Their ordinary attack still fires this turn.';
    return `<h3>${w.name} · ${STATIONS[w.station]}</h3>
      <p>${attack} <b>${answer}</b> ${w.ready?'now':'on that turn'} to stop the strike${w.ready?'':'. Nothing you play this turn can stop it, so keep a card'}.
      ${w.counter==='walls'?'Both cards must grant guard in one turn.':remaining(w,p)!=null?'Land all the hits with weapon cards in one turn.':''} Guard still blocks damage if the strike lands.</p>`;
  }
  return `<h3>${w.name} · ${STATIONS[w.station]}</h3>
    <p>${p.state.rival.name} aims for your ${STATIONS[w.station].toLowerCase()} ${when}.
    ${w.ready?'The stripes show the full '+p.incoming.power+' damage.':'The strike adds '+w.extra+' to the next striped attack. The ordinary shot still fires this turn.'}</p>
    <p><b>${answer}</b> ${w.ready?'now':'on either turn'} to interrupt. ${w.counter==='pair'?'Both weapon hits must land in the same pass.':''}
    You can also finish outside the stripes on the strike turn. Within ${p.state.reach} m, expect a weaker shot for ${p.state.bow}.</p>`;
}

function markLine(p) {
  const active=MARKS[p.state.mark],next=!p.reason && MARKS[p.next.mark];
  const used=!p.reason && p.events.find(e=>e.follow);
  if(used) return [active.name+' +'+active.bonus,'Used at '+BELLS[used.index],'safe'];
  if(active) return [active.name,STATIONS[active.station]+' +'+active.bonus+' now','safe'];
  if(next) return [next.name,STATIONS[next.station]+' +'+next.bonus+' next',''];
  return null;
}

function markNotes(p) {
  const active=MARKS[p.state.mark],next=MARKS[p.next.mark];
  const paid=p.events.find(e=>e.follow);
  const text=(mark,state)=>mark.name+' · '+mark.effect+(mark.station==='guns' && canBoard(state)?
    state.cardOrders===true?' and board immediately':' and board within '+boardReach(state)+' m':'');
  return `<h3>Set up the next hand</h3>
    <p>Your last weapon hit leaves a mark for one turn. A bow hit leaves the enemy <b>Hooked</b> for +5 on your first gun hit. A gun hit leaves them <b>Exposed</b> for +5 and −8 Wake on your first bow hit. A phase break clears the mark.</p>
    <p><b>This turn</b> · ${active?text(active,p.state):'No mark'}${paid && !p.reason?' · Used at '+BELLS[paid.index]:''}</p>
    <p><b>Next turn</b> · ${p.reason?'Revise your orders':next?text(next,p.next):'No mark'}</p>`;
}

function rivalNotes(r) {
  const lines=[r.trait?'<b>'+r.trait.line+'.</b> '+r.trait.text:'',
    r.armour?'<b>Armour '+r.armour+'.</b> Takes '+r.armour+' off '+(r.trait?.sealed?'every hit':'your first hit each turn')+'. A boosted hit ignores it.':''].filter(Boolean);
  return lines.length?'<h3>'+r.name+'</h3>'+lines.map(line=>'<p>'+line+'</p>').join(''):'';
}

export function tacticsGuide(p) {
  if(!p.state.rival.strike) return '';
  if(p.state.cardOrders===true) return rivalNotes(p.state.rival)+signalNotes(p)+markNotes(p)+(shipTarget(p.state.rival.kind)?
    `<h3>Boarding</h3><p>Send one boarding party per fight. Play a weapon first or board immediately when the enemy is Hooked, you have a Deck hand or you have fitted the grapnel.
    The party uses a working station and takes its crew away until next turn. Boarders ignore armour and leave no mark.</p>`:'');
  return signalNotes(p)+markNotes(p)+(shipTarget(p.state.rival.kind)?
    `<h3>Boarding</h3><p>Use Board (B) to send one party per fight. Get within ${boardReach({...p.state,mark:null})} m at a free bell, or ${boardReach({...p.state,mark:'hooked'})} m if Hooked. You need a working station. It stays empty for the rest of the pass. Boarders ignore armour and leave no mark.</p>`:'');
}

// A party can only use a free slot after the hit that unlocked it.
// Prefer the first legal slot so boarding never asks for aim or timing.
function boardingOrders(p) {
  const free=p.events.filter(e=>!e.item);
  if(!free.length) return {tip:'Bells full',note:'Return a queued card to make room for the party.'};
  if(!boardReady(p.state,p.shots)) return {tip:'Hit first',note:'Play a weapon to open boarding for this turn.'};
  if(!boardReady(p.state,p.shots.filter(e=>e.index<free.at(-1).index))) {
    return {tip:'Hit earlier',note:'Move your weapon to an earlier bell so the party has a free bell after it.'};
  }
  const choices=PARTIES.map(({id})=>{
    const slots=free.map(e=>suggest(p,aboard(id),e.index)).filter(Boolean);
    return slots.find(x=>!x.trial.reason)??slots.at(-1);
  });
  const ready=choices.some(x=>x && !x.trial.reason);
  return {choices,ready,tip:ready?'Send crew':'Unavailable',note:'One party per fight. The station you send stays empty until the next turn.'};
}

function partyCards(p,choices,blocked='') {
  return PARTIES.map(({id},j)=>{
    const option=choices?.[j];
    const t=option?.trial;
    const c=t?.events[option.index].cmd??p.kit[id];
    const disabled=!t || !!t.reason;
    const effect=disabled?blocked || t?.reason || '':'Deal '+t.dealt+' · Take '+t.taken+' · '+t.next.wake+' Wake'+
      (t.breach?' · Breach!':t.next.outcome==='won'?' · Victory':t.next.outcome==='lost'?' · Sink!':'');
    return `<button data-party="${id}" ${disabled?'disabled':''}>
      <span class="boardingArt">${vignette(id)}</span><span>
      <small>${STATIONS[c.station]} · ${c.cost} crew${c.staffed?' · Deck hand':''}${c.aided?' with assist':''} · ${c.noise?'+'+c.noise+' Wake':'Quiet'}</small>
      <strong>${c.name}</strong>${c.text}<b>${effect}</b></span></button>`;
  }).join('');
}

// Compare actual four-bell forecasts. Each button below queues precisely
// the party and bell that produced its damage and Wake, with no spend.
function chooseParty(p,menus,queue) {
  if(p.state.cardOrders===true) {
    const {note,choices}=boardingOrders(p);
    menus.open('Send a boarding party',`<p>${note}</p><div id="parties">${partyCards(p,choices)}</div>`,done);
    get('done').onclick=menus.close;
    for(const [i,b] of [...get('parties').children].entries()) b.onclick=()=>{
      menus.close();
      queue(aboard(b.dataset.party),choices[i].index);
    };
    return;
  }
  const reach=boardReach(p.state);
  const choices=p.events.map(e=>e.item?[]:PARTIES.map(({id})=>suggest(p,aboard(id),e.index)));
  const valid=options=>options.some(x=>x && !x.trial.reason);
  const choicesByDistance=p.events.filter(e=>!e.item).sort((a,b)=>gap(a)-gap(b));
  const first=choicesByDistance.find(e=>valid(choices[e.index]))??choicesByDistance[0];
  const free=first!==undefined;
  const crossing=p.events.map(e=>`<button data-cross="${e.index}" ${e.item?'disabled':''}>
    <b>${BELLS[e.index]}</b><span>${e.item?'In use':gap(e)+' m'}</span></button>`).join('');
  menus.open('Send a boarding party',`
    <p>One party per fight. Get within <b>${reach} m</b>${p.state.mark==='hooked'?' while Hooked':''} at a free bell. The station you send stays empty until the next hand.</p>
    <div id="crossings" role="group" aria-label="Boarding bell">${crossing}</div>
    <p id="crossingNote" role="status"></p>
    <div id="parties"></div>`,done);
  get('done').onclick=menus.close;
  function select(i) {
    for(const b of get('crossings').children) b.setAttribute('aria-pressed',String(+b.dataset.cross===i));
    const range=free?gap(p.events[i]):0;
    get('crossingNote').textContent=!free?'Return a card to free a bell.':range>reach?
      'Too far by '+(range-reach)+' m. Try a different turn card or land a bow hit for next turn.':
      'Bell '+BELLS[i]+' · '+range+' m apart. Choose an order to add it to your plan.';
    get('parties').innerHTML=partyCards(p,choices[i],!free?'No open bell':range>reach?'Out of reach':'');
    for(const b of get('parties').children) b.onclick=()=>{menus.close();queue(aboard(b.dataset.party),i);};
  }
  for(const b of get('crossings').children) b.onclick=()=>select(+b.dataset.cross);
  select(first?.index);
}

function badge(button,info,icon) {
  button.hidden=!info;
  if(!info) return;
  const [title,line,tone]=info;
  button.dataset.tone=tone;
  button.innerHTML=art(tone==='safe'?'check':icon)+'<span><b>'+title+'</b><small>'+line+'</small></span>';
  button.setAttribute('aria-label',title.replace(/<[^>]*>/g,'')+'. '+line);
}

export function battleSignals(menus,queue,recall) {
  const row=document.createElement('div');
  row.id='signals';
  row.innerHTML='<button id="windup"></button><button id="mark"></button><button id="board" aria-keyshortcuts="B"></button>';
  const rule=get('waterRule');
  const strip=document.createElement('div');
  strip.id='conditions';
  rule.before(strip);
  strip.append(rule,row);
  // The foe's name, armour and orders open the same page as the strip.
  const foe=document.createElement('button');
  foe.id='foeCard';
  get('enemyOrder').closest('.vitals').append(foe);
  function status(p,over) {
    foe.hidden=over || p.state.cardOrders!==true;
    const {name,armour,trait}=p.state.rival;
    foe.setAttribute('aria-label',[name,armour?'Armour '+armour:'',trait?.line].filter(Boolean).join(' · '));
    const open=()=>{
      menus.open(name,tacticsGuide(p),done);
      get('done').onclick=menus.close;
    };
    foe.onclick=open;
    row.hidden=over || !p.state.rival.strike;
    if(row.hidden) return;
    const windup=signal(p),mark=markLine(p);
    badge(get('windup'),windup,'target');
    badge(get('mark'),mark,'chain');
    get('windup').onclick=get('mark').onclick=open;
    const board=get('board');
    board.hidden=!canBoard(p.state);
    if(!board.hidden) {
      const party=p.events.find(e=>e.cmd?.board);
      if(party) {
        badge(board,['Board','Recall · '+BELLS[party.index],'queued'],'anchor');
        board.title='Recall boarding party (B)';
      } else if(p.state.cardOrders===true) {
        const {tip,ready,note}=boardingOrders(p);
        badge(board,['Board',tip,ready?'open':''],'anchor');
        board.title='Board (B) · '+note;
      } else {
        const free=p.events.filter(e=>!e.item);
        const range=Math.min(...free.map(gap));
        const reach=boardReach(p.state),near=range<=reach;
        badge(board,['Board',!free.length?'Bells full':range+' / '+reach+' m',near?'open':''],'anchor');
        board.title=!free.length?'Free a bell to board':'Closest free bell '+range+' m · Reach '+reach+' m (B)';
      }
      board.setAttribute('aria-label',board.title);
      board.onclick=()=>party?recall(party.index):chooseParty(p,menus,queue);
    }
    row.hidden=!windup && !mark && board.hidden;
    if(!row.hidden) get('reader').textContent+=' '+[windup,mark].filter(Boolean).map(info=>info.slice(0,2).join('. ')).join('. ');
  }
  return status;
}
