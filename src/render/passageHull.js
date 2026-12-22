import * as T from '../vendor/three.module.min.js';
import { SKIFF } from './skiffModel.js';
import { rigSkiff } from './skiffStage.js';
import { tallShip } from './tallShips.js';
import { shipPlan } from './shipPlans.js';
import { buildModel } from './figureModels.js';

// Use the same flex channels as the gun deck, now lit from all directions.
function cloth(time) {
  const material=new T.MeshPhongMaterial({vertexColors:true,side:T.DoubleSide,
    specular:0x30222c,shininess:17});
  material.onBeforeCompile=s=>{
    s.uniforms.phase=time;
    s.vertexShader=`
      attribute vec4 aFlex;
      attribute float aGlow;
      uniform float phase;
      varying float lit;
      `+s.vertexShader.replace('#include <begin_vertex>',`
        vec3 transformed=position;
        if(aFlex.w < -80.) {
          float t=phase*aFlex.z;
          mat2 turn=mat2(cos(t),sin(t),-sin(t),cos(t));
          transformed.xy=aFlex.xy+turn*(position.xy-aFlex.xy);
        } else transformed+=aFlex.xyz*sin(phase*1.58+aFlex.w);
        lit=aGlow;
        vColor.rgb*=vColor.rgb;
      `);
    s.fragmentShader='varying float lit;\n'+s.fragmentShader.replace('#include <emissivemap_fragment>',`
      totalEmissiveRadiance+=lit*(vec3(.34,.08,.015)+diffuseColor.rgb*1.8);
    `);
  };
  return material;
}

export function passageHull(ship,glow,clock,sun) {
  const vessel=new T.Group();
  const plan=ship.hullId?shipPlan(null,ship):null;
  const scale=plan?.id ? .212+.011*plan.id : 18.4;
  const length=plan?plan.length*scale:18;
  const beam=plan?plan.beam*scale:7;
  const points=[];
  const lamp=([x,y,z,r,colour])=>{
    const light=new T.Sprite(new T.SpriteMaterial({map:glow,color:colour,
      transparent:true,depthWrite:false,blending:T.AdditiveBlending}));
    light.position.set(x,y,z);
    light.scale.setScalar(r);
    vessel.add(light);
    points.push(light);
  };
  let lightFor;
  if(plan) {
    const rig=tallShip(plan);
    vessel.add(new T.Mesh(rig,cloth(clock)));
    for(const [x,y,z,r,c] of rig.userData.lights.slice(0,8)) {
      lamp([x,y,z,r*2.2,c]);
      if(z>5) lamp([x,y,-z,r*2.2,c]);
    }
  } else if(SKIFF) {
    const uniforms={uTime:clock,uGust:{value:1},uSun:{value:new T.Vector3()},
      uSunColour:{value:new T.Color(1,.32,.11)},uLamps:{value:1.5}};
    rigSkiff(vessel,uniforms).dress(ship);
    lightFor=(camera,boat)=>{
      uniforms.uSun.value.copy(sun.value).transformDirection(camera.matrixWorldInverse);
      uniforms.uGust.value=.53+boat.thrust*.62+(boat.storm?.59:0);
    };
    lamp([1.41,.52,0,1.11,0xff7c14]);
    lamp([-1.055,.66,0,.71,0xff8629]);
  } else {
    vessel.add(new T.Mesh(buildModel('coast:boat0'),new T.MeshPhongMaterial({vertexColors:true})));
  }
  const portLight=new T.PointLight(0xff9952,.97,length*1.46,2);
  portLight.position.set(length*.83/scale,beam*1.8/scale,0);
  vessel.add(portLight);
  vessel.scale.setScalar(scale);
  function light(camera,boat) {
    lightFor?.(camera,boat);
    const flame=.93+.1*Math.sin(clock.value*4.5)+.06*Math.cos(clock.value*11);
    portLight.intensity=flame;
    for(const point of points) point.material.opacity=Math.min(1,flame);
  }
  return {vessel,length,beam,light};
}
