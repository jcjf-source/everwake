import { brass, ember } from './seaSculpture.js';
import { BANNERS } from '../data/banners.js';
import { rope } from './shipHulls.js';

const {sin,cos,PI}=Math;
const banner=i=>Number.parseInt(BANNERS[i].colour.slice(1),16);
const salt=0xfce9ac;

// Heraldry follows the curve of the cloth. Leave enough open canvas
// around the mark that the same device can be read at sea.
function crest(part,at,p) {
  const thread=p.silks&&p.canvas<0xa09080?salt:p.hem;
  const point=(x,y)=>{const a=at(.5+x*.3,.49+y*.34);a[2]+=1.9;return a;};
  const stroke=(path,colour=thread,w=1.65)=>part.tube(path.map(([x,y])=>[...point(x,y),w]),colour,5,1);
  const gem=(x,y,w,h,colour=thread)=>part.sheet([point(x-w,y),point(x,y-h),point(x+w,y),point(x,y+h)],colour);
  const ring=(r,colour=thread)=>stroke(Array.from({length:17},(_,i)=>[r*cos(i*PI/8),r*sin(i*PI/8)]),colour,1.13);
  switch (p.device) {
    case 'kite':
      gem(0,0,.25,.85);gem(0,0,.79,.24);gem(0,0,.16,.15,salt);break;
    case 'moon':
      for(let i=0;i<12;i++) {
        const curve=(n,inner)=>{
          const a=n*PI/12-.41;
          const r=.71-inner*.32*sin(n*PI/12);
          return point(r*cos(a),r*sin(a)-.08);
        };
        part.sheet([curve(i,0),curve(i+1,0),curve(i+1,1),curve(i,1)],thread);
      }
      gem(.04,-.15,.19,.34,p.id==='ghost'?ember(p.lantern):p.paint);break;
    case 'bolt':
      stroke([[.26,-.81],[-.35,0],[.29,.02],[-.31,.87]],thread,3.3);break;
    case 'cross':
      gem(0,0,.19,.96);gem(0,-.2,.93,.21);ring(.53);gem(0,-.2,.17,.16,p.paint);break;
    case 'eye':
      stroke([[-.86,.14],[0,-.45],[.86,.14],[.05,.39],[-.86,.14]],thread,2.45);
      gem(0,-.03,.22,.55,ember(0xff8f3c,.7));stroke([[-.5,.77],[.55,-.73]],thread,1.25);break;
    case 'fork':
      stroke([[-.6,-.54],[-.52,.32],[0,.58],[.57,.3],[.67,-.53]]);stroke([[0,-.75],[0,.79]]);break;
    case 'crown':
      stroke([[-.79,-.51],[-.56,.33],[0,-.83],[.56,.33],[.79,-.51]]);stroke([[-.51,.58],[.51,.58]]);break;
    default:
      ring(.63);gem(0,0,.25,.92);gem(0,0,.93,.26);gem(0,0,.15,.16,ember(p.lantern));
  }
}

function cloth(g,p,[x,top,span,type],high,low,emblem) {
  const yard=g.part();
  const h=high-low;
  const canvas=g.part({flex:(px,y,z)=>{
    const f=Math.min(1,Math.max(0,(high-y)/h));
    return [sin(f*PI)*1.85,f*1.4,z*.038*f,f*3-px*.04];
  }});
  const square=type==='square', fan=type==='wing'||type==='fan';
  const cut=p.torn&&(type!=='lateen'||p.id==='corsair');
  const warp=type==='lateen'?.26:type==='gaff'?.28:fan?.41:.62;
  // Bow of the sail is greatest between the yard and the clew.
  function at(u,v) {
    const a=u*2-1;
    const droop=sin(u*PI);
    const curve=sin(PI*v)*(1-.3*a*a);
    let width=span*a, y=high-h*v, dx=0;
    if(square) {
      width*=.92+v*.08;
      y-=droop*(3-v*8);
    } else if(type==='lateen') {
      width=span*(-1.19+2.22*u*(1-.57*v));
      y-=h*(.79*(1-u)*(1-v))-.09*h*u*v;
      dx=span*v*1.29;
    } else if (fan) {
      const s=type==='wing'?(x<0?-1:1):1;
      width*=1.17-v*.32;
      dx=s*span*(1-v)*.34;
      y-=h*(1-s*a)*.19*(1-v);
    } else {
      y-=h*.29*u*(1-v);
      width*=.82+.11*v;
    }
    if(cut && v===1) y+=h*((.08+.05*sin(83*u+x))*(1+sin(42*u+top)));
    const sag=curve*(square?14:9);
    return [x+width*Math.sqrt(1-warp*warp)+dx+sag*.87+2,y,
      4-width*warp+sag*.74+droop*1.5+v*1.8];
  }
  const tone=(rgb)=>({rgb,rough:.92,metal:.01});
  const rows=g.fine?[0,.063,.22,.41,.61,.8,.92,1]:[0,.14,.54,.87,1];
  const cols=g.fine?12:5;
  for(let j=0;j<rows.length-1;j++) for(let i=0;i<cols;i++) {
    const a=i/cols,b=(i+1)/cols, v=rows[j],w=rows[j+1];
    if (cut&&g.fine&&((i*37+j*11+x+top)%51===2||w===1&&i%6===1)) continue;
    const hem=!v||w===1||(fan&&j%3===1);
    let rgb=hem?p.hem:p.canvas;
    if (p.id==='raider' && i%4<2 && !hem) rgb=0x472436;
    if (p.id==='ironclad') rgb=0x77291c;
    canvas.sheet([at(a,v),at(a,w),at(b,w),at(b,v)],tone(rgb));
    if(g.fine && j>0 && i && !(i%2)) {
      const from=at(a,v),to=at(a,w);
      from[2]+=.33;to[2]+=.33;
      canvas.beam(from,to,.23,0xa68667,.23,4);
    }
  }
  const a=at(-.045,0),b=at(1.045,0);
  yard.beam(a,b,1.6,p.wood);
  yard.beam([x,high+8,0],a,.49,rope);
  yard.beam([x,high+8,0],b,.49,rope);
  if(!g.fine) return;
  if(fan||type==='gaff') yard.beam(at(0,1),at(1,1),1,p.trim);
  if (p.silks) for(const u of [.07,.93]) {
    canvas.tube(rows.map(v=>[...at(u,v),.93]),brass(p.trim),6,1);
  }
  if(emblem) crest(canvas,at,p);
}

