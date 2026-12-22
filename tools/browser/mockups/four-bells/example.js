import { initial, patch, pick, weapon } from './cards.js';
import { OPENING } from './deck.js';
import { plot } from './battle.js';
import { STEER } from './navigation.js';

// Only the first, teaching hand has a prepared pass. A fresh shuffle
// always uses cards that are actually in hand.
export function example(state,rig) {
  const {hand}=state.deck;
  if(state.round===1 && OPENING.every(k=>hand.includes(k))) {
    return {course:-24,slots:[pick('pump'),pick('port'),pick('guns'),rig.drill?pick('brace'):null],keep:null};
  }
  let best=initial(state.round),score=-Infinity;
  const max=STEER(rig);
  const cards=hand.map(pick);
  const moves=[null,...cards.filter(c=>['port','star','slip','run','ghost'].includes(c.id))];
  const attacks=[...cards.filter(c=>['guns','snap','thunder'].includes(c.id)),weapon()];
  for(const attack of attacks) {
    const station=attack.id==='iron'?'bow':'guns';
    const repair=state.faults.includes(station)?[patch(station)]:[];
    for(const move of moves) {
      const opening=move?[...repair,move]:repair;
      for(const course of [0,-max,max,-Math.floor(max/2),Math.floor(max/2)]) {
        for(let i=opening.length;i<4;i++) {
          const order=initial();
          order.course=course;
          order.slots.splice(0,opening.length,...opening);
          order.slots[i]=attack;
          const p=plot(state,order,rig);
          if(p.reason) continue;
          const value=p.dealt*2-p.taken*1.25-(p.breach?10:0)-p.used-.01*Math.abs(course);
          if(value>score) {score=value;best=order;}
        }
      }
    }
  }
  return best;
}
