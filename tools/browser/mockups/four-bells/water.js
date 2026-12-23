import { phaseOf } from '../../../../src/bells/rivals.js';
import { SEA_BEASTS } from '../../../../src/render/seaBeasts.js';
import { shipPlan } from '../../../../src/render/shipPlans.js';
import { coastLight } from '../../../../src/render/voyageSea.js';
import { SEAS } from '../../../../src/data/archipelago.js';
import { RIVALS } from '../../../../src/bells/crossing.js';
import { flagship } from './profiles.js';
import { angle, clamp, DEG, distance, helm, samples, step } from '../sea-duel/courses.js';
import { arrow, circle, line, route, silhouette, swath } from '../sea-duel/ink.js';
import { leg } from '../../../../src/bells/navigation.js';
import { BELLS, SHIP } from '../../../../src/bells/cards.js';
import { kind } from '../../../../src/bells/deck.js';
import { outfit } from './stations.js';

const GOLD='#ffda80',SKY='#8cfce9',RED='#ff795f',PAPER='#fff6da';

function bearingLine(c,shot,fan) {
  const {arc,target,hits,range}=shot;
  const tone=hits?SKY:PAPER;
  if(fan) swath(c,{...arc,far:Math.min(arc.far,range+19)},false,hits);
  if(hits) {
    line(c,arc.at,target,'#031618af',3.75);
    line(c,arc.at,target,SKY,1.7,[5,3]);
    circle(c,target,14,SKY,1.7,[5,3]);
  } else {
    line(c,arc.at,step(arc.at,arc.h,Math.min(arc.far,range)),tone,1.38,[4,4]);
  }
  silhouette(c,arc.at,tone);
  silhouette(c,target,RED);
}

export function paintCourse(c,p,running) {
  if(p.state.cardOrders===true) return;
  c.save();
  c.lineJoin=c.lineCap='round';
  const preview=p.trial??p;
  if(!preview.stopped && (!running || !p.sunk && !p.transition)) {
    swath(c,p.incoming,true);
    if(p.windup?.ready) {
      const {at,h,half,near,far}=p.incoming;
      c.strokeStyle='#ffcf81';
      c.lineWidth=2.4;
      for(const radius of [near,far]) {
        c.beginPath();
        c.arc(at.x,at.z,radius,h-half,h+half);
        c.stroke();
      }
    }
  }
  route(c,p.enemy,RED,1.9,[5.2,3.2],.93);
  const changed=distance(p.end,preview.end)>1;
  const tone=changed?SKY:GOLD;
  route(c,preview.sail,changed?'#3de2c750':'#ffa63570',7);
  route(c,preview.sail,tone,3.15,[],1.1);
  for(let i=0;i<4;i++) {
    arrow(c,p.enemy((i+.61)/4),RED,5.7);
    arrow(c,preview.sail((i+.57)/4),PAPER,6.7);
  }
  if(!running) {
    const e=preview.events[preview.focus];
    const active=e.shot||(p.tracing?null:preview.shots.at(-1)?.shot);
    for(const ev of preview.events) {
      circle(c,ev.at,5.5,tone,1.65);
      circle(c,ev.target,3.1,RED,1.2);
      if(!p.tracing && ev.shot && ev.shot!==active) bearingLine(c,ev.shot,false);
    }
    const tip={...step(preview.end,preview.end.h,39),h:preview.end.h};
    line(c,preview.end,tip,tone,1.95);
    arrow(c,tip,tone,8);
    if(p.tracing) {
      circle(c,preview.end,10,preview.hurt?RED:SKY,2.5);
      circle(c,e.at,27,SKY,1.75,[4,3]);
      circle(c,e.target,24,RED,1.2,[4,3]);
    } else silhouette(c,p.incoming.at,RED);
    if(active) bearingLine(c,active,true);
    const party=preview.boarding;
    if(party) {
      const {at,target}=party;
      const hue=party.cmd.suppress?SKY:GOLD;
      line(c,at,target,'#160816eb',5.4);
      line(c,at,target,hue,2.7,[4,2]);
      const h=Math.atan2(target.z-at.z,target.x-at.x);
      for(const t of [.36,.62]) arrow(c,{...step(at,h,t*party.gap),h},hue,8);
      circle(c,target,18,hue,2.5);
      silhouette(c,target,hue);
    }
    if(!p.tracing && (!active || distance(e.at,active.at)>12)) {
      silhouette(c,e.target,RED);
      circle(c,e.target,15,RED,1.32,[3,3]);
      circle(c,e.at,13,tone,1.25,[3,3]);
    }
    if(preview.collision!==null) circle(c,preview.sail(preview.collision),26,RED,3,[4,3]);
  }
  c.restore();
}

