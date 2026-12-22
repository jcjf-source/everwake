/** Small vessels for the walking camera. Bow along +x, keel below y=0.
 * The long rails, coloured hems and pennants read even at island scale. */
export function carvedBoats({part,C,box,octa,beam,sheet}) {
  const wood=C(105,54,32),oak=C(182,110,55),deck=C(207,153,91),canvas=C(255,238,189);
  const shadow=C(50,34,31),gold=C(252,185,77),lamp=C(255,205,89),ink=C(25,40,49);
  const paint=[C(169,51,32),C(20,120,126),C(48,85,144),C(124,44,52),C(60,77,80),C(23,93,77),C(46,55,125)];
  function boat(index,hostile=false) {
    const accent=hostile?C(219,72,34):paint[index],out=[];
    const cloth=hostile?C(52,38,53):canvas;
    const broad=index>=3, high=index>=4, ark=index===6;
    const width=broad?.43:.36;
    const length=1+index*.032;
    const raised=high?.11:broad?.06:0;
    const stations=[[-.90,.63,.39],[-.56,1,.30],[.15,1,.28],[.60,.71,.32],[.98,0,.47]];
    function strake(i,side,level) {
      const [x,w,y]=stations[i];
      return [x*length*(.85+.15*level), -.12+level*(y+raised+.12),w*width*side*(.55+.45*level)];
    }
    for(let i=1;i<stations.length;i++) {
      const left=strake(i-1,1,1), right=strake(i,1,1);
      out.push(part(sheet(left,right,strake(i,-1,1),strake(i-1,-1,1)),i%2?deck:oak));
      for(const side of [-1,1]) {
        const plank=(lo,hi,c)=>out.push(part(sheet(strake(i-1,side,lo),strake(i,side,lo),
          strake(i,side,hi),strake(i-1,side,hi)),c));
        plank(0,.53,high?ink:wood);
        plank(.53,.72,high?gold:oak);
        plank(.72,1,broad?accent:shadow);
        out.push(beam(strake(i-1,side,1),strake(i,side,1),.026,gold));
      }
    }
    out.push(part(sheet(strake(0,-1,0),strake(0,1,0),strake(0,1,1),strake(0,-1,1)),accent));
    const y=.34+raised;
    out.push(beam([.60,y,0],[1.24*length,y+.25,0],.047,wood,.018));
    out.push(part(box(.38,.24,.49,-.65,y+.075,0),wood),
      part(box(.46,.05,.55,-.65,y+.21,0),high?ink:accent));
    for(const side of [-1,1]) {
      out.push(part(box(.22,.08,.025,-.65,y+.10,.245*side),lamp,.98));
      if (broad) for(let i=0;i<3;i++) {
        out.push(part(box(.105,.105,.25,-.37+i*.28,y-.014,width*side),ink));
      }
    }
    function mast(x,h,span,flag) {
      const top=y+h;
      out.push(beam([x,y,0],[x,top,0],.035,wood,.019),
        beam([x,top-.12,0],[x-.37,y,width*.81],.009,shadow),
        beam([x,top-.12,0],[x-.37,y,-width*.81],.009,shadow));
      // A curved square sail with its yard trimmed across the wind. The
      // cloth and painted hems use the same surface to avoid visible seams.
      function sail(u,v) {
        const edge=span*u*(.86+.18*v);
        const billow=Math.sin(Math.PI*v)*.22*h/1.5*(1-.38*u*u);
        return [x+.07+billow+edge*.63,top-.24-v*(h-.45)-.06*(1-u*u),edge*.79];
      }
      out.push(beam(sail(-1.13,0),sail(1.13,0),.024,wood));
      const rows=[0,.10,.3,.54,.78,.91,1];
      for(let j=0;j<rows.length-1;j++) for(let i=-4;i<4;i++) {
        const l=i/4,r=(i+1)/4,v=rows[j],w=rows[j+1];
        const trim=v===0 || w===1;
        const stripe=hostile && (i===0 || i===-1) && j>=2 && j<=3;
        out.push(part(sheet(sail(l,v),sail(r,v),sail(r,w),sail(l,w)),trim||stripe?accent:cloth,trim?.05:.16));
      }
      if (flag) {
        const pennant=[[x,top,0],[x-.28,top+.024,.045],[x-.63,top-.08,.075],[x-.25,top-.16,.035],[x,top-.17,0]];
        out.push(part(sheet(...pennant),ark?gold:C(224,54,26),.32),
          part(octa(.045,.078,.045,x,top+.04,0),lamp,.68));
      }
    }
    const h=broad?1.74:1.53;
    const x=broad?-.26:-.16;
    mast(x,h,broad?.72:.66,true);
    if (broad) mast(.49,ark?1.55:1.30,.48,false);
    if (ark) mast(-.84,1.36,.40,false);
    const jib=broad?.49:x;
    out.push(beam([jib,y+h*(broad?.57:.84),0],[1.22*length,y+.25,0],.011,shadow),
      part(sheet([jib+.11,y+h*(broad?.5:.78),0],[jib+.23,y+.17,.015],[1.06*length,y+.22,.04]),hostile||index===2?accent:canvas,.12));
    if (index===2 || high) out.push(beam([.83,y+.14,0],[1.39*length,y+.29,0],.052,ink,.022),
      part(octa(.17,.068,.08,1.40*length,y+.29,0),gold,.29));
    return out;
  }
  return {'coast:boatRaider':()=>boat(3,true),...Object.fromEntries(paint.map((_,i)=>['coast:boat'+i,()=>boat(i)]))};
}
