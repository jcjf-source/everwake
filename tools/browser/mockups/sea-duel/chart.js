import { clamp, lerp, TAU, step } from './courses.js';
import { shotPath, roll } from './pass.js';
import { charged, strikeFront } from './charged.js';
import { crossing } from './longboat.js';
import { drawInk } from './ink.js';
import { framing } from './layout.js';

// An engraved overhead alternative for machines without WebGL 2. The
// contours are decorative. Use exactly the same plots and hit tests.
function parchment(c,w,h) {
  const sea=c.createLinearGradient(0,0,w,h*.8);
  for(const [stop,tone] of [[0,'#311222'],[.19,'#5d242d'],[.46,'#281623'],[.8,'#192232'],[1,'#160d1b']]) {
    sea.addColorStop(stop,tone);
  }
  c.fillStyle=sea;
  c.fillRect(0,0,w,h);
  const wave=(x,y)=>Math.sin(x*.016+y*.008)*11+Math.sin(x*.064-y*.04)*2;
  for(let j=0;j<h+20;j+=8) {
    const y=j-10;
    c.beginPath();
    for(let x=0;x<=w+8;x+=8) c.lineTo(x,wave(x,y)+y);
    c.lineWidth=j%48===0?1.2:.73;
    c.strokeStyle=j%48===0?'#ffd7ad1d':'#d1dffc11';
    c.stroke();
  }
  for(let i=0;i<230;i++) {
    const x=(i*.618034%1)*w,y=(i*.334658%1)*h;
    const l=i%13+5;
    c.strokeStyle=i%7===0?'#ffb88777':'#fee8d33b';
    c.beginPath();
    c.moveTo(x,y+wave(x,y));
    c.lineTo(x+l,y+wave(x+l,y));
    c.stroke();
  }
}

function creature(c,p,sink,hit,plan) {
  c.save();
  c.translate(p.x,p.z);
  c.rotate(p.h);
  const scale=plan.length/100;
  c.scale(scale,scale);
  c.globalAlpha=1-sink;
  c.lineWidth=1.6;
  c.strokeStyle='#ffb584';
  c.fillStyle=hit?'#fff4d4':'#701f36';
  for(const side of [-1,1]) {
    c.beginPath();
    c.moveTo(3,0);
    c.bezierCurveTo(-3,side*20,-17,side*13,-22,side*18);
    c.lineTo(-12,0);c.fill();c.stroke();
  }
  c.beginPath();
  c.moveTo(-28,0);
  c.bezierCurveTo(8,-17,21,-11,27,0);
  c.bezierCurveTo(21,11,8,17,-28,0);
  c.fill();c.stroke();
  c.fillStyle='#fff1a4';
  for(const y of [-5,5]) {
    c.beginPath();c.arc(14,y,2.4,0,TAU);c.fill();
  }
  c.restore();
}

function ship(c,p,foe,sink,hit,plan) {
  if(plan?.beast) return creature(c,p,sink,hit,plan);
  const cloth=plan?'#'+plan.canvas.toString(16).padStart(6,'0'):foe?'#d94245':'#ffe7ae';
  const hem=foe?'#ffbf7e':'#5bf7de';
  c.save();
  c.translate(p.x,p.z);
  c.rotate(p.h);
  if(plan) c.scale(plan.length/112,.75+plan.beam/128);
  c.globalAlpha=1-sink;
  c.lineJoin='round';
  c.fillStyle='#331018';
  c.strokeStyle=hem;
  c.lineWidth=1.45;
  c.beginPath();
  c.moveTo(-20,-7);
  c.quadraticCurveTo(11,-12,28,0);
  c.quadraticCurveTo(11,12,-20,7);
  c.closePath();
  c.fill();c.stroke();
  const rigs=plan?plan.rig.map(([x,,size])=>[x*.15,Math.max(7,size*.24)]):[[-11,9],[1,13],[12,8]];
  if(!rigs.length) {
    c.fillStyle='#d06342';
    c.fillRect(-11,-4,17,8);
  }
  for(const [x,r] of rigs) {
    c.beginPath();
    c.moveTo(x-4,-r);
    c.quadraticCurveTo(x+1,-r*.93,x+4,-r);
    c.quadraticCurveTo(x+11,0,x+4,r);
    c.lineTo(x-4,r);
    c.quadraticCurveTo(x+1,0,x-4,-r);
    c.fillStyle=hit?'#ffffff':cloth;
    c.fill();
    c.strokeStyle='#261522';c.lineWidth=1;c.stroke();
    c.beginPath();
    c.moveTo(x-2,-r);
    c.quadraticCurveTo(x+4,0,x-2,r);
    c.strokeStyle=hem;c.lineWidth=1.49;c.stroke();
    c.fillStyle='#421827';
    c.beginPath();c.arc(x,0,1.5,0,TAU);c.fill();
  }
  c.restore();
}