// Bound the available water once at the beginning of each pass. The
// camera stays still as the captain edits and reorders cards.
function rotate({x,z},a) {
  return {x:x*Math.cos(a)-z*Math.sin(a),z:z*Math.cos(a)+x*Math.sin(a)};
}

export function bounds(p) {
  // Keep a steady horizon through each hand. At the start of the next
  // one, ease the high camera aside if the nearer hull hides its rival.
  if(p.state.cardOrders===true) {
    const a=p.state.player,b=p.state.enemy;
    const bearing=Math.atan2(b.z-a.z,b.x-a.x);
    const skew=angle(2*bearing)/2;
    const yaw=skew-clamp(skew,-.53,.53);
    return {x:0,z:0,yaw,width:250,depth:250,orbit:true};
  }
  // Plot in the ship's frame, with the bow pointing up. Keep this
  // bearing through every edit, even when a card reverses our course.
  const yaw=angle(p.state.player.h+Math.PI/2);
  const local=q=>rotate(q,-yaw);
  const points=samples(p.enemy,1,12).map(local);
  const mast=(list,rise)=>({z:Math.min(...list.map(q=>q.z))-6,rise});
  const masts=[mast(points,44)];
  // A Tack followed by a Hook can finish well astern. Walk the four
  // bells once per hand, treating any non-sailing card as a straight leg.
  // Include even unplayable combinations so repair and refit never pan
  // the view while a player is inspecting a card.
  const moves=[...SHIP,...p.state.deck.hand.map(kind)].map(id=>p.kit[id]).filter(c=>c.bend || c.extra);
  const own=[local(step(p.state.player,p.state.player.h,-29))];
  function visit(from,bell,trim,used) {
    for(let i=-1;i<moves.length;i++) {
      const flag=i<0?0:1<<i;
      if(used & flag) continue;
      const move=leg(moves[i],trim);
      const end=helm(from,move.bend,move.run)(1);
      own.push(end);
      if(bell+1<BELLS.length) visit(end,bell+1,move.trim,used|flag);
    }
  }
  visit({...local(p.state.player),h:-Math.PI/2},0,0,0);
  masts.push(mast(own,27));
  points.push(...own);
  const x=points.map(q=>q.x),z=points.map(q=>q.z);
  const l=Math.min(...x),r=Math.max(...x),t=Math.min(...z),b=Math.max(...z);
  const centre={x:(l+r)/2,z:(t+b)/2};
  return {...rotate(centre,yaw),yaw,centre,width:r-l+81,depth:b-t+71,points,masts};
}

