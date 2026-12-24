import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { readCairn } from '../src/render/cairn/model.js';
import { BUILDING_IDS } from '../src/data/harbourLevels.js';
import * as plan from '../src/render/isle/plan.js';
import { designs } from '../tools/harbour/plans.js';

const file=name=>readFileSync(new URL('../assets/harbour/'+name,import.meta.url));
const read=name=>{
  const bytes=gunzipSync(file(name));
  return new Map(readCairn(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)).map(p=>[p.name,p]));
};
const parts=read('isle.glb.gz');
const {sites,buildings,states}=plan;
const LIGHT=6,GLASS=14; // the Cairn shader's surfaces (tools/cairn/clay.mjs)
const faces=(part,kind)=>part.index.filter(i=>part.bake[4*i+2]===kind).length/3;
const box=({pos})=>[0,1,2].map(k=>{
  let lo=Infinity,hi=-Infinity;
  for(let i=k;i<pos.length;i+=3){lo=Math.min(lo,pos[i]);hi=Math.max(hi,pos[i]);}
  return [lo,hi];
});
const middle=part=>box(part).map(([a,b])=>(a+b)/2);

test('the isle has every mesh the home shows, three states a building and nobody at home',()=>{
  assert.deepEqual(buildings,BUILDING_IDS);
  assert.deepEqual(states,['ruin','mended','whole']);
  const people=['armor','staff','blade','shield','case','charm'].map(id=>'gear:'+id);
  const wanted=['island','hearth','wanderer','look:cloak',...people,'lamp:beacon','lanterns',
    ...buildings.flatMap(id=>states.map(state=>state+':'+id))];
  assert.deepEqual([...parts.keys()].sort(),wanted.sort());
  for(const [name,p] of parts){
    const n=p.pos.length/3;
    assert.ok(n>0&&p.index.length>0,name);
    assert.equal(p.pigment.length,4*n,name);
    assert.equal(p.bake.length,4*n,name);
    assert.ok(p.index.every(i=>i<n)&&p.pos.every(Number.isFinite),name);
  }
});

test('a mended building burns one small lantern and nothing else, and a finished one far more',()=>{
  for(const id of buildings){
    const [ruin,mended,whole]=states.map(state=>parts.get(state+':'+id));
    assert.equal(faces(ruin,LIGHT),0,id);
    const glass=mended.index.filter(i=>mended.bake[4*i+2]===LIGHT);
    assert.equal(glass.length/3,12,id+' has the one pane box');
    const at=plan.offset(sites[id],...plan.lamps[id]);
    for(const i of glass) assert.ok(Math.hypot(...at.map((n,k)=>n-mended.pos[3*i+k]))<.2,id);
    assert.ok(faces(whole,LIGHT)>=36,id);
    assert.ok(mended.index.length>ruin.index.length,id);
  }
  // The roof, the tower, the dome and the crane rise at the first repair.
  for(const id of ['refuge','beacon','chart','yard'])
    assert.ok(box(parts.get('mended:'+id))[1][1]>box(parts.get('ruin:'+id))[1][1]+.1,id);
});

test('the great lamp stands taller and brighter than the finished lighthouse',()=>{
  const lamp=parts.get('lamp:beacon'),tower=parts.get('whole:beacon');
  assert.ok(box(lamp)[1][1]>box(tower)[1][1]+.25);
  assert.ok(faces(lamp,LIGHT)>faces(tower,LIGHT));
});

test('the keepers’ lanterns have dark glass, where the plan says each one stands',()=>{
  const part=parts.get('lanterns');
  assert.equal(faces(part,LIGHT),0);
  assert.equal(plan.lanterns.length,6);
  const glass=new Set(part.index.filter(i=>part.bake[4*i+2]===GLASS));
  const near=plan.lanterns.map(()=>0);
  for(const i of glass){
    const d=plan.lanterns.map(at=>Math.hypot(...at.map((n,k)=>n-part.pos[3*i+k])));
    const closest=Math.min(...d);
    assert.ok(closest<.25);
    near[d.indexOf(closest)]++;
  }
  assert.ok(near.every(n=>n===near[0]&&n>0));
});

test('the plan and the model agree, and every place stands on the island',()=>{
  const inside=(x,z,slack=1)=>plan.rocks.filter(([a,b,,w,d])=>Math.hypot((x-a)/w,(z-b)/d)<slack);
  for(const id of [...buildings,'fire']){
    const [x,y,z]=sites[id].at;
    const top=Math.max(...inside(x,z).map(rock=>rock[2]));
    assert.ok(Math.abs(top-y)<.05,id);
    for(const state of id==='fire'?[]:states){
      const [a,,b]=middle(parts.get(state+':'+id));
      assert.ok(Math.hypot(a-x,b-z)<1.3,state+':'+id);
    }
  }
  assert.equal(inside(sites.boat.at[0],sites.boat.at[2]).length,0,'the ship floats');
  for(const [x,,z] of [plan.jetty,...plan.ties]) assert.ok(inside(x,z,1.3).length,'on the quay');
  const [hx,,hz]=middle(parts.get('hearth'));
  assert.ok(Math.hypot(hx-plan.hearth.at[0],hz-plan.hearth.at[2])<.7);
  // The whole island, with the slipway, fits the width the camera shows.
  for(const [name,part] of parts){
    const [[l,r],[,top]]=box(part);
    assert.ok(l>-plan.width/2&&r<plan.width/2&&top<9,name);
  }
  // The lens is where the light and the beam are drawn from.
  const lens=plan.offset(sites.beacon,0,plan.lensHeight,0),whole=parts.get('whole:beacon');
  const bright=[...new Set(whole.index.filter(i=>whole.bake[4*i+2]===LIGHT))]
    .filter(i=>Math.hypot(...lens.map((n,k)=>n-whole.pos[3*i+k]))<.65);
  assert.ok(bright.length>100);
});

test('the study and the game share one set of places',()=>{
  const steps=designs.find(d=>d.id==='steps');
  for(const id of Object.keys(sites)) assert.equal(steps.sites[id],sites[id]);
  for(const key of ['eye','width','tilt','rocks','ties','banner','jetty']) assert.equal(steps[key],plan[key]);
  for(const [id,{look,span,view,tall}] of Object.entries(sites)){
    assert.ok(look.length===3&&view.length===2&&span>tall/2&&tall>0,id);
    assert.ok(view[1]>.2&&view[1]<.6,id);
  }
});

test('the isle is light enough to fetch on a phone',()=>{
  assert.ok(file('isle.glb.gz').length<=2_000_000);
  const sky=file('horizon.webp');
  assert.equal(sky.toString('ascii',8,12),'WEBP');
  assert.ok(sky.length<200_000);
});
