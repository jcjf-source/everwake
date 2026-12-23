import {PI,TAU,sin,cos,plus,mix,tint,vary,M,local,box,rod,loft,lump,line,chip,quad,tri} from '../cairn/clay.mjs';
import {bronze,oak,bark} from '../cairn/timber.mjs';

const oldGold=0x9d581f, wool=0x88411d, cuff=0xc38e49, linen=0x988873, leather=0x402d27;
const loop=(y,w,d,z,pleat=0)=>Array.from({length:22},(_,i)=>{
  const a=TAU*i/22, r=1+pleat*sin(6*a);
  return [cos(a)*w*r,y,z+sin(a)*d*r];
});
function lantern(p) {
  local(p,-.11,()=>{
    const shade=0x253237;
    for(let i=0;i<6;i++){
      const t=i*TAU/6, root=[cos(t)*.118,.041,sin(t)*.118];
      rod(root,plus(root,[0,.219,0]),.014,.013,bronze,M.metal,6);
    }
    rod([0,.014,0],[0,.043,0],.143,.133,bronze,M.metal,6);
    rod([0,.043,0],[0,.237,0],.112,.116,shade,M.gem,6);
    rod([0,.237,0],[0,.259,0],.143,.143,bronze,M.metal,6);
    rod([0,.261,0],[0,.334,0],.146,.054,bronze,M.metal,6);
    line(Array.from({length:17},(_,i)=>[.074*cos(i*TAU/16),.386+.074*sin(i*TAU/16),0]),.012,bronze);
  });
}

// A second seat only appears after a player brings a wanderer ashore.
// Nell's cloak is patched in old sailcloth. Her lamp has no light source.
export function nell(){
  local([-1.027,.076,-.182],1.106,()=>{
    rod([-.503,.152,-.046],[.444,.152,-.046],.178,.182,bark,M.x,11);
    rod([-.516,.152,-.046],[-.504,.152,-.046],.146,.15,oak,M.x,11);
    rod([-.519,.152,-.046],[-.515,.152,-.046],.086,.089,tint(oak,.661),M.x,11);
    for(const k of [-1,1]){
      const foot=[.108*k,.075,.517-k*.077],knee=[k*.157,.519,.369],hip=[k*.12,.395,.051];
      rod(knee,hip,.109,.112,linen,M.cloth,9);
      rod(knee,foot,.097,.063,leather,M.cloth,11);
      lump(knee,.098,.102,.094,vary(linen),M.cloth,8,.074);
      lump(plus(foot,[0,.009,.057]),.069,.076,.137,leather,M.cloth,8,.077);
      for (const q of [.143,.206,.43]) rod(mix(knee,foot,q),mix(knee,foot,q+.048),.096,.093,cuff,M.cloth,9);
    }
    loft([loop(.348,.197,.158,.083),loop(.482,.192,.135,.116),loop(.763,.192,.143,.166),loop(.876,.14,.088,.212)],linen,M.cloth);
    const cloak=[[.08,.345,.221,-.176],[.278,.33,.218,-.135],[.441,.254,.182,-.018],[.702,.227,.174,.12],[.829,.19,.099,.182]];
    loft(cloak.map(a=>loop(...a,.082).map(([x,y,z])=>[x,y,Math.min(a[3],z)])),wool,M.cloth);
    for(const k of [-1,1]){
      const shoulder=[.161*k,.746,.161],elbow=[.207*k,.619,.37],hand=[.087*k,.696,.489];
      rod(shoulder,elbow,.103,.082,oldGold,M.cloth,10);
      lump(elbow,.087,.075,.08,wool,M.cloth);
      rod(elbow,hand,.083,.061,oldGold,M.cloth,10);
      for(const q of [.47,.671]) rod(mix(elbow,hand,q),mix(elbow,hand,q+.106),.081,.078,cuff,M.cloth,11);
      lump(hand,.058,.043,.064,0xaa6e48,M.cloth,9,.077);
    }
    loft([loop(.705,.247,.207,.156,.075),loop(.857,.193,.151,.178,.065),loop(.91,.141,.119,.198)],oldGold,M.cloth);
    loft([loop(.757,.235,.204,.165,.063),loop(.78,.233,.201,.164,.062)],cuff,M.cloth,false);
    loft([loop(.848,.171,.14,.191),loop(.99,.153,.178,.188),loop(1.116,.118,.154,.196),loop(1.141,.048,.082,.214)],wool,M.cloth);
    let previous;
    for(let i=0;i<=16;i++){
      const t=PI*i/16;
      const a=[.158*cos(t),.889+.205*sin(t),.32+.062*sin(t)];
      const b=[.127*cos(t),.888+.166*sin(t),.319+.053*sin(t)];
      const c=[.16*cos(t),.887+.211*sin(t),.179+.034*sin(t)];
      if(previous) {
        quad(a,b,previous[1],previous[0],tint(cuff,1.24),M.cloth);
        quad(a,c,previous[2],previous[0],oldGold,M.cloth);
        tri(b,previous[1],[0,.843,.312],0x281f24,M.cloth);
      }
      previous=[a,b,c];
    }
    lump([0,.896,.336],.071,.049,.027,0x955941,M.cloth);
    chip([0,.919,.374],.018,.016,.025,0xbd7951,M.cloth);
    // A tin mug between both hands.
    rod([0,.639,.497],[0,.774,.497],.065,.084,0x555457,M.metal,12);
    rod([0,.764,.497],[0,.781,.497],.086,.085,bronze,M.metal,12);
    rod([0,.78,.497],[0,.782,.497],.069,.069,0x3d2c25,M.metal,12);
    lantern([-.472,.008,.293]);
  },.892);
}
