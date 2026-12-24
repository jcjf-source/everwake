/** The working buildings. `level` is 0 in ruins, 1 after the first repair and 2
 * when finished. The study has only 0 and 2; `game` adds what only the game shows. */
import {TAU,PI,range,cos,sin,random,vary,pick,tint,mix,M,local,box,beam,rod,line,tri,quad,chip,lump} from '../cairn/clay.mjs';
import {oak,bark,birch,iron,bronze,flame,lamp,cask,crate,grey} from '../cairn/timber.mjs';
import {lamps} from '../../src/render/isle/plan.js';

const both=[-1,1],old=0x524136,gold=0xe0a258,rope=0xa38a65,coal=0x2b2229;
const wood=()=>vary(pick([oak,birch,0x725138]));
const soot=0x2f2c2f;
const steel=0x8f9290,canvas=0xb7a78a;
const ring=(x,y,z,r)=>Array.from({length:19},(_,i)=>[x+r*cos(i*TAU/18),y+r*sin(i*TAU/18),z]);

function shingles(w,d,h,rise,green,whole,fresh=false) {
  const tiles=green?[0x495d42,0x4e5c43,0x566345,0x4b624e,0x5e6b4e]:[0x7d4132,0xa05a37,0x82462e,0x743b2b,0x7f4837];
  const ridge=z=>.105*(z/d)**2;
  for(const k of both){
    for(const z of [-d,0,d]){
      if(whole||k===1||z<0)beam([k*w,h,z],[0,h+rise+ridge(z),z],.132,.157,wood());
      else beam([k*w,h,z],[k*w*.61,h+rise*.39,z],.132,.151,old);
    }
    for(let j=0;j<6;j++){
      const x=1-j/6;
      if(!whole && j>3 && k<0)continue;
      beam([w*k*x,h+rise*(1-x)-.068,-d],[w*k*x,h+rise*(1-x)-.068,d*(whole||j<2?1:range(-.35,.54))],.122,.09,bark);
    }
    // Irregular edges keep the breaks between individual tiles visible.
    const p=(u,z,high)=>[w*k*u,h+rise*(1-u)+ridge(z)+.037*u*u+high,z];
    for(let j=0;j<8;j++){
      const u=1-j/8,v=u-.147;
      for(let i=0;i<10;i++) {
        const z1=d*((i-(j%2)*.3)/5-1),z2=z1+d*.199;
        if(!whole&&(random()<.15||j>=3+(k>0?2:0)&&i>1 || (k<0&&i>4)))continue;
        const a=u+range(-.012,.022),l=range(.059,.081),c=vary(fresh&&random()<.3?0x8d9a5e:pick(tiles));
        const A=p(a,z1,l),B=p(a,z2,l);
        quad(A,B,p(v,z2,.043),p(v,z1,.043),c,M.rock);
        quad(A,B,p(a,z2,l-.041),p(a,z1,l-.041),tint(c,.59),M.x);
        tri(A,p(v,z1,.04),p(a,z1,l-.038),tint(c,.48),M.rock);
      }
    }
    if(whole){
      for(const b of both){
        beam([k*(w+.035),h-.015,d*b],[0,h+rise+.175,d*b],.154,.165,wood());
        beam([k*(w+.048),h+.044,d*b],[0,h+rise+.232,d*b],.161,.05,birch);
        beam([0,h+rise+.122,b*d],[-.238*k,h+rise+.39,b*d],.145,.123,wood());
        chip([k*(w-.083),h+.082,d*b+.079],.039,.039,.034,bronze,M.metal);
      }
    }
  }
  if(whole)rod([0,h+rise+.099,-d-.242],[0,h+rise+.099,d+.227],.108,.108,wood(),M.z,9);
}

