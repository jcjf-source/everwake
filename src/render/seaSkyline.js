import { createRng } from '../core/rng.js';
import { ANCHOR_RUNES, PILLARS, chainsHeld } from '../data/anchors.js';
import { ANCHORS } from './reachSky.js';

const { sin, cos, PI } = Math;

// One slow discharge, seen first across the clouds and then on the wave
// faces. No full-screen flash. The static composition uses time zero.
export function lightningAt(t, storm) {
  const pulse = (.5 + .5 * cos(t * 1.06)) ** 7;
  return .11 + .19 * storm + (.45 + .22 * storm) * pulse;
}

function line(c, a, b, ink, width) {
  c.beginPath();
  c.moveTo(...a);
  c.lineTo(...b);
  c.strokeStyle = ink;
  c.lineWidth = width;
  c.stroke();
}

function glow(c, x, y, r, colour) {
  const g = c.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,colour+'e0');
  g.addColorStop(.24,colour+'63');
  g.addColorStop(1,colour+'00');
  c.fillStyle = g;
  c.fillRect(x-r,y-r,2*r,2*r);
}

// Cached point strips. Bolt paths never flicker or change during a pulse.
function strike(seed) {
  const rnd = createRng(seed).next;
  const forks = [];
  function branch(x,y,dx,dy,depth) {
    const steps = depth ? 6 : 14;
    const points = [[x,y]];
    for (let i=1;i<=steps;i++) {
      x += dx/steps + (rnd()-.5)*dy*.177;
      y += dy/steps*(.63+.74*rnd());
      points.push([x,y]);
      if (depth<2 && i>=2 && i<steps-1 && (i===3 || rnd()<.21))
        branch(x,y,(i%2?1:-1)*dy*(.13+.3*rnd()),dy*(.22+rnd()*.4),depth+1);
    }
    forks.push({depth,points});
  }
  branch(0,0,seed%2 ? -19 : 14,100,0);
  return forks;
}
const discharges = [strike(613),strike(158),strike(881)];

export function stormFront(c,w,y,t,flash) {
  c.save();
  c.beginPath();
  c.rect(0,0,w,y);
  c.clip();
  c.globalCompositeOperation='lighter';
  discharges.forEach((arcs,i)=>{
    const x=w*(.545+i*.202);
    const length=y*[.49,.68,.58][i];
    const start=y-length;
    c.save();
    c.translate(x,start);
    c.scale(length/100,length/100);
    c.globalAlpha=Math.min(1,flash*(i===1?1.42:.5+.45*sin(t*.96+i)**2));
    glow(c,0,0,43,'#647ec3');
    glow(c,0,0,12,'#a5b9ff');
    for (const {depth,points} of arcs) {
      c.beginPath();
      c.moveTo(...points[0]);
      for (let n=1;n<points.length;n++) c.lineTo(...points[n]);
      if (!depth) {
        c.strokeStyle='#517aff61';
        c.lineWidth=6;
        c.stroke();
      }
      c.strokeStyle=depth?'#aab8ff':'#f3f5ff';
      c.lineWidth=depth===0?1.62:depth===1? .76:.36;
      c.stroke();
    }
    c.restore();
  });
  c.restore();
}

// The profile, lean, collar and glyph come from the actual lookout models.
// Detail decreases with distance so the towers stay readable below 40 px.
function pillar(c, index, x, y, height, held, t, air) {
  const model=ANCHORS[index];
  const unit=height/model.height;
  const r=model.radius*unit;
  const collar=model.collar*unit;
  const a=Math.atan(model.lean);
  c.save();
  c.translate(x,y);
  // An angled foundation disappears behind a horizontal waterline.
  c.beginPath();
  c.rect(-height,-height*1.1,2*height,height*1.1);
  c.clip();
  c.rotate(a);
  c.globalAlpha=air;
  function face(colour,...points) {
    c.beginPath();
    for(const [u,v] of points) c.lineTo(u*r,-v*height);
    c.closePath();
    c.fillStyle=colour;
    c.fill();
  }
  face('#141220',[-1,-.055],[-.66,.94],[0,1],[.66,.94],[1,-.055]);
  face('#28202c',[-.65,-.054],[-.43,.935],[.4,.923],[.59,-.054]);
  face('#191624',[-.64,-.054],[.4,.923],[.59,-.054]);
  face('#703033',[-1,-.054],[-.66,.94],[-.42,.94],[-.68,-.054]);
  face('#814239',[-.67,.94],[0,1],[-.42,.94]);
  face('#453f58',[0,1],[.66,.94],[.4,.924]);
  face('#484160',[.4,.924],[.66,.94],[1,-.054],[.67,-.054]);
  face('#332c45',[.4,.924],[1,-.054],[.67,-.054]);
  line(c,[-r,.05*height],[-.66*r,-height*.94],'#ff965966',.65);
  line(c,[r,.05*height],[.66*r,-height*.94],'#abb4ff9a',.8);
  c.save();
  c.translate(0,-collar);
  c.fillStyle='#16101d';
  c.fillRect(-r,-r*.3,2*r,.6*r);
  c.fillStyle='#492d38';
  c.fillRect(-r,-r*.24,2*r,.405*r);
  line(c,[-r,-r*.27],[r,-r*.27],'#ae847f',.67);
  for(const side of [-1,1]) {
    c.fillStyle=side<0?'#8b493f':'#5b5264';
    c.fillRect(r*(side<0?-1:.66),-r*.24,r*.34,r*.45);
    c.fillStyle='#160e18';
    c.beginPath();
    c.arc(side*r*.42,0,r*.105,0,PI*2);
    c.fill();
  }
  c.restore();
  c.translate(0,-(collar+height)/2+r*.14);
  if (held) {
    c.globalAlpha=air*(.68+.12*sin(t*1.3+index));
    glow(c,0,0,r*.94,'#e33a15');
  }
  c.globalAlpha=air;
  for (const [x0,y0,x1,y1] of ANCHOR_RUNES[index]) {
    const p=[x0*r,-y0*r],q=[x1*r,-y1*r];
    line(c,p,q,'#130b15',Math.max(1.9,r*.17));
    line(c,p,q,held===2?'#ffb262':held?'#ff6528':'#8297bd',Math.max(.95,r*.084));
  }
  c.restore();
  return [x+sin(a)*collar,y-cos(a)*collar];
}

