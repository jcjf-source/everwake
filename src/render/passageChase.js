/** Distant battles and the great wake seen from the deck. The only
 * translation between orders is interpolation over the player's mile. */
import * as T from '../vendor/three.module.min.js';
import { buildModel } from './figureModels.js';
import { MILE } from './keelMotion.js';
import { SEA } from './reachSky.js';
import { heading } from './oceanWeather.js';

const {sin,cos}=Math;
const limit=n=>Math.min(1,Math.max(n,0));
function light(parent,glow,colour) {
  const lamp=new T.Sprite(new T.SpriteMaterial({map:glow,color:colour,
    blending:T.AdditiveBlending,transparent:true,depthWrite:false}));
  parent.add(lamp);
  return lamp;
}

// Ease the latest position through the same glide as the player.
export function approach(ship,boat) {
  return 1-limit(Math.hypot(ship.at.q+.5*ship.at.r-boat.u,ship.at.r*Math.sqrt(3)/2-boat.v));
}

export function greatWake(scene,glow,swell,front) {
  const model=new T.Mesh(buildModel('coast:leviathan'),new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}));
  const fins=[];
  const slate=new T.MeshLambertMaterial({color:0x172842,flatShading:true});
  for(let i=0;i<5;i++) {
    const back=new T.Mesh(new T.DodecahedronGeometry(1,0),slate);
    back.position.set(0,-.07,-.46-i*.35);
    back.scale.set(.63-i*.09,.46-i*.044,.59);
    const fin=new T.Mesh(new T.ConeGeometry(.36,.91,5),slate);
    fin.rotation.x=-.54;
    fin.position.set(0,1.05,-.14);
    back.add(fin);
    fins.push(back);
    model.add(back);
  }
  const eyes=[];
  for(const side of [-1,1]) for(let j=0;j<4;j++) {
    const eye=light(model,glow,0x59f5d7);
    eye.position.set(side*(.43+j*.061),.447-j*.067,.476-j*.046);
    eyes.push(eye);
  }
  scene.add(model);
  model.visible=false;
  let last,here;
  return function draw(now,ship,at,camera,t) {
    if(here!==now) {last=here;here=now;}
    front.set(0,0,0,0);
    model.visible=false;
    if(!now) return;
    const glide=last?approach(ship,at):1;
    const mix=k=>now.at[k]+((last?.at[k]??now.at[k])-now.at[k])*(1-glide);
    const a=mix('q')+.5*mix('r')-at.u,b=mix('r')*Math.sqrt(3)/2-at.v;
    const range=Math.hypot(a,b);
    if(range>36) return;
    const x=a*MILE,z=b*MILE;
    front.set(at.X+x,at.Z+z,1,Number(ship.quiet));
    const forward=a*sin(camera.angle)-b*cos(camera.angle);
    const seen=limit((range-1.65)/2.4)*limit((36-range)/9)*limit((forward+2.8)/3);
    if(!seen) return;
    const target=Math.PI*.5-heading(now);
    const delta=last?heading(now)-heading(last):0;
    const yaw=target+Math.atan2(sin(delta),cos(delta))*(1-glide);
    const crest=swell.height(at.X+x,at.Z+z,t);
    const rise=.53+.13*sin(t*.68)+.048*sin(t*.35);
    const scale=106;
    model.visible=true;
    model.position.set(at.x+x,SEA+crest+scale*(rise*seen-1.01),at.z+z);
    model.rotation.set(.041*sin(t*.72),yaw,.032*cos(t*.47),'YXZ');
    model.scale.setScalar(scale);
    for(const [i,eye] of eyes.entries()) eye.scale.setScalar(.29+.055*sin(2*t+i));
    for(const [i,fin] of fins.entries()) {
      fin.position.x=.084*i*sin(t*.84-.6*i);
      fin.position.y=.05*sin(t*.7-.7*i);
    }
  };
}

function plume(group,colour) {
  const points=[];
  for(let i=0;i<54;i++) {
    const a=i*2.39996,r=.42+.25*sin(i*6.7);
    const x=r*cos(a),y=1.45+.95*cos(i*13.47),z=r*sin(a);
    points.push(x*.75,y*.64,z*.75,x,y,z);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(points,3));
  const spray=new T.LineSegments(g,new T.LineBasicMaterial({color:colour,transparent:true,depthWrite:false}));
  group.add(spray);
  return spray;
}

export function crossfire(scene,glow) {
  const fire=new T.Group();
  const flare=light(fire,glow,0xff4e21),ember=light(fire,glow,0xffdf98);
  const flash=light(fire,glow,0xff9444),round=light(fire,glow,0xffdc89);
  const smoke=plume(fire,0xffb471),spray=plume(fire,0xd3faff);
  scene.add(fire);
  return function draw(marks,time) {
    fire.visible=false;
    for(const {model:cutter,data,active} of marks.values()) {
      if(!active || !cutter.visible || !data.hunter || !data.rescue) continue;
      const foe=marks.get(data.hunter)?.model;
      const c=cutter.position;
      fire.visible=true;
      const t=(time+.5)%4.8;
      const duration=limit(t/4.8);
      const lift=31+64*sin(Math.PI*duration);
      flare.position.set(c.x-42*duration,c.y+lift,c.z);
      flare.scale.setScalar(56+8*sin(9*t));
      ember.position.copy(flare.position);
      ember.scale.setScalar(17);
      smoke.position.copy(flare.position);
      smoke.scale.set(9,-12,7);
      smoke.material.opacity=.56;
      const shot=(time+1.27)%3.2;
      flash.position.copy(c).y+=8;
      flash.scale.setScalar(55*Math.max(0,1-shot*3));
      const flying=foe?.visible && shot<1.3;
      round.visible=!!flying;
      if(flying) {
        const x=shot/1.3;
        round.position.lerpVectors(c,foe.position,x);
        round.position.y+=8+31*sin(Math.PI*x);
        round.scale.setScalar(15);
      }
      const hit=(shot-1.3)/1.24;
      spray.visible=!!foe?.visible && hit>0 && hit<1;
      if(spray.visible) {
        spray.position.copy(foe.position);
        spray.scale.set(31*hit,23*sin(Math.PI*hit),31*hit);
        spray.material.opacity=(1-hit)*.94;
      }
      return;
    }
  };
}
