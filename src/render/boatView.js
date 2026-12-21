/** Waterline bearings on the overworld. Routes are smooth ribbons and
 * each contact is picked at the same projected point where it is drawn. */
import { hexDistance, hexEquals } from '../world/hex.js';
import { availableMarks, cleared, unlocked } from '../world/seaChart.js';
import { BASE_HEX_SIZE } from './camera.js';
import { project } from './tiltView.js';
import { createBoatWake, drawSailboat } from './boatWake.js';
import { markName } from '../systems/fleet.js';

const tau=2*Math.PI, gold='#ffdc8f',mint='#9ff5dd',red='#ff9278';
const emblems={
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

function line(ctx,points,colour,size) {
  if (points.length<2) return;
  ctx.beginPath();
  ctx.moveTo(points[0].x,points[0].y);
  for(let i=1;i<points.length-1;i++) {
    const p=points[i],b=points[i+1];
    ctx.quadraticCurveTo(p.x,p.y,(p.x+b.x)/2,(p.y+b.y)/2);
  }
  ctx.lineTo(points.at(-1).x,points.at(-1).y);
  ctx.strokeStyle='#09202f9c';
  ctx.lineWidth=size+2;
  ctx.stroke();
  ctx.strokeStyle=colour;
  ctx.lineWidth=size;
  ctx.setLineDash([8,6]);
  ctx.stroke();
  ctx.setLineDash([]);
}

export function seaProjection(view) {
  if (view.kind==='tilt') return (x,z,y=0)=>project(view,x*BASE_HEX_SIZE,z*BASE_HEX_SIZE,y*BASE_HEX_SIZE);
  return (x,z,y=0)=>({x:view.originX+x*view.size,y:view.originY+(z-y*.92)*view.size});
}

export function createBoatView() {
  let hits=[];
  const foam=createBoatWake();
  function pick(point) {
    return hits.find(h=>Math.abs(point.x-h.x)<h.w && Math.abs(point.y-h.y)<h.h)?.at;
  }
  function draw(ctx,frame,game,route,ui,now,motion,gl) {
    const {boat,view,width,height}=frame;
    const {ship:s,world:w,memory}=game;
    const at=seaProjection(view);
    const pos=h=>at(Math.sqrt(3)*(h.q+h.r/2),1.5*h.r);
    const size=view.size;
    const craft=at(boat.x,boat.z);
    const onScreen=p=>p.x>-26 && p.y>-16 && p.x<width+26 && p.y<height+16;
    const tick=foam(ctx,boat,at,size,now,motion);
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
    function mark(h,kind,text,focus=false) {
      const p=pos(h);
      if (!onScreen(p) || nearBoat(p)) return;
      const [path,colour]=emblems[kind];
      ctx.save();ctx.translate(p.x,p.y);ctx.scale(scale,scale);
      if (focus) ring(ctx,{x:0,y:0},16,gold);
      ring(ctx,{x:0,y:0},11.5,colour,1.35,'#061c2cdd');
      if (!icons.has(kind)) icons.set(kind,new Path2D(path));
      ctx.lineWidth=1.8;ctx.stroke(icons.get(kind));
      ctx.restore();
      hits.unshift({...p,w:14*scale,h:14*scale,at:h});
      if (text && (focus || same(h,ui.hovered) || hexDistance(s.at,h)<=3))
        label({x:p.x,y:p.y-21*scale},text,colour,h);
    }
    if (boat.aboard) {
      const selected=ui.preview;
      const path=route?.path ?? [];
      if (path.length) {
        const points=[craft,...path.map(pos)];
        const split=path.findIndex(h=>same(h,selected?.intercept))+1;
        ctx.save();
        // The line begins beyond the bow, even as the boat turns.
        const clip=new Path2D();clip.rect(0,0,width,height);
        clip.ellipse(craft.x,craft.y-size*.47,size*boat.scale*1.1,size*boat.scale*1.22,0,0,tau);
        ctx.clip(clip,'evenodd');
        if (split>0) line(ctx,points.slice(split),'#f8e4b8a8',1.6);
        line(ctx,split?points.slice(0,split+1):points,gold,2.4);
        ctx.restore();
        if (split) ring(ctx,points[split],14,red,2,'#db62372b');
        if (!nearBoat(points.at(-1))) ring(ctx,points.at(-1),18,gold,2,'#f4c35729');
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
      for(const m of availableMarks(w,s)) {
        if (!memory.isKnown(m.at)) continue;
        mark(m.at,m.type,markName(m),s.bounty===m.id || same(m.at,selected?.destination));
      }
      if (s.flotsam) mark(s.flotsam.at,'wreck','Lost cargo',true);
      const h=ui.hovered;
      if (h && !nearBoat(pos(h)) && !path.length && !ui.noWay)
        ring(ctx,pos(h),7,w.isSailable(h) || w.tileAt(h)?.island?gold:red,1.4);
    }
    if (!gl) drawSailboat(ctx,at,boat,size,motion?now/1000:0,s.hullId);
    ctx.restore();
    return tick;
  }
  return {pick,draw};
}
