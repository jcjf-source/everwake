import { hand, initial, pick, patch } from './cards.js';
import { plot } from './battle.js';
import { STEER } from './navigation.js';

// The first puzzle is deliberately hand-authored. On later deals show
// just a bearing for one shot, leaving the rest up to the captain.
export function example(state,rig) {
  if(state.round===1) {
    return {course:-24,slots:[pick('bilge',0),pick('powder',1),pick('broad',0),rig.drill?pick('bulwark',0):null]};
  }
  let best=initial(state.round),score=-Infinity;
  const max=STEER(rig);
  const moves=[null,...hand(state.round).map(c=>pick(c,1))];
  for(const attack of [pick('broad',0),pick('whaler',0)]) {
    const station=attack.id==='guns'?'guns':'bow';
    const repair=state.faults.includes(station)?[patch(station)]:[];
    for(const move of moves) {
      if(move?.card===attack.card) continue;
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
