import { brass, ember } from './seaSculpture.js';
import { BANNERS } from '../data/banners.js';
import { hoop, rope, steel } from './shipHulls.js';

const {PI,sin,cos}=Math;
const sides=[-1,1];

function wheel(g,p,x,y,radius,mark) {
  const gilt=brass(p.trim);
  const n=g.fine?14:9;
  const wheel=g.part({spin:[x,y,p.iron?-.78:-.48]});
  for(const s of sides) {
    const z=s*(p.beam+8);
    hoop(wheel,[x,y,z],radius,p.wood,4,0,2*PI,24);
    hoop(wheel,[x,y,z+3*s],radius,gilt,1.65,0,2*PI,24);
    hoop(wheel,[x,y,z+2*s],radius*.71,gilt,2);
    for(let i=0;i<n;i++) {
      const a=2*PI*i/n;
      const at=(u,d)=>[x+radius*u*cos(a),y+radius*u*sin(a),z+d*s];
      wheel.beam(at(.13,0),at(1.15,0),2.1,p.wood,2.5);
      wheel.beam(at(1.12,-7),at(1.12,7),2.5,p.paint);
      if(g.fine) wheel.oval(at(.98,4),[1.5,1.5,2],gilt,0,6);
    }
    wheel.beam([x,y,0],[x,y,z+7*s],8,gilt,8.5,9);
    wheel.oval([x,y,z+8*s],[5,5,2],ember(p.lantern));
    if(s===1) mark([x,y,z+9],19);
  }
}

function palace(g,p,mark) {
  const part=g.part(),gold=brass(p.trim);
  for(const [x,y,w,colour] of [[-52,57,94,p.paint],[-66,82,65,p.wood],[-57,106,42,p.paint],
    [24,47,45,p.wood],[20,71,41,p.paint],[18,93,27,p.wood]]) {
    const depth=w*.28+12;
    part.box([x,y,0],[w,23,depth*1.7],colour);
    part.box([x,y+9,0],[w+4,4,depth*1.8],gold);
    for(const s of sides) {
      const z=depth*.87*s;
      const count=Math.floor(w/10);
      for(let i=0;i<count;i++) part.box([x-w*.5+(i+.5)*w/count,y+1,z],[5,10,2],ember(p.lantern,.8));
      part.panel([[x-w*.65,y+13,z*1.18],[x+w*.65,y+13,z*1.18],[x+w*.39,y+23,0],[x-w*.39,y+23,0]],p.wood);
      part.tube([[x-w*.63,y+18,z*1.22,0],[x-w*.48,y+12,z*1.18,2],
        [x+w*.48,y+12,z*1.18,2],[x+w*.63,y+18,z*1.22,0]],gold,7);
    }
  }
  // The crown over the wheelhouse has three masts for its points.
  for(let j=-1;j<=1;j++) {
    const x=-57+j*17,y=151-7*Math.abs(j);
    part.spike([x,119,0],[x+j*6,y,1],7,gold);
    part.oval([x+j*6,y,1],[3,5,3],ember(p.lantern));
  }
  wheel(g,p,-26,29,31,mark);
}

function furnace(g,p,mark) {
  const foundry=g.part(), iron=brass(0x494456);
  foundry.box([-28,60,0],[115,41,54],brass(0x292431));
  foundry.box([-12,84,0],[56,18,31],iron);
  foundry.box([-30,81,0],[126,5,57],p.paint);
  for(const s of sides) {
    for(let i=0;i<9;i++) foundry.box([-78+12*i,63,28*s],[5,24,3],ember(p.lantern));
    for(let i=0;i<6;i++) foundry.box([-31+8*i,87,16*s],[5,6,2],ember(0xffbf54));
  }
  for(const [x,top,r] of [[-66,128,11],[-31,153,14],[1,125,11]]) {
    foundry.tube([[x,78,0,r+4],[x,96,0,r],[x-6,top-7,0,r],[x-6,top,0,r+3]],iron,11,1);
    for(const y of [top-11,top-19]) foundry.beam([x-5,y,0],[x-5,y+4,0],r+1,p.paint,r+1,12);
    foundry.beam([x-6,top,0],[x-6,top+2,0],r,ember(p.lantern),r,10);
    mark([x-6,top+2,0],29);
  }
  for(const s of sides) {
    foundry.beam([68,50,17*s],[126,82,17*s],12,iron,7.8,12);
    foundry.beam([116,77,17*s],[126,82,17*s],10,brass(p.trim),10,10);
    foundry.beam([126,82,17*s],[127,82.5,17*s],7,ember(p.lantern),7,9);
  }
  wheel(g,p,-56,25,26,mark);
}

