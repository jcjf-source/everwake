/** Six working silhouettes. The broken stair at the bottom of each tower
 * is common to all the companies. Everything above it belongs to its sea. */
import { sculpture, brass, ember } from './seaSculpture.js';
import { LIVERIES } from './shoreRegalia.js';

const {sin,cos,PI}=Math;
const black=0x110e1d,wall=0x433844,slate=0x584951,reed=0x957465;
const steps=[-1,1];
const band=(p,y,r,h,paint,top=r)=>p.beam([0,y,0],[0,y+h,0],r,paint,top,16);
const taper=(p,x,y,z,h,r,paint)=>p.spike([x,y,z],[x,y+h,z],r,paint);

function spire(g,p,{dark,mid,metal,lit}) {
  // Three arches around a colossal tolling bell.
  band(p,54,54,18,wall,43);
  band(p,72,48,14,metal);
  for(let i=0;i<6;i++) {
    const yaw=i*PI/3;
    const q=g.part({yaw,scale:.01});
    q.beam([0,74,39],[0,172,36],8,reed,5);
    q.beam([0,140,36],[19,173,32],5,slate);
    taper(q,0,180,39,34,6,metal);
  }
  band(p,86,27,7,metal);
  band(p,93,25,48,brass(mid),12);
  band(p,132,14,37,metal,5);
  p.oval([0,84,0],[11,11,11],lit,0,10);
  band(p,165,49,14,mid);
  band(p,179,53,56,dark,18);
  band(p,224,25,6,metal);
  band(p,230,14,36,lit,3);
  taper(p,0,263,0,33,7,metal);
}

function wreck(g,p,{dark,mid,metal,lit}) {
  // Two ship halves lashed vertically together at the keel.
  for(const a of steps) {
    const b=g.part({scale:.01,mirror:a});
    for(let i=0;i<5;i++) {
      const z=(i-2)*15;
      b.tube([[14,51,z,11],[44,98,z,9],[52,137,z,7],[43,218-i*13,z,2]],i%2?mid:dark,8,1);
    }
    for(const y of [91,111,131]) b.box([45,y,0],[8,11,84],y===111?metal:reed);
    b.beam([15,79,-29],[46,201,19],6,wall,4);
    b.sheet([[43,149,0],[68,157,0],[61,105,0],[38,118,0]],mid);
    b.box([43,161,0],[15,24,15],lit);
  }
  p.beam([0,46,-14],[3,286,-8],11,reed,4);
  for(const [i,y] of [160,205,247].entries()) {
    p.beam([-92+i*22,y,-3],[92-i*22,y,6],6,metal,4);
    if(i) for(const a of steps) {
      const x=a*(89-i*22);
      p.beam([x,y,0],[a*43,123,19],1.9,dark);
      p.sheet([[a*7,y,1],[x,y,4],[x*.9,y-35,14],[x*.57,y-18,12],[x*.39,y-40,13],[a*7,y-31,12]],i===1?mid:0xc37749);
    }
  }
  p.sheet([[2,284,0],[-66,265,5],[0,260,2]],lit);
}

function ice(g,p,{dark,mid,metal,lit}) {
  // The choir's pipes form a giant, splintered organ.
  for(let i=0;i<11;i++) {
    const a=i*2*PI/11;
    const x=39*cos(a),z=39*sin(a);
    const h=156+54*sin(i*1.72);
    const m=i%3?mid:metal;
    p.beam([x*.77,48,z*.77],[x,h,z],16,m,10,9);
    p.beam([x,h-19,z],[x,h-11,z],11,lit,11);
    p.spike([x,h,z],[x*1.67,h+33,z*1.54],15,m);
    p.spike([x,52,z],[x*1.83,45+i%3*21,z*1.7],14,m);
  }
  band(p,54,23,155,dark,17);
  p.tube([[0,160,0,12],[0,231,0,30],[0,304,0,1]],lit,12,1);
  for(const a of steps) p.spike([0,175,0],[a*46,271,0],18,metal);
}

