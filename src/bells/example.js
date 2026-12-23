import { aboard, commands, initial, pick, put, shipCards } from './cards.js';
import { OPENING } from './deck.js';
import { plot } from './battle.js';
import { angle, bearing, distance } from './geometry.js';
import { phaseOf } from './rivals.js';
import { warning } from './tactics.js';

// Compare a handful of continuations at each bell. Keep the captain's
// chosen slots and held card. Never look at the draw pile or ship poses.
function cardExample(state,rig,planned,cards) {
  let best=planned,score=-Infinity;
  function weigh(order) {
    const p=plot(state,order,rig);
    if(!p || p.reason) return null;
    const last=p.events[3],carry=p.next.carry;
    const save=p.calls.some(id=>['mist','ink','mirror','pennant'].includes(id));
    const finish=p.sunk || p.transition;
    const value=(p.sunk?120:p.transition?45:0)-(p.next.outcome==='lost'?1000:0)+
      (p.dealt-p.growth)-1.55*p.taken+.97*p.heal-.32*p.used-4*p.next.faults.length-
      (state.tender?.hp??0)+(p.next.tender?.hp??0)-
      (save?7:0)-(p.boarding?5:0)+(p.interrupted && !p.windup?.ready?5:0)-
      p.next.wake*.035-Math.max(0,p.next.wake-65)*.16+
      (carry?.bonus??0)*.58+(carry?.assist??0)*1.6+(carry?.guard??0)*.5;
    if(value>score) {score=value;best=order;}
    // A buff, assist or our first guard can pay off at a later bell.
    const setup=last.bonus+last.assist*3+Math.min(p.guard,p.blast)*.2;
    return {order,rank:value+setup,finish};
  }
  let candidates=[weigh(planned)??{order:planned}];
  for(const [i,slot] of planned.slots.entries()) {
    if(slot) continue;
    const next=[];
    for(const base of candidates) {
      if(base.finish) continue;
      for(const card of cards) {
        if(base.order.slots.includes(card)) continue;
        const result=weigh(put(base.order,i,card));
        if(result) next.push(result);
      }
    }
    if(!next.length) break;
    candidates=next.sort((a,b)=>b.rank-a.rank).slice(0,6);
  }
  return best;
}

// Show one pass using only cards on the table. Search a manoeuvre
// and a shot, follow up on hits that start a chain, then add support.
export function example(state,rig,planned=initial(),allowed=null) {
  const {hand}=state.deck;
  if(!state.cardOrders && !allowed && !planned.keep && !planned.slots.some(Boolean) && state.sea==null && state.round===1 && OPENING.every(k=>hand.includes(k))) {
    return {slots:[pick('pump'),pick('port'),pick('guns'),rig.drill?pick('brace'):null],keep:null};
  }
  const kit=commands(rig,state);
  const here=slot=>slot?.card??slot?.ship;
  const used=new Set([planned.keep,...planned.slots.map(here)]);
  const cards=[...hand.map(pick),...shipCards(state).map(aboard)]
    .filter(c=>!used.has(here(c)) && (!allowed || allowed(kit[c.id])));
  if(state.cardOrders) return cardExample(state,rig,planned,cards);
  const moves=cards.filter(c=>kit[c.id].station==='helm');
  const shots=cards.filter(c=>kit[c.id].power);
  const signal=warning(state,phaseOf(state));
  const follow=new Map(shots.map(first=>{
    const a=kit[first.id];
    const next=shots.filter(second=>{
      if(first===second) return false;
      const b=kit[second.id];
      return a.role || b.role || signal?.counter==='pair' || a.hit?.bonus || a.hit?.assist || a.silence && b.noise>0 || b.when==='struck' ||
        b.when==='bowHit' && a.station==='bow' || b.when==='fired' && a.station==='guns';
    });
    return [first,next];
  }));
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
      (p.next.outcome==='lost'?120:0)-(p.damage?3:0)-gap/28-off*2-p.next.faults.length*2+
      (p.interrupted && !signal?.ready?4:0)-(p.boarding?5:0);
    if(value>score) {score=value;best=p;}
    return p;
  }
  function lineUp(order) {
    tryPlan(order);
    for(const [i,slot] of order.slots.entries()) {
      if(slot) continue;
      for(const shot of shots) {
        const pass=put(order,i,shot);
        const first=tryPlan(pass);
        if(!first || first.sunk) continue;
        for(const next of follow.get(shot)) {
          for(let j=i+1;j<pass.slots.length;j++) if(!pass.slots[j]) tryPlan(put(pass,j,next));
        }
      }
    }
  }
  const free=planned.slots.indexOf(null);
  const bases=[planned];
  if(fix && free>=0) bases.push(put(planned,free,fix));
  for(const base of bases) {
    lineUp(base);
    for(const [i,slot] of base.slots.entries()) {
      if(slot) continue;
      for(const move of moves) {
        const pass=put(base,i,move);
        lineUp(pass);
        // A free tuned turn can bend a Tack into a better firing angle.
        // Never suggest a second copy of either manoeuvre.
        if(kit[move.id].tuned && !kit[move.id].cost) {
          for(const other of moves) if(other!==move && !kit[other.id].cost) {
            for(const [j,next] of pass.slots.entries()) if(!next) lineUp(put(pass,j,other));
          }
        }
      }
    }
  }
  if(!best) return planned;
  // Compare both parties on the same course, before spending the last
  // hand on support. Boarding too early can lock out a later weapon.
  if(!best.sunk && !best.boarding) {
    const base=best.order;
    for(const card of cards) if(kit[card.id].board) {
      for(const [i,slot] of base.slots.entries()) if(!slot) tryPlan(put(base,i,card));
    }
  }
  for(const card of cards) {
    const cmd=kit[card.id];
    if(cmd.station && !cmd.extra || best.used+cmd.cost>best.hands.length || best.order.slots.includes(card)) continue;
    const base=best.order;
    for(const [i,slot] of base.slots.entries()) {
      if(!slot) tryPlan(put(base,i,card));
    }
  }
  const bank=shots.find(item=>item.card)??cards.find(item=>kit[item.id].bonus);
  return !planned.keep && !best.dealt && bank?.card && !best.order.slots.includes(bank)?{...best.order,keep:bank.card}:best.order;
}
