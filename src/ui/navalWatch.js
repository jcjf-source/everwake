import { regionalSignal } from './seaRules.js';
/** The watch reads the same forecast as End round. Keep the display
 * separate from the order rules and from the dock's scrolling pages. */
import { crewOf, capacity } from '../data/shipyard.js';
import { tenderHull } from '../data/convoys.js';
import { FOES, maxHull, wakeWord, orders, incoming, cardsUsed, minNoise, maxNoise, helmPreview } from '../systems/naval.js';
import { intentText, phaseName, heart, submerged } from '../systems/navalIntents.js';
import { breakerText } from '../systems/breakers.js';
import { chainText, RESONANCE } from '../systems/fallingChain.js';
import { armourRating } from '../systems/seaThreat.js';
import { SURFACING, holdOf, scarAt } from '../systems/surfacing.js';
import { deck } from './navalDeck.js';

const paths={
  left:'M21 12H3M11 5L3 12L11 19M15 7V17',
  right:'M3 12H21M13 5L21 12L13 19M9 7V17',
  turn:'M10 5H16A6 6 0 1 1 16 17H3M6 13L2 17L6 21M12 2L8 5L12 8',
  guns:'M4 15L2 11L17 3L20 8L11 14M7 14A3.5 3.5 0 1 0 7 21A3.5 3.5 0 1 0 7 14M10 18H22M15 4L18 9',
  spear:'M3 21L18 6M12 6L21 3L18 12L16 8ZM3 14L10 21M6 16L8 18',
  chain:'M4 13L3 14A4.5 4.5 0 0 0 10 21L14 17A4.5 4.5 0 0 0 13 10M20 11L21 10A4.5 4.5 0 0 0 14 3L10 7A4.5 4.5 0 0 0 11 14',
  guard:'M12 2L21 5V10Q21 17 12 22Q3 17 3 10V5ZM7 9L12 5L17 9M12 5V17',
  repair:'M3 18L13 8L16 11L6 21L3 21ZM8 7L13 2L17 5L22 10L18 14ZM6 11L3 8L6 5',
  flee:'M4 22V2M4 3C11 1 13 8 21 4L18 9L21 14C13 18 11 11 4 13',
  hull:'M2 12L12 15L22 12L18 19H6ZM12 3V15M5 10L12 5L19 10',
  wake:'M2 17Q5 13 8 17T14 17T22 17M2 12Q6 7 9 12T16 12L19 10M4 6L8 4L12 6',
  cargo:'M3 7L12 3L21 7V18L12 22L3 18ZM3 7L12 11L21 7M12 11V22M8 5L17 9V13',
};
const glyph=id=>paths[id]?'<svg class="watch-glyph" aria-hidden="true" viewBox="0 0 24 24"><path d="'+paths[id]+'"/></svg>':'';
const full=(n,limit)=>Math.max(0,Math.min(100,100*n/limit));
function meter(value,total,name,marks=1) {
  return `<i aria-hidden="true" class="watch-meter ${name}">
    <i style="width:${full(value,total)}%"></i>
    ${Array.from({length:marks-1},(_,i)=>'<em style="left:'+(name==='watch-wake'?[34,70][i]:100*(i+1)/marks)+'%"></em>').join('')}
  </i>`;
}

function instruments(s,escort,alert) {
  const hull=maxHull(s);
  const cargo=escort?s.convoy.hp:s.cargo;
  const room=escort?tenderHull(s.convoy):s.ranks?capacity(s):null;
  return `<span class="watch-gauge ${alert?'alert':''}">${glyph('hull')}<span>Hull <b>${s.hull}/${hull}</b></span>
      ${meter(s.hull,hull,'watch-hull')}</span>
    <span class="watch-gauge hold">${glyph(escort?'hull':'cargo')}<span>${escort?'Tender':'Cargo'}
      <b>${cargo}${room?'/'+room:''}${s.crown&&cargo?' ♛':''}</b></span>
      ${room?meter(cargo,room,'watch-cargo'):''}</span>
    <span class="watch-gauge noise ${s.wake>=70?'alert':''}">${glyph('wake')}
      <span>Wake <b>${s.wake}<span>/100</span></b> <small>${wakeWord(s.wake,s.finished)}</small></span>
      ${meter(s.wake,100,'watch-wake',3)}</span>`;
}

