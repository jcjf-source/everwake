/** A low camera on the water. Metres in the horizontal plane, +z towards us. */
import { dropCanvas } from './freeCanvas.js';
import * as T from '../vendor/three.module.min.js';
import { waveTile, foamTile, seaWaves } from './seaDetail.js';
import { eclipseSky, stormGrain } from './reachSky.js';
import { createRng } from '../core/rng.js';

export const HORIZON = .264;
const height = 11;
// Horizon, zenith, copper light and backlit wave crests. Keep enough warm
// light on the hull to read the pennant and fittings in the black water.
const light=[
  [[.56,.26,.26],[.107,.082,.146],[1,.58,.32],[.39,.054,.092]],
  [[.54,.28,.21],[.135,.091,.11],[1,.61,.29],[.38,.107,.066]],
  [[.54,.45,.56],[.087,.119,.20],[1,.69,.53],[.068,.225,.332]],
  [[.68,.22,.17],[.16,.068,.105],[1,.47,.23],[.54,.075,.03]],
  [[.43,.31,.30],[.057,.111,.16],[1,.58,.32],[.067,.277,.232]],
  [[.37,.25,.46],[.063,.049,.153],[1,.57,.39],[.155,.094,.279]],
  [[.47,.16,.235],[.058,.032,.112],[1,.42,.25],[.47,.008,.064]],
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
uniform sampler2D waves, foamLace;
varying vec2 uvSea;
const float horizon = ${HORIZON};
const float eye = ${height.toFixed(1)};
// Sun on the port side, cold sheet lightning to starboard. The same
// directions give two distinct paths of reflected light on the swell.
uniform float flash, released;
vec3 sunward(){ return normalize(vec3(-.303*aspect,.119,-1.)); }
vec3 lee(){ return normalize(vec3(.255*aspect,.091,-1.)); }
vec3 mist(float x) {
  float warm = exp(-3.1*abs(x+.303)*aspect);
  float cold = exp(-3.8*abs(x-.255)*aspect);
  vec3 c = haze*.63 + vec3(.409,.063,.027)*warm + vec3(.265,.36,.54)*cold*(1.+.52*flash);
  c = mix(c,vec3(.54,.53,.54)+vec3(.55,.3,.08)*warm+vec3(.05,.24,.34)*cold,released);
  return mix(c,vec3(.22,.216,.312)+vec3(.19,.27,.48)*cold,storm*.62);
}
`;

const sky = common + `
uniform sampler2D grain;
#define clock time
${eclipseSky}
void main(){
  vec2 p = vec2((uvSea.x-.5)*aspect, horizon-uvSea.y);
  vec3 sun = sunward();
  vec3 r = normalize(vec3(p,-1.));
  float warm = exp(-3.1*length(r-sun));
  float cold = exp(-3.8*length(r-lee()));
  vec3 c = sky(r,sun,warm,cold,released);
  vec3 bank = mix(upperSky,haze*.68,smoothstep(.26,.9,cold));
  c = mix(c,bank,.11+storm*.29);
  c += vec3(.29,.36,.54)*flash*cold*cold;
  gl_FragColor = vec4(mix(mist(uvSea.x-.5),c,smoothstep(0.,.044,p.y)),1.);
}`;

const water = common + `
// Contact in metres, then depth of the creature below the surface.
uniform vec4 beast;
uniform vec4 surge;
varying vec3 point;
varying vec2 slope;
varying float peak;
`;
const vertex = water + `
void main(){
  float f = .006 + 1.19*mix(uv.y*uv.y,uv.y,.28);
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
  // Displace the same mesh as the surrounding swell. A falling trough
  // turns into an expanding ring, with a curling lip behind it.
  if(beast.z>0.) {
    vec2 offset=p-beast.xy;
    float r=length(offset)/beast.z;
    vec2 d=offset/max(.01,length(offset));
    float front=r-(.29+surge.y*1.52);
    float face=exp(-16.*front*front);
    float k=front*9.;
    float wave=surge.x*face*1.86;
    float pool=beast.w*exp(-3.5*r*r);
    y+=wave*cos(k)-pool*3.2;
    slope+=d*(wave*(-9.*sin(k)-32.*front*cos(k))+22.4*pool*r)/beast.z;
    peak+=.45*wave*max(0.,cos(k));
  }
  point = vec3(p.x,y,p.y);
  uvSea = vec2(uv.x,horizon + (eye-y)/depth);
  gl_Position = vec4(uv.x*2.-1.,1.-uvSea.y*2.,1.-16./depth,1.);
}`;
const fragment = water + seaWaves + `
uniform vec4 towers[3];
uniform vec3 throat;
void main(){
  vec2 p = point.xz+vec2(travel,0.);
  // Wind waves from two boat lengths down to ripples, all travelling down the wind towards us.
  vec4 wa = seaWaves(waves,p,.29,47.,3.6,.150,time);
  vec4 wb = seaWaves(waves,p,-.55,13.,2.0,.145,time);
  vec4 wc = seaWavesNear(waves,p,.83,3.7,1.1,.120,time,-point.z,64.);
  vec4 lace = texture2D(foamLace,(p+.8*wa.xy-vec2(.3,.8)*time)/6.1);
  if(point.z>-52.) {
    vec4 threads = texture2D(foamLace,(p.yx+.5*wb.yx-vec2(.6,.2)*time)/1.9);
    vec2 torn = mix(threads.rg,lace.rg*(.45+1.1*threads.rg),.55+.3*smoothstep(12.,60.,-point.z));
    lace.rg = mix(torn,lace.rg,smoothstep(30.,52.,-point.z));
  }
  // Heights and broad patches, as 0 … 1, for what is stirred by them below.
  vec4 a = vec4(.5,.5,.5+.42*wa.z,.5+.42*wb.z);
  vec4 b = vec4(.5,.5,lace.b,.5+.42*wc.z);
  vec4 c = vec4(.5,.5,lace.g,lace.r);
  float gusts = strength*(.70+.45*lace.b);
  vec2 chop = (wa.xy+wb.xy+wc.xy)*gusts;
  float variance = .0040+(wa.w+wb.w+wc.w)*gusts*gusts;
  vec3 N = normalize(vec3(-slope.x-chop.x,1.,-slope.y-chop.y));
  vec3 V = normalize(vec3(0.,eye,0.)-point);
  vec3 L = sunward();
  vec3 K = lee();
  float facing = clamp(dot(N,V),0.,1.);
  float fresnel = min(1.,1.1*seaFresnel(facing,sqrt(variance))+.012);
  float sun = seaGlint(N,normalize(V+L),variance+.0022);
  float bolt = seaGlint(N,normalize(V+K),variance+.0022);
  vec3 ray = reflect(-V,N);
  ray.y = abs(ray.y)+.01;
  float light = max(0.,dot(ray,L));
  vec3 vapour = mist(uvSea.x-.5);
  vec3 sky = mix(vapour,upperSky*(1.-.47*storm),smoothstep(.0,.55,abs(ray.y)));
  vec3 silver = vec3(.41,.62,1.)*(.75+storm*.34+flash);
  sky += keyLight*vec3(.89,.48,.39)*pow(light,16.)*(.68-storm*.45);
  sky += silver*pow(max(0.,dot(ray,K)),20.)*.58;
  float crest = smoothstep(-1.17,2.1,point.y+1.4*(a.b-.5));
  vec3 sea = mix(vec3(.023,.012,.043),crestColour,crest*crest);
  // The red shallows lighten to pewter over the drowned shelf.
  sea += vec3(.087,.047,.046)*shallows*(.32+.68*a.b)*(.75+.25*crest);
  sea += vec3(.13,.046,.079)*max(.0,N.z);
  sea = mix(sea,vec3(.048,.196,.24)*crest,released*.69);
  sea *= 1.-storm*.31;
  // A long shape crosses under the specular layer as the deep wakes.
  vec2 body = vec2(uvSea.x-.5-.34*sin(time*.33), uvSea.y-.63+.052*sin(p.x*.48-time));
  sea *= 1.-shadow*.92*(1.-smoothstep(.66,1.,length(body*vec2(2.1,10.))));
  // Lit in linear light. The slopes turned to the sun or the storm take in more of it.
  float lit=dot(N.xz,normalize(L.xz)), chill=dot(N.xz,normalize(K.xz));
  sea *= sea*.82;
  sea *= max(.15,1.+1.2*lit+.6*chill);
  float thin = clamp(.42+.24*point.y+.2*wb.z,0.,1.4);
  sea += (crestColour*crestColour*.9+vec3(.010,.004,.004))*thin*thin*smoothstep(-.1,.45,peak)*(.4+.6*exp(-3.1*abs(uvSea.x-.197)*aspect));
  vec3 colour = mix(sea,sky*sky,fresnel);
  float edgeOn = .25+pow(1.-facing,3.);
  vec3 warmLight = mix(keyLight*keyLight,vec3(1.35,.70,.18),released);
  colour += warmLight*sun*.021*edgeOn*(1.-storm*.65);
  colour += silver*silver*bolt*.021*edgeOn;
  // Crests that break: a sheet of fresh foam, then lace on the wave's back.
  float breaking = peak+.10*wa.z+.07*wb.z+.12*(lace.b-.5);
  float foam = max(.86*smoothstep(.36,.80,breaking),.56*smoothstep(.10,.55,breaking+.22*(lace.b-.5))*(.25+.75*lace.b))*min(1.,strength*1.2);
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
  if(beast.z>0.) {
    vec2 offset=(point.xz-beast.xy)/beast.z;
    float r=length(offset);
    float torn=r+(a.b-.5)*.19+(b.a-.5)*.113;
    float angle=atan(offset.y,offset.x+.00001);
    float whirl=sin(torn*17.+3.*angle-time*2.5);
    float curl=smoothstep(.37,.98,whirl+.52*(c.a-.5));
    float eddy=(1.-smoothstep(.35,1.18,torn))*beast.w;
    vec3 deep=mix(vec3(.013,.27,.35),vec3(.89,.074,.026),surge.z);
    colour=mix(colour,vec3(.015,.01,.058)+deep*(.17+.62*curl)*r,eddy*.85);
    float bank=abs(torn-(.29+surge.y*1.52));
    float sheet=surge.x*(1.-smoothstep(.015,.23,bank));
    float froth=(sheet+.61*eddy*curl*r)*smoothstep(.17,.85,a.b*.46+b.b*.51+c.b*.37);
    foam=max(foam,froth);
  }
  float cover = clamp(foam,0.,1.);
  vec3 white = vec3(.22,.20,.27)+warmLight*.55*clamp(.42+1.4*lit,0.,1.)*exp(-1.6*abs(uvSea.x-.197)*aspect)
    +vec3(.15,.22,.36)*clamp(.42+1.4*chill,0.,1.)*(.6+.6*flash);
  white *= (.75+.5*lace.g)*(1.-storm*.2);
  colour = mix(colour,colour*.7+white*.10,.45*smoothstep(.3,1.,cover));
  colour = mix(colour,white,.92*seaFoam(lace,cover));
  colour = min(colour,.55)+.45*(1.-exp(-max(colour-.55,0.)/.45));
  colour = sqrt(max(colour,0.));
  colour = mix(colour,vapour,1.-exp(-.0038*max(0.,-point.z-12.)));
  // Wind separates the pillars' long reflections into broken strokes.
  // Warp towards their leaning crowns as the reflected ray looks up.
  if(uvSea.y < .68) {
    float distortion = slope.x+chop.x+.5*(b.b-.5);
    for(int i=0;i<3;i++) {
      vec4 tower = towers[i];
      float dz = max(0.,uvSea.y-tower.y);
      float dx = (uvSea.x-tower.x)*aspect - dz*tower.w;
      dx += (.027+dz*1.3)*distortion;
      float silhouette = (1.-smoothstep(.67,1.3,abs(dx)/tower.z)) *
        (1.-smoothstep(.0,.27,dz)) * smoothstep(-.003,.003,uvSea.y-tower.y);
      colour = mix(colour,vec3(.048,.026,.061),.72*silhouette);
    }
    vec2 d=(uvSea-vec2(.763,throat.y))*vec2(aspect,3.);
    d.x+=distortion*.062;
    d.y+=(a.b-.5)*.032;
    colour += vec3(.53,.016,.07)*max(0.,1.-length(d)/throat.x)*throat.z*(1.-released);
  }
  gl_FragColor = vec4(colour,1.);
}`;

export function createSea(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false });
  if (!gl) return null; // The illustrated layer also has a Canvas 2D sea.
  const renderer = new T.WebGLRenderer({ canvas, context: gl });
  const scene = new T.Scene();
  const camera = new T.Camera();
  const waves = waveTile(1), foamLace = foamTile(1);
  const grain = stormGrain(createRng(802).next);
  const uniforms = { grain: { value: grain }, waves: { value: waves }, foamLace: { value: foamLace }, keel: { value: new T.Vector4() } };
  uniforms.towers = { value: Array.from({length:3},()=>new T.Vector4(0,0,.001,0)) };
  uniforms.throat = { value: new T.Vector3(.01,0,0) };
  uniforms.beast = { value: new T.Vector4(0,0,0,0) };
  uniforms.surge = { value: new T.Vector4() };
  const colours=['haze','upperSky','keyLight','crestColour'];
  for (const name of colours) uniforms[name]={value:new T.Vector3()};
  for (const name of ['aspect','time','storm','strength','shadow','travel','shallows','flash','released']) uniforms[name] = { value: 0 };
  function add(mesh, vert, frag, depth) {
    const material = new T.ShaderMaterial({ uniforms, vertexShader: vert, fragmentShader: frag,
      depthTest: depth, depthWrite: depth, side: T.DoubleSide });
    const surface = new T.Mesh(mesh, material);
    surface.frustumCulled = false;
    surface.renderOrder = Number(depth);
    scene.add(surface);
  }
  add(new T.PlaneGeometry(2,2), common + 'void main(){uvSea=vec2(uv.x,(1.-uv.y)*(horizon+.024));gl_Position=vec4(position.x,1.-uvSea.y*2.,0.,1.);}', sky, false);
  add(new T.PlaneGeometry(1,1,256,160), vertex, fragment, true);
  return {
    draw(width, h, time, storm, strength, shadow, scale, travel, keel, region=0,shallows=0,flash=0,released=false,layout,contact) {
      const ratio = Math.min(scale, Math.sqrt(1350000 / (width*h)));
      const x = Math.ceil(width*ratio), y = Math.ceil(h*ratio);
      if (canvas.width !== x || canvas.height !== y) renderer.setSize(x,y,false);
      if (layout) {
        layout.towers.forEach(({x,base,r,lean},i)=>uniforms.towers.value[i].set(x/width,base/h,r/h,lean));
        uniforms.throat.value.set(.31*layout.span/h, layout.lip/h, .64+layout.approach);
      }
      uniforms.time.value = time;
      if(contact) {
        const {x,v,span,depth,crest,progress,phase}=contact;
        const d=height/(v-HORIZON);
        uniforms.beast.value.set((x-width*.5)*d/h,-d,span*.5*d/h,depth);
        uniforms.surge.value.set(crest,progress,Number(phase>=2),0);
      } else uniforms.beast.value.set(0,0,0,0);
      uniforms.travel.value = travel;
      uniforms.keel.value.set(...keel);
      colours.forEach((key,i)=>uniforms[key].value.set(...light[region][i]));
      uniforms.aspect.value = width/h;
      uniforms.storm.value = storm;
      uniforms.strength.value = strength;
      uniforms.flash.value = flash;
      uniforms.released.value = Number(released);
      uniforms.shadow.value = shadow;
      uniforms.shallows.value = shallows;
      renderer.render(scene,camera);
    },
    dispose() {
      grain.dispose();
      waves.dispose();
      foamLace.dispose();
      for (const obj of scene.children) { obj.geometry.dispose(); obj.material.dispose(); }
      renderer.dispose();
      dropCanvas(canvas); // (each time the ship's screen opens it has a canvas of its own)
    },
  };
}
