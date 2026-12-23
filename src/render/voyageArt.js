import { SEAS } from '../data/archipelago.js';
import { BANNERS } from '../data/banners.js';

/** Painted silhouettes in local coordinates. Waterline is y=0, beam is 300. */
const ink = '#0c1a22', brass = '#e8b76b', bone = '#f8e8ae';
const { sin, cos, PI } = Math;
const paths = new Map();
// A strand of wet shale under the wanderer. Keep a fixed screen bearing
// as the glass turns so the soles always meet the ground in both views.
export function strandArt(c,x,y,scale,t) {
  c.save();
  c.translate(x,y);
  c.scale(scale,scale);
  const glow=c.createRadialGradient(0,3,15,0,3,178);
  glow.addColorStop(0,'#41313a');
  glow.addColorStop(1,'#19132000');
  paint(c,'M-167 8L-102-6 -67-21 -41-14 9-19 29-12 81-15 154 12 112 22 3 30 -89 24Z',glow);
  paint(c,'M-140 3L-91-12 -69-26 -55-27 -34-10 38-13 58-21 85-18 111-5 139 4 89 12 73 22 -41 20 -93 14Z','#181523');
  paint(c,'M-138 3L-87-8 -63-23 -41-12 21-14 54-18 92-11 130 3 71 8 11 16 -61 9Z','#352632');
  paint(c,'M-92-9L-70-26 -55-27 -67-19ZM55-19L86-18 97-11 78-11Z','#8e5550');
  paint(c,'M-100 4L-59-9 -20-6 -48 0ZM-72 8L-43 4 51 2 94 7 39 5 22 10Z','#5b3740');
  paint(c,'M-68 2L6-6 64-1 33 4 -19 8Z','#100f1a');
  for(let i=0;i<9;i++) {
    const k=i-4,dx=k*31+sin(t*1.6+i)*6,dy=21-Math.abs(k)*3+sin(t*2+i*5)*1.9;
    c.fillStyle=i%2?'#f9ac8e8a':'#cbc7eca1';
    c.fillRect(dx-19,dy,24+sin(t*2+i)*10,.85);
  }
  c.restore();
}
function paint(c, d, fill, stroke, width = 1) {
  if (!paths.has(d)) paths.set(d, new Path2D(d));
  const p = paths.get(d);
  if (fill) { c.fillStyle = fill; c.fill(p); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = width; c.stroke(p); }
}
function dot(c,x,y,r,colour) {
  c.fillStyle = colour;
  c.beginPath();
  c.arc(x,y,r,0,2*PI);
  c.fill();
}
function fade(c,y,h,top,bottom) {
  const g = c.createLinearGradient(0,y,0,h);
  g.addColorStop(0,top);
  g.addColorStop(1,bottom);
  return g;
}

const livery = [
  ['#f3d79d','#ba7b48','#783d30'], ['#a7e1cc','#246c74','#074443'],
  ['#fff1c9','#b47945','#8e3e29'], ['#c4cfec','#5a5988','#3c3761'],
  ['#b75645','#492331','#f9be72'], ['#6fe0dc','#196077','#fff3b0'],
  ['#fff4be','#db9858','#0c5f61'],
];

