import * as THREE from '../../vendor/three.module.min.js';
import { sites, at, lanternAt } from './plan.js';

const vertexShader = `
  uniform float time, wake, ember, fireSize, forge, workshop, bank, burst;
  uniform vec3 project, lantern;
  uniform float burstSize, frost;
  attribute vec4 info;
  attribute vec3 paint;
  varying vec3 hue;
  varying vec2 tex;
  varying float alpha,kind,turn;
  void main() {
    vec3 p=position;
    float t=time;
    float s=info.x;
    kind=info.y;
    float size=info.z;
    hue=paint;
    float k=s*318.195;
    float a=info.w;
    turn=k;
    vec2 wh=vec2(size);
    if(kind==0.) {
      // Plumes break against invisible rocks at the foot of the falls.
      float life=fract(.29*t+s);
      p+=vec3(sin(k)*life*1.49,.34*life+.18*sin(k),cos(k)*life*.72+.44*life);
      wh*=vec2(1.28,.84)*(.71+life);
      a*=sin(3.14159*life);
    } else if(kind==1.) {
      float life=fract(.295*t+s);
      p+=vec3(life*life*.49+sin(k+life*5.)*life*.22,life*1.515,cos(k)*.116*life);
      wh*=.32+life;
      a*=sin(3.14159*life)*forge;
      turn+=life;
    } else if(kind==2.||kind==8.) {
      float life=fract(.67*t+s);
      float f=(kind==8.?forge*.59:fireSize);
      p+=vec3(.12*cos(k)+life*.46*sin(k+t),life*1.56+.2,.22*cos(k*6.))*f;
      a*=sin(life*3.14159)*min(1.,f);
      wh*=vec2(.58,1.32);
    } else if(kind==3.) {
      a*=ember*fireSize;
    } else if(kind==4.) {
      a*=ember*forge;
    } else if(kind==5.) {
      a*=ember*workshop;
    } else if(kind==6.) {
      float u=clamp(bank*1.47-.47*s,0.,1.);
      p=mix(p,vec3(-2.05,1.29,.63),u);
      p.y+=sin(3.14159*u)*(.5+s*.92);
      p.z+=cos(k)*.31;
      p.x+=sin(k+u*6.)*.228;
      a*=sin(3.14159*u);
    } else if(kind==7.) {
      float life=fract(t*.121+s);
      p+=vec3(.19*sin(t*.73+k),life*.68,.21*cos(t*.4+k));
      a*=.54+.46*cos(t*1.89+k);
      a*=sin(life*3.14159);
    } else if(kind==9.) {
      // A short shower only during a high Wake.
      float life=fract(t*.84+s);
      p+=vec3(-1.4*life,6.*(1.-life),.37*life);
      a*=smoothstep(.5,.94,wake)*sin(3.14159*life);
      wh*=vec2(.067,1.);
    } else if(kind==10.) {
      float u=clamp(burst*1.29-s*.29,0.,1.);
      p+=project+burstSize*vec3(.9*cos(k)*u,.15+1.38*u,.54*sin(k)*u);
      hue=mix(hue,vec3(.54,.85,1.),frost);
      a*=sin(3.14159*u);
    } else if(kind==11.) {
      hue=lantern;
      a*=.95+.05*ember;
    }
    tex=uv*2.-1.;
    alpha=a;
    vec4 view=modelViewMatrix*vec4(p,1.);
    view.xy+=tex*wh*.5;
    if(kind==9.)view.x+=.13*tex.y*wh.y;
    view.z+=.036;
    gl_Position=projectionMatrix*view;
  }
`;
const fragmentShader = `
  uniform sampler2D grain;
  uniform float time;
  varying vec3 hue;
  varying vec2 tex;
  varying float alpha,kind,turn;
  void main() {
    float a=1.-dot(tex,tex);
    if(a<=0.||alpha<.003)discard;
    if(kind<1.5){
      vec2 q=tex*.37+vec2(turn,turn*.6-time*.16);
      vec4 f=texture2D(grain,q);
      vec4 w=texture2D(grain,q*.5+vec2(.35,-.038*time));
      a=a*a*smoothstep(.19,.73,.58*f.r+.41*w.r+.52*f.g-.271);
    } else if(kind<5.5&&kind>2.5) {
      a=pow(a,4.)+.49*pow(a,19.);
    } else if(kind!=9.)a=pow(a,3.);
    gl_FragColor=vec4(hue,alpha*a);
  }
`;
function makeAir(uniforms, glow) {
  const xyz = [], tex = [], info = [], paint = [], indices = [];
  let seed = 38524;
  const rand = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296);
  function particle(p, kind, color, size, a, s = rand()) {
    const i = xyz.length / 3;
    for (let k = 0; k < 4; k++) {
      xyz.push(...p);
      info.push(s, kind, size, a);
      paint.push(...color);
    }
    tex.push(0, 0, 1, 0, 1, 1, 0, 1);
    indices.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  const orange = [1, .448, .079], gold = [1, .758, .36];
  if (glow) {
    for (let i = 0; i < 21; i++) {
      particle([.4, .35, -.23], 2, gold, .033 + rand() * .044, .99);
      particle([.4, .38, -.23], 6, [.643, .929, 1.], .123, 1);
      particle([0, 0, 0], 10, gold, .171, 1);
    }
    particle([.4, .733, -.23], 3, orange, 2.73, .35);
    particle(lanternAt, 11, [1, 1, 1], .92, .17);
    particle([.4, .503, .032], 3, orange, 1.38, .51);
    particle(at(sites.armoury, .47, .87, .676), 4, orange, 1.53, .38);
    particle(at(sites.armoury, -.962, 1.216, 1.033), 4, orange, .784, .45);
    for (let i = 0; i < 9; i++) particle(at(sites.armoury, .45, .754, .686), 8, gold, .054, .99);
    for (const x of [-.445, .445]) {
      particle(at(sites.workbench, x, 1.05, 1.8), 5, orange, .869, .46);
      particle(at(sites.workbench, x * 1.7, .87, 1.489), 5, orange, 1.134, .229);
    }
    for (const z of [-.64, .5]) particle(at(sites.workbench, -1.27, .91, z), 5, orange, .917, .25);
    for (let i = 0; i < 53; i++) {
      const a = rand() * Math.PI * 2, r = Math.sqrt(rand());
      particle([Math.cos(a) * r * 8, .18 + rand() * .84, Math.sin(a) * r * 6], 7, gold, .053 + rand() * .047, .867);
    }
  } else {
    for (let i = 0; i < 22; i++) {
      particle([.01, -2.38, 7.776], 0, [.78, .859, .921], 1.55 + rand() * .6, .235);
      particle(at(sites.armoury, .78, 3.087, -.367), 1, [.796, .823, .873], .647 + rand() * .55, .182);
    }
    for (let i = 0; i < 310; i++) particle([(rand() - .5) * 17.34, 0, (rand() - .5) * 13.5], 9, [.737, .829, .926], .117 + rand() * .183, .239);
  }
  const geometry = new THREE.BufferGeometry();
  for (const [name, arr, count] of [['position', xyz, 3], ['uv', tex, 2], ['info', info, 4], ['paint', paint, 3]])
    geometry.setAttribute(name, new THREE.Float32BufferAttribute(arr, count));
  geometry.setIndex(indices);
  const material = new THREE.ShaderMaterial({
    uniforms, vertexShader, fragmentShader, transparent: true, depthWrite: false,
    blending: glow ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = glow ? 5 : 4;
  return mesh;
}

export { makeAir };
