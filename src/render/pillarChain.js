/** A weighted length of one of the six broken chains. The lit seams
 * stay on the original lane even when the captain turns or moves. */
const {cos,sin,PI}=Math;
const clamp=x=>Math.max(0,Math.min(1,x));

function shackle(c,size,y,bright,edge) {
  c.save();
  c.translate(0,y);
  c.scale(size,size);
  c.beginPath();
  c.ellipse(0,0,edge?.085:.236,.407,0,0,PI*2);
  c.strokeStyle='#120b22';
  c.lineWidth=.24;
  c.stroke();
  c.strokeStyle=bright?'#e987da':'#685080';
  c.lineWidth=.153;
  c.stroke();
  c.beginPath();
  c.ellipse(.016,0,edge?.082:.228,.414,0,PI*.61,PI*1.77);
  c.strokeStyle=bright?'#fff9d7':'#e6c5ff';
  c.lineWidth=.05;
  c.stroke();
  c.restore();
}

function weight(c,iron) {
  const hot=iron.rang;
  c.beginPath();
  c.moveTo(0,-.18);
  for(let i=1;i<=16;i++) {
    const a=i*PI/8;
    const r=i%2?.55:.32;
    c.lineTo(r*sin(a),-r*cos(a));
  }
  c.closePath();
  c.fillStyle='#221631';
  c.fill();
  c.lineWidth=.058;
  c.strokeStyle=hot?'#ffce99':'#c286ef';
  c.stroke();
  c.beginPath();
  c.arc(0,0,.32,0,PI*2);
  c.fillStyle=hot?'#9d254f':'#53346e';
  c.fill();
  c.strokeStyle='#170b21';
  c.stroke();
  c.beginPath();
  c.arc(0,0,.197,0,PI*2);
  c.strokeStyle=hot?'#fff1ba':'#f4cbff';
  c.stroke();
  c.fillStyle=c.strokeStyle;
  c.fillRect(-.04,-.102,.08,.204);
}

export function fallingChain(c,x,h,step,t,iron,age=null) {
  if(!iron) return;
  const falling=age!=null;
  const drop=falling?clamp(age/.36)**2:0;
  const surge=falling?clamp((age-.33)/.49):0;
  const light=iron.rang?'#ffadce':'#d898ff';
  const size=Math.min(step*.43,h*.105);
  const bottom=h*(.54+.28*drop);
  const off=step*.312*(1-drop);
  c.save();
  c.translate(x,0);
  c.globalAlpha=1-surge;
  if (!falling) {
    const g=c.createLinearGradient(0,h*.37,0,h*.98);
    g.addColorStop(0,light+'00');
    g.addColorStop(.5,light+'4b');
    g.addColorStop(1,'#b15dff8c');
    c.fillStyle=g;
    c.fillRect(-step*.5,h*.37,step,h*.63);
    c.strokeStyle=light;
    c.lineWidth=1.8;
    for (const k of [-1,1]) {
      c.beginPath();
      c.setLineDash([6,3]);
      c.moveTo(step*.47*k,h*.415);
      c.lineTo(step*.47*k,h);
      c.stroke();
    }
    c.setLineDash([]);
  }
  c.save();
  c.translate(off,bottom);
  const aura=c.createRadialGradient(0,0,1,0,0,size*1.3);
  aura.addColorStop(0,iron.rang?'#ffe4d8f0':'#efbaffbe');
  aura.addColorStop(1,'#bf5eff00');
  c.fillStyle=aura;
  c.fillRect(-size*1.3,-size*1.3,size*2.6,size*2.6);
  c.rotate(-.1+.087*sin(t*1.9));
  for(let i=1;i<10 && bottom-size*i*.50>h*.33;i++) {
    shackle(c,size*.74,-size*i*.48,iron.rang,i%2);
  }
  c.scale(size,size);
  c.rotate(sin(t*1.7)*.19+drop);
  weight(c,iron);
  c.restore();
  if(iron.rang && !falling) {
    c.fillStyle='#ffe7af';
    for(let i=0;i<12;i++) {
      const v=(i*.618+t*.73)%1;
      c.fillRect(off+size*.53*cos(2.3*i+t)*v,bottom-size*v*1.6,1.5,1.5);
    }
  }
  if(surge) {
    c.translate(0,h*.811);
    c.beginPath();
    c.ellipse(0,0,step*surge*1.39,step*surge*.23,0,0,PI*2);
    c.lineWidth=3;
    c.strokeStyle=light;
    c.stroke();
    for(let i=0;i<39;i++) {
      const k=cos(i*27);
      const rise=sin(surge*PI)*(.2+.8*Math.abs(sin(i*7)));
      c.fillStyle=i%3?'#e9f6ff':'#eac6ff';
      c.fillRect(step*k*surge*1.33,-step*rise,2+2*rise,3+6*rise);
    }
  }
  c.restore();
}
