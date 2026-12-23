/** One ruined silhouette on each headland. The walking map, the
 * waterline and the island view all use this geometry. */
import { sculpture, ember, brass } from './seaSculpture.js';
import { LIVERIES } from './shoreRegalia.js';

const ink=0x151323,oak=0x553431,rope=0xac7c5c,iron=brass(0x735255),gold=brass(0xc4955f);
const bone=0xd0b094,verdigris=0x326666;
const both=[-1,1];
export const shoreKey=(sea,ruin,empty=false)=>'isle:'+(ruin?'ruin':'vault')+sea+(ruin && !sea && empty?'-empty':'');

// Keep a broken, irregular footprint so the rock can meet a sloping shore.
function scree(p,dark) {
  for(let i=-6;i<=6;i++) {
    const x=i*18,z=30*Math.sin(i*3.8);
    const y=13+11*Math.cos(i*4.23);
    p.tube([[x,-13,z,32,42],[x+6,y,z+5,23,32],[x-4,y+4,z+9,14,24]],i%3?dark:ink,10);
  }
}

function chain(p,x,y,u,v,z,sag) {
  const points=[];
  for(let i=0;i<=12;i++) {
    const t=i/12;
    points.push([x+(u-x)*t,y+(v-y)*t-sag*4*t*(1-t),z+5*t,1.42]);
    if(i%2) p.oval(points[i],[2.7,3,1.9],iron);
  }
  p.tube(points,iron);
}

function span(p,dark,tile,glint,empty) {
  // Where the central voussoirs fell, roots and old chain span the gap.
  for(const a of both) {
    const high=a<0;
    const n=high?8:5;
    for(let i=0;i<n;i++) {
      const x=a*(91+i*.97),y=i*22;
      p.box([x,y+11,0],[high?44:49,21,69],i%3?dark:0x243239);
      p.box([x+a*18,y+10,26],[21,21,45],i%2?0x3d4950:dark);
      p.box([x-a*12,y+10,38],[11,20,15],i%2?dark:0x314352);
    }
    const x=a*(90+n),y=n*22;
    p.box([x,y,0],[60,11,88],tile);
    p.box([x,y+7,0],[67,6,96],dark);
    p.spike([x+a*13,y+6,0],[x+a*17,y+(high?60:44),-14],20,dark,36);
    p.spike([x-a*4,y+7,15],[x-a*22,y+25,22],16,0x405764);
    // Diving cuts of the iron braces. A few limestone teeth remain.
    p.beam([a*93,64,6],[a*32,134,4],12,oak,6,7);
    for(let j=0;j<(high?4:2);j++) {
      const d=j*.27;
      const base=a*(88-Math.sin(d)*68),h=88+Math.sin(d+.2)*70;
      p.box([base,h,3],[22,17,50],j%2?dark:0x375363);
    }
  }
  p.beam([-96,148,3],[33,136,3],7,oak,4);
  p.spike([20,138,4],[58,127,-2],5,rope);
  chain(p,-99,192,99,123,-19,35);
  chain(p,-84,159,-24,46,32,10);
  for(let j=0;j<5;j++) {
    const x=-78+7*j,h=102-j*8-(j%2)*39;
    p.sheet([[x,154-j,29],[x+7,151-j,29],[x+4,h,33],[x,h-10,35]],j%2?verdigris:tile);
  }
  // The rope stays behind when Nell takes her lantern aboard.
  p.beam([8,141,0],[8,91,0],1.6,rope);
  if(empty) return;
  p.beam([8,91,0],[8,83,0],3,iron,15);
  p.beam([8,83,0],[8,59,0],12,ink,9);
  for(const a of both) p.beam([8+a*11,83,4],[8+a*8,58,4],1.4,gold);
  p.beam([8,59,0],[8,54,0],10,iron,15);
  // A crack catches the sky. The glass emits no light of its own.
  p.beam([3,78,7],[7,70,9],1,0xa0bec4);
}