function rig(c,t,enemy,ghost,hull=0) {
  const [shade,dark,seal]=livery[hull];
  paint(c,'M-103 -29 L-21 -163 L121 -29 M-18 -147 L-55 -22 M-19 -123 L-84 -23 M-19 -123 L43 -17',null,ink,1.5);
  paint(c,'M-21 -173 L-17 -24 M-82 -133 L50 -141 M-76 -49 L61 -52',null,ink,5);
  paint(c,'M-22 -170 L-18 -24 M-82 -135 L50 -143',null,brass,1);
  c.save();
  c.translate(-20,-169);
  c.rotate(.08*sin(4*t));
  paint(c,'M0 0 Q-24 -9 -58 3 L-39 6 L-57 15 Q-28 6 0 14Z',enemy ? ink : '#b4362d',brass);
  c.restore();
  const cloth = ghost ? '#6ccbbb' : enemy ? '#8a3332' : shade;
  paint(c,'M-16 -148 Q58 -60 116 -40 Q64 -30 46 -36 Z',fade(c,-138,-33,cloth,enemy ? '#362639' : dark),ink,2);
  c.save();
  c.transform(1,0,.027*sin(3*t),1,0,0);
  const canvas=fade(c,-140,-47,cloth,enemy ? '#261d28' : dark);
  if (hull===1) {
    paint(c,'M-17 -151 Q-31 -112 -105 -44 Q-37 -64 28 -54 Z',canvas,ink,2);
    paint(c,'M-18 -146 L-27 -60 M-14 -129 L7 -58 M-21 -133 L-74 -55',null,'#29685b78',1.5);
    paint(c,'M-27 -93 Q-57 -75 -24 -67 Q-41 -80 -18 -95Z',seal);
    c.restore();
    return;
  }
  paint(c,'M-77 -132 L46 -140 Q75 -101 57 -53 Q4 -67 -75 -48 Q-52 -93 -77 -132Z',canvas,ink,2);
  paint(c,'M-76 -131 Q-14 -116 47 -139 Q70 -108 55 -63 Q62 -96 39 -128 Q-16 -112 -76 -131Z', '#fff4c854');
  paint(c,'M-66 -131 Q-41 -91 -62 -52 M32 -138 Q60 -95 44 -57 M-40 -134 Q-18 -96 -37 -56 M5 -137 Q26 -102 15 -57',null,'#2d1a253d',1.4);
  paint(c,'M-7 -122 L-2 -98 L21 -92 L-2 -86 L-7 -65 L-13 -86 L-34 -92 L-13 -98Z',enemy ? '#ffb866' : seal,bone);
  if (hull>=3) {
    c.beginPath();
    c.arc(-7,-92,22,0,2*PI);
    c.strokeStyle=bone;
    c.lineWidth=1.3;
    c.stroke();
  }
  dot(c,-7,-92,4,cloth);
  c.restore();
}

function shipLight(c,x,y,t) {
  const glow=c.createRadialGradient(x,y,1,x,y,20+3*sin(t*3+x));
  glow.addColorStop(0,'#befff4');
  glow.addColorStop(.25,'#46eeeec7');
  glow.addColorStop(1,'#20ffe700');
  dot(c,x,y,26,glow);
  dot(c,x,y,3.5,bone);
}

function refits(c,t,hull,ranks,kind) {
  if (hull>=4 || ranks?.keel || kind==='ironclad') {
    const gold=hull===6;
    paint(c,'M-125 -31 Q-2 6 116 -26 L104 -4 Q-11 9 -101 2Z',
      fade(c,-25,4,gold?'#dfba6c':'#688287',gold?'#72512b':'#202c35'),ink,2);
    for(let x=-92;x<=90;x+=17) {
      const y=-8-x*x*.00085;
      c.fillStyle=gold?'#673e2c':'#15232e';
      c.fillRect(x,y,1,8);
      dot(c,x+4,y+2,1.4,brass);
    }
    if ((ranks?.keel??0)>=3) paint(c,'M-115 -14 Q-8 10 110 -12',null,brass,2);
  }
  if (hull===2 || ranks?.point || kind==='raider') {
    paint(c,'M82 -38L138 -64L142 -58L96 -36Z',ink,brass,1.5);
    paint(c,'M121 -69L151 -76L133 -54L132 -62Z',hull===2?bone:'#bdccd2',ink,1.6);
    dot(c,90,-38,5,ink);
  }
  if (hull>=3 || ranks?.guns || kind==='admiral' || kind==='ironclad') {
    const n=Math.min(5,2+Math.floor((ranks?.guns??3)/2));
    for(let i=0;i<n;i++) {
      const x=(i-(n-1)/2)*24;
      const y=-29-x*x*.001;
      c.save();
      c.translate(x,y);
      c.rotate(-.17);
      paint(c,'M-7 4L-5 -3L11 -4L11 1L4 3L4 7L-7 7Z',ink,brass,1);
      c.restore();
    }
  }
  if (ranks?.silks>=2) paint(c,'M-18 -169Q15 -161 43 -172L34 -166L43 -160Q14 -153 -18 -161Z','#afd8d7',ink);
  if (hull>=5 || kind==='queen' || kind==='admiral') {
    paint(c,'M-136 -73L-143 -95L-112 -85L-108 -68Z M97 -22 L146 -68 L135 -41 L152 -54 L115 -12Z',
      hull===6?'#26897f':ink,brass,2);
    for (let i=0;i<3;i++) shipLight(c,-134+i*9,-82+i*2,t);
    shipLight(c,136,-51,t);
  }
  if (hull===6) {
    paint(c,'M-134 -82Q-153 -122 -131 -140Q-142 -114 -120 -84Z M119 -40Q154 -104 120 -125Q140 -98 104 -43Z',brass,bone,2);
    for(let i=0;i<6;i++) shipLight(c,-91+i*36,-11+(i%2)*2,t);
  }
}

