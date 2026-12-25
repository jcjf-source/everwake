/** Waterline bearings on the overworld. Routes are smooth ribbons and
 * each contact is picked at the same projected point where it is drawn. */
import { hexDistance, hexEquals, hexesInRange } from '../world/hex.js';
import { cleared, unlocked } from '../world/seaChart.js';
import { patrolRange, hunterRange, beacons } from '../world/seaWeather.js';
import { lightAtSea } from './beaconArt.js';
import { createNoise2D, fbm } from '../world/noise.js';
import { BASE_HEX_SIZE } from './camera.js';
import { project, TILT_SQUASH } from './tiltView.js';
import { createBoatWake, drawBoatWake, drawSailboat } from './boatWake.js';
import { drawCourse } from './seaCourse.js';
import { placeSightings, sightings } from './seaSights.js';
import { drawEye } from './seaSkyline.js';
import { createGlAbyss } from './glAbyss.js';
import { createIsleBeam } from './isleBeam.js';
import { createGlWhirlpools } from './glWhirlpools.js';
import { hollowAt, poolAt, rideOn } from './whirlpool.js';
import { createLeviathanWater } from './leviathanWater.js';
import { heading, oceanWeather } from './oceanWeather.js';
import { washOf } from '../world/seaLife.js';
import { drawWater, drawRisks } from './oceanMarks.js';
import { distress } from './paintedOcean.js';

const tau=2*Math.PI, gold='#ffdc8f',mint='#9ff5dd',red='#ff9278';
const emblems={
  cutter:['M-7 2L-3 6H4L7 2Z M0 2V-7L5 -1H0 M-3 -5L-6 -1H-3',gold],
  signal:['M-4 6H4L3 1L4 -3H-4L-3 1Z M0 -5V-8 M-6 -4L-8 -6 M6 -4L8 -6 M0 0V3','#ffcc61'],
  guard:['M-6 -6L6 6M-6 6L6 -6M-6 3L-3 6M3 6L6 3',red],
  hunt:['M-6 0Q-3 -7 0 -4Q4 -8 7 -2Q2 -3 0 4L-2 7L-3 1Z',red],
  wreck:['M-6 -1H6V5H-6Z M-6 -1L-5 -5H5L6 -1M0 -1V2',gold],
  spring:['M0 -7Q-9 3 -3 6Q9 9 4 -1Z M-3 1L-2 3',mint],
  dive:['M-4 0V-3Q0 -9 4 -3V0L6 4H-6Z M-2 7H2 M-1 -1H1','#99dfff'],
  port:['M0 -3V6M-3 0H3M-6 2Q0 10 6 2 M-2 -5A2 2 0 1 0 2 -5A2 2 0 1 0 -2 -5',mint],
  legend:['M0 -8L2 -2L7 0L2 2L0 8L-2 2L-7 0L-2 -2Z','#edbcff'],
  abyss:['M-8 0Q0 -10 8 0Q0 10 -8 0Z M0 -2A2 2 0 1 0 .01 -2',red],
};
const icons=new Map();
const same=(a,b)=>!!a && !!b && hexEquals(a,b);

function ring(ctx,p,r,colour,width=1.6,fill=null) {
  ctx.beginPath();ctx.arc(p.x,p.y,r,0,tau);
  if (fill) {ctx.fillStyle=fill;ctx.fill();}
  ctx.lineWidth=width;ctx.strokeStyle=colour;ctx.stroke();
}

export function seaProjection(view) {
  if (view.kind==='tilt') return (x,z,y=0)=>project(view,x*BASE_HEX_SIZE,z*BASE_HEX_SIZE,y*BASE_HEX_SIZE);
  return (x,z,y=0)=>({x:view.originX+x*view.size,y:view.originY+(z-y*.92)*view.size});
}

/** Use the overworld's painted backdrop path for the fog at sea. Wide
 * banks of mist replace the row of empty slabs beyond the visible water.
 * This texture has no access to the map or to the campaign's random state. */
