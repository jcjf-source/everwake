import { bearing, DEG, GATES, makeCourse, RADII, samples, step, TAU } from './courses.js';
import { alternatives, gateEnds } from './layout.js';

const SEA='#73f9e4', GOLD='#ffd987', RED='#ff8067', SALT='#fff6cf', BLACK='#0f0814';
export { arrow, line, circle, route, silhouette, swath };
const follow=(c,points)=>{
  c.moveTo(points[0].x,points[0].z);
  for(const {x,z} of points.slice(1)) c.lineTo(x,z);
};

function pen(c,colour,width=1,dash=[],shadow=0) {
  c.setLineDash(dash);
  if(shadow) {
    c.lineWidth=width+shadow*2;
    c.strokeStyle=BLACK+'a3';
    c.stroke();
  }
  c.strokeStyle=colour;
  c.lineWidth=width;
  c.stroke();
  c.setLineDash([]);
}

function line(c,a,b,colour,width,dash) {
  c.beginPath();
  c.moveTo(a.x,a.z);
  c.lineTo(b.x,b.z);
  pen(c,colour,width,dash);
}

function route(c,path,colour,width,dash=[],shadow=0) {
  c.beginPath();
  follow(c,samples(path));
  pen(c,colour,width,dash,shadow);
}

function local(c,p,draw) {
  c.save();
  c.translate(p.x,p.z);
  c.rotate(p.h||0);
  draw();
  c.restore();
}

function arrow(c,p,colour,k) {
  local(c,p,()=>{
    c.beginPath();
    c.moveTo(-k*.61,-k*.7);
    c.lineTo(k*.63,0);
    c.lineTo(-k*.61,k*.7);
    c.lineTo(-k*.24,0);
    c.closePath();
    c.fillStyle=colour;
    c.fill();
    pen(c,colour,.6);
  });
}

function circle(c,p,r,colour,w,dash=[]) {
  c.beginPath();
  c.arc(p.x,p.z,r,0,TAU);
  pen(c,colour,w,dash);
}

function rings(c,order) {
  for(const [i,r] of RADII.entries()) {
    const selected=i===order.course;
    const tone=selected?GOLD:SALT;
    circle(c,{x:0,z:0},r,tone+(selected?'bc':'7c'),selected?1.1:.79);
    circle(c,{x:0,z:0},r-2.6,tone+'61',.5,[1,3]);
    for(let j=0;j<72;j++) {
      const a=j*5*DEG;
      const d=j%6===0?5:2;
      const p=step({x:0,z:0},a,r);
      line(c,p,step(p,a,d),tone+(d===5?'bb':'66'),d===5?1.1:.65);
      if((j+1)%12===0) arrow(c,{...p,h:a-Math.PI/2},tone+'bb',5.5);
    }
  }
  // Compass rose at the eddy round which both hulls turn.
  const o={x:0,z:0};
  circle(c,o,23,GOLD+'90',.55);
  circle(c,o,26,GOLD+'85',1,[1,4]);
  for(let i=0;i<8;i++) {
    const ray=i%2?17:i===6?40:31;
    local(c,{...o,h:i*TAU/8},()=>{
      c.beginPath();
      c.moveTo(0,-4);
      c.lineTo(ray,0);
      c.lineTo(0,4);
      c.closePath();
      c.fillStyle=GOLD+(i%2?'30':'67');
      c.fill();
      pen(c,GOLD+'99',.5);
    });
  }
  c.beginPath();
  c.arc(0,0,6,0,TAU);
  c.fillStyle=BLACK;
  c.fill();
  pen(c,GOLD,1.35);
}

function helmFan(c,p) {
  const {order,state}=p;
  const a=state.player;
  const handle=t=>makeCourse(state.mode,a,{...order,course:t})(1);
  c.beginPath();
  c.moveTo(a.x,a.z);
  for(let i=-117;i<=117;i++) {
    const end=handle(i);
    c.lineTo(end.x,end.z);
  }
  c.closePath();
  c.fillStyle=GOLD+'0a';c.fill();
  c.beginPath();
  for(let i=-117;i<=117;i++) {
    const end=handle(i);
    c.lineTo(end.x,end.z);
  }
  pen(c,GOLD+'b6',.91);
  for(let i=-115;i<=115;i+=5) {
    const p=handle(i),axis=bearing(a,p);
    const n=i%15===0?7:3;
    line(c,step(p,axis,1),step(p,axis,n),GOLD+'b6',n===7?1.2:.6);
  }
  // A short compass needle beyond the movable wheel gives the resulting heading.
  const point=handle(order.course);
  const tip={...step(point,point.h,31),h:point.h};
  line(c,point,tip,GOLD,1.7);
  arrow(c,tip,GOLD,7);
}