function keel(p,dark,tile,glint) {
  // The broken bow has come down almost upright. Empty ribs on the left.
  p.tube([[-94,4,0,15,44],[20,66,0,21,52],[71,158,-6,18,34],[67,208,-3,7,14],[51,232,0,.1]],oak,10);
  for(let i=0;i<8;i++) {
    const x=-87+i*18,y=13+i*11;
    for(const a of both) {
      const end=a<0?94+14*Math.sin(i):58+24*Math.cos(i);
      p.tube([[x,y,0,8],[x-7,y+11,a*41,6],[x-31,y+end*.62,a*53,5],
        [x-40,y+end,a*41,2]],i%2?rope:oak,6);
    }
  }
  p.beam([-76,19,53],[37,95,53],8,dark,6);
  p.beam([-9,27,-3],[-89,216,-8],7,oak,4);
  p.beam([-129,166,-5],[-14,202,-10],4,rope,3);
  chain(p,-84,211,62,190,17,45);
  chain(p,-86,209,-120,14,-16,8);
  for(let i=0;i<7;i++) {
    const x=-126+i*16,y=166+i*5,h=y-34-22*(i%3);
    p.sheet([[x,y,1],[x+16,y+5,1],[x+27,h+18,-9],[x+23,h,-12],[x+10,h+9,-6]],i%2?0x853629:tile);
  }
  p.tube([[63,115,-3,23,41],[84,186,-3,9,22],[103,202,6,12,17],[134,200,7,0]],tile);
  p.oval([101,203,17],[5,5,5],glint);
  for(let i=0;i<4;i++) p.spike([82+i*6,187+i*2,-4],[55+i*7,209+i*11,-4],10,oak);
}

function post(p,dark,tile,glint) {
  // One broken face of a post tower, ice growing through the stairs.
  for(let j=0;j<8;j++) {
    const x=-13+j*2,y=j*22;
    const width=j<3?105:84;
    p.box([x,y,-21],[width,21,52],j%2?dark:0x303357);
    p.box([x-29,y,14],[30,21,31],j%3?tile:dark);
    if(j<5) p.box([x+29,y,12],[33,21,37],dark);
    if(j<3) p.box([x,y,19],[41,19,23],tile);
  }
  p.box([-6,164,-14],[95,10,84],tile);
  p.box([-21,170,4],[71,5,52],bone);
  p.spike([-37,170,4],[-32,206,-11],16,dark);
  p.beam([3,150,3],[16,233,0],5,iron,3);
  p.tube([[-68,204,7,2],[12,215,7,3],[77,223,7,.5]],gold);
  p.sheet([[-54,205,9],[-81,227,9],[-25,216,9],[-16,205,9]],bone);
  p.sheet([[-51,205,9],[-76,189,9],[-22,201,9],[-17,208,9]],tile);
  p.sheet([[48,234,8],[97,227,8],[51,210,8]],bone);
  p.oval([12,215,10],[8,9,6],glint);
  for(let i=0;i<13;i++) {
    const x=(i-6)*17,h=36+34*Math.sin(i*8)+Math.abs(x)*.8;
    p.spike([x,-9,11+(i%3)*14],[x*1.26,h,12],21,i%2?tile:0x789eaf,28);
    if(i<5) p.spike([-50+i*13,165,27],[-54+i*13,91+i*12,27],6,0x7da1b5);
  }
}

function kiln(p,dark,tile,glint) {
  // A crack through the clinker shows a bed of coals. The flue above
  // it has fallen in, leaving a tall shard of the outer shell.
  p.tube([[0,-6,0,110,70],[-6,41,0,99,66],[12,107,-2,65,39]],ink,18);
  for(let i=0;i<14;i++) {
    const a=i*Math.PI/7+.11,x=Math.cos(a),z=Math.sin(a);
    const h=130-94*x-35*Math.sin(3*a)-27*z;
    const hot=i===2 || i===5;
    p.tube([[99*x,5,z*67,26],[x*76,96,z*49,21],[x*66+9,h+26,38*z,11],
      [82*x+14,h+34+i%2*19,43*z,2]],hot?tile:i%2?dark:0x48262d,8);
  }
  for(let i=0;i<2;i++) {
    const band=[];
    for(let j=1;j<14;j++) {
      const a=(j+i)*Math.PI/7,d=105-12*i;
      band.push([d*Math.cos(a),29+i*43+4*Math.cos(a),d*Math.sin(a)*.68,6]);
    }
    p.tube(band,iron);
  }
  p.tube([[-3,5,82,2],[-13,32,77,5],[6,52,71,3],[-14,83,68,7],[-11,119,56,3],[-39,151,56,0]],glint);
  for(let i=0;i<7;i++) p.spike([23+14*i,4,52],[35+16*i,81-8*i,43],12,i%2?iron:dark);
  p.beam([-79,101,38],[2,179,6],7,iron,5);
  chain(p,-57,125,64,23,42,47);
}

