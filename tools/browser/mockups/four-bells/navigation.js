import { angle, bearing, clamp, DEG, distance, helm, step } from '../sea-duel/courses.js';

export const STRIDE=41.25;
export const RAILS=42;
export const STEER=rig=>rig.tiller?65:42;
const initialYaw=-11*DEG;
function launch(x,z,h) {
  const c=Math.cos(initialYaw),s=Math.sin(initialYaw);
  return {x:x*c-z*s,z:x*s+z*c,h:h*DEG+initialYaw};
}
export const brig=()=>launch(-107,69,57);
export const corsair=()=>launch(32,-4,-84);

// One rudder setting over the whole pass. A card can change the curvature
// for a bell, or change the amount of sail from that bell onwards. The
// tangent at the join is the heading from the previous leg.
export function passage(start,legs) {
  const segments=[];
  let p=start;
  for(const {bend,run} of legs) {
    const path=helm(p,bend,run);
    segments.push(path);
    p=path(1);
  }
  return t=>{
    const r=clamp(t,0,1)*4;
    const i=Math.min(Math.floor(r),3);
    return segments[i](r-i);
  };
}

export function collision(a,b) {
  for(let i=0;i<=100;i++) if(distance(a(i/100),b(i/100))<RAILS) return i/100;
  return null;
}

// The corsair plots before the hand is played. Preserve a way past her
// even for a damaged brig with no helm cards.
export function pursuit(state) {
  const {player,enemy,round}=state;
  if(round===1) return helm(enemy,-33,149);
  const d=distance(enemy,player);
  const aim=step(player,player.h,clamp(d*.52,48,131));
  const bearingTo=bearing(enemy,aim);
  const side=angle(bearingTo-enemy.h)<0?-1:1;
  const skew=clamp(73+(205-d)*.43,0,127);
  const turn=clamp(angle(bearingTo-side*skew*DEG-enemy.h)/DEG*1.65,-155,155);
  const run=clamp(153+(d-206)*.52,103,284);
  const safe=helm(player,0,STRIDE*4);
  for(const [steer,length] of [[turn,run],[turn+42*side,run],[turn-54*side,run],
    [-120*side,113],[120*side,113],[0,212]]) {
    const route=helm(enemy,steer,length);
    if(collision(safe,route)===null) return route;
  }
  // The previous pass must leave room for both bows to turn clear.
  return null;
}

export function threat(state,enemy) {
  const {round,player}=state;
  const i=(round-1)%4;
  const at=enemy(1);
  const aim=helm(player,[-24,-8,12,-32][i],STRIDE*4)(1);
  const d=distance(at,aim);
  const far=Math.min(428,d+[44,82,61,84][i]);
  return {at,h:bearing(at,aim),near:Math.min(far-8,Math.max(0,d-[52,72,65,94][i])),far,
    half:[16,21,23,18][i]*DEG,power:[9,11,12,10][i],station:['helm','bow','guns','helm'][i]};
}

export function inside({at,h,near,far,half},target) {
  const d=distance(at,target);
  return d>=near && d<=far && Math.abs(angle(bearing(at,target)-h))<=half;
}

export function aim(at,target,id,weapon,bonus=0) {
  const guns=weapon.station==='guns';
  const starboard=angle(bearing(at,target)-at.h)>0;
  const h=guns?at.h+(starboard?1:-1)*Math.PI/2:at.h;
  const label=guns?(starboard?'Starboard':'Port'):'Bow';
  const arc={at,h,near:0,far:weapon.range,half:weapon.half*DEG,label};
  const range=distance(at,target);
  const hits=inside(arc,target);
  const rake=hits && Math.abs(angle(bearing(at,target)-target.h))<=36*DEG;
  const damage=hits?weapon.power+bonus+(rake?5:0)+(range<142?2:0):0;
  const miss=hits?'':range>weapon.range?'Out of range':'Off bearing';
  return {arc,at,target,range,hits,rake,damage,miss};
}

// Find the reachable rudder angle closest to the pointer. Comparing
// bearings also works for short drags across the inside of the curve.
export function steerTo(plan,point) {
  const start=plan.state.player;
  const dir=bearing(start,point);
  let error=Infinity,choice=plan.order.course;
  const limit=Math.max(...plan.events.map(e=>e.limit));
  for(let n=-limit;n<=limit;n++) {
    const legs=plan.events.map(e=>({run:e.run,bend:e.turn+clamp(n,-e.limit,e.limit)/4}));
    const end=passage(start,legs)(1);
    const delta=Math.abs(angle(bearing(start,end)-dir));
    if(delta<error) {error=delta;choice=n;}
  }
  return choice;
}
