import { commands, initial, patch, pick, weapon } from './cards.js';
import { OPENING } from './deck.js';
import { plot } from './battle.js';
import { angle, bearing, distance } from '../sea-duel/courses.js';
import { STEER } from './navigation.js';

// Only the first, teaching hand has a prepared pass. A fresh shuffle
// always uses cards that are actually in hand.
export function example(state,rig) {
  const {hand}=state.deck;
  if(state.round===1 && OPENING.every(k=>hand.includes(k))) {
    return {course:-24,slots:[pick('pump'),pick('port'),pick('guns'),rig.drill?pick('brace'):null],keep:null};
  }
  let best={...initial(state.round),course:0},score=-Infinity;
  const max=STEER(rig);
  const kit=commands(rig);
  const cards=hand.map(pick);
  const courses=[0,-max,max,-Math.floor(max/2),Math.floor(max/2)];
  const moves=[null,...cards.filter(c=>kit[c.id].station==='helm')];
  const attacks=[...cards.filter(c=>kit[c.id].power),weapon()];
  // Demonstrate a change of heading or damage control while out of
  // range. Never burn a card firing into empty water to pass the turn.
  const repairCard=cards.find(c=>kit[c.id].fix);
  const guard=cards.find(c=>kit[c.id].guard && !kit[c.id].power);
  function repair(station) {
    const fault=state.faults.indexOf(station);
    if(fault<0) return null;
    return repairCard && kit[repairCard.id].fix>fault?repairCard:patch(station);
  }
  const helm=repair('helm');
  const support=helm??repairCard??(state.faults.length?patch(state.faults[0]):guard);
  const bank=cards.find(c=>kit[c.id].power)??cards.find(c=>kit[c.id].bonus);
  for(const move of moves) {
    const useful=(move?[helm,move]:[support]).filter(Boolean);
    for(const course of courses) {
      const order=initial();
      order.course=course;
      order.slots.splice(0,useful.length,...useful);
      order.keep=bank?.card??null;
      const p=plot(state,order,rig);
      if(p.reason) continue;
      const gap=Math.abs(distance(p.end,p.next.enemy)-175);
      const angleOff=Math.abs(angle(bearing(p.end,p.next.enemy)-p.end.h));
      // Close to broadside range with the bow towards the corsair.
      const value=-3-gap/20-angleOff*3-p.taken-.01*Math.abs(course);
      if(value>score) {score=value;best=order;}
    }
  }
  for(const attack of attacks) {
    const fix=repair(kit[attack.id].station);
    for(const move of moves) {
      const opening=[fix,move].filter(Boolean);
      for(const course of courses) {
        for(let i=opening.length;i<4;i++) {
          const order=initial();
          order.course=course;
          order.slots.splice(0,opening.length,...opening);
          order.slots[i]=attack;
          const p=plot(state,order,rig);
          if(p.reason || !p.dealt) continue;
          const value=(p.sunk?40:0)+p.dealt*2-p.taken*1.25-(p.breach?10:0)-p.used-.01*Math.abs(course);
          if(value>score) {score=value;best=order;}
        }
      }
    }
  }
  return best;
}
