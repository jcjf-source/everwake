/** A cold upper face, a red water bounce and a warm lantern. Use the
 * glass's own flash and daylight so the cliffs change with the storm.
 * Position is local to the island, avoiding a sliding texture at sea. */
import * as T from '../vendor/three.module.min.js';
import { SEA } from './reachSky.js';

const vertexShader=`
varying vec3 vPoint, vView, vColour;
varying float vEmber, vHeight;
uniform float uLevel;
#ifdef CLIFF
  uniform vec3 uStone;
#else
  attribute float aGlow;
  attribute vec3 color;
#endif
void main() {
  vec4 p=vec4(position,1.);
  #ifdef USE_INSTANCING
    p=instanceMatrix*p;
  #endif
  vPoint=p.xyz;
  vec4 view=modelViewMatrix*p;
  vView=view.xyz;
  vHeight=(modelMatrix*p).y-uLevel;
  #ifdef CLIFF
    vColour=uStone;
    vEmber=0.;
  #else
    vColour=color;
    vEmber=aGlow;
  #endif
  gl_Position=projectionMatrix*view;
}`;

const fragmentShader=`
varying vec3 vPoint, vView, vColour;
varying float vEmber, vHeight;
uniform float uTime, uFlash, uDay;
float grain(vec2 p) {
  vec3 v=fract(vec3(p.xyx)*vec3(.1031,.11369,.13787));
  v+=dot(v,v.yzx+19.19);
  return fract((v.x+v.y)*v.z);
}
void main() {
  vec3 n=normalize(cross(dFdx(vView),dFdy(vView)));
  float sky=max(0.,dot(n,normalize(vec3(.54,.97,.22))));
  float sunset=max(0.,dot(n,normalize(vec3(-.76,.29,-.45))));
  float rim=pow(clamp(1.-dot(n,normalize(-vView)),0.,1.),3.);
  float dust=grain(floor(vPoint.xz*3.+vPoint.y*.93));
  vec3 base=vColour;
  #ifdef CLIFF
    float seam=vPoint.y*.68+vPoint.x*.12+vPoint.z*.06;
    float vein=sin(seam+sin(seam*.4)+sin(vPoint.z*.12+vPoint.x*.158));
    base*=.83+.24*dust+.09*vein+.11*smoothstep(.8,1.,vein);
  #else
    base*=.86+.23*dust;
  #endif
  vec3 cold=vec3(.63,.8,1.)*(.7+.55*uDay+.52*uFlash);
  vec3 red=mix(vec3(1.,.33,.19),vec3(1.,.85,.6),uDay);
  vec3 paint=base*(vec3(.46,.37,.48)+sky*cold+sunset*red*.99+uDay*.16);
  paint+=.14*rim*red+.05*vec3(.87,.31,.26)*(.7-n.y);
  #ifdef CLIFF
    float lip=2.3+2.6*sin(uTime*1.67+vPoint.x*.09+vPoint.z*.14);
    float salt=1.-smoothstep(.5,3.8,abs(vHeight-lip+dust*2.));
    paint+=salt*(.17+.19*dust)*vec3(1.,.64,.6);
    paint*=.72+.28*smoothstep(-2.,25.,vHeight);
  #else
    paint=mix(paint,vColour*(1.1+.07*sin(uTime*2.+vPoint.x*13.)),vEmber);
  #endif
  float haze=smoothstep(280.,1320.,length(vView));
  vec3 fog=mix(vec3(.245,.131,.17),vec3(.87,.70,.64),uDay);
  gl_FragColor=vec4(mix(paint,fog,haze*.83),1.);
}`;

export function coastLight(sky,rock) {
  return new T.ShaderMaterial({
    defines:rock?{CLIFF:1}:{},vertexShader,fragmentShader,side:T.DoubleSide,
    uniforms:{uLevel:{value:SEA},uTime:sky.clock,uFlash:sky.flash,uDay:sky.cleared,uStone:{value:new T.Color(rock)}},
  });
}
