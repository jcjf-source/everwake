/** Run with node tools/harbour/build.mjs [steps|bridge|keel] [--quick]. */
import {spawnSync} from 'node:child_process';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import {local,piece,pieces,point,face,M} from '../cairn/clay.mjs';
import {bake,writeModel} from '../cairn/bake.mjs';
import {designs,projects} from './plans.js';
import {beacon,chart} from './towers.mjs';
import {yard,forge,refuge} from './buildings.mjs';
import {coast} from './coast.mjs';
import {crossing,galleon} from './ruins.mjs';

const places={beacon,chart,yard,forge,refuge};
const [,,...args]=process.argv;
const id=args.find(arg=>!arg.startsWith('--'));
const samples=args.includes('--quick')?8:56;

// Give the real Lantern Skiff the same grain and occlusion as the island.
// Convert once at build time so the study doesn't pull in the campaign.
function skiff(SKIFF) {
  const kinds=[M.x,M.x,M.cloth,M.y,M.metal,M.light];
  for (const name of ['skiff','skiffBanner']) {
    const {attributes:{position,color,aKind},index}=SKIFF.get(name);
    const indices=[];
    for (let i=0;i<position.count;i++) {
      const kind=aKind.array[i];
      const surface=Array.from(color.array.subarray(i*3,i*3+3),x=>255*Math.pow(x,1/2.2));
      const paint=name==='skiffBanner' && kind===2 ? 0x982f25 : surface;
      indices.push(point(Array.from(position.array.subarray(i*3,i*3+3)),paint,kinds[kind]));
    }
    for(let i=0;i<index.count;i+=3){
      const a=index.array;
      face(indices[a[i]],indices[a[i+1]],indices[a[i+2]]);
    }
  }
}

function sculpt(plan) {
  piece('island',()=>{
    coast(plan);
    if(plan.id==='bridge') crossing();
    if(plan.id==='keel') galleon();
  });
  for(const key of projects){
    const {at,yaw,s}=plan.sites[key];
    for(const complete of [false,true]) {
      piece((complete?'new:':'old:')+key,()=>local(at,yaw,()=>places[key](complete),s));
    }
  }
}

// Ruined and restored stations shouldn't bake shadows onto one another.
// The shared island takes the lighter of the two skies.
function shadows() {
  const all=new Map(pieces);
  const state=exclude=>{
    pieces.clear();
    for(const [name,ids] of all) if(!name.startsWith(exclude)) pieces.set(name,ids);
    return bake(samples);
  };
  const old=state('new:'), live=state('old:');
  pieces.clear();
  for(const [name,ids] of all) {
    pieces.set(name,ids);
    if(name.startsWith('new:')) continue;
    for(const i of ids){
      if(name.startsWith('old:')) live[i]=old[i];
      else for (let k=0;k<2;k++) live[i][k]=Math.max(live[i][k],old[i][k]);
    }
  }
  return live;
}
if(!id) {
  // Each study starts with fresh vertex tables and the same random seed.
  for(const p of [...designs,{id:'skiff'}]){
    const result=spawnSync(process.execPath,[process.argv[1],p.id,...args],{stdio:'inherit'});
    if(result.error) throw result.error;
    if(result.status!==0) process.exit(result.status??1);
  }
} else {
  const plan=id==='skiff'?{name:'Lantern Skiff'}:designs.find(item=>item.id===id);
  if(!plan) throw Error('Unknown harbour '+id);
  console.time(plan.name);
  if(id==='skiff'){
    // Load asynchronously before entering the synchronous modelling scope.
    const {SKIFF}=await import('../../src/render/skiffModel.js');
    piece('boat',()=>skiff(SKIFF));
  } else sculpt(plan);
  const output=new URL('../../shots/harbour/',import.meta.url);
  mkdirSync(output,{recursive:true});
  const raw=new URL(id+'.glb',output);
  writeModel(raw,id==='skiff'?bake(samples):shadows());
  const bytes=gzipSync(readFileSync(raw),{level:9});
  writeFileSync(new URL(id+'.glb.gz',import.meta.url),bytes);
  console.timeEnd(plan.name);
}