// Solve the distance needed to keep the upper mast and the nearest
// navigable water inside the camera. A low angle gives waves real depth.
export function fit(box,w,h) {
  const aspect=w/h;
  const fov=25;
  if(box.orbit) {
    const tilt=clamp(.54/aspect,.16,.66);
    const k=Math.tan(fov*DEG/2),s=Math.sin(tilt),c=Math.cos(tilt);
    const radius=box.width/2;
    const edge=radius*Math.hypot(c,1/(aspect*k*.94));
    const near=radius*(c+s/(k*.73));
    const rear=radius*(s/(k*.82)-c)+48*(s+c/(k*.82));
    return {x:0,z:0,yaw:box.yaw,far:Math.max(edge,near,rear),fov,tilt};
  }
  const tilt=clamp(.96/aspect,.66,1.09);
  const c=Math.cos(tilt),s=Math.sin(tilt),k=Math.tan(fov*DEG/2);
  const high=1-2*clamp((w<=760?63:37)/h,.056,.23);
  const low=1-2*clamp((w<=760?81:56)/h,.082,.30);
  const edge=k*aspect*(w<600?.88:.93);
  const a=c+s/(k*low),b=s/(k*high)-c;
  const half=(box.depth-71)/2;
  let z=box.centre.z+(a-b)*half/(a+b);
  let far=a*(half+box.centre.z-z);
  for(const point of box.points) far=Math.max(far,(point.z-z)*c+(Math.abs(point.x-box.centre.x)+19)/edge);
  for(const {z:back,rise} of box.masts) {
    const rear=s/(k*.94)-c;
    const short=(z-back)*rear+rise*(s+c/(k*.94))-far;
    const shift=Math.max(0,short/(a+rear));
    z-=shift;
    far+=a*shift;
  }
  return {...rotate({x:box.centre.x,z},box.yaw),yaw:box.yaw,far,fov,tilt};
}

// Keep the two sides of the plotting surface legible through a full
// turn. Leave the sky and the actual waterline reflections untouched.
function plotLighting(uniforms) {
  const sources=[];
  for(const key of ['sun','stormLight','strikes']) {
    const copy=source=>{
      const dest=source.clone();
      sources.push({source,dest});
      return dest;
    };
    const {value}=uniforms[key];
    uniforms[key]={value:Array.isArray(value)?value.map(copy):copy(value)};
  }
  let region;
  return (yaw,waterline,state)=>{
    if(region!==state.sea) {
      region=state.sea;
      const light=region==null?[.36,.031,.049]:coastLight(region)[3];
      uniforms.crestLight.value.set(...light);
      uniforms.redSea.value=region==null?.68:.92;
    }
    const turn=yaw*(1-waterline),c=Math.cos(turn),s=Math.sin(turn);
    for(const {source,dest} of sources) {
      const {x,y,z}=source;
      dest.set(x*c-z*s,y+.16*(1-waterline),z*c+x*s).normalize();
    }
  };
}

function design(state,foe) {
  if(state.sea==null) return;
  return foe?shipPlan(RIVALS[state.sea].kind):flagship(state.hullId);
}

const waterTint=state=>SEAS[state.sea]?.colour;
export const sceneOptions={bounds,paintCourse,fit,outfit,plotLighting,design,waterTint};

// The campaign's silhouettes, banner, fittings and carvings follow the
// selected ship from the map. No campaign modules are fetched by the trial.
export function campaignScene(ship,passageHull) {
  const build=ship.bells.builds[ship.hullId]??{};
  const ranks={...ship.ranks};
  if(build.weapon==='cannon'||build.weapon==='swivels') ranks.guns=Math.max(1,ranks.guns);
  if(build.weapon==='ballista') ranks.point=Math.max(1,ranks.point);
  if(build.fitting==='sails') ranks.silks=Math.max(2,ranks.silks);
  const hero={...flagship(ship.hullId),
    mount:(glow,clock,sun)=>passageHull({...ship,ranks},glow,clock,sun)};
  return {...sceneOptions,design(state,foe) {
    if(!foe) return hero;
    const {kind,stages}=state.rival;
    if(!SEA_BEASTS.includes(kind)) return shipPlan(kind);
    const phase=phaseOf(state);
    return {beast:kind,phase,key:kind+phase,length:kind==='leviathan'?144:stages>1?117:95,
      beam:kind==='leviathan'?78:stages>1?60:34,lantern:0xff781a};
  }};
}
