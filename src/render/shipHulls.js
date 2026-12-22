import { brass, ember } from './seaSculpture.js';

const {sin,cos,PI}=Math;
export const coal=0x191725, rope=0x34252a, steel=brass(0x616775);
const sides=[-1,1];

/** The keel, planks and gun deck share a set of stations along the
 * ship's length. The outward curve of the planks sets the muzzle height. */
export function layKeel(g,p) {
  const {length:L,deck:h,beam:w,paint,trim,wood,iron}=p;
  const {panel,beam,box,tube,oval}=g.part();
  const gilt=brass(trim);
  const plate=brass(wood);
  const stations=[[-1,.55,h+p.stern],[-.91,.79,h+p.stern*.92],[-.7,.94,h+p.stern*.58],
    [-.48,.99,h+1],[-.15,1,h],[.24,.99,h],[.55,.92,h+3],[.77,.68,h+p.bow*.67],
    [.94,.23,h+p.bow],[1,.012,h+p.bow+4]];
  function at(u,f=1,side=1) {
    let j=1;
    while(stations[j][0]<u && j<stations.length-1) j++;
    const [x0,b0,y0]=stations[j-1],[x1,b1,y1]=stations[j];
    const k=(u-x0)/(x1-x0);
    const breadth=w*(b0+k*(b1-b0))*(.58+.8*f-.38*f*f);
    return [L*u*(.82+.18*f),-13+f*(y0+k*(y1-y0)+13),side*breadth];
  }
  const courses=g.fine?[0,.22,.33,.39,.5,.61,.66,.76,.86,.94,1]:[0,.33,.66,.84,1];
  for(let j=1;j<stations.length;j++) {
    const [u]=stations[j-1],[v]=stations[j];
    panel([at(u),at(v),at(v,1,-1),at(u,1,-1)],iron?0x484552:0xab764b);
    for(const s of sides) {
      for (let k=1;k<courses.length;k++) {
        const lo=courses[k-1],hi=courses[k];
        const bronze=hi===.39 || hi===.66 || hi===1;
        const oak=k%2===0?wood:paint;
        const colour=bronze?gilt:hi>=.76?paint:iron||p.plated && hi<.63?plate:oak;
        const face=[at(u,lo,s),at(v,lo,s),at(v,hi,s),at(u,hi,s)];
        panel(s<0?face.reverse():face,colour);
      }
      if(!g.fine) continue;
      const a=at(u,1,s), b=at(v,1,s);
      const post=([x,y,z])=>[x,y+4,z];
      beam(a,b,1.25,gilt);
      beam(post(a),post(b),.72,gilt);
      beam(a,post(a),.86,paint);
      if (v-u>.12) {
        const c=at((u+v)*.5,1,s);
        beam(c,post(c),.67,paint);
      }
      for(const f of [.51,.85]) beam(at(u,f,s),at(v,f,s),.54,iron?steel:rope);
    }
  }
  for(const u of sides) {
    const end=[at(u,0),at(u,1),at(u,1,-1),at(u,0,-1)];
    panel(u>0?end.reverse():end,wood);
    tube([[...at(u,0,0),3],[...at(u,.5,0),3.4],[...at(u,1,0),2.1]],gilt,7,2);
  }
  // Armour is riveted over the lower strakes in three bands as the
  // shipwright strengthens the keel. Ports pierce the strake above it.
  for (const s of sides) {
    if(g.fine && (iron||p.plated)) for(let j=0;j<17;j++) {
      const u=-.78+j*.093;
      const a=at(u,.31,s), b=at(u,.34+.078*(p.plated||3),s);
      a[2]+=s;
      b[2]+=s*1.3;
      beam(a,b,2.65,iron?steel:brass(0x906840),2.65,5);
      oval(b,[1.14,1.14,2.6],gilt,0,5);
    }
    for(let i=0;i<p.guns;i++) {
      const u=(i-(p.guns-1)*.5)*Math.min(.26,1.24/p.guns);
      const [x,y,z]=at(u,.777,s);
      box([x,y,z],[10,9,3],coal);
      if(g.fine) {
        box([x,y+5,z+2*s],[11,1.7,6],gilt);
        beam([x,y,z],[x,y+1,z+10*s],3.9,steel,3.25,8);
        beam([x,y+1,z+8*s],[x,y+1,z+10.3*s],3.8,gilt,3.8,8);
        beam([x,y+1,z+10.25*s],[x,y+1,z+10.65*s],2.35,0x100d17,2.35,8);
      }
      if(p.id==='admiral'||p.id==='ironclad') box([x,y-13,z*.88],[7.1,5.4,3],ember(p.lantern,.84));
    }
    if (g.fine) for(let i=0;i<p.refit;i++) {
      const [x,y,z]=at(-.92+i*.076,.91,s);
      const board=g.part({at:[x,y,z+1.6*s],yaw:-s*(.35-i*.05)});
      const shield=[[0,-6,0],[3.6,-2,0],[3.6,4,0],[-3.6,4,0],[-3.6,-2,0]];
      board.panel(shield,gilt);
      board.panel(shield.map(([a,b])=>[a*.78,b*.79,.4*s]),i%2?0xa52b29:0x195862);
      board.oval([0,0,s],[1.5,1.5,.8],gilt,0,6);
    }
    if(p.id==='ghost') for(let j=0;j<12;j++) {
      const u=-.88+j*.148,[x,y,z]=at(u,1,s);
      tube([[x-8,y+9,z*.93,0],[x,y,z+2*s,2.2],[x*.97,y-18,z+4*s,2.8],[x*.85,-4,z*.98,1]],
        0x879b94,6,2);
    }
  }
  return at;
}

