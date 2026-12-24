import { hexesInRange } from '../world/hex.js';
import { restTurn } from './boatMotion.js';
import { sightings } from './seaSights.js';
import { oceanWeather } from './oceanWeather.js';
import { relativeMiles, roseAim, ROSE_RANGE } from './steering.js';

const rim=202,mile=rim/ROSE_RANGE;
const gold='#ffca73',bone='#fff3d4';
const tau=2*Math.PI;

export function nearbyPins(g) {
  const from=g.ship.at;
  const list=[];
  function add(at,kind) {
    const {x,y}=relativeMiles(from,at);
    if(Math.hypot(x,y)<=ROSE_RANGE) list.push({x,y,at,kind});
  }
  for(const p of g.world.islands) {
    if(g.memory.isKnown(p.landing.water)) add(p.landing.water,'port');
  }
  for(const m of sightings(g)) {
    const safe=['spring','dive','wreck'].includes(m.type);
    add(m.at,m.type==='signal' || m.type==='cutter'?'signal':safe?'cache':'danger');
  }
  const weather=oceanWeather(g);
  if(weather) {
    for(const e of weather.pools) add(e.at,'pool');
    for(const p of weather.peaks) add(p.at,'storm');
    if(weather.shadow) add(weather.shadow.at,'shadow');
  }
  return list;
}

function ring(c,r,color,width=2) {
  c.beginPath();
  c.arc(0,0,r,0,tau);
  c.lineWidth=width;
  c.strokeStyle=color;
  c.stroke();
}

// Only the chart is painted here. Around it stands the kit's bronze rose
// (css/ui-kit-reach-screens.css), so the rim is left clear for its knotwork.
function face(c) {
  const fill=c.createRadialGradient(0,0,0,0,0,rim);
  fill.addColorStop(0,'#1c3f47f2');
  fill.addColorStop(.8,'#10242cf5');
  fill.addColorStop(1,'#0a151bfa');
  ring(c,rim+3,'#070d11',9);
  c.fillStyle=fill;
  c.fill();
  ring(c,rim,'#86b9b7cc',2.5);
  ring(c,rim/2,'#86b9b75c');
  c.save();
  for(let i=0;i<8;i++) {
    c.fillStyle=i%2?'#d4ecea1c':'#d4ecea38';
    c.fillRect(-1,0,2,200);
    c.rotate(tau/8);
  }
  c.restore();
  c.textAlign='center';
  c.textBaseline='middle';
  c.font='bold 34px Georgia,serif';
  for(const [letter,x,y] of [['N',0,-228],['S',0,229],['E',229,1],['W',-228,1]]) {
    c.beginPath();
    c.arc(x,y,23,0,tau);
    c.fillStyle='#0d161b';
    c.fill();
    c.lineWidth=2.5;
    c.strokeStyle=letter==='N'?'#e37e52':'#4b7472';
    c.stroke();
    c.fillStyle=letter==='N'?gold:bone;
    c.fillText(letter,x,y);
  }
}

function pinAt(c,{kind,x,y}) {
  c.save();
  c.translate(x*mile,y*mile);
  c.beginPath();
  if(kind==='pool' || kind==='shadow') {
    c.arc(0,0,kind==='pool'?19:38,0,tau);
    c.fillStyle=kind==='pool'?'#208f84':'#6c345f';
  } else if(kind==='storm') {
    c.moveTo(8,-19);c.lineTo(-10,2);c.lineTo(-2,2);c.lineTo(-7,19);c.lineTo(11,-3);c.lineTo(3,-3);
    c.fillStyle='#d7cbff';
  } else if(kind==='danger') {
    c.moveTo(0,-15);
    c.lineTo(14,10);
    c.lineTo(-14,10);
    c.closePath();
    c.fillStyle='#ff644c';
  } else if(kind==='signal') {
    c.moveTo(0,-16);
    c.lineTo(11,3);
    c.lineTo(6,12);
    c.lineTo(-6,12);
    c.lineTo(-11,3);
    c.closePath();
    c.fillStyle=gold;
  } else if(kind==='port') {
    c.arc(0,0,12,0,tau);
    c.fillStyle='#86f7da';
  } else {
    c.rotate(Math.PI/4);
    c.rect(-8,-8,16,16);
    c.fillStyle=bone;
  }
  c.strokeStyle='#130f18';
  c.lineWidth=7;
  c.stroke();
  c.fill();
  if(kind==='pool' || kind==='shadow') {
    c.lineWidth=4;c.strokeStyle=kind==='pool'?'#c0fff2':'#ff9679';
    c.stroke();
    ring(c,kind==='pool'?8:17,kind==='pool'?'#e7fff4':'#ffb096',5);
  }
  c.restore();
}

// The dial refreshes on orders or miles, never on the render loop. Its
// centre follows the last committed mile so a given pin stays actionable.
export function helmRose(canvas) {
  const c=canvas.getContext('2d');
  let pins=[];
  let from;
  function draw(g,path) {
    from=g.ship.at;
    pins=nearbyPins(g);
    c.setTransform(1,0,0,1,256,256);
    c.clearRect(-256,-256,512,512);
    face(c);
    c.save();
    c.beginPath();
    c.arc(0,0,rim,0,tau);
    c.clip();
    const coast=new Path2D();
    for(const h of hexesInRange(from,15)) {
      if(!g.memory.isKnown(h)) continue;
      const t=g.world.tileAt(h);
      if(!t?.island && t?.sea!=='reef') continue;
      const {x,y}=relativeMiles(from,h);
      if(t.island) {
        coast.moveTo(x*mile+14,y*mile);
        coast.arc(x*mile,y*mile,14,0,tau);
      } else {
        c.beginPath();
        c.arc(x*mile,y*mile,5,0,tau);
        c.fillStyle='#ff8e73';
        c.fill();
      }
    }
    c.lineWidth=5;
    c.strokeStyle='#deae78';
    c.stroke(coast);
    c.fillStyle='#614245';
    c.fill(coast);
    c.save();
    c.clip(coast);
    c.rotate(-.44);
    c.fillStyle='#bf8e7755';
    for(let i=-202;i<202;i+=12) c.fillRect(-202,i,404,3);
    c.restore();
    if(path?.length) {
      let x=0,y=0;
      c.beginPath();
      c.moveTo(0,0);
      for(const h of path) {
        const p=relativeMiles(from,h);
        x=p.x*mile;
        y=p.y*mile;
        c.lineTo(x,y);
        if(Math.hypot(x,y)>rim+20) break;
      }
      c.strokeStyle=gold;
      c.lineWidth=6;
      c.stroke();
      c.save();
      c.translate(x,y);
      ring(c,21,gold,6);
      c.restore();
    }
    for(const pin of pins) pinAt(c,pin);
    c.rotate(-restTurn(g.ship));
    ring(c,23,'#080e19',5);
    c.fillStyle='#080e19';
    c.fill();
    c.beginPath();
    c.moveTo(26,0);
    c.lineTo(-15,-15);
    c.lineTo(-9,0);
    c.lineTo(-15,15);
    c.closePath();
    c.fillStyle=bone;
    c.fill();
    c.restore();
  }
  function aim(x,y) {return roseAim(from,pins,x*256/rim,y*256/rim);}
  return {draw,aim};
}