export function smoke(c,t) {
  for (let i=0;i<10;i++) {
    const k = (i/10+t*.51)%1;
    dot(c,-56-k*31+sin(i)*5,-28-66*k,3+k*10,'rgba(25,20,20,'+(.6-.6*k)+')');
  }
}

/** The carvings a prow can wear, one for each banner. */
export const PROW_SHAPES=[
  'M-12 14L-18 -9L-6 -4Q-4 -18 5 -12L20 -6L6 -4L1 4L-2 13Z',
  'M-15 12Q-25 -12 -9 -16Q7 -20 9 -8L13 -4L9 8L1 6Q1 -9 -8 -8Q-15 -8 -7 0L-4 -4L-2 5Z',
  'M-12 10L-26 -14L-6 -4L-7 -22L3 -9L16 -5L4 -1L-3 14Z',
  'M-14 12L-9 -8L-12 -23L-2 -12L5 -11L18 -3L12 3L1 1L-5 13Z',
  'M-11 12Q-22 1 -5 -6Q5 -13 -7 -19Q8 -22 12 -9L5 -5L17 -3L9 3Q-8 -4 -3 11Z',
  'M-3 13Q-23 3 -14 -18L-3 -9L3 -23L12 -14L7 -4L17 3L6 8Z',
];

export function shipArt(c,t,kind,damaged,ship=null) {
  const hull=ship?.hullId??0;
  const ghost = kind === 'ghost';
  const trim = ghost ? '#97ffe1' : brass;
  if (kind || hull>=2) {
    c.save();
    c.translate(-66,-8);
    c.scale(.61,.73);
    rig(c,t,!!kind,ghost,hull);
    c.restore();
  }
  if (hull>=3 || kind==='admiral') {
    c.save();
    c.translate(70,-12);
    c.scale(.57,.78);
    rig(c,t,!!kind,ghost,hull);
    c.restore();
  }
  rig(c,t,!!kind,ghost,hull);
  paint(c,'M76 -23 L151 -61 M-119 -53 L-108 -6 M-135 -8 L-119 -46',null,ink,5);
  paint(c,'M-141 -55 L-83 -47 L-69 -33 Q22 -20 117 -42 L138 -53 L104 -4 Q41 10 -101 2Z',
    fade(c,-52,0,hull>=4 || kind==='ironclad' ? '#254c5a' : '#8d5036',ink),ink,4);
  paint(c,'M-140 -54 L-85 -46 L-71 -33 Q20 -18 116 -41 L138 -53 M-131 -40 Q-22 -1 123 -33',null,trim,3);
  paint(c,'M-122 -28 Q-26 2 115 -22 M-116 -18 Q-27 6 110 -12',null,'#ae6c42',1.2);
  for (let x=-75;x<90;x+=25) {
    const y = -14-x*x*.001;
    dot(c,x,y,6,ink);
    dot(c,x-1,y-1,3,ghost ? trim : '#755240');
  }
  paint(c,'M-135 -75 L-104 -69 L-98 -50 L-133 -54Z M78 -29 L104 -46 L123 -46 L110 -37Z',ink,trim);
  for (let x=-128;x<=-109;x+=8) {
    c.fillStyle = ghost ? trim : '#ffc165';
    c.fillRect(x,-66,4,8);
  }
  refits(c,t,hull,ship?.ranks,kind);
  if (ship?.prow!=null) {
    const tone=BANNERS[ship.prow].colour;
    c.save();
    c.translate(138,-55);
    paint(c,PROW_SHAPES[ship.prow],tone,ink,2.2);
    dot(c,1,-7,2,bone);
    for(let k=0;k<ship.carvings[ship.prow];k++) dot(c,-12-k*5,16+6*k,3,tone);
    c.restore();
  }
  for(let n=0;n<(ship?.refits?.[hull]??0);n++) {
    c.save();
    c.translate(-136+10*n,-42+1.45*n);
    paint(c,'M-4 -5L4 -5L4 1L0 6L-4 1Z',n%2?'#ae482d':'#196166',bone);
    c.restore();
  }
  if (ship?.banner!=null) {
    paint(c,'M-125 -69L-136 -133',null,ink,3);
    c.save();
    c.translate(-135,-132);
    c.rotate(.06*sin(t*4));
    paint(c,'M0 0Q-28 -8 -49 1L-36 11L-50 23Q-26 16 3 22Z',BANNERS[ship.banner].colour,ink,2);
    paint(c,'M-16 4L-8 11L-16 17L-24 11Z',ink,bone,1.3);
    c.restore();
  }
  if (damaged) {
    paint(c,'M-50 -28 L-23 -20 L-34 -15 L-18 1 L-42 -11 L-35 -17Z',ink,'#cf6347',2);
    smoke(c,t);
  }
}

