import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {designs,projects,stations} from './plans.js';
import {alternatives,createHarbour,passage} from './session.js';
import {readCairn} from '../../src/render/cairn/model.js';

test('trying a repair spends materials once and leaves the other choice for a voyage',()=>{
  for(const id of ['yard','chart']){
    const other=id==='yard'?'chart':'yard';
    const {store,canBuild,build,active,land}=createHarbour();
    const inventory=store.stock.slice();
    assert.equal(canBuild(id),true);
    assert.equal(canBuild(other),true);
    assert.equal(build(id),true);
    assert.deepEqual(store.stock,inventory.map((v,i)=>v-stations[id].cost[i]));
    const after=structuredClone(store);
    for(const invalid of [id,other,'boat','fire','light','constructor'])assert.equal(build(invalid),false);
    assert.equal(active('lit').size,5);
    assert.equal(active('ruins').size,0);
    assert.deepEqual(store,after);
    assert.throws(()=>land('nowhere'));
    assert.deepEqual(store,after);
    for(let i=0;i<3&&!canBuild(other);i++)land(i%2?'rock':'wreck');
    assert.equal(build(other),true);
    assert.deepEqual(store.repaired,new Set(projects));
  }
});

test('each project changes a sample passage and gains are banked only when landing',()=>{
  const sim=createHarbour();
  sim.fresh();
  assert.equal(sim.store.voyage,1);
  const camp=structuredClone(sim.store);
  for(const id of projects){
    let earns=false;
    for(const {id:route} of alternatives){
      const bare=passage(sim.active('now'),route);
      const built=passage(new Set([id]),route);
      assert.ok(built.notes.some(([source])=>source===id));
      assert.ok(built.cargo.every((n,i)=>n>=bare.cargo[i]));
      if(built.cargo.some((n,i)=>n>bare.cargo[i]))earns=true;
    }
    assert.equal(earns,true,id);
  }
  assert.deepEqual(sim.store,camp);
  const gain=sim.land('wreck');
  assert.equal(sim.store.voyage,2);
  assert.deepEqual(sim.store.stock,camp.stock.map((n,i)=>n+gain.cargo[i]));
});

test('beginning at the ruins permits all restoration orders, with either crossing',()=>{
  function* orders(left){
    if(!left.length)yield [];
    for(const id of left){
      for(const rest of orders(left.filter(p=>p!==id)))yield [id,...rest];
    }
  }
  for(const sequence of orders(projects)){
    for(const {id:route} of alternatives){
      const sim=createHarbour();
      sim.fresh();
      for(const id of sequence){
        for(let i=0;i<8&&!sim.canBuild(id);i++)sim.land(route);
        assert.ok(sim.build(id),id);
        assert.ok(sim.store.stock.every(n=>n>=0));
      }
      assert.equal(sim.store.repaired.size,projects.length);
    }
  }
});

function model(id) {
  const bytes=gunzipSync(readFileSync(new URL(id+'.glb.gz',import.meta.url)));
  const parts=readCairn(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
  for(const p of parts){
    assert.ok(p.pos.length>0);
    assert.equal(p.pigment.length*3,p.pos.length*4);
    assert.equal(p.pigment.length,p.bake.length);
    assert.ok(p.index.every(i=>i<p.pos.length/3));
    assert.ok(p.pos.every(n=>Number.isFinite(n)));
  }
  return new Map(parts.map(p=>[p.name,p]));
}
test('all three studies contain a hearth, separate guests and a different model for each repair',()=>{
  assert.equal(designs.length,3);
  assert.ok(model('skiff').has('boat'));
  for(const plan of designs){
    const parts=model(plan.id);
    for(const id of ['island','hearth','look:nell','wanderer'])assert.ok(parts.has(id),id);
    for(const id of Object.keys(stations))assert.ok(plan.sites[id],id);
    for(const id of projects) {
      const first=parts.get('old:'+id),last=parts.get('new:'+id);
      assert.ok(first&&last);
      assert.ok(last.index.length>first.index.length,id);
    }
    for(const phase of ['ruins','now','lit']){
      const image=readFileSync(new URL('views/'+plan.id+'-'+phase+'.webp',import.meta.url));
      assert.equal(image.toString('ascii',8,12),'WEBP');
    }
  }
});
