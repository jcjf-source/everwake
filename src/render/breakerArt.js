/** Paint a moving lip on the ocean surface. The curl is local to the
 * forecast lane. Its only connection to time is the spray and the wash
 * after the captain commits a round. */
const {sin,cos,PI}=Math;

function ridge(c,size,t,force,crest) {
  c.beginPath();
  for(let i=0;i<=42;i++) {
    const a=i/42;
    const x=(a-.5)*size;
    const mid=Math.sin(a*PI);
    const y=-force*mid*(.79+.13*sin(t*1.9+a*4)+.08*cos(t*3+a*12))
      +size*(.017*sin(19*a+t*5)+.008*cos(67*a-t*4)+.004*cos(151*a+t*7));
    c.lineTo(x,y);
  }
  if(crest) {
    c.strokeStyle='#9ed9ce88';
    c.lineWidth=Math.max(4,size*.083);
    c.stroke();
    c.strokeStyle='#e6fffd';
    c.lineWidth=Math.max(1.5,size*.023);
    c.stroke();
    return;
  }
  c.lineTo(.5*size,.57*size);
  c.lineTo(-.5*size,.57*size);
  c.closePath();
  const g=c.createLinearGradient(0,-force,0,.55*size);
  g.addColorStop(0,'#bdfff7');
  g.addColorStop(.17,'#329294');
  g.addColorStop(.52,'#12505aa8');
  g.addColorStop(1,'#15364000');
  c.fillStyle=g;
  c.fill();
}

export function whitecap(c,x,h,step,t,wave,progress=0) {
  const hit=progress>0;
  const size=step*(.97+progress*.15);
  const force=Math.min(step*(.21+.008*Math.min(26,wave.power)),h*.099);
  c.save();
  c.translate(x,h*(.596+.014*cos(2.5*t)+.256*progress));
  c.globalAlpha=progress>.8?(1-progress)*5:1;
  if(!hit) {
    const g=c.createLinearGradient(0,-force*1.7,0,.38*h);
    g.addColorStop(0,'#bde6ff00');
    g.addColorStop(.5,wave.hit?'#7dfaffb0':'#acffea73');
    g.addColorStop(1,'#9addff00');
    c.fillStyle=g;
    for (const side of [-1,1]) c.fillRect(side*(step*.5-1)-1,-force*1.7,2,.54*h);
  }
  ridge(c,size,t,force,false);
  ridge(c,size,t,force,true);
  // Salt scatters behind the crest. Keep a bright, broken edge on
  // small screens where some lanes are only forty pixels across.
  for (let i=0;i<74;i++) {
    const f=(i*.618+t*(.68+.11*(i%3)))%1;
    const a=(i*.38197)%1;
    const dx=(a-.5)*size+(hit?f*size*.16*(a-.5):0);
    const dy=-sin(a*PI)*force*(.8+.17*sin(t*1.9+a*4)+(.38+.6*progress)*sin(PI*f));
    c.fillStyle=i%2?'#dcffffb0':'#f7fffcc4';
    c.fillRect(dx,dy+size*.05*cos(14*i+f),.9+size*.019*(1-f),1+size*.013);
  }
  c.restore();
}

export function breakSpray(c,x,h,step,p,riding) {
  c.save();
  c.globalAlpha=1-p;
  c.translate(x,h*.802);
  for(let i=0;i<98;i++) {
    const side=i%2?-1:1;
    const height=(.36+.76*((i*.67)%1))*Math.min(step*.99,h*.28);
    const dx=step*side*(.17+.74*((i*.21)%1))*(p+.13);
    const dy=height*(-2.3*p+2.76*p*p)*(riding?.65:1);
    c.fillStyle=i%4?'#e5fffdb5':'#88d0db';
    c.fillRect(dx,dy,Math.max(1,step*.025),Math.max(2,step*.062*(1-p)));
  }
  c.restore();
}
