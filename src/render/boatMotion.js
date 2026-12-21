/** Draw the same passage between cell centres as a series of tangent
 * curves. Even a reversal never carries the bow into a neighbouring reef.
 * All positions here are visual only. Orders keep integer map positions. */
const turnOf=(a,b)=>Math.atan2(-1.5*(b.r-a.r),Math.sqrt(3)*(b.q-a.q+(b.r-a.r)/2));
const towards=(a,b,t)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*t;
const ease=t=>t*t*(3-2*t);
const mix=(a,b,t)=>({q:a.q+(b.q-a.q)*t,r:a.r+(b.r-a.r)*t});
const along=(a,angle,amount)=>{
  const r=-Math.sin(angle)*amount/1.5;
  return {q:a.q+Math.cos(angle)*amount/Math.sqrt(3)-r/2,r:a.r+r};
};

export function makeCrossing(from,to,next,previous,initialTurn) {
  const course=turnOf(from,to);
  const point=previous?.point ?? from;
  const start=previous?.turn ?? initialTurn ?? course;
  const end=next ? towards(course,turnOf(to,next),.5) : course;
  const lead=previous && Math.cos(start-course)>.30 ? .57 : .17;
  return {point,to,start,end,
    a:along(point,towards(start,course,lead<.5?1:.2),lead),
    b:along(to,end,next?-.58:-.15)};
}

export function crossingAt(c,t) {
  const u=mix(c.point,c.a,t),v=mix(c.a,c.b,t),w=mix(c.b,c.to,t);
  const l=mix(u,v,t),r=mix(v,w,t);
  return {point:mix(l,r,t),turn:towards(c.start,turnOf(l,r),ease(Math.min(1,t*2.1)))};
}

export const restTurn=s=>Math.PI*(s.bow??(s.heading<0?3:0))/3;
export function vessel(s,glide,maxHull) {
  const aboard=!s.shore;
  const point=aboard && glide?.point || s.at;
  const turn=aboard ? glide?.turn ?? restTurn(s) : -.42;
  const scale=(aboard?1.06:.83)+.025*(s.refits?.[s.hullId]??0);
  return {aboard,at:s.at,point,turn,scale,key:'coast:boat'+s.hullId,
    thrust:aboard && glide?.point ? (s.quiet?.45:1) : 0,
    x:Math.sqrt(3)*(point.q+point.r/2),z:point.r*1.5,
    damaged:s.hull*3<=maxHull,storm:s.storm};
}
