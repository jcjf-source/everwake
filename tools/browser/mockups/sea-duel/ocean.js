import * as T from '../../../../src/vendor/three.module.min.js';
import { createRng } from '../../../../src/core/rng.js';
import { createReachSky, SEA } from '../../../../src/render/reachSky.js';
import { createReachWater } from '../../../../src/render/reachWater.js';
import { createStorm } from '../../../../src/render/reachStorm.js';
import { sampleSwell } from '../../../../src/render/windSwell.js';
import { createKeelWash, keelWash } from '../../../../src/render/keelWash.js';
import { buildAnchors } from '../../../../src/render/reachAnchors.js';
import { buildBoat, halo } from './boats.js';
import { battery } from './volley.js';
import { beacons } from './beacons.js';
import { roll } from './pass.js';
import { drawInk } from './ink.js';
import { lens, framing, survey } from './layout.js';
import { angle, clamp, lerp } from './courses.js';

// A transparent pass over exactly the same moving mesh lets the hulls
// obscure the lines. Use the corsair's own stern history for its wash.
function markings(water,enemyWash,small,paintCourse) {
  const sheet=document.createElement('canvas');
  const size=sheet.width=sheet.height=small?1152:2048;
  const c=sheet.getContext('2d');
  const ink=new T.CanvasTexture(sheet);
  ink.flipY=false;
  ink.anisotropy=4;
  const rect=new T.Vector3();
  const alpha={value:1};
  const base=water.mesh.material;
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,
    uniforms:{...base.uniforms,track:{value:enemyWash.points},sheet:{value:ink},rect:{value:rect},strength:alpha},
    defines:base.defines,vertexShader:base.vertexShader,
    fragmentShader:`
      varying vec3 surface;
      uniform vec2 waveOrigin;
      uniform vec3 rect;
      uniform sampler2D sheet;
      uniform float strength;
      uniform float clock;
      ${keelWash}
      void main(){
        vec2 p=surface.xz+waveOrigin;
        vec2 uv=(p-rect.xy)/rect.z+.5;
        vec4 pigment=texture2D(sheet,uv);
        if(any(greaterThan(abs(uv-.5),vec2(.5)))) pigment.a=0.;
        float chop=sin(dot(p,vec2(.57,.32))+clock*3.1)*.27;
        float froth=.56+.27*sin(p.x*.75+chop*4.+clock*1.9)
          +.19*cos(p.y*1.6-p.x*.13+clock*.73+chop*3.);
        float foam=clamp(trailingFoam(p,chop,froth),.0,.81);
        vec3 shadow=underHull(p,vec3(1.),froth);
        float shade=1.-shadow.b;
        float a=pigment.a*strength;
        float wake=max(shade,foam)*(1.-a);
        vec3 dye=vec3(.06,.019,.034)+vec3(.92,.75,.66)*foam;
        gl_FragColor=vec4((pigment.rgb*a+dye*wake)/max(.001,wake+a),a+wake);
      }`
  });
  const film=new T.Mesh(water.mesh.geometry,material);
  film.frustumCulled=false;
  film.renderOrder=2;
  water.mesh.add(film);
  function paint(p,view,running) {
    const span=Math.max(540,view.width,view.depth)*1.26;
    rect.set(view.x,view.z,span);
    const s=size/span;
    c.resetTransform();
    c.clearRect(0,0,size,size);
    c.setTransform(s,0,0,s,size/2-s*view.x,size/2-s*view.z);
    paintCourse(c,p,running);
    ink.needsUpdate=true;
  }
  return {paint,alpha,ink};
}

function resetWash(wash) {
  // Keep the uniform array references already held by the water.
  const next=createKeelWash();
  const points=wash.points;
  wash.sample=(...args)=>{
    next.sample(...args);
    next.points.forEach((p,i)=>points[i].copy(p));
  };
}

