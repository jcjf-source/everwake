/** A one-round lookahead for campaign testing. Only compare displayed
 * damage and the worst noise a cannon can make. Never read the powder roll
 * or next turn's lanes. Keep the search small enough for whole voyages. */
import { orders, issue, incoming, maxNoise } from '../../src/systems/naval.js';
import { liftStatus } from '../../src/systems/diving.js';

// Only attempt a recovery the current bell can make. The chart shows
// all lanes and both seals, so the pilot can trace the cheapest route.
export function liftOrder(ship,stats) {
  const {owned,rated,ready,short,kit,missed}=liftStatus(ship,stats);
  if (owned || !rated || missed) return null;
  if (ready) return 'dive.lift';
  if (short) return short<=5 && kit?'dive.pump':null;
  const step=stats.paths.reduce((a,b)=>a.lift<=b.lift?a:b);
  return 'dive.'+step.lane;
}

// A plan reserves crew for the worst outcome. A quieter powder roll
// can leave us undamaged or below the Wake cost for blood coral.
export const unnecessaryRepair=(s,id)=>['repair','bloodcoral','still'].includes(id)
  && !orders(s).some(o=>o.id===id && !o.disabled);
function branch(s,id,noise) {
  const b=s.battle;
  const copy={...s,damage:[...s.damage],battle:{...b,used:[...b.used],charges:{...b.charges}}};
  const risk=noise && s.wake+noise>=100;
  if (risk) copy.wake=0;
  issue(copy,id);
  // Assume the most expensive outcome, including Undertow. On the
  // actual ship the shot can be quieter. Use no information about its roll.
  if (risk) {copy.wake=99;copy.hull-=10;}
  else if (noise) copy.wake=s.wake+noise;
  return copy;
}
function rank(s,initial,steps) {
  const b=s.battle;
  if (!b) return 2000+s.hull-s.wake*.07-steps*.1;
  const {loss,harm,danger,wave,escortLoss,growth}=incoming(s);
  const faults=harm.filter(Boolean).length+s.damage.filter(Boolean).length;
  return initial.battle.hp-b.hp-growth+Math.min(3,b.crew)*1.2 + b.fire*2.5
    + (s.hull-loss-initial.hull)*1.22 - faults*1.7 - s.wake*.067 - steps*.1
    - (loss>=s.hull?1000:0) - escortLoss*5 - (danger?.heal??0) - (danger?.fault?2:0)
    - (danger?.noise??0)*.08 - (danger?.crew??0)*2 + (wave?.riding?2.4:0);
}
function signature(s) {
  const b=s.battle;
  return b ? [s.hull,s.wake,s.damage.join(''),b.crew,b.hp,b.weak,b.pos,b.facing,b.targets.length,
    b.guard,b.raftBroken,b.echoStilled,b.falling?.rang,b.shifted,b.turned,b.fire,b.interrupted,b.shattered,b.muffled,[...b.used].sort().join(':'),Object.values(b.charges).join('')].join('|') : 'win';
}
export function watch(ship,style='mixed') {
  let best={s:ship,steps:[],score:-Infinity};
  let beam=[best];
  for(let i=0;i<11 && beam.length;i++) {
    const next=new Map();
    for(const {s,steps} of beam) {
      for(const o of orders(s)) {
        if (o.disabled || o.id==='end' || o.id==='flee') continue;
        const noise=maxNoise(s,o.id);
        if (noise && style==='quiet') continue;
        if (noise && s.battle.kind==='leviathan') {
          if (s.wake+noise>=100 && s.hull<=10) continue;
        } else if (noise && (s.wake+noise>=100 || (s.wake>=55 && style==='mixed'))) continue;
        const child=branch(s,o.id,noise);
        const score=rank(child,ship,i+1);
        const x={s:child,steps:steps.concat(o.id),score};
        if (score>best.score) best=x;
        if (!child.battle) continue;
        const sig=signature(child);
        if (!next.has(sig) || next.get(sig).score<score) next.set(sig,x);
      }
    }
    if (!best.s.battle) break;
    beam=Array.from(next.values()).sort((a,b)=>b.score-a.score).slice(0,10);
  }
  return best.steps.concat('end');
}
