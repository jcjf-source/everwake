/** The four bearings in the captain's glass. Positions are metres above
 * sea level. Angles are horizontal offset and pitch on a unit plane. */
import { dropCanvas } from './freeCanvas.js';
import * as T from '../vendor/three.module.min.js';
import { createRng } from '../core/rng.js';
import { createReachSky, SEA, LIGHTHOUSE } from './reachSky.js';
import { buildAnchors } from './reachAnchors.js';
import { createReachWater } from './reachWater.js';
import { createStorm } from './reachStorm.js';
import { gateRise } from './gateRise.js';
import { buildModel } from './figureModels.js';
import { drawEye, paintedSea, stormFront, lightningAt } from './seaSkyline.js';

const views=[
  // x, height, z, bearing, elevation, vertical span, horizontal minimum
  [0,238,20,.035,-.028,.535,.828],
  [-390,142,-753,-.17,.193,.392,.346],
  [368,158,-1120,.173,.158,.396,.372],
  [405,137,-229,.353,.159,.392,.374],
];
const ease=t=>t*t*(3-2*t);
function lens(from,to,progress,aspect) {
  const p=ease(Math.max(0,Math.min(1,progress)));
  const [x,y,z,yaw,pitch,tan,span]=from.map((v,i)=>v+(views[to][i]-v)*p);
  return {x,y,z,yaw,pitch,fov:Math.min(117,360/Math.PI*Math.atan(Math.max(tan,span/aspect)))};
}

function sparks() {
  const image=document.createElement('canvas');
  image.width=image.height=64;
  const c=image.getContext('2d');
  const g=c.createRadialGradient(32,32,0,32,32,32);
  g.addColorStop(0,'white');
  g.addColorStop(.25,'#ffffff66');
  g.addColorStop(1,'#ffffff00');
  c.fillStyle=g;
  c.fillRect(0,0,64,64);
  return new T.CanvasTexture(image);
}

function scaleMarkers(scene) {
  const lighthouse=new T.Mesh(buildModel('coast:lighthouse'),
    new T.MeshLambertMaterial({vertexColors:true}));
  lighthouse.scale.setScalar(24);
  lighthouse.rotation.z=-.081;
  lighthouse.position.set(LIGHTHOUSE[0],SEA+1,LIGHTHOUSE[1]);
  scene.add(lighthouse);
  const stone=new T.DodecahedronGeometry(1,0);
  const material=new T.MeshLambertMaterial({color:0x352835,flatShading:true});
  for(let i=0;i<11;i++) {
    const rock=new T.Mesh(stone,material);
    rock.position.copy(lighthouse.position);
    rock.position.x+=i===0?0:Math.cos(i*2.4)*32;
    rock.position.z+=i===0?0:Math.sin(i*2.4)*29;
    rock.scale.set(31,17-i,24);
    rock.rotation.y=i;
    scene.add(rock);
  }
  // The ships at the foot of the stones are the same carved silhouettes
  // that sail the map. They are too far off to identify a particular crew.
  const hull=buildModel('coast:boatRaider');
  const sail=new T.MeshLambertMaterial({vertexColors:true,color:0xa598a1});
  const wrecks=[[-532,-1420,15],[-453,-1350,13],[521,-2090,14],[634,-1480,13]].map(([x,z,size],i)=>{
    const boat=new T.Mesh(hull,sail);
    boat.position.set(x,SEA,z);
    boat.rotation.y=-.3+i*2.4;
    boat.scale.setScalar(size);
    scene.add(boat);
    return boat;
  });
  return t=>wrecks.forEach((v,i)=>{
    v.position.y=SEA-1+4.4*Math.sin(t*.7+i*2.34);
    v.rotation.z=Math.sin(t*.92+i*2.31)*.066+(i===1?-.34:.03);
  });
}

