import * as T from '../vendor/three.module.min.js';
import { createRng } from '../core/rng.js';
import { regionOf } from '../data/archipelago.js';
import { nellAboard } from '../data/wanderers.js';
import { cleared } from '../world/seaChart.js';
import { SEA } from './reachSky.js';
import { shoreTower } from './shoreTowers.js';
import { entrance, ruinModel } from './islandModels.js';
import { coastLight } from './coastLight.js';
import { buildModel } from './figureModels.js';
import { sightings } from './seaSights.js';
import { MILE } from './keelMotion.js';
import { beacons } from '../world/seaWeather.js';
import { lampHead, signalOnCoast } from './beaconArt.js';
import { LENS } from './isleBeam.js';
import { isleModel } from './carvedHarbour.js';
import { isleLook } from '../data/harbourLevels.js';
import { approach, crossfire } from './passageChase.js';

const far=31;
const clamp=x=>Math.min(1,Math.max(0,x));
const mist=t=>t*t*(3-2*t);

const cliffs=[0x2b2130,0x40252a,0x496484,0x301e25,0x233736,0x372d47];
function coast(p,s,rock,glow,place,sky) {
  const land=new T.Group();
  land.rotation.y=place?0:.52*Math.sin(p.centre.q+3*p.centre.r);
  const random=createRng(p.centre.q*1737+p.centre.r*5911).next;
  const sea=Math.max(0,regionOf(p.id));
  const secure=cleared(s,p.id) || p.id==='harbour';
  const radius=place?Math.min(154,94+Math.sqrt(p.size)*3):p.major?119:77;
  const stone=coastLight(sky,cliffs[sea]);
  const rocks=new T.InstancedMesh(rock,stone,place?56:35);
  const matrix=new T.Object3D();
  for(let i=0;i<rocks.count;i++) {
    const f=i/rocks.count,angle=i*2.4;
    const bay=1+.17*Math.sin(angle*(2+sea)+sea);
    const extent=i?radius*(.25+.71*f)*bay:0;
    const half=radius*(i?.22+.28*random():.62);
    const spike=sea===2 && i%4===3 || sea===5 && i%7===3;
    const height=radius*(i?.23+(.83-f)*.62*random():.52)*(spike?1.85:sea===1?.62:1);
    matrix.position.set(Math.cos(angle)*extent*.86,-.1*height,Math.sin(angle)*extent*(place?1.14:.65));
    matrix.scale.set(half*(spike?.56:1),height,half*.73);
    matrix.rotation.set(random()*.24,random()*3,random()*.36);
    matrix.updateMatrix();
    rocks.setMatrixAt(i,matrix.matrix);
  }
  land.add(rocks);
  const shape=place?(place.ruin?ruinModel(sea,nellAboard(s)):entrance(sea)):
    p.id==='harbour' ? buildModel(isleModel('lighthouse',isleLook(s))?.key??'coast:lighthouse') : shoreTower(sea,secure);
  const surface=place?coastLight(sky):new T.MeshLambertMaterial({vertexColors:true});
  const tower=new T.Mesh(shape,surface);
  // Frame the highest surviving stone, including the kiln's broken flue.
  const size=radius*(place?Math.min(.52,1.1/shape.boundingBox.max.y):.39);
  tower.position.y=radius*(sea===1?.185:.293);
  tower.scale.setScalar(size);
  tower.rotation.y=place?1.36:-.41+sea*.37;
  land.add(tower);
  // How far out the rocks stand at the waterline, for the surf round them (reachWater.js).
  land.userData.surf=[radius*1.05,radius*(place?1.34:.87)];
  if(place?.ruin) return land;
  // Mended, the island's own light turns above the skyline instead.
  if(p.id==='harbour' && isleLook(s).lighthouse>1) {
    const head=lampHead(size,glow);
    head.position.set(0,tower.position.y+size*LENS,0);
    land.add(head);
    land.userData.sweep=t=>{head.rotation.y=.62+t*.42;};
    return land;
  }
  const mat=new T.SpriteMaterial({map:glow,color:secure?0x77fadc:0xff6426,blending:T.AdditiveBlending,
    transparent:true,depthWrite:false});
  const signal=new T.Sprite(mat);
  signal.scale.setScalar(radius*(place?.53:.83));
  if(place) signal.position.set(size*.62,tower.position.y+size*.94,0);
  else signal.position.set(0,tower.position.y+size*1.48,size*.26);
  land.add(signal);
  return land;
}

/** Silhouettes sit on their real bearings. Lower the skyline into the fog
 * behind the chase camera before a headland can hide the player's ship. */