function loom(p,dark,tile,glint) {
  for(const a of both) {
    p.beam([76*a,3,3],[72*a-22,174,-3],11,oak,7);
    p.beam([0,34,9],[83*a,13,16],12,oak,16);
    p.tube([[120*a,1,36,17],[77*a,46,24,14],[97*a,83,9,12],
      [80*a,144,-3,9],[110*a,189,-9,5],[98*a,204,-12,0]],verdigris);
    for(let i=0;i<4;i++) {
      const x=(66+i*11)*a,y=82+i*28;
      p.tube([[x,y,0,4],[x-26*a,y+25,-8,4],[x-32*a,y+64,12,.1]],gold);
      p.tube([[x,y,0,2],[x+26*a,y+16,16,13,6],[x+38*a,y+14,25,0]],i%2?tile:0x769447);
    }
  }
  p.beam([-111,177,0],[92,140,4],9,oak,6);
  p.beam([-67,56,8],[68,32,13],6,iron,4);
  for(let j=-5;j<5;j++) {
    const x=j*13,y=156-x*.18,h=74+(j%3)*17;
    p.beam([x,y,3],[x+9,43-x*.18,7],1.3,rope);
    if(j===1 || j===-2) continue;
    p.sheet([[x,y,7],[x+12,y-2,7],[x+15,h+22,19],[x+10,h,24],[x+1,h+15,22]],j%3?tile:dark);
  }
  for(let j=-2;j<3;j++) {
    const x=j*20-5,y=220-j*j*9;
    p.tube([[52,3,65,8],[28,61,35,7],[x+22,107,31,4],[x-12,162,-13,3],[x,y,6,.5]],verdigris);
    p.oval([x,y,6],[6,12,7],j?gold:glint);
  }
}

function colours(p,dark,tile,glint) {
  for(let i=-5;i<=5;i++) {
    const x=i*22,y=51+40*Math.cos(i*3.5)+i*i*2;
    const tx=x+18*Math.sin(i*2),z=36*Math.sin(i*5.4);
    p.beam([x,0,z],[tx,y,z],7,i%2?dark:iron,3);
    p.beam([tx-15,y-24,z],[tx+15,y-24,z],3,i%3?iron:gold);
    p.oval([tx,y,z],[4,5,4],iron);
  }
  p.beam([-26,1,4],[43,213,1],7,iron,5);
  p.spike([43,213,1],[54,247,0],11,gold);
  p.beam([-62,177,3],[108,215,3],5,iron,3);
  for(let i=0;i<12;i++) {
    const x=-56+i*13,y=177+(x+62)*.223;
    if(i===8 || i===4) continue;
    const h=y-93+27*Math.sin(i*31)+i%3*23;
    p.sheet([[x,y,5],[x+13,y+3,5],[x+14,y-37,21],[x,y-40,21]],i%3?0x66172b:0x922139);
    p.sheet([[x,y-40,21],[x+14,y-37,21],[x-7,h+8,15],[x-12,h-18,22],[x-17,h,19]],i%3?0x501328:tile);
  }
  chain(p,-56,177,-95,42,-13,26);
  p.sheet([[26,183,20],[38,165,26],[21,134,26],[10,163,26]],glint);
  p.spike([21,178,26],[26,152,29],4,dark);
}

