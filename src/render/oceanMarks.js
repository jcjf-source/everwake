/** Marks drawn in the plane of the sea. The atlas and the helm project
 * the same streams, teeth and incoming fronts at different scales. */
import { hexDistance } from '../world/hex.js';
import { offsetAt, heading } from './oceanWeather.js';
import { washOf } from '../world/seaLife.js';

const tau=2*Math.PI;
const {sin,cos}=Math;
const mint='#b7ffeb',hot='#ff9d70';
function bed(c,xy,at) {
  const p=xy(at),x=xy(offsetAt(at,1,0)),y=xy(offsetAt(at,0,1));
  c.save();
  c.transform(x.x-p.x,x.y-p.y,y.x-p.x,y.y-p.y,p.x,p.y);
  return Math.max(1,Math.hypot(x.x-p.x,x.y-p.y));
}
function stain(c,r,stops) {
  const glow=c.createRadialGradient(0,0,0,0,0,r);
  for(const [at,colour] of stops) glow.addColorStop(at,colour);
  c.fillStyle=glow;
  c.fillRect(-r,-r,2*r,2*r);
}
function arc(c,r,a,b,stroke,width) {
  c.beginPath();c.arc(0,0,r,a,b);
  c.strokeStyle=stroke;c.lineWidth=width;c.stroke();
}

function spiral(c,xy,{at,spin},time,atlas) {
  const size=bed(c,xy,at);
  c.scale(1,spin);
  stain(c,2.9,[[0,'#030714'],[.18,'#0a0519f8'],[.37,'#39142ae9'],[.55,'#5d2530a8'],[.77,'#116f6948'],[1,'#14736b00']]);
  // Each stream fans out as it leaves the throat. Those that start nearer the
  // centre turn faster, but each turns as one piece: a speed that varied along
  // a stream wound it tighter for as long as the page was open, until it was a
  // tangle of straight chords that was also slow to draw.
  const strips=atlas?12:56;
  for(let i=0;i<strips;i++) {
    const r0=.28+((i*17)%43)/23;
    const length=atlas?9:22;
    const span=atlas?1.34:.27+.62*(.5+.5*cos(i*19));
    const turn=i*2.39996+time*(.19+.16/r0);
    c.beginPath();
    for(let j=0;j<=length;j++) {
      const r=r0+j*span/length;
      const angle=2.46*Math.log(r)+turn;
      const dist=r+.026*sin(angle*5+i)+.017*sin(12*angle);
      c.lineTo(cos(angle)*dist,sin(angle)*dist);
    }
    c.strokeStyle=i%7===0?'#fff0caea':i%3?'#85f9e5ae':'#193040b3';
    c.lineWidth=atlas?1/size:.013+.024*(.5+.5*sin(i*17));
    c.stroke();
  }
  if(!atlas) {
    for(let i=0;i<142;i++) {
      const r=.48+(i%53)*.039,angle=i*26.77+time*(.38+.18/r);
      arc(c,r+.08*sin(4*angle),angle,angle+.061+.055*sin(i),i%4?'#bdffead1':'#fdf4c7cf',.012);
    }
  }
  // The shallow amber break encloses the ring where the hull is at risk.
  for(let i=0;i<15;i++) arc(c,1.39,i*tau/15+.09,(i+1)*tau/15,hot,Math.max(.026,1/size));
  stain(c,.82,[[0,'#04030a'],[.58,'#090518fc'],[.83,'#3e10259e'],[1,'#c8263400']]);
  for(let i=0;i<4;i++) {
    const a=i*Math.PI*.5+time;
    arc(c,.59+.035*sin(time+i),a,a+1.24,'#ff9876bd',.038);
  }
  c.restore();
}

function stream(c,xy,{at,u,v,plain},time,atlas) {
  const size=bed(c,xy,at);
  c.rotate(Math.atan2(v,u));
  const length=atlas?Math.min(.72,7/size):.38;
  c.lineWidth=Math.max(.025,1.6/size);
  c.strokeStyle=atlas?'#84ffe5d9':'#acffeabb';
  for(const sign of [-1,1]) {
    const x=(sign*.24+.18*sin(time*1.86))*length;
    c.beginPath();
    c.moveTo(x-length*.42,-length*.42);c.lineTo(x,0);c.lineTo(x-length*.42,length*.42);
    c.stroke();
  }
  if(!atlas && !plain && size>16) for(let i=0;i<6;i++) {
    const x=((time*.7+i*1.63)%2)-1;
    const y=(i%2?-1:1)*(.21+i*.05);
    c.strokeStyle='rgba(153,244,231,'+(.48*(1-x*x))+')';
    c.lineWidth=.019;
    c.beginPath();c.moveTo(x,y);c.lineTo(x+.27+.18*sin(3*i),y+.026*sin(3*x));c.stroke();
  }
  c.restore();
}

