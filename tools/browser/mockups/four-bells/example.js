import { aboard, commands, initial, pick, put, shipCards } from './cards.js';
import { OPENING } from './deck.js';
import { plot } from './battle.js';
import { angle, bearing, distance } from '../sea-duel/courses.js';

// Show one pass using only the cards on the table. Search one turn and
// one shot at different bells, then use spare hands for support.
export function example(state,rig) {
  const {hand}=state.deck;
  if(state.sea==null && state.round===1 && OPENING.every(k=>hand.includes(k))) {
    return {slots:[pick('pump'),pick('port'),pick('guns'),rig.drill?pick('brace'):null],keep:null};
  }
  const kit=commands(rig,state);
  const cards=[...hand.map(pick),...shipCards(state).map(aboard)];
  const moves=cards.filter(c=>kit[c.id].station==='helm');
  const shots=cards.filter(c=>kit[c.id].power);
  const repairs=cards.filter(c=>kit[c.id].fix).sort((a,b)=>kit[b.id].heal-kit[a.id].heal);
  const fix=state.faults.length?repairs[0]:null;
  let best=null,score=-Infinity;
  function tryPlan(order) {
    const p=plot(state,order,rig);
    if(!p || p.reason || p.shots.some(e=>!e.shot.hits)) return;
    const enemy=p.next.enemy;
    const gap=Math.abs(distance(p.end,enemy)-165);
    const off=Math.abs(angle(bearing(p.end,enemy)-p.end.h));
    const value=(p.sunk?80:0)+(p.dealt-p.growth)*2-p.taken*1.2+p.heal*.6-p.used*.4-
      (p.next.outcome==='lost'?120:0)-(p.damage?3:0)-gap/28-off*2-p.next.faults.length*2;
    if(value>score) {score=value;best=p;}
  }
  function lineUp(order) {
    tryPlan(order);
    for(const [i,slot] of order.slots.entries()) {
      if(slot) continue;
      for(const shot of shots) tryPlan(put(order,i,shot));
    }
  }
  for(const base of fix?[initial(),put(initial(),0,fix)]:[initial()]) {
    lineUp(base);
    for(const [i,slot] of base.slots.entries()) {
      if(slot) continue;
      for(const move of moves) lineUp(put(base,i,move));
    }
  }
  if(!best) return initial();
  for(const card of cards) {
    const cmd=kit[card.id];
    if(cmd.station && !cmd.extra || best.used+cmd.cost>best.hands.length || best.order.slots.includes(card)) continue;
    const base=best.order;
    for(const [i,slot] of base.slots.entries()) {
      if(!slot) tryPlan(put(base,i,card));
    }
  }
  const bank=shots.find(item=>item.card)??cards.find(item=>kit[item.id].bonus);
  return !best.dealt && bank && !best.order.slots.includes(bank)?{...best.order,keep:bank.card}:best.order;
}
