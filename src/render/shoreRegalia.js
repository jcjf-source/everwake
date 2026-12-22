import { brass, ember } from './seaSculpture.js';
import { ring } from './shoreWeapons.js';

const {cos,sin,PI}=Math;
const ink=0x080812,pearl=0xffe1b9,bone=0xdcb391;
const signs=[-1,1];
export const LIVERIES=[
  [0x173944,0x39716b,0xedb66e,0x62ffee],
  [0x522826,0x995236,0xe29c56,0xffc448],
  [0x28295b,0x447c99,0xa1cacc,0x79fcff],
  [0x36232e,0x9f342d,0xda7846,0xff601d],
  [0x1d3030,0x42664a,0xe1a653,0xbefc58],
  [0x241b34,0x573754,0xe8c4a0,0xff3260],
];

/** Crown of a marine, in profile as well as straight on. The taller
 * apparatus sits behind the head, keeping the eyes out of the halo. */
export function regalia(p,sea,role) {
  const chief=role===2;
  const [dark,middle,edge,soul]=LIVERIES[sea];
  const metal=brass(edge),fire=ember(soul),armor=brass(middle);
  if(chief) {
    const halo=sea===5?36:31;
    p.beam([-17,82,0],[-15.8,82,0],halo*.91,ink,halo*.91,32);
    for (const r of [halo,halo*.79]) ring(p,-15,82,0,r,1,metal,36);
    ring(p,-13.8,82,0,halo*.88,.6,fire,36);
    for(let i=-7;i<=7;i++){
      const a=i*PI/11,c=cos(a),s=sin(a),h=halo+(i%2?8:16);
      p.spike([-16,82+halo*c,halo*s],[-14,82+h*c,h*s],2.1,metal);
      p.oval([-13,82+halo*c,halo*s],[1.7,1.7,1.7],fire,0,6);
    }
  }
  // A metal cowl, a mouth of bone and a single streak of light.
  p.tube([[-2,69,0,9,15],[2,80,0,12,14],[0,91,0,10,11],[-6,97,0,3]],role===0?middle:dark,10);
  p.oval([9,80,0],[9,10,9],ink);
  p.oval([15,75,0],[4,5,6.5],bone);
  p.tube([[12,77,-8,1.2],[18,77,0,1.4],[12,77,8,1.2]],ink);
  for(let j=-2;j<=2;j++) p.beam([19,73,j*2],[19.3,76,j*2],.42,dark);
  for(const a of signs) {
    p.oval([16.7,82,a*4.2],[2.6,1.9,3],fire,-.22);
    p.beam([18,85,a],[13,87,a*10],1.2,metal,1.9);
    p.tube([[11,89,a*8,2.8],[12,81,a*11,2.3],[13,69,a*9,.5]],armor,6);
    p.beam([16,81,a*7],[14,75,a*9],.46,fire,.18);
  }
  if(sea===0) {
    p.tube([[1,87,0,15],[1,90,0,11],[0,96,0,8],[0,99,0,2]],armor);
    p.beam([1,87,0],[1,89,0],15,metal,15,16);
    ring(p,0,102,0,4,.9,metal);
    for(const a of signs) ring(p,3,77,13*a,4,.8,metal);
  }
  if(sea===1) {
    for(const a of signs) {
      p.tube([[3,88,8*a,4],[-2,90,18*a,3],[-8,99,24*a,2],[-5,109,21*a,0]],bone);
      p.spike([-4,95,19*a],[-10,98,31*a],2,pearl);
    }
    p.beam([1,89,0],[1,92,0],13,metal,12);
  }
  if(sea===2) {
    for(let j=-3;j<=3;j++) {
      p.spike([2,87,j*3],[3,113-6*Math.abs(j),j*6],4.6,j%2?0x649bc9:0xb2edff);
      p.spike([4,91,j*3],[5,108-5*Math.abs(j),j*6],1.7,fire);
    }
    p.oval([15,89,0],[3,5,3],fire);
  }
  if(sea===3) {
    p.tube([[1,86,0,13],[1,93,0,12],[0,98,0,7],[0,100,0,4]],brass(0x494451),11,1);
    for(let j=-1;j<=1;j++) {
      p.beam([1,94,j*7],[-2,102-Math.abs(j)*4,j*10],2,metal,3);
      p.spike([-2,101-Math.abs(j)*4,j*10],[-7,115-Math.abs(j)*7,j*12],2.8,fire);
    }
    for(const a of signs) p.beam([17,70,a*7],[17,85,a*7],1.6,metal);
  }
  if(sea===4) {
    for(let j=0;j<11;j++) {
      const a=j*2*PI/11;
      p.spike([1,89,0],[9+20*cos(a),96+12*sin(a*3),22*sin(a)],5.7,j%2?0x718449:middle,4);
      p.oval([1+9*cos(a),96,10*sin(a)],[2.2,3,2.2],fire,0,6);
    }
  }
  if(sea===5) {
    for(let j=-4;j<=4;j++) {
      const a=j*PI/9;
      p.spike([1,91,13*sin(a)],[-4,107-10*Math.abs(sin(a)),20*sin(a)],3.8,metal);
    }
    p.oval([14,90,0],[2,6,3],fire);
    p.beam([1,88,0],[1,91,0],14,metal,13,12);
  }
}
