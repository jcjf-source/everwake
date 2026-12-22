import { clamp, CROSS, step } from './courses.js';

// The two ships share a single clock, including the brief slowdown as
// a shot crosses the water. Replay and Skip never issue another order.
const RUN=4.5, DRIFT=.12, FLIGHT=.41, SALVO=.45;
const unit=n=>clamp(n,0,1);
const ease=n=>unit(n)*unit(n)*(3-2*unit(n));

export function pass(p,elapsed) {
  const brace=p.order.weapon==='brace';
  const linger=brace?0:.54;
  const shot=elapsed-RUN*p.order.fire/100;
  const impact=shot-FLIGHT;
  const t=unit((elapsed-clamp(shot,0,linger)*(1-DRIFT))/RUN);
  const exit=RUN+linger*(1-DRIFT);
  const salvo=elapsed-exit-.08;
  const strike=salvo-SALVO;
  const breach=strike-.4;
  const length=exit+.53+(p.breach?1.57:1.05);
  return {elapsed,t,shot,impact,salvo,strike,breach,length,done:elapsed>=length,
    // A mortal hit rolls the hull under the waves. A shot near the end
    // of the leg still has time to settle before the victory panel.
    sink:p.sunk?ease(impact/1.32):0,
    founder:p.next.hp>0?0:ease((p.hurt>=p.state.hp+p.heal?strike:breach)/.98),
    fired:brace || shot>=0,
    landed:!brace && impact>=0,
    struck:strike>=0,
    breached:p.breach && breach>=0};
}

export function message(p,b) {
  if(b.breached) return 'Breach · 9 damage from below';
  if(b.struck) return p.sunk?'Corsair sunk':p.hurt?'Hit · −'+p.hurt+' hull':p.blast?'Volley blocked':'Clear of the salvo';
  if(b.salvo>=0 && !p.sunk) return 'Corsair fires';
  if(p.order.weapon==='brace') return 'Crew braced';
  if(b.landed) return p.sunk?'Corsair sinks':p.dealt?(p.shot.rake?'Stern hit':'Hit')+' · '+p.dealt+' damage':p.shot.miss;
  if(b.fired) return p.order.weapon==='iron'?'Harpoon away':p.shot.arc.label+' guns';
  if(p.gate && b.t>=CROSS) return p.gate.name+' · '+p.gate.effect;
  return 'Under way';
}

// The captain fires into the announced band even if we dodge. If the
// player fires off bearing, trace the selected battery's actual axis.
export function shotPath(p,enemy) {
  const {incoming:a,shot:s}=p;
  if(enemy) return {origin:a.at,target:p.blast?p.end:step(a.at,a.h,(a.near+a.far)/2),
    hit:!!p.blast,guarded:p.blast>0 && p.hurt===0,iron:false,travel:SALVO};
  const miss=Math.min(s.arc.far,Math.max(65,s.range-32));
  return {origin:s.at,target:s.hits?s.target:step(s.at,s.arc.h,miss),
    hit:s.hits,guarded:false,iron:p.order.weapon==='iron',travel:FLIGHT};
}

export function roll(p,b,foe) {
  if(!b) return {hit:0,sink:0,recoil:0};
  const age=foe?b.impact:b.breached?b.breach:b.strike;
  const hurt=foe?p.dealt:p.hurt || b.breached;
  const hit=hurt && age>=0?unit(1-age/.37):0;
  const fire=foe?!p.sunk:p.order.weapon==='guns';
  const since=foe?b.salvo:b.shot;
  const kick=fire && since>=0?Math.sin(Math.min(1,since/.38)*Math.PI):0;
  const recoil=.091*kick*(foe?Math.sign(Math.sin(p.incoming.h-p.incoming.at.h)):
    p.shot.arc.label==='Port'?-1:1)-.14*hit;
  return {hit,sink:foe?b.sink:b.founder,recoil};
}
