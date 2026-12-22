import { submerged } from '../systems/navalIntents.js';

const {cos,sin,PI}=Math;
const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=x=>{const p=clamp(x);return p*p*(3-2*p);};

// Keep the reveal local to the renderer. Never delay a turn for an
// entrance, restart it on a menu repaint or put an animation in a save.
export function surfacing() {
  let contact,phase,deep,jaws,start,round;
  return (b,now,reduce=false)=>{
    if (!b || (!b.boss && !b.breach)) {
      contact=null;
      return null;
    }
    const next=!!b.breach;
    const under=!next && submerged(b);
    if (b!==contact || b.phase!==phase || under!==deep || next!==jaws) {
      const resumed=b!==contact && (under || b.round>1 || b.used.length || b.turned || b.shifted);
      start=reduce || resumed && !next ? -Infinity : now;
      phase=b.phase;
      deep=under;
      jaws=next;
      contact=b;
      round=b.round;
    }
    const leviathan=next || b.kind==='leviathan';
    const rising=leviathan || phase===0;
    const elapsed=(now-start)/1000;
    const p=reduce?1:clamp((elapsed-(under?.19:0))/(under?.98:leviathan?1.47:1.12));
    // A player who issues an order during the reveal needs a clear shot.
    const ready=!next && !under && (b.used.length || b.turned || b.shifted || b.round!==round);
    if(ready) start=-Infinity;
    const progress=ready?1:p;
    const depth=under?smooth(progress/.83):rising?1-smooth((progress+.065)/.78):0;
    const crest=progress===1?0:sin(progress*PI)**2;
    return {depth,crest,progress,under,leviathan,phase};
  };
}

// Displaced water is drawn behind the body. For a dive the ellipse
// closes in around the last patch of exposed skin, leaving an eddy in
// the trough. The high wake is allowed to carry on after the dive.
export function trench(c,x,y,r,t,{depth,under,crest,leviathan,phase}) {
  if (depth===0 && !crest && !leviathan) return;
  const flare=phase>=2;
  c.save();
  c.translate(x,y);
  c.scale(r,r*.224);
  const pulse=.5+.5*cos(t*2.2);
  const shadow=c.createRadialGradient(0,0,.04,0,0,1.79);
  shadow.addColorStop(0,'#020414');
  shadow.addColorStop(.4,'#0a0419dc');
  shadow.addColorStop(.61,flare?'#a10923a1':'#082c3dc4');
  shadow.addColorStop(1,'#05031700');
  c.globalAlpha=(leviathan?.67:.32)+.32*depth;
  c.fillStyle=shadow;
  c.fillRect(-1.8,-1.8,3.6,3.6);
  c.lineCap='round';
  for (let i=0;i<52;i++) {
    const inside=i%3===0;
    const loss=(i*.617+t*(inside?.28:.19))%1;
    const ring=inside?.08+(1-loss)*.69:.68+loss*.82;
    const spread=ring*(.75+.23*crest+.04*sin(t*.93+i))+i%4*.074;
    const start=2.4*i+t*(inside?1.6:.66);
    const reach=inside?.77:.19+.12*sin(i);
    const speed=under?-1:1;
    const strength=(.24*depth+.65*crest+(leviathan?.25:0))*sin(loss*PI);
    c.globalAlpha=strength;
    c.beginPath();
    for(let j=0;j<13;j++) {
      const a=start+speed*reach*j/12;
      const rad=spread+.015*sin(1.74*j+i+t*3)+.004*j;
      c.lineTo(cos(a)*rad,sin(a)*rad+.015*cos(t*4+i*j));
    }
    c.strokeStyle=inside?(flare?'#ff7643':'#65d8e5'):i%4?'#eedacc':'#ff8647';
    c.lineWidth=(inside?.016:.028+.013*pulse)*(.7+loss);
    c.stroke();
  }
  c.restore();
}

// Columns and sheets shed from both sides of a breaching creature.
// Particles follow separate ballistic arcs and vanish at the waterline.
export function saltSpray(c,x,y,r,{crest,progress,leviathan,under}) {
  if(crest<.006) return;
  c.save();
  c.translate(x,y);
  c.scale(r,r);
  c.lineCap='round';
  for (let i=0;i<192;i++) {
    const k=i*17.327;
    const side=i%2?1:-1;
    const delay=.08+.19*(1+sin(i*7.18));
    const p=(progress-delay)/(.38+.22*(1+sin(k)));
    if (p<0 || p>1) continue;
    const high=leviathan?.61:.43;
    const lift=high*(.1+.9*(.5+.5*cos(i*4.6))**1.4);
    const dx=.29+.13*sin(4*i)+.16*cos(i);
    const offset=under?.87-.43*p:.24+.46*(.5+.5*cos(i*5))+p*dx;
    const h=-4*p*(1-p)*lift;
    const draw=(p,tail)=>c.lineTo(side*(offset-dx*tail),h+lift*tail*(4-8*p)+.038*cos(i*14.5));
    c.globalAlpha=crest*(.53+.43*cos(i*1.26))*(1-p*p);
    c.beginPath();
    draw(p,0);
    draw(p,Math.min(.14,.022+.11*(.5+.5*sin(i))**5));
    c.strokeStyle=i%6?'#c7ebef':'#ffc6a2';
    c.lineWidth=.004+.013*(1-p)*(.5+.5*cos(i));
    c.stroke();
  }
  c.restore();
}
