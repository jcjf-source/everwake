/** Figure models made for the flooded islands. The black disc behind
 * a captain and the mark on the breastplate repeat the eclipse. */
import { sculpture, brass, ember } from './seaSculpture.js';
import { regalia, LIVERIES } from './shoreRegalia.js';
import { armament, ring, shield } from './shoreWeapons.js';

const {PI,cos,sin}=Math;
const signs=[-1,1],black=0x120d18,bone=0xf6d6aa;
const faceted=(p,verts,paint)=>{p.panel(verts,paint);p.panel(verts.slice().reverse(),paint);};

export function shoreFigure({id,shore:{sea,role}},height) {
  const [dark,mid,trim,soul]=LIVERIES[sea];
  const light=ember(soul),edge=brass(trim),metal=brass(mid);
  const chief=role===2;
  const robed=['rimeBride','glassSinger','vineWidow','ashTender','gravePilot','cantor','rootSaint','sexton'].includes(id);
  const heavy=['bellGuard','boneMarine','slagKnight','provost','shipBreaker','pallbearer'].includes(id);
  const width=chief?1.18:heavy?1.13:robed?.89:1;
  const g=sculpture(),p=g.part();
  for(const a of signs) {
    const x=a*9,z=a*11*width;
    p.tube([[-2,43,8*a,8],[x+4,26,z,6],[x,5,z,4]],black,8,2);
    p.oval([x+4,4,z],[10,4,6],brass(0x514352));
    p.beam([x,6,z],[x+2,22,z],5.1,metal,6.2);
    p.beam([x+2,20,z],[x+2,22,z],6.6,edge,6.6);
    p.oval([x+7,24,z],[4,6,5],edge);
  }
  // Each fold tears at a different height. The coat opens at the knee.
  for(let i=0;i<13;i++) {
    const t=(i+1)/13;
    const at=(angle,h,k)=>[-4+(12+8*k)*cos(angle)-15*k,h,(16+8*k)*sin(angle)*width];
    const left=2*PI*(t-.07),right=2*PI*t;
    const hem=(robed?5:15)+(i*17)%13+Math.max(0,cos(left))*10;
    const a=at(left,51,0),b=at(right,51,0),c=at(right,hem,1),d=at(left,hem-3,1);
    faceted(p,[a,b,c],i%3?dark:mid);
    faceted(p,[c,d,a],i%3?mid:dark);
    if(i%3===2 || chief) p.beam(a,d,.47,trim);
    if(i%2) p.spike(c,[c[0]-3,hem*.37,c[2]*1.2],1.6,dark);
  }
  p.tube([[0,39,0,10,17],[-1,54,0,12,18],[0,66,0,13,20],[1,72,0,6,10]],dark,12);
  for(let j=0;j<3;j++) {
    const y=45+8*j;
    p.tube([[1,y,0,12,16*width],[1,y+6,0,13,18*width]],metal,10,1);
    p.tube([[1,y-.5,0,12.2,16.3*width],[1,y+1,0,12.2,16.5*width]],edge,10,1);
  }
  p.beam([0,41,0],[0,46,0],15,black,14,12);
  p.box([16,44,0],[4,7,9],edge);
  p.oval([18,44,0],[2,2.5,3],light);
  for(const a of signs) {
    const z=a*width;
    const grip=[a===1?23:12,a===1?52:48,z*27];
    const elbow=[a===1?0:-5,49,z*25];
    p.beam([0,65,z*18],elbow,6.4,dark,5);
    p.beam(elbow,grip,4.4,metal,6);
    p.oval(grip,[6.5,5,5.2],edge);
    p.oval([-2,65,z*19],[heavy?14:10,9,10],metal);
    p.beam([-2,61,z*19],[-2,63,z*19],heavy?13:10,edge,heavy?13:10);
    for(let j=0;j<(chief?4:2);j++) {
      const tip=32+j*2.6;
      p.spike([2-j*4,65,z*24],[-1-j*6,73+j*2,z*tip],3,j%2?edge:bone);
    }
    p.beam([6,66,z*14],[15,56,0],1,edge);
    if(a===1) armament(p,grip,id,sea,light);
    else if(heavy) shield(p,grip,sea,edge,light,chief);
    else if(chief || robed) {
      const lamp=[grip[0]+1,grip[1]-12,grip[2]];
      p.beam(grip,lamp,.8,edge);
      p.oval(lamp,[5,6,5],light);
      for(const sign of signs) p.box([lamp[0],lamp[1]+sign*5,lamp[2]],[10,1.8,10],edge);
    }
  }
  for(const a of signs) {
    const src=[-3,62,a*14*width];
    for(let i=0;i<(chief?4:1);i++) {
      const z=a*(15+i*6)*width;
      p.tube([[...src,4],[-22,56,z,4.9],[-34,27,z+4*a,2],[-37,14+i*4,z+11*a,.15]],i%2?dark:mid,6,2);
    }
  }
  p.oval([14,57,0],[3.7,9,9],black);
  ring(p,16,57,0,8,1,edge);
  ring(p,17,57,0,5,.72,light);
  p.oval([17.8,57,0],[1.2,3,1],light);
  regalia(p,sea,role);
  const geo=g.finish();
  geo.deleteAttribute('aFlex');
  const size=height/(geo.boundingBox.max.y-geo.boundingBox.min.y);
  geo.translate(0,-geo.boundingBox.min.y,0);
  geo.scale(size,size,size);
  return geo;
}