export function monsterArt(c,t,kind,phase=0) {
  if (kind === 'leviathan') {
    // One great whale-like head. The dorsal spikes break the horizon
    // before the pale lower jaw and its baleen clear the surface.
    paint(c,'M-148 1 L-137 -43 L-125 -22 L-114 -68 L-94 -42 L-79 -105 L-63 -78 L-39 -150 L-16 -94 L19 -125 L47 -77 L77 -93 L95 -45 L128 -61 L143 0Z',
      fade(c,-120,0,'#244758','#061421'),'#091322',3);
    paint(c,'M-139 0 Q-125 -106 0 -109 Q125 -106 139 0Z',
      fade(c,-109,-3,'#255264','#081523'),ink,3);
    paint(c,'M-112 -4 Q0 -120 112 -4 Q0 9 -112 -4Z','#050b14','#4f8590',4);
    for (let i=-11;i<=11;i++) {
      c.save();
      c.translate(i*9,-58+i*i*.405);
      c.scale(1,(1-i*i/130)*(.98+.13*cos(i*13+t)));
      paint(c,'M-4 0 L0 43 L4 0Z',fade(c,0,42,'#a2e1d0','#376778'));
      c.restore();
    }
    for (const side of [-1,1]) for (let i=0;i<3;i++) {
      const x = side*(80+i*13), y = -53+i*9;
      dot(c,x,y,9-i,ink);
      dot(c,x,y,6-i,'#67ffff');
      dot(c,x,y,3-i*.6,'#edfffe');
    }
    if (phase===1) {
      for(const side of [-1,1]) {
        c.save();
        c.scale(side,1);
        paint(c,'M0 -110L46 -104L74 -94L53 -79L0 -68Z M62 -74L83 -89L111 -70L79 -63Z','#587780','#9ecec7',2);
        c.restore();
      }
    }
    if (phase===3) {
      const pulse=1+.14*Math.sin(t*6);
      dot(c,0,-84,38*pulse,'#ff654136');
      dot(c,0,-84,22*pulse,'#a93a30');
      dot(c,0,-84,14*pulse,'#ff7948');
      dot(c,0,-84,7*pulse,bone);
    }
    return;
  }
  if (kind==='hydra') {
    for(const side of [-1,1,0]) {
      c.save();
      c.translate(side*74,0);
      c.scale(side||1,side ? .76 : 1);
      c.rotate(.05*sin(t*2+side*2));
      paint(c,'M-41 2Q-19 -33 -38 -74Q-50 -107 -14 -114L-20 -142L12 -123L39 -139L29 -112L68 -92L42 -80L18 -81Q-12 -66 40 1Z',
        fade(c,-119,6,'#5b9776','#092c35'),ink,4);
      paint(c,'M1 -106L65 -90L25 -86L18 -71L11 -84L-7 -85Z','#132628',brass,2);
      paint(c,'M12 -75Q-2 -55 22 -21M-2 -76Q-21 -54 1 -14',null,'#9acb8f',3);
      dot(c,16,-106,8,ink); dot(c,17,-106,5,'#ffcc6e');
      c.restore();
    }
    return;
  }
  if (kind==='siren') {
    for(const side of [-1,1]) {
      c.save();
      c.scale(side,1);
      c.rotate(.08*cos(3*t));
      paint(c,'M7 -45Q84 -123 142 -107L116 -76L146 -54L94 -37L113 -19L32 -20Z',
        fade(c,-115,-20,'#b9ffff','#295893'),ink,3);
      paint(c,'M18 -40L126 -96M23 -38L113 -74M30 -32L124 -54',null,'#82d6dd',2);
      c.restore();
    }
    paint(c,'M-81 -1Q-33 -33 -43 -81L-52 -129L-20 -107L0 -152L18 -108L53 -128L43 -82Q40 -35 83 -1Z',
      fade(c,-148,0,'#a5dcf0','#3f2555'),ink,4);
    paint(c,'M-34 -93L-4 -72L-27 -76Z M34 -93L4 -72L27 -76Z',bone,ink,2);
    for(let i=0;i<3;i++) {
      c.beginPath();
      c.arc(0,-47,12+(t*30+i*12)%36,0,Math.PI*2);
      c.strokeStyle='#9cebefb2'; c.lineWidth=2; c.stroke();
    }
    return;
  }
  if (kind==='eel') {
    const glow='#83ebff',body=fade(c,-118,0,'#328cae','#071126');
    for(const i of [0,1]) {
      c.save();
      c.translate(-48-i*68,0);
      c.scale(i?.64:1,i?.65:1);
      c.rotate(.048*sin(2*t+i*2));
      paint(c,'M-63 4 Q0 -151 63 4 L39 4 Q0 -98 -43 4Z',body,ink,3);
      paint(c,'M-41 -34 L-54 -65 L-30 -57 L-35 -86 L-12 -69 L-8 -101 L10 -72 L24 -83 L21 -68 Q-20 -84 -41 -34',glow,ink);
      paint(c,'M-56 4 Q0 -130 54 4',null,glow,2.7);
      c.restore();
    }
    c.rotate(.038*sin(t*2.2));
    paint(c,'M4 0 Q-36 -92 52 -118 L77 -151 L73 -116 L112 -86 L79 -87 L55 -69 L96 -68 L60 -57 L35 -77 Q14 -48 54 0Z',body,ink,4);
    paint(c,'M-3 -51 L-33 -84 L-1 -72 L-20 -105 L11 -92 L4 -130 L26 -106 M30 -98 L48 -141 L43 -115 L74 -147',glow,ink,2);
    paint(c,'M10 1 Q-22 -74 38 -99 M73 -91 Q131 -103 148 -62 M59 -92 Q114 -73 145 -78',null,glow,2);
    paint(c,'M84 -91 L82 -79 L74 -88 L67 -75 L64 -87 M82 -65 L73 -77 L74 -65',bone);
    dot(c,62,-103,8,ink); dot(c,64,-103,4,glow);
    return;
  }
  if (kind==='kraken') {
    for (const flip of [-1,1]) for (const i of [0,1,2]) {
      c.save();
      c.scale(flip,1);
      c.translate(i*33-17,2);
      c.scale(.86,1-i*.17);
      c.rotate(.083*sin(t*2+i*2+flip));
      paint(c,'M45 0 Q100 -39 80 -88 C55 -149 139 -146 109 -92 C119 -134 78 -119 96 -92 Q138 -40 72 0Z',
        fade(c,-127,0,'#be556d','#351529'),ink,3);
      for (let j=0;j<6;j++) dot(c,97+10*sin(j*.72),-84+j*12,2+j*.34,'#faaa76');
      c.restore();
    }
    paint(c,'M-69 0 Q-25 -18 -40 -72 C-62 -150 61 -150 40 -72 Q24 -18 69 0Z',
      fade(c,-128,0,'#9d3756','#300c27'),ink,4);
    paint(c,'M-41 -95 L-57 -132 L-24 -110 L-20 -145 L0 -114 L14 -156 L26 -111 L51 -130 L38 -95 Q0 -76 -41 -95Z',brass,ink,3);
    paint(c,'M-42 -72 L-12 -59 L-25 -54Z M42 -72 L12 -59 L25 -54Z',bone,ink,4);
    dot(c,0,-36,16,'#ee3d20'); dot(c,0,-36,9,bone);
    return;
  }
  c.rotate(.029*sin(t*2));
  paint(c,'M-117 1 Q-125 -52 -139 -86 Q-102 -76 -94 -35 L-71 -53 L-52 -104 L-36 -84 L-13 -145 Q7 -132 15 -92 Q87 -113 118 -56 L48 -42 L19 -29 L105 -19 L118 2Z',
    fade(c,-134,0,'#518697','#0c1b29'),ink,4);
  paint(c,'M17 -30 L57 -48 L116 -54 L58 -5 L23 -19Z','#1b0818',ink,3);
  paint(c,'M12 -76 Q-6 -56 -6 -37 M-4 -76 Q-22 -52 -18 -34 M-18 -72 Q-31 -55 -31 -36',null,ink,4);
  paint(c,'M25 -93 Q100 -168 128 -84',null,'#7fc0bb',3);
  for(let j=0;j<8;j++) {
    c.save();
    c.translate(35+9*j,-36-2.3*j);
    c.scale(1,1+.34*sin(j*2.2));
    paint(c,'M-4 0 L-3 21 L4 -4Z',bone);
    c.restore();
  }
  paint(c,'M18 -23 L72 -11 L111 -28 L117 0 L67 4 L21 -12Z','#456c75',ink,2);
  dot(c,54,-70,10,ink); dot(c,54,-70,6,'#ff8b20'); dot(c,54,-70,2,ink);
  dot(c,128,-84,13,'#f87a3a48'); dot(c,128,-84,7,'#ffe19a');
}

