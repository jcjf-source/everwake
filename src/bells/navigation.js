import { phaseOf, salvoAt } from './rivals.js';
import { RIVALS } from './crossing.js';
import { angle, bearing, clamp, DEG, distance, helm, step } from './geometry.js';

export const STRIDE=41.25;
export const RAILS=42;
const initialYaw=-11*DEG;
function launch(x,z,h) {
  const c=Math.cos(initialYaw),s=Math.sin(initialYaw);
  return {x:x*c-z*s,z:x*s+z*c,h:h*DEG+initialYaw};
}
export const brig=()=>launch(-107,69,57);
export const corsair=()=>launch(32,-4,-84);

// Both the movement preview and camera use these card effects.
export function leg(cmd,trim=0) {
  trim+=cmd?.extra||0;
  return {bend:cmd?.bend||0,run:clamp(STRIDE+trim,18,72),trim};
}

// A manoeuvre changes the heading during its bell. Each leg starts
// on the previous tangent, including on a bell without a card.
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
  if(round===1) {
    const opening=state.rival??RIVALS[state.sea];
    const route=helm(enemy,opening?.turn??-33,opening?.run??149);
    if(!state.campaign || collision(helm(player,0,STRIDE*4),route)===null) return route;
  }
  const d=distance(enemy,player);
  const move=salvoAt(state,phaseOf(state)).move;
  const aim=step(player,player.h,clamp(d*(move?.lead??.52),48,131));
  const bearingTo=bearing(enemy,aim);
  const side=angle(bearingTo-enemy.h)<0?-1:1;
  const skew=clamp(73+(205-d)*.43+(move?.skew??0),0,127);
  const turn=clamp(angle(bearingTo-side*skew*DEG-enemy.h)/DEG*1.65,-155,155);
  const run=clamp(153+(d-206)*.52+(move?.speed??0),103,284);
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
  const {player}=state;
  const {i,move,half,power,station}=salvoAt(state,phaseOf(state));
  const at=enemy(1);
  const side=angle(bearing(player,at)-player.h)<0?-1:1;
  const strike=state.primed?state.rival.strike:null;
  const yaw=strike?0:move?.aim==null?[-24,-8,12,-32][i]:side*move.aim;
  const aim=helm(player,yaw,STRIDE*4)(1);
  const d=distance(at,aim);
  const far=Math.min(428,d+(strike?.depth??[44,82,61,84][i]));
  return {at,h:bearing(at,aim),near:Math.min(far-8,Math.max(0,d-(strike?.depth??[52,72,65,94][i]))),far,
    half:half*DEG,power,station,move};
}

export function inside({at,h,near,far,half},target) {
  const d=distance(at,target);
  return d>=near && d<=far && Math.abs(angle(bearing(at,target)-h))<=half;
}

export function aim(at,target,weapon,bonus=0) {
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
