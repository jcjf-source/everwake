import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createAmbience } from '../src/audio/ambience.js';
import { SEA_BEDS } from '../src/audio/seaBed.js';
import { SOUND_NAMES, createSfx } from '../src/audio/sfx.js';
import { ISLE_AIR, VOICES, isleBed, isleLoop, isleMix } from '../src/audio/isleBed.js';
import { isleSound } from '../src/ui/isleAudio.js';

const ids=['refuge','forge','beacon','chart','yard'];
const visit=(n,more={})=>({levels:Object.fromEntries(ids.map(id=>[id,n])),lamp:false,look:null,...more});
const heard=mix=>Object.keys(mix).filter(id=>mix[id].level>0);

test('a ruin says nothing, a mended building speaks, and a whole one has all its voices',()=>{
  assert.deepEqual(heard(isleMix(visit(0))),['water','hull','fire'],'only the water, the ship and the hearth');
  assert.deepEqual(heard(isleMix(visit(1))),['water','hull','fire','crane','coals','papers','gallery','shutter']);
  assert.deepEqual(heard(isleMix(visit(2,{lamp:true}))),Object.keys(VOICES));
  assert.equal(isleMix(visit(2)).beam.level,0,'no beam before the great lamp');
  for(const id of ['crane','coals','papers','gallery','shutter']) assert.ok(isleMix(visit(2))[id].level>isleMix(visit(1))[id].level,id);
  const one=isleMix({levels:{forge:1}});
  assert.deepEqual(heard(one),['water','hull','fire','coals'],'each by its own building');
  assert.deepEqual(heard(isleMix()),['water','hull','fire']);
});

test('the place the camera is at is the nearest, and the others draw back',()=>{
  const all=visit(2,{lamp:true}),wide=isleMix(all);
  for(const look of new Set(Object.values(VOICES).map(v=>v.at))) {
    const mix=isleMix(all,look);
    for(const [id,{at}] of Object.entries(VOICES)) {
      assert.ok(at===look?mix[id].level>wide[id].level*2:mix[id].level<wide[id].level,look+' '+id);
      assert.ok(Math.abs(mix[id].pan)<=.4);
    }
  }
  for(const [key,level] of Object.entries(ISLE_AIR)) assert.ok(level<SEA_BEDS.coast[key],'under the coast: '+key);
});

test('every loop is quiet at both ends, in range and without a step',()=>{
  const made=id=>{ let data;for(const _ of isleLoop(id,n=>data=new Float32Array(n)) ?? []);return data; };
  const loops=Object.fromEntries(Object.keys(VOICES).map(id=>[id,made(id)]).filter(([,d])=>d));
  assert.deepEqual(loops.water,made('water'),'the same each time');
  assert.equal(Object.keys(loops).length,8);
  const lengths=Object.values(loops).map(d=>d.length);
  assert.equal(new Set(lengths).size,lengths.length);
  for(const [id,d] of Object.entries(loops)) {
    let peak=0;
    for(const v of d) { assert.ok(Number.isFinite(v));peak=Math.max(peak,Math.abs(v)); }
    assert.ok(peak>.05 && peak<1.3,id+' '+peak);
    for(let i=0;i<200;i++) assert.ok(Math.abs(d[i])<.001 && Math.abs(d[d.length-1-i])<.001,id+' at the seam');
  }
});

/** Stands in for a context: which sources run, and the last level asked of each gain. */
function fakeContext() {
  const sources=[],clock={currentTime:1};
  const param=()=>({value:0,setValueAtTime(){},exponentialRampToValueAtTime(){},setTargetAtTime(v){this.value=v;}});
  const node=()=>({connect:to=>to,disconnect(){},gain:param(),frequency:param(),Q:param(),pan:param(),playbackRate:param()});
  const source=()=>{ const n={...node(),start(){n.on=true;},stop(t){n.until=t;}};sources.push(n);return n; };
  return {sources,running:()=>sources.filter(n=>n.on && n.until===undefined).length,context:Object.assign(clock,{
    sampleRate:4000,state:'running',destination:{},createGain:node,createBiquadFilter:node,createStereoPanner:node,
    createOscillator:source,createBufferSource:source,
    createBuffer:(_c,n)=>({duration:n/4000,getChannelData:()=>new Float32Array(n)}),
  })};
}

