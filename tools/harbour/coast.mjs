/** The habitable parts of the Reach. Each tier is an eroded group of
 * basalt columns. Their silhouettes carry through to the live surf field. */
import {TAU,cos,sin,random,range,pick,plus,scale,mix,arc,tint,vary,M,piece,local,tri,quad,loft,box,beam,rod,line,lump,chip} from '../cairn/clay.mjs';
import {oak,birch,bark,bronze,lamp,cask,crate} from '../cairn/timber.mjs';
import {tuft,bloom} from '../cairn/grove.mjs';
import {wanderer} from '../cairn/keeper.mjs';
import {seat} from '../../src/render/cairn/plan.js';
import {nell} from './nell.mjs';

const cliff=[0x424855,0x494956,0x3c4049,0x3d4548,0x5d5c5f,0x555360];
const grass=[0x596247,0x505941,0x686b48,0x66704d,0x48594a];
const stones=[0x736d66,0x787872,0x999089,0x817c7b,0x696567];
const rim=[0x404849,0x3a3e44,0x646867,0x414b53,0x575c61];
const silver=0x9d978d, iron=0x473c34, rope=0xaf8d60;

function seaStack({rocks:all,id},[x,z,y,w,d]) {
  function ellipse(r,a,h) { return [x+r*w*cos(a),h,z+r*d*sin(a)]; }
  function stairsAt([a,,b]) {
    if(id!=='steps'||y<1) return false;
    return (Math.abs(a-.15)<1.414 && b>(y>2?-2.18:-1.28)) ||
      (Math.abs(Math.abs(a)-3.26)<.986 && b>-.74);
  }
  const n=Math.round((w+d)*8);
  const ledge=Array.from({length:n},(_,i)=>ellipse(range(.94,1.019),TAU*i/n,y));
  for (const p of ledge) if(stairsAt(p)) {
    p[2]=Math.min(p[2],Math.abs(p[0])>1.86?-.4:y>2?-1.624:-.868);
  }
  const foot=ledge.map(([a,,b])=>[a,-.48,b]);
  for (let i=0;i<n;i++) {
    const j=(i+1)%n, a=ledge[i], b=ledge[j], low=foot[i], end=foot[j];
    tri([x,y,z],a,b,vary(0x676452,.057),M.earth);
    quad(a,b,end,low,vary(pick(cliff)));
    if (stairsAt(a))continue;
    if (all.some(([ox,oz,oy,ow,od])=>oy>y && Math.hypot((a[0]-ox)/ow,(a[2]-oz)/od)<.89)) continue;
    const boulder=()=>vary(pick(cliff),.16);
    const height=y+range(-.14,.12), r=range(.275,.572);
    const spin=range(0,TAU);
    const band=Array.from({length:7},(_,k)=>[spin+k*TAU/7,range(.81,1.2)*r]);
    const ring=(h,s,rough=0)=>band.map(([t,l])=>arc([a[0],h,a[2]],s*l,t,range(-rough,rough)));
    loft([ring(-.47,1.1),ring(height-.44,1.01,.13),ring(height-.107,.94,.04),ring(height,.789,.036)],boulder());
    if (random()<.72) {
      lump([a[0],height-.046,a[2]],r,.104,r*.95,vary(pick(grass)),M.grass,8);
    }
    if (random()<.81) {
      const p=ellipse(range(.89,1.002),TAU*i/n,Math.max(y,height)+.004);
      tuft(p,.147,range(.115,.34),vary(pick(grass)),11);
      if (random()<.45) for (let k=0;k<3;k++) {
        const pos=arc(p,range(.014,.177),range(0,TAU));
        bloom(pos,range(.038,.069),pick([0xe7c47a,0xb97445,0xd9d9cd]));
      }
    }
    const q=ellipse(1+range(.08,.8)/Math.min(w,d),TAU*i/n,range(-.04,.072));
    if (random()<.71) lump(q,r*.89,r*range(.54,1.24),r,boulder(),M.rock,6,.28);
    for (let k=0;k<3;k++) {
      const small=range(.051,.165);
      lump(ellipse(range(.82,1.022),TAU*(i+random())/n,y),small,small*.52,small,vary(pick(rim)),M.rock,5);
    }
  }
  // A patchwork of weathered scree rather than an even tabletop.
  for (let i=0;i<w*d*13;i++) {
    const p=ellipse(Math.sqrt(random())*.97,TAU*random(),y-.028);
    if (stairsAt(p))continue;
    const l=range(.09,.41);
    lump(p,l,.065,l*range(.54,1),vary(pick([0x676353,0x666550,...grass]),.084),M.earth,6);
  }
}
function fir(x,y,z,h) {
  const lean=range(.052,.17), colour=pick([0x38534a,0x2d4645,0x304749,0x3b514a]);
  const stem=t=>[x+h*lean*t*t,y+t*h,z+.072*sin(t*8)];
  rod(stem(-.12),stem(1),.049*h,.008,bark,M.y,8);
  const levels=h>2.25?41:28;
  for (let j=0;j<levels;j++) {
    const t=.16+.834*j/levels, origin=stem(t), a=j*2.4+range(-.21,.21);
    const size=(1.22-t)*h*range(.174,.262), droop=t*.73-.439;
    const p=(f,d=0,up=0)=>plus(origin,scale([cos(a)*f-sin(a)*d,droop*f+up,sin(a)*f+cos(a)*d],size));
    const c=tint(vary(colour,.174),.8+.585*t);
    if (j<12) rod(origin,p(.955,0,-.032),.034,.006,bark,M.y,4,false);
    const top=p(.45,0,.2);
    for (const side of [-1,1]) {
      const mid=p(.63,.3*side,-.09);
      tri(origin,mid,top,c,M.needle);
      tri(p(1,0,.134),top,mid,vary(c),M.needle);
      for(let k=0;k<5;k++) {
        const u=k*.158, w=side*range(.179,.368)*(1-u*.721);
        const q=p(u+.32,w,-.141), s=p(u+.09,0,.089), tip=p(u+.41,0,.156);
        tri(p(u+.384,w*.8,.017),q,s,vary(c),M.needle);
        tri(s,tip,q,vary(c),M.needle);
        tri(tip,q,p(u+.46,w*.916,-.144),vary(c),M.needle);
      }
    }
  }
  rod(stem(.909),stem(1.057),.03*h,.003,tint(colour,1.25),M.needle,7);
}
export function stairs(x,z,y,h,w,length,n,yaw=0,timber=false) {
  local([x,y,z],yaw,()=>{
    for (let i=0;i<n;i++) {
      const u=(i+.5)/n;
      const height=h*(1-i/n), depth=length/n;
      if (timber) {
        box([0,height-.046,length*u],w,.092,depth*1.14,vary(birch),M.x,.014);
      } else {
        for (let side of [-1,1]) {
          box([w*side*.25,height/2-.017,length*u],w*.498,height+.031,depth*1.08,vary(pick(stones)),M.rock,.023);
          box([w*side*.55,height/2+.067,length*u],.177,height+.153,depth*1.04,vary(pick(rim)),M.rock,.021);
        }
      }
    }
    if(timber) for(const i of [-1,1]){
      const xx=i*(w*.5+.05);
      beam([xx,h+.039,-.035],[xx,0,length+.069],.16,.19,bark);
      for (const [yy,zz] of [[h,0],[0,length]]) rod([xx,yy-.18,zz],[xx,yy+.658,zz],.07,.067,oak);
      beam([xx,h+.584,0],[xx,.584,length],.087,.08,birch);
    }
  });
}
function dock([x,z,w,d,yaw],index) {
  const along=w>d;
  local([x,.754-index*.014,z],yaw+(along?0:Math.PI/2),()=>{
    const length=along?w:d, span=along?d:w, n=Math.round(length/.231);
    for (const k of [-1,1]) {
      box([0,-.163,k*span*.356],length,.198,.155,bark,M.x);
    }
    for (let i=0;i<n;i++) {
      const u=(i+.5)/n-.5;
      box([length*u,range(-.07,-.049),range(-.033,.033)],length/n*.953,.113,span*range(.988,1.049),vary(pick([0x86593c,0x916548,0x77553b,0x70513d,0x907252])),M.z,.009);
      for (const k of [-1,1]) rod([length*u,0,k*span*.358],[length*u,.015,k*span*.358],.018,.017,iron,M.metal,5);
    }
    const gaps=Math.max(1,Math.round(length/1.31));
    for (const k of [-1,1]) {
      for (let i=0;i<=gaps;i++) {
        const p=[(length-.143)*(i/gaps-.5),0,k*span*.469];
        const yy=range(.209,.5);
        const base=plus(p,[0,-1.246,0]);
        rod(base,plus(p,[0,yy,0]),.115,.104,vary(oak),M.y,9);
        for (const h of [yy-.059,yy-.093,-.078]) rod(plus(p,[0,h-.025,0]),plus(p,[0,h+.013,0]),.112,.114,h<0?iron:rope,M.metal,9);
        rod(plus(p,[0,yy,0]),plus(p,[0,yy+.02,0]),.103,.093,birch,M.y,9);
      }
    }
  });
}
function firepit() {
  for (const [n,r,w] of [[15,.723,.342],[21,1.084,.334]]) for (let i=0;i<n;i++) {
    const t=i*TAU/n;
    const tile=(h,d)=>[arc([0,h,0],r-w/2+d,t+d),arc([0,h,0],r+w/2-d,t+d),
      arc([0,h,0],r+w/2-d,t+.967*TAU/n-d),arc([0,h,0],r-w/2+d,t+.967*TAU/n-d)];
    loft([tile(-.161,0),tile(.059,0),tile(.075,.012)],vary(pick(stones)));
  }
  rod([0,-.094,0],[0,.124,0],.589,.546,0x352a26,M.rock,16);
  for (let i=0;i<13;i++) local(arc([0,.155,0],.511,TAU*i/13),-TAU*i/13,()=>{
    box([0,0,0],.194,range(.215,.274),.23,vary(pick(stones)),M.rock,.033);
  });
  for (let i=0;i<9;i++) {
    const a=arc([0,.176,0],.451,i*2.4), b=arc([0,range(.319,.5),0],.194,i*2.4+2);
    rod(a,b,.076,.05,pick([0x553523,0x703f22]),M.x,7);
    rod(mix(a,b,.42),mix(a,b,.48),.076,.05,0xff9438,M.light,6);
    for(let k=0;k<5;k++) chip(arc([0,.154,0],range(.047,.43),range(0,TAU)),.049,.117,.064,0xff822b,M.light);
  }
  const at=[1.076,.079,-.136];
  local(at,-1.14-seat.yaw,()=>local(scale(seat.at,-1),0,wanderer),.788);
}
function guide(p){
  local(p,0,()=>{
    rod([0,-.91,0],[0,1.32,0],.08,.066,bark);
    rod([0,1.185,0],[0,1.374,0],.081,.058,bronze,M.metal);
    beam([-.45,1.231,0],[.089,1.231,0],.076,.069,oak);
    lamp([-.342,.94,0],1.26);
    cask([.274,0,-.321],.19,.471);
  });
}
export function coast(plan) {
  for (const rock of plan.rocks) seaStack(plan,rock);
  for (const tree of plan.pines) fir(...tree);
  plan.docks.forEach(dock);
  for (const cleat of plan.ties) local(cleat,0,()=>{
    box([0,.038,0],.229,.094,.218,iron,M.metal,.012);
    rod([0,.082,0],[0,.236,0],.064,.064,bronze,M.metal,7);
    box([0,.228,0],.342,.059,.106,bronze,M.metal,.018);
  });
  guide(plan.jetty);
  const [x,y,z]=plan.banner;
  box([x,y-.095,z],.43,.327,.393,silver,M.rock,.039);
  if (plan.id==='steps'){
    stairs(.15,-1.64,.777,1.478,1.84,2.26,10);
    for (let s of [-1,1]) {
      stairs(s*3.241,-.46,.78,.87,1.08,1.363,6,-s*.243);
      for (let i=0;i<4;i++) {
        const yy=.904+.36*i, xx=.246+s*(1.69-i*.116), zz=.48-.63*i;
        lump([xx,yy-.197,zz],.53,.496,.476,vary(pick(rim)));
        if (i===0||i===3) {
          box([xx,yy+.243,zz],.341,.596,.334,vary(pick(stones)),M.rock,.041);
          lamp([xx,yy+.684,zz],1.22);
        }
      }
    }
    cask([3.1,.773,3.665],.21,.53);
    crate([-2.27,.776,3.82],.514,.145);
    crate([-2.066,.773,3.328],.36,-.26);
  } else if(plan.id==='bridge'){
    stairs(-3.78,-.892,1.18,1.652,1.29,2.07,11,.483);
    stairs(3.559,-1.05,1.26,1.429,1.21,1.95,10,-.408);
    stairs(-4.831,2.256,.762,.459,1.42,.808,4,0,true);
    stairs(3.208,1.506,.768,.522,1.268,.94,4,0,true);
    crate([-5.89,.757,3.42],.581,.045);
    cask([2.596,.757,5.29]);
  } else {
    stairs(0,2.32,.76,.674,1.72,1.031,5,0,true);
    crate([3.514,.74,3.538],.629,-.13);
    cask([3.955,.736,3.945]);
  }
  local(plan.hearth.at,0,()=>{
    piece('hearth',firepit);
    piece('look:nell',nell);
  });
}
