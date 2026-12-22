import { SIGNALS, SIGNAL_LIST, HAIL_RANGE, pendingHand } from '../data/seaSignals.js';
import { flagship, regionOf, REGIONS } from '../data/archipelago.js';
import { capacity } from '../data/shipyard.js';
import { sworn } from '../data/banners.js';
import { SEA_CARDS } from '../bells/seaCards.js';
import { stockOrder, QUALITY } from '../bells/armoury.js';
import { hexDistance } from '../world/hex.js';
import { isPlain } from './saveValues.js';
import { maxHull } from './naval.js';
import { readiness } from './seaReadiness.js';

const sentries=(s,id)=>[1,2].filter(n=>!s.sites.includes(id+'.'+n));
const active=(s,m)=>s.bells && m.sea<=s.chains && !s.signals?.[m.id];
export const completed=(s,sea)=>SIGNALS[sea].filter(m=>s.signals?.[m.id]).length;
export const signalPrize=(s,sea)=>SEA_CARDS[sea].slice(6).find(card=>!s.bells.learned.includes(card.id));
export const signalPay=sea=>12+6*sea;
export const charted=(game,m)=>m.sea<=game.ship.chains && (game.memory.isKnown(m.at) ||
  game.ship.sites.some(id=>id.endsWith('.3') && regionOf(id.split('.')[0])===m.sea));

// Nearby hails use the actual committed position, including while the
// visible ship is gliding. They never interrupt or redirect a passage.
export function hails(w,s) {
  if(!s?.bells || s.shore || s.battle || s.dive) return [];
  const distance=m=>hexDistance(s.at,m.at);
  return w.chart.marks.filter(m=>m.type==='signal' && active(s,m) && distance(m)<=HAIL_RANGE)
    .sort((a,b)=>distance(a)-distance(b));
}

export function signalOptions(s,m) {
  const key='answer.'+m.id+'.';
  const option=(choice,label,hint,disabled=false)=>({id:key+choice,label,hint,disabled});
  if(m.model==='skiff') {
    const eligible=REGIONS[m.sea].some(id=>!flagship(id) && sentries(s,id).length);
    const waiting=!!pendingHand(s);
    return [
      option('guide','Take a guide',eligible?'Bypass one sentry at a local beach · No oath or sentry loot':'All local sentries cleared',!eligible),
      option('watch','Staff the next watch',waiting?'A sailor already stands ready':'Next sea fight · +1 crew and +4 guard on turn one',waiting),
    ];
  }
  const pay=signalPay(m.sea);
  if(m.model==='stores') {
    const item=stockOrder(s,m.gear);
    const gear=item && !item.locked?item:null;
    const reward=gear?QUALITY[gear.step]+' '+gear.name:'+'+pay+' silver';
    const full=s.hull===maxHull(s) && s.repairs===4 && !s.wake;
    return [
      option('hush','Work quietly',full?'Hull and kits full · Already quiet':'+6 hull · +1 repair kit · −25 Wake',full),
      option('haul','Break the seals',reward+' · Wake '+s.wake+' → '+Math.min(99,s.wake+30)),
    ];
  }
  const foe=readiness(s,{...m,type:'guard'});
  const load=Math.min(5+m.sea,capacity(s)-s.cargo);
  return [
    option('slip','Slip past','+'+load+' cargo · −20 Wake'+(load?'':' · Hold full'),!load && !s.wake),
    option('fight','Fight for the passage',foe.name+' · '+foe.health+' HP · '+foe.label+' · Spoils and '+pay+' silver'),
  ];
}

export function guideOrders(s) {
  const id=s.shore;
  if(!s.bells || !id || id==='harbour' || flagship(id) || sworn(s)) return [];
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
    case 'hush': {
      const hull=s.hull,repairs=s.repairs;
      s.hull=Math.min(maxHull(s),s.hull+6);
      s.repairs=Math.min(4,s.repairs+1);
      s.wake=Math.max(0,s.wake-25);
      paid='+'+(s.hull-hull)+' hull · +'+(s.repairs-repairs)+' kit · Wake '+s.wake+'.';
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
    case 'slip': {
      const load=Math.min(5+m.sea,capacity(s)-s.cargo);
      s.cargo+=load;
      s.wake=Math.max(0,s.wake-20);
      paid='+'+load+' cargo · Wake '+s.wake+'.';
      break;
    }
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
