import { sculpture, ember, brass } from './seaSculpture.js';

const {sin,cos,PI}=Math;
const bone=0xf9dfa9, abyss=0x090612, iron=brass(0x637782), gold=brass(0xe99739);
const flame=ember(0xff6719), spark=ember(0xffedac), arc=ember(0x40eaff);
const sides=[-1,1];
const countershade=(top,side,bottom)=>(u,v)=>v>.55?top:v<-.47?bottom:side;

function eye(part,x,y,z,r,iris,tilt=0) {
  part.oval([x,y,z],[r*1.74,r*1.3,r*.67],abyss,tilt);
  part.oval([x,y,z+r*.34],[r*1.15,r*.88,r*.59],iris,tilt);
  part.oval([x-r*.15,y,z+r*.85],[r*.21,r*.84,r*.16],abyss);
  part.oval([x-r*.45,y+r*.37,z+r*.9],[r*.23,r*.23,r*.09],spark);
}

// A long hinged jaw, fins of knapped flint and a lantern in front of the hook.
function reef(g) {
  const skin=countershade(0x456e73,0x204551,0x939683);
  const tail=g.part({flex:(x,y)=>[y*.14,y*.08,10,x*.05]});
  tail.tube([[64,-38,-26,18],[98,-4,-26,11],[113,21,-21,9],[125,45,-22,6],[141,65,-31,0]],skin,11);
  tail.tube([[101,6,-25,11],[121,13,-24,8],[147,9,-19,0]],skin);
  tail.panel([[100,3,-24],[116,24,-23],[134,54,-29],[124,20,-24],[143,10,-19]],0x284854);
  const back=g.part({flex:(x,y)=>[0,y*.035,x*.08,x*.033]});
  back.tube([[-114,45,0,.6,4],[-104,51,0,6,16],[-76,57,0,13,30],[-43,59,0,24,38],
    [-16,49,0,35,43],[9,32,0,40,39],[38,12,0,38,34],[73,-12,-5,26,27],[96,-33,-22,9]],skin,18,3);
  back.tube([[-24,63,-4,9,16],[-10,84,-4,11,8],[2,103,-8,5,3],[12,111,-11,0]],skin,10);
  back.panel([[-21,64,-5],[8,109,-11],[8,83,-8],[30,54,-3]],0x1a3741);
  for(let i=0;i<6;i++) {
    const x=3+i*12,y=62-i*8;
    back.spike([x,y,-3],[x+23,y+29-i*2,-4],11,skin,6);
    back.spike([x+5,y+10,-4],[x+23,y+29-i*2,-4],2.5,0x8bafaa);
  }
  // A membrane behind the near row of teeth, set back into the head.
  back.oval([-56,28,1],[52,24,17],0x300d21,.024,18);
  back.oval([-62,24,16],[37,17,5],0x11091b,.06,16);
  const jaw=g.part({flex:(x,y)=>[(y-24)*.09,(x+4)*.073,0,.54]});
  jaw.tube([[-110,17,2,0,3],[-98,10,3,6,11],[-69,5,4,11,25],[-33,10,2,16,32],
    [-7,21,0,19,33],[23,25,0,0]],countershade(0xa84e54,0x466772,0xb0a588),13);
  jaw.tube([[-94,12,13,2],[-67,12,23,5],[-39,16,29,5],[-6,29,31,7]],0x8d3d4a,7);
  back.tube([[-112,46,2,1],[-95,46,20,4],[-61,44,31,4],[-41,38,36,4],[-18,31,35,2]],0x90464b,8);
  for(let i=0;i<13;i++) {
    const u=i/12,x=-104+u*79,y=48-14*u*u,z=15+22*sin(u*1.45);
    const len=(i%3===1?21:10)+4*sin(i*5);
    back.tube([[x,y,z,3.7],[x-.8,y-len*.53,z+1,1.95],[x+3,y-len,z,0]],bone,6,1);
    if(i<12) jaw.spike([x+5,11+10*u*u,z*.86],[x+8,22+u*6+4*sin(i*4),z*.95],2.85,bone);
  }
  back.tube([[-100,53,12,0],[-76,60,28,7],[-47,71,35,9],[-23,87,24,0]],0x375b66);
  eye(back,-58,58,35,6.1,flame,-.35);
  back.spike([-64,63,37],[-30,74,39],4,0x587a7b);
  back.oval([-96,55,21],[4,1.3,1],abyss,.25);
  if(g.fine) for(let i=0;i<5;i++) {
    const x=-29+i*8,y=62-i*3;
    back.tube([[x-7,y+9,29,1],[x,y,40,3],[x+4,y-16,44,3.5],[x+2,y-30,40,0]],0x13202d,7);
    back.spike([x+1,y,41],[x+3,y-21,45],1.5,ember(0xf66b39,.76));
  }
  back.tube([[-2,28,29,9,6],[19,31,49,13,3],[51,36,65,8,3],[77,47,72,0]],skin);
  back.panel([[0,30,34],[76,47,72],[39,23,58],[46,21,55],[26,15,47],[31,12,44],[6,13,35]],0x24404c);
  back.tube([[-55,71,0,4],[-71,89,2,2.4],[-98,94,7,1.6],[-117,85,10,1.2],[-120,74,10,1.2]],0x54878a,7,4);
  back.oval([-120,72,10],[5,7,5],flame);
  back.oval([-121,70,13],[3,4,3],spark);
  for(let i=0;i<8;i++) back.oval([9+i*7,56-i*4.8,33-i],[2.4-i*.18,1.6,2],flame,-.4,6);
}