function pennant(b,name) {
  const foe=FOES[b.kind];
  const phases=b.boss?(b.kind==='leviathan'?4:3):1;
  const limit=b.maxHp??foe.hp;
  const rating=armourRating(b);
  const defence=rating?'<span class="watch-armour '+(b.shattered?'split':'')+'">'+glyph('guard')+
    (b.shattered?'Broken':'Armour '+rating)+'</span>':'';
  return `<div class="foe-pennant">
    <small>Round ${b.round} · ${b.boss?phaseName(b):foe.attack} · ◆ ${heart(b)?'Heart':foe.weak}</small>
    <h2>${name} <span>${b.hp} / ${limit}</span>${defence}</h2>
    ${meter(b.hp,limit,'watch-enemy',phases)}
  </div>`;
}

function compass(s,o) {
  const move=helmPreview(s,o.id);
  if(!move) return o.hint;
  const {direct,loss,riding,sinks}=move;
  return (sinks?'Sinks':loss?'Take '+loss:'Safe')+(direct?' · ◆':'')+(riding?' · Ride':'');
}

function weapon(s,o) {
  if(o.disabled || !maxNoise(s,o.id)) return o.hint;
  const low=minNoise(s,o.id),high=maxNoise(s,o.id);
  return o.hit+(o.id==='chain'?' · Stop red':' hit')+' · <span class="long">Wake </span>+'+low+(high===low?'':'–'+high);
}

function orderButton(s,o) {
  const helm=['left','right','turn','leadline'].includes(o.id);
  const power=maxNoise(s,o.id);
  const card=o.charges!==undefined;
  const hint=helm?compass(s,o):power && !card?weapon(s,o):o.hint;
  const brief={repair:'Repair',turn:'Turn',right:'Starboard',left:'Port',guns:'Guns'};
  const classes=[o.risk?'at-risk':'',power?'powder':['spear','guns'].includes(o.id)?'quiet':'',helm?'steer':''].join(' ');
  const caption=o.label.replace('← ','').replace(' →','');
  const text=brief[o.id]?'<span class="long">'+caption+'</span><span class="short">'+brief[o.id]+'</span>':o.label;
  const rings=power && !o.disabled && s.battle.falling && !s.battle.falling.rang && !submerged(s.battle);
  const description=o.label+' · '+o.cost+' crew · '+o.hint+(power?' · Up to '+power+' Wake':'')+
    (rings?' · Falling chain +'+RESONANCE+' force':'')+(helm?' · '+hint:'')+(o.shatters?' · Break armour this round':'');
  return `<button data-order="${o.id}" ${o.disabled?'disabled':''} class="${classes}" title="${description}" aria-label="${description}">
    ${glyph(o.id)}<span class="watch-action"><strong>${o.risk?'! ':''}${text}${card?' ×'+o.charges:''}${o.shatters?'<em>Break</em>':''}</strong>
      <small>${hint}</small></span>
    <b class="watch-cost ${o.cost?'':'free'}">${o.cost||'0'}</b>
  </button>`;
}

function commandPanel(s,forecast) {
  const b=s.battle;
  const {loss,flood,save}=forecast;
  const crew=b.startCrew??crewOf(s);
  const pips=Array.from({length:Math.max(crew,b.crew)},(_,i)=>'<i class="'+(i<b.crew?'ready':'')+'"></i>').join('');
  const state=save?'Heartwood':loss>=s.hull?'Sinking':forecast.toll?'Bell −'+forecast.toll:flood?'1 leak':'';
  return `<div class="watch-crew">
      <strong>Crew ${b.crew}/${crew}</strong><span class="watch-pips" aria-hidden="true">${pips}</span>
      <small>${b.guard} guard</small>
    </div>
    <div class="watch-commit">
      <span class="${loss?'alert':''}">${loss?'−'+loss+' hull':'Hull safe'}${state?'<small>'+state+'</small>':''}</span>
      <button data-order="end">End round</button>
    </div>`;
}