const ruins=[span,keel,post,kiln,loom,colours];
export function ruinModel(sea,empty=false) {
  const g=sculpture(false),p=g.part({scale:.01});
  const [dark,tile,,soul]=LIVERIES[sea];
  scree(p,dark);
  ruins[sea](p,dark,tile,ember(soul,.78),empty);
  return g.finish();
}

export function entrance(sea) {
  const g=sculpture(false),p=g.part({scale:.01});
  const [dark,tile,edge,soul]=LIVERIES[sea],lamp=ember(soul);
  p.box([0,7,0],[205,20,118],ink);
  p.box([0,50,-16],[154,78,70],dark);
  for(const a of both) {
    for(let j=0;j<4;j++) p.box([a*46,23+j*20,24],[27,18,53],j%2?tile:dark);
    p.beam([a*47,27,56],[a*47,63,56],4,gold);
    p.oval([a*47,64,56],[7,10,7],lamp);
  }
  p.sheet([[-32,17,22],[32,17,22],[32,77,22],[0,103,22],[-32,77,22]],0x070814);
  p.box([0,94,22],[124,18,55],tile);
  p.box([0,101,24],[135,6,60],edge);
  p.oval([0,94,53],[12,13,4],lamp);
  for(let i=0;i<4;i++) p.box([0,17-4*i,43+i*12],[72,8,14],i%2?dark:tile);
  switch(sea) {
    case 0:
      for(let i=-4;i<=4;i++) {
        const x=i*19,h=246-Math.abs(i)*27;
        p.beam([x,19,-15],[x,h,-15],9,brass(0xb88450));
        p.beam([x,h-13,-15],[x,h,-15],10,gold,12);
        p.box([x,h-32,-6],[10,13,2],lamp);
      }
      break;
    case 1:
      for(const a of both) {
        p.beam([a*88,13,-9],[a*35,193,-9],16,oak,9);
        p.beam([a*32,100,-9],[a*85,184,-9],9,rope,6);
        for(let i=0;i<7;i++) p.spike([a*(81-6*i),40+19*i,0],[a*(112-7*i),72+18*i,3],14,edge);
        p.beam([a*14,191,8],[a*14,127,8],2,rope);
      }
      p.box([0,191,2],[120,10,24],oak);
      p.box([0,131,8],[31,23,24],lamp);
      p.box([0,119,8],[44,6,33],iron);
      break;
    case 2:
      for(let i=-4;i<=4;i++) p.spike([i*20,34,-23],[i*32,228-Math.abs(i)*23,-36+i*7],28,i%2?tile:edge);
      p.oval([0,157,-5],[34,54,13],gold);
      p.oval([0,157,2],[29,49,12],lamp);
      break;
    case 3:
      p.beam([0,75,-6],[0,156,-6],49,iron,36);
      p.box([0,162,-5],[156,31,70],iron);
      p.spike([74,162,-5],[139,182,-5],21,iron,34);
      p.box([0,183,-5],[168,10,76],lamp);
      for(const a of both) {
        p.box([a*86,76,5],[18,129,27],tile);
        p.box([a*86,70,20],[8,120,3],lamp);
      }
      break;
    case 4:
      for(const a of both) for(let i=0;i<4;i++) {
        const x=a*(69+i*11);
        p.tube([[x,5,-2,13],[x*.95,78,4,12],[x*.55,140,-12,8],[a*(i*43-74),185+i*10,-21,3]],i%2?gold:tile);
        p.oval([a*(i*43-74),185+i*10,-21],[10,15,10],i%2?lamp:gold);
      }
      break;
    case 5:
      for(const a of both) for(let i=0;i<4;i++) {
        const x=a*(71+i*12),y=203-i*27;
        p.tube([[x,11,-21,16],[x*1.06,y*.62,-26,13],[x*.83,y*.91,-26,9],[a*13,y,-26,0]],bone);
      }
      p.spike([0,68,-16],[0,260,-16],27,tile);
      p.beam([-32,200,-16],[32,200,-16],6,gold);
      p.oval([0,200,0],[11,11,11],lamp);
  }
  return g.finish();
}