export function wash(c,t,speed) {
  for (let i=0;i<95;i++) {
    const f = (i*.618+t*.63)%1;
    const x = 135*sin(i*17)+f*(sin(i)*34-speed*235);
    const y = f*(12+9*cos(i)) + 2*sin(x*.08+t*3);
    c.fillStyle = 'rgba(216,251,242,'+(.78*(1-f))+')';
    c.fillRect(x,y,4+12*f,1.5+3*(1-f));
  }
}

export function wreckArt(c,t) {
  c.rotate(.25+.07*sin(t));
  paint(c,'M-64 0 L-77 -48 L-42 -39 L-36 -23 L44 -20 L56 -10 L41 -9 L55 -3 L40 7Z',ink,'#9c6743',3);
  paint(c,'M-10 -5 L-26 -96 M-43 -77 L23 -89',null,ink,6);
  paint(c,'M-34 -78 L15 -86 L19 -41 L8 -48 L4 -37 L-5 -60 L-8 -35 L-24 -52Z','#7f664b',ink);
  paint(c,'M-63 -39 L-24 -90 L44 -15',null,ink,1.4);
  for (let i=0;i<4;i++) {
    c.fillStyle = '#ffbe6b';
    c.fillRect(-59+i*12,-17,4,4);
  }
  wash(c,t,0);
}