function cable(c, from, to, radius, cut, alpha) {
  const [x,y]=from;
  const dx=to[0]-x, dy=to[1]-y;
  const sag=dy*(cut?1.05:.42);
  const length=Math.hypot(dx,dy);
  const pitch=Math.max(2.4,radius*.255);
  const count=Math.ceil(length/pitch);
  const last=cut?Math.max(1,Math.floor(count*.21)):count;
  c.save();
  c.globalAlpha=alpha;
  for (let i=0;i<last;i++) {
    const v=(i+.5)/count;
    const slope=dy+sag*(1-2*v);
    const atX=x+dx*v;
    const atY=y+dy*v+sag*v*(1-v);
    const a=Math.atan2(slope,dx);
    c.beginPath();
    c.ellipse(atX,atY,pitch*.83,pitch*(i%2? .21:.46),a,0,2*PI);
    c.lineWidth=pitch*.31;
    c.strokeStyle='#17101d';
    c.stroke();
    c.beginPath();
    c.ellipse(atX,atY,pitch*.82,pitch*(i%2? .22:.47),a,-a-PI*.88,-a-PI*.46);
    c.lineWidth=pitch*.14;
    c.strokeStyle='#947677';
    c.stroke();
  }
  c.restore();
}

function spray(c,x,y,r,t) {
  c.save();
  c.globalCompositeOperation='lighter';
  for(let i=1;i<=38;i++) {
    const p=(i*.724+t*.55)%1;
    const side=i%2?1:-1;
    const h=sin(p*PI)*r*(.4+.35*cos(1.9*i));
    const px=x+side*r*(.71+.93*p+.23*sin(5*i));
    c.globalAlpha=(1-p)*.46;
    line(c,[px,y-h],[px+side*r*.054,y-h+r*.162],'#95bceb',.38+r*.021);
  }
  for(let i=0;i<24;i++) {
    const p=(i*.579+t*.24)%1;
    const dx=r*(i%2?1:-1)*(.77+.58*sin(5*i)+.82*p);
    const py=y+r*(.18*p+.044*sin(i*4));
    c.globalAlpha=.35*(1-p);
    line(c,[x+dx-r*.33,py],[x+dx+r*.33,py],'#e6dcff',.8);
  }
  c.globalAlpha=.53;
  c.scale(1,.17);
  glow(c,x,y/.17,2.38*r,'#b7d7ff');
  c.restore();
}

