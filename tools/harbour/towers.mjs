/** The two silhouettes a returning captain should recognise from sea. */
import {PI,TAU,cos,sin,range,vary,pick,arc,M,local,box,quad,beam,rod,chip,lump,line} from '../cairn/clay.mjs';
import {bronze,oak,birch,bark,iron,flame,lamp} from '../cairn/timber.mjs';
import {lensHeight} from './plans.js';

const slate=0x3a4b53, soot=0x221e24, copper=0xa55833, brass=0xd69647, teal=0x387278;
const block=[0x827872,0x9f9380,0x6e6c6a,0x98918c,0xb2a598];
const sides=[-1,1];
const circle=(r,y,a)=>[cos(a)*r,y,sin(a)*r];
const drum=(y,h,r,s,c,m=M.rock,n=24)=>rod([0,y,0],[0,y+h,0],r,s,c,m,n);
function hoop(y,r,w,colour,n=30) {
  line(Array.from({length:n+1},(_,i)=>circle(r,y,TAU*i/n)),w,colour,M.metal);
}
function ashlar(y,h,r,s,tone,n=17,lost=0) {
  const gap=TAU/n;
  for(let i=0;i<n;i++) {
    const a=(i+(Math.round(y/h)%2)*.5)*gap;
    if(lost && (sin(a-1.8)+cos(a*2.7+2)*.2+1.15)<lost)continue;
    const t=vary(Array.isArray(tone)?pick(tone):tone,.105);
    const start=a+.008,end=a+gap-.008;
    const q=range(.006,.032),v=y+h-.009;
    const a0=circle(r+q,y,start),b0=circle(r+q,y,end),a1=circle(s+q,v,start),b1=circle(s+q,v,end);
    const c0=circle(r-.145,y,end),d0=circle(r-.145,y,start),c1=circle(s-.145,v,end),d1=circle(s-.145,v,start);
    quad(a0,b0,b1,a1,t);quad(a1,b1,c1,d1,t);
    quad(d0,a0,a1,d1,t);quad(b0,c0,c1,b1,t);
    if(lost)quad(d0,c0,c1,d1,t);
  }
}
function casement(y,r,turn,w,h,lit=true) {
  local([0,y,0],turn,()=>{
    box([0,0,r],w+.097,h+.095,.13,soot);
    box([0,0,r+.078],w,h,.035,lit?0xffb150:0x25222b,lit?M.light:M.rock);
    box([0,0,r+.107],.036,h,.038,bark,M.y);
    box([0,.03,r+.106],w,.032,.035,iron,M.x);
    for(const k of sides) {
      box([w*.58*k,0,r+.089],.043,h+.03,.071,bronze,M.y);
      box([0,(h/2+.048)*k,r+.08],w+.22,.091,.213,slate,M.rock,.016);
    }
  });
}
function portal(r,h,lit) {
  box([0,.47*h,r],.658,1.01*h,.22,soot);
  for(let j=-3;j<4;j++){
    const top=h-.09*Math.abs(j/3)**2;
    box([j*.084,top/2,r+.109],.08,top,.092,vary(oak),M.y);
  }
  for(const k of sides){
    for(let j=0;j<5;j++)box([k*.377,.09+j*.18,r+.071],.165,.173,.278,vary(0x867c73),M.rock,.024);
    box([0,.47*h+.274*k,r+.177],.64,.078,.046,iron,M.x);
  }
  for(let j=-4;j<=4;j++){
    const a=j*.348;
    beam([.32*sin(a),.858+.293*cos(a),r+.109],[.462*sin(a),.858+.468*cos(a),r+.109],.29,.131,j?vary(0x96887b):bronze,M.rock);
  }
  box([0,.059,r+.188],.982,.104,.494,slate,M.rock,.024);
  chip([.149,.528,r+.218],.043,.05,.036,bronze,M.metal);
  if(lit)lamp([-.48,.943,r+.235],.93);
}

