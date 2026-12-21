/** A low camera on the water. Metres in the horizontal plane, +z towards us. */
import * as T from '../vendor/three.module.min.js';
import { windTexture } from './reachWater.js';

export const HORIZON = .235;
const height = 11;
// Horizon, upper sky, key light and crest colour. Keep the original
// Shattered Coast sunset. Each other coast has its own reflected light.
const light=[
  [[.93,.76,.56],[.18,.39,.51],[1,.66,.29],[.02,.41,.44]],
  [[.98,.75,.47],[.27,.46,.4],[1,.82,.6],[.12,.39,.31]],
  [[.69,.89,1],[.23,.4,.62],[.78,.97,1],[.06,.46,.59]],
  [[.99,.47,.26],[.31,.14,.21],[1,.43,.15],[.19,.27,.34]],
  [[.62,.91,.71],[.17,.34,.37],[.81,.94,.53],[.014,.46,.3]],
  [[.56,.43,.71],[.034,.055,.16],[.84,.81,1],[.14,.2,.42]],
  [[.38,.55,.64],[.014,.032,.094],[.56,.75,.99],[.03,.23,.35]],
];
/** A coast's light, for what is drawn on its water: horizon, upper sky, sun and crest. */
export const coastLight=region=>light[region];
const swell = [
  // angle off downwind, wavelength, amplitude, initial phase
  [.48, 32, .74, 0], [-.67, 21, .44, 1], [.12, 15, .31, 4],
  [1.15, 11, .17, 2], [-.39, 7, .13, 3], [.74, 4.5, .085, 5],
].map(([a, length, size, phase]) => {
  const k = Math.PI * 2 / length;
  return { x: Math.sin(a)*k, z: Math.cos(a)*k, speed: Math.sqrt(9.81*k), size, phase };
});

// Sample the same waves for the keel and the mesh. Filter short chop over the hull.
export function buoyancy(u, v, aspect, t, strength, travel) {
  const depth = height / (v - HORIZON);
  const x = (u - .5) * aspect * depth + travel;
  let lift = 0, roll = 0;
  for (const w of swell.slice(0, 4)) {
    const a = w.x*x - w.z*depth - w.speed*t + w.phase;
    lift += Math.sin(a)*w.size;
    roll -= Math.cos(a)*w.size*w.x;
  }
  return { dy: -lift*strength/depth, roll: roll*strength*.55 };
}

const common = `
uniform float time, storm, aspect, strength, shadow, travel, shallows;
uniform vec3 haze, upperSky, keyLight, crestColour;
uniform vec4 keel;
uniform sampler2D wind;
varying vec2 uvSea;
const float horizon = ${HORIZON};
const float eye = ${height.toFixed(1)};
vec3 mist() { return mix(haze,vec3(.45,.59,.66),storm); }
`;

const sky = common + `
void main(){
  vec2 p = vec2((uvSea.x-.5)*aspect, uvSea.y-horizon);
  vec2 q = vec2(p.x, .38) / (.05+abs(p.y))*.044;
  q.x += time*.004;
  float n = texture2D(wind,q*.27).b*.62 + texture2D(wind,q*.61).b*.28
          + texture2D(wind,q*1.1).b*.10;
  vec3 zenith = mix(upperSky,vec3(.042,.087,.14),storm);
  vec3 c = mix(mist(),zenith,smoothstep(0.,horizon,-p.y));
  c = mix(c,zenith*.78,smoothstep(.31,.69,n)*smoothstep(.0,.1,-p.y)*.82);
  float d = length(p-vec2(-.24*aspect,-.065));
  c += keyLight*(exp(-8.*d)*.88 + (1.-smoothstep(.027,.031,d))*.85)*(1.-storm*.94);
  gl_FragColor = vec4(c,1.);
}`;