function eel(g) {
  const skin=countershade(0x386e9c,0x152842,0x56bdbb);
  // Two loops rise astern of the head. Each crest carries the charge
  // back along the spine, out of phase with its neighbour.
  for (let i=0;i<2;i++) {
    const loop=g.part({at:[33+i*69,0,-21-i*8],scale:i?.72:1,
      flex:(x,y)=>[y*.08,y*.11,7,x*.045+i*2]});
    loop.tube([[-57,-26,0,16],[-43,14,0,15],[-17,39,1,14],[11,37,0,13],[32,18,-1,12],[52,-26,0,10]],skin,14,4);
    loop.tube([[-49,0,15,2],[-27,32,14,2],[1,39,13,2],[33,19,11,1],[46,0,10,.5]],arc,6,3);
    for(let j=0;j<6;j++) {
      const a=(j+1)*PI/7,x=43*cos(a)-3,y=40*sin(a);
      loop.spike([x,y,0],[x+13+8*cos(a),y+19+9*sin(a),-4],6,j%2?0x6390bc:arc,2.8);
    }
  }
  const neck=g.part({flex:(x,y)=>[y*.068,y*.035,9,y*.03]});
  neck.tube([[-62,-37,7,22],[-33,6,15,20],[-16,39,16,16],[-28,66,12,15],[-55,76,13,17],[-77,68,23,12]],skin,15,4);
  neck.tube([[-62,-8,26,2],[-31,12,35,3],[-17,43,32,3],[-29,69,27,2],[-52,78,29,1]],arc,7,4);
  for(let i=0;i<6;i++) {
    const a=i*.36-.4,x=-44+40*cos(a),y=41+39*sin(a);
    neck.spike([x,y,14],[x+23+5*cos(a),y+12+16*sin(a),7],7,0x387b9d,3.5);
    neck.spike([x+6,y+7,17],[x+23+5*cos(a),y+12+16*sin(a),7],2,arc);
  }
  neck.tube([[-113,45,39,0],[-93,57,35,9],[-78,67,27,15],[-63,72,20,19],[-39,75,13,9]],skin,14);
  neck.tube([[-103,25,45,0],[-77,35,40,6],[-57,59,26,8],[-51,75,13,0]],skin);
  for(let i=0;i<5;i++) {
    neck.spike([-99+i*7,52+i*2,38],[-95+i*7,39+i*2,38],3,bone);
    neck.spike([-93+i*6,30+i*3,44],[-90+i*6,40+i*3,42],2,bone);
  }
  for(const side of sides) {
    const z=side*14+24;
    neck.tube([[-74,72,z,6],[-67,93,z+side*6,3.5],[-52,98,z+side*14,3],[-45,114,z+side*16,0]],0x9edce3,7);
    neck.spike([-64,94,z+side*6],[-70,111,z+side*3],3.5,arc);
    neck.spike([-51,99,z+side*14],[-31,108,z+side*15],2.5,arc);
    neck.tube([[-94,56,z+9,2.5],[-121,52,z+12,1.4],[-140,41,z+17,1],[-151,45,z+17,0]],arc,6,4);
  }
  for(let i=0;i<4;i++) neck.spike([-55+i*5,76,36-i*2],[-52+i*5,55-i*3,34-i*2],2.8,arc);
  eye(neck,-82,66,41,4.6,arc,.4);
  neck.spike([-89,71,42],[-62,88,39],5,0x4a8fb5);
}

