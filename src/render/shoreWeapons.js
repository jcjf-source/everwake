/** Hand props in the local space of an upright sailor. Their silhouettes
 * echo the intent they telegraph, from the hooked line to the bell. */
import { brass, ember } from './seaSculpture.js';
const {cos,sin,PI}=Math;
const gold=brass(0xe69a53),chain=brass(0x696673),steel=brass(0x99a1ab);
const bone=0xffdaaa,black=0x170e1a,wood=0x6e3932;
const sides=[-1,1];

export function ring(p,x,y,z,r,size,ink,steps=22) {
  const path=[];
  for(let i=0;i<=steps;i++) {
    const angle=i/steps*PI*2;
    path.push([x,y+r*cos(angle),z+r*sin(angle),size]);
  }
  p.tube(path,ink,6,1);
}

function blade(p,x,y,z,d,shine) {
  const start=[x+2,y,z], tip=[x+9,y+d*48,z];
  p.beam([x-4,y-d*18,z],start,1.6,wood);
  p.beam([x-7,y+d*2,z],[x+10,y-d*2,z],1.5,gold);
  p.tube([[...start,4,1.6],[x+4,y+d*9,z,5,1.8],[x+7,y+d*39,z,3,1.2],[...tip,0]],steel,5,1);
  p.beam([x+1,y+d*3,z+2],[x+7,y+d*37,z+1.6],.66,shine,.25);
  p.oval([x+2,y,z],[2,3,3],gold);
}
function hook(p,x,y,z,light) {
  p.tube([[x,y,z,2.1],[x+15,y-4,z,2.2],[x+24,y+3,z,2.7],[x+21,y+13,z,1.9],[x+14,y+14,z,0]],steel);
  p.oval([x+8,y,z],[2,3,3],light);
  for(let i=0;i<10;i++) {
    const r=i/9;
    const v=12*r;
    p.oval([x-9+v,y-38*r+4*sin(r*PI),z+sin(r*PI)*6],[i%2?1.2:2,3.2,i%2?2:1.2],i%2?gold:chain,.15,7);
  }
}
function bell(p,x,y,z,light) {
  p.tube([[x,y-22,z,13],[x,y-18,z,10],[x,y-5,z,8],[x,y-1,z,5],[x,y,z,2]],brass(0xc68045),12,1);
  p.beam([x,y-22,z],[x,y-20,z],13.5,gold,13,12);
  p.beam([x,y-18,z],[x,y-17,z],11,light,11,12);
  p.oval([x,y-23,z],[4,6,4],gold);
  p.box([x,y-12,z+9],[2,7,1],black);
  p.box([x,y-11,z+9],[8,1.6,1],black);
}
function hammer(p,x,y,z,fire,hot) {
  p.beam([x-12,y-40,z],[x+10,y+39,z],1.8,wood,2.6);
  p.beam([x+5,y+19,z],[x+10,y+39,z],2.8,chain,3);
  p.box([x+10,y+35,z],[32,13,13],hot?0x422333:chain);
  p.box([x+9,y+35,z],[7,15,16],gold);
  for(const a of sides) {
    p.box([x+10+a*15,y+35,z],[5,17,18],hot?brass(0xbc4830):steel);
    p.box([x+10+a*11,y+35,z],[2,14,14],fire);
  }
  p.oval([x+9,y+35,z+7],[3,3,3],fire);
}
function staff(p,x,y,z,sea,light) {
  p.beam([x-4,4,z],[x+5,y+44,z],2,wood,1.4);
  p.beam([x-4,5,z],[x-3,15,z],2.4,gold,2);
  p.beam([x+3,y+25,z],[x+5,y+35,z],2,chain,5);
  const gem=[x+5,y+43,z];
  if(sea===2) {
    for(const i of [-1,0,1]) p.spike([x+4,y+35,z],[x+5+i*13,y+57-10*Math.abs(i),z],4,i===0?light:0x7bc9d9);
  } else if (sea===4) {
    for(const i of sides) p.tube([[x,y+24,z,4],[x+5+9*i,y+39,z,2],[x+4+4*i,y+52,z,1],[x+12*i,y+56,z,0]],0x80814c);
    p.oval(gem,[6,7,6],light);
  } else {
    p.box(gem,[9,13,9],light);
    for(const i of sides) {
      p.box([x+5,y+43+i*7,z],[12,2,12],gold);
      for(const j of sides) p.beam([x+5+i*5,y+36,z+j*5],[x+5+i*5,y+50,z+j*5],.8,black);
    }
    p.spike([x+5,y+50,z],[x+5,y+57,z],8,chain);
  }
}

export function armament(p,hand,kind,sea,light) {
  const [x,y,z]=hand;
  switch(kind) {
    case 'bellGuard': case 'provost': case 'slagKnight':
      hammer(p,x,y,z,light,sea===3); break;
    case 'sexton':
      p.beam([x-10,y-15,z],[x+20,y+28,z],2.7,wood);
      bell(p,x+20,y+26,z,light); break;
    case 'saltHook': case 'gibbet': case 'gardenHand': hook(p,x,y,z,light); break;
    case 'oarBreaker': case 'shipBreaker':
      p.beam([x-9,y-35,z],[x+14,y+48,z],2,wood);
      p.tube([[x+5,y+13,z,3],[x+8,y+23,z,6,2],[x+16,y+47,z,8,2],[x+18,y+54,z,6,2]],0xaf643d,6,1);
      for(const i of [0,1,2]) p.beam([x+6+i*3,y+23+i*9,z+2],[x+15+i*3,y+20+i*9,z+2],1,i===1?light:gold);
      if(kind==='shipBreaker') for(const i of sides) {
        p.tube([[x+12,y+38,z,7],[x+23*i,y+31,z,4],[x+28*i,y+45,z,0]],chain);
      }
      break;
    case 'ashTender':
      p.oval([x+6,y+7,z],[8,8,8],light);
      for(let i=-2;i<=2;i++) p.spike([x+6+i*2,y+7,z],[x+i*5,y+33-Math.abs(i)*7,z+i*2],4,ember(i?0xff5c26:0xffdc75));
      break;
    case 'rimeBride': case 'vineWidow': case 'boneMarine': blade(p,x,y+9,z,1,light); break;
    default: staff(p,x,y,z,sea,light);
  }
}

export function shield(p,[x,y,z],sea,trim,light,large) {
  const r=large?21:15;
  p.beam([x,y,z],[x+5,y,z],r,chain,r,10);
  ring(p,x+5,y,z,r,1.3,trim);
  ring(p,x+6,y,z,r*.76,.7,gold);
  p.oval([x+7,y,z],[6,7,7],trim);
  p.oval([x+12,y,z],[2,3,3],light);
  for(let i=0;i<8;i++) {
    const angle=i*PI/4;
    const a=r*cos(angle),b=r*sin(angle);
    p.oval([x+6,y+a*.82,z+b*.82],[1.1,1.1,1.1],bone,0,6);
    if(sea===5 || sea===1) p.spike([x+5,y+a*.94,z+b*.94],[x+8,y+a*1.38,z+b*1.38],2.4,bone);
  }
}
