/** A crossing cut from the great chains, and a former pilgrim ship. */
import {TAU,cos,sin,range,pick,plus,mix,vary,tint,M,local,quad,box,beam,rod,line,chip} from '../cairn/clay.mjs';
import {oak,bark,birch,bronze,iron,lamp,cask,crate} from '../cairn/timber.mjs';
import {stairs} from './coast.mjs';
const both=[-1,1];
const tar=0x31262a, rust=0x8a5339, gold=0xf3b450, rope=0x9b805d;

function chain(z,y,depth,rad) {
  const at=u=>[5.704*(u-.5),y-.17*u-depth*4*u*(1-u),z];
  for(let i=0;i<26;i++) {
    const c=at((i+.5)/26);
    const t=i%2?.163:1.44;
    const slope=(8*depth*((i+.5)/26-.5)-.17)/5.704;
    const links=Array.from({length:13},(_,j)=>{
      const a=TAU*j/12, dx=.169*cos(a), dy=.093*sin(a);
      return plus(c,[dx,slope*dx+dy*cos(t),dy*sin(t)]);
    });
    line(links,rad,vary(i%5===4?0x986c47:0x544740),M.metal,6);
  }
}

export function crossing() {
  const deck=u=>[5.73*(u-.5),2.849-u*.176-1.21*u*(1-u),-1.862];
  for(let i=0;i<25;i++){
    const p=deck((i+.5)/25);
    box(p,.218,.133,range(1.33,1.46),vary(pick([oak,birch,0x966c4a])),M.z,.011);
    for (const k of both) rod(plus(p,[0,.062,k*.52]),plus(p,[0,.083,k*.52]),.031,.029,iron,M.metal);
  }
  for(const k of both) {
    const z=-1.862+k*.575;
    chain(z,2.718,.395,.046);
    chain(z,4.57,1.23,.031);
    for(let i=0;i<=10;i++) {
      const u=i/10, [x,y]=deck(u);
      if(i===0||i===10) {
        for (let j=0;j<7;j++) box([x,y-.646+j*.384,z],j===0||j===6?.53:.407,.381,j===0||j===6?.491:.411,vary(0x736967),M.rock,.043);
        rod([x,y+1.791,z],[x,y+2.028,z],.254,.15,0x484654,M.rock,4);
        lamp([x,y+2.2,z],1.39);
        box([x,y+1.51,z],.456,.126,.435,bronze,M.metal,.018);
        beam([x,y+1.612,z],[x*1.43,y+.19,z],.126,.178,bark);
      } else {
        rod([x,y-.195,z],[x,4.57-.17*u-4.92*u*(1-u),z],.031,.026,0x725840,M.metal);
        if(i%2) rod([x,y-.26,z],[x,y+.111,z],.058,.059,bronze,M.metal);
      }
    }
    for (let i=0;i<6;i++) {
      const x=.775*(i-2.5), h=2.27+.061*x*x;
      const end=plus([x,h,-1.28],[.02,range(-.376,-.662),0]);
      const a=[x-.188,h,-1.287],b=[x+.188,h,-1.29];
      const mid=mix(a,end,.76), right=mix(b,end,.76);
      quad(a,b,right,mid,vary(0x872a21),M.cloth);
      quad(mid,right,mix(b,end,.87),mix(a,end,.87),gold,M.cloth);
    }
  }
  for (const dx of [-2.56,2.54]) {
    const p=[dx,2.83-(dx>0?.17:0),-1.281];
    for(let i=0;i<4;i++) {
      const end=plus(p,[Math.sign(dx)*(.47+.227*i),-1.83,.804]);
      rod(p,end,.051,.059,0x624c43,M.metal);
    }
  }
}

