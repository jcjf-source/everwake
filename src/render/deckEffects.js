import { bloom } from './shotArt.js';

const {sin,cos,PI}=Math;
const clamp=x=>Math.max(0,Math.min(1,x));

// Persistent signals are tied to the battle, so a reload shows the same
// smouldering deck or muffled guns without replaying a previous blast.
export function signalFire(c,b,x,h,step,t) {
  if (b.fire) {
    const px=x(b.enemy);
    const r=Math.min(step,h*.18);
    for (let i=0;i<22;i++) {
      const u=(i*.3819+t*(.99+.19*sin(i)))%1;
      const ox=.82*sin(i*2.72);
      const rise=u*(.31+.74*(.5+.5*sin(i*3.2)));
      const dx=px+r*(ox-.23*rise);
      const y=.351*h-r*rise;
      bloom(c,dx,y,(1-u)*r*.29,'#ff5916',.55);
      c.fillStyle=i%3?'#ffca68':'#ff6536';
      c.fillRect(dx,y,(1-u)*3,(1-u)*6);
    }
  }
  if(b.muffled) {
    const r=Math.min(step,h*.21);
    const px=x(b.pos),py=h*.763;
    for(const side of [1,-1]) for(let i=0;i<4;i++) {
      bloom(c,px+r*(i+.26)*.15*side,py+sin(i+t)*r*.019,r*.107,'#5ff3eb',.8);
    }
  }
}

function veil(c,x,y,r,p,ink) {
  c.save();
  for(let i=0;i<20;i++) {
    const d=(.18+p*.54)*r;
    const px=x+r*(.65+1.03*p)*sin(7.62*i)-p*p*r*.63;
    const py=y-r*(.05+p*(.16+.52*(.5+.5*cos(i*4.32))));
    const g=c.createRadialGradient(px,py,0,px,py,d);
    const tone=ink?'#150d23':'#b6d1d7';
    g.addColorStop(0,tone+'df');
    g.addColorStop(.4,tone+'66');
    g.addColorStop(1,tone+'00');
    c.globalAlpha=sin(PI*p)**.75;
    c.fillStyle=g;
    c.fillRect(px-d,py-d,d*2,d*2);
  }
  c.restore();
}

function shield(c,x,y,r,p) {
  c.save();
  c.globalAlpha=sin(PI*p);
  const radius=(.42+p*.2)*r;
  const g=c.createRadialGradient(x,y,.17*radius,x,y,radius);
  g.addColorStop(0,'#6edcf600');
  g.addColorStop(.81,'#67b5d627');
  g.addColorStop(1,'#adfff69c');
  c.fillStyle=g;c.strokeStyle='#bcfaff';
  c.lineWidth=.02*r;
  c.beginPath();
  c.arc(x,y,radius,-PI*.92,-PI*.08);
  c.fill(); c.stroke();
  c.restore();
}

function mending(c,x,y,r,p,felt) {
  c.save();
  for(let i=0;i<12;i++) {
    const u=(i*.316+p)%1;
    const px=x+r*sin(i*3.65+p*.42)*.74;
    const py=y-r*u*.71;
    c.globalAlpha=sin(u*PI)*sin(p*PI);
    const size=r*(.021+.036*(.5+.5*cos(i*4)));
    c.fillStyle=felt?'#b6fff7':'#fff2b8';
    c.fillRect(px-size,py-1,size*2,2);
    if(!felt) c.fillRect(px-1,py-size,2,size*2);
    bloom(c,px,py,size*3.1,felt?'#62d9e2':'#f7ae4a');
  }
  c.restore();
}

function readout(c,text,x,y,step,p,ink) {
  const size=Math.min(23,Math.max(13,step*.157));
  c.save();
  c.globalAlpha=clamp((1-p)*3.8)*clamp(p*18);
  c.translate(x,y-size*1.65*(1-(1-p)**3));
  c.textAlign='center'; c.textBaseline='middle';
  c.lineJoin='round'; c.lineWidth=Math.max(3.2,size*.24);
  c.font='bold '+size+'px system-ui,sans-serif';
  c.strokeStyle='#160d18';
  c.fillStyle=ink;
  c.strokeText(text,0,0); c.fillText(text,0,0);
  c.restore();
}

export function deckEffect(c,fx,x,h,step,age) {
  const p=clamp(age/.94);
  const r=Math.min(step,h*.28);
  const px=x(fx.target);
  const y=.811*h;
  if(fx.style==='mist'||fx.style==='ink') veil(c,px,y,r,p,fx.style==='ink');
  if(fx.style==='mend'||fx.style==='muffle') mending(c,px,y,r,p,fx.style==='muffle');
  if(fx.style==='brace') {
    for (const offset of [-1,0,1]) shield(c,px+offset*step,y,r,p);
  }
  const mark=clamp((age-.26)/.94);
  if (mark<=0 || mark>=1) return;
  if(fx.hit) {
    const text=(fx.direct?'◆ ':'')+'−'+fx.hit;
    readout(c,text,x(fx.enemy),h*.406,step,mark,fx.shatters?'#ffb171':fx.direct?'#d3ffea':'#ffe7b3');
  }
  if(fx.loss) readout(c,'−'+fx.loss,x(fx.target),h*.752,step,mark,'#ffa589');
}
