// Local paths for the short attack poses that reach across the deck.
// The same lane always carries the same fork of lightning for the whole
// strike. Animating the seed each frame would strobe in a squall.
const {sin,cos,PI}=Math;
const clamp=x=>Math.max(0,Math.min(1,x));

function oval(c,x,y,w,h,angle,tint) {
  c.beginPath();
  c.ellipse(x,y,w,h,angle,0,2*PI);
  c.fillStyle=tint;c.fill();
}

export function lash(c,x,y,px,py,r,p) {
  const side=x<px?1:-1;
  const spine=[];
  const reach=(py-y)*.26;
  for(let i=0;i<=40;i++) {
    const u=i/40;
    const wave=PI*(2*u+.13*p);
    const dx=(px-x)*u+side*reach*sin(wave)*sin(PI*u);
    const dy=(py-y)*u+r*p*.47*sin(PI*u)*(u-.81);
    const thick=r*(.18-.154*u+.013*sin(11*u))*(.38+.62*p);
    spine.push({x:x+dx,y:y+dy,r:thick});
  }
  for(const [i,knot] of spine.entries()) {
    const a=spine[Math.max(0,i-1)],b=spine[Math.min(40,i+1)];
    knot.angle=Math.atan2(b.y-a.y,b.x-a.x)-PI*.5;
  }
  const rim=(v,t)=>c.lineTo(v.x+cos(v.angle)*v.r*t,v.y+sin(v.angle)*v.r*t);
  for(const [left,right,ink] of [
    [-1.03,1.07,'#201526'],[-.98,.97,'#65304b'],[-.87,.67,'#9f3749'],
    [-.89,-.58,'#ff8158'],[-.68,-.41,'#d85754'],[-.28,.47,'#cb5454'],
    [.21,.86,'#511932'],[.69,.96,'#963c5b'],[.85,.95,'#c87579'],
  ]) {
    c.beginPath();
    for(const v of spine) rim(v,left);
    for(let i=40;i>=0;i--) rim(spine[i],right);
    c.closePath();c.fillStyle=ink;c.fill();
  }
  for (const [i,v] of spine.entries()) {
    if(i%2) {
      c.beginPath();
      rim(v,-.97);
      c.quadraticCurveTo(v.x,v.y-v.r*.5,v.x+.72*v.r*cos(v.angle),v.y+.72*v.r*sin(v.angle));
      c.strokeStyle='#2510307a';c.lineWidth=Math.max(.6,v.r*.061);c.stroke();
    } else {
      const radius=v.r*(.32+.052*cos(i));
      const px=v.x+v.r*.36*cos(v.angle);
      const py=v.y+v.r*.36*sin(v.angle);
      oval(c,px,py,radius,1.15*radius,v.angle,'#27092f');
      oval(c,px-.1*radius,py-.2*radius,radius*.92,radius,v.angle,i%4?'#ffa38d':'#f27762');
      oval(c,px+.02*radius,py-.17*radius,radius*.51,radius*.65,v.angle,'#521326');
      oval(c,px-.56*radius,py-.73*radius,radius*.43,radius*.16,v.angle,'#ffd8b1');
    }
  }
}

export function lightning(c,x,z,r) {
  const phase=x*1.617;
  const trunk=[[x+r*sin(phase)*.41,0]],forks=[];
  for(let i=1;i<=34;i++) {
    const u=i/34;
    const offset=.54*(1-u)*sin(phase+u*6)+(.14*sin(i*3.921+phase)+.1*cos(i*7.6+phase))*(1-u*.86);
    const px=x+r*offset;
    trunk.push([px,z*u]);
    if(i%7===2) {
      const fork=[[px,z*u]];
      const side=i%2?1:-1;
      for(let j=1;j<8;j++) {
        fork.push([px+side*r*(j*.073+.15*sin(phase+i*j)),z*u+.073*r*j]);
      }
      forks.push(fork);
    }
  }
  trunk.push([x,z]);
  c.save();
  c.lineJoin='round';
  c.globalCompositeOperation='lighter';
  for(const points of [...forks,trunk]) {
    const size=(points===trunk?1:.39)*Math.min(1,r/83);
    c.beginPath();
    for(const [a,b] of points) c.lineTo(a,b);
    for(const [ink,width] of [['#1764f822',31],['#388cff4a',12],['#57bbffb0',4.5],['#e6faff',1.4]]) {
      c.strokeStyle=ink;c.lineWidth=width*size;c.stroke();
    }
  }
  c.restore();
}

function fang(c,x,y,r,sign) {
  c.save();
  c.translate(x,y);
  c.scale(r*sign,r);
  const g=c.createLinearGradient(-.13,0,.135,0);
  g.addColorStop(0,'#512631');g.addColorStop(.24,'#de9f7f');
  g.addColorStop(.58,'#fff7d6');g.addColorStop(1,'#58879e');
  c.beginPath();
  c.moveTo(-.12,0);
  c.quadraticCurveTo(-.17,-.52,-.36,-.98);
  c.quadraticCurveTo(-.01,-.82,.15,0);
  c.closePath();c.fillStyle=g;c.fill();
  c.beginPath();c.moveTo(.044,-.074);c.lineTo(-.02,-.4);c.lineTo(-.07,-.369);c.lineTo(-.147,-.667);
  c.strokeStyle='#764543ad';c.lineWidth=.016;c.stroke();
  c.restore();
}

// The jaw is below the boat. The first thing to arrive is a bow wave
// over the teeth. Then the jaw tears through the surface and clamps.
export function jaws(c,x,y,r,p,deep) {
  const snap=clamp((p-.47)/.53);
  const size=r*(deep?1:.82);
  c.save();
  c.translate(x,y);
  c.scale(size,size);
  oval(c,0,0,.52,.14,0,'#061325ae');
  oval(c,0,0,.4,.095,0,'#320e20ca');
  if(snap>0) {
    for(const side of [-1,1]) for(let i=0;i<4;i++) {
      const dx=side*(.402-i*.099);
      fang(c,dx,.014,(.62-.133*i)*snap*(i%2?.77:1),side);
    }
    oval(c,0,.011,.418,.054,0,'#0d1324');
    oval(c,0,-.015,.401,.024,0,deep?'#c65235':'#5d8678');
  }
  for(let i=0;i<52;i++) {
    const dx=.52*cos(i*2.17);
    const dy=.066*sin(i*2.17)-(.041+.24*snap)*(.5+.5*sin(i*2.61));
    oval(c,dx,dy,.009+.065*(.5+.5*cos(i*4.9)),.009,.07*sin(i),i%2?'#d2e9eeac':'#86daee99');
  }
  c.restore();
}

export function venom(c,x,y,to,end,r,p) {
  for(let i=21;i>=0;i--) {
    const u=p-.0149*i;
    if(u<0) continue;
    const px=x+(to-x)*u+sin(4*i)*i*r*.012;
    const py=y+(end-y)*u-r*u*(1-u)+cos(7*i)*i*r*.009;
    const a=r*(.009+.035*(.5+.5*sin(2.1*i))+.014*(1-i/21));
    oval(c,px,py,a*.81,a,-.5,'#183625');
    oval(c,px-a*.11,py-a*.21,a*.63,a*.8,-.5,'#bcff48');
    oval(c,px-a*.24,py-a*.59,a*.32,a*.19,-.5,'#f3ffbd');
  }
}
