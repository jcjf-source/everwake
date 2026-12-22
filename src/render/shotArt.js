import { lash, lightning, jaws, venom } from './beastStrikes.js';

/** A salvo is a collection of flights. The guns have a slight stagger,
 * the bolt stays tethered to the bow, and each lane has its own impact. */
const {sin,cos,PI}=Math;
const clamp=p=>Math.max(0,Math.min(1,p));

function ray(c,x,y,x1,y1,tint,width) {
  c.strokeStyle=tint;
  c.lineWidth=width;
  c.beginPath();
  c.moveTo(x,y);
  c.lineTo(x1,y1);
  c.stroke();
}

export function bloom(c,x,y,r,tint,power=1) {
  if(r<=0 || power<=0) return;
  const gradient=c.createRadialGradient(x,y,0,x,y,r);
  gradient.addColorStop(0,tint);
  gradient.addColorStop(.24,tint+'aa');
  gradient.addColorStop(.61,tint+'3c');
  gradient.addColorStop(1,tint+'00');
  c.save();
  c.globalCompositeOperation='lighter';
  c.globalAlpha*=power;
  c.fillStyle=gradient;
  c.fillRect(x-r,y-r,2*r,2*r);
  c.restore();
}

function discharge(c,x,y,r,p,smothered) {
  c.save();
  c.globalAlpha=(1-p)**1.3;
  if (!smothered) {
    bloom(c,x,y,r*.62,'#ff5114');
    for(let i=0;i<11;i++) {
      const d=r*(.09+.25*(.5+.5*cos(i*6.75)))*(.8+p);
      const a=i*2.4;
      ray(c,x,y,x+cos(a)*d,y+sin(a)*d,i%2?'#ffb334':'#ffffab',r*.036);
    }
  }
  for(let i=0;i<6;i++) {
    const px=x+(.3*sin(i*14.6)-.29)*r*p;
    const py=y-r*p*(.23+.26*(1+cos(i*2.4)));
    const size=r*(.071+p*(.15+.05*sin(i)));
    const g=c.createRadialGradient(px,py,0,px,py,size);
    g.addColorStop(0,smothered?'#abd1cfb1':'#f0d1b9bb');
    g.addColorStop(.55,smothered?'#75c5ca92':'#735e62a0');
    g.addColorStop(1,'#35263800');
    c.fillStyle=g;
    c.fillRect(px-size,py-size,size*2,size*2);
  }
  c.restore();
}

function bolt(c,from,y,x,z,r,style) {
  const hook=style==='hook',pike=style==='pike';
  if (!pike) {
    c.beginPath();
    c.moveTo(from,y);
    c.quadraticCurveTo((from+x)*.5+r*.054,(y+z)*.5+r*.08,x,z);
    c.strokeStyle='#412329';c.lineWidth=3.6;c.stroke();
    c.strokeStyle='#ebc493';c.lineWidth=1.6;c.stroke();
  }
  c.save();
  c.translate(x,z);
  c.rotate(Math.atan2(x-from,y-z));
  c.scale(r/96,r/96);
  bloom(c,0,-2,26,'#88f2ff',.67);
  ray(c,0,19,0,-13,'#1a1b28',7);
  ray(c,0,17,0,-13,'#df9b65',3);
  for(const side of [-1,1]) {
    c.beginPath();
    c.moveTo(0,-20);
    c.lineTo(side*(pike?5:10),2);
    c.lineTo(0,-4);
    c.fillStyle=side<0?'#80d6e4':'#fff6cd';c.fill();
    if(hook) ray(c,side*12,-4,side*10,2,'#ffe98a',4);
  }
  c.restore();
}