// The same six seals read as a small gold compass on the paper chart.
function arch(c,x,y,r) {
  c.save();
  c.translate(x,y);
  c.scale(r,r);
  const g=c.createRadialGradient(0,.14,0,0,0,1);
  g.addColorStop(0,'#ecfafa');
  g.addColorStop(.2,'#399396');
  g.addColorStop(.72,'#0d1b33');
  g.addColorStop(1,'#a6ffff');
  c.beginPath();
  c.arc(0,0,1,0,2*PI);
  c.fillStyle=g;
  c.fill();
  for (const [width,ink] of [[.32,'#161323'],[.19,'#896044'],[.13,'#221e30'],[.025,'#eece83']]) {
    c.lineWidth=width;
    c.strokeStyle=ink;
    c.stroke();
  }
  for (const side of [-1,1]) {
    for (let i=0;i<3;i++) {
      const x=side*(1.18+i*.18);
      line(c,[x,.93],[x,-.55+i*.24],'#19182b',.19);
      line(c,[x,.69],[x,-.55+i*.24],'#81604e',.047);
      c.fillStyle='#ffa967';
      c.fillRect(x-.042,-.417+i*.24,.084,.062);
    }
  }
  for (let i=0;i<6;i++) {
    const a=(i-2.5)*PI/5.75;
    const x=sin(a), y=-cos(a);
    line(c,[x*.89,y*.89],[x*1.36,y*1.36],'#19182b',.11);
    c.fillStyle='#ffde95';
    c.fillRect(x-.06,y-.06,.12,.12);
  }
  for (let i=0;i<9;i++) {
    const d=.07+.066*i;
    line(c,[-d,.23+.11*i],[d,.23+.11*i],i%2?'#19182b':'#5b4741',.125);
  }
  glow(c,0,.09,.45,'#b6e9ff');
  c.restore();
}

// Distant and through spray from the quay. Break the skyline as the
// player crosses the deep. The eye below the chains keeps its bearings.
export function skylineLayout(w,y,approach) {
  const centre=w*.763;
  const span=Math.min(w*.302,y*(1.39+approach*.56));
  const height=Math.min(y*(.807+.494*approach),w*.198);
  const lip=y*(1.06+.135*approach);
  const air=.82+.18*approach;
  const towers=ANCHORS.map((model,i)=>{
    const x=centre+span*[-.49,.088,.49][i];
    const base=y+(lip-y)*[.53,.24,.79][i];
    const size=height*[1,.886,1.078][i];
    return {x,base,size,lean:model.lean,r:size*model.radius/model.height};
  });
  return {centre, span, lip, towers, air, approach};
}

export function seaSkyline(c,w,y,t,flash,layout,chains=0,finished=false) {
  stormFront(c,w,y,t,flash);
  const {centre,span,lip,towers,air,approach}=layout;
  const outlets=[];
  for(const i of [1,0,2]) {
    const {x,base,size,r}=towers[i];
    const held=chainsHeld(chains,i);
    const collar=pillar(c,i,x,base,size,held,t,air-(i===1 ? .15 : 0));
    spray(c,x,base,r,t+i);
    outlets.push({i,collar,r,held});
  }
  // The centre is a black throat with only the outer wall catching light.
  c.save();
  c.translate(centre,lip);
  c.scale(span*(.164+.126*approach),span*(.029+.033*approach));
  if (!finished) {
    const g=c.createRadialGradient(0,0,0,0,0,1.19);
    for (const [at,colour] of [[0,'#01010a'],[.46,'#0a000c'],[.647,'#971333'],[.78,'#ed5765bd'],[1,'#82133400']])
      g.addColorStop(at,colour);
    c.fillStyle=g;
    c.fillRect(-1.2,-1.2,2.4,2.4);
    for(let j=0;j<29;j++) {
      const a=t*(.51+.17*(j%4))+5.17*j;
      c.beginPath();
      c.arc(0,0,.86+.18*sin(j*5.5+t*.7),a,a+.285);
      c.lineWidth=.055;
      c.strokeStyle=j%3?'#ff82969b':'#fff3cebd';
      c.stroke();
    }
  } else glow(c,0,0,1.4,'#95eaff');
  c.restore();
  if(finished) arch(c,centre-span*.074,lip-span*.117,span*.122);
  for(const {i,collar,r,held} of outlets) {
    for(let j=0;j<2;j++) {
      const offset=(j-.5)*r*.91;
      cable(c,[collar[0]+offset,collar[1]],[centre+span*((i-1)*.033)+offset*.41,lip],
        r,j>=held,air);
    }
  }
}