// Painted parley for the canvas waterline. Only the signal at the top
// of the mast burns. The wanderer's raised lantern has gone dark.
export function signalArt(c,t,{model,sea}) {
  const flag=SEAS[sea].colour;
  const wood=fade(c,-39,4,'#a94628','#301326');
  const steel=fade(c,-167,0,'#627884','#182336');
  const x=model==='gate'?0:model==='stores'?69:-60;
  const y=model==='gate'?-117:model==='stores'?-105:-136;
  if(model==='gate') {
    for(const side of [-1,1]) {
      c.save();
      c.scale(side,1);
      paint(c,'M39 1L53 -140L60 -172L75 -2Z',steel,ink,4);
      paint(c,'M47 -86L51 -128L69 -125L93 -77L78 -83L83 -60L62 -85Z','#902a36',ink,2);
      paint(c,'M60 -171L69 -144H51Z',flag,brass);
      paint(c,'M42 -17L75 -19M44 -31L74 -32M49 -130L66 -131',null,brass,5);
      dot(c,54,-52,13,ink);dot(c,54,-52,10,brass);dot(c,54,-52,8,'#201b26');
      paint(c,'M54 -70Q18 -28 -3 -33M58 -141L0 -139',null,ink,6);
      paint(c,'M54 -69Q18 -27 -3 -32M58 -142L0 -140',null,brass,1.3);
      c.restore();
    }
  } else {
    c.save();
    c.translate(x,y);
    paint(c,'M0 0V130',null,ink,6);
    paint(c,'M-2 0V105',null,brass,1.4);
    c.scale(-Math.sign(x),1);
    c.rotate(.05*sin(3*t));
    paint(c,'M3 17Q24 10 58 25L43 32L52 43Q29 31 3 39Z',flag,ink,2);
    c.restore();
    if(model==='stores') {
      paint(c,'M-108 -17L97 -20L91 -1L-97 1Z',wood,ink,4);
      for(const [a,b] of [[-91,-69],[-36,-85],[14,-59]]) {
        c.save();c.translate(a,b);
        paint(c,'M0 0H57V51H0Z',wood,ink,3);
        paint(c,'M4 5L52 46M4 45L52 5M1 2H56',null,brass,3);
        paint(c,'M9 1V51M49 0V51',null,ink,5);
        dot(c,28,24,5,bone);
        c.restore();
      }
      paint(c,'M-116 -7H108',null,brass,4);
    } else {
      paint(c,'M-95 -26L-60 -109L80 -24',null,ink,2);
      paint(c,'M-4 -12L5 -52L-13 -81L-5 -88L16 -65Q37 -73 45 -45L53 -14Z',flag,ink,3);
      paint(c,'M3 -66Q7 -95 26 -95L38 -92Q32 -82 42 -61L26 -56Z',flag,ink,3);
      paint(c,'M7 -68Q19 -95 28 -71L26 -62Z',ink);
      paint(c,'M9 -64L29 -58M46 -47L12 -42',null,brass,3);
      dot(c,-11,-87,6,'#8e5439');
      paint(c,'M-23 -76Q-21 -96 -9 -85L-11 -75',null,brass,2);
      paint(c,'M-29 -71L-17 -78L-6 -71L-8 -49H-26Z','#122133',ink,3);
      paint(c,'M-29 -70H-6M-27 -49H-7',null,brass,3);
      paint(c,'M-25 -67L-13 -67L-23 -58Z','#83a7b6');
      paint(c,'M-109 -42Q0 -17 100 -47Q95 -9 58 1L-62 1Q-89 -9 -109 -42Z',wood,ink,3);
      paint(c,'M-107 -42Q0 -16 98 -47M-85 -21Q-6 -3 84 -24M34 -42L-100 5',null,brass,4);
      paint(c,'M-81 -1L-112 9',null,'#633832',9);
    }
  }
  c.save();c.translate(x,y);
  const r=58+5*sin(t*4);
  const light=c.createRadialGradient(0,0,3,0,0,r);
  light.addColorStop(0,'#ffeb7c');light.addColorStop(.32,'#ff8d2694');light.addColorStop(1,'#ff4a1800');
  dot(c,0,0,r,light);
  paint(c,'M-13 -11L0 -22L13 -11Z M-11 12H11L7 17H-7Z',brass,ink,2);
  paint(c,'M-9 -11H9L8 11H-8Z',bone,'#f88428',2);
  c.restore();
  wash(c,t,0);
  c.save();c.translate(x,4);
  c.fillStyle='#ffcb62';
  for(let j=0;j<11;j++) {
    c.globalAlpha=.65-j*.055;
    c.fillRect(-11+6*sin(j*2+t*2),j*3.1,18+8*cos(j+t),1.8);
  }
  c.restore();
}

