import {TAU,PI,range,cos,sin,random,vary,pick,tint,mix,M,local,box,beam,rod,line,tri,quad,chip,lump} from '../cairn/clay.mjs';
import {oak,bark,birch,iron,bronze,flame,lamp,cask,crate,grey} from '../cairn/timber.mjs';

const both=[-1,1],old=0x524136,gold=0xe0a258,rope=0xa38a65,coal=0x2b2229;
const wood=()=>vary(pick([oak,birch,0x725138]));
const soot=0x2f2c2f;
const ring=(x,y,z,r)=>Array.from({length:19},(_,i)=>[x+r*cos(i*TAU/18),y+r*sin(i*TAU/18),z]);

function shingles(w,d,h,rise,green,whole) {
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
        const a=u+range(-.012,.022),l=range(.059,.081),c=vary(pick(tiles));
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

function window(c,lit) {
  local(c,0,()=>{
    box([0,0,0],.508,.584,.078,bark,M.x);
    box([0,0,.04],.397,.425,.055,lit?0xffc360:0x1f242b,lit?M.light:M.rock);
    for(const s of both)box([0,.274*s,.086],.569,.074,.115,vary(birch),M.x);
    box([0,0,.082],.048,.493,.036,bark,M.y);box([0,.038,.089],.404,.042,.036,iron,M.x);
    if(!lit)beam([-.22,-.195,.117],[.23,.15,.117],.03,.119,old);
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
function lanternHook(x,y,z,glass=[0x1c3038,M.gem]) {
  const beamY=y+.412;
  rod([x,beamY,z],[x,y+.18,z],.017,.017,iron,M.metal);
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
/** The same lanterns for the game, where they can light. */
export const lanterns=()=>rack([0x1c3038,M.heart]);
export function refuge(level,kept=true) {
  const whole=level===2;
  const w=1.276,d=.87,h=1.294;
  box([0,.058,0],w*2+.23,.171,2*d+.33,0x59524e,M.rock,.047);
  for(let j=0;j<8;j++) {
    const y=.211+.145*j;
    for(const b of both){
      box([0,y,b*d],2*w,.14,.08,wood(),M.x);
      box([b*w,y,0],.092,.14,2*d,wood(),M.z);
      if(whole && j<7)box([0,h+.14*j,b*d],2*w*(1-j/7),.14,.093,wood(),M.x);
    }
  }
  for(const b of both){
    for(const k of both){
      box([w*k,h*.52,d*b],.139,h,.14,bark,M.y);
      if(whole)beam([k*w,.794,b*(d+.053)],[k*.85,h,b*(d+.055)],.083,.111,bark);
    }
    window([b*.806,.792,d+.089],whole);
    local([b*(w+.051),.811,-.1],b*PI*.5,()=>window([0,0,0],whole));
  }
  box([0,.61,d+.078],.639,1.114,.095,coal);
  for(let j=-2;j<=2;j++)box([.103*j,.59,d+.15],.097,.94,.063,vary(old),M.y);
  for(const y of [.362,.846])box([0,y,d+.198],.52,.053,.032,bronze,M.x);
  box([0,.119,1.236],.861,.159,.48,0x806f5c,M.rock,.032);
  chimney(.873,-.397,whole?2.348:1.435);
  shingles(w+.257,d+.337,h,1.062,true,whole);
  if(whole){
    local([0,1.595,.948],0,()=>local([0,0,0],0,()=>window([0,0,0],true),.653));
    lamp([-.333,1.003,1.172],1.005);
    if(kept)rack();
  } else {
    for(const k of both)box([.941*k,1.384,.41],.101,.37,.116,wood(),M.y);
    beam([-.286,.092,1.412],[.337,1.038,1.117],.07,.119,wood());
    if(kept)lanternHook(-.718,.553,1.246);
  }
}
export function forge(level){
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
  // The iron anvil stands forward of the fire.
  rod([-.462,.04,1.178],[-.462,.44,1.178],.247,.19,oak,M.y,10);
  box([-.461,.442,1.172],.375,.068,.212,iron,M.metal);
  box([-.461,.549,1.172],.228,.168,.136,soot,M.metal);
  box([-.461,.651,1.172],.484,.078,.221,0x777067,M.metal);
  rod([-.687,.624,1.172],[-.941,.643,1.17],.087,.014,iron,M.metal);
  cask([1.34,.07,.89],.182,.429);
}
export function yard(level) {
  const whole=level===2;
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
  const H=whole?2.864:1.479;
  local([1.005,0,-.428],0,()=>{
    box([0,H*.5,0],.261,H,.264,wood(),M.y);
    for(let j=0;j<3;j++)box([0,.312+j*.373,0],.299,.091,.291,iron,M.metal);
    for(const k of both)beam([.53*k,0,.13],[0,.972,0],.152,.145,vary(oak));
    if(whole) {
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
