import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../src/vendor/three.module.min.js';
import { createGlAbyss } from '../src/render/glAbyss.js';
import { PILLARS } from '../src/data/anchors.js';
import { ANCHORS } from '../src/render/reachSky.js';
import { SHATTERED_COAST } from '../src/data/reach.js';
import { chartWorld } from '../src/world/seaChart.js';
import { hexRound } from '../src/world/hex.js';

test('all three pillar footprints and the whirlpool stay inside the sealed sea',()=>{
  const inside=SHATTERED_COAST.abyssRadius*1.5;
  const world=chartWorld('everwake',100);
  for(const [i,{x,z,height}] of PILLARS.entries()) {
    const r=height/ANCHORS[i].height*ANCHORS[i].radius;
    assert.ok(Math.hypot(x,z)+r*Math.SQRT2<inside);
    const tile=hexRound(x/Math.sqrt(3)-z/3,z/1.5);
    assert.equal(world.tileAt(tile).sea,'abyss');
    assert.equal(world.isSailable(tile),false);
  }
  const {at}=world.chart.marks.find(m=>m.type==='abyss');
  assert.equal(world.isSailable(at),true);
  assert.ok(Math.hypot(Math.sqrt(3)*(at.q+at.r/2),at.r*1.5)>inside);
});

test('the uncharted sea reads no terrain and the six chains can be restored, broken and reset',()=>{
  const scene=new T.Scene();
  const U=Object.fromEntries(['uTideWaves','uTideFoam','uTide','uWaterTime','uPx','uStorm'].map(k=>[k,{value:0}]));
  const show=createGlAbyss(scene,U);
  const view={cam:{x:0,y:0},size:26};
  const frame={boat:{chains:0},view,width:760,height:500,tileAt:()=>assert.fail('read uncharted terrain')};
  show(frame);
  const meshes=[];
  scene.traverse(node=>{if(node.isInstancedMesh) meshes.push(node);});
  assert.equal(meshes.length,12);
  for(const chains of [0,1,2,4,5,6,3,0]) {
    frame.boat.chains=chains;
    show(frame);
    const seen=meshes.filter(m=>m.visible);
    assert.equal(seen.length,6);
    assert.equal(seen.filter(m=>m.count>9).length,6-chains);
    for(const cable of seen) {
      assert.ok(cable.instanceMatrix.array.every(Number.isFinite));
      assert.ok(cable.instanceColor.array.every(Number.isFinite));
    }
  }
  show({...frame,boat:null});
  assert.ok(scene.children.every(child=>!child.visible));
  scene.traverse(obj=>{
    obj.geometry?.dispose();
    obj.material?.dispose();
    if (obj.isInstancedMesh) obj.dispose();
  });
  U.uTideWaves.value.dispose();
  U.uTideFoam.value.dispose();
});
