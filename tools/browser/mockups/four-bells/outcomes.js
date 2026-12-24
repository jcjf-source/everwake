import { BELLS, STATIONS } from '../../../../src/bells/cards.js';
import { bankText } from '../../../../src/bells/combos.js';

// The event is the result of exactly one proposed play, including gear,
// crew discounts, armour, marks and the phase cap. Use it everywhere the
// player sees that card, from its badge to its place in the queue.
export function orderKind(c) {
  if(c.power || c.board) return 'attack';
  if(c.fix) return 'repair';
  if(c.guard || c.shield) return 'guard';
  return 'boost';
}

export function orderEffect(e) {
  const c=e.cmd;
  if(!c) return 'Pass';
  if(e.error) return e.error;
  if(e.cancelled) return 'Held fire';
  if(c.board || e.shot) return e.dealt+' damage';
  if(e.fixed.length) return e.fixed.length>1?'Fix '+e.fixed.length:'Fix '+STATIONS[e.fixed[0]];
  if(e.heal) return '+'+e.heal+' hull';
  if(c.guard || c.shield) return (e.guardGain+(4-e.index)*(c.shield??0))+' guard';
  if(c.bonus) return '+'+(e.bonus-e.before)+' next hit';
  if(c.assist) return 'Crew assist';
  if(c.silence) return 'Silence';
  if(c.next) return 'Next turn';
  if(c.noise<0) return '−'+Math.abs(c.noise)+' Wake';
  return c.fix?'Hull full':c.effect;
}

/** The enemy's attack as this plan leaves it. A strike that holding back stops (Wake, no guns, few cards) is stopped
 * before a card is played, so its number stays on the line: it is the one the turn before promised. */
export function attackLine(p) {
  const {power,station}=p.incoming;
  if(!p.reason) {
    if(p.sunk) return 'Sinking';
    if(p.transition) return 'Phase broken';
    if(p.stopped) return 'Attack '+power+' stopped';
  }
  return 'Attack '+power+' → '+STATIONS[station];
}

export function inspectOrder(p) {
  if(p.reason) return p.reason;
  const e=p.events[p.focus];
  const label=[BELLS[e.index],e.cmd.name,orderEffect(e)];
  if(e.shot?.rake) label.push('Boosted');
  if(e.shot && e.guardGain) label.push('+'+e.guardGain+' guard');
  if(e.cover && !e.shot) label.push('Includes '+e.cover+' reef guard');
  if(e.follow) label.push(e.follow.name+' +'+e.follow.bonus);
  if(e.shot?.absorbed) label.push('Armour −'+e.shot.absorbed);
  if(e.fixed.length && e.heal) label.push('+'+e.heal+' hull');
  if(e.combo) label.push(e.combo);
  if(e.cmd.aided) label.push('Crew −1');
  if(e.cmd.silent) label.push('Silenced');
  if(p.next.outcome==='lost') label.push('You sink');
  else if(p.breach) label.push('Breach!');
  else if(p.sunk) label.push('Victory');
  else if(p.transition) label.push('Phase broken');
  else if(p.stopped) label.push('Attack stopped');
  return label.join(' · ');
}

export function orderHint(p) {
  const last=p.events[3];
  const open=p.order.slots.includes(null);
  if(last.bonus) {
    const source=p.events.findLast(e=>e.cmd?.bonus && !e.error);
    if(source && !p.events.slice(source.index+1).some(e=>!e.cmd || e.shot?.hits))
      return 'Unused boost. Put a weapon after '+source.cmd.name+' this turn.';
  }
  const risk=p.damage && p.next.faults.includes(p.damage);
  if(p.regrown && p.shots.length && !risk) return 'It will heal '+p.regrown+' hull after the attack. Land '+p.state.rival.trait.hits+' hits in one turn to stop that.';
  if(open && last.bonus) return 'Next weapon hit +'+last.bonus+' damage. Boosted hits ignore armour.';
  if(open && last.silence) return 'Your next powder shot adds no Wake.';
  if(open && last.assist) return 'Your next paid card costs 1 less crew.';
  if(!p.order.slots.some(Boolean)) {
    if(p.state.carry) return 'Carried over · '+bankText(p.state.carry);
    if(last.faults.length) return 'Play Patch to repair your '+STATIONS[last.faults[0]].toLowerCase()+' before using it.';
    if(p.windup && !p.windup.ready && (p.state.round>1 || p.state.sea>0))
      return p.windup.name+' comes next turn. '+p.windup.answer+' then to stop it. You can keep one card.';
    if(!p.damage) return 'Play up to four cards. Attacks always hit. Guard protects your hull and stations.';
  }
  if(p.damage) return risk?
    STATIONS[p.damage]+' at risk. Add '+p.hurt+' guard to block the hit.':
    STATIONS[p.damage]+' will be repaired after the attack.';
  if(p.next.carry) return 'Next turn · '+bankText(p.next.carry);
  if(p.blast && !p.hurt) return 'All '+p.blast+' incoming damage blocked. Your stations are safe.';
  return 'Resolve the turn when ready. Tap a queued card to return it.';
}
