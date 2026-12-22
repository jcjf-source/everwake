import { clamp, DEG, distance, helm, samples, step } from '../sea-duel/courses.js';
import { arrow, circle, line, route, silhouette, swath } from '../sea-duel/ink.js';
import { outfit } from './stations.js';

const GOLD='#ffda80',SKY='#8cfce9',RED='#ff795f',PAPER='#fff6da';

function bearingLine(c,shot,fan) {
  const {arc,target,hits,range}=shot;
  const tone=hits?SKY:PAPER;
  if(fan) swath(c,{...arc,far:Math.min(arc.far,range+19)},false,hits);
  if(hits) {
    line(c,arc.at,target,'#031618af',3.75);
    line(c,arc.at,target,SKY,1.7,[5,3]);
    circle(c,target,14,SKY,1.7,[5,3]);
  } else {
    line(c,arc.at,step(arc.at,arc.h,Math.min(arc.far,range)),tone,1.38,[4,4]);
  }
  silhouette(c,arc.at,tone);
  silhouette(c,target,RED);
}

export function paintCourse(c,p,running) {
  c.save();
  c.lineJoin=c.lineCap='round';
  if(!running || !p.sunk) swath(c,p.incoming,true);
  route(c,p.enemy,RED,1.9,[5.2,3.2],.93);
  route(c,p.sail,'#ffa63570',7);
  route(c,p.sail,GOLD,2.65,[],.85);
  for(let i=0;i<4;i++) {
    arrow(c,p.enemy((i+.61)/4),RED,5.7);
    arrow(c,p.sail((i+.57)/4),PAPER,5.8);
  }
  if(!running) {
    const preview=p.trial??p;
    const e=preview.events[preview.focus];
    const active=e.shot||preview.shots.at(-1)?.shot;
    const changed=distance(p.end,preview.end)>1;
    if(changed) {
      route(c,preview.sail,SKY,2.16,[4,3],.94);
      arrow(c,preview.end,SKY,9);
      silhouette(c,preview.end,SKY);
    }
    for(const ev of preview.events) {
      circle(c,ev.at,6.5,GOLD,1.35);
      circle(c,ev.target,3.1,RED,1.2);
      if(ev.shot && ev.shot!==active) bearingLine(c,ev.shot,false);
    }
    const tip={...step(p.end,p.end.h,31),h:p.end.h};
    line(c,p.end,tip,GOLD,1.95);
    arrow(c,tip,GOLD,7.3);
    silhouette(c,p.incoming.at,RED);
    if(active) bearingLine(c,active,true);
    if(!active || distance(e.at,active.at)>12) {
      silhouette(c,e.target,RED);
      circle(c,e.target,15,RED,1.32,[3,3]);
      circle(c,e.at,14,GOLD,1.15,[3,3]);
    }
    if(preview.collision!==null) circle(c,preview.sail(preview.collision),26,RED,3,[4,3]);
  }
  c.restore();
}

// Bound the available water once at the beginning of each pass. The
// camera stays still as the captain edits an order or drags the wheel.
export function bounds(p) {
  const points=samples(p.enemy,1,12);
  const mast=(list,rise)=>({z:Math.min(...list.map(q=>q.z))-6,rise});
  const masts=[mast(points,44)];
  const own=[];
  for(let i=-150;i<=150;i+=15) own.push(...samples(helm(p.state.player,i,191),1,4));
  masts.push(mast(own,49));
  points.push(...own);
  const x=points.map(q=>q.x),z=points.map(q=>q.z);
  const l=Math.min(...x),r=Math.max(...x),t=Math.min(...z),b=Math.max(...z);
  return {x:(l+r)/2,z:(t+b)/2,width:r-l+81,depth:b-t+71,points,masts};
}

// Solve the distance needed to keep the upper mast and the nearest
// navigable water inside the camera. A low angle gives waves real depth.
export function fit(box,w,h) {
  const aspect=w/h;
  const fov=31;
  const tilt=clamp(1.16/aspect,.46,1.06);
  const c=Math.cos(tilt),s=Math.sin(tilt),k=Math.tan(fov*DEG/2);
  const high=1-2*clamp(56/h,.09,.19);
  const low=1-2*clamp(54/h,.1,.21);
  const edge=k*aspect*(w<600?.88:.93);
  const a=c+s/(k*low),b=s/(k*high)-c;
  const half=(box.depth-71)/2;
  let z=box.z+(a-b)*half/(a+b);
  let far=a*(half+box.z-z);
  for(const point of box.points) far=Math.max(far,(point.z-z)*c+(Math.abs(point.x-box.x)+19)/edge);
  for(const {z:back,rise} of box.masts) {
    const rear=s/(k*.94)-c;
    const short=(z-back)*rear+rise*(s+c/(k*.94))-far;
    const shift=Math.max(0,short/(a+rear));
    z-=shift;
    far+=a*shift;
  }
  return {x:box.x,z,far,fov,tilt};
}

export const sceneOptions={bounds,paintCourse,fit,outfit};