function orrery(g,p,mark) {
  const sun=g.part(),gold=brass(p.trim),blue=brass(0x277977);
  const centre=104;
  for (const s of sides) {
    const x=55*s;
    sun.tube([[x,36,0,14],[x,63,0,11],[x,119,0,7],[x,146,0,0]],blue,7);
    sun.tube([[x*1.1,44,9,5],[x*.92,80,8,3],[x,142,0,0]],gold,7);
    for(const step of [-1,1]) {
      sun.tube([[83*s,22,27*step,8],[120*s,39,32*step,8],[134*s,73,39*step,0]],gold,7);
      sun.tube([[34*s,49,24*step,4],[65*s,69,21*step,4],[97*s,83,13*step,0]],blue,7);
    }
  }
  hoop(sun,[0,centre,9],54,gold,3.7,0,PI*2,32);
  hoop(sun,[0,centre,11],37,blue,5,0,PI*2,24);
  const ring=g.part({spin:[0,centre,.083]});
  const rays=g.fine?24:12;
  for(let i=0;i<rays;i++) {
    const a=2*PI*i/rays;
    const at=(r,z)=>[cos(a)*r,centre+sin(a)*r,z];
    ring.spike(at(40,14),at(i%3===0?64:55,14),i%3===0?6:3,gold);
    ring.oval(at(37,15),[2,2,2],ember(0xffce78),0,6);
    if(i%3===0) ring.beam(at(17,16),at(32,13),1.12,gold);
  }
  sun.oval([0,centre,14],[21,21,10],ember(0xff7b09),0,22);
  sun.oval([0,centre,20],[17,17,8],0x221731,0,20);
  sun.oval([0,centre,27],[5,12,3],ember(0xffc567));
  mark([0,centre,29],38);
  for(let i=-3;i<=3;i++) {
    const x=i*11;
    sun.tube([[x,38,29,5],[x,58-2*Math.abs(i),24,3],[x,81-4*Math.abs(i),23,0]],i%2?gold:blue,6);
  }
}

function lantern(body,p,mark,x,y,z,r) {
  const c=brass(p.trim);
  body.oval([x,y,z],[r,r*1.47,r],ember(p.lantern),0,9);
  body.beam([x,y-r*1.36,z],[x,y-r*1.11,z],r*.82,c);
  body.beam([x,y+r,z],[x,y+r*1.73,z],r*1.37,c,r*.38);
  mark([x,y,z],r*5.2);
}

function carving(g,p,at) {
  const [x,y]=at(1);
  const prow=g.part({at:[x+6,y+6,0],scale:.82});
  const shade=Number.parseInt(BANNERS[p.prow].colour.slice(1),16);
  const gilt=brass(p.trim);
  if(p.prow===4) {
    prow.tube([[-9,-15,0,5],[6,-6,0,4],[0,6,0,4],[4,16,0,4],[16,12,0,0]],shade,9,3);
  } else if(p.prow===1||p.prow===3) {
    prow.oval([2,0,0],[12,9,8],shade);
    prow.spike([7,4,0],[18,0,0],6,shade);
    for (const s of sides) {
      if(p.prow===1) hoop(prow,[-2,2,7*s],7,gilt,2.4,-PI*.3,PI*1.39);
      else prow.spike([0,6,4*s],[-10,18,7*s],4,gilt);
    }
  } else {
    prow.tube([[-9,-13,0,6],[6,5,0,5],[22,6,0,0]],shade);
    for(const s of sides) prow.spike([1,2,0],[p.prow===5?3:-16,19,17*s],6,shade,4);
  }
  for(const s of sides) {
    prow.oval([7,p.prow===4?15:5,s*5],[2,2,2],ember(0xffcf6a),0,7);
    for(let i=0;i<p.carving;i++) prow.oval([-6-i*3,-9-i*5,6*s],[2,2,2],gilt,0,6);
  }
}

export function dressHull(g,p,at,top,mark) {
  const body=g.part(), gold=brass(p.trim);
  if(p.id==='queen') palace(g,p,mark);
  if(p.id==='ironclad') furnace(g,p,mark);
  if(p.id===6) orrery(g,p,mark);
  const [x,y]=at(.88);
  body.beam([x,y-3,0],[149,p.deck+p.bow+21,0],3.5,p.wood,1.3,8);
  if(p.prow!==null) carving(g,p,at);
  if(p.id==='raider'||p.id==='corsair') {
    for(const s of sides) {
      const hook=[124,p.deck+3,9*s];
      hoop(body,hook,16,gold,3.5,-PI*.89,.4);
      body.spike([139,p.deck+8,9*s],[123,p.deck+22,7*s],4,gold);
      body.beam([81,y,12*s],[110,p.deck,9*s],4,steel);
    }
  }
  if(p.id===2) for(const s of sides) for(let i=0;i<7;i++) {
    const [x,y,z]=at(-.55+i*.085,1,s);
    body.tube([[x-6,y-10,z,3],[x,y+6,z+4*s,2],[x+5,y+19,z-s*2,0]],0xe2cd9b,6,2);
  }
  const front=p.id==='ghost'||p.bright;
  if(front||g.fine) {
    const high=p.deck+p.bow+23;
    if(front) {
      body.tube([[112,high-14,0,3],[131,high+13,0,2],[146,high+9,0,2],[145,high,0,1]],gold,7);
      lantern(body,p,mark,145,high-11,0,6.35);
    } else lantern(body,p,mark,146,high-3,0,3.25);
  }
  if(p.bright || p.id==='admiral') {
    for (let i=-2;i<=2;i++) for(const s of sides) {
      const [x,y,z]=at(i*.24,1,s);
      lantern(body,p,mark,x,y+6,z,2.5);
    }
    body.beam([-p.length,top-6,0],[-p.length-13,top+36,0],2.7,gold);
    body.beam([-p.length-13,top+32,0],[-p.length-27,top+32,0],2,rope);
    lantern(body,p,mark,-p.length-25,top+19,0,7);
  }
}