function gate(c,{course,gap},chosen) {
  const colour=GATES[course].colour;
  local(c,gap,()=>{
    const left=22;
    const size=chosen?3:1.5;
    for(let j=0;j<4;j++) {
      c.beginPath();
      c.moveTo(-j*3,-left);
      c.quadraticCurveTo(14-j*3,0,-j*3,left);
      pen(c,colour+['ff','a0','79','46'][j],j===0?size:size*.68);
    }
    const back={x:-7,z:0,h:0};
    arrow(c,back,colour,6);
    arrow(c,{...back,x:3},colour,6);
    for(const p of gateEnds({x:0,z:0,h:0})) {
      circle(c,p,6,colour,1.1);
      circle(c,p,8,colour+'80',1.3,[2,2]);
    }
  });
}

// An etched warning fan and a heavy striped impact band are visible
// even on a red sea. Only the band at the far end deals damage.
function swath(c,{at,h,near,far,half},enemy,hits) {
  const hue=enemy?RED:hits?SEA:SALT;
  const a=h-half,b=h+half;
  for(const s of [a,b]) {
    line(c,at,step(at,s,far),hue+'96',enemy?.85:.61,enemy?[6,3]:[5,3]);
  }
  c.beginPath();
  c.arc(at.x,at.z,far,a,b);
  c.arc(at.x,at.z,near,b,a,true);
  c.closePath();
  const g=c.createRadialGradient(at.x,at.z,near,at.x,at.z,far);
  g.addColorStop(0,hue+(enemy?'a2':'08'));
  g.addColorStop(1,hue+(enemy?'65':hits?'23':'0d'));
  c.fillStyle=g;
  c.fill();
  if(!enemy) {
    pen(c,hue+'99',.93);
    return;
  }
  pen(c,'#ff7659',1.75,[],.55);
  c.save();
  c.clip();
  c.beginPath();
  const left=step(at,h,far);
  const span=1.8*(far*Math.sin(half)+far-near);
  for(let i=-span;i<=span;i+=8) {
    c.moveTo(left.x+i-span,left.z+span);
    c.lineTo(left.x+i+span,left.z-span);
  }
  pen(c,'#ffc1ac87',1.35);
  c.restore();
}

function silhouette(c,p,colour,opacity=1) {
  local(c,p,()=>{
    c.globalAlpha=opacity;
    c.beginPath();
    c.moveTo(-14,-6);
    c.quadraticCurveTo(6,-8,19,0);
    c.quadraticCurveTo(6,8,-14,6);
    c.closePath();
    c.fillStyle=BLACK+'b0';
    c.fill();
    pen(c,colour,1.45,[],.7);
    line(c,{x:-9,z:0},{x:7,z:0},colour,1.2);
    line(c,{x:2,z:-3},{x:2,z:3},colour,1.45);
  });
}

function opening(c,p) {
  const {shot,order}=p;
  if(order.weapon==='brace' || p.collision!==null) return;
  const {arc,target,hits}=shot;
  const colour=hits?SEA:SALT;
  swath(c,{...arc,far:Math.min(arc.far,shot.range+19)},false,hits);
  if(hits) {
    line(c,arc.at,target,BLACK+'80',2.55);
    line(c,arc.at,target,SEA,1.3,[5,3]);
    const from=bearing(arc.at,target);
    arrow(c,{...step(arc.at,from,shot.range*.62),h:from},SEA,6);
    circle(c,target,13,SEA,1.55,[5,4]);
  }
  silhouette(c,arc.at,colour);
  silhouette(c,target,RED,.93);
}

// Draw in metres. The GPU samples this sheet using the displaced ocean
// surface. The same strokes work on the illustrated Canvas fallback.
export function drawInk(c,p,running=false) {
  c.save();
  c.lineJoin='round';c.lineCap='round';
  if(running) {
    if(!p.sunk) swath(c,p.incoming,true);
    route(c,p.enemy,RED+'be',1.45,[5,3]);
    route(c,p.sail,GOLD,1.76,[],.6);
    c.restore();
    return;
  }
  const {mode}=p.state;
  const options=alternatives(p);
  if(mode==='rings') rings(c,p.order);
  if(mode==='helm') helmFan(c,p);
  swath(c,p.incoming,true);
  for(const opt of options) {
    if(opt.course===p.order.course) continue;
    route(c,opt.path,mode==='gates'?GATES[opt.course].colour+'bb':SALT+'a6',1.05,[3,4],.45);
    if(mode==='helm') arrow(c,opt.end,SALT+'ce',6);
  }
  if(mode==='gates') for(const opt of options) gate(c,opt,opt.course===p.order.course);
  route(c,p.enemy,RED,1.96,[5,3],.72);
  route(c,p.sail,'#fdbb45aa',6.3);
  route(c,p.sail,GOLD,2.46,[],.69);
  for(const t of [.25,.74]) {
    arrow(c,p.sail(t),SALT,6.6);
    arrow(c,p.enemy(t),RED,6.6);
  }
  const end=p.enemy(1);
  silhouette(c,end,RED,.99);
  opening(c,p);
  if(p.collision!==null) circle(c,p.sail(p.collision),27,'#ff784b',3,[4,3]);
  c.restore();
}
