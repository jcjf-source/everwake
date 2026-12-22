import { angle, bearing, clamp, CROSS, DEG, HELM_DETENTS, lerp, RADII, makeCourse, samples, step, turnTowards } from './courses.js';

// A consistent field of view for every legal order this round. Dragging a
// rudder or changing sail must never move the target under the pointer.
export function alternatives(plan) {
  const {state,order}=plan;
  const choices=state.mode==='helm'?HELM_DETENTS:[0,1,2];
  return choices.map(course=>{
    const path=makeCourse(state.mode,state.player,{...order,course});
    const gap=path(CROSS);
    const end=path(1);
    return {course,path,gap,end};
  });
}

export function framing(plan) {
  const {state}=plan;
  const ring=state.mode==='rings';
  const points=[...samples(plan.enemy,1,12)];
  if(ring) {
    for(let i=0;i<72;i++) points.push(step({x:0,z:0},i*5*DEG,RADII[2]+4));
  } else if(state.mode==='helm') {
    // Include every reachable outer bearing. In particular use full sail
    // even if the player has just reefed. This keeps the dial stationary.
    for(let course=-117;course<=117;course+=9) {
      points.push(...samples(makeCourse('helm',state.player,{course,sail:2}),1,8));
    }
  } else {
    for(const {path} of alternatives(plan)) points.push(...samples(path,1,10));
  }
  const x=points.map(p=>p.x),z=points.map(p=>p.z);
  const l=Math.min(...x),r=Math.max(...x),t=Math.min(...z),b=Math.max(...z);
  return {x:(l+r)/2,z:(t+b)/2,width:Math.max(330,r-l+86),depth:Math.max(282,b-t+75),points};
}

export function gateEnds(p) {
  const left=step(p,p.h-Math.PI/2,22);
  const right=step(p,p.h+Math.PI/2,22);
  return [left,right];
}

export function chooseCourse(plan,point) {
  if(plan.state.mode==='helm') return turnTowards(plan.state.player,point);
  let closest=Infinity,choice=plan.order.course;
  for(const {course,path} of alternatives(plan)) {
    for(const p of samples(path,1,30).slice(5)) {
      const d=Math.hypot(p.x-point.x,p.z-point.z);
      if(d<closest) { closest=d;choice=course; }
    }
  }
  return closest<=35?choice:null;
}

// Solve the two limiting rays through the front and back of the plot.
// Perspective foreshortens the far side. Simply centring the bounding
// box in the view clips the nearest ring under the controls.
export function survey(box,w,h) {
  const aspect=w/h;
  const fov=24;
  const tan=Math.tan(fov*DEG/2);
  const tilt=clamp(Math.asin(Math.min(.865,1.06/aspect)),.435,1.05);
  const top=clamp(1-2*(w<=560?76:72)/h,.56,.8);
  const bottom=clamp(1-2*(w<=560?118:107)/h,.45,.78);
  const c=Math.cos(tilt),s=Math.sin(tilt);
  const a=c+s/(tan*bottom),b=s/(tan*top)-c;
  const half=(box.depth-75)*.5;
  const correction=(a-b)*half/(a+b);
  const z=box.z+correction;
  // A circular plot needs its full width at the equator. Test the
  // projected sides too so the nearer, wider paths remain in frame.
  let reach=Math.max(a*(half-correction),b*(half+correction));
  for(const p of box.points) {
    reach=Math.max(reach,(p.z-z)*c+(Math.abs(p.x-box.x)+19)/(tan*aspect*.94));
  }
  return {x:box.x,z,far:reach,fov,tilt};
}

// Move to the quarter, looking across the deck towards the other ship.
// The camera sits off the line of fire so the sails don't hide the target.
export function lens(aspect,look,p,e,mix,close=0) {
  const narrow=clamp((1.8-aspect)/.97,0,1);
  const length=125+57*narrow;
  const yaw=bearing(p,e)+Math.PI/2;
  const astern=angle(yaw-(1.54-.99*narrow));
  const eye=step(p,astern+Math.PI*.5,length);
  const target=bearing(eye,e)+Math.PI*.5;
  const pan=angle(target-astern)*.53;
  const far=look.far*(1-.075*close);
  const yawAt=mix*astern;
  const d=lerp(far*Math.cos(look.tilt),length,mix);
  return {
    x:lerp(look.x,p.x,mix)-d*Math.sin(yawAt),
    z:lerp(look.z,p.z,mix)+d*Math.cos(yawAt),
    y:lerp(far*Math.sin(look.tilt),36+10*narrow,mix),
    tilt:lerp(look.tilt,.03+narrow*.047,mix),
    angle:yawAt+pan*mix,
    fov:lerp(look.fov,58+12*narrow,mix),
  };
}
