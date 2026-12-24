import { SIGNALS, SIGNAL_LIST, HAIL_RANGE, pendingHand } from '../data/seaSignals.js';
import { flagship, regionOf, REGIONS } from '../data/archipelago.js';
import { capacity } from '../data/shipyard.js';
import { sworn } from '../data/banners.js';
import { SEA_CARDS } from '../bells/seaCards.js';
import { stockOrder, QUALITY } from '../bells/armoury.js';
import { works } from '../data/harbourLevels.js';
import { hexDistance } from '../world/hex.js';
import { isPlain } from './saveValues.js';
import { maxHull } from './naval.js';
import { readiness } from './seaReadiness.js';
import { sentriesToGo } from './firstChain.js';

const sentries=(s,id)=>[1,2].filter(n=>!s.sites.includes(id+'.'+n));
const canGuide=(s,sea)=>REGIONS[sea].some(id=>!flagship(id) && sentriesToGo(s,id));
const active=(s,m)=>s.bells && m.sea<=s.chains && !s.signals?.[m.id];
export const completed=(s,sea)=>SIGNALS[sea].filter(m=>s.signals?.[m.id]).length;
export const signalPrize=(s,sea)=>SEA_CARDS[sea].slice(6).find(card=>!s.bells.learned.includes(card.id));
export const signalPay=sea=>12+6*sea;
export const charted=(game,m)=>m.sea<=game.ship.chains && (game.memory.isKnown(m.at) || works(game.ship,'beacon')>0 ||
  game.ship.sites.some(id=>id.endsWith('.3') && regionOf(id.split('.')[0])===m.sea));

// Nearby hails use the actual committed position, including while the
// visible ship is gliding. They never interrupt or redirect a passage.
export function hails(w,s) {
  if(!s?.bells || s.shore || s.battle || s.dive) return [];
  const distance=m=>hexDistance(s.at,m.at);
  return w.chart.marks.filter(m=>m.type==='signal' && active(s,m) && distance(m)<=HAIL_RANGE)
    .sort((a,b)=>distance(a)-distance(b));
}

// Only offer a stop on a through voyage. The regular Sail action takes it
// on the first voyage alone (ui/helm.js). Aim to lie two miles off the light where both hulls are clear,
// or at the closest point if the course only brushes the outer hail range.
export function signalStop(w,s,forecast) {
  if(!s.bells || s.shore || !forecast.length) return null;
  const lights=w.chart.marks.filter(m=>m.type==='signal' && active(s,m)
    && hexDistance(s.at,m.at)>HAIL_RANGE && hexDistance(forecast.at(-1).at,m.at)>HAIL_RANGE);
  for(const [i,step] of forecast.entries()) {
    const m=lights.find(mark=>hexDistance(mark.at,step.at)<=HAIL_RANGE);
    if(!m) continue;
    let best=i;
    for(let j=i+1;j<forecast.length && hexDistance(m.at,forecast[best].at)>2;j++) {
      const distance=hexDistance(m.at,forecast[j].at);
      if(distance>HAIL_RANGE) break;
      if(distance<hexDistance(m.at,forecast[best].at)) best=j;
    }
    return {id:m.id,at:forecast[best].at,miles:best+1};
  }
  return null;
}

// Use the same capped amounts in both the offer and the transaction.
// At a refuelled hull only the Wake reduction may still be useful.
function salvage(s,m) {
  const workshop=m.model==='stores';
  const hull=workshop?Math.min(6,maxHull(s)-s.hull):0;
  const kit=Number(workshop && s.repairs<4);
  const cargo=workshop?0:Math.min(5+m.sea,capacity(s)-s.cargo);
  const wake=Math.min(workshop?25:20,s.wake);
  const hint=[hull && '+'+hull+' hull',kit && '+1 repair kit',cargo && '+'+cargo+' cargo',
    wake && 'Wake '+s.wake+' → '+(s.wake-wake)].filter(Boolean).join(' · ');
  return {hull,kit,cargo,wake,hint};
}

export function signalOptions(s,m) {
  const key='answer.'+m.id+'.';
  const option=(choice,label,hint,disabled=false)=>({id:key+choice,label,hint,disabled});
  const pay=signalPay(m.sea);
  if(m.model==='skiff') {
    // With no beach left to open (and possibly no battles) a survivor can
    // still be brought home. Never strand the last three-light prize.
    const waiting=!!pendingHand(s);
    return [
      canGuide(s,m.sea)?option('guide','Take a guide','Bypass one sentry at a local beach · No oath or sentry loot'):
        option('ferry','Offer passage','Every beach here is open · +'+pay+' silver'),
      option('watch','Staff the next watch',waiting?'A sailor already stands ready':'Next sea fight · +1 crew and +4 guard on turn one',waiting),
    ];
  }
  const {hint}=salvage(s,m);
  if(m.model==='stores') {
    const item=stockOrder(s,m.gear);
    const gear=item && !item.locked?item:null;
    const reward=gear?QUALITY[gear.step]+' '+gear.name:'+'+pay+' silver';
    return [
      option('hush','Work quietly',hint || 'Hull and kits full · Already quiet',!hint),
      option('haul','Break the seals',reward+' · Wake '+s.wake+' → '+Math.min(99,s.wake+30)),
    ];
  }
  const foe=readiness(s,{...m,type:'guard'});
  return [
    option('slip','Slip past',hint || 'Hold full · Already quiet',!hint),
    option('fight','Fight for the passage',foe.name+' · '+foe.health+' HP · '+foe.label+' · Spoils and '+pay+' silver'),
  ];
}

