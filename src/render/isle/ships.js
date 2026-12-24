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
function painted(count,corners) {
  return {position:new Float32Array(count*3),pigment:new Uint8Array(count*4).fill(255),bake:new Uint8Array(count*4),
    flex:new Float32Array(count*4),index:new (count>65535?Uint32Array:Uint16Array)(corners)};
}
// Screen colours as the shader has them. Under the gun deck's sharp light the
// gilt is mostly dark. Here it is the island's bronze.
const tones=share=>Uint8Array.from({length:256},(_,i)=>Math.round(255*share*(i/255)**2.2));
const PAINT=tones(1), GILT=tones(.55);

function tall(ship,scale,[along,out]) {
  const plan=shipPlan(null,ship),{length,beam,deck,stern}=plan;
  const model=tallShip(plan),{position:{array:from,count},color:{array:color},aGlow:{array:glow},aMat:{array:mat},aFlex:{array:give}}=model.attributes;
  const to=painted(count,model.index.count),{position,pigment,bake,flex}=to;
  for(let i=0,j=0,m=0;i<count;i++,j+=3,m+=4) {
    position[j]=from[j]*scale+along;
    position[j+1]=from[j+1]*scale;
    position[j+2]=from[j+2]*scale+out;
    // (Roughness and metal are bytes: past .82 only cloth is rough, past .5 only gilt and iron are metal.)
    const kind=glow[i]>99?LIGHT:mat[2*i]>209?CLOTH:mat[2*i+1]>127?METAL:BOARD,tone=kind===METAL?GILT:PAINT;
    pigment[m]=tone[color[j]];
    pigment[m+1]=tone[color[j+1]];
    pigment[m+2]=tone[color[j+2]];
    bake[m+2]=kind;
    const turns=give[m+3]<-80;
    // Her paddle wheels are still at the pier. Only the Ark's dial goes on turning.
    if(turns && Math.abs(give[m+2])>.2) continue;
    flex[m]=give[m]*scale+(turns?along:0);
    flex[m+1]=give[m+1]*scale;
    flex[m+2]=turns?give[m+2]:give[m+2]*scale;
    flex[m+3]=give[m+3];
  }
  to.index.set(model.index.array);
  const point=([x,y,z])=>[x*scale+along,y*scale,z*scale+out],[lamp]=model.userData.lights;
  model.dispose();
  // Two posts of her rail on the pier's side (the stations of layKeel in shipHulls.js), and her hull where the sea cuts it.
  return {to,ties:[[-.7*length,deck+.58*stern,-.94*beam],[.55*length,deck+3,-.92*beam]].map(point),
    lantern:lamp?point(lamp):null,foot:{at:[along,out],half:[.88*length*scale,.79*beam*scale]}};
}

/** The skiff as skiffStage.js fits her out, taken down to the parts that show.
 * `light`: with the hull and rig the map has for her, a quarter of the triangles.
 * If her model would not open she is the map's carved boat, as at sea. */
function skiff(ship,scale,[along,out],light) {
  const rig=new T.Group();
  let bannerMat=null;
  if(SKIFF) {
    // (Given a material for shadows it lends the loaded meshes instead of copying them.)
    const fitted=rigSkiff(rig,{},null,new T.Material());
    fitted.dress(ship);
    ({bannerMat}=fitted);
  } else rig.add(new T.Mesh(buildModel('coast:boat0'),new T.Material()));
  // In metres, at her place.
  rig.scale.setScalar(scale);
  rig.position.set(along,0,out);
  rig.updateMatrixWorld(true);
  const parts=[];
  const full=SKIFF?.get('skiff'),hull=light && full?SKIFF.get('skiffMap'):full;
  rig.traverseVisible(({isMesh,geometry,material,matrixWorld})=>{if(isMesh) parts.push({geometry:geometry===full?hull:geometry,material,matrixWorld});});
  const sum=read=>parts.reduce((n,{geometry:g})=>n+read(g),0),points=g=>g.attributes.position.count;
  const to=painted(sum(points),sum(g=>g.index?.count??points(g))),{pigment,bake,flex}=to;
  const kinds=[BOARD,BOARD,CLOTH,POST,METAL,LIGHT],plain=new T.Color(1,1,1);
  let first=0,corner=0;
  for(const {geometry,material,matrixWorld} of parts) {
    const {position:{array:from,count},color,aKind,aWind}=geometry.attributes,tint=color?.array;
    const [a,b,c,,d,e,f,,g,h,l,,x,y,z]=matrixWorld.elements,dye=material.color??plain;
    const full=255*(color?.normalized?1/255:1),own=material===bannerMat;
    for(let i=0,j=0;i<count;i++,j+=3) {
      const p=from[j],q=from[j+1],r=from[j+2],k=3*(first+i),m=4*(first+i),kind=aKind?aKind.array[i]:0;
      to.position[k]=a*p+d*q+g*r+x;
      to.position[k+1]=b*p+e*q+h*r+y;
      to.position[k+2]=c*p+f*q+l*r+z;
      // Her flag's cloth and her shields' boards take a colour, the staff and the rims keep theirs.
      const {r:red,g:green,b:blue}=!aKind || (own?kind===2:kind<2)?dye:plain;
      pigment[m]=Math.round(full*(tint?tint[j]:1)*red);
      pigment[m+1]=Math.round(full*(tint?tint[j+1]:1)*green);
      pigment[m+2]=Math.round(full*(tint?tint[j+2]:1)*blue);
      bake[m+2]=kinds[kind];
      // Loose cloth streams aft from where it is held.
      const loose=aWind?aWind.array[2*i]:0;
      if(loose) {
        flex[m+1]=.03*loose*loose*scale;
        flex[m+2]=.06*loose*scale;
        flex[m+3]=-7*p;
      }
    }
    const index=geometry.index?.array,n=index?.length??count;
    for(let i=0;i<n;i++) to.index[corner+i]=(index?index[i]:i)+first;
    first+=count;
    corner+=n;
  }
  const point=([x,y,z])=>[x*scale+along,y*scale,z*scale+out];
  return {to,ties:[[-.916,.292,-.219],[.937,.32,-.129]].map(point),lantern:point([-.481,.544,.2]),
    foot:{at:[along,out],half:[1.042*scale,.347*scale]}};
}

