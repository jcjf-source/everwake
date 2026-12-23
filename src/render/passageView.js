import * as T from '../vendor/three.module.min.js';
import { waterAim, paintedAim } from './steering.js';
import { SEA } from './reachSky.js';
import { passageHull } from './passageHull.js';
import { bowSpray } from './bowSpray.js';
import { passageLand } from './passageLand.js';
import { oceanWeather } from './oceanWeather.js';
import { greatWake } from './passageChase.js';
import { passageStorm } from './passageStorm.js';
import { paintedOcean } from './paintedOcean.js';
import { sounding } from './livingWater.js';
import { sampleSwell } from './windSwell.js';
import { underKeel, createChase } from './keelMotion.js';
import { createKeelWash } from './keelWash.js';
import { drawEye, paintedSea, stormFront, lightningAt } from './seaSkyline.js';
import { shipArt, wash as paintedWash } from './voyageArt.js';
import { createAbyssView } from './abyssView.js';

// Pull away from the ship as the gate surfaces. By the end the outer
// pillars, the sun and the water before the stair all fit in the lens.
function pullBack(pose,at,time,aspect,motion) {
  const u=motion?Math.min(1,time/10.6):1;
  const wide=u*u*(3-2*u);
  const near=1-wide;
  const span=pose.z-at.z;
  pose.x+=span*((aspect>1?.145:.074)*wide-.13*near);
  pose.z+=span*(.11-.53*near);
  pose.y+=span*(.047-.104*near);
  pose.pitch-=near*.12;
  pose.angle+=near*.16;
  return pose;
}

/** Borrow the glass's storm, reflections and chains. The game owns the
 * course, visibility, heading and position throughout the crossing. */
export function passageView(canvas,{current,quality,motion,vessel,dawn=false}) {
  const ship=current().ship;
  const wash=createKeelWash();
  let aim,focus;
  function followSubject(subject) {
    if(!subject) {focus=null;return;}
    const r=subject.at.r-ship.at.r,q=subject.at.q-ship.at.q;
    const yaw=q || r?Math.atan2(q+r*.5,-r*Math.sqrt(3)/2):focus?.yaw??0;
    focus={yaw,high:subject.high,landfall:subject.landfall};
  }
  const release=dawn ? t=>motion?Math.min(1,Math.max(0,(t-1.1)/9.2)):1 : undefined;

  function populate({scene,water,glow,uniforms,low}) {
    const hull=passageHull(ship,glow,uniforms.clock,uniforms.sun);
    scene.add(hull.vessel);
    const spray=bowSpray(scene,hull,low,uniforms);
    const surface=water.mesh.material.uniforms;
    const swell=sounding(sampleSwell(uniforms.grain.value.image.data,low),surface);
    const land=dawn?null:passageLand(scene,glow,current,swell,uniforms,surface);
    const giant=dawn?null:greatWake(scene,glow,swell,surface.washFront.value);
    const clouds=dawn?null:passageStorm(scene,uniforms);
    const chase=createChase();
    const size=Math.pow(hull.length/18,.61);
    const origin=surface.waveOrigin.value;
    let boat,at,field,here;
    function follow(time,shot,aspect) {
      if(!dawn && here!==ship.at) {
        here=ship.at;
        field=oceanWeather(current());
        swell.set(field,ship);
      }
      boat=vessel();
      const {length,beam}=hull;
      at=underKeel(boat,time,length,beam,swell);
      const {x,z,X,Z,level,pitch,roll}=at;
      origin.set(X-x,Z-z);
      hull.vessel.position.set(x,SEA+level-.76-(boat.damaged?.68:0),z);
      hull.vessel.rotation.set(roll,boat.turn,pitch,'YZX');
      wash.sample(time,X,Z,boat.turn,boat.thrust,length,beam);
      const pose=chase(at,boat.turn,shot,aspect,time,size,motion,focus);
      // Ride over the seas between the lens and the ship. The glass never dips
      // under, and no crest stands in front of the deck for long.
      let clear=pose.y;
      for(const f of [0,.14,.3,.46]) {
        const px=pose.x+(x-pose.x)*f,pz=pose.z+(z-pose.z)*f;
        const sea=swell.height(px+X-x,pz+Z-z,time)+(f?3.4:7.5);
        const need=(sea-(level+2)*f)/(1-f);
        clear=(clear+need+Math.hypot(clear-need,2.2))*.5;
      }
      pose.y=clear;
      if(dawn) return pullBack(pose,at,time,aspect,motion);
      land(at,pose,time);
      giant(field?.shadow,ship,at,pose,time);
      clouds(field,at,pose);
      spray(boat,at,pose,time);
      return pose;
    }
    function light(camera) {
      hull.light(camera,boat);
      if(!dawn && !aim) aim=(x,y)=>{
        const ray=new T.Raycaster();
        ray.setFromCamera({x,y},camera);
        if(ray.intersectObject(hull.vessel,true).some(h=>h.object.isMesh)) return null;
        return land.pick(ray)??waterAim(ray.ray,at);
      };
    }
    return {follow,light,dispose(){land?.dispose();}};
  }

  const nearby=paintedOcean(current);
  function paint(c,w,h,t,shot) {
    const boat=vessel();
    const horizon=shot===2?.51:.415;
    const finished=dawn?release(t)>.5:ship.finished;
    paintedSea(c,w,h,horizon,t,boat.storm,finished);
    if (!finished || boat.storm) stormFront(c,w,h*horizon,t,lightningAt(t,boat.storm?1:.48));
    const k=Math.min(w/34,h/46)*(1+.29*shot);
    if(shot!==3 || !focus?.landfall) {
      drawEye(c,(x,z,y=0)=>({x:w*.5+(x-2.2*shot)*k,y:h*(horizon+.146)+(z*.283-y)*k}),{chains:ship.chains,finished},false,t);
    }
    const pick=!dawn?nearby(c,w,h,t,shot,boat,horizon,focus):null;
    aim=(x,y)=>pick?.(x,y)??paintedAim(boat.point,boat.turn,shot,x,y,focus);
    const width=Math.min(w*.81,h*.69)*(shot===0?.64:shot===3?.51:shot===1?.83:1);
    c.save();
    c.translate(w*.5,h*.696+Math.sin(t*1.1)*h*.012);
    c.rotate(.064*Math.sin(t*.84));
    c.scale((Math.cos(boat.turn)<0?-1:1)*width/300,width/300);
    shipArt(c,t,null,boat.damaged,ship);
    paintedWash(c,t,boat.thrust);
    c.restore();
  }
  const view=createAbyssView(canvas,quality(),ship,motion,{populate,paint,wash,release});
  return {...view,focus:followSubject,aim:(x,y)=>aim?.(x,y)};
}