function flag(g,p,x,top,size,colour) {
  const cloth=g.part({flex:(px,y,z)=>[0,(x-px)*.071,(x-px)*.15,px*.14]});
  function at(u,v) {
    const loose=Math.sin(u*PI*2.3);
    const fork=1-.21*(1-Math.abs(v*2-1));
    return [x-size*u*fork,top+loose*3.4-size*.24*v-size*.13*u*u,loose*4*u];
  }
  const n=g.fine?8:3;
  for(let i=0;i<n;i++) for(let j=0;j<2;j++) {
    const a=i/n,b=(i+1)/n,v=j/2,w=(j+1)/2;
    cloth.sheet([at(a,v),at(b,v),at(b,w),at(a,w)],colour);
  }
}

function jib(g,p,[x,y]) {
  const tip=[145,p.deck+p.bow+20,0];
  const stay=g.part();
  const sail=g.part({flex:(px,y,z)=>[0,z*.1,z*.14,px*.09]});
  stay.beam([x,y-9,0],tip,.83,rope);
  const cloth={rgb:p.jib===2?p.hem:p.canvas,rough:.92};
  const forward=x+p.rig.at(-1)[2]*(p.rig.length>1?.56:1.08);
  const foot=[forward,p.deck+16,-7];
  const peak=[forward,y-12-(forward-x)/(145-x)*(y-9-tip[1]),-4];
  const mid=[forward+(143-forward)*.26,p.deck+(peak[1]-p.deck)*.41,6];
  sail.sheet([peak,foot,mid],cloth);
  sail.sheet([peak,mid,tip],cloth);
  sail.sheet([mid,foot,tip],{rgb:p.hem,rough:.92});
  if(g.fine) sail.beam(foot,tip,.95,p.trim);
}

export function rig(g,p,at) {
  const yard=g.part();
  const tallest=Math.max(...p.rig.map(m=>m[1]));
  for(const mast of p.rig) {
    const [x,top,span,type]=mast;
    const main=top===tallest;
    const step=at(x/p.length);
    const base=step[1];
    const gilded=brass(p.trim);
    yard.beam([x,base-4,0],[x,top,0],main?3.3:2.3,p.wood,1.3,8);
    if(type!=='tower') {
      for(const s of [-1,1]) {
        const foot=at(Math.max(-.96,(x-span*.77)/p.length),1,s);
        yard.beam(foot,[x,top-8,0],.64,rope);
        if (!g.fine) continue;
        const above=[x,top-34,0],toe=at(Math.min(.92,(x+span*.7)/p.length),1,s);
        yard.beam(toe,above,.55,rope);
        const right=at(Math.max(-.94,(x-span*.39)/p.length),1,s);
        yard.beam(right,[x,top-8,0],.73,rope);
        for(let i=1;i<10;i++) {
          const k=i/15;
          const lift=pt=>[pt[0]+k*(x-pt[0]),pt[1]+k*(top-8-pt[1]),pt[2]*(1-k)];
          yard.beam(lift(foot),lift(right),.39,rope,.39,4);
        }
      }
      const high=top-(main?24:17),low=base+(p.id==='ghost'?12:16);
      if(type==='square') {
        const mid=high-(high-low)*.38;
        cloth(g,p,[x,top,span*.83,type],high,mid+2,false);
        cloth(g,p,mast,mid,low,main);
      } else cloth(g,p,mast,high,low,main||p.id==='queen');
      if(main && g.fine) yard.tube([[x,top-22,0,3],[x,top-14,0,7],[x,top-12,0,7]],gilded,10,1);
    }
    const streamer=p.id==='admiral'?67:main?51:35;
    if(main||p.hostile||p.silks) flag(g,p,x,top-2,streamer,main&&p.banner!=null?banner(p.banner):p.hem);
    yard.oval([x,top+1,0],[2.3,4,2.3],ember(p.lantern),0,7);
  }
  if (p.jib) jib(g,p,p.rig.at(-1));
}