export function passageLand(scene,glow,current,swell,sky,surf) {
  const islands=new Map(),marks=new Map();
  const battle=crossfire(scene,glow);
  const rock=new T.DodecahedronGeometry(1,0);
  const visitor=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
  const fire=new T.SpriteMaterial({map:glow,color:0xffa335,blending:T.AdditiveBlending,
    transparent:true,depthWrite:false});
  let here;

  function findCoast() {
    const game=current();
    const s=game.ship;
    const lights=beacons(game.world,s);
    here=s.at;
    for(const p of game.world.islands) {
      if(islands.has(p.id)) continue;
      if(!game.memory.isKnown(p.landing.water) && !game.memory.isKnown(p.centre)) continue;
      const {q,r}=p.centre;
      if(Math.abs(r-s.at.r)>far*1.3 || Math.abs(q-s.at.q)>far*1.3) continue;
      const land=coast(p,s,rock,glow,game.world.chart.inland?.[p.id],sky);
      const lamp=lights.find(b=>b.id===p.id);
      const sweep=lamp?signalOnCoast(land,lamp,p.major?35:26,p.major?119:77,glow):land.userData.sweep;
      scene.add(land);
      islands.set(p.id,{land,at:p.centre,u:q+r/2,v:r*Math.sqrt(3)/2,sweep});
    }
    for(const mark of marks.values()) mark.active=false;
    for(const m of sightings(game)) {
      if(!m.visible) continue;
      if(!marks.has(m.id)) {
        const model=new T.Mesh(buildModel('coast:'+m.model),visitor);
        scene.add(model);
        let flame;
        if(m.lamp) {
          flame=new T.Sprite(fire);
          flame.position.fromArray(m.lamp);
          model.add(flame);
        }
        marks.set(m.id,{model,flame});
      }
      const mark=marks.get(m.id);
      mark.active=true;
      mark.last=mark.data;
      mark.data=m;
    }
  }

  function breakOn(land,distance,seen,near) {
    const i=near.findIndex(d=>distance<d);
    if(i<0) return;
    const {isles:{value:isles},isleTurn:{value:turns}}=surf;
    for(let k=near.length-1;k>i;k--) {
      near[k]=near[k-1];
      isles[k].copy(isles[k-1]);
      turns[k].copy(turns[k-1]);
    }
    near[i]=distance;
    isles[i].set(land.position.x,land.position.z,...land.userData.surf);
    turns[i].set(Math.cos(land.rotation.y),Math.sin(land.rotation.y),seen);
  }

  function draw(at,camera,time) {
    if(here!==current().ship.at) findCoast();
    const {u,v,x,z}=at;
    const dx=Math.sin(camera.angle),dz=-Math.cos(camera.angle);
    // The two nearest islands in view have the sea break on them.
    const near=surf.isleTurn.value.map(()=>Infinity);
    for(const turn of surf.isleTurn.value) turn.z=0;
    for(const isle of islands.values()) {
      const a=isle.u-u,b=isle.v-v,distance=Math.hypot(a,b);
      const seen=mist(clamp((a*dx+b*dz+.97)/2.1))*mist(clamp((far-distance)/12));
      const land=isle.land;
      land.visible=seen>0;
      if(land.visible) {
        isle.sweep?.(time);
        const span=MILE+118/Math.max(1,distance);
        land.position.set(x+a*span,SEA-185*(1-seen),z+b*span);
        breakOn(land,distance,seen,near);
      }
    }
    const slide=1-approach(current().ship,at);
    for(const {model,flame,data:m,active,last} of marks.values()) {
      const move=(m.roaming && last)?slide:0;
      const a=(m.x+((last?.x??m.x)-m.x)*move)/Math.sqrt(3)-u;
      const b=(m.z+((last?.z??m.z)-m.z)*move)/Math.sqrt(3)-v;
      const distance=Math.hypot(a,b);
      model.visible=active && distance>.3 && a*dx+b*dz>-.53;
      if(!model.visible) continue;
      const span=MILE+89/Math.max(.26,distance);
      const lift=swell.height(at.X+a*span,at.Z+b*span,time);
      const cutter=m.type==='cutter';
      const breach=m.roaming && !cutter?6*Math.sin(time*1.3+a*.12)-3:0;
      model.position.set(x+a*span,SEA+lift-.49+breach,z+b*span);
      model.rotation.set(.052*Math.cos(time*.6),m.turn,.125*Math.sin(time*.7+a),'YXZ');
      model.scale.setScalar((flame?28:cutter?36:m.roaming?32:m.kind?24:12)*m.scale);
      if(flame) flame.scale.setScalar(2.8+.32*Math.sin(time*3)+.16*Math.sin(time*7));
    }
    battle(marks,time);
  }
  // Islands sit on a padded radius. A hit on the rock or tower orders its
  // real berth, never the empty water several miles beyond. Omit glow
  // sprites and the parts of a headland still submerged under the sea.
  draw.pick=ray=>{
    let best=Infinity,at;
    function match(model,target) {
      if(!model.visible) return;
      const hit=ray.intersectObject(model,true).find(h=>h.object.isMesh && h.point.y>SEA-2);
      if(hit && hit.distance<best) {best=hit.distance;at=target;}
    }
    for(const {land,at} of islands.values()) match(land,at);
    for(const {model,data} of marks.values()) match(model,data.at);
    return at;
  };
  draw.dispose=()=>{rock.dispose();visitor.dispose();fire.dispose();};
  return draw;
}
