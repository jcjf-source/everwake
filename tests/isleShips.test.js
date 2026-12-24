import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../src/vendor/three.module.min.js';
import {HULLS} from '../src/data/shipyard.js';
import {BANNERS} from '../src/data/banners.js';
import {lighting} from '../src/render/cairn/light.js';
import {readCairn} from '../src/render/cairn/model.js';
import {makePierShip} from '../src/render/isle/ships.js';
import {shade} from '../src/render/isle/shipShade.js';
import {SKIFF} from '../src/render/skiffModel.js';
import {designs} from '../tools/harbour/plans.js';

const {uniforms,material}=lighting();
const build=(id,ship)=>makePierShip(id,uniforms,ship,{material});
const everything=id=>({ranks:{keel:6,point:6,guns:6,silks:6,hold:6},slots:['mortar','ram'],refits:{[id]:6},banner:3,prow:5,carvings:{5:3}});
const fleet=HULLS.map(h=>build(h.id));
const steps=designs.find(d=>d.id==='steps'),pier=steps.sites.boat;

/** Her points on the island, as she lies when the sea is flat. */
function moored(object) {
  object.position.fromArray(pier.at);
  object.rotation.set(0,pier.yaw,0,'YXZ');
  object.updateMatrixWorld(true);
  const {position}=object.geometry.attributes,p=new T.Vector3();
  return Array.from({length:position.count},(_,i)=>p.fromBufferAttribute(position,i).applyMatrix4(object.matrixWorld).toArray());
}

test('each of the seven hulls lies at the pier as one mesh that can be tapped',()=>{
  assert.equal(fleet.length,7);
  for(const [id,ship] of fleet.entries()) {
    const {object}=ship,{position,pigment,bake,flex}=object.geometry.attributes,index=object.geometry.index;
    const meshes=[];
    object.traverse(o=>{if(o.isMesh) meshes.push(o.name);});
    assert.deepEqual(meshes,['boat'],HULLS[id].name);
    for(const a of [pigment,bake,flex]) assert.equal(a.count,position.count);
    assert.ok(position.array.every(Number.isFinite) && flex.array.every(Number.isFinite));
    assert.ok(index.array.every(i=>i<position.count));
    assert.ok(index.count/3<90000,'a phone can draw her');
    // Bow along +x, keel under the water, and of a size with the skiff.
    const {min,max}=object.geometry.boundingBox;
    assert.ok(max.x>-min.x && min.y<0 && min.y>-.5);
    assert.ok(max.x-min.x>3.5 && max.x-min.x<6.5 && max.y<4,HULLS[id].name);
  }
  const lengths=fleet.map(s=>s.foot.half[0]);
  assert.deepEqual(lengths,lengths.toSorted((a,b)=>a-b),'the dearer the hull, the longer');
});

test('her light is the island\'s own, and she can be picked out',()=>{
  for(const {object:{material:m}} of fleet) {
    for(const key of ['time','grain','beacons','warmth','skyLight','ember']) assert.equal(m.uniforms[key],uniforms[key],key);
    // Selecting her must not select the island.
    assert.ok(!('selection' in uniforms) && m.uniforms.selection.value===0);
    assert.match(m.vertexShader,/attribute vec4 bake, flex;/);
    assert.match(m.vertexShader,/modelMatrix\*vec4\(q,1\.\)/);
  }
  assert.notEqual(fleet[1].object.material.uniforms.selection,fleet[2].object.material.uniforms.selection);
  // The factory left out: the shared light is used all the same.
  const alone=makePierShip(1,uniforms);
  assert.equal(alone.object.material.uniforms.grain,uniforms.grain);
  alone.dispose();
});

test('her lines are made fast on the pier\'s side of her rail and her lantern is aboard',()=>{
  for(const [id,{object,ties,lantern}] of fleet.entries()) {
    const {array}=object.geometry.attributes.position,middle=fleet[id].foot.at;
    assert.equal(ties.length,2);
    assert.ok(ties[0][0]<ties[1][0],'stern, then bow, as the cleats are');
    for(const p of [...ties,lantern]) {
      let near=Infinity;
      for(let i=0;i<array.length;i+=3) near=Math.min(near,Math.hypot(array[i]-p[0],array[i+1]-p[1],array[i+2]-p[2]));
      assert.ok(near<.2,HULLS[id].name+' '+near.toFixed(3));
    }
    for(const [,y,z] of ties) assert.ok(y>.2 && z<middle[1]);
  }
});

