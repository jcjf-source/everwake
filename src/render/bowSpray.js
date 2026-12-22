import * as T from '../vendor/three.module.min.js';
import { SEA } from './reachSky.js';
import { createRng } from '../core/rng.js';

function rain(scene,next,low,uniforms) {
  const drops=low?440:1640;
  const stream=[];
  for(let i=0;i<drops;i++) {
    const x=next(),y=next(),z=next();
    stream.push(x,y,z,0,x,y,z,1);
  }
  const field=new T.BufferGeometry();
  field.setAttribute('slant',new T.Float32BufferAttribute(stream,4));
  field.setAttribute('position',new T.Float32BufferAttribute(new Float32Array(drops*6),3));
  const mat=new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms,
    vertexShader:`
      attribute vec4 slant;
      uniform float clock;
      varying float tail;
      void main() {
        float speed=1.+.32*slant.y;
        float age=fract(clock*.96*speed+slant.z);
        vec3 p=vec3((slant.x-.5)*198.,(1.-age)*133.,(slant.y-.5)*224.);
        p+=vec3(19.,0.,6.)*(age-.5);
        p+=vec3(2.,-9.,1.)*speed*slant.w;
        vec4 eye=modelViewMatrix*vec4(p,1.);
        tail=(.24+.76*slant.w)*(.56+.44*slant.z)*smoothstep(7.,35.,-eye.z);
        gl_Position=projectionMatrix*eye;
      }
    `,
    fragmentShader:`
      uniform float squall,flash;
      varying float tail;
      void main() {
        gl_FragColor=vec4(.77,.81,1.,tail*squall*(.34+flash*.24));
      }
    `,
  });
  const streaks=new T.LineSegments(field,mat);
  streaks.frustumCulled=false;
  scene.add(streaks);
  return streaks;
}

// The spray leaps where the bow meets the next crest. Its height depends
// on the water under the forefoot, the rise of the wave and actual thrust.
export function bowSpray(scene,{length,beam},low,{clock,flash}) {
  const next=createRng(1823).next;
  const uniforms={clock,flash,squall:{value:0},power:{value:0},
    size:{value:1},width:{value:beam},run:{value:0}};
  const streaks=rain(scene,next,low,uniforms);
  const count=low?115:345;
  const seeds=[];
  for(let i=0;i<count;i++) seeds.push(next(),next()**2,next(),i%2?1:-1);
  const cloud=new T.BufferGeometry();
  cloud.setAttribute('position',new T.Float32BufferAttribute(new Float32Array(count*3),3));
  cloud.setAttribute('seed',new T.Float32BufferAttribute(seeds,4));
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms,
    vertexShader:`
      attribute vec4 seed;
      uniform float clock,power,size,width,run,flash;
      varying vec4 shade;
      void main() {
        float f=fract(seed.x+clock*(1.24+seed.y));
        float rise=4.*f*(1.-f);
        float lift=(.21+.86*seed.y)*power;
        vec3 p=vec3((seed.z-.49)*width*.69-run*f*(8.+13.*seed.y),
          rise*lift*width*.98,
          seed.w*(.45+f*(.85+.67*seed.y))*width);
        vec4 eye=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*eye;
        float fog=step(.8,seed.z);
        float radius=width*mix(.046,.36,fog)*(.48+.64*seed.x);
        gl_PointSize=clamp(radius*size*projectionMatrix[1][1]/-eye.z,1.,68.);
        float alpha=(1.-.68*f)*rise*mix(.86,.145,fog)*smoothstep(.04,.63,power);
        shade=vec4(vec3(.99,.77,.67)+vec3(.05,.17,.31)*flash,alpha);
      }
    `,
    fragmentShader:`
      varying vec4 shade;
      void main() {
        float d=length(gl_PointCoord-.5);
        gl_FragColor=vec4(shade.rgb,shade.a*(1.-smoothstep(.09,.5,d)));
      }
    `,
  });
  const cloudlets=new T.Points(cloud,material);
  cloudlets.frustumCulled=false;
  const box=new T.Vector4();
  cloudlets.onBeforeRender=renderer=>{uniforms.size.value=renderer.getCurrentViewport(box).w*.69;};
  scene.add(cloudlets);
  let last,previous;
  return (boat,at,pose,time)=>{
    const elapsed=last==null?1:Math.max(.002,Math.min(.52,time-last));
    const spray=Math.max(0,(at.crest-(previous??at.crest))/elapsed)*.044;
    const strike=boat.thrust*(.48+Math.min(.89,spray)+Math.min(.52,Math.max(0,at.crest)*.083));
    last=time;
    previous=at.crest;
    uniforms.run.value=boat.thrust;
    uniforms.power.value+=(strike-uniforms.power.value)*(1-Math.exp(-elapsed*7.2));
    uniforms.squall.value+=(Number(!!boat.storm)-uniforms.squall.value)*(1-Math.exp(-elapsed*2.8));
    streaks.position.set(pose.x,SEA-11,pose.z);
    streaks.visible=uniforms.squall.value>.01;
    cloudlets.visible=uniforms.power.value>.03;
    cloudlets.position.set(at.x+Math.cos(boat.turn)*length*.81,SEA+at.level+at.crest-.22,
      at.z-Math.sin(boat.turn)*length*.81);
    cloudlets.rotation.y=boat.turn;
  };
}