/** Light through the cabin panes. The elevated gallery and stern walk
 * get deeper as more decks are built under the after mast. */
export function gallery(g,p,at) {
  const {box,beam,oval}=g.part(), {length:L,paint,trim,wood,lantern}=p;
  const tall=p.stern>15, gilt=brass(trim);
  const [x,y,z]=at(-.835);
  const top=y+(tall?22:15), length=L*.31, a=x-length*.5, width=z*.87;
  box([x,(top+y)*.5-2,0],[length,top-y+4,width*2],wood);
  box([x,top,0],[length+6,4,width*2+6],paint);
  box([x,top+2,0],[length+7,1.25,width*2+7],gilt);
  for(const s of sides) {
    for(let i=0;i<4;i++) {
      const px=a+5+i*(length-10)/3;
      box([px,top-8,s*width],[length*.16,7,2],ember(lantern));
      if (tall) box([px,top-17,s*width],[length*.17,5,2],ember(lantern,.81));
    }
    if(!g.fine) continue;
    for(let j=0;j<5;j++) {
      const px=a+length*j/4;
      box([px,top-10,width*s],[1.2,top-y+2,3],gilt);
      beam([px,top+2,(width+1)*s],[px,top+7,(width+1)*s],.78,gilt);
    }
    for(const h of [top-13,top-3,top+7]) beam([a-2,h,s*(width+1)],[a+length+1,h,s*(width+1)],.88,gilt);
    beam([a+3,y-16,width*s],[a-3,top+9,width*s],1.8,paint,1.08);
    oval([a-3,top+9,width*s],[2.5,3.4,2.5],ember(lantern),0,7);
  }
  if (g.fine) for(let i=-2;i<=2;i++) box([a,top-8,i*width*.33],[2,7,width*.21],ember(lantern));
  return top;
}

// A ring in the broadside plane. Broken circles are grappling hooks.
export function hoop(part,[x,y,z],radius,metal,thick=1,begin=0,end=PI*2,n=16) {
  const knots=[];
  for (let i=0;i<=n;i++) {
    const a=begin+(end-begin)*i/n;
    knots.push([x+radius*cos(a),y+radius*sin(a),z,thick]);
  }
  part.tube(knots,metal,6,1);
}

/** Harpoon stock, lashings, point and the copper drum which pays out
 * the line. The extra launchers are actual installed fittings. */
export function ordnance(g,p,at) {
  const part=g.part(),{beam,box,spike,tube,oval}=part;
  const {length:L,deck:h,trim,wood}=p;
  const gilt=brass(trim),[x,y]=at(.76);
  if(p.point||p.id==='raider') {
    const height=y+14;
    box([x,y+6,0],[25,13,13],wood);
    beam([x-12,height,0],[135,height+9,0],3.7,steel,2.25,8);
    beam([x,height+1,-15],[x,height+1,15],2.6,gilt);
    spike([135,height+9,0],[154,height+13,0],6,gilt);
    for(const s of sides) {
      beam([x,height+1,15*s],[x+16,height+3,0],1,rope);
      spike([136,height+9,0],[126,height+1,6*s],3,gilt);
    }
    if(g.fine) {
      const cx=x-13, cy=y+9;
      for(const s of sides) {
        hoop(part,[cx,cy,11*s],7,gilt,1.7);
        hoop(part,[cx,cy,11*s],4,rope,1.6);
        oval([cx,cy,11*s],[3,3,2],gilt,0,6);
      }
    }
  }
  if(p.ram||p.iron) {
    tube([[L*.69,4,0,6,18],[L,7,0,9,6],[L+29,6,0,.1]],gilt,8);
    if(p.ram) for(const s of sides) spike([L*.85,8,5*s],[L+24,17,8*s],4,gilt);
  }
  if(p.mortar||p.id==='ironclad') {
    for(const s of sides) {
      box([31,h+4,21*s],[27,10,17],wood);
      beam([31,h+8,21*s],[47,h+26,25*s],9.2,steel,7.4,10);
      beam([45,h+24,24*s],[48,h+27,25*s],8.4,gilt,9,10);
      beam([48,h+27,25*s],[48.4,h+27.4,25*s],5.7,coal,5.7,10);
    }
  }
  if(g.fine && p.cargo) for (const s of sides) for(let j=0;j<2;j++) {
    const a=-55+j*13;
    box([a,h+8,17*s],[12,13,13],0x90603d);
    for(const i of [-1,1]) box([a+i*3,h+8,17*s],[1.5,14,14],rope);
  }
}
