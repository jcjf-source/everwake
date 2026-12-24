/** Stills of the game's own island for states.mjs, with the study's sea and
 * light. It draws one state at a time and keeps no loop running. */
import * as T from '../../src/vendor/three.module.min.js';
import {lighting} from '../../src/render/cairn/light.js';
import {gunzipGlb} from '../../src/render/glbLoader.js';
import {readCairn} from '../../src/render/cairn/model.js';
import * as plan from '../../src/render/isle/plan.js';
import {effects} from './lights.js';
import {ocean} from './tide.js';

const {sites,states,buildings}=plan;
const bytes=async url=>new Uint8Array(await (await fetch(url)).arrayBuffer());
const open=async url=>readCairn((await gunzipGlb(await bytes(url))).buffer);

export async function plates() {
  const canvas=document.createElement('canvas');
  const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true,preserveDrawingBuffer:true});
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(29,1,.2,114);
  const {uniforms:u,material}=lighting(),lights=effects(u),sea=ocean(u.time);
  u.skyLight.value.set(1.092,1.031,1.016);
  u.rimLight.value.set(1.098,.869,.81);
  u.cloak.value.set(.32,.489,.53);
  u.wake.value=.138;
  scene.add(sea.water,lights.group);
  const sky=new Image();sky.src='/assets/harbour/horizon.webp';await sky.decode();
  const parts=[...await open('/assets/harbour/isle.glb.gz'),...await open('/tools/harbour/skiff.glb.gz')];
  const meshes=new Map(parts.map(({name,pos,index,pigment,bake})=>{
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.BufferAttribute(pos,3));
    g.setAttribute('pigment',new T.BufferAttribute(pigment,4,true));
    g.setAttribute('bake',new T.BufferAttribute(bake,4,true));
    g.setIndex(new T.BufferAttribute(index,1));
    const mesh=new T.Mesh(g,material());
    scene.add(mesh);
    return [name,mesh];
  }));
  for(const name of ['wanderer','look:cloak']) meshes.get(name).material.uniforms.seated.value=1;
  const boat=meshes.get('boat');
  boat.position.fromArray(sites.boat.at);boat.position.y+=.03;
  boat.rotation.y=sites.boat.yaw;boat.scale.setScalar(sites.boat.s);
  boat.updateMatrix();
  lights.move(plan);sea.set(plan);

  /** A picture `w` by `h` of the island, or of one place, as a data URL. */
  return function plate({levels={},lamp=false,lanterns=false,focus='',w,h,dpr=2,time=7.3,turn=0}) {
    for(const [name,mesh] of meshes) {
      const [state,id]=name.split(':');
      if(states.includes(state)) mesh.visible=states[levels[id]??0]===state;
      if(state==='gear') mesh.visible=false;
    }
    meshes.get('lamp:beacon').visible=lamp;
    meshes.get('lanterns').material.uniforms.lightUp.value=Number(lanterns);
    const site=sites[focus],ratio=w/h;
    const span=site?Math.max(site.span,ratio*site.tall):Math.max(plan.width,ratio*plan.height);
    const target=new T.Vector3(...site?plan.offset(site,...site.look):plan.eye);
    const [yaw,tilt]=site?site.view:[0,plan.tilt];
    const scale=w/span,distance=Math.max(14,Math.min(38,span*2)),a=yaw+turn;
    renderer.setPixelRatio(dpr);renderer.setSize(w,h,false);
    camera.position.set(Math.sin(a)*Math.cos(tilt),Math.sin(tilt),Math.cos(a)*Math.cos(tilt)).multiplyScalar(distance).add(target);
    camera.aspect=ratio;
    camera.lookAt(target);
    camera.fov=2*Math.atan(.5*h/(scale*distance))*180/Math.PI;
    camera.setViewOffset(w,h,0,-.035*h,w,h);
    camera.updateProjectionMatrix();
    u.time.value=time;
    lights.move(plan);
    lights.update(time,new Set(buildings.filter(id=>levels[id]===2)),boat);
    // A mended building has one small light. It borrows the finished one's place.
    for(const [id,slot] of Object.entries({forge:1,beacon:2,refuge:3,chart:5,yard:7})) if(levels[id]===1){
      const [x,y,z]=plan.lamps[id];
      u.beacons.value[slot].fromArray(plan.offset(sites[id],x,y,z+.1));
      u.warmth.value[slot]=.4;
    }
    const wide=Math.max(w,h*sky.width/sky.height)*1.04,high=wide*sky.height/sky.width;
    const left=(w-wide)*.3,top=(h-high)*.2;
    sea.reflect(renderer,scene,camera,target,a,true,{sun:(left+.119*wide)/w,line:(top+.333*high)/h});
    renderer.render(scene,camera);
    const out=document.createElement('canvas');out.width=w*dpr;out.height=h*dpr;
    const g=out.getContext('2d');
    g.drawImage(sky,left*dpr,top*dpr,wide*dpr,high*dpr);
    g.drawImage(canvas,0,0);
    return out;
  };
}
