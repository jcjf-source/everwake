/** Ease through the same bends as the course drawn on the water. Positions
 * here are visual only. Orders always use the checked map positions. */
import { isleLook } from '../data/harbourLevels.js';

const turnOf=(a,b)=>Math.atan2(-1.5*(b.r-a.r),Math.sqrt(3)*(b.q-a.q+(b.r-a.r)/2));
const towards=(a,b,t)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*t;
const ease=t=>t*t*(3-2*t);
const mix=(a,b,t)=>({q:a.q+(b.q-a.q)*t,r:a.r+(b.r-a.r)*t});
const distance=(a,b)=>Math.hypot(Math.sqrt(3)*(b.q-a.q+(b.r-a.r)/2),1.5*(b.r-a.r));
const along=(a,angle,amount)=>{
  const r=-Math.sin(angle)*amount/1.5;
  return {q:a.q+Math.cos(angle)*amount/Math.sqrt(3)-r/2,r:a.r+r};
};

export function makeCrossing(from,to,next,previous,initialTurn) {
  const course=turnOf(from,to);
  const point=previous?.point ?? from;
  const start=previous?.turn ?? initialTurn ?? course;
  // Midpoint of the quadratic drawn through this corner. On alternating
  // headings this removes the zig-zag, without cutting across land. For
  // sharp corners tighten the arc to stay near the middle of the channel.
  const through=!!next && distance(from,next)>0 && distance(to,next)>0;
  const end=through ? turnOf(from,next) : course;
  const bend=through ? mix(from,next,.5) : to;
  const goal=mix(to,bend,Math.min(.5,.44/Math.max(.01,distance(to,bend))));
  const handle=Math.min(.72,distance(point,goal)/3);
  const flow=previous?.point && Math.cos(start-course)>.25;
  return {point,to:goal,start,end,through,berth:to,course,
    a:along(point,flow?start:course,flow?handle:handle*.26),
    b:along(goal,end,-handle*(through?1:.24))};
}

export function crossingAt(c,t) {
  const u=mix(c.point,c.a,t),v=mix(c.a,c.b,t),w=mix(c.b,c.to,t);
  const l=mix(u,v,t),r=mix(v,w,t);
  const heading=c.stopping?c.end:turnOf(l,r);
  return {point:mix(l,r,t),turn:towards(c.start,heading,ease(Math.min(1,t*(c.stopping?1:2.1)))),
    flow:c.through?1:1-ease(Math.max(0,2*t-1))};
}

/** A cancelled course still finishes the committed mile. Ease from the
 * current visible position, even if the rudder had begun the next turn. */
export function dropSail(c,t) {
  const {point,turn}=crossingAt(c,t);
  const handle=distance(point,c.berth)/3;
  return {point,to:c.berth,start:turn,end:c.course,stopping:true,
    a:along(point,turn,handle),b:along(c.berth,c.course,-handle*.18)};
}

export const restTurn=s=>Math.PI*(s.bow??(s.heading<0?3:0))/3;
export function vessel(s,glide,maxHull) {
  const aboard=!s.shore;
  const point=aboard && glide?.point || s.at;
  const turn=aboard ? glide?.turn ?? restTurn(s) : -.42;
  const scale=(aboard?1.06:.83)+.025*(s.refits?.[s.hullId]??0);
  return {aboard,at:s.at,point,turn,scale,key:'coast:boat'+s.hullId,
    thrust:aboard && glide?.point ? (s.quiet?.45:1)*(glide.flow??1) : 0,
    x:Math.sqrt(3)*(point.q+point.r/2),z:point.r*1.5,
    damaged:s.hull*3<=maxHull,storm:s.storm,
    isle:isleLook(s), chains:s.chains??0, wake:s.wake??0, released:!!s.finished};
}