export function beacon(level) {
  const whole=level===2;
  const radius=y=>1.086-.123*y;
  drum(-.206,.4,1.35,1.27,slate);
  drum(.09,.113,1.31,1.33,0x87817a);
  drum(.18,whole?3.19:2.21,1.014,whole?.612:.711,0x39393b);
  for(let i=0;i<(whole?19:18);i++){
    const y=.18+i*.164;
    const red=(i>=8 && i<=11);
    const tone=red?0xa0372d:i<3?0x5b605d:block;
    ashlar(y,.164,radius(y),radius(y+.164),tone,17,whole?0:Math.max(0,i-12)*.406);
  }
  for(const a of [0,PI/2,PI,3*PI/2]){
    local([0,0,0],a,()=>{
      for(const k of sides)beam([.73*k,.14,1],[.5*k,1.45,.685],.27,.16,0x58545a,M.rock);
    });
  }
  for(const y of [.5,1.455,2.153]) {
    drum(y,.086,radius(y)+.068,radius(y)+.066,slate,M.metal);
    hoop(y+.04,radius(y)+.071,.015,bronze);
  }
  portal(1.03,1.134,whole);
  for(const a of [.7,2,-.74,-2.1])casement(1.83,radius(1.83),a,.157,.343,whole);
  if(!whole){
    // Scaffolding and the outline of the broken iron gallery.
    for(const a of [-.64,1.02,2.95]) {
      local([0,0,0],a,()=>{
        for(const k of sides)rod([.31*k,.084,1.15],[.32*k,3.52-.17*k,1.02],.06,.05,oak);
        beam([-.35,2.16,1.19],[.35,3.12,1.058],.065,.106,birch);
        for(const y of [1.39,2.17,3.13])box([0,y,1.1],1.03,.078,.344,vary(oak),M.x);
      });
    }
    for(let j=0;j<11;j++){
      const a=TAU*j/11;
      const y=2.39+.37*(1+sin(a));
      rod(circle(.71,y-.14,a),circle(.83+range(0,.13),y+range(.042,.547),a),.028,.024,iron,M.metal);
    }
    beam([-.64,2.95,.22],[.3,2.46,.83],.1,.12,bronze);
    return;
  }
  for(const a of [0,1.57,3.14,-1.57])casement(2.714,.755,a,.186,.424);
  for(let i=0;i<12;i++){
    const a=TAU*i/12;
    beam(circle(.673,2.91,a),circle(1.075,3.398,a),.13,.116,slate,M.metal);
    rod(circle(1.12,3.45,a),circle(1.12,3.91,a),.026,.026,iron,M.metal);
    chip(circle(1.12,3.91,a),.041,.051,.041,brass,M.metal);
  }
  drum(3.256,.177,.816,1.184,0x505660);
  drum(3.395,.117,1.196,1.196,iron,M.metal);
  hoop(3.478,1.188,.041,bronze);hoop(3.7,1.118,.015,iron);hoop(3.91,1.118,.026,bronze);
  drum(3.502,.21,.721,.672,slate,M.metal);
  drum(3.652,.089,.754,.746,brass,M.metal);
  for(let j=0;j<9;j++){
    const a=j*TAU/9;
    rod(circle(.647,3.683,a),circle(.644,4.482,a),.044,.034,iron,M.metal);
    for(const k of sides)beam(circle(.649,4.275,a),circle(.644,4.457,a+.23*k),.026,.038,brass,M.metal);
  }
  for(let j=-4;j<=4;j++){
    const r=.495-.0097*j*j;
    drum(lensHeight+.076*j,.072,r*.957,r,j%2?0xffbd51:0xffe3a6,M.light,18);
  }
  drum(4.4,.135,.768,.818,iron,M.metal);
  hoop(4.463,.828,.032,brass);
  drum(4.52,.217,.81,.469,copper,M.metal);
  drum(4.73,.32,.492,.135,0x934335,M.metal);
  for(let j=0;j<9;j++){
    const a=j*TAU/9;
    line([circle(.809,4.534,a),circle(.487,4.742,a),circle(.137,5.068,a)],.02,bronze);
  }
  drum(5.02,.16,.15,.089,brass,M.metal);
  drum(5.13,.425,.032,.021,iron,M.metal);
  chip([0,5.55,0],.067,.127,.067,brass,M.metal);
  rod([-.374,5.347,.01],[.369,5.347,.01],.015,.019,bronze,M.metal);
  chip([.332,5.347,0],.095,.07,.06,brass,M.metal);
}

/** What lighting the great lamp adds to the finished lighthouse. */
export function greatLamp() {
  for(let j=-5;j<=5;j++)drum(lensHeight+.068*j,.064,.6-.006*j*j,.61-.006*j*j,j%2?0xffc35c:0xffedc0,M.light,18);
}
export function chart(level) {
  const whole=level===2;
  drum(-.08,.24,1.19,1.18,slate);
  drum(.14,1.117,1.01,1,0x453639);
  for(let i=0;i<8;i++)ashlar(.143+i*.146,.146,1.04,1.039,block,18);
  drum(1.227,.112,1.163,1.17,bark,M.x);
  drum(1.336,.083,1.211,1.21,bronze,M.metal);
  for(let i=1;i<8;i++)casement(.758,1.046,i*PI/4,.355,.461,whole);
  portal(1.021,1.034,whole);
  for(let i=0;i<16;i++){
    const a=i*TAU/16;
    const point=(j,t)=>circle(1.175*cos(j*1.499/7),1.418+1.079*sin(j*1.499/7),t);
    const gaps=whole?7:Math.min(6,Math.round(2.66+2.3*cos(a+1.43)+range(-1,1)));
    const c=vary(teal);
    for(let j=0;j<gaps;j++){
      const u=a+TAU/16-.003;
      quad(point(j,a),point(j,u),point(j+1,u),point(j+1,a),vary(c,.107),M.metal);
    }
    if(i%2===0)line(Array.from({length:whole?8:Math.max(3,gaps+1)},(_,j)=>point(j,a)),.028,whole?bronze:oak);
  }
  if(!whole){
    box([0,1.413,0],1.56,.08,.129,oak,M.x);
    for(const t of [-1,1])beam([.302*t,1.35,1.04],[t*.64,1.1,.925],.13,.064,oak);
    return;
  }
  drum(2.444,.141,.224,.154,bronze,M.metal);
  rod([0,2.55,0],[0,3.381,0],.028,.029,iron,M.metal);
  for(let i=0;i<3;i++) {
    const r=.363-.049*i;
    const t=i*PI/3+.13;
    line(Array.from({length:29},(_,j)=>[cos(t)*cos(j*TAU/28)*r,2.955+sin(j*TAU/28)*r,sin(t)*cos(j*TAU/28)*r]),.019,brass);
  }
  chip([0,2.95,0],.115,.157,.113,flame,M.light);
  const start=[.537,1.67,.819],end=[1.53,2.166,1.452];
  rod(start,end,.113,.166,bronze,M.metal,13);
  rod([1.429,2.1,1.4],end,.209,.217,brass,M.metal,13);
  lump([1.545,2.17,1.481],.131,.14,.133,0x3b5361,M.gem);
}