test('no hull, however fitted, touches the island or hides a place on it',()=>{
  const bytes=gunzipSync(readFileSync(new URL('../tools/harbour/steps.glb.gz',import.meta.url)));
  const parts=readCairn(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
  // What the pier, the rocks and the jetty have near her, by cells of a tenth of a metre.
  const cell=p=>p.map(v=>Math.floor(v*10)).join(),taken=new Set();
  for(const {name,pos} of parts) if(name==='island') for(let i=0;i<pos.length;i+=3) {
    if(pos[i+2]>3 && pos[i+1]>-.3) taken.add(cell([pos[i],pos[i+1],pos[i+2]]));
  }
  assert.ok(taken.size>500);
  // The whole island, as the study's camera sees it at 390 by 300.
  const w=390,h=300,span=Math.max(steps.width,w/h*13.34),far=Math.min(38,span*2);
  const camera=new T.PerspectiveCamera(360/Math.PI*Math.atan(.5*h*span/(w*far)),w/h,.2,114);
  camera.position.set(0,steps.eye[1]+far*Math.sin(steps.tilt),far*Math.cos(steps.tilt));
  camera.lookAt(...steps.eye);
  camera.updateMatrixWorld();
  const ray=new T.Raycaster(),from=camera.position,way=new T.Vector3();
  const spots=Object.entries({fire:[[0,.2,0],[-.5,.1,.4],[.5,.1,.4]],refuge:[[0,1,1],[.8,.5,1.2],[-.7,.7,1.7]],yard:[[0,.6,.6],[1.4,1.9,-.4],[-1,.5,0]]})
    .flatMap(([id,at])=>at.map(([x,y,z])=>{
      const {at:[a,b,c],yaw,s}=steps.sites[id];
      return [id,new T.Vector3(a+s*(Math.cos(yaw)*x+Math.sin(yaw)*z),b+y*s,c+s*(Math.cos(yaw)*z-Math.sin(yaw)*x))];
    }));
  for(const {id,name} of HULLS) for(const seen of [undefined,everything(id)]) {
    const {object,dispose}=build(id,seen),points=moored(object);
    assert.ok(!points.some(p=>taken.has(cell(p))),name+' touches the island');
    for(const [place,spot] of spots) {
      ray.set(from,way.subVectors(spot,from).normalize());
      assert.equal(ray.intersectObject(object).length,0,name+' hides the '+place);
    }
    // And all of her is in the picture.
    const v=new T.Vector3();
    assert.ok(points.every(p=>{v.fromArray(p).project(camera);return Math.abs(v.x)<1 && Math.abs(v.y)<1;}),name+' is cut off');
    dispose();
  }
});

test('she shows what the yard has fitted and flies the captain\'s banner',()=>{
  const paint=hex=>[1,3,5].map(i=>255*(parseInt(hex.slice(i,i+2),16)/255)**2.2);
  const flies=(ship,colour)=>{
    const {array}=ship.object.geometry.attributes.pigment;
    for(let i=0;i<array.length;i+=4) if(colour.every((c,k)=>Math.abs(array[i+k]-c)<=6)) return true;
    return false;
  };
  for(const {id} of HULLS) {
    const colour=paint(BANNERS[2].colour),bare=fleet[id],flagged=build(id,{banner:2}),full=build(id,everything(id));
    assert.ok(flies(flagged,colour) && !flies(bare,colour),HULLS[id].name);
    assert.ok(full.object.geometry.index.count>bare.object.geometry.index.count);
    flagged.dispose();
    full.dispose();
  }
});

test('the shipyard\'s models are left as they were, and disposing of her frees only her own',()=>{
  const {position}=SKIFF.get('skiff').attributes,before=position.array.slice();
  let gone=0;
  SKIFF.get('skiff').addEventListener('dispose',()=>gone++);
  const ship=build(0,everything(0)),own=[];
  new T.Group().add(ship.object);
  ship.object.geometry.addEventListener('dispose',()=>own.push('geometry'));
  ship.object.material.addEventListener('dispose',()=>own.push('material'));
  ship.dispose();
  assert.deepEqual(own.sort(),['geometry','material']);
  assert.equal(ship.object.parent,null);
  assert.equal(gone,0);
  assert.deepEqual(position.array,before);
});

test('a ship just seen is not built again, and only two are kept',()=>{
  const geometry=(id,ship)=>{const made=build(id,ship);made.dispose();return made.object.geometry;};
  const first=geometry(4,{banner:1});
  assert.equal(geometry(4,{banner:1}),first,'the page opened again');
  assert.equal(geometry(4,{banner:1,ranks:{struts:3}}),first,'a rank that does not show');
  assert.notEqual(geometry(4,{banner:2}),first,'another banner');
  assert.equal(geometry(4,{banner:1}),first,'and the old one back');
  // Each ship on a stage has a material of her own, so picking one out leaves the other alone.
  const a=build(4,{banner:1}),b=build(4,{banner:1});
  assert.notEqual(a.object.material,b.object.material);
  a.dispose();
  b.dispose();
  geometry(1);
  geometry(2);
  assert.notEqual(geometry(4,{banner:1}),first,'let go after two others');
  // Whatever shows on the skiff makes another ship of her.
  const seen=[{},{banner:0},{banner:1},{prow:1},{prow:1,carvings:{1:2}},{refits:{0:1}},{ranks:{guns:1}},{ranks:{point:1}},{ranks:{keel:1}},{ranks:{silks:2}}].map(s=>geometry(0,s));
  assert.equal(new Set(seen).size,seen.length);
});

test('a roof shades the floor beneath it and not the one beside it',()=>{
  const square=(x,y)=>[x-1,y,-1,x+1,y,-1,x+1,y,1,x-1,y,1];
  const position=Float32Array.from([...square(0,0),...square(0,.3),...square(6,0),0,0,0]);
  const index=[0,4,8].flatMap(i=>[i,i+1,i+2,i,i+2,i+3]),bake=new Uint8Array(13*4);
  shade(position,index,bake);
  const sky=i=>bake[4*i],sun=i=>bake[4*i+1];
  assert.equal(sky(8),255);
  assert.equal(sun(8),255);
  assert.ok(sky(12)<90,'under the middle of the roof');
  assert.equal(sun(12),0);
  assert.equal(sky(5),255,'the roof itself');
});