const water = common + `
varying vec3 point;
varying vec2 slope;
varying float peak;
`;
const vertex = water + `
void main(){
  float f = .006 + 1.19*uv.y;
  float depth = eye/f;
  vec2 p = vec2((uv.x-.5)*aspect*depth,-depth);
  float y = 0.;
  slope = vec2(0.);
  peak = 0.;
  ${swell.map(w => `{
    vec2 k = vec2(${w.x},${w.z});
  float phase = dot(k,p+vec2(travel,0.))-time*${w.speed}+${w.phase.toFixed(1)};
    float h = sin(phase)*${w.size}*strength;
    y += h;
    peak += h*length(k);
    slope += cos(phase)*${w.size}*strength*k;
  }`).join('\n')}
  point = vec3(p.x,y,p.y);
  uvSea = vec2(uv.x,horizon + (eye-y)/depth);
  gl_Position = vec4(uv.x*2.-1.,1.-uvSea.y*2.,1.-16./depth,1.);
}`;
const fragment = water + `
void main(){
  vec2 p = point.xz+vec2(travel,0.);
  vec4 a = texture2D(wind,(p-vec2(.7,2.1)*time)/48.);
  vec4 b = texture2D(wind,(p.yx-vec2(1.1,-.27)*time)/17.);
  vec4 c = texture2D(wind,(p-vec2(-.35,.85)*time)/8.);
  vec2 chop = (a.rg-.5)*.46+(b.gr-.5)*.29+(c.rg-.5)*.19;
  vec3 N = normalize(vec3(-slope.x,1.,-slope.y)+vec3(chop.x,0.,chop.y));
  vec3 V = normalize(vec3(0.,eye,0.)-point);
  vec3 L = normalize(vec3(-.24*aspect,.065,-1.));
  float facing = clamp(dot(N,V),0.,1.);
  float fresnel = .045+.955*pow(1.-facing,4.);
  float sun = max(0.,dot(N,normalize(V+L)));
  vec3 ray = reflect(-V,N);
  float light = max(0.,dot(ray,L));
  vec3 sky = mix(mist(),max(upperSky-.04,vec3(.01))*(1.-.58*storm),smoothstep(.0,.55,abs(ray.y)));
  sky += keyLight*vec3(.88,.74,.76)*pow(light,13.)*(1.-storm);
  float crest = smoothstep(-1.3,2.4,point.y+1.6*(a.b-.5));
  vec3 sea = mix(vec3(.012,.065,.12),crestColour,crest*crest);
  // Light scattered back by the shelf vanishes beyond the drop-off.
  // Use the wind texture already sampled here to break it into shoals.
  sea += vec3(.006,.115,.084)*shallows*(.32+.68*a.b)*(.75+.25*crest);
  sea += vec3(.03,.12,.105)*max(.0,N.z);
  sea *= 1.-storm*.31;
  // A long shape crosses under the specular layer as the deep wakes.
  vec2 body = vec2(uvSea.x-.5-.34*sin(time*.33), uvSea.y-.63+.052*sin(p.x*.48-time));
  sea *= 1.-shadow*.92*(1.-smoothstep(.66,1.,length(body*vec2(2.1,10.))));
  vec3 colour = mix(sea,sky,.09+.78*fresnel);
  colour += mix(keyLight,vec3(.53,.78,1.),storm)*
    (.36*pow(sun,32.)+.92*pow(sun,178.)+2.*pow(sun,820.))*(1.-storm*.84);
  float froth = peak+.29*(a.b-.5)+.15*(b.a-.5)+.17*(c.b-.5);
  float foam = smoothstep(.32,.55,froth)*smoothstep(.29,.72,b.b+.25*c.a);
  // Bow wave opens into two diverging arms. The churn between them
  // decays more slowly and breaks up under the wind.
  vec2 aft = (keel.xy-uvSea)*vec2(aspect,1.)/keel.z;
  aft.x = aft.x*sign(keel.w)+.41;
  float dist = abs(aft.y+.048*(a.b-.5)+.084*(b.b-.5));
  float spread = max(.008,aft.x*.23);
  float arm = 1.-smoothstep(.0,.052+.049*spread,abs(spread-dist));
  float churn = (1.-smoothstep(.01,.18+spread*.37,dist))*smoothstep(.33,.92,a.b+c.a*.39);
  float trail = smoothstep(-.02,.15,aft.x)*(1.-smoothstep(.25,2.2,aft.x));
  foam = max(foam,trail*abs(keel.w)*(.57*arm+.79*churn));
  colour = mix(colour,vec3(.82,.94,.92)-storm*.18,foam);
  colour = mix(colour,mist(),1.-exp(-.0058*max(0.,-point.z-12.)));
  gl_FragColor = vec4(colour,1.);
}`;

export function createSea(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false });
  if (!gl) return null; // The illustrated layer also has a Canvas 2D sea.
  const renderer = new T.WebGLRenderer({ canvas, context: gl });
  const scene = new T.Scene();
  const camera = new T.Camera();
  const wind = windTexture();
  const uniforms = { wind: { value: wind }, keel: { value: new T.Vector4() } };
  const colours=['haze','upperSky','keyLight','crestColour'];
  for (const name of colours) uniforms[name]={value:new T.Vector3()};
  for (const name of ['aspect','time','storm','strength','shadow','travel','shallows']) uniforms[name] = { value: 0 };
  function add(mesh, vert, frag, depth) {
    const material = new T.ShaderMaterial({ uniforms, vertexShader: vert, fragmentShader: frag,
      depthTest: depth, depthWrite: depth, side: T.DoubleSide });
    const surface = new T.Mesh(mesh, material);
    surface.frustumCulled = false;
    surface.renderOrder = Number(depth);
    scene.add(surface);
  }
  add(new T.PlaneGeometry(2,2), common + 'void main(){uvSea=vec2(uv.x,1.-uv.y);gl_Position=vec4(position,1.);}', sky, false);
  add(new T.PlaneGeometry(1,1,256,160), vertex, fragment, true);
  return {
    draw(width, h, time, storm, strength, shadow, scale, travel, keel, region=0,shallows=0) {
      const ratio = Math.min(scale, Math.sqrt(1350000 / (width*h)));
      const x = Math.ceil(width*ratio), y = Math.ceil(h*ratio);
      if (canvas.width !== x || canvas.height !== y) renderer.setSize(x,y,false);
      uniforms.time.value = time;
      uniforms.travel.value = travel;
      uniforms.keel.value.set(...keel);
      colours.forEach((key,i)=>uniforms[key].value.set(...light[region][i]));
      uniforms.aspect.value = width/h;
      uniforms.storm.value = storm;
      uniforms.strength.value = strength;
      uniforms.shadow.value = shadow;
      uniforms.shallows.value = shallows;
      renderer.render(scene,camera);
    },
    dispose() {
      wind.dispose();
      for (const obj of scene.children) { obj.geometry.dispose(); obj.material.dispose(); }
      renderer.dispose();
    },
  };
}
