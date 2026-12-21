import assert from 'node:assert/strict';
import test from 'node:test';
import { createBoatWake } from '../src/render/boatWake.js';
import { createGlBoatWake } from '../src/render/glBoatWake.js';

const vessel={x:0,z:0,turn:0,thrust:1,scale:1,aboard:true};

function passage(fps,thrust=1) {
  const wake=createBoatWake();
  let foam;
  for(let i=0;i<=fps;i++)
    foam=wake({...vessel,thrust,x:15*i/fps},1000*i/fps,true);
  return foam.data.slice(0,4*foam.count);
}

test('an identical crossing produces the same wake at 15, 60 and 240 frames per second',()=>{
  const reference=passage(60);
  assert.ok(reference.length>0);
  for (const fps of [15,240]) {
    const sample=passage(fps);
    assert.equal(sample.length,reference.length);
    assert.ok(sample.every((value,i)=>Math.abs(value-reference[i])<1e-5));
  }
  const energy=values=>values.reduce((sum,v,i)=>i%4===3?sum+v:sum,0);
  assert.ok(energy(passage(60,.45))<energy(reference)*.5);
});

test('a turn leaves foam behind in the water, a stop dissipates it and a tow cannot stretch it',()=>{
  const wake=createBoatWake();
  const move=(x,z,turn,time)=>wake({...vessel,x,z,turn},time,true);
  assert.equal(move(0,0,0,0),null);
  for (let i=1;i<=4;i++) move(i,0,0,i*100);
  for (let i=1;i<=4;i++) move(4,i,-Math.PI/2,(4+i)*100);
  const foam=move(4,5,-Math.PI/2,900);
  const path=foam.data.slice(0,foam.count*4);
  assert.ok(path.some((x,i)=>i%4===0 && x<1 && Math.abs(path[i+1])<1));
  assert.ok(path.some((z,i)=>i%4===1 && z>3 && Math.abs(path[i-1]-4)<1));
  for (let i=1;i<=4;i++) move(4,5,0,900+i*400);
  assert.equal(move(4,5,0,2600),null);
  assert.ok(move(5,5,0,2700));
  assert.equal(move(60,10,0,2800),null);
  assert.ok(move(61,10,0,2900));
  assert.equal(wake({...vessel,aboard:false},3000,true),null);
  assert.equal(wake(vessel,3100,true),null);
  assert.equal(wake({...vessel,x:1},3200,false),null);
  assert.equal(wake({...vessel,x:2},3300,true),null);
});

test('the water layer reuses a bounded buffer and respects the depth of the hull and coast',()=>{
  let mesh;
  const update=createGlBoatWake({add(m){mesh=m;}},{uNight:{value:0},uStorm:{value:0}});
  const wake=createBoatWake();
  wake(vessel,0,true);
  const first=wake({...vessel,x:1},50,true);
  update(first,40);
  assert.equal(mesh.material.depthTest,true);
  assert.equal(mesh.material.depthWrite,false);
  const attr=mesh.geometry.attributes.aFoam;
  for(let i=2;i<=500;i++) {
    const foam=wake({...vessel,x:i},50*i,true);
    update(foam,40);
    assert.equal(mesh.geometry.attributes.aFoam,attr);
    assert.equal(mesh.geometry.instanceCount,foam.count);
    assert.ok(foam.count>0 && foam.count<=attr.count);
  }
  assert.ok(attr.array.every(Number.isFinite));
  update(null,40);
  assert.equal(mesh.visible,false);
});