// Sections run stern to bow. Heights vary along the keel. The gap in the
// starboard strakes opens onto the working pier and the firelit centre.
const sections=[
  [-7.93,1.74,4.1],[-7.25,2.153,3.7],[-6.55,2.446,3.03],[-5.44,2.697,2.57],
  [-4.16,2.841,2.48],[-3.32,2.941,2.461],[-2.69,3.02,1.441],[-1.83,3.075,1.43],
  [-.9,3.081,1.42],[0,3.095,1.42],[.96,3.057,1.42],[1.91,3.012,1.42],
  [2.94,2.956,1.44],[3.56,2.848,2.6],[4.57,2.596,2.624],[5.57,2.296,2.646],
  [6.61,1.84,2.877],[7.42,1.32,3.425],[8.055,.663,4.13],[8.531,.115,4.943],
];
function rib([x,w,h],s,t,out=0) {
  const u=Math.pow(Math.abs(x)/8.6,3);
  const below=1-t;
  return [x*.963+x*.038*t-Math.sign(x)*u*1.14*below,
    h-(h+.63)*below,-.6+s*(w*(1-.623*below*below)+out)];
}
function hull(){
  for (let i=1;i<sections.length;i++) {
    const a=sections[i-1], b=sections[i];
    const path=(s,t,q,offset=0)=>mix(rib(a,s,t,offset),rib(b,s,t,offset),q);
    for (let j=0;j<5;j++) {
      const start=path(-1,1,(j+.488)/5), end=path(1,1,(j+.488)/5);
      const cut=(b[0]-a[0])/5;
      beam(plus(start,[0,-.064,0]),plus(end,[0,-.064,0]),cut*.978,.142,vary(pick([0x795440,0x966a48,0x815f47])));
    }
    for (let s of both) {
      const p=(t,u=0,r=0)=>path(s,t,u,r);
      const strakes=9;
      for(let j=0;j<strakes;j++){
        const u=j/strakes,v=(j+.987)/strakes;
        const c=vary(j>=6?pick([0x5c3630,0x673e31,0x582c2a]):pick([0x483331,0x50352b,0x553b38]));
        quad(p(u),p(u,1),p(v,1),p(v),c,M.x);
      }
      // Sheer and wales follow the curvature at both ends.
      for(const t of [.376,.722,.954,1]) {
        const edge=t===1||t===.722;
        beam(p(t,0,.016),p(t,1,.016),edge?.096:.073,edge?.119:.068,edge?0x895931:tar);
        if(edge) beam(p(t,0,.067),p(t,1,.067),.049,.047,bronze,M.metal);
      }
      const cap=plus(p(1,1),[0,i>5&&i<14?range(.083,.283):.37,0]);
      line([p(.094,1,.022),p(.57,1,.038),cap],.114,vary(bark),M.y,6);
      if (i<=5||i>=13) {
        const high=u=>plus(p(1,u),[0,.324,0]);
        beam(high(0),high(1),.104,.089,birch);
        if (i!==13&&i!==1) {
          for(let j=1;j<4;j++) beam(p(1,j/4),high(j/4),.04,.063,bronze,M.metal);
        }
        const a=p(.857,.245,.039), b=p(.857,.743,.039);
        if(i>1&&i<18){
          beam(a,b,.057,.32,tar);
          beam(plus(a,[0,.165,0]),plus(b,[0,.165,0]),.084,.057,bronze,M.metal);
          for(let t of [.22,.5,.78]){
            const c=mix(a,b,t);
            beam(plus(c,[0,-.098,.028*s]),plus(c,[0,.119,.028*s]),.038,.066,i%3===0?gold:0x90705b,i%3===0?M.light:M.metal);
          }
        }
      }
      if(s===1 && (i===3||i===5||i===14||i===16))lamp(plus(cap,[0,.166,0]),1.34);
      if((s<0||Math.abs(b[0])>1.3)&&(i%3===2||i>=16||i<=3)){
        const p0=p(.1,1,.038),p1=p(.65,1,.264),p2=plus(p(1,1,.167),[0,.381,0]);
        const p3=plus(p2,[.101,range(.479,1.858),-s*.589]);
        const p4=plus(p3,[.162,.365,-s*.549]);
        line([p0,p1,p2,p3,p4],.119,vary(0xb9966f),M.y,7);
        line([mix(p2,p3,.19),mix(p2,p3,.339)],.13,bronze,M.metal,7);
        chip(p4,.072,.197,.159,0xd9be90,M.rock);
      }
    }
  }
  for (const [i,s] of [[0,-1],[sections.length-1,1]]) {
    const a=sections[i], h=a[2];
    for (let k=0;k<12;k++) {
      beam(rib(a,-1,k/12),rib(a,1,k/12),.183,(h+.633)/12,vary(bark));
    }
    const b=rib(a,0,1);
    if (s>0) {
      line([rib(a,0,.048),b,plus(b,[.32,.845,0]),plus(b,[.286,1.329,0]),plus(b,[.027,1.478,0])],.185,oak,M.y,9);
      rod(b,plus(b,[.203,.578,0]),.214,.208,bronze,M.metal,9);
      const center=plus(b,[.127,1.027,0]);
      for(const k of both)for(let n=0;n<3;n++){
        const c=plus(center,[0,n*.18,k*.133]);
        beam(c,plus(c,[-.89+n*.17,.27+n*.16,k*.27]),.091,.162,bronze,M.metal);
      }
      chip(plus(center,[.218,.315,.204]),.123,.23,.103,gold,M.light);
    }
  }
}
function rigging(){
  const heel=[-.47,1.35,-2.79], peak=[-1.41,7.96,-2.678];
  const mast=t=>mix(heel,peak,t);
  rod(heel,peak,.209,.102,vary(oak),M.y,11);
  for (const i of [.2,.439,.472,.656,.793,.919]) {
    rod(mast(i),mast(i+.019),.231-.09*i,.228-.09*i,bronze,M.metal,11);
  }
  const left=[-4.17,6.461,-2.581],right=[1.811,7.159,-2.422];
  rod(left,right,.092,.089,birch,M.x,10);
  for (const [x,y,z] of [[-7.41,4.1,-1.242],[8.717,5.81,-.6],[4.9,2.77,-2.7],[-3.191,2.42,-2.3]]) {
    const to=[x,y,z], m=mix(peak,to,.47);
    line([peak,plus(m,[0,-.394,.082]),to],.031,rope,M.x);
    line([mix(left,right,x<0?.033:.971),plus(m,[x*.123,-.71,0]),to],.022,tar,M.x);
  }
  for(let s of both){
    const anchor=[s*2.357,1.533,-3.329];
    for(let i=0;i<4;i++) line([mast(.636),plus(anchor,[i*.19,0,0])],.019,rope,M.x);
    for(let i=0;i<12;i++) {
      const from=plus(anchor,[.569,0,0]);
      line([mix(anchor,mast(.636),i/14),mix(from,mast(.636),i/14)],.018,rope,M.x);
    }
  }
  const sail=(u,v)=>{
    const a=mix(left,right,.047+u*.898);
    return plus(a,[v*.522,-v*(2.48+.39*cos(u*7)),sin(v*2.6)*.54+sin(u*17)*.116+v*.148]);
  };
  for(let i=0;i<28;i++){
    const a=i/28,b=(i+1)/28;
    const torn=i%5===0||i===6||i===19, k=torn?range(.27,.51):range(.707,1.16);
    quad(sail(a,0),sail(a,.034),sail(b,.034),sail(b,0),gold,M.cloth);
    for (let j=0;j<5;j++){
      const y=.034+j*.061;
      quad(sail(a,y),sail(a,y+.061),sail(b,y+.061),sail(b,y),vary(0x932820,.081),M.cloth);
    }
    quad(sail(a,.339),sail(a,k),sail(b,k*.864),sail(b,.339),vary(0x7b241e),M.cloth);
  }
  for(const k of both){
    const q=(x,y)=>plus(sail(.474+x*k,y),[0,0,.047]);
    line([q(0,.077),q(.077,.24),q(0,.401)],.045,gold,M.cloth);
    line([q(.041,.173),q(0,.285)],.024,gold,M.cloth);
  }
}
export function galleon(){
  hull();
  rigging();
  for (const s of both){
    stairs(s*3.969,.65,1.452,s>0?1.184:1.036,1.004,1.737,7,-s*Math.PI/2,true);
  }
  cask([2.029,1.46,1.891]);
  cask([2.245,1.46,1.367],.161,.412);
  crate([-1.861,1.46,1.798],.486,.129);
}
