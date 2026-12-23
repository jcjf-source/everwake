import * as T from '../../src/vendor/three.module.min.js';
import {lighting} from '../../src/render/cairn/light.js';
import {gunzipGlb} from '../../src/render/glbLoader.js';
import {readCairn} from '../../src/render/cairn/model.js';
import {stations,offset} from './plans.js';
import {effects} from './lights.js';
import {ocean} from './tide.js';
import {asset} from './assets.js';

const clamp=(v,a,b)=>Math.max(a,Math.min(v,b));
const vector=p=>new T.Vector3(...p);
const cache=new Map();

async function meshes(id) {
  const file=id+'.glb.gz';
  const res=await fetch(asset(file));
  if(!res.ok) throw Error('Could not open '+file);
  const data=await gunzipGlb(new Uint8Array(await res.arrayBuffer()));
  return readCairn(data.buffer).map(({name,pos,index,pigment,bake})=>{
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.BufferAttribute(pos,3));
    geometry.setAttribute('pigment',new T.BufferAttribute(pigment,4,true));
    geometry.setAttribute('bake',new T.BufferAttribute(bake,4,true));
    geometry.setIndex(new T.BufferAttribute(index,1));
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    return {name,geometry};
  });
}
function load(id) {
  if(!cache.has(id)) cache.set(id,meshes(id).catch(e=>{cache.delete(id);throw e;}));
  return cache.get(id);
}