// The unaccelerated view uses the same horizon, storm, bindings and sun.
// Vary the paths of both lights with the advancing ridges.
export function paintedSea(c,w,h,horizon,t,storm,finished) {
  const y=h*horizon;
  const sky=c.createLinearGradient(0,0,0,y);
  sky.addColorStop(0,finished?'#152137':'#171421');
  sky.addColorStop(.73,storm?'#362c48':finished?'#7a8195':'#6b3740');
  sky.addColorStop(1,finished?'#ffce8c':'#ab5451');
  c.fillStyle=sky;
  c.fillRect(0,0,w,y);
  // Several sloping shelves of storm cloud, shaded at their folds.
  for (let tier=0;tier<5;tier++) {
    const row=tier*.148;
    const count=20;
    for (let i=0;i<count;i++) {
      const edge=k=>[w*k/count,y*(row+.13+.09*sin(k*.92+tier*2+t*.067)+.069*sin(k*2.9+tier))];
      const a=edge(i),b=edge(i+1);
      c.fillStyle=i%2?'#1d162628':'#351c311c';
      c.beginPath();
      c.moveTo(...a);
      c.lineTo(...b);
      c.lineTo(b[0]+y*.07,0);
      c.lineTo(a[0]+y*.07,0);
      c.fill();
    }
  }
  const sx=.197*w,sy=y-.119*h;
  glow(c,w*.755,sy,.32*h,'#939be9');
  glow(c,sx,sy,.29*h,finished?'#ffdf96':'#f36024');
  glow(c,sx,sy,.13*h,'#ffc45f');
  c.save();
  c.translate(sx,sy);
  for(let i=0;i<108;i++) {
    c.rotate(2*PI/108);
    const r=h*(.074+.015*cos(t+i*2.7));
    line(c,[h*.055,0],[r,0],'#ff943733',1.4);
  }
  c.beginPath();
  c.arc(0,0,h*.056,0,2*PI);
  c.fillStyle=finished?'#ffe9ae':'#291416';
  c.fill();
  c.strokeStyle='#ffae63';
  c.lineWidth=1.3;
  c.stroke();
  c.restore();
  const g=c.createLinearGradient(0,y,0,h);
  g.addColorStop(0,storm?'#5c455e':finished?'#cb987a':'#873839');
  g.addColorStop(.33,finished?'#23536a':'#51192a');
  g.addColorStop(1,'#0a0c20');
  c.fillStyle=g;
  c.fillRect(0,y,w,h);
  for (let i=1;i<74;i++) {
    const d=i/73;
    c.beginPath();
    for (let x=0;x<=w+8;x+=8) {
      const p=x/(d*45)+i*4;
      c.lineTo(x,y+h*(1-horizon)*d*d+(sin(p-t)+cos(p*.41+t*1.1))*9*d);
    }
    c.strokeStyle=i%4?'#09091e65':'#edc3bd53';
    c.lineWidth=1+d*3;
    c.stroke();
    if (i%3) {
      for (const side of [0,1]) {
        const x=w*(side ? .755 : .197)+sin(i*2.43+t)*h*.102*d;
        const py=y+h*(1-horizon)*d*d+d*8*sin(t+2*i);
        const length=h*(.05+d*.05)*(.6+.54*cos(2*i));
        line(c,[x-length,py],[x+length,py],side?'#b4deff79':'#ffb57986',.8+1.86*d);
      }
    }
  }
}

// On the paper chart the spires are compact symbols. On the unaccelerated
// walking and sailing maps use their full height, under routes and labels.
export function drawEye(c,project,ship,chart=false,t=0) {
  const centre=project(0,0);
  const size=project(1,0).x-centre.x;
  if (!(size>0) || !Number.isFinite(size)) return;
  const {finished,chains}=ship;
  c.save();
  c.translate(centre.x,centre.y);
  c.scale(size,project(0,1).y-centre.y);
  const g=c.createRadialGradient(0,0,0,0,0,19.8);
  const colours=finished?['#82d9e2','#397d8b','#182a4a']:['#07030d','#b52537','#301531'];
  g.addColorStop(0,colours[0]);
  g.addColorStop(.21,colours[0]);
  g.addColorStop(.27,colours[1]);
  g.addColorStop(.52,colours[2]);
  g.addColorStop(1,'#1c0a2200');
  c.fillStyle=g;
  c.fillRect(-20,-20,40,40);
  for(let i=0;i<74;i++) {
    const r=4.4+i*.175;
    const a=i*4.17+t*(7/r);
    c.beginPath();
    for(let j=0;j<=16;j++) {
      const d=r+.021*j;
      c.lineTo(d*cos(a+j*.05),d*sin(a+j*.05));
    }
    c.strokeStyle=finished?'#b1eaf051':i%3?'#fc756841':'#957aa545';
    c.lineWidth=.12+i%4*.069;
    c.stroke();
  }
  c.restore();
  const cables=[];
  for (const i of [1,2,0]) {
    const {x,z,height}=PILLARS[i];
    const foot=project(x,z);
    const h=chart?size*7:foot.y-project(x,z,height).y;
    if (!(h>0)) continue;
    const held=chainsHeld(chains,i);
    const from=pillar(c,i,foot.x,foot.y,h,held,t,1);
    cables.push({from,held});
  }
  for(const {from,held} of cables) for(let j=0;j<2;j++) {
    const dx=(j-.5)*size*(chart ? .66 : 1.2);
    const end=[centre.x+dx,centre.y+dx*.39];
    if(chart) {
      if (j<held) line(c,[from[0]+dx,from[1]],end,'#cd988b',Math.max(.6,size*.22));
    } else {
      cable(c,[from[0]+dx,from[1]],end,size*2.08,j>=held,.97);
    }
  }
  if(finished) arch(c,centre.x,centre.y-size*1.99,size*(chart?3.8:3.3));
}