const colours={
  leviathan:'#74dbea',kraken:'#ff704d',reef:'#ffeec6',eel:'#8af0ff',hydra:'#baff54',
  ghost:'#67fff3',hush:'#86e5eb',siren:'#ed94ff',toll:'#b2cbff',mirror:'#79e7fa',
  harpoon:'#b0ffeb',pike:'#f1f1cd',hook:'#ebc07a',sun:'#ffdb67',ram:'#ffcc71',
};
function flight(c,style,x,y,to,end,r,p,power) {
  const curve=style==='mortar'?.32:style==='hydra'?.14:style==='ember'?.18:style==='chain'?.08:.03;
  const z=y+(end-y)*p-curve*r*p*(1-p)*6;
  const px=x+(to-x)*p;
  if(style==='eel') return lightning(c,to,z,r);
  if(style==='kraken') return lash(c,x,y,px,z,r,p);
  if(style==='leviathan'||style==='reef') return jaws(c,to,z,r,p,style==='leviathan');
  if(style==='hydra') return venom(c,x,y,to,end,r,p);
  if(['harpoon','pike','hook'].includes(style)) return bolt(c,x,y,px,z,r,style);
  if(['siren','mirror','toll','sun'].includes(style)) {
    for(let i=0;i<4;i++) {
      const v=p-.061*i;
      if(v<=0) continue;
      const size=r*(.08+.45*v);
      c.beginPath();
      c.ellipse(x+(to-x)*v,y+(end-y)*v,size,.23*size,0,0,PI*2);
      c.strokeStyle=power;c.lineWidth=r*.024;c.stroke();
    }
    if(style==='sun') ray(c,to,0,to,z,'#fff2a971',r*.13);
    return bloom(c,px,z,.32*r,power,.71);
  }
  // Chain shot has two weights spinning about a shared trajectory.
  if(style==='chain'||style==='raider') {
    const a=p*14;
    const dx=.17*r*cos(a),dy=.1*r*sin(a);
    ray(c,px-dx,z-dy,px+dx,z+dy,'#281118',4);
    ray(c,px-dx,z-dy,px+dx,z+dy,'#f4c378',1.5);
    for (const sign of [-1,1]) bloom(c,px+sign*dx,z+sign*dy,.099*r,power);
  } else {
    const count=style==='grape'||style==='queen'?7:1;
    const size=(count>1?.046:style==='mortar'?.2:.094)*r;
    for(let i=0;i<count;i++) {
      const dx=(i-(count-1)/2)*p*.09*r;
      const dy=count===1?0:cos(i*2)*p*r*.09;
      const f=clamp(p-.116);
      ray(c,x+(to-x)*f+dx,y+(end-y)*f-curve*r*f*(1-f)*6+dy,px+dx,z+dy,power+'ba',size*.51);
      bloom(c,px+dx,z+dy,size*2.3,power);
      ray(c,px+dx,z+dy,px+dx,z+dy+1,'#fff5d8',size*.57);
    }
  }
}

// A miss throws water. Guard splinters out in a curved blue front,
// metal fragments travel in shorter arcs and leave sparks.
function strike(c,x,y,r,p,result,tint,crack) {
  const salt=result==='water',guard=result==='guard';
  const colour=guard?'#8bdfff':salt?'#d4fff7':tint;
  c.save();
  c.globalAlpha*=1-p;
  if (!salt) bloom(c,x,y,r*(.42+.28*p),colour,.82);
  if (guard || salt) {
    c.beginPath();
    c.ellipse(x,y,r*(.12+p*.5),r*(guard?.34:.082),0,guard?-PI:0,guard?0:PI*2);
    c.lineWidth=Math.max(1,r*.036*(1-p));c.strokeStyle=colour;c.stroke();
  }
  for(let i=0;i<(crack?66:32);i++) {
    const a=2.4*i;
    const s=r*(.29+.79*((i*.317)%1));
    const dx=cos(a)*s*(salt?.55:1),dy=-Math.abs(sin(a))*s*(salt?2.1:1.4);
    const dist=(.084+p)*(.99-.4*p);
    const gravity=r*p*p*.69;
    const px=x+dx*dist,py=y+dy*dist+gravity;
    if(crack && i%3===0) {
      c.beginPath(); c.moveTo(px,py);
      c.lineTo(px+dx*.113,py+dy*.138);
      c.lineTo(px-r*.049,py-r*.037);
      c.fillStyle=i%2?'#8cd3da':'#e8ad61';c.fill();
    } else ray(c,px,py,px-dx*.077,py-dy*.077,i%3?colour:'#ffffde',Math.max(1,r*(i%2?.028:.018)));
  }
  c.restore();
}

export function volley(c,fx,x,h,step,age) {
  const {style,returning}=fx;
  const r=Math.min(step,h*.25);
  const tint=colours[style]??'#ff862d';
  const thunder=style==='hush'||['powder','chain','mortar','grape','ironclad','corsair','admiral'].includes(style);
  c.save();
  c.lineCap='round';
  fx.projectiles.forEach(({from,to,result},i)=>{
    const u=age-i*.044;
    if(u<0 || u>.89) return;
    const duration=style==='mortar'?.42:style==='pike'?.16:.275;
    const p=clamp(u/duration);
    const fade=clamp((u-duration)/.47);
    const start=h*(returning?.371:.765),end=h*(returning?.76:.35);
    const impact=result==='water'?h*(returning?.806:.421):end;
    if(thunder && u<.58) discharge(c,x(from),start,r,clamp(u/.58),style==='hush');
    if (p<1 || ['kraken','leviathan','reef','harpoon','pike','hook','eel','hydra'].includes(style) && fade<.66) {
      c.globalAlpha=1-fade*1.46;
      flight(c,style,x(from),start,x(to),impact,r,p,tint);
      c.globalAlpha=1;
    }
    if (p===1 && fade<1) strike(c,x(to),impact,r,fade,result,tint,fx.shatters && result==='hit');
  });
  c.restore();
}
