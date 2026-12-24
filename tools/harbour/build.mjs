/** Run with node tools/harbour/build.mjs [steps|bridge|keel] [--quick] for the
 * study, or with --game for the model the game shows. */
import {spawnSync} from 'node:child_process';
import {local,piece,pieces,point,points,shades,face,M} from '../cairn/clay.mjs';
import {bake,writeModel} from '../cairn/bake.mjs';
import {buildings,states,lanterns as keepers} from '../../src/render/isle/plan.js';
import {designs,projects} from './plans.js';
import {beacon,chart,greatLamp} from './towers.mjs';
import {yard,forge,refuge,lanterns} from './buildings.mjs';
import {coast} from './coast.mjs';
import {crossing,galleon} from './ruins.mjs';

const places={beacon,chart,yard,forge,refuge};
const [,,...args]=process.argv;
const game=args.includes('--game');
const id=game?'steps':args.find(arg=>!arg.startsWith('--'));
const looks=game?states.map((name,level)=>[name,level]):[['old',0],['new',2]];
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

// Two states can put the same point in the same place. Each needs its own,
// as the shadows on them differ.
function apart(name,build) {
  const known=points.length,copies=new Map();
  piece(name,build);
  if(!game)return;
  pieces.set(name,pieces.get(name).map(i=>{
    if(i>=known)return i;
    if(!copies.has(i)){copies.set(i,points.length);points.push(points[i]);shades.push(shades[i]);}
    return copies.get(i);
  }));
}
function sculpt(plan) {
  piece('island',()=>{
    coast(plan);
    if(plan.id==='bridge') crossing();
    if(plan.id==='keel') galleon();
  });
  // The study shows each place in ruins and whole. The game also shows its
  // first repair.
  for(const key of game?buildings:projects){
    const {at,yaw,s}=plan.sites[key];
    for(const [name,level] of looks) apart(name+':'+key,()=>local(at,yaw,()=>places[key](level,game),s));
  }
  // Nobody lives on the game's island.
  if(game){
    pieces.delete('look:nell');
    const stand=(name,{at,yaw,s},make)=>apart(name,()=>local(at,yaw,make,s));
    stand('lamp:beacon',plan.sites.beacon,greatLamp);
    apart('lanterns',()=>lanterns(keepers));
  }
}

// The states of a building shouldn't bake shadows onto one another. The
// shared island takes the lightest of their skies.
function shadows() {
  const all=new Map(pieces),names=looks.map(([name])=>name+':');
  const skies=names.map(own=>{
    pieces.clear();
    for(const [name,ids] of all)
      if(name.startsWith(own)||!names.some(other=>name.startsWith(other))) pieces.set(name,ids);
    return bake(samples);
  });
  const live=skies.at(-1);
  pieces.clear();
  for(const [name,ids] of all) {
    pieces.set(name,ids);
    const own=names.findIndex(state=>name.startsWith(state));
    for(const i of ids){
      if(own>=0) live[i]=skies[own][i];
      else for(let k=0;k<2;k++) live[i][k]=Math.max(...skies.map(sky=>sky[i][k]));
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
  // writeModel gzips what it writes.
  writeModel(new URL(game?'../../assets/harbour/isle.glb.gz':id+'.glb.gz',import.meta.url),
    id==='skiff'?bake(samples):shadows());
  console.timeEnd(plan.name);
}