function darkBack(c,xy,shadow,t,quiet,wash) {
  const size=bed(c,xy,shadow.at);
  c.rotate(heading(shadow));
  // Swell radiates from the head. The longer shape behind it is submerged.
  stain(c,wash+.8,[[0,'#02051695'],[.54,'#06091981'],[.83,'#6fffea33'],[1,'#235d6200']]);
  for(let side=0;side<2;side++) {
    c.save();c.scale(1,side?-1:1);
    c.beginPath();c.moveTo(1.72,0);
    c.bezierCurveTo(1.54,-.93,.88,-1.06,.17,-1.06);
    c.quadraticCurveTo(-.45,-1.85,-2.12,-2.35);
    c.quadraticCurveTo(-1.25,-1.48,-1.62,-.89);
    c.bezierCurveTo(-2.5,-.63,-3.35,-.63,-4.86,-1.28);
    c.quadraticCurveTo(-4.24,-.55,-5.4,0);
    c.fillStyle='#030818c2';c.fill();
    for(let i=0;i<6;i++) {
      const x=.2-i*.57,y=-.86+i*.11;
      c.beginPath();c.moveTo(x+.08,y);c.lineTo(x-.7,y-.67);c.lineTo(x-.29,y+.23);
      c.fillStyle='#071427b3';c.fill();
    }
    for(let i=0;i<4;i++) {
      c.fillStyle='#73e3dc';c.beginPath();
      c.ellipse(1.14-i*.18,-.44-i*.12,.088,.04,-.69,0,tau);c.fill();
    }
    for(let i=0;i<4;i++) arc(c,1.86+i*.23+.08*sin(t+i),-.91-i*.18,-.13, '#c3fff794',.033);
    c.restore();
  }
  c.setLineDash([.2,.16]);
  arc(c,wash,0,tau,quiet?mint:hot,Math.max(.028,1.2/size));
  c.restore();
}

let rainVeil;
function cloud() {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=64;
  const c=canvas.getContext('2d');
  c.translate(32,32);
  stain(c,32,[[0,'#151536c4'],[.43,'#29234d8a'],[1,'#23345700']]);
  return canvas;
}
function weather(c,xy,field,size,time,visible,atlas) {
  if(!atlas) for(const cell of field.storm) {
    if(!visible(xy(cell.at),size*3)) continue;
    bed(c,xy,cell.at);
    c.globalAlpha=.64;
    c.drawImage(rainVeil??=cloud(),-1.47,-1.47,2.94,2.94);
    c.restore();
  }
  for(const {at} of field.peaks) {
    const p=xy(at);
    if(!visible(p,3*size)) continue;
    c.save();c.translate(p.x,p.y);
    const pulse=.5+.5*sin(2*time+at.q);
    const k=atlas?1:Math.max(.94,Math.min(2,size/22));
    c.scale(k,k);
    stain(c,32+10*pulse,[[0,'#92aaff98'],[1,'#8874ff00']]);
    c.beginPath();c.moveTo(5,-11);c.lineTo(-7,1);c.lineTo(-1,1);c.lineTo(-4,11);c.lineTo(8,-3);c.lineTo(2,-3);c.closePath();
    c.strokeStyle='#241f3e';c.lineWidth=3;c.stroke();c.fillStyle='#f1e6ff';c.fill();
    c.restore();
  }
  if(!atlas) {
    c.beginPath();
    for(const {at} of field.storm) {
      const p=xy(at);
      if(!visible(p,size*2)) continue;
      for(let i=0;i<7;i++) {
        const x=p.x+Math.sin(at.q+i*3.6)*size*.81;
        const y=p.y+(((time*1.48+i*1.256+at.r*.631+116)%1)-.5)*size*1.35;
        c.moveTo(x,y);c.lineTo(x-3,y+8);
      }
    }
    c.strokeStyle='#c0cbff71';c.lineWidth=1.05;c.stroke();
  }
}

export function drawWater(c,xy,field,s,size,time,visible,atlas=false) {
  if(!field) return;
  c.save();
  c.lineCap=c.lineJoin='round';
  weather(c,xy,field,size,time,visible,atlas);
  for(const eye of field.pools) {
    if(visible(xy(eye.at),size*6)) spiral(c,xy,eye,time,atlas);
  }
  if(size>4) for(const a of field.arrows) {
    if(visible(xy(a.at),size) && hexDistance(a.at,s.at)>0) stream(c,xy,a,time,atlas);
  }
  if(field.shadow && (atlas || hexDistance(field.shadow.at,s.at)<=36) && visible(xy(field.shadow.at),size*10))
    darkBack(c,xy,field.shadow,time,s.quiet,washOf(s));
  c.restore();
}

export function drawRisks(c,xy,hazards,done=0) {
  if(!hazards?.length) return;
  c.save();
  c.textAlign='center';c.textBaseline='middle';c.font='bold 13px "Plus Jakarta Sans", sans-serif';
  for(const h of hazards) {
    if(h.in<=done) continue;
    const {x,y}=xy(h.at);
    c.beginPath();c.arc(x,y,13,0,tau);
    c.lineWidth=2;c.fillStyle='#501825';c.fill();c.strokeStyle=hot;c.stroke();
    c.fillStyle='#ffe5c0';c.fillText('−'+h.harm,x,y);
  }
  c.restore();
}