function fire(c,p,enemy,age) {
  if(age<0 || age>1.15) return;
  const path=shotPath(p,enemy);
  const {origin,target,travel,iron,hit}=path;
  const u=age/travel;
  const strike=enemy && charged(p);
  if(strike && u<1) {
    strikeFront(strike,path,u,(a,b,tint,r)=>{
      c.strokeStyle='#'+tint.toString(16).padStart(6,'0');
      c.lineWidth=2.5*r;
      c.beginPath();c.moveTo(b.x,b.z);c.lineTo(a.x,a.z);c.stroke();
      c.fillStyle='#fff9dc';
      c.beginPath();c.arc(a.x,a.z,r+1.3,0,TAU);c.fill();
    });
    return;
  }
  c.strokeStyle=enemy?'#ff6546':iron?'#77ffdb':'#ffdf84';
  c.fillStyle='#fff5cd';
  c.lineWidth=2;
  if(u<1) {
    const tail=Math.max(0,u-.23);
    const x=lerp(origin.x,target.x,u),z=lerp(origin.z,target.z,u);
    c.beginPath();
    c.moveTo(lerp(origin.x,target.x,tail),lerp(origin.z,target.z,tail));
    c.lineTo(x,z);c.stroke();
    c.beginPath();c.arc(x,z,3.2,0,TAU);c.fill();
  } else {
    const f=(age-travel)*1.3;
    c.globalAlpha=1-f;
    for(let i=0;i<12;i++) {
      const a=step(target,i*TAU/12,5+f*28);
      const b=step(target,i*TAU/12,12+f*30+i%4);
      c.beginPath();
      c.moveTo(a.x,a.z);c.lineTo(b.x,b.z);c.stroke();
    }
    if(!hit) c.strokeStyle='#b9f2ff';
    c.beginPath();c.arc(target.x,target.z,3+22*f,0,TAU);c.stroke();
    c.globalAlpha=1;
  }
}

export function chart(canvas,{paintCourse=drawInk,bounds=framing,design,waterTint}={}) {
  const c=canvas.getContext('2d');
  let plans;
  let w,h,scale,x,y,state,background,yaw,cos,sin;
  const project=(p,rise=0)=>({
    x:x+(p.x*cos+p.z*sin)*scale,
    y:y+(p.z*cos-p.x*sin-rise*.83)*scale,
  });
  const unproject=(px,py)=>({
    x:((px-x)*cos-(py-y)*sin)/scale,
    z:((py-y)*cos+(px-x)*sin)/scale,
  });
  function draw({p,t,beat,phase,exchange=p}) {
    if(canvas.clientWidth!==w || canvas.clientHeight!==h || p.state!==state) {
      w=canvas.clientWidth;h=canvas.clientHeight;
      const dpr=Math.min(2,devicePixelRatio);
      canvas.width=w*dpr;canvas.height=h*dpr;
      c.setTransform(dpr,0,0,dpr,0,0);
      const box=bounds(p);
      const top=clamp(h*.16,44,86),bottom=clamp(h*.2,53,w<600?108:80);
      scale=Math.max(.1,Math.min(w/(box.width-15),(h-top-bottom)/(box.depth-15)));
      yaw=box.yaw??0;
      cos=Math.cos(yaw);sin=Math.sin(yaw);
      x=w/2-(box.x*cos+box.z*sin)*scale;
      y=top+(h-top-bottom)/2-(box.z*cos-box.x*sin)*scale;
      state=p.state;
      background=document.createElement('canvas');
      background.width=canvas.width;background.height=canvas.height;
      const bg=background.getContext('2d');
      bg.scale(dpr,dpr);
      parchment(bg,w,h);
      plans=[design?.(state,false),design?.(state,true)];
      const tint=waterTint?.(state);
      if(tint) {
        bg.fillStyle=tint+'22';
        bg.fillRect(0,0,w,h);
      }
    }
    c.drawImage(background,0,0,w,h);
    c.save();
    c.translate(x,y);
    c.scale(scale,scale);
    c.rotate(-yaw);
    if(phase!=='over') paintCourse(c,p,!!beat);
    for(const foe of [false,true]) {
      if(phase==='over' && ((foe?p.next.foe:p.next.hp)===0 || foe && p.next.outcome==='dived')) continue;
      const {hit,sink}=roll(exchange,beat,foe);
      ship(c,(foe?p.enemy:p.sail)(t),foe,sink,hit,plans[Number(foe)]);
    }
    if(beat) {
      if(exchange.order.weapon==='board') {
        if(beat.impact<.26) {
          const {start,end,at,h}=crossing(p,beat);
          const tone=p.boarding.cmd.suppress?'#77ffdb':'#ffdf84';
          c.strokeStyle=tone;c.lineWidth=1.7;
          c.beginPath();c.moveTo(start.x,start.z);c.lineTo(end.x,end.z);c.stroke();
          c.save();c.translate(at.x,at.z);c.rotate(h);
          c.fillStyle='#341716';c.beginPath();
          c.moveTo(-7,-3);c.lineTo(4,-3);c.lineTo(10,0);c.lineTo(4,3);c.lineTo(-7,3);
          c.closePath();c.fill();c.stroke();
          c.fillStyle=tone;c.fillRect(-2,-2,4,4);c.restore();
        }
      } else if(exchange.order.weapon!=='brace') fire(c,exchange,false,beat.shot);
      if(!p.sunk) fire(c,exchange,true,beat.salvo);
    }
    c.restore();
  }
  return {draw,project,unproject,flat:true};
}
