import * as T from '../vendor/three.module.min.js';
import { deepGate } from './deepGate.js';
import { SEA, MAELSTROM } from './reachSky.js';

// Water streams from each block as the top of the arch surfaces.
// These particles have no state beyond their phase on the shot clock.
function cascade(random,clock,low) {
  const positions=[],flight=[];
  for(let i=0;i<(low?680:2300);i++) {
    const a=(random()-.5)*Math.PI*1.28;
    const r=197+Math.floor(random()*3)*24;
    const side=random()<.5?1:-1;
    if(i%4) positions.push(r*Math.sin(a),208+r*Math.cos(a),55);
    else positions.push(side*(245+random()*105),90+random()*254,110+random()*80);
    flight.push(random(),random(),random(),random());
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setAttribute('flight',new T.Float32BufferAttribute(flight,4));
  const mat=new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{clock,sea:{value:SEA},gain:{value:0},pixels:{value:1}},
    vertexShader:`
      attribute vec4 flight;
      varying vec2 shade;
      uniform float clock,sea,gain,pixels;
      void main() {
        float t=fract(clock*(.32+.22*flight.x)+flight.y);
        vec3 p=position;
        p.y-=t*t*460.;
        p.x+=t*(flight.z-.36)*31.;
        p.z+=t*(32.+flight.w*64.);
        vec4 w=modelMatrix*vec4(p,1.);
        vec4 v=viewMatrix*w;
        gl_Position=projectionMatrix*v;
        gl_PointSize=clamp((4.+flight.w*9.)*pixels*projectionMatrix[1][1]/-v.z,1.,32.);
        shade=vec2(gain*smoothstep(-5.,7.,w.y-sea)*(.88-.32*t),flight.z);
      }`,
    fragmentShader:`
      varying vec2 shade;
      void main(){
        float d=length((gl_PointCoord-.5)*vec2(2.41,1.));
        gl_FragColor=vec4(mix(vec3(.47,.76,.99),vec3(1.,.93,.84),shade.y),
          shade.x*(1.-smoothstep(.01,.49,d)));
      }`,
  });
  const mist=new T.Points(geo,mat);
  const viewport=new T.Vector4();
  mist.onBeforeRender=renderer=>{
    mat.uniforms.pixels.value=renderer.getCurrentViewport(viewport).w;
  };
  return mist;
}

export function gateRise(scene,random,clock,animated,low) {
  const gate=deepGate(clock);
  const mist=animated?cascade(random,clock,low):null;
  if(mist) gate.add(mist);
  // Leave room for the lighthouse at the foot of the opening.
  gate.position.set(MAELSTROM[0]-173,SEA,MAELSTROM[1]);
  scene.add(gate);
  return progress=>{
    const level=T.MathUtils.smoothstep(progress,.17,.89);
    gate.visible=level>0;
    gate.position.y=SEA-(1-level)*533;
    if(mist) {
      mist.visible=progress<1;
      mist.material.uniforms.gain.value=1-T.MathUtils.smoothstep(progress,.77,1);
    }
  };
}