test('one bed however often it is shown, and every source let go when it closes',t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const wait=()=>{ for(let i=0;i<400;i++) t.mock.timers.tick(16); };
  let on=true;
  const f=fakeContext(),ambience=createAmbience({context:f.context,isOn:()=>on}),isle=isleSound({ambience});
  ambience.set({weather:'coast'});
  const sea=f.running();
  isle.show(visit(0));
  assert.ok(f.running()>sea);
  // Put away while its loops are still being made: none of them starts afterwards.
  isle.close();
  wait();
  assert.equal(f.running(),sea);
  isle.show(visit(0));
  isle.show(visit(2,{lamp:true}));
  wait();
  const home=f.running();
  for(const id of ['forge','yard',null,'nowhere']) isle.place(id);
  isle.show(visit(2,{lamp:true}));
  // The dialog goes on telling the ambience about the sea: that is not a second bed.
  ambience.set({weather:'coast'});
  assert.equal(f.running(),home);
  // A battle has the air to itself, and the island comes back after it.
  ambience.set({weather:'ocean',duck:true});
  assert.equal(f.running(),sea);
  ambience.set({weather:'coast'});
  assert.equal(f.running(),home);
  isle.close();
  isle.close();
  assert.equal(f.running(),sea);
  isle.show(visit(2,{lamp:true}));
  assert.equal(f.running(),home,'and it can be opened again');
  isle.close();
  // Switched off, nothing is built until it is on again.
  on=false;
  isle.show(visit(2,{lamp:true}));
  assert.equal(f.running(),sea);
  on=true;
  ambience.refresh();
  assert.equal(f.running(),home);
});

test('the air is the island’s while it is shown, whatever the sea does, and the sea’s again after',()=>{
  const told=[],isle=isleSound({ambience:{place:p=>told.push(p)}});
  isle.place('forge');
  isle.mended('forge');
  isle.close();
  assert.equal(told.length,0,'nothing before it is shown');
  isle.show(visit(1,{look:'forge'}));
  assert.equal(told[0].layer,isleBed);
  assert.equal(told[0].levels,ISLE_AIR);
  assert.deepEqual(told[0].mix,isleMix(visit(1),'forge'));
  isle.place(null);
  assert.deepEqual(told[1].mix,isleMix(visit(1)));
  isle.place('toString');
  assert.deepEqual(told[2].mix,isleMix(visit(1)));
  isle.close();
  assert.equal(told.at(-1),null);
  assert.doesNotThrow(()=>{ const mute=isleSound();mute.show(visit(1));mute.place('yard');mute.mended('yard');mute.close(); });
});

test('cues: steps once on arriving, each repair its own, and the great lamp the largest',()=>{
  const played=[],isle=isleSound({sfx:{play(name,ms,_v,strength){
    assert.ok(SOUND_NAMES.includes(name),name);
    assert.ok(strength>0 && strength<=1);
    played.push(name);
  }}});
  const since=act=>{ played.length=0;act();return [...played]; };
  assert.deepEqual(since(()=>isle.show(visit(1))),[],'opening it is quiet');
  assert.equal(since(()=>isle.place('yard')).length,2);
  assert.deepEqual(since(()=>{isle.place('yard');isle.show(visit(1,{look:'yard'}));isle.place('yard');}),[],'already there');
  assert.deepEqual(since(()=>isle.place(null)),[],'and none on the way back');
  assert.equal(since(()=>isle.place('yard')).length,2);
  isle.show(visit(1,{look:null}));
  assert.equal(since(()=>isle.place('yard')).length,2,'the host may tell of the whole island by either way');
  for(const id of ids) assert.equal(since(()=>isle.mended(id)).length,1,id);
  isle.show(visit(2,{lamp:true}));
  assert.deepEqual(since(()=>isle.mended('beacon')),since(()=>isle.mended('lamp')));
  assert.ok(played.includes('stoneLit'));
  assert.deepEqual(since(()=>{isle.mended('fire');isle.mended('constructor');isle.mended();}),[]);
});

test('a cue is down before it starts, so no first sample gets through at full',()=>{
  const gains=[],f=fakeContext(),make=f.context.createGain;
  f.context.createGain=()=>{ const g=make();g.gain.value=1;gains.push(g);return g; };
  createSfx({context:f.context}).play('kindle');
  assert.ok(gains.length>5);
  // The first is the way out, at the effects' volume.
  for(const g of gains.slice(1)) assert.ok(g.gain.value<.001);
});

test('the public game loads none of it',()=>{
  const seen=new Set();
  const walk=url=>{
    if(seen.has(url.href)) return;
    seen.add(url.href);
    for(const [,to] of readFileSync(url,'utf8').matchAll(/(?:from\s*|import\s*\(?\s*)['"](\.[^'"]+\.js)['"]/g)) walk(new URL(to,url));
  };
  walk(new URL('../src/main.js',import.meta.url));
  assert.ok(seen.size>100 && [...seen].some(f=>f.endsWith('/audio/ambience.js')));
  assert.deepEqual([...seen].filter(f=>/\/isle(Audio|Bed|Home)\.js$|\/render\/isle\//.test(f)),[]);
});
