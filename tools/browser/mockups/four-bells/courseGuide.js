import { BELLS } from '../../../../src/bells/cards.js';
import { clamp } from '../sea-duel/courses.js';

// All descriptions use the real forecast. Crossing the red band early
// is safe, but the corsair can still use its bow gun at close range.
export function landing(p) {
  if(p.collision!==null) return {tone:'stop',label:'Collision'};
  if(p.trapped) return {tone:'stop',label:'Trapped'};
  if(p.reason) return {tone:'stop',label:'Revise'};
  if(p.next.outcome==='lost') return {tone:'stop',label:'Sinks'};
  if(p.next.saved && !p.state.saved) return {tone:'stop',label:'1 hull'};
  if(p.toll) return {tone:'stop',label:'Bell · −'+p.taken};
  if(p.breach || p.drag) return {tone:'stop',label:'−'+p.taken+' hull'};
  if(p.sunk) return {tone:'clear',label:'Victory'};
  if(p.transition) return {tone:'clear',label:'Phase ends'};
  if(p.next.tender && p.state.tender.hp>p.next.tender.hp)
    return {tone:'stop',label:'Tender −'+(p.state.tender.hp-p.next.tender.hp)};
  if(p.stopped) return {tone:'clear',label:'Fire stopped'};
  if(p.windup?.ready && !p.danger && !p.chase) return {tone:'clear',label:'Evaded'};
  if(p.hurt) return {tone:p.chase?'close':'stop',label:(p.chase?'Bow −':'Salvo −')+p.hurt};
  if(p.blast) return {tone:'guard',label:'Blocked'};
  return {tone:'clear',label:'Clear'};
}

export function changeHint(trial) {
  if(trial.reason) return trial.reason;
  const e=trial.events[trial.focus];
  if(e.turn) return 'Turn '+(e.turn<0?'left':'right')+' at '+BELLS[e.index]+(e.cmd.bonus?' · +'+e.cmd.bonus+' next hit':'');
  if(e.cmd?.extra) return (e.cmd.extra>0?'Sail farther':'Slow down')+' from '+BELLS[e.index];
  if(e.follow) return e.follow.name+' +'+e.follow.bonus+' at '+BELLS[e.index];
  if(e.shot) return e.shot.hits?BELLS[e.index]+' · '+e.cmd.name:e.shot.miss+' at '+BELLS[e.index];
  return BELLS[e.index]+' · '+e.cmd.name;
}

// Keep the forecast beside the finish without covering the route, a
// ship or a control. Directions are in screen space, so narrow screens
// can also use the pockets above and below the end of a sharp turn.
export function labelSpot(pins,ships,w,h,width,height,zone) {
  const {edge,header,top,bottom}=zone;
  const end=pins[3];
  const gap=w<=760?21:25;
  const near=[...pins.slice(0,3),...ships];
  // Prefer a direct neighbour. Only use the corners or the longer
  // offsets when the closer choices would cover a mark.
  const rooms=[
    [end.x-gap-width,end.y-height/2],
    [end.x+gap,end.y-height/2],
    [end.x-width/2,end.y-gap-height],
    [end.x-width/2,end.y+gap],
    [end.x-gap-width,end.y-height],
    [end.x+gap,end.y-height],
    [end.x-gap-width,end.y+5],
    [end.x+gap,end.y+5],
    [end.x-gap-width-27,end.y-height/2],
    [end.x+gap+27,end.y-height/2],
    [end.x-width,end.y+gap],
    [end.x,end.y+gap],
    [end.x-width,end.y-gap-height],
    [end.x,end.y-gap-height],
    [end.x-width/2,end.y+gap+19],
    [end.x-width,end.y+gap+19],
    [end.x-2*gap-width,end.y+gap+12],
    [5,top],[w-width-5,top],[5,h-bottom-height],[w-width-5,h-bottom-height],
  ];
  let best,cost=Infinity;
  for(const [i,[left,y0]] of rooms.entries()) {
    const x=clamp(left,5,w-width-5);
    const min=x<edge || x+width>w-edge?Math.max(top,header):top;
    const y=clamp(y0,min,Math.max(min,h-bottom-height));
    const gapTo=q=>Math.hypot(q.x-clamp(q.x,x,x+width),q.y-clamp(q.y,y,y+height));
    const penalty=near.reduce((n,q,j)=>n+(j<3?5:1)*Math.max(0,(j<3?17:28)-gapTo(q)),0);
    const clipped=gapTo(end)<gap-1 || pins.slice(0,3).some(q=>gapTo(q)<15);
    const value=(clipped?1000:0)+penalty+9*Math.max(0,gap-1-gapTo(end))+
      .5*(Math.abs(x-left)+Math.abs(y-y0))+i*1.5;
    if(value<cost) {best={x,y};cost=value;}
  }
  return best;
}
