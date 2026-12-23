import { crossingAdvice } from '../bells/crossing.js';
import { SEAS } from '../data/archipelago.js';
import { SEA_RULES, COAST, DRIFTWOOD, GLASS, CINDER, VERDIGRIS, MOURNING, shelterSide, reefCover } from '../data/seaRules.js';
import { hasRaft, bellRings } from '../systems/regionalCombat.js';

// Scout and the chart can discuss the approach without disclosing enemy RNG.
export function arrivalAdvice(sea,{quiet,storm,wake},orders=false) {
  switch (sea) {
    case COAST: return (orders?'First guard card +':'Port first +')+reefCover(quiet && !(orders && storm))+' guard';
    case DRIFTWOOD: return quiet && !(orders && storm)?'First raft bypassed':'First hit −4';
    case GLASS: return orders?'Bow hit before powder':'Harpoon before powder';
    case CINDER: return storm?'Rain cools guns':'Broadside floods guns';
    case VERDIGRIS: return 'Mend before ending';
    case MOURNING: return wake>=70?'Bell every round':'Bell on even rounds';
    default: return '';
  }
}

export function seaBrief(sea,arrival=null,s=null) {
  const rule=SEA_RULES[sea];
  if (!rule) return '';
  const course=arrival?.sea===sea?arrival:s;
  const forecast=arrival?.sea===sea?'<strong>Arrival · '+arrival.wake+' Wake · '+arrivalAdvice(sea,arrival,!!s?.bells)+'</strong>':'';
  return `<div class="water-brief" style="--water:${SEAS[sea].colour}">
    <div><b>${rule.name}</b><span>${SEAS[sea].name}</span></div>
    <p>${s?.bells?crossingAdvice(sea,course.storm?'storm':course.quiet?'quiet':'full',true):rule.tactic+' '+rule.approach}</p>${forecast}</div>`;
}

export function regionalSignal(s,{growth,toll}) {
  const b=s.battle,rule=SEA_RULES[b.sea];
  if (!rule) return '';
  let message;
  switch(b.sea) {
    case COAST: message=b.shifted?'Next round · '+(shelterSide(b.round+1)==='left'?'Port':'Starboard'):
      (shelterSide(b.round)==='left'?'Port':'Starboard')+' first +'+reefCover(s.quiet)+' guard';break;
    case DRIFTWOOD: message=hasRaft(s)?'First hit −4, minimum 1':b.raftBroken?'Raft broken':'Slipped past';break;
    case GLASS: message=b.echoStilled?'Echo silenced':'Loud +18 Wake · Harpoon first';break;
    case CINDER: message=b.rough?'Broadside +5 · Rain cooled':'Broadside +5 · Floods guns';break;
    case VERDIGRIS: message=growth?'Foe heals '+growth+' · Mend now':'Each fault heals foe 4';break;
    case MOURNING: message=toll?'−6 hull · No spare crew':bellRings(s)?'Leave 1 crew free':'Next round · Save 1 crew';break;
  }
  return `<b class="sea-law" style="color:${SEAS[b.sea].colour}" title="${rule.tactic} ${rule.approach}">${rule.name} · ${message}</b>`;
}
