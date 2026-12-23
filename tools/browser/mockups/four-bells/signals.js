import { aboard, BELLS, STATIONS } from '../../../../src/bells/cards.js';
import { suggest } from '../../../../src/bells/battle.js';
import { distance } from '../../../../src/bells/geometry.js';
import { MARKS } from '../../../../src/bells/tactics.js';
import { PARTIES, canBoard, boardReach, shipTarget } from '../../../../src/bells/boarding.js';
import { art } from './art.js';
import { vignette } from './illustrations.js';

const get=id=>document.getElementById(id);
const done='<button id="done" class="primary">Back aboard</button>';
const gap=e=>Math.ceil(distance(e.at,e.target));

function counterPrompt(p) {
  const {counter,answer}=p.windup;
  if(counter==='pair') return !p.reason && p.shots.some(e=>e.dealt)?'1 more hit to stop':'Stop with two hits';
  if(counter==='turn') return !p.reason && p.events.some(e=>e.bend)?'1 more turn to stop':'Turn twice to stop';
  if(counter==='quiet') return '≤30 Wake · No breach';
  return answer+' to stop';
}

function signal(p) {
  const w=p.windup;
  if(!w) return null;
  const title=w.name+(w.ready?' · Now':' · Turn '+(p.state.round+1));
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
  const text=(mark,state)=>mark.name+' · '+mark.effect+(mark.station==='guns' && canBoard(state)?' and board within '+boardReach(state)+' m':'');
  return `<h3>Set up the next hand</h3>
    <p>The last weapon to hit leaves a mark for one turn. A bow hit leaves the enemy <b>Hooked</b> for +5 on your first gun hit. A gun hit leaves them <b>Exposed</b> for +5 and −8 Wake on your first bow hit. A miss saves the bonus for a later bell. A phase break clears it.</p>
    <p><b>This turn</b> · ${active?text(active,p.state):'No mark'}${paid && !p.reason?' · Used at '+BELLS[paid.index]:''}</p>
    <p><b>Next turn</b> · ${p.reason?'Revise your orders':next?text(next,p.next):'No mark'}</p>`;
}

export function tacticsGuide(p) {
  if(!p.state.rival.strike) return '';
  return signalNotes(p)+markNotes(p)+(shipTarget(p.state.rival.kind)?
    `<h3>Boarding</h3><p>Use Board (B) to send one party per fight. Get within ${boardReach({...p.state,mark:null})} m at a free bell, or ${boardReach({...p.state,mark:'hooked'})} m if Hooked. You need a working station. It stays empty for the rest of the pass. Boarders ignore armour and leave no mark.</p>`:'');
}

// Compare actual four-bell forecasts. Each button below queues precisely
// the party and bell that produced its damage and Wake, with no spend.
function chooseParty(p,menus,queue) {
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
    get('parties').innerHTML=PARTIES.map(({id},j)=>{
      const t=choices[i]?.[j]?.trial;
      const c=t?.events[i].cmd??p.kit[id];
      const disabled=!t || !!t.reason;
      const effect=disabled?!free?'No open bell':range>reach?'Out of reach':t.reason:
        'Deal '+t.dealt+' · Take '+t.taken+' · '+t.next.wake+' Wake'+(t.breach?' · Breach!':t.next.outcome==='won'?' · Victory':t.next.outcome==='lost'?' · Sink!':'');
      return `<button data-party="${id}" ${disabled?'disabled':''}>
        <span class="boardingArt">${vignette(id)}</span><span>
        <small>${STATIONS[c.station]} · ${c.cost} crew${c.staffed?' · Deck hand':''}${c.aided?' with assist':''} · ${c.noise?'+'+c.noise+' Wake':'Quiet'}</small>
        <strong>${c.name}</strong>${c.text}<b>${effect}</b></span></button>`;
    }).join('');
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
  button.setAttribute('aria-label',title+'. '+line);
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
  function status(p,over) {
    row.hidden=over || !p.state.rival.strike;
    if(row.hidden) return;
    const open=()=>{
      menus.open(p.state.rival.name,tacticsGuide(p),done);
      get('done').onclick=menus.close;
    };
    const windup=signal(p),mark=markLine(p);
    badge(get('windup'),windup,'target');
    badge(get('mark'),mark,'chain');
    get('windup').onclick=get('mark').onclick=open;
    const board=get('board');
    board.hidden=!canBoard(p.state);
    if(!board.hidden) {
      const party=p.events.find(e=>e.cmd?.board);
      const free=p.events.filter(e=>!e.item);
      const range=Math.min(...free.map(gap));
      const reach=boardReach(p.state),near=range<=reach;
      const tip=party?'Recall · '+BELLS[party.index]:!free.length?'Bells full':range+' / '+reach+' m';
      badge(board,['Board',tip,party?'queued':near?'open':''],'anchor');
      board.title=party?'Recall boarding party (B)':!free.length?'Free a bell to board':'Closest free bell '+range+' m · Reach '+reach+' m (B)';
      board.setAttribute('aria-label',board.title);
      board.onclick=()=>party?recall(party.index):chooseParty(p,menus,queue);
    }
    row.hidden=!windup && !mark && board.hidden;
    if(!row.hidden) get('reader').textContent+=' '+[windup,mark].filter(Boolean).map(info=>info.slice(0,2).join('. ')).join('. ');
  }
  return status;
}