function signals(s,menu,forecast,escort) {
  const b=s.battle;
  const {wave,chain,escortLoss}=forecast;
  const attack=intentText(b);
  let warning='';
  if(!s.ranks && s.wake>=70) warning='Powder risks a breach';
  else if (menu.some(o=>o.risk)) warning=b.kind==='leviathan'
    ? (s.hull<=10 && !holdOf(s)?'! May sink you · −10 hull':'! Shots risk −10 hull') : '! Shots risk a breach';
  const tender=!escort?'':!s.convoy.hp?'The tender has turned back':escortLoss
    ? 'Tender −'+escortLoss+' · Cover lane '+(b.escortLane+1)+' or signal':'Tender safe this round';
  const hold=holdOf(s),mark=scarAt(b.maxHp),cut=SURFACING.scar+'% less hull in the last fight';
  const surfacing=!hold?'':'<b class="sea-iron">It dives after round '+hold+' · It can’t sink you</b><b class="sea-iron">'+
    (b.hp<=mark?'Scarred · '+cut:'Bring it to '+mark+' to scar it · '+cut)+'</b>';
  return surfacing+(warning?'<b class="sea-warning">'+warning+'</b>':'')
    +regionalSignal(s,forecast)
    +(attack?'<b class="sea-intent">'+attack+'</b>':'')
    +(wave?'<b class="sea-breaker">'+breakerText(wave)+'</b>':'')
    +(chain?'<b class="sea-iron">'+chainText(chain)+'</b>':'')
    +(tender?'<b class="sea-tender">'+tender+'</b>':'');
}

export function showWatch(get,s,name) {
  const b=s.battle;
  const forecast=incoming(s);
  const menu=orders(s).filter(o=>!o.id.startsWith('fix') && o.id!=='end');
  const escort=b.escortLane!=null;
  get('.sea-stats').innerHTML=instruments(s,escort,s.hull<=Math.max(6,forecast.loss));
  get('.sea-sky').innerHTML=pennant(b,name);
  get('.sea-deck').innerHTML=deck(s);
  get('.sea-context').innerHTML=commandPanel(s,forecast);
  const status=get('[role=status]');
  status.innerHTML='<span class="watch-note"></span>'+signals(s,menu,forecast,escort);
  status.firstChild.textContent=s.note;
  const cards=menu.filter(o=>o.charges!==undefined);
  const signal=menu.find(o=>o.escort);
  const row=cards.map(o=>orderButton(s,o)).join('');
  const hand=s.slots?.length?`<button data-hand aria-haspopup="dialog" aria-label="Inspect all fittings · ${cardsUsed(b)} of 2 cards played">
      <svg viewBox="0 0 30 24" aria-hidden="true"><path d="M9 20L5 21L1 6L7 4M21 20L25 21L29 6L23 4M9 2H21V22H9ZM15 7L18 12L15 17L12 12Z"/></svg>
      Hand ${cardsUsed(b)}/2</button>`:'';
  const scroll=get('.sea-cards')?.scrollLeft??0;
  get('.sea-orders').innerHTML=menu.filter(o=>o.charges===undefined && o.station==null && !o.escort).map(o=>orderButton(s,o)).join('')+
    (hand || signal?'<div class="card-rail">'+hand+'<div class="sea-cards">'+(signal?orderButton(s,signal):'')+row+'</div></div>':'');
  if (cards.length || signal) get('.sea-cards').scrollLeft=scroll;
  get('.sea-orders').style.setProperty('--cols',3);
  get('[data-close]').textContent='Pause';
}