export function ocean(canvas,gl,{paintCourse=drawInk,bounds=framing,fit=survey,outfit,plotLighting,design,quality}={}) {
  const renderer=new T.WebGLRenderer({canvas,context:gl});
  renderer.outputEncoding=T.sRGBEncoding;
  const scene=new T.Scene();
  const camera=new T.PerspectiveCamera(30,1,.5,18000);
  const low=quality?.tier==='low' || window.matchMedia('(max-width: 720px)').matches;
  // The battle was drawn for the middle water. High doesn't add to it.
  const waterQuality=Math.min(1,quality?.waterQuality??1);
  const sharpest=Math.min(1.8,quality?.glMaxDpr??1.8);
  const sky=createReachSky(createRng(1037).next);
  const uniforms=sky.material.uniforms;
  const random=createRng(9282).next;
  const spark=halo();
  const washes=[createKeelWash(),createKeelWash()];
  const water=createReachWater(sky,{waterQuality},{redSea:true,wash:washes[0]});
  const lightPlot=plotLighting?.(water.mesh.material.uniforms);
  // Darker intervening water gives the plans enough contrast.
  water.mesh.material.uniforms.redSea.value=.68;
  const ink=markings(water,washes[1],low,paintCourse);
  const storm=createStorm(scene,random,spark,low,uniforms);
  buildAnchors(scene,random,spark,0);
  const light=new T.HemisphereLight(0xffdeb9,0x765a78,.86);
  const sun=new T.DirectionalLight(0xffa672,1.11);
  const cold=new T.DirectionalLight(0x9ab8ff,.64);
  sun.position.set(-5.2,4.1,-10);
  cold.position.set(7,6,-4);
  scene.add(sky,water.mesh,light,sun,cold);
  uniforms.daylight.value=1;
  const swell=sampleSwell(uniforms.grain.value.image.data);
  // Group each hull with its spray, lights and damage effects. A swap
  // hides the whole group and reuses its geometry on the next visit.
  const berths=[new Map(),new Map()],boats=[];
  function launch(state,i) {
    const foe=i===1,plan=design?.(state,foe);
    const key=plan?.key??'lesson';
    if(boats[i]?.key===key) return;
    if(boats[i]) boats[i].group.visible=false;
    if(!berths[i].has(key)) {
      const group=new T.Group();
      scene.add(group);
      const model=buildBoat(group,foe,uniforms,spark,swell,low,plan);
      berths[i].set(key,{key,group,model,attachments:foe?null:outfit?.(model,spark)});
    }
    boats[i]=berths[i].get(key);
    boats[i].group.visible=true;
  }
  const fire=battery(scene,spark,swell);
  const lights=beacons(scene,spark,swell);
  let w=0,h=0,previous=null,wasRunning=false,box,look,settle=null,astern=null;
  const offset={x:0,z:0};
  const projected=new T.Vector3();
  const cast=new T.Raycaster();
  const plane=new T.Plane(new T.Vector3(0,1,0),-SEA);
  function project(p,rise=0) {
    const height=swell.height(p.x,p.z,uniforms.clock.value);
    projected.set(p.x-offset.x,SEA+height+rise,p.z-offset.z).project(camera);
    return {x:(1+projected.x)*w/2,y:(1-projected.y)*h/2,depth:projected.z};
  }
  function unproject(x,y) {
    cast.setFromCamera({x:x*2/w-1,y:1-y*2/h},camera);
    plane.constant=-SEA;
    for(let i=0;i<4;i++) {
      if(!cast.ray.intersectPlane(plane,projected)) return null;
      plane.constant=-SEA-swell.height(projected.x+offset.x,projected.z+offset.z,uniforms.clock.value);
    }
    return {x:projected.x+offset.x,z:projected.z+offset.z};
  }

  function draw(frame) {
    const {time,p,phase,t,deck,beat}=frame;
    if(w!==canvas.clientWidth || h!==canvas.clientHeight) {
      w=canvas.clientWidth;h=canvas.clientHeight;
      if(!w || !h) return;
      renderer.setPixelRatio(Math.min(devicePixelRatio,sharpest,Math.sqrt(2080000/(w*h))));
      renderer.setSize(w,h,false);
      camera.aspect=w/h;
      look=null;settle=null;
    }
    const running=phase==='sailing';
    if(p!==previous || running!==wasRunning) {
      if(!previous || previous.state.mode!==p.state.mode || previous.state.round>p.state.round ||
        (p.state.round===1 && previous.state!==p.state)) washes.forEach(resetWash);
      if(previous?.state!==p.state) {
        launch(p.state,0);
        launch(p.state,1);
        // Ease out to the next turn's available water without relocating
        // the hulls or abruptly shifting the pillars behind the brig.
        settle=look && previous?.next===p.state && !frame.reduced?
          {look,from:{...offset},time}:null;
        box=bounds(p);
        look=null;
      }
      ink.paint(p,box,running);
      wasRunning=running;
      previous=p;
    }
    const sail=p.sail(t),enemy=p.enemy(t);
    look??=fit(box,w,h);
    offset.x=box.x;
    offset.z=box.z-205;
    let high=look;
    if(settle) {
      const u=frame.reduced?1:clamp((time-settle.time)/.8,0,1);
      const f=u*u*(3-2*u);
      high={...look};
      if(look.yaw!=null) high.yaw=settle.look.yaw+angle(look.yaw-settle.look.yaw)*f;
      for(const k of ['x','z','far']) high[k]=lerp(settle.look[k],look[k],f);
      for(const k of ['x','z']) offset[k]=lerp(settle.from[k],offset[k],f);
      if(u===1) settle=null;
    }
    water.mesh.material.uniforms.waveOrigin.value.set(offset.x,offset.z);
    uniforms.clock.value=time;
    uniforms.flash.value=storm(time,1);
    cold.intensity=.74+uniforms.flash.value*.49;
    const intensity=running?Math.sin(Math.PI*t):0;
    const pose=lens(camera.aspect,high,sail,enemy,deck,intensity,astern);
    astern=deck>0 && deck<1?pose.astern:null;
    pose.x-=offset.x;pose.z-=offset.z;
    lightPlot?.(pose.angle,deck,p.state);
    camera.position.set(pose.x,SEA+pose.y,pose.z);
    camera.rotation.set(-pose.tilt,-pose.angle,0,'YXZ');
    camera.fov=pose.fov;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    water.mesh.position.set(pose.x,0,pose.z);
    const thrust=running?Math.min(1,4*intensity+.18):.08;
    ink.alpha.value=(phase==='over'?0:running?.17+.43*(1-intensity):1)*(1-deck);
    for(const [i,point] of [sail,enemy].entries()) {
      const course=i?p.enemy:p.sail;
      const dh=angle(course(Math.min(1,t+.035)).h-course(Math.max(0,t-.035)).h);
      const {hit,sink,recoil}=roll(frame.exchange??p,beat,i===1);
      const sunk=phase==='over' && ((i?p.next.foe:p.next.hp)===0 || !!i && p.next.outcome==='dived');
      const bank=clamp(dh,-.18,.18)*intensity+recoil;
      boats[i].model.follow({camera,point,time,pose,offset,thrust,bank,hit,sink:sunk?1:sink,wash:washes[i]});
    }
    boats[0].attachments?.(frame);
    fire(frame.exchange?{...frame,p:frame.exchange}:frame,offset);
    lights(frame,offset,camera);
    water.prepare(renderer,scene,camera);
    renderer.render(scene,camera);
  }
  function dispose() {
    const resources=new Set([ink.ink,spark]);
    scene.traverse(obj=>{
      if(obj.geometry) resources.add(obj.geometry);
      if(obj.material) resources.add(obj.material);
      if(obj.isInstancedMesh) resources.add(obj);
    });
    for(const r of resources) r.dispose();
    renderer.dispose();
  }
  return {draw,project,unproject,dispose};
}