export function guideOrders(s) {
  const id=s.shore;
  if(!s.bells || !id || id==='harbour' || flagship(id) || sworn(s) || !sentriesToGo(s)) return [];
  const guide=s.signals?.[SIGNALS[regionOf(id)][0].id];
  if(guide?.choice!=='guide' || guide.site) return [];
  return sentries(s,id).map(n=>({id:'guide.'+id+'.'+n,label:'Bypass sentry '+n,hint:'Use guide · No loot or oath'}));
}
export function useGuide(s,id) {
  const site=id.slice(6);
  s.signals[SIGNALS[regionOf(s.shore)][0].id].site=site;
  s.sites.push(site);
  s.note='The guide leads you past sentry '+site.split('.')[1]+'. You leave the cargo behind.';
}

export function spendWatch(s) {
  const hand=pendingHand(s);
  if(hand) s.signals[hand.id].used=true;
}

// Called only after an accepted order, or after winning the ambush.
// Defeat and withdrawal leave the encounter and the alternative intact.
export function answerSignal(s,m,choice) {
  const entry={choice};
  let paid='';
  switch(choice) {
    case 'watch': paid='Extra hand ready for the next sea fight.';break;
    case 'guide': paid='Call the guide from an ordinary island beach in this sea.';break;
    case 'slip':
    case 'hush': {
      const {hull,kit,cargo,wake,hint}=salvage(s,m);
      s.hull+=hull;
      s.repairs+=kit;
      s.cargo+=cargo;
      s.wake-=wake;
      paid=hint+'.';
      break;
    }
    case 'haul': {
      const item=stockOrder(s,m.gear);
      s.wake=Math.min(99,s.wake+30);
      if(item && !item.locked) {
        s.bells.levels[item.id]=item.step;
        entry.grade=item.step;
        paid=QUALITY[item.step]+' '+item.name+' in the armoury.';
      } else {
        s.bank+=signalPay(m.sea);
        paid='+'+signalPay(m.sea)+' silver.';
      }
      paid+=' Wake '+s.wake+'.';
      break;
    }
    case 'ferry':
    case 'fight':
      s.bank+=signalPay(m.sea);
      paid='+'+signalPay(m.sea)+' silver.';
      break;
  }
  (s.signals??={})[m.id]=entry;
  let note=m.ends[choice]+' '+paid;
  if(completed(s,m.sea)===SIGNALS[m.sea].length) {
    const rare=signalPrize(s,m.sea);
    entry.prize=rare?.id??'silver';
    if(rare) {
      s.bells.learned.push(rare.id);
      note+=' Three signals answered. '+rare.name+' learned.';
    } else {
      s.bank+=20;
      note+=' Three signals answered. +20 silver.';
    }
  }
  return note;
}

export function signalsFit(s) {
  if(s.signals===undefined) return true;
  if(!s.bells || !isPlain(s.signals)) return false;
  let waiting=0;
  for(const [id,entry] of Object.entries(s.signals)) {
    const m=SIGNAL_LIST.find(signal=>signal.id===id);
    if(!m || m.sea>s.chains || !isPlain(entry) || typeof entry.choice!=='string' ||
       !Object.hasOwn(m.ends,entry.choice)) return false;
    const {choice,used,site,grade,prize}=entry;
    if(choice==='ferry' && canGuide(s,m.sea)) return false;
    if(used!==undefined && (choice!=='watch' || used!==true)) return false;
    if(choice==='watch' && !used && ++waiting>1) return false;
    if(site!==undefined) {
      if(choice!=='guide' || !s.sites.includes(site) || !REGIONS[m.sea].slice(0,-1).some(port=>
        !s.sworn?.includes(port) && [port+'.1',port+'.2'].includes(site))) return false;
    }
    if(grade!==undefined && (choice!=='haul' || ![0,1,2].includes(grade) || !(s.bells.levels[m.gear]>=grade))) return false;
    if(prize!==undefined) {
      const rares=SEA_CARDS[m.sea].slice(6).map(card=>card.id);
      if(prize==='silver'?!rares.every(k=>s.bells.learned.includes(k)):
        !rares.includes(prize) || !s.bells.learned.includes(prize)) return false;
    }
  }
  return SIGNALS.every((row,sea)=>row.filter(m=>s.signals[m.id]?.prize).length===Number(completed(s,sea)===row.length));
}