function window(c,lit,boarded=!lit) {
  local(c,0,()=>{
    box([0,0,0],.508,.584,.078,bark,M.x);
    box([0,0,.04],.397,.425,.055,lit?0xffc360:boarded?0x1f242b:0x2b3b46,lit?M.light:boarded?M.rock:M.gem);
    for(const s of both)box([0,.274*s,.086],.569,.074,.115,vary(birch),M.x);
    box([0,0,.082],.048,.493,.036,bark,M.y);box([0,.038,.089],.404,.042,.036,iron,M.x);
    if(boarded)beam([-.22,-.195,.117],[.23,.15,.117],.03,.119,old);
  });
}
function chimney(x,z,top) {
  const n=Math.ceil((top-.78)/.168);
  for(let j=0;j<n;j++){
    box([x,.86+j*.168,z],range(.38,.43),.166,range(.42,.449),vary(pick(grey)),M.rock,.019);
  }
  const y=.78+n*.168;
  box([x,y,z],.538,.119,.541,0x7c7572,M.rock,.026);
  box([x,y+.061,z],.271,.018,.271,soot);
}
function lanternHook(x,y,z,glass=[0x1c3038,M.gem],hung=true) {
  const beamY=y+.412;
  if(hung)rod([x,beamY,z],[x,y+.18,z],.017,.017,iron,M.metal);
  line(ring(x,y+.172,z,.057),.013,bronze);
  for(const k of both){
    box([x,y+k*.129,z],.217,.033,.21,bronze,M.metal);
    for(const b of both)box([x+.082*b,y,z+k*.078],.024,.262,.024,iron,M.metal);
  }
  box([x,y,z],.154,.22,.144,...glass);
  rod([x,y+.129,z],[x,y+.183,z],.151,.05,bronze,M.metal,5);
}
// The keepers keep their lamps. These panes only reflect outside light.
function rack(glass) {
  for(const k of both)box([k*.606-.73,.553,1.613],.067,1.149,.073,old,M.y);
  box([-.73,1.153,1.613],1.48,.091,.091,birch,M.x);
  for(let j=0;j<3;j++)lanternHook(-1.1+j*.369,.742,1.613,glass);
}
/** In the game they stand on the great stair, where their owners put them
 * down, and their glass takes the light. */
