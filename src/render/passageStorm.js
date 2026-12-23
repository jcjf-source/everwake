import * as T from '../vendor/three.module.min.js';
import { MILE } from './keelMotion.js';
import { SEA } from './reachSky.js';

// A vertical section of rain over each nearby thunderhead. The column
// falls through the waves, so a crest or ship in front hides the rain.
const vertexShader=`
varying vec2 p;
void main() {
  p=uv;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}
`;
const fragmentShader=`
uniform sampler2D grain;
uniform float clock, strength, shift;
varying vec2 p;
float bank(vec2 v) { return texture2D(grain,v/256.).r; }
void main() {
  float t=clock+shift;
  vec2 uv=vec2(p.x-.086*p.y,p.y);
  vec2 drift=vec2(.32*t,.15*t);
  float broad=bank(uv*vec2(4.,7.)+drift);
  float folds=bank(uv*vec2(14.,13.)+drift*2.);
  float thread=bank(uv*vec2(50.,2.)+vec2(.5*t,.4*t));
  float drop=bank(uv*vec2(265.,6.)+vec2(.5*t,2.6*t));
  float edge=smoothstep(.02,.24,min(p.x,1.-p.x));
  float veil=smoothstep(.00,.16,p.y)*(1.-smoothstep(.53,.99,p.y));
  float billow=smoothstep(.31,.61,p.y+.13*broad+.08*folds);
  float opacity=veil*edge*strength;
  float rain=(.52*thread+.29*drop+.19*folds);
  vec3 mist=mix(vec3(.13,.13,.25),vec3(.39,.46,.64),rain*rain);
  vec3 body=mix(mist,vec3(.10,.082,.17)+vec3(.079,.081,.13)*broad*folds,billow);
  float pulse=pow(.5+.5*cos(.912*t),82.);
  float bolt=.48+.13*p.y+.046*bank(vec2(shift,p.y*9.))+.021*bank(vec2(shift,p.y*42.));
  float hot=1.-smoothstep(.53,.84,p.y);
  float flash=exp(-abs(uv.x-bolt)*16.)+.84*exp(-abs(uv.x-bolt)*240.);
  body+=vec3(.42,.49,.89)*pulse*(.39+hot*flash*2.);
  gl_FragColor=vec4(body,opacity*min(.98,.28+.64*rain+.28*billow+.35*pulse));
}
`;

export function passageStorm(scene,uniforms) {
  const geometry=new T.PlaneGeometry(1,1);
  const fronts=[0,1,2].map(()=>{
    const data={grain:uniforms.grain,clock:uniforms.clock,strength:{value:0},shift:{value:0}};
    const mesh=new T.Mesh(geometry,new T.ShaderMaterial({
      vertexShader,fragmentShader,uniforms:data,depthWrite:false,transparent:true,side:T.DoubleSide,
    }));
    scene.add(mesh);
    mesh.visible=false;
    return mesh;
  });
  let before,clouds=[];
  return function draw(weather,boat,camera) {
    if(weather!==before) {
      before=weather;
      clouds=weather?.peaks.slice().sort((a,b)=>a.range-b.range)??[];
    }
    for(const [i,mesh] of fronts.entries()) {
      mesh.visible=false;
      if(!clouds[i]) continue;
      const {q,r}=clouds[i].at;
      const dx=q+r/2-boat.u,dz=r*Math.sqrt(3)/2-boat.v;
      const d=Math.hypot(dx,dz);
      const forward=dx*Math.sin(camera.angle)-dz*Math.cos(camera.angle);
      if(forward<-.6 || d>22) continue;
      mesh.visible=true;
      mesh.rotation.y=-camera.angle;
      mesh.position.set(boat.x+dx*MILE,SEA+125,boat.z+dz*MILE);
      mesh.scale.set(12*MILE,315,1);
      const data=mesh.material.uniforms;
      data.strength.value=Math.min(1,(22-d)*.25)*(.56+.44*Math.min(d/6,1));
      data.shift.value=(q*11+r*17)%57;
    }
  };
}