function seaGlass(canvas,gl,quality,ship,passage,sever) {
  const renderer=new T.WebGLRenderer({canvas,context:gl});
  renderer.outputEncoding=T.sRGBEncoding;
  const scene=new T.Scene();
  const camera=new T.PerspectiveCamera(58,1,.8,16384);
  const sky=createReachSky(createRng(1037).next);
  const water=createReachWater(sky,quality,{released:ship.finished,redSea:true,wash:passage?.wash});
  const random=createRng(9282).next;
  const glow=sparks();
  const uniforms=sky.material.uniforms;
  const storm=createStorm(scene,random,glow,quality.tier==='low',uniforms);
  const flotsam=scaleMarkers(scene);
  const release=buildAnchors(scene,random,glow,ship.chains,sever);
  const light=new T.HemisphereLight(0x9a8594,0x482936,.68);
  const sun=new T.DirectionalLight(0xff7f50,1.37);
  const cold=new T.DirectionalLight(0x9fb8ff,.51);
  sun.position.set(-5.2,2.6,-10);
  cold.position.set(7,5,-4);
  scene.add(sky,water.mesh,light,sun,cold);
  uniforms.daylight.value=1;
  const tracking=passage?.populate({scene,water,uniforms,glow,low:quality.waterQuality===0});
  const released=!!ship.finished;
  const gate=released && gateRise(scene,random,uniforms.clock,!!passage?.release,quality.tier==='low');
  const sunrise=new T.Color(0xffdb96);
  const eclipse=sun.color.clone();
  let width=0,height=0;
  return {
    draw(w,h,time,pose,shot) {
      if(width!==w || height!==h) {
        width=w;
        height=h;
        renderer.setPixelRatio(Math.min(devicePixelRatio,quality.glMaxDpr,Math.sqrt(1760000/(w*h))));
        renderer.setSize(w,h,false);
        camera.aspect=w/h;
      }
      const {x,y,z,yaw,pitch,fov,angle}=tracking?.follow(time,shot,camera.aspect)??release?.follow(time,camera.aspect)??pose;
      const heave=tracking || release?0:Math.sin(time*.39)*1.72;
      camera.position.set(x,SEA+y+heave,z);
      camera.lookAt(x+(angle==null?yaw:Math.sin(angle))*1500,SEA+y+pitch*1500,z-(angle==null?1:Math.cos(angle))*1500);
      camera.fov=fov;
      camera.updateProjectionMatrix();
      // Move the dense inner rings with the glass. The shader evaluates
      // every crest in metre coordinates so the sea stays in place.
      water.mesh.position.set(x,0,z);
      uniforms.clock.value=time;
      const day=passage?.release?.(time)??Number(released);
      uniforms.cleared.value=water.mesh.material.uniforms.released.value=day;
      if (gate) gate(day);
      uniforms.flash.value=Math.max(storm(time,1-day,day),release?.flash(time)??0);
      sun.color.copy(eclipse).lerp(sunrise,day);
      light.intensity=.68+.41*day;
      cold.intensity=.21+uniforms.flash.value*.51+.23*day;
      flotsam(time);
      if(tracking) {
        camera.updateMatrixWorld();
        tracking.light(camera);
      }
      water.prepare(renderer,scene,camera);
      renderer.render(scene,camera);
    },
    dispose() {
      tracking?.dispose();
      const resources=new Set([glow]);
      scene.traverse(obj=>{
        if(obj.geometry) resources.add(obj.geometry);
        if(obj.material) resources.add(obj.material);
        if(obj.isInstancedMesh) resources.add(obj);
      });
      for(const r of resources) r.dispose();
      if (!gl.isContextLost()) renderer.resetState();
      renderer.dispose();
    },
  };
}

// Keep a moving, fully illustrated view on Canvas-only clients.
function paintedGlass(canvas,ship,passage) {
  const c=canvas.getContext('2d');
  return {
    draw(w,h,t,{yaw,fov},shot) {
      const scale=Math.min(devicePixelRatio,1.5);
      if(canvas.width!==Math.round(w*scale) || canvas.height!==Math.round(h*scale)) {
        canvas.width=Math.round(w*scale);
        canvas.height=Math.round(h*scale);
        c.setTransform(scale,0,0,scale,0,0);
      }
      if(passage) return passage.paint(c,w,h,t,shot);
      paintedSea(c,w,h,.445,t,false,ship.finished);
      if (!ship.finished) stormFront(c,w,h*.445,t,lightningAt(t,.7));
      const k=Math.min(w/34,h/46)*Math.min(1.6,Math.max(1,65/fov));
      drawEye(c,(x,z,y=0)=>({x:w*.5+(x-yaw*13)*k,y:h*.618+(z*.283-y)*k}),ship,false,t);
    },
    dispose(){},
  };
}

export function createAbyssView(canvas,quality,ship,motion,passage=null,sever=false) {
  const gl=canvas.getContext('webgl2',{antialias:quality.antialias,alpha:false});
  let view;
  if(gl && !gl.isContextLost()) {
    try { view=seaGlass(canvas,gl,quality,ship,passage,motion && sever); }
    catch { /* The painted view does not need the 3D renderer. */ }
  }
  if(!view) {
    // A canvas that has owned a WebGL context cannot also provide 2D.
    if(gl) {
      dropCanvas(canvas);
      const fresh=canvas.cloneNode(false);
      canvas.replaceWith(fresh);
      canvas=fresh;
    }
    view=paintedGlass(canvas,ship,passage);
  }
  const born=performance.now();
  let frame,start=born,last=0,bearing=0,previous=views[0],nowAt=views[0];
  function paint(now) {
    if(motion) frame=requestAnimationFrame(paint);
    if((motion && now-last<33) || document.hidden) return;
    last=now;
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w || !h) return;
    const u=motion ? Math.min(1,(now-start)/1670) : 1;
    const pose=lens(previous,bearing,u,w/h);
    nowAt=previous.map((v,i)=>v+(views[bearing][i]-v)*ease(u));
    view.draw(w,h,motion?(now-born)*.001:0,pose,bearing);
  }
  const refresh=()=>{
    cancelAnimationFrame(frame);
    last=0;
    frame=requestAnimationFrame(paint);
  };
  const resize=new ResizeObserver(refresh);
  resize.observe(canvas);
  return {
    update() { if(!motion) refresh(); },
    point(index) {
      previous=nowAt;
      start=performance.now();
      bearing=index;
      refresh();
    },
    dispose() {
      cancelAnimationFrame(frame);
      resize.disconnect();
      view.dispose();
      // Leave a fresh canvas for the next look: two of these are kept on the page, and each would hold a context between.
      dropCanvas(canvas);
      canvas.replaceWith(canvas.cloneNode(false));
    },
  };
}