// The Crown wears a wreck's gilded rail. Each arm has a different curl,
// a row of cups along its inside and its own travelling contraction.
function kraken(g) {
  const ink=0x30132b, coral=0xb94455, plum=0x6c2344;
  const arms=[
    [[38,-27,-13,16],[69,13,-17,15],[76,49,-18,11],[65,76,-15,9],[69,94,-4,7],[84,101,3,5],[96,93,8,3],[91,82,12,0]],
    [[57,-28,-6,18],[104,8,0,15],[121,37,11,11],[113,56,16,8],[113,73,21,5],[125,82,12,3],[136,76,6,0]],
    [[98,-24,-1,13],[134,-2,14,12],[150,20,21,8],[146,43,24,5],[151,56,30,0]],
    [[15,27,28,12],[33,16,39,11],[60,21,45,8],[81,39,47,6],[102,33,53,3],[102,19,58,0]],
  ];
  for(const side of sides) for(const [i,path] of arms.entries()) {
    const arm=g.part({mirror:side,roll:side*.027*i,
      flex:(x,y,z)=>[y*.115,Math.max(0,y)*.083,z*.11,side*1.1+i*2.2+y*.039-x*.018]});
    arm.tube(path,(u,v)=>v>(u>.57?.51:.36)?coral:v<-.36?ink:plum,12,4);
    // Cups follow the near face. Skip the tiny ones at chart scale.
    for(let j=0;j<path.length-1;j++) {
      const [x,y,z,r]=path[j], [x1,y1,z1,r1]=path[j+1];
      const count=g.fine?Math.ceil(Math.hypot(x1-x,y1-y)/9):1;
      for(let k=0;k<count;k++) {
        const u=k/count, d=r+(r1-r)*u;
        const cx=x+(x1-x)*u-d*.22, cy=y+(y1-y)*u, cz=z+(z1-z)*u+d*.92;
        if(cy<1||d<2) continue;
        const size=Math.max(1,d*.29);
        arm.tube([[cx,cy,cz-size*.5,size*.83],[cx,cy,cz+size*.46,size],
          [cx,cy,cz+size*.49,size*.48]],u=>u<1?0xf58f67:0x77112d,6,1);
      }
    }
  }
  const mantle=g.part({flex:(x,y,z)=>[x*.041,y*.045,z*.05,y*.02]});
  mantle.tube([[0,-23,-4,48,36],[0,15,2,44,39],[0,44,0,31,31],[0,62,-6,36,27],
    [0,79,-14,27,21],[0,96,-24,0]],(u,v)=>v>.6?0x78334e:v<-.55?0x852942:plum,20,3);
  mantle.oval([0,45,20],[36,21,21],0x75253f,0,16);
  mantle.oval([0,27,37],[17,21,10],ink);
  mantle.oval([0,26,45],[10,15,6],ember(0xe32a1b));
  mantle.oval([0,30,50],[5,7,4],spark);
  for (const s of sides) {
    eye(mantle,s*23,44,37,5.1,flame,s*.32);
    eye(mantle,s*33,39,29,2.6,flame,s*.48);
    mantle.tube([[s*4,47,42,2],[s*21,56,37,6],[s*35,62,18,5],[s*51,76,2,0]],coral);
    mantle.spike([s*23,50,39],[s*49,57,30],4,gold);
    mantle.tube([[s*33,-6,21,6],[s*21,18,39,7],[s*9,42,42,4],[s*9,64,30,2]],0x962e47,9);
    mantle.tube([[s*2,69,21,2],[s*16,72,18,3],[s*34,80,2,3],[s*44,101,-4,0]],gold,7);
    mantle.spike([s*20,76,17],[s*25,103+s*7,13],7,brass(0xa86328));
    mantle.oval([s*25,100+s*7,14],[2.8,3.7,3],flame);
  }
  mantle.tube([[-35,76,5,4],[-14,73,23,5],[0,71,26,5],[14,73,23,5],[35,76,5,4]],gold,9);
  mantle.spike([0,74,26],[-4,119,1],10,brass(0xc37c35));
  mantle.oval([0,84,24],[5,9,5],flame);
  mantle.oval([0,88,28],[2,4,1],spark);
}

