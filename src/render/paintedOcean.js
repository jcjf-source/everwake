import { inSight } from '../world/seaLife.js';
import { drawWater } from './oceanMarks.js';
import { oceanWeather } from './oceanWeather.js';
import { lensAngle, relativeMiles, ROSE_RANGE } from './steering.js';
import { monsterArt, shipArt } from './voyageArt.js';
import { regionOf } from '../data/archipelago.js';
import { paintLandfall } from './paintedLandfall.js';

function ember(c,x,y,r) {
  const flare=c.createRadialGradient(x,y,0,x,y,r);
  flare.addColorStop(0,'#fffbdb');
  flare.addColorStop(.11,'#ffbf78');
  flare.addColorStop(.32,'#e64d2da8');
  flare.addColorStop(1,'#e73d2200');
  c.fillStyle=flare;
  c.fillRect(x-r,y-r,2*r,2*r);
}
export function distress(c,from,to,time,scale=1) {
  const r=scale*34;
  const t=(time%4.8)/4.8;
  c.save();
  c.translate(from.x,from.y);
  const x=-1.2*r*t,y=-r*(1.86+1.39*Math.sin(t*Math.PI));
  c.beginPath();
  for(let i=0;i<16;i++) {
    c.moveTo(x,y);
    c.lineTo(x+r*.23*Math.sin(7*i),y+r*(.37+.41*Math.cos(6*i+time)));
  }
  c.strokeStyle='#ffac5394';c.lineWidth=1.3;c.stroke();
  ember(c,x,y,r*1.23);
  const a=((time+1.27)%3.2)/1.3;
  if(a<1) ember(c,(to.x-from.x)*a,(to.y-from.y)*a-r*(.35+1.32*Math.sin(a*Math.PI)),r*.47);
  c.restore();
}

// The painted lens uses the inverse of paintedAim. Hits on the cutter
// or monster take priority over the open water behind their silhouettes.
export function paintedOcean(current) {
  let here,field,hunters,coasts;
  return function draw(c,w,h,time,shot,boat,horizon,focus) {
    const game=current(),s=game.ship;
    if(here!==s.at) {
      here=s.at;
      field=oceanWeather(game);
      hunters=inSight(game.world,s);
      coasts=game.world.islands.filter(p=>game.world.chart.inland?.[p.id] &&
        (game.memory.isKnown(p.landing.water)||game.memory.isKnown(p.centre)));
    }
    const angle=lensAngle(boat.turn,shot,focus);
    const sin=Math.sin(angle),cos=Math.cos(angle);
    const xy=at=>{
      const {x,y}=relativeMiles(boat.point,at);
      const z=x*sin-y*cos,side=x*cos+y*sin;
      const u=side/(4+Math.max(0,z)*.63),v=z/ROSE_RANGE/2.55-.42;
      return {x:w*(1+u)*.5,y:Math.max(horizon*h+3,h*(1-v)*.5),z};
    };
    const shown=(p,m)=>p.x>=-m && p.x<=w+m && p.z>=-2 && p.z<=18;
    if(field) {
      c.save();
      c.beginPath();c.rect(0,h*horizon,w,h*(1-horizon));c.clip();
      drawWater(c,xy,{...field,shadow:null},s,w/35,time,shown);
      c.restore();
    }
    const hits=[];
    const size=Math.min(w,h);
    const land=[];
    for(const p of coasts) {
      const {x,z}=xy(p.centre);
      if(z<1 || z>25 || x<-w*.32 || x>w*1.32) continue;
      land.push({p,x,z});
    }
    for(const {p,x,z} of land.sort((a,b)=>b.z-a.z)) {
      const span=Math.min(w*.62,h*.447)*Math.min(1,6/(z+1));
      const y=h*horizon+span*.19;
      paintLandfall(c,x,y,span,regionOf(p.id),game.world.chart.inland[p.id].ruin,s,true);
      hits.unshift({x,y:y-span*.32,r:span*.54,at:p.centre});
    }
    const paint=(point,kind,span,at)=>{
      if(!shown(point,55) || point.z<1) return;
      const scale=span*size/(point.z+5);
      c.save();c.translate(point.x,point.y+Math.sin(time+point.x)*3);
      c.scale(scale/300,scale/300);
      if(kind==='cutter') shipArt(c,time,'corsair');
      else monsterArt(c,time,kind);
      c.restore();
      if(at) hits.unshift({x:point.x,y:point.y-scale*.21,r:Math.max(20,scale*.45),at});
    };
    if(field?.shadow) paint(xy(field.shadow.at),'leviathan',3.9);
    for(const m of hunters) {
      const a=xy(m.at),b=xy(m.cutter.at);
      paint(a,m.kind,1.67,m.at);
      paint(b,'cutter',1.5,m.cutter.at);
      if(m.rescue && shown(b,55)) distress(c,b,a,time,size/680);
    }
    return (x,y)=>hits.find(p=>Math.hypot(p.x-w*(x+1)/2,p.y-h*(1-y)/2)<p.r)?.at;
  };
}
