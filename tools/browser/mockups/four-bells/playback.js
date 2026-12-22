import { clamp, step } from '../sea-duel/courses.js';

const LEG=1.15, LINGER=.58, FLIGHT=.41, SALVO=.45;
const ease=f=>{const t=clamp(f,0,1);return t*t*(3-2*t);};

// Keep the order clock and the travel clock together. Only volleys
// need a slow moment. Both ships cover the same fraction of the leg.
export function sequence(p) {
  let at=0;
  const bells=p.events.map(e=>{
    at+=LEG;
    const time=at;
    if(e.shot) at+=LINGER;
    return time;
  });
  const salvo=at+.13,strike=salvo+SALVO,breach=strike+.52;
  const duration=p.breach?breach+1.25:strike+1.15;
  return {bells,salvo,strike,breach,duration};
}

export function frameAt(p,seq,elapsed) {
  let t=elapsed/LEG;
  let index=-1,volley=null;
  for(const e of p.events) {
    const since=elapsed-seq.bells[e.index];
    if(since<0) break;
    index=e.index;
    if(e.shot) {
      volley=e;
      const hold=clamp(since,0,LINGER);
      // Ease a short distance past the gun position during flight,
      // rejoining the next leg without a jump.
      const drift=.009*ease(hold/LINGER)*(1-ease((since-LINGER)/LEG));
      t+=drift*4-hold/LEG;
    }
  }
  const shot=volley?elapsed-seq.bells[volley.index]:-1;
  const impact=shot-FLIGHT,salvo=p.transition?-1:elapsed-seq.salvo,strike=elapsed-seq.strike,breach=elapsed-seq.breach;
  const breached=p.breach && breach>=0;
  const landed=!!volley && impact>=0;
  const offset=p.damage==='helm'?-21:p.damage==='bow'?22:0;
  const exchange={...p,end:offset?step(p.end,p.end.h,offset):p.end,shot:volley?.shot??{arc:{label:''}},
    order:{weapon:volley?(volley.cmd.station==='bow'?'iron':'guns'):'brace'},dealt:volley?.dealt||0};
  const sink=volley?.sunk?ease(impact/1.32):0;
  const founder=p.next.hp===0?ease((p.hurt+p.toll+p.drag>=p.state.hp+p.heal?strike:breach)/1.04):0;
  const age=index===-1?-1:elapsed-seq.bells[index];
  const beat={t:clamp(t/4,0,1),index,age,elapsed,shot,impact,salvo,strike,breach,sink,founder,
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
      if(e.shot) cues.push(e.cmd.station==='bow'?['seaBolt',.87]:['seaGuns',.93]);
      else if(e.cmd?.fix) cues.push(['seaWood',.31]);
      else if(e.cmd?.guard) cues.push(['seaChain',.44]);
    }
    if(e.shot && crossed(at+FLIGHT)) cues.push(e.dealt?['seaWood',.53]:['seaCrest',.4]);
  }
  if(!p.sunk && !p.transition && crossed(seq.salvo)) cues.push(['seaGuns',p.chase?.4:.64]);
  if(!p.sunk && !p.transition && crossed(seq.strike)) cues.push(p.blast?['seaWood',p.hurt?.89:.51]:['seaCrest',.7]);
  if(p.breach && crossed(seq.breach)) cues.push(['seaBelow',1]);
  return cues;
}