function seaMist() {
  const image=document.createElement('canvas');
  const w=image.width=288,h=image.height=192;
  const ctx=image.getContext('2d');
  const pixels=ctx.createImageData(w,h);
  const noise=createNoise2D(197);
  for(let y=0;y<h;y++) for (let x=0;x<w;x++) {
    const u=x/w,v=y/h;
    const bank=fbm(noise,u*3.6,v*8+.23);
    const light=(1-v)**1.78*(.52+.48*Math.sin(Math.PI*u))+.33*bank;
    const hot=Math.exp(-Math.abs(u-.235)*4);
    const cold=Math.exp(-Math.abs(u-.8)*4);
    const i=4*(y*w+x);
    pixels.data[i]=12+light*(51+77*hot);
    pixels.data[i+1]=7+light*(37+37*cold);
    pixels.data[i+2]=22+light*(42+65*cold);
    pixels.data[i+3]=255;
  }
  ctx.putImageData(pixels,0,0);
  return image;
}

// What only the campaign adds to the lit map: the abyss, the harbour's beam and the whirlpools.
function ocean(scene,uniforms) {
  const layers=[createGlAbyss(scene,uniforms),createIsleBeam(scene,uniforms),createLeviathanWater(scene,uniforms),createGlWhirlpools(scene,uniforms)];
  return frame=>{ for(const fill of layers) fill(frame); };
}