export function cliffs(c,w,y,t,storm,offshore,region=0,inshore) {
  const near=inshore??(offshore ? .32 : 1);
  if (near<.015) return;
  const profiles=[
    ['#5f3941','#382633','#161624'],['#684032','#392830','#19161d'],
    ['#8c8395','#625d74','#33304b'],['#923c34','#562530','#210f1c'],
    ['#505263','#2b3740','#11202a'],['#553b64','#3a2d4e','#151327'],['#402f4c','#211d36','#09101f'],
  ];
  for (const side of [1,-1]) {
    c.save();
    c.translate(side === 1 ? 0 : w,y);
    c.scale(side*(side===1?.7:.43)*(.25+.75*near),near*(side===1?.77:.6));
    for (const layer of [0,1,2]) {
      const width = w*(.44-layer*.092 + side*.021);
      c.fillStyle = storm ? ['#4c4258','#322d45','#151727'][layer] : profiles[region][layer];
      c.beginPath();
      c.moveTo(0,0);
      for (let x=0;x<=width;x+=2) {
        const d = x/width;
        const rise = .39+.2*sin((15+region*2)*d+side*layer)+.09*sin(d*36+layer)+.032*sin(x*.43+cos(x*.21)*5);
        c.lineTo(x,-y*(.52+.14*layer)*(1-d)*rise);
      }
      c.lineTo(width,0);
      c.fill();
    }
    if (region===2 && near>.4) {
      c.scale(w/1350,y/180);
      paint(c,'M0 -64L38 -82L49 -63L101 -71L106 -30L160 -34L185 0H0Z','#98c5d7');
      paint(c,'M0 -64L38 -82L49 -63L101 -71L89 -49L35 -53L22 -19Z','#cde5e9');
    } else if (region===3 && near>.4) {
      c.scale(w/1350,y/180);
      paint(c,'M0 0L30 -59L51 -48L56 -93L66 -96L71 -43L77 -74L92 -76L102 -40L194 0Z','#392734');
      for(let i=0;i<6;i++) dot(c,44+i*11,-27,2,'#ffad57');
    } else if (side === 1 && near>.55) {
      c.translate(w*.104,0);
      const s = y/170;
      c.scale(s,s);
      paint(c,'M-12 -9 L-6 -80 L-10 -83 L-8 -96 L0 -104 L9 -96 L10 -83 L6 -80 L13 -9Z','#253643');
      dot(c,0,-89,12,'#ffbc553a');
      dot(c,0,-89,5+sin(t),bone);
    }
    c.restore();
  }
  if (!storm && inshore>.25) {
    // A flock wheels over the headland. Keep clear of the enemy title.
    for (let i=0;i<6;i++) {
      const a=t*.31+i*2.37;
      const x=w*(.32+.069*sin(a)+.012*cos(i));
      const v=y*(1-near*(.46+.18*cos(a)+.12*sin(i*4)));
      const tilt=sin(a*.81)*.31;
      const wing=2.3+2.8*sin(i*1.3+t*4.8);
      const k=Math.min(w/820,y/126)*near*(.55+.22*cos(a));
      c.save();
      c.translate(x,v);
      c.rotate(tilt);
      c.scale(k,k);
      c.beginPath();
      c.moveTo(-10,-wing);
      c.quadraticCurveTo(-5,-6,0,0);
      c.quadraticCurveTo(5,-6,10,-wing);
      c.strokeStyle='#253746';
      c.lineWidth=2.1;
      c.stroke();
      c.restore();
    }
  }
}
