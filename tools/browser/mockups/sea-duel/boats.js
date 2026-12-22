import * as T from '../../../../src/vendor/three.module.min.js';
import { shipPlan } from '../../../../src/render/shipPlans.js';
import { tallShip } from '../../../../src/render/tallShips.js';
import { SEA } from '../../../../src/render/reachSky.js';
import { bowSpray } from '../../../../src/render/bowSpray.js';
import { clamp } from './courses.js';

export function halo() {
  const el=document.createElement('canvas');
  el.width=el.height=64;
  const c=el.getContext('2d');
  const fade=c.createRadialGradient(32,32,0,32,32,32);
  fade.addColorStop(0,'#fff');fade.addColorStop(.18,'#ffffff86');
  fade.addColorStop(.54,'#ffffff1b');fade.addColorStop(1,'#ffffff00');
  c.fillStyle=fade;c.fillRect(0,0,64,64);
  return new T.CanvasTexture(el);
}

function varnish(time,flash) {
  const mat=new T.MeshPhongMaterial({vertexColors:true,flatShading:true,
    side:T.DoubleSide,specular:0x6a4553,shininess:24});
  mat.onBeforeCompile=s=>{
    s.uniforms.duelTime=time;
    s.uniforms.impact=flash;
    s.vertexShader=`
      attribute vec4 aFlex;
      attribute float aGlow;
      uniform float duelTime;
      varying float lantern;
    `+s.vertexShader.replace('#include <begin_vertex>',`
      vec3 transformed=position+aFlex.xyz*sin(duelTime*1.58+aFlex.w);
      lantern=aGlow;
      vColor.rgb*=vColor.rgb;
    `);
    s.fragmentShader='varying float lantern; uniform float impact;\n'+s.fragmentShader.replace('#include <emissivemap_fragment>',`
      totalEmissiveRadiance+=lantern*(vec3(.54,.19,.04)+diffuseColor.rgb*2.)
        + impact*vec3(1.,.37,.06)+diffuseColor.rgb*.06;
    `);
  };
  return mat;
}

function lessonPlan(foe) {
  // Two different sets of canvas are visible even from directly above.
  const plan=foe?shipPlan('raider'):shipPlan(null,{hullId:3,ranks:{point:3,guns:3,keel:2},slots:['ram']});
  Object.assign(plan,foe?{canvas:0xb22630,hem:0xe69053,lantern:0xff5016}:
    {paint:0x12494e,canvas:0xffefbe,hem:0x138786,lantern:0xffb737});
  return plan;
}

export function buildBoat(scene,foe,uniforms,spark,swell,low,plan=lessonPlan(foe)) {
  const scale=foe?.252:.238;
  const length=scale*plan.length,beam=scale*plan.beam;
  const geometry=tallShip(plan);
  const flash={value:0};
  const ship=new T.Mesh(geometry,varnish(uniforms.clock,flash));
  ship.scale.setScalar(scale);
  const fire=new T.SpriteMaterial({map:spark,color:plan.lantern,transparent:true,depthWrite:false,blending:T.AdditiveBlending});
  for(const [x,y,z,r] of geometry.userData.lights.slice(0,6)) {
    const lamp=new T.Sprite(fire);
    lamp.position.set(x,y,z);
    lamp.scale.setScalar(2.1*r);
    ship.add(lamp);
  }
  const spray=bowSpray(scene,{length,beam},low,uniforms);
  scene.add(ship);
  // Sample both ends and both sides of the hull. We bank into the turn
  // as the outside wake spreads, then settle onto the new bearing.
  function follow({point,time,pose,offset,thrust,bank,hit,sink,wash}) {
    const {x,z,h}=point;
    const dx=Math.cos(h),dz=Math.sin(h);
    const probe=(f,b)=>swell.height(x+dx*f-dz*b,z+dz*f+dx*b,time);
    const fore=probe(length*.78,0),stern=probe(-length*.78,0);
    const port=probe(0,-beam),star=probe(0,beam);
    const level=probe(0,0)*.42+(fore+stern)*.16+(port+star)*.13;
    const pitch=clamp(Math.atan2(fore-stern,length*1.56),-.33,.33);
    const roll=clamp(Math.atan2(port-star,beam*2)*.76,-.27,.27);
    const at={x:x-offset.x,z:z-offset.z,level,crest:fore-level};
    ship.position.set(at.x,SEA+level-.52-sink*48,at.z);
    ship.rotation.set(roll+bank+sink*.86,-h,pitch-.74*sink,'YZX');
    thrust*=1-sink;
    wash.sample(time,x,z,-h,thrust,length,beam);
    if(sink>.99) for(const point of wash.points) point.w=0;
    ship.visible=sink<.99;
    fire.opacity=.85+Math.sin(time*6.7)*.15;
    flash.value=hit;
    spray({turn:-h,thrust,storm:false},at,pose,time);
  }
  return {ship,length,beam,follow};
}