// Each fan is a row of hollow glass blades. The whole fan folds about
// the shoulder while the throat swells on a shorter beat.
function siren(g) {
  const sapphire=0x27254f, frost=0x95d4ef, night=0x332046;
  const violet=ember(0xe39aff), rim=ember(0x81e7fc,.75);
  for(const s of sides) {
    const wing=g.part({mirror:s,flex:(x,y,z)=>[0,x*.075,-x*.19,x*.019+s*.33]});
    const points=[[78,96,-14],[103,113,-16],[148,99,-8],[128,78,7],[148,62,17],[105,34,26],[116,19,35],[65,11,41]];
    points.forEach(([x,y,z],i)=>{
      const foot=[18,48-i*4,3];
      const joint=[x*.63,y*.64+11,z*.55+8];
      const tip=[x,y,z];
      const edge=[x*.74-13,y*.65+1,z*.74];
      wing.panel([foot,joint,tip,edge],j=>[sapphire,0x576fa6,frost,0x262b58][j]);
      wing.panel([foot,[joint[0]-16,joint[1]+15,joint[2]-9],tip,joint],j=>[night,0x673f83,rim,0x7865a2][j]);
      wing.tube([[...foot,3],[...joint,3.4],[...tip,0]],i%2?0x89b6e5:rim,6,1);
      if(g.fine) wing.spike(joint,[x*.66,y*.78+15,z+1],2.6,violet,1.1);
    });
    wing.tube([[21,-16,18,12],[44,8,25,9],[79,26,36,4],[102,53,45,2],[125,60,59,0]],sapphire);
    wing.tube([[25,2,31,3],[49,16,36,2.5],[86,34,42,1],[102,54,45,0]],rim,7);
  }
  const body=g.part({flex:(x,y,z)=>[x*.03,y*.041,z*.07,y*.011]});
  body.tube([[0,-22,3,57,39],[0,7,5,41,38],[0,32,8,27,26],[0,60,9,16,24],
    [0,78,8,28,27],[0,102,-2,0]],(u,v)=>Math.abs(v)>.63?0x544274:sapphire,14,3);
  body.oval([0,38,32],[14,21,7],night);
  body.oval([0,41,37],[9,16,6],violet);
  body.oval([0,44,41],[5,10,4],ember(0xfff1ff));
  for (const s of sides) {
    const mask=g.part({mirror:s,flex:(x,y,z)=>[x*.03,y*.041,z*.07,y*.011]});
    mask.panel([[0,59,40],[19,61,32],[24,80,23],[0,90,34]],i=>[night,0x4b3281,0x7764aa,0x7da2da][i]);
    mask.panel([[0,69,37],[28,82,30],[42,110,3],[7,91,21]],i=>[0x5b4791,0x9fc8f3,rim,sapphire][i]);
    mask.panel([[7,67,39],[19,69,37],[27,78,33]],ember(0xbaefff));
    mask.spike([3,79,34],[54,99,16],6,rim,3);
    mask.spike([17,78,2],[15,112,-10],8,0x82649e);
    for (let i=0;i<4;i++) {
      const x=12+i*6;
      mask.tube([[x+8,62-i*6,16,3.5],[x,40-i*7,35,2],[x+8,23-i*7,41,1.6],[x+21,11-i*8,43,0]],i%2?violet:frost,7,3);
    }
    mask.spike([11,19,30],[2,9,48],5,0x519bcc);
  }
  body.tube([[0,72,34,2],[0,87,31,10],[0,120,8,0]],0x75acd7,5,1);
  body.oval([0,88,38],[3,8,4],violet);
}

