/** The ship lying at Lantern Isle's pier: whichever hull the captain commands,
 * as the shipyard draws her. The six bigger hulls are the battle's own models
 * (tallShips.js) and the Lantern Skiff the one from skiffStage.js, both already
 * loaded with the ship's screen, so none of them has a file to fetch. Each is
 * made into a single mesh with the Cairn's paint and light. Its shadows, which
 * the island has from its build, are worked out here (shipShade.js). */
import * as T from '../../vendor/three.module.min.js';
import {lighting} from '../cairn/light.js';
import {shipPlan} from '../shipPlans.js';
import {tallShip} from '../tallShips.js';
import {SKIFF} from '../skiffModel.js';
import {rigSkiff} from '../skiffStage.js';
import {buildModel} from '../figureModels.js';
import {shade} from './shipShade.js';

// Surfaces of the Cairn's shader (tools/cairn/clay.mjs): boards along x and
// upright, lamplight, metal and cloth.
const BOARD=3, POST=4, LIGHT=6, METAL=8, CLOTH=10;

/** How each hull lies: metres to a unit of her model, and how far she stands off
 * her place at the pier, along her keel and out to sea. The bigger ones keep
 * clear of the rocks and the jetty and leave the hearth in sight. */
const berths=[
  {scale:1.5,off:[0,.12]},
  {scale:.0182,off:[.1,.15]},
  {scale:.0181,off:[.15,.25]},
  {scale:.018,off:[.25,.4]},
  {scale:.0182,off:[.35,.5]},
  {scale:.0183,off:[.4,.55]},
  {scale:.0184,off:[.4,.6]},
];

/** The Cairn's `position`, `pigment` and `bake`, and how a sail or a flag gives. */
function painted(count) {
  return {position:new Float32Array(count*3),pigment:new Uint8Array(count*4),bake:new Uint8Array(count*4),
    flex:new Float32Array(count*4),index:[],at:0};
}

function tall(ship,scale,[along,out]) {
  const plan=shipPlan(null,ship),{length,beam,deck,stern}=plan;
  const model=tallShip(plan),{position,color,aGlow,aMat,aFlex}=model.attributes;
  const n=position.count,to=painted(n);
  for(let i=0;i<n;i++) {
    to.position[3*i]=position.array[3*i]*scale+along;
    to.position[3*i+1]=position.array[3*i+1]*scale;
    to.position[3*i+2]=position.array[3*i+2]*scale+out;
    const rough=aMat.array[2*i]/255,metal=aMat.array[2*i+1]/255;
    const kind=aGlow.array[i]>99?LIGHT:rough>.82?CLOTH:metal>.5?METAL:BOARD;
    // Under the gun deck's sharp light her gilt is mostly dark. Here it is the island's bronze.
    for(let k=0;k<3;k++) to.pigment[4*i+k]=Math.round(255*(color.array[3*i+k]/255)**2.2*(kind===METAL?.55:1));
    to.pigment[4*i+3]=255;
    to.bake[4*i+2]=kind;
    const [a,b,c,d]=aFlex.array.subarray(4*i,4*i+4);
    // Her paddle wheels are still at the pier. Only the Ark's dial goes on turning.
    if(d<-80) to.flex.set(Math.abs(c)<.2?[a*scale+along,b*scale,c,d]:[0,0,0,0],4*i);
    else to.flex.set([a*scale,b*scale,c*scale,d],4*i);
  }
  to.index=model.index.array;
  const point=([x,y,z])=>[x*scale+along,y*scale,z*scale+out],[lamp]=model.userData.lights;
  model.dispose();
  // Two posts of her rail on the pier's side (the stations of layKeel in shipHulls.js), and her hull where the sea cuts it.
  return {to,ties:[[-.7*length,deck+.58*stern,-.94*beam],[.55*length,deck+3,-.92*beam]].map(point),
    lantern:lamp?point(lamp):null,foot:{at:[along,out],half:[.88*length*scale,.79*beam*scale]}};
}

/** The skiff as skiffStage.js fits her out, taken down to the parts that show.
 * If her model would not open she is the map's carved boat, as at sea. */