/** The Cairn's material, with sails and flags that move. (What has no `flex` of its own reads as still, so the island
 * takes the same material and there is one shader to build.) */
export function surface(uniforms,material) {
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

/** What of the yard's work can be seen, so a rank that changes nothing on her builds nothing. */
function looks(id,ship) {
  if(id) return shipPlan(null,ship).key;
  const {ranks={},refits={},banner=null,prow=null,carvings={}}=ship;
  return [0,!!ranks.guns,!!ranks.point,!!ranks.keel,ranks.silks>=2,refits[0]??0,banner,prow,prow===null?0:carvings[prow]??0].join('/');
}

// The last two ships made, for the next time the page is opened or a change is
// taken back. They hold no more than 8.5 MB, and nothing on the graphics card
// once their stage has let them go.
const KEPT=2, made=new Map();
function built(id,ship,light) {
  const key=looks(id,ship)+(light && !id?'/light':'');
  let it=made.get(key);
  made.delete(key);
  if(!it) {
    const {scale,off}=berths[id],{to,...rest}=(id?tall:skiff)(ship,scale,off,light);
    shade(to.position,to.index,to.bake);
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.BufferAttribute(to.position,3));
    geometry.setAttribute('pigment',new T.BufferAttribute(to.pigment,4,true));
    geometry.setAttribute('bake',new T.BufferAttribute(to.bake,4,true));
    geometry.setAttribute('flex',new T.BufferAttribute(to.flex,4));
    geometry.setIndex(new T.BufferAttribute(to.index,1));
    geometry.computeBoundingBox();
    geometry.boundingSphere=geometry.boundingBox.getBoundingSphere(new T.Sphere());
    it={geometry,...rest};
    if(made.size>=KEPT) made.delete(made.keys().next().value);
  }
  made.set(key,it);
  return it;
}

let spare;
/**
 * The ship for `sites.boat` of the island: in metres already, her waterline
 * at y 0 and her bow along +x, to be put at the place's `at` and `yaw` and
 * moved with the swell. `ship` is what the yard has made of her ({ranks,
 * slots, refits, banner, prow, carvings}, as in the save); without it she is
 * as first sold. `uniforms` and `material` are both from one `lighting()`.
 * `ties` and `lantern` are points on `object`. `foot` is where she meets the
 * water: her middle on it (x, z), and half her length and beam. `light`: a
 * plainer model, for a slow phone (only the skiff has one).
 */
export function makePierShip(hullId,uniforms,ship={},{material=(spare??=lighting()).material,light=false}={}) {
  const id=berths[hullId]?hullId:0,{geometry,ties,lantern,foot}=built(id,{...ship,hullId:id},light);
  const object=new T.Mesh(geometry,surface(uniforms,material));
  object.name='boat';
  // (Disposing of the geometry gives back its buffers. A stage that draws it later sends it again.)
  return {object,ties,lantern,foot,
    dispose() {object.removeFromParent();geometry.dispose();object.material.dispose();}};
}