function hydra(g) {
  const scale=countershade(0x69936a,0x1e4c4d,0xd6ad6c);
  const venom=ember(0xd4ff49);
  const heads=[
    {at:[-83,48,4],mirror:1,size:.91,tilt:.33},
    {at:[81,57,-2],mirror:-1,size:.96,tilt:.15},
    {at:[-2,77,27],mirror:1,size:1.12,tilt:-.04},
  ];
  for(const [i,{at,mirror,size,tilt}] of heads.entries()) {
    const sway=(x,y,z)=>[Math.max(0,y+48)*.119,3.7,z*.15,i*2.45+y*.013];
    const neck=g.part({at,mirror,scale:size,flex:sway});
    const coils=i===2?[[24,-103,-8,23],[-5,-68,-3,22],[-9,-40,3,18],[8,-19,0,13],[5,2,0,11]]:
      [[59,-106,-4,31],[38,-60,0,21],[4,-41,5,17],[-1,-22,4,13],[7,0,0,11]];
    neck.tube(coils,scale,14,4);
    const stripe=coils.map(([x,y,z,r])=>[x-4,y,z+r*.9,3]);
    neck.tube(stripe,0xd9c178,7,4);
    for(const [x,y,z,r] of coils.slice(2)) {
      neck.spike([x+3,y,z],[x+31,y+19,z-4],r*.68,0x467f65);
      neck.spike([x+5,y,z+r*.71],[x+22,y+12,z+9],3,brass(0xc4864c));
    }
    const head=g.part({at,mirror,scale:size,roll:mirror*tilt,flex:sway});
    head.tube([[-49,-7,9,0],[-41,-2,9,6],[-21,2,7,9],[-5,5,0,13],[14,4,0,6],[34,14,-9,0]],scale,11);
    head.tube([[-42,-20,16,0],[-28,-17,17,5],[-10,-10,8,6],[2,1,0,3]],0x7f825b,8);
    head.panel([[-30,-2,7],[-11,-9,6],[-32,-17,11]],0x681a31);
    head.spike([-42,-5,12],[-38,-18,17],3,bone);
    head.spike([-33,-5,15],[-30,-12,17],2.6,bone);
    head.spike([-21,-13,19],[-22,-6,16],1.9,bone);
    head.tube([[-15,10,5,5],[0,23,8,4],[5,34,5,0]],gold);
    head.tube([[-15,11,8,4],[-1,15,8,5],[22,31,-3,0]],0x77a469);
    head.spike([-2,18,8],[26,26,3],4,gold);
    head.oval([-1,24,11],[3,4,3],venom);
    eye(head,-19,4,16,3.9,venom,.3);
    head.spike([-25,8,16],[0,17,17],3,0x649477);
    head.tube([[-43,-5,12,1],[-49,-20,17,.8],[-60,-25,21,0]],venom,6);
    if(g.fine) for(let j=0;j<3;j++) head.oval([8+j*4,6+j,9-j],[2,1.2,2],venom,0,6);
  }
}