export function stage({canvas,area,horizon,pick,hover}) {
  const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'low-power'});
  const scene=new T.Scene(), camera=new T.PerspectiveCamera(29,1,.2,114);
  const {uniforms:u,material}=lighting(), lights=effects(u);
  const sea=ocean(u.time), ray=new T.Raycaster(),mouse=new T.Vector2();
  u.skyLight.value.set(1.092,1.031,1.016);
  u.rimLight.value.set(1.098,.869,.81);
  u.cloak.value.set(.32,.489,.53);
  u.wake.value=.138;
  scene.add(sea.water,lights.group);
  const forms=new Map(), aim=new T.Vector3(), target=new T.Vector3();
  let plan,skiff,hit=[],done=new Set(),seen='',focus='',drag=null,paused=false,dirty=true;
  let yaw=0,tilt=.455,toYaw=0,toTilt=tilt,span=20,toSpan=20;
  let w=0,h=0,cx=0,cy=0,sky={},available,drawn=0;
  let seq=0;

  function part({name,geometry}) {
    const [state,id]=name.split(':');
    const person=name==='wanderer'||name.startsWith('look:')||name.startsWith('gear:');
    const site=name==='boat'?'boat':state==='old'||state==='new'?id:
      person||name==='hearth'?'fire':null;
    const m=material();
    if(person)m.uniforms.seated.value=1;
    const obj=new T.Mesh(geometry,m);
    obj.userData={site,state,name};
    return obj;
  }

  function change(next,lit,chosen='',ghost=false) {
    done=new Set(lit);
    for (const obj of forms.get(next.id).children) {
      const {site,state}=obj.userData;
      if(!site)continue;
      if(site==='fire'){
        obj.visible=obj.userData.name!=='look:nell'||done.has('refuge');
        continue;
      }
      const show=site===chosen&&ghost&&!done.has(site);
      obj.visible=show?state==='new':done.has(site)===(state==='new');
      const m=obj.material;
      m.uniforms.preview.value=Number(show);
      if(m.transparent!==show){
        m.transparent=show;
        m.needsUpdate=true;
      }
      m.depthWrite=!show;
      obj.renderOrder=show?1:0;
    }
    hit=forms.get(next.id).children.filter(p=>p.visible&&p.userData.site);
    hit.push(skiff);
    dirty=true;
  }

  function frame(id='') {
    focus=id;
    const site=plan.sites[id];
    if(site) {
      aim.fromArray(offset(site,...stations[id].look));
      toYaw=site.yaw+(id==='boat'?-.16:.022);
      toTilt=({beacon:.258,boat:.277,fire:.484,chart:.391})[id]??.322;
      if(id==='fire')toYaw=-.076;
      if(id==='forge'&&plan.id==='bridge')toYaw=-.09;
      if(id==='chart'&&plan.id==='keel')toYaw=.16;
      if(id==='forge'&&plan.id==='keel')toTilt=.414;
    } else {
      aim.fromArray(plan.eye);
      toYaw=0;
      toTilt=plan.tilt;
    }
    toSpan=fit();
    dirty=true;
  }
  function fit() {
    const ratio=available.width/available.height;
    return focus?Math.max(stations[focus].span,ratio*(focus==='beacon'?6.89:focus==='fire'?3.031:4.94))
      :Math.max(plan.width,ratio*(plan.id==='bridge'?13.62:13.34));
  }
  function resetCamera() {
    target.copy(aim);yaw=toYaw;tilt=toTilt;span=toSpan;
  }
  async function set(next,lit,selected='',preview=false) {
    const token=++seq;
    let group=forms.get(next.id);
    if(!group){
      const [items,boat]=await Promise.all([load(next.id),load('skiff')]);
      if(token!==seq)return false;
      if(!skiff){skiff=part(boat[0]);scene.add(skiff);}
      group=new T.Group();
      for(const item of items)group.add(part(item));
      forms.set(next.id,group);
      scene.add(group);
    }
    plan=next;
    forms.forEach(g=>g.visible=g===group);
    lights.move(plan);
    sea.set(plan);
    skiff.scale.setScalar(plan.sites.boat.s);
    change(plan,lit,selected,preview);
    resize();
    frame(selected);
    resetCamera();
    draw(performance.now(),true);
    return true;
  }
  function resize(){
    const bounds=canvas.getBoundingClientRect(), box=area.getBoundingClientRect();
    w=Math.round(bounds.width);h=Math.round(bounds.height);
    if(!w||!h)return;
    const pixels=Math.min(devicePixelRatio,2,Math.sqrt(3100000/(w*h)));
    renderer.setPixelRatio(pixels);
    renderer.setSize(w,h,false);
    available=box;
    cx=box.x+.5*box.width-bounds.x;
    cy=box.y+.535*box.height-bounds.y;
    const painted=horizon.getBoundingClientRect();
    sky={sun:(painted.x-bounds.x+.119*painted.width)/w,line:(painted.y-bounds.y+.333*painted.height)/h};
    if(plan) {
      toSpan=fit();
      span=toSpan;
    }
    dirty=true;
  }
  const view=new ResizeObserver(resize);
  view.observe(canvas);view.observe(area);view.observe(horizon);

  function draw(now,force) {
    if(!plan||!w||!h||document.hidden)return;
    const delta=Math.max(.001,Math.min(.13,(now-drawn)*.001));
    const moved=target.distanceTo(aim)+Math.abs(yaw-toYaw)+Math.abs(tilt-toTilt)+Math.abs(span-toSpan)>.00052;
    if(!force&&!dirty&&!moved&&(paused||now-drawn<1000/50)) return;
    drawn=now;
    if(paused||force||!moved)resetCamera();
    else {
      const ease=1-Math.exp(-9*delta);
      yaw+=(toYaw-yaw)*ease;tilt+=(toTilt-tilt)*ease;
      span+=(toSpan-span)*ease;target.lerp(aim,ease);
    }
    const scale=available.width/span,distance=clamp(span*2,14,38);
    camera.position.set(Math.sin(yaw)*Math.cos(tilt),Math.sin(tilt),Math.cos(yaw)*Math.cos(tilt))
      .multiplyScalar(distance).add(target);
    camera.lookAt(target);
    camera.fov=2*Math.atan(.5*h/(scale*distance))*180/Math.PI;
    camera.setViewOffset(w,h,w*.5-cx,h*.5-cy,w,h);
    if(!paused)u.time.value+=delta;
    const t=u.time.value;
    const boat=plan.sites.boat;
    skiff.position.fromArray(boat.at);
    skiff.position.y+=.044*Math.sin(t*1.358+1.654)-.014*Math.cos(2.176*t);
    skiff.rotation.set(.035*Math.sin(1.36*t),boat.yaw+.014*Math.cos(t*.64),.027*Math.cos(1.31*t),'YXZ');
    skiff.updateMatrix();
    lights.update(t,done,skiff);
    for (const item of hit) {
      const id=item.userData.site;
      item.material.uniforms.selection.value=id===seen ? .722 : 0;
    }
    sea.reflect(renderer,scene,camera,target,yaw,dirty||moved,sky);
    renderer.render(scene,camera);
    dirty=false;
  }
  renderer.setAnimationLoop(now=>draw(now,false));
  function hitAt(x,y) {
    const bounds=canvas.getBoundingClientRect();
    mouse.set((x-bounds.x)/w*2-1,1-(y-bounds.y)/h*2);
    ray.setFromCamera(mouse,camera);
    return ray.intersectObjects(hit,false)[0]?.object?.userData.site||'';
  }
  function mark(id='') {
    if(seen!==id){seen=id;dirty=true;}
  }
  function unpoint(){
    mark();hover('');area.style.cursor='';
  }
  const fingers=new Map();
  const stretch=()=>{
    const [a,b]=fingers.values();
    return Math.max(6,Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY));
  };
  function startDrag(e,shift=false){
    drag={x:e.clientX,y:e.clientY,a:toYaw,b:toTilt,id:e.pointerId,shift};
  }
  area.addEventListener('pointerdown',e=>{
    if(!plan||fingers.size>=2||e.button!==0)return;
    area.setPointerCapture(e.pointerId);
    fingers.set(e.pointerId,e);
    if(fingers.size===2)drag={distance:stretch(),span:toSpan,shift:true};
    else startDrag(e);
    unpoint();
  });
  area.addEventListener('pointermove',e=>{
    if(!plan)return;
    if(drag){
      if(!fingers.has(e.pointerId))return;
      fingers.set(e.pointerId,e);
      if(fingers.size===2){
        toSpan=clamp(drag.span*drag.distance/stretch(),4.1,fit()*1.354);
        dirty=true;
        return;
      }
      const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
      if(Math.hypot(dx,dy)>5)drag.shift=true;
      if(!drag.shift)return;
      area.style.cursor='grabbing';
      toYaw=clamp(drag.a-3.25*dx/available.width,-1.53,1.53);
      toTilt=clamp(drag.b+1.14*dy/available.height,.128,1.04);
      dirty=true;
    } else if(e.pointerType!=='touch'){
      const id=hitAt(e.clientX,e.clientY);
      mark(id);hover(id,e);
      area.style.cursor=id?'pointer':'grab';
    }
  });
  function release(e) {
    if(!fingers.delete(e.pointerId))return;
    if(fingers.size===1){
      startDrag(fingers.values().next().value,true);
      return;
    }
    const tap=e.type==='pointerup'&&!drag.shift;
    drag=null;unpoint();
    if(tap)pick(hitAt(e.clientX,e.clientY));
  }
  for(const event of ['pointerup','pointercancel','lostpointercapture'])area.addEventListener(event,release);
  area.addEventListener('pointerleave',unpoint);
  area.addEventListener('wheel',e=>{
    if(!plan||e.ctrlKey)return;
    e.preventDefault();
    zoom(Math.sign(e.deltaY)*.099);
  },{passive:false});
  function zoom(step) {
    toSpan=clamp(toSpan*(1+step),4.1,fit()*1.354);
    dirty=true;
  }
  function pan(dx,dy){
    toYaw=clamp(toYaw+dx,-1.53,1.53);
    toTilt=clamp(toTilt+dy,.128,1.04);
    dirty=true;
  }
  return {set,change:(lit,chosen,ghost)=>change(plan,lit,chosen,ghost),frame,mark,pan,zoom,
    rebuild(id){if(!paused)lights.rebuild(id);},
    pause(value){paused=value;dirty=true;},
    // Recompose when toggling the interface without changing the model.
    resize,
  };
}