function furnace(g,p,{dark,mid,metal,lit}) {
  band(p,50,55,104,mid,39);
  for(let i=0;i<8;i++) {
    const q=g.part({scale:.01,yaw:i*PI/4});
    q.beam([0,44,58],[0,150,39],6,dark);
    q.box([0,91,50],[9,44,6],lit);
    q.box([0,127,47],[9,11,7],lit);
    const y=i%3?153:214;
    q.beam([0,139,33],[0,y,30],12,brass(dark),10);
    q.beam([0,y,30],[0,y+7,30],14,metal);
    q.spike([0,y+7,30],[9,y+41,34],10,lit);
  }
  for(const y of [56,133,144]) band(p,y,y<60?59:48,9,metal);
  band(p,141,26,90,wall,21);
  band(p,226,26,15,mid);
  band(p,241,23,10,metal);
  for(const i of [-1,0,1]) p.spike([i*13,248,0],[i*18+7,i?279:301,7],13,lit);
}

function roots(g,p,{dark,mid,metal,lit}) {
  band(p,40,41,105,wall,19);
  for(let i=0;i<7;i++) {
    const q=g.part({scale:.01,yaw:i*2*PI/7});
    const m=i%2?dark:mid;
    q.tube([[0,5,82,11],[-21,41,53,15],[0,78,44,11],[21,153,21,9],[0,187,47,7],[-21,201,51,1]],m,11,1);
    q.spike([0,77,44],[0,141,80],12,m);
    q.oval([21,158,27],[7,15,10],lit,.1,8);
    q.tube([[0,142,17,10,18],[0,210,39,16,25],[0,256+23*sin(i*4),22,1]],i%3?mid:metal,10,1);
  }
  p.oval([0,215,0],[32,62,32],lit,0,12);
  for(const a of steps) p.spike([a*23,180,0],[a*47,296,0],13,dark);
}

function abbey(g,p,{dark,mid,metal,lit}) {
  // A nave on stilts. A blind eye burns in the rose window.
  p.box([0,105,0],[75,116,64],dark);
  p.box([0,170,0],[86,19,76],mid);
  for(const a of steps) for(const b of steps) {
    const x=a*43,z=b*35;
    p.beam([x,46,z],[x,186,z],14,slate,9,8);
    p.beam([x,88,z],[x*1.44,15,z*1.32],7,wall,12);
    p.beam([x,186,z],[x,198,z],14,metal,14,8);
    taper(p,x,198,z,b>0?61:44,14,mid);
    for(const i of [0,1,2]) p.spike([x*.64,100+i*15,z],[x*1.43,104+i*16,z],4,metal);
  }
  for(const a of steps) {
    for(const x of [-18,0,18]) p.box([x,93,32*a],[7,55,4],lit);
    p.beam([0,143,30*a],[0,143,35*a],23,metal,23,23);
    p.beam([0,143,37*a],[0,143,40*a],17,lit,17,23);
    p.box([0,143,42*a],[6,25,4],black);
  }
  band(p,163,38,28,mid,28);
  band(p,191,24,44,wall,21);
  band(p,221,25,9,lit);
  taper(p,0,231,0,81,24,dark);
  p.beam([0,269,0],[0,325,0],4,metal);
  p.box([0,309,0],[30,5,5],metal);
}

const tower=[spire,wreck,ice,furnace,roots,abbey];

export function shoreTower(sea,secure=false) {
  const g=sculpture(false),p=g.part({scale:.01});
  const [dark,mid,edge,glow]=LIVERIES[sea];
  const metal=brass(edge),lit=ember(secure?0x88ffde:glow);
  band(p,-4,74,23,wall,64);
  band(p,19,68,7,metal,65);
  band(p,26,60,28,slate,49);
  for(const a of steps) {
    p.box([0,33,56*a],[24,30,8],black);
    p.box([0,32,61*a],[13,27,5],lit);
    for(let j=0;j<3;j++) p.box([0,j*6,77*a-j*7*a],[34,9,16],reed);
  }
  tower[sea](g,p,{dark,mid,metal,lit});
  if(secure) {
    p.beam([49,21,28],[65,193,31],4,metal,2);
    p.sheet([[64,189,31],[111,177,32],[92,169,32],[108,155,32],[61,145,31]],lit);
  }
  return g.finish();
}