// Bigger than the strait. Three broken spines rhyme with the pillars above it.
// The teeth stand in front of a second, much deeper row of luminous baleen.
function leviathan(g,phase) {
  const blue=0x1f3346,skin=0x101523,slate=0x354558;
  const boiling=phase>=2, light=boiling?ember(0xf73c11):ember(0x38d7dd);
  const flex=(x,y,z)=>[x*.015,y*.023,z*.036,y*.018];
  const head=g.part({flex});
  head.oval([0,12,-16],[125,77,54],countershade(slate,skin,0x060d1f),0,28);
  head.oval([0,13,31],[96,43,16],abyss,0,22);
  head.oval([0,8,44],[68,32,5],boiling?0x441122:0x122339,0,16);
  head.tube([[0,64,-42,21,16],[0,94,-51,13,12],[0,119,-62,4,5],[4,123,-69,0]],slate,8,1);
  head.tube([[0,41,50,4,7],[0,65,50,10,11],[0,85,35,13,9],[1,103,-5,0]],blue,7);
  for(const side of sides) {
    const flank=g.part({mirror:side,flex});
    flank.tube([[86,-32,-12,41],[103,17,-6,23],[113,44,-8,15],[134,68,-30,8],[155,75,-46,0]],skin);
    flank.tube([[49,56,-29,23,16],[53,87,-43,12,9],[67,115,-58,3],[73,122,-60,0]],slate,8);
    flank.spike([61,68,-22],[102,99,-47],14,blue);
    flank.spike([83,37,-7],[126,82,-36],13,0x416276);
    for(let j=0;j<4;j++) flank.spike([91+j*9,6,-17],[132+j*9,48-j*12,-18],10,slate,6);
    // Crescent jaw hinge and a ridge above the eyes.
    flank.tube([[-4,66,27,21,30],[43,59,23,21,33],[74,41,16,22,32],
      [91,19,14,18,31],[105,-14,17,7]],countershade(blue,skin,slate),14,3);
    flank.tube([[-2,52,49,5],[38,49,53,6],[63,37,48,6],[81,18,44,5],[91,2,40,3]],0x355060);
    flank.tube([[38,63,35,11],[75,61,32,12],[97,53,23,9],[126,60,9,0]],slate,10);
    for(let j=0;j<4;j++) {
      const x=73+j*11, y=52-j*8, z=46-j*5,r=5.5-j*.78;
      flank.oval([x,y,z],[r*1.45,r*1.45,r*.7],abyss,.12,8);
      flank.oval([x,y,z+3],[r,r*.75,r*.58],light,.32,8);
      if (g.fine) flank.oval([x-1,y+1,z+5],[r*.45,r*.54,r*.54],spark,.12,6);
      flank.spike([x+2,y-5,z],[x+30,y+1,z-9],4,blue);
      flank.spike([x-5,y+5,z+3],[x+21,y+14,z-3],4.5,slate);
    }
    // Shattered antler struts catch light on the way up.
    for(let j=0;j<5;j++) {
      const x=33+j*13,y=73-j*4;
      flank.spike([x,y,10],[x+20,y+21-j*2,4],6.4,blue,12);
      flank.spike([x,y,19],[x+17,y+13,13],2.1,light);
    }
    if (g.fine) {
      // Split seams in the hide, a chain wrenched out of the anchor and
      // the ribs of a previous visitor. They give the breach its scale.
      for(let j=0;j<8;j++) {
        const x=5+8.1*j,y=54-.0028*x*x,z=56-.0018*x*x;
        flank.tube([[x,y,z,.8],[x+4,y+9,z+3,1.6],[x+6,y+18,z-2,1],[x+11,y+24,z-13,0]],0x0a1422,6,1);
        flank.spike([x+2,y+1,z+1],[x+12,y+17,z],1.1,0x4c6370);
      }
      for(let j=0;j<9;j++) {
        const x=100+2.6*j,y=45-j*5.6,z=29+j*2;
        const r=j%2?1.1:3.6;
        flank.tube([[x-r,y,z,1.45],[x-1,y+4,z,1.5],[x+r,y+2,z,1.5],
          [x+r,y-3,z,1.5],[x,y-5,z,1.5],[x-r,y,z,1.45]],brass(0x906649),6,2);
      }
      const wreck=g.part({mirror:side,at:[side*(side>0?91:37),side>0?73:87,-23],
        roll:side>0?-.47:.24,scale:side>0?1:.65});
      wreck.tube([[-16,4,1,.5],[-8,0,1,3.5],[6,0,0,3.5],[15,3,1,.3]],0x403038,7);
      for(const [x,y] of [[-4,25],[6,17]]) {
        wreck.tube([[x,0,0,1.3],[x,y,0,.67]],0x2b1722,6,1);
        wreck.tube([[x-6,y-5,0,.75],[x+6,y-3,0,.75]],0x382227,5,1);
        wreck.tube([[x-8,3,0,.41],[x,y,0,.3],[x+10,3,0,.36]],0x261427,4,1);
        wreck.panel([[x-5,y-5,0],[x+5,y-3,0],[x+3,y-12,1],[x-2,y-8,1],[x-5,y-14,0]],0x935043);
      }
    }
    if(phase===1) {
      // Sawn iron plates cover the eyes, held on with beaten brass studs.
      for(let i=0;i<3;i++) {
        const x=i*32, y=89-i*i*4, z=79-i*4;
        flank.panel([[x,y-33,z],[x+35,y-39,z-6],[x+38,y-7,z-16],[x,y,z-10]],iron);
        flank.panel([[x,y-33,z],[x+35,y-39,z-6],[x+22,y-22,z-1]],brass(0x35546d));
        flank.tube([[x,y-33,z+1,2.4],[x+35,y-39,z-5,2.4]],gold,7,1);
        flank.tube([[x,y,z-9,1.5],[x+34,y-5,z-13,1.5]],brass(0xd8ad7d),7,1);
        flank.oval([x+18,y-24,z-1],[3.6,3.6,3.6],gold,0,7);
      }
    }
    if(phase>=2) {
      for(let j=0;j<4;j++) {
        const x=36+j*9;
        flank.tube([[x,62,53-j*3,2.6],[x+4,73,41-j*4,2],[x+15,76,32-j*4,1],
          [x+29,90,3,0]],flame,6,1);
      }
    }
  }
  const jaw=g.part({flex:(x,y)=>[0,Math.max(0,1-Math.abs(x)/90)*5,2,.73]});
  jaw.tube([[-101,-16,22,12],[-76,5,43,11],[-43,2,61,9],[0,0,64,10],
    [43,2,61,9],[76,5,43,11],[101,-16,22,12]],0x619194,13);
  for(let i=-14;i<=14;i++) {
    const x=i*5.4, u=x/78;
    const y=52-29*u*u-6*u**4, z=53-12*u*u;
    const d=9+4*cos(i*5.1)+.34*y;
    if(g.fine) head.spike([x+2,y-2,z-8],[x+1,6+10*cos(i*5.23),z-10],2.4,light);
    head.tube([[x,y,z,3.6],[x,y-d*.52,z+3,2.4],[x*.94,y-d,z,0]],i%4?0xbfe0cf:bone,7,1);
    jaw.spike([x+2,7,z+14],[x+1,17+6*sin(i*2.57),z+9],3.1,0x9cbcb1);
  }
  for (const x of [-58,-31,31,58]) {
    const y=50-.004*x*x;
    head.tube([[x,y,56,6],[x*.975,y-18,61,3],[x*.82,y-33,59,0]],bone,9);
  }
  if (phase===3) {
    head.oval([0,72,55],[33,27,15],abyss,0,18);
    head.oval([0,72,64],[23,24,11],ember(0xb31209),0,20);
    head.oval([0,72,72],[17,21,7],ember(0xff8a25),0,20);
    head.oval([0,72,78],[14,18,5],0x100410,0,22);
    head.oval([1,70,82],[1.6,11,2],flame);
    for(let i=0;i<14;i++) {
      const a=i*PI/7;
      head.spike([29*cos(a),72+25*sin(a),58],[45*cos(a+.22),72+33*sin(a+.22),76],5,slate);
    }
  }
}

const carvers={reef,eel,kraken,siren,hydra,leviathan};
export const SEA_BEASTS=Object.keys(carvers);

export function seaBeast(kind,phase=0,fine=true) {
  const g=sculpture(fine);
  carvers[kind](g,phase);
  return g.finish();
}