export function lanterns(lights) {
  for(const [x,y,z] of lights) {
    box([x,y-.3,z],.31,.24,.31,0x6f6964,M.rock,.03);
    local([x,y,z],0,()=>lanternHook(0,0,0,[0x22343c,M.heart],false),1.36);
  }
}
export function refuge(level,game=false) {
  const whole=level===2,sound=level>0;
  const w=1.276,d=.87,h=1.294;
  box([0,.058,0],w*2+.23,.171,2*d+.33,0x59524e,M.rock,.047);
  for(let j=0;j<8;j++) {
    const y=.211+.145*j;
    for(const b of both){
      box([0,y,b*d],2*w,.14,.08,wood(),M.x);
      box([b*w,y,0],.092,.14,2*d,wood(),M.z);
      if(sound && j<7)box([0,h+.14*j,b*d],2*w*(1-j/7),.14,.093,wood(),M.x);
    }
  }
  for(const b of both){
    for(const k of both){
      box([w*k,h*.52,d*b],.139,h,.14,bark,M.y);
      if(sound)beam([k*w,.794,b*(d+.053)],[k*.85,h,b*(d+.055)],.083,.111,bark);
    }
    window([b*.806,.792,d+.089],whole,!sound);
    local([b*(w+.051),.811,-.1],b*PI*.5,()=>window([0,0,0],whole,!sound));
  }
  box([0,.61,d+.078],.639,1.114,.095,coal);
  for(let j=-2;j<=2;j++)box([.103*j,.59,d+.15],.097,.94,.063,vary(old),M.y);
  for(const y of [.362,.846])box([0,y,d+.198],.52,.053,.032,bronze,M.x);
  box([0,.119,1.236],.861,.159,.48,0x806f5c,M.rock,.032);
  chimney(.873,-.397,sound?2.348:1.435);
  shingles(w+.257,d+.337,h,1.062,true,sound,sound&&!whole);
  if(sound)local([0,1.595,.948],0,()=>local([0,0,0],0,()=>window([0,0,0],whole,false),.653));
  if(sound)lamp(lamps.refuge,1.005);
  if(whole){
    if(!game)rack();
  } else if(sound) {
    // The roofers' ladder and what is left of the shingles.
    for(const k of both)beam([.58+.13*k,.02,1.68],[.58+.13*k,1.72,1.26],.05,.06,birch);
    for(let j=0;j<6;j++)beam([.45,.2+.27*j,1.636-.0667*j],[.71,.2+.27*j,1.636-.0667*j],.045,.045,oak);
    for(let j=0;j<5;j++)box([-.72+range(-.03,.03),.09+j*.055,1.42+range(-.02,.02)],.44,.05,.3,vary(0x8d9a5e),M.x);
  } else {
    for(const k of both)box([.941*k,1.384,.41],.101,.37,.116,wood(),M.y);
    beam([-.286,.092,1.412],[.337,1.038,1.117],.07,.119,wood());
    if(!game)lanternHook(-.718,.553,1.246);
  }
}
// The bench stands in the left bay, out of the rain.
function bench(level) {
  if(!level){
    // Buried under what came off the roof.
    beam([-1.03,.2,-.42],[-.2,.92,-.31],.13,.14,old);beam([-.92,.86,-.5],[-.12,.31,.05],.11,.12,wood());
    for(let j=0;j<13;j++)lump([range(-1,-.2),range(.2,.46),range(-.58,.12)],range(.09,.19),range(.07,.13),range(.09,.17),vary(pick([0x7d4132,0x82462e,0x524136,0x635e57])),M.rock,5);
    return;
  }
  const x=-.62,z=-.32;
  box([x,.735,z],1.02,.085,.56,birch,M.x,.012);
  box([x,.69,z+.25],.98,.09,.06,oak,M.x);
  for(const k of both)for(const b of both)box([x+k*.42,.42,z+b*.2],.09,.6,.09,oak,M.y);
  box([x,.32,z],.92,.05,.42,wood(),M.x);
  // A vice, a mallet and one good block.
  box([x-.33,.83,z+.2],.15,.1,.15,iron,M.metal);box([x-.33,.87,z+.3],.17,.13,.05,steel,M.metal);
  rod([x-.43,.82,z+.35],[x-.23,.82,z+.35],.014,.014,steel,M.metal,6);
  rod([x+.05,.8,z+.06],[x+.32,.8,z+.13],.022,.022,birch,M.x,6);box([x+.05,.81,z+.06],.1,.09,.17,oak,M.z);
  // Tools back on their pegs, each with a handle the light can find.
  box([x,1.2,-.735],1.02,.055,.05,birch,M.x);
  for(let j=0;j<5;j++){
    const px=x-.4+j*.2,l=[.3,.36,.27,.34,.3][j];
    rod([px,1.2,-.69],[px,1.2-l,-.69],.021,.024,vary(0xb08a57),M.y,6);
    if(j%2)box([px,1.2-l,-.68],.13,.07,.06,steel,M.metal);
    else chip([px,1.2-l,-.68],.06,.1,.03,steel,M.metal);
  }
}
// Sailcloth over the hole in the roof, tied down at the corners.
function tarpaulin(w,d,h,rise) {
  const at=(u,z,k)=>[k*w*u,h+rise*(1-u)+.105*(z/d)**2+.037*u*u+.11+.075*Math.abs(sin(u*5+z*2.3))*u*(1.1-u)-(z>d*.9?.13:0),z];
  const n=7,front=d*1.02,back=-d*.42;
  for(const [k,low] of [[1,.93],[-1,.5]])for(let i=0;i<n;i++)for(let j=0;j<5;j++){
    const z=t=>back+(front-back)*t/5+.04*sin(i*2.1+t*3),u=t=>low*t/n;
    const patch=k>0&&i===3&&j===2;
    quad(at(u(i),z(j),k),at(u(i),z(j+1),k),at(u(i+1),z(j+1),k),at(u(i+1),z(j),k),vary(patch?0x8d6f58:canvas,.02),M.cloth);
  }
  for(const z of [back+.03,front-.16]){
    beam(at(.93,z,1),[w*1.0,h-.31,z],.022,.022,rope);
    line(Array.from({length:8},(_,i)=>{const p=at(.93*i/7,z,1);p[1]+=.02;return p;}),.017,rope);
  }
}
export function forge(level,game=false){
  const whole=level===2;
  box([0,.072,0],2.75,.174,2.06,0x534d4b,M.rock,.064);
  for(const k of both){
    for(const b of both) {
      box([k*1.138,.765,b*.81],.178,1.459,.187,bark,M.y);
      box([k*1.138,.283,b*.81],.22,.236,.22,0x403c3c,M.metal);
      if(whole)beam([k*1.138,.875,b*.81],[k*.647,1.439,b*.81],.117,.129,wood());
    }
    box([k*1.136,1.408,0],.18,.19,2.33,wood(),M.z);
  }
  for(let j=0;j<8;j++)box([0,.194+j*.177,-.81],2.21,.171,.105,wood(),M.x);
  const stone=()=>vary(pick(grey));
  for(let i=0;i<4;i++)box([.401,.2+i*.156,.118],1.071,.166,1.067,stone(),M.rock,.024);
  box([.405,.766,.104],1.22,.141,1.164,soot);
  for(const b of both)box([.423+.484*b,.971,.117],.182,.442,1.1,stone(),M.rock,.027);
  if(whole){
    box([.403,.821,.151],.93,.082,.85,0xff812b,M.light);
    for(let j=0;j<16;j++)lump([range(.082,.72),.868,range(.043,.59)],.093,.085,.083,random()<.48?coal:flame,random()<.6?M.metal:M.light,5);
    for(const b of both)beam([b*1.18,1.441,.956],[0,1.478,.935],.191,.161,wood());
    for(let j=0;j<3;j++)box([0,1.68+.156*j,.817],1.865-j*.438,.141,.09,bark,M.x);
    line(ring(0,1.816,.929,.22),.032,bronze);
    chip([0,1.822,.944],.092,.154,.046,gold,M.light);
    lamp([-.977,1.042,.986]);
  }
  chimney(.513,-.316,whole?2.887:1.804);
  shingles(1.456,1.142,1.395,.943,false,whole);
  if(game){
    bench(level);
    if(level===1){
      tarpaulin(1.456,1.142,1.395,.943);
      // A lantern on a line from the rafters, over the bench.
      const [x,y,z]=lamps.forge;
      rod([x,y+.2,z],[x,1.96,z],.014,.014,rope,M.y,5);
      lamp(lamps.forge,1.1);
    }
  }
  // The iron anvil stands forward of the fire.
  rod([-.462,.04,1.178],[-.462,.44,1.178],.247,.19,oak,M.y,10);
  box([-.461,.442,1.172],.375,.068,.212,iron,M.metal);
  box([-.461,.549,1.172],.228,.168,.136,soot,M.metal);
  box([-.461,.651,1.172],.484,.078,.221,0x777067,M.metal);
  rod([-.687,.624,1.172],[-.941,.643,1.17],.087,.014,iron,M.metal);
  cask([1.34,.07,.89],.182,.429);
}
// The slipway runs down past the rocks, to the right of the quay.
function slipway(level) {
  const z=.14,flat=1.98,foot=3.5,low=-.93;
  const deck=x=>x<flat?.31:.31+(low-.31)*(x-flat)/(foot-flat);
  const at=(x,side,up=0)=>[x,deck(x)+up,z+side];
  const n=level===2?17:12,end=level===2?foot:2.72;
  for(const k of both){
    beam(at(1.34,k*.4,-.1),at(flat,k*.4,-.1),.15,.13,bark);
    beam(at(flat,k*.4,-.1),at(end-(level===2||k>0?0:.33),k*.4,-.1),.15,.13,bark);
    for(const x of level===2?[flat,2.62,3.16]:[flat,2.5])rod([x,-1.5,z+k*.45],at(x,k*.45,-.06),.075,.07,oak,M.y,8);
  }
  for(let i=0;i<n;i++){
    const x=1.42+(i+.5)*(end-1.42)/n;
    // Half the old boards have gone.
    if(level<2&&[2,4,5,7,8,10].includes(i))continue;
    const tilt=level===2?0:range(-.07,.07);
    beam(at(x-tilt,-.5),at(x+tilt,.5),.1,.055,vary(level===2?birch:old));
  }
  if(level===2){
    // Greased rails, and a post with a lamp on each side of the water.
    for(const k of both){
      beam(at(1.34,k*.24,.06),at(flat,k*.24,.06),.075,.06,0xc7a35e,M.metal);
      beam(at(flat,k*.24,.06),at(foot,k*.24,.06),.075,.06,0xc7a35e,M.metal);
      rod([3.02,-1.4,z+k*.6],[3.02,.34,z+k*.6],.07,.06,oak,M.y,8);
      lamp([3.02,.47,z+k*.6],1.35);
    }
  } else if(level===1){
    // Swept, but still barred.
    for(const x of [1.5,2.42])box([x,.36,z+.66],.11,1.1,.11,oak,M.y);
    for(const k of both)beam([1.44,.6-k*.21,z+.73],[2.48,.6+k*.21,z+.73],.05,.12,0xa33a2c);
    box([1.96,.88,z+.74],1.22,.12,.05,0xc9b592,M.x);
  }
}
export function yard(level,game=false) {
  const whole=level===2,raised=level>0;
  if(game)slipway(level);
  for(const k of both){
    box([k*1.28,.191,.21],.176,.24,1.716,bark,M.z);
    beam([k*1.264,.116,.794],[k*1.26,.676,.326],.114,.132,oak);
  }
  // Six ribs of a boat on the blocks beside the hoist.
  for(let i=0;i<6;i++){
    const u=i/5, x=(u-.5)*2.71, f=sin(u*PI)*.311+.61;
    for(const k of both) {
      beam([x,.25,.14],[x,.457,k*.48*f+.143],.087,.074,wood());
      beam([x,.457,k*.48*f+.143],[x,.914,k*.692*f+.143],.078,.082,wood());
    }
    if(!i)continue;
    const prev=sin((u-.2)*PI)*.311+.61;
    for(const k of both)for(let j=0;j<(whole?3:1);j++){
      const high=.522+j*.131,z=.494+j*.06;
      beam([x-.544,high,k*prev*z+.14],[x,high,k*f*z+.14],.092,.122,wood());
    }
  }
  box([0,.249,.132],2.974,.11,.164,birch,M.x);
  const H=raised?2.864:1.479;
  local([1.005,0,-.428],0,()=>{
    box([0,H*.5,0],.261,H,.264,wood(),M.y);
    for(let j=0;j<3;j++)box([0,.312+j*.373,0],.299,.091,.291,iron,M.metal);
    for(const k of both)beam([.53*k,0,.13],[0,.972,0],.152,.145,vary(oak));
    if(raised) {
      beam([.457,2.32,0],[-1.969,2.32,0],.223,.183,oak);
      beam([-.021,1.097,0],[-1.167,2.316,0],.156,.176,wood());
      for(const x of [-1.934,-.962,.402])line([[0,2.86,0],[x,2.4,0]],.028,rope);
      for(const x of [-1.79,-1.62]){
        rod([x,2.312,0],[x,1.57,0],.021,.021,rope,M.y,6);
        chip([x,2.399,0],.047,.05,.034,bronze,M.metal);
      }
      rod([-1.708,1.57,-.061],[-1.708,1.57,.058],.129,.129,birch,M.z,9);
      line([[-1.71,1.472,0],[-1.75,1.277,0],[-1.667,1.227,0],[-1.564,1.252,0],[-1.521,1.353,0]],.027,iron);
      lamp([.36,1.952,.058],1.33);
    }else{
      beam([.352,H,.021],[-1.39,.841,.073],.146,.157,wood());
      line([[-1.236,.924,.113],[-.754,.527,.145],[-.113,.473,.046],[0,1.097,.094]],.027,rope);
    }
  });
  crate([-.945,.037,1.172],.428,.45);
  cask([-.549,.037,1.253],.174,.425);
  if(whole){
    cask([1.322,.078,1.102],.213,.51);
    for(let k=0;k<3;k++)rod([-.026,.1+.144*k,1.06],[1.007,.1+.144*k,1.047],.081,.09,wood(),M.x);
  }
}