export function createBoatView() {
  let hits=[];
  let down=null;
  let marks=[];
  let lights=[];
  let weather,marked;
  let pools=[];
  let beast=null;
  let haze;
  const horizon=()=>haze??=seaMist();
  const wake=createBoatWake();
  function scan(game) {
    marks=sightings(game);
    weather=oceanWeather(game);
    pools=(weather?.pools??[]).map(p=>({...p,...poolAt(p.at)}));
    // Round a whirlpool the water itself shows how it runs, so the arrows there go without their dashes.
    const shadow=weather?.shadow;
    beast=shadow && hexDistance(shadow.at,game.ship.at)<=36
      ? {...poolAt(shadow.at),turn:heading(shadow),wash:washOf(game.ship),quiet:game.ship.quiet} : null;
    marked=weather && {...weather,pools:[],shadow:null,arrows:weather.arrows.map(a=>a.eye?{...a,plain:true}:a)};
    lights=beacons(game.world,game.ship).filter(b=>game.memory.isKnown(b.land));
  }
  function models(frame) {
    frame.pools=pools;
    frame.beast=beast;
    frame.lifts=placeSightings(frame,marks,seaProjection(frame.view));
    // Whatever floats goes down into a whirlpool with the water, and leans with it.
    for(const f of frame.figures) if(f.boat) {
      const ride=rideOn(pools,f.x,f.z,f.turn);
      if(ride) Object.assign(f,ride);
    }
  }
  function pick(point) {
    return hits.find(h=>Math.abs(point.x-h.x)<h.w && Math.abs(point.y-h.y)<h.h)?.at ?? down?.(point);
  }
  /** A tap in a whirlpool lands on the water where it is seen, down the slope, and not on the level sea above it. */
  function pickIn(sunk,pos) {
    return point=>{
      for(const p of sunk) {
        let best=null,least=Infinity;
        for(const h of hexesInRange(p.at,4)) {
          const s=pos(h),d=Math.hypot(point.x-s.x,(point.y-s.y)/TILT_SQUASH);
          if(d<least) {least=d;best=h;}
        }
        if(hexDistance(best,p.at)<4) return best;
      }
    };
  }
  function draw(ctx,frame,game,route,ui,now,motion,gl) {
    const {boat,view,width,height}=frame;
    const {ship:s,world:w,memory}=game;
    const at=seaProjection(view);
    // On the lit map a whirlpool is a hollow in the sea, so what is drawn on the water there goes down with it.
    const sunk=gl && boat.aboard?pools:[];
    const pos=h=>{
      const {x,z}=poolAt(h);
      return at(x,z,-hollowAt(sunk,x,z));
    };
    const size=view.size;
    const craft=at(boat.x,boat.z,-hollowAt(sunk,boat.x,boat.z));
    down=sunk.length?pickIn(sunk,pos):null;
    const onScreen=p=>p.x>-26 && p.y>-16 && p.x<width+26 && p.y<height+16;
    if (!gl) {
      const eye=at(0,0);
      const range=size*33;
      if (eye.x>-range && eye.y>-range && eye.x<width+range && eye.y<height+range)
        drawEye(ctx,at,s,false,motion?now/1000:0);
      drawBoatWake(ctx,frame.boatWake,at,size);
    }
    hits=[];
    ctx.save();
    ctx.lineJoin=ctx.lineCap='round';
    const small=width<600 || height<500;
    const scale=Math.max(.78,Math.min(1.14,size/36));
    const nearBoat=p=>Math.hypot(p.x-craft.x,p.y-craft.y)<size*1.37;
    function label(p,text,colour,h) {
      ctx.font='bold '+(small?11:13)+'px "Plus Jakarta Sans",sans-serif';
      ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.lineWidth=4;ctx.strokeStyle='#091c28ec';ctx.fillStyle=colour;
      ctx.strokeText(text,p.x,p.y);ctx.fillText(text,p.x,p.y);
      hits.push({...p,w:ctx.measureText(text).width/2+3,h:10,at:h});
    }
    function mark(h,kind,text,focus=false,lift=0) {
      const base=pos(h);
      const p={x:base.x,y:base.y-lift};
      if (!onScreen(base) || nearBoat(base) || !onScreen(p)) return;
      if (lift) {
        hits.push({x:p.x,y:base.y-lift/2,w:size*.63,h:lift/2+4,at:h});
      }
      const [path,colour]=emblems[kind];
      ctx.save();ctx.translate(p.x,p.y);ctx.scale(scale,scale);
      if (kind==='signal') {
        const pulse=motion?.5+.5*Math.sin(now*.003):.75;
        const haze=ctx.createRadialGradient(0,0,8,0,0,28);
        haze.addColorStop(0,'#ff8e32c4');haze.addColorStop(1,'#ff591800');
        ring(ctx,{x:0,y:0},28,'transparent',1,haze);
        ring(ctx,{x:0,y:0},16+4*pulse,'#ffd76d96',1.5);
      }
      if (focus) ring(ctx,{x:0,y:0},16,gold);
      ring(ctx,{x:0,y:0},11.5,colour,1.35,'#061c2cdd');
      if (!icons.has(kind)) icons.set(kind,new Path2D(path));
      ctx.lineWidth=1.8;ctx.stroke(icons.get(kind));
      ctx.restore();
      hits.unshift({...p,w:14*scale,h:14*scale,at:h});
      if (text && (focus || kind==='signal' && hexDistance(s.at,h)<=7 || same(h,ui.hovered) || hexDistance(s.at,h)<=3))
        label({x:p.x,y:p.y-21*scale},text,colour,h);
    }
    if (boat.aboard) {
      if(weather) {
        ctx.save();
        // The 3D hull was already drawn on the layer below these marks.
        if(gl) {
          const clip=new Path2D();
          clip.rect(0,0,width,height);
          clip.ellipse(craft.x,craft.y-size*.52,size*.79,size*1.18,0,0,tau);
          ctx.clip(clip,'evenodd');
        }
        // (And its whirlpools and the Leviathan: glWhirlpools.js, leviathanWater.js.)
        drawWater(ctx,pos,gl?marked:weather,s,size,motion?now/1000:0,
          (p,m)=>p.x>=-m && p.y>=-m && p.x<=width+m && p.y<=height+m);
        ctx.restore();
      }
      for(const light of lights) lightAtSea(ctx,light,at,view,motion?now/1000:0,gl);
      const selected=ui.preview ?? ui.passage;
      const path=route?.path ?? [];
      // Outline a nearby patrol's current reach while inspecting or
      // plotting. The red stop on the route also accounts for future Wake.
      for(const m of marks) {
        if (m.type!=='hunt' || !m.visible || (!path.length && !same(m.at,ui.hovered))) continue;
        const reach=m.roaming?hunterRange(s,s.wake):patrolRange(s,s.wake,m.sea);
        if(m.roaming?s.quiet && s.wake<70:!reach) continue;
        const radius=Math.sqrt(3)*(reach+.36);
        ctx.beginPath();
        for (let i=0;i<=40;i++) {
          const angle=tau*i/40;
          const p=at(m.x+Math.cos(angle)*radius,m.z+Math.sin(angle)*radius);
          if (!i) ctx.moveTo(p.x,p.y);else ctx.lineTo(p.x,p.y);
        }
        ctx.fillStyle='#bc302717';
        ctx.fill();
        ctx.strokeStyle='#ff9777ae';
        ctx.lineWidth=1.5;
        ctx.setLineDash([4,6]);ctx.stroke();ctx.setLineDash([]);
      }
      if (path.length) {
        const points=[craft,...path.map(pos)];
        const split=path.findIndex(h=>same(h,selected?.intercept))+1;
        ctx.save();
        // The line begins beyond the bow, even as the boat turns.
        const clip=new Path2D();clip.rect(0,0,width,height);
        clip.ellipse(craft.x,craft.y-size*.47,size*boat.scale*1.1,size*boat.scale*1.22,0,0,tau);
        ctx.clip(clip,'evenodd');
        if (split>0) drawCourse(ctx,points.slice(split),'#f8e4b8a8',1.6);
        drawCourse(ctx,split?points.slice(0,split+1):points,gold,2.4);
        ctx.restore();
        if (split) ring(ctx,points[split],14,red,2,'#db62372b');
        if (!nearBoat(points.at(-1))) ring(ctx,points.at(-1),18,gold,2,'#f4c35729');
        drawRisks(ctx,pos,selected?.water?.hazards,(selected?.path.length??path.length)-path.length);
      }
      for(const eye of weather?.pools??[]) {
        const p=pos(eye.at);
        if(onScreen(p) && !nearBoat(p) && (size>16 || same(eye.at,ui.hovered)))
          label({x:p.x,y:p.y+size*.84},eye.name,mint,eye.at);
      }
      if (ui.noWay) ring(ctx,pos(ui.noWay),14,red,2);
      for(const island of w.islands) {
        const landing=island.landing.water;
        if (!memory.isKnown(landing) && !memory.isKnown(island.centre)) continue;
        const centre=pos(island.centre);
        const open=unlocked(s,island.id);
        const labelled=onScreen(centre) && !nearBoat(centre) && hexDistance(s.at,landing)>1;
        if (labelled) {
          label(centre,island.name+(open?'':' · Sealed'),cleared(s,island.id)?mint:gold,island.centre);
        }
        if (open && (s.taken.includes(island.id) || island.id==='harbour')) mark(landing,'port',labelled?'':island.name);
      }
      for(const m of marks) {
        if(m.cutter && m.rescue && onScreen(pos(m.cutter.at)))
          distress(ctx,pos(m.cutter.at),pos(m.at),motion?now/1000:0,scale*.79);
        const focus=m.id==='lost' || s.bounty===m.id || same(m.at,selected?.destination)
          || m.type==='cutter' && !!m.rescue || selected?.roaming?.id===m.id;
        mark(m.at,m.type,m.label,focus,frame.lifts?.get(m.id));
      }
      // Under way the hull can be behind its last committed position.
      // Tapping the visible boat still stops it, even on a tight turn.
      if (route?.mode==='travel') {
        hits.unshift({...craft,y:craft.y-size*.25,w:size*.85,h:size*.55,at:s.at},
          {...craft,y:craft.y-size*1.05,w:size*.48,h:size*.55,at:s.at});
      }
    }
    if (!gl) drawSailboat(ctx,at,boat,size,motion?now/1000:0,s.hullId);
    ctx.restore();
    return !!frame.boatWake;
  }
  return {pick,draw,scan,models,horizon,wake,ocean};
}
