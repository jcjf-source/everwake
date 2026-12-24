import { clamp, step } from '../sea-duel/courses.js';

const LEG=1.15, LINGER=.58, FLIGHT=.41, SALVO=.45;
const CROSSING=1.45;
// The Leviathan goes under once its last blow has landed.
const DIVE=1.2;
const pause=e=>e.cmd?.board?CROSSING+.33:e.shot?LINGER:0;
const ease=f=>{const t=clamp(f,0,1);return t*t*(3-2*t);};

/** Least time between two pictures of the sea, in ms: 30 a second for the film and
 * anything moving, 15 while the captain reads. A little under, so that a
 * 60, 90 or 120 Hz screen doesn't miss its beat and wait for the next. */
export const frameGap=moving=>moving?30:60;

// Keep the order clock and the travel clock together. Only volleys
// need a slow moment. Both ships cover the same fraction of the leg.
export function sequence(p) {
  let at=0;
  const bells=p.events.map(e=>{
    at+=LEG;
    const time=at;
    at+=pause(e);
    return time;
  });
  const salvo=at+.13,strike=salvo+SALVO,breach=strike+.52;
  const duration=(p.breach?breach+1.25:strike+1.15)+(p.next?.outcome==='dived'?DIVE:0);
  return {bells,salvo,strike,breach,duration};
}

export function frameAt(p,seq,elapsed) {
  let t=elapsed/LEG;
  let index=-1,volley=null;
  for(const e of p.events) {
    const since=elapsed-seq.bells[e.index];
    if(since<0) break;
    index=e.index;
    const linger=pause(e);
    if(linger) {
      volley=e;
      const hold=clamp(since,0,linger);
      // Ease a short distance past the gun position during flight,
      // rejoining the next leg without a jump.
      const drift=.009*ease(hold/linger)*(1-ease((since-linger)/LEG));
      t+=drift*4-hold/LEG;
    }
  }
  const shot=volley?elapsed-seq.bells[volley.index]:-1;
  const board=volley?.cmd.board;
  const impact=shot-(board?CROSSING:FLIGHT),salvo=p.transition || p.stopped?-1:elapsed-seq.salvo;
  const strike=elapsed-seq.strike,breach=elapsed-seq.breach;
  const breached=p.breach && breach>=0;
  const landed=!!volley && impact>=0;
  const offset=p.damage==='helm'?-21:p.damage==='bow'?22:0;
  const exchange={...p,end:offset?step(p.end,p.end.h,offset):p.end,shot:volley?.shot??{arc:{label:''}},
    order:{weapon:board?'board':volley?(volley.cmd.station==='bow'?'iron':'guns'):'brace'},dealt:volley?.dealt||0};
  const sink=volley?.sunk?ease(impact/1.32):0;
  const founder=p.next.hp===0?ease((p.hurt+p.toll+p.drag+p.thorns>=p.state.hp+p.heal?strike:breach)/1.04):0;
  const age=index===-1?-1:elapsed-seq.bells[index];
  const beat={t:clamp(t/4,0,1),index,age,elapsed,shot,impact,salvo,strike,breach,founder,
    sink:p.next?.outcome==='dived'?ease((elapsed-seq.duration+DIVE+.5)/(DIVE+.4)):sink,
    crossing:board?clamp(shot/CROSSING,0,1):null,
    done:elapsed>=seq.duration,landed,struck:strike>=0,breached};
  return {beat,exchange,volley};
}

export function sounds(p,before,after) {
  const cues=[];
  const seq=sequence(p);
  const crossed=t=>before.elapsed<t && after.elapsed>=t;
  for(const e of p.events) {
    const at=seq.bells[e.index];
    if(crossed(at)) {
      cues.push(['seaBell',.21]);
      if(e.cmd?.board) cues.push(['seaChain',.9]);
      else if(e.shot) cues.push(e.cmd.station==='bow'?['seaBolt',.87]:['seaGuns',.93]);
      else if(e.cmd?.fix) cues.push(['seaWood',.31]);
      else if(e.cmd?.guard) cues.push(['seaChain',.44]);
    }
    if(e.shot && crossed(at+FLIGHT)) cues.push(e.dealt?['seaWood',.53]:['seaCrest',.4]);
    if(e.cmd?.board && crossed(at+CROSSING)) cues.push(e.cmd.suppress?['seaWood',.91]:['seaGuns',.97]);
  }
  if(!p.sunk && !p.transition && !p.stopped) {
    if(crossed(seq.salvo)) cues.push(p.windup?.ready && !p.chase?['seaBelow',.92]:['seaGuns',p.chase?.4:.64]);
    if(crossed(seq.strike)) cues.push(p.blast?['seaWood',p.hurt?.89:.51]:['seaCrest',.7]);
  }
  if(p.breach && crossed(seq.breach)) cues.push(['seaBelow',1]);
  return cues;
}