function skiff(ship,scale,[along,out]) {
  const rig=new T.Group();
  let bannerMat=null;
  if(SKIFF) {
    // (Given a material for shadows it lends the loaded meshes instead of copying them.)
    const fitted=rigSkiff(rig,{},null,new T.Material());
    fitted.dress(ship);
    ({bannerMat}=fitted);
  } else rig.add(new T.Mesh(buildModel('coast:boat0'),new T.Material()));
  rig.updateMatrixWorld(true);
  const parts=[];
  rig.traverseVisible(o=>{if(o.isMesh) parts.push(o);});
  const to=painted(parts.reduce((n,o)=>n+o.geometry.attributes.position.count,0));
  const kinds=[BOARD,BOARD,CLOTH,POST,METAL,LIGHT],p=new T.Vector3();
  for(const {geometry,material,matrixWorld} of parts) {
    const {position,color,aKind,aWind}=geometry.attributes,dye=material.color??new T.Color(1,1,1),first=to.at;
    for(let i=0;i<position.count;i++) {
      const j=to.at++,kind=aKind?.array[i];
      p.fromBufferAttribute(position,i).applyMatrix4(matrixWorld).multiplyScalar(scale);
      to.position.set([p.x+along,p.y,p.z+out],3*j);
      // Loose cloth streams aft from where it is held.
      const loose=aWind?.array[2*i]??0;
      if(loose) to.flex.set([0,.03*loose*loose*scale,.06*loose*scale,-7*position.array[3*i]],4*j);
      // Her flag's cloth and her shields' boards take a colour, the staff and the rims keep theirs.
      const dyed=!aKind || (material===bannerMat?kind===2:kind<1.5);
      [dye.r,dye.g,dye.b].forEach((c,k)=>{to.pigment[4*j+k]=Math.round(255*(color?color.array[3*i+k]*(color.normalized?1/255:1):1)*(dyed?c:1));});
      to.pigment[4*j+3]=255;
      to.bake[4*j+2]=aKind?kinds[kind]:BOARD;
    }
    const index=geometry.index?.array??Array.from({length:position.count},(_,i)=>i);
    for(const i of index) to.index.push(i+first);
  }
  const point=([x,y,z])=>[x*scale+along,y*scale,z*scale+out];
  return {to,ties:[[-.916,.292,-.219],[.937,.32,-.129]].map(point),lantern:point([-.481,.544,.2]),
    foot:{at:[along,out],half:[1.042*scale,.347*scale]}};
}

/** The Cairn's material, with sails and flags that move. */
function surface(uniforms,material) {
  const m=material();
  Object.assign(m.uniforms,uniforms);
  m.vertexShader=m.vertexShader.replace('attribute vec4 bake;','attribute vec4 bake, flex;')
    .replace('vec4 p=modelMatrix*vec4(position,1.);',`
    vec3 q=position;
    if(flex.w<-80.){
      float a=time*flex.z;
      q.xy=flex.xy+mat2(cos(a),sin(a),-sin(a),cos(a))*(q.xy-flex.xy);
    } else q+=flex.xyz*sin(time*1.58+flex.w);
    vec4 p=modelMatrix*vec4(q,1.);`);
  return m;
}

/**
 * The ship for `sites.boat` of the island: in metres already, her waterline
 * at y 0 and her bow along +x, to be put at the place's `at` and `yaw` and
 * moved with the swell. `ship` is what the yard has made of her ({ranks,
 * slots, refits, banner, prow, carvings}, as in the save); without it she is
 * as first sold. `uniforms` and `material` are both from one `lighting()`.
 * `ties` and `lantern` are points on `object`. `foot` is where she meets the
 * water: her middle on it (x, z), and half her length and beam.
 */
export function makePierShip(hullId,uniforms,ship={},{material=lighting().material}={}) {
  const id=berths[hullId]?hullId:0,{scale,off}=berths[id];
  const {to,ties,lantern,foot}=(id?tall:skiff)({...ship,hullId:id},scale,off);
  shade(to.position,to.index,to.bake);
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.BufferAttribute(to.position,3));
  geometry.setAttribute('pigment',new T.BufferAttribute(to.pigment,4,true));
  geometry.setAttribute('bake',new T.BufferAttribute(to.bake,4,true));
  geometry.setAttribute('flex',new T.BufferAttribute(to.flex,4));
  geometry.setIndex(new T.BufferAttribute(to.position.length/3>65535?Uint32Array.from(to.index):Uint16Array.from(to.index),1));
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  const object=new T.Mesh(geometry,surface(uniforms,material));
  object.name='boat';
  return {object,ties,lantern,foot,
    dispose() {object.removeFromParent();geometry.dispose();object.material.dispose();}};
}
