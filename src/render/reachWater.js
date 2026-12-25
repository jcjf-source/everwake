import * as THREE from '../vendor/three.module.min.js';
import { windWaves } from './windSwell.js';
import { keelWash } from './keelWash.js';
import { localUniforms, localSurface, localLift, localFoam } from './livingWater.js';
import { createRng } from '../core/rng.js';
import { waveTile, foamTile, seaWaves } from './seaDetail.js';
import { ANCHORS, LIGHTHOUSE, MAELSTROM, SEA, STRIKES, horizon } from './reachSky.js';

// Keep the mesh fixed in world space. A logarithmic fan uses most of its
// vertices on the nearby swell, with increasingly wide rings towards the
// horizon. The camera only travels a few metres from the centre of the fan.
const GRID = [[176, 128], [288, 208], [448, 304]];
const SPAN = Math.PI;
const OUTER = 14000;

function surfaceGrid(tier, onPassage) {
  const inner = onPassage ? 3 : 80;
  const [across, along] = GRID[tier];
  const geometry = new THREE.PlaneGeometry(1, 1, across, along);
  const p = geometry.attributes.position;
  for (let i = 0; i < p.count; ++i) {
    const angle = SPAN * p.getX(i);
    const distance = inner * Math.pow(OUTER / inner, p.getY(i) + .5);
    p.setXYZ(i, Math.sin(angle) * distance, 0, -Math.cos(angle) * distance);
  }
  geometry.deleteAttribute('normal');
  geometry.deleteAttribute('uv');
  return geometry;
}

// A seamless field of wind waves. Integer frequencies wrap at both edges
// of the tile. Pack the two slopes, elevation and curvature together so the
// smaller ripples can be filtered out where they become sub-pixel.
export function windTexture() {
  const n = 256;
  const random = createRng(5029).next;
  const sine = Float32Array.from({ length: n }, (_, i) => Math.sin(i * Math.PI * 2 / n));
  const field = new Float32Array(n * n);
  for (let wave = 0; wave < 96; ++wave) {
    const frequency = 4 + random() ** 2 * 38;
    const angle = (random() - .5) * 2.1;
    const dx = Math.round(frequency * Math.sin(angle));
    const dy = Math.round(frequency * Math.cos(angle));
    const amplitude = 1 / frequency;
    const phase = Math.floor(random() * n);
    for (let y = 0; y < n; ++y) {
      const row = y * n;
      let t = phase + dy * y;
      for (let x = 0; x < n; ++x, t += dx) {
        field[row + x] += amplitude * sine[t & (n - 1)];
      }
    }
  }
  const data = new Uint8ClampedArray(n * n * 4);
  const h = (x, y) => field[(y & (n - 1)) * n + (x & (n - 1))];
  for (let y = 0; y < n; ++y) {
    for (let x = 0; x < n; ++x) {
      const l = h(x - 1, y), r = h(x + 1, y);
      const u = h(x, y - 1), d = h(x, y + 1);
      const high = h(x, y);
      const i = 4 * (y * n + x);
      data[i] = 128 + 205 * (r - l);
      data[i + 1] = 128 + 155 * (d - u);
      data[i + 2] = 128 + 57 * high;
      data[i + 3] = 128 + 415 * (4 * high - l - r - u - d);
    }
  }
  const map = new THREE.DataTexture(new Uint8Array(data.buffer), n, n, THREE.RGBAFormat);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

// Elliptical coastlines in metres, shared with the airborne spray.
export const BREAKERS = [
  ...ANCHORS.map(({ x, z, radius }) => new THREE.Vector4(x, z, radius, radius)),
  new THREE.Vector4(...LIGHTHOUSE, 52, 36),
];

/** The nearest islands on a passage take the same surf: where, how far out their rocks stand each way,
 * and then the island's own heading and how far it has risen out of the haze (passageLand.js). */
export const SURF_ISLES = 2;
export const surfIsles = () => ({
  isles: { value: Array.from({ length: SURF_ISLES }, () => new THREE.Vector4(0, 0, 1, 1)) },
  isleTurn: { value: Array.from({ length: SURF_ISLES }, () => new THREE.Vector3(1, 0, 0)) },
});

// Evaluate the incoming wave at the rock now, or at the instant a droplet
// was thrown up. This makes the crest and the spray part of the same impact.
export const breakerPhase = `
float breakerPhase(vec2 local, float index, float time) {
  return time*1.37 + index*2.38 - dot(local,vec2(.61,1.48));
}
`;

const common = `
uniform float clock;
#ifdef ON_PASSAGE
  uniform vec2 waveOrigin;
  ${localSurface}
#endif
uniform float level;
uniform float released, redSea;
uniform vec2 maelstrom;
uniform sampler2D grain;

varying vec3 surface;
varying vec2 slope;
varying vec2 flow;
varying vec3 swell;
varying vec3 eye;
varying vec2 coast;
#ifdef ON_PASSAGE
  varying float collar;
#endif

mat2 rotate2(float a) {
  float c = cos(a), s = sin(a);
  return mat2(c,s,-s,c);
}
`;

const vertexShader = common + breakerPhase + `
uniform vec4 breakers[${BREAKERS.length}];
#ifdef ON_PASSAGE
  uniform vec4 isles[${SURF_ISLES}];
  uniform vec3 isleTurn[${SURF_ISLES}];
#endif

// Gerstner waves. Longer waves travel faster. Horizontal compression
// sharpens the crests and tells the fragment shader where to break them.
void wave(vec2 p, vec2 direction, float wavelength, float amplitude, float phase,
          inout vec3 displacement, inout vec2 gradient, inout float pressure) {
  float k = 6.2831853 / wavelength;
  float a = dot(p, direction) * k - sqrt(9.81*k) * clock + phase;
  float crest = amplitude * sin(a);
  vec2 shift = direction * (amplitude * cos(a));
  displacement.xz += shift * .79;
  displacement.y += crest;
  gradient += shift * k;
  pressure += crest * k;
}

void main() {
  vec2 p = (modelMatrix * vec4(position, 1.)).xz;
  float distanceOut = length(p);
  vec2 q = (p - maelstrom) / vec2(650., 978.);
  q.x -= .085*q.y;
  float radius = max(.001, length(q));
  float pull = (1.-smoothstep(.49, 1.35, radius))*(1.-released);

  vec2 swellAt=p;
  #ifdef ON_PASSAGE
    swellAt+=waveOrigin;
  #endif
  vec3 offset = vec3(0.);
  vec2 gradient = vec2(0.);
  float pressure = 0.;
  // Slightly different groups of waves arrive at each part of the coast.
  vec2 warp = vec2(sin(dot(swellAt, vec2(.0071,.0027)) - clock*.17),
                   cos(dot(swellAt, vec2(.005,.009)) + clock*.13));
  vec2 at = swellAt + warp * 27.;
  float group = textureLod(grain, (swellAt-vec2(3.,11.)*clock)/65536., 0.).r;
  float gust = textureLod(grain, (swellAt-vec2(-6.,7.)*clock)/34400., 0.).r;
  vec2 crossSea = swellAt - 19.*warp.yx;
  ${windWaves}

  // A rotating current draws the outer swell into long spiral ridges.
  // The inner wall drops below the near lip and hides the bottoms of the chains.
  float turn = 1.92*log(max(.19,radius)) + clock*.185;
  vec2 spiral = rotate2(turn) * q;
  vec2 current = spiral / radius;
  float eddy = textureLod(grain, (spiral*5.8 + .5)/256., 0.).r - .5;
  float draw = textureLod(grain, (current*1.67 + clock*.045)/256., 0.).r - .5;
  float d = radius + pull * (.125*eddy + .135*draw + .016*sin(spiral.x*16.+spiral.y*9.));
  float spiralAngle = atan(spiral.y, spiral.x);
  float phase = 21.*d + 3.*spiralAngle + 2.85*eddy + clock*.31;
  float curl = sin(phase);
  float lip = smoothstep(.31,.7,d) * (1.-smoothstep(.69,1.13,d));
  float sink = 68.*(1.-smoothstep(.18,.55,d)) + 224.*(1.-smoothstep(.05,.33,d));
  float amplitude = (8.+4.*eddy)*pull;
  float vortex = ((6.+9.*draw)*lip + amplitude*curl - sink)*(1.-released);
  // Smooth the long spiral ridges analytically. Preserve the small facets
  // with the triangle normal on the breaking face.
  vec2 radial = q/radius;
  vec2 tangent = vec2(-radial.y,radial.x);
  float invRadius = 1./max(.3,radius);
  vec2 ridge = cos(phase)*amplitude
             * ((21.+5.76*invRadius)*radial + 3.*invRadius*tangent);
  gradient *= (1.-.86*pull);
  gradient += (ridge*.62 + (1.-smoothstep(.34,.58,d))*185.*radial) * (1.-released) / vec2(650.,978.);

  // Incoming waves steepen and rebound where they meet stone.
  coast = vec2(1000.,0.);
  float scale = 0.;
  for (int i=0; i<${BREAKERS.length}; ++i) {
    vec2 local = (p-breakers[i].xy)/breakers[i].zw;
    float dist = length(local);
    if (dist < coast.x) {
      coast = vec2(dist, breakerPhase(local,float(i),clock));
      scale = breakers[i].w;
    }
  }
  #ifdef ON_PASSAGE
    collar = 0.;
    for (int i=0; i<${SURF_ISLES}; ++i) {
      if (isleTurn[i].z <= 0.) continue;
      vec2 way = p-isles[i].xy;
      vec2 local = vec2(isleTurn[i].x*way.x-isleTurn[i].y*way.y, isleTurn[i].y*way.x+isleTurn[i].x*way.y)/isles[i].zw;
      // An island is wide for its surf: the same band of broken water, in fewer of its lengths.
      float dist = 1.+(length(local)-1.)*2.1 + 2.*(1.-isleTurn[i].z);
      if (dist < coast.x) {
        coast = vec2(dist, breakerPhase(local,float(i)+3.4,clock));
        scale = isles[i].w*.55;
        // White water at the foot of the rocks, wider as each sea comes in.
        collar = isleTurn[i].z*(1.-smoothstep(1.02,1.62+.34*cos(coast.y),dist));
      }
    }
  #endif
  float shelf = 1.-smoothstep(1.04,2.62,coast.x);
  float rebound = shelf * (.2+.8*cos((coast.x-1.)*9.-coast.y));
  float nearReef = scale<60. ? shelf : 0.;
  float weight = (1.-.86*pull) * (1.-.63*shelf) * (1.-smoothstep(4200.,9400.,distanceOut));
  surface = vec3(p.x, level + vortex + rebound*min(scale*.106,11.), p.y) + offset*weight;
  slope = gradient * (1.-.65*shelf)/max(.4,1.-.79*pressure*weight);
  #ifdef ON_PASSAGE
    ${localLift}
  #endif
  swell = vec3(offset.y,pressure,nearReef);
  eye = vec3(d,pull,curl);
  flow = current;
  gl_Position = projectionMatrix * viewMatrix * vec4(surface,1.);
}
`;

const fragmentShader = common + horizon + keelWash + seaWaves + `
uniform float daylight;
uniform float flash;
uniform vec3 sun;
uniform vec3 stormLight;
uniform vec3 strikes[3];
uniform vec3 crestLight;
uniform vec3 power;
uniform sampler2D waves;
uniform sampler2D foamLace;
#ifdef ON_PASSAGE
  ${localFoam}
#endif
#if WATER_QUALITY > 0
  uniform sampler2D reflection;
  uniform mat4 mirrorMatrix;
#endif

// The wind's waves, from seas as long as the ship down to ripples a hand
// across. Slope, height, and the roughness of what is too small to see.
vec4 ripples(vec2 p, float away) {
  vec4 chop = seaWaves(waves, p, .31, 152., 7.6, .175, clock)*vec4(1.,1.,.62,1.);
  chop += seaWaves(waves, p, -.52, 37., 3.9, .17, clock)*vec4(1.,1.,.38,1.);
  #if WATER_QUALITY > 0
    chop += seaWavesNear(waves, p, .87, 8.3, 1.8, .14, clock, away, 900.)*vec4(1.,1.,.14,1.);
    chop += seaWavesNear(waves, p, -.17, 1.9, .8, .105, clock, away, 210.)*vec4(1.,1.,.0,1.);
  #endif
  return chop;
}

// Everything is lit in linear light and turned back for the screen at the end.
vec3 linear(vec3 c) { return c*c; }

vec3 reflectedSky(vec3 ray, float rough, float warm, float cold) {
  vec3 sky = vec3(.235,.18,.24) + vec3(.59,.17,.06)*warm + vec3(.27,.38,.52)*cold;
  sky += released*(vec3(.051,.177,.19) + vec3(.07,.28,.135)*warm);
  #if WATER_QUALITY > 0
    // Below the tangent, the neighbouring waves occlude the reflection.
    vec4 clip = mirrorMatrix * vec4(ray, 0.);
    vec2 uv = clip.xy/max(.01,clip.w) * .5 + .5;
    vec2 edge = min(uv,1.-uv);
    float valid = smoothstep(0.,.1,min(edge.x,edge.y)) * smoothstep(-.04,.025,ray.y);
    // Widen the filter where the slope changes sharply between pixels.
    vec2 footprint = fwidth(uv)*vec2(textureSize(reflection,0));
    float blur = min(4.2, .48*log2(1.+dot(footprint,footprint)));
    vec3 reflected = textureLod(reflection, uv, max(rough,blur)).rgb;
    sky = mix(sky*.65, reflected, valid);
  #else
    sky *= .65 + .45*smoothstep(.0,.26,ray.y);
  #endif
  return linear(sky);
}

float turbulence(vec2 p) {
  return texture2D(grain, p / 256.).r;
}

// Wave fronts split around fixed stone, reform and leave a ragged wash.
float surf(float churn) {
  float front = coast.x + .53*churn;
  float pulse = .5+.5*cos(coast.y);
  float line = .5+.5*cos((front-1.)*9.-coast.y);
  float wake = 1.-smoothstep(.94,2.52,front);
  float foam = smoothstep(.48,.84,line+.42*churn);
  return wake*(.16 + .78*foam + .74*smoothstep(-.02,.49,churn) + .29*pulse);
}

void main() {
  vec2 p = surface.xz;
  vec3 r = normalize(surface - cameraPosition);
  float distanceOut = length(surface - cameraPosition);
  float d = eye.x, pull = eye.y;
  vec2 rippleAt = p;
  #ifdef ON_PASSAGE
    rippleAt += waveOrigin;
  #endif
  vec4 chop = ripples(rippleAt,distanceOut);
  // The current in the eye drags out the wind's waves.
  chop *= 1.-.72*pull;
  float broad = turbulence(p*.012 + clock*.04);
  vec4 lace = texture2D(foamLace, (rippleAt + 2.6*chop.xy - vec2(.6,1.7)*clock)/19.);
  #if WATER_QUALITY > 0
    // Finer threads inside the holes of the wide ones, for the water under the lens.
    if (distanceOut < 260.) {
      vec4 threads = texture2D(foamLace, (rippleAt.yx + 1.1*chop.yx - vec2(1.3,.5)*clock)/5.3);
      vec2 torn = mix(lace.rg, lace.rg*(.45+1.1*threads.rg), .62);
      torn = mix(threads.rg, torn, .25+.75*smoothstep(12.,85.,distanceOut));
      lace.rg = mix(torn, lace.rg, smoothstep(150.,260.,distanceOut));
    }
  #endif
  float froth = lace.r;
  float churn = .42*chop.z + .55*lace.g + .45*lace.b - .5;
  vec3 facet = normalize(cross(dFdx(surface),dFdy(surface)));
  // Slopes add. The long swell carries the wind's waves on its back, steepest near its crests.
  float lift = smoothstep(-.22,.42,swell.y);
  float gusts = (.62+.5*broad)*(.72+.5*lift);
  vec2 tilt = slope + chop.xy*gusts;
  vec3 normal = normalize(vec3(-tilt.x,1.,-tilt.y));
  normal = normalize(mix(normal,facet,.12*pull + .2*swell.z));
  // What lies between the pixels still scatters the light. A little of it is always there.
  float variance = .0042 + chop.w*gusts*gusts;

  float warm = exp(-2.7*length(r-sun));
  float cold = exp(-3.2*length(r-stormLight));
  float east = smoothstep(-.46,.29,r.x);
  // A face seen from behind is hidden by the wave in front of it.
  float face = max(dot(normal,-r),.0);
  float fresnel = seaFresnel(face, sqrt(variance));
  vec3 ray = reflect(r,normal);
  ray.y = abs(ray.y)+.012;
  float rough = 1.1 + 13.*sqrt(variance)*smoothstep(0.,1500.,distanceOut) + 3.2*sqrt(variance);
  vec3 reflected = reflectedSky(ray,min(rough,5.),warm,cold);

  // Light that has been down into the water. Nearly black looking
  // into a trough, and lit through where a crest stands thin
  // between the eye and the sun, or the storm.
  float crest = smoothstep(-3.,11.,swell.x + 4.*chop.z);
  vec3 deep = mix(vec3(.0050,.0022,.0050),vec3(.0008,.0030,.0072),east);
  vec3 scatter = mix(vec3(.060,.021,.017),vec3(.006,.047,.056),east);
  vec3 bloodDeep = vec3(.0098,.0012,.0030);
  vec3 bloodLit = vec3(.115,.0085,.0125)+.18*crestLight*crestLight;
  float red = redSea*(1.-released);
  deep = mix(mix(deep,bloodDeep,red),vec3(.0012,.0095,.0200),released);
  scatter = mix(mix(scatter,bloodLit,red),vec3(.0100,.0880,.0980),released);
  scatter += vec3(.012,.036,.028)*swell.z;
  float thin = clamp(.5 + .085*swell.x + .30*chop.z, 0., 1.4);
  float through = pow(max(0.,dot(normalize(sun.xz),r.xz)),3.)*(.35+.65*warm);
  float coldThrough = pow(max(0.,dot(normalize(stormLight.xz),r.xz)),3.)*(.3+.7*cold);
  float leaning = pow(clamp(.5+.5*dot(normal,-r),0.,1.),2.);
  vec3 water = deep + scatter*(.10+.30*crest)*(.35+.65*face*face)*leaning;
  water += scatter*thin*thin*lift*(vec3(1.55,.95,.62)*through + vec3(.6,.86,1.15)*coldThrough*(.7+.5*flash));
  // The slopes turned to a light take more of it in, which models each
  // wave even where the water is looked straight down into.
  vec2 warmWay = normalize(sun.xz), coldWay = normalize(stormLight.xz);
  float lit = dot(normal.xz,warmWay), chill = dot(normal.xz,coldWay);
  water *= .72 + .36*smoothstep(-12.,5.,swell.x);
  water *= max(.12, 1. + 1.25*lit + .7*chill);
  water += vec3(.0055,.0080,.0150)*max(0.,chill+.10)*2.2;
  vec2 beast = p - vec2(430.*sin(2.03-.018*clock), -846.);
  beast.y += 83.*sin(.015*beast.x-clock*.16) + .14*beast.x + normal.z*25.;
  float body = (1.-smoothstep(.65,1.04,length(beast/vec2(344.,69.))))*(1.-released);
  water = mix(water, vec3(.0002,.0005,.0016),body*.91);

  vec3 colour = mix(water, reflected, min(1.,fresnel*1.12+.022)*(1.-.34*body));

  // Glitter: each light is thrown back by whichever facets happen to face it.
  float gold = seaGlint(normal,normalize(sun-r),variance+.0016);
  // Each bolt paints its own trail of broken light across the swell.
  float silver = 0.;
  for (int i=0; i<3; ++i) {
    float bright = i==1 ? .33+.55*power[i] : .32*power[i]*power[i];
    silver += seaGlint(normal,normalize(strikes[i]-r),variance+.0030)*bright;
  }
  float mirror = .02+.98*pow(1.-max(0.,dot(normalize(sun-r),-r)),5.);
  colour += mix(vec3(1.,.27,.055),vec3(1.5,.86,.27),released)*gold*(.0062+.020*mirror);
  colour += vec3(.40,.58,1.)*silver*.0085;
  colour *= 1.-body*.52*(1.-.62*fresnel);

  // Crests break where the sea is drawn together. Fresh foam is a solid
  // sheet. It thins to lace and is left behind on the back of the wave.
  float breaking = swell.y + .15*chop.z + .16*(broad-.5);
  float fresh = smoothstep(.30,.66,breaking)*(.42+.58*lace.b);
  float old = smoothstep(.02,.40,breaking + .30*(lace.b-.5))*(.30+.42*broad);
  float cover = max(fresh, old*.74);
  #if WATER_QUALITY > 1
    // The wind draws what is left out into long streaks.
    vec2 blown = rotate2(-.44)*(rippleAt - vec2(1.,3.2)*clock);
    float streaks = texture2D(foamLace, blown/vec2(46.,310.)).b*turbulence(blown*vec2(.9,.11));
    cover = max(cover, .40*smoothstep(.34,.72,streaks));
  #endif
  cover *= 1.-pull;
  float shore = surf(churn + .25*(broad-.5));
  cover = max(cover,min(1.,shore));
  #ifdef ON_PASSAGE
    colour = underHull(rippleAt,colour,froth);
    cover = max(cover,collar*(.50+.42*lace.b+.35*churn));
    cover = max(cover,min(1.,1.35*trailingFoam(rippleAt,churn*.6,.35+.4*lace.b)));
  #endif
  // Lace close by, which melts into an even tone where its threads are finer than the pixels.
  float foam = seaFoam(lace,cover);
  // Foam is matt. It takes the light of the sky and whichever side the wave turns to it.
  float sunside = clamp(.42+1.5*lit,0.,1.);
  float stormside = clamp(.42+1.5*chill,0.,1.);
  vec3 white = mix(vec3(.215,.145,.155),vec3(.150,.185,.255),east);
  white += mix(vec3(.42,.150,.070),vec3(.62,.46,.27),released)*sunside*(.25+.75*warm);
  white += vec3(.20,.27,.42)*stormside*(.2+.8*cold)*(.65+.6*flash);
  white *= .80+.5*lace.g;
  // Air under the surface pales the water around the foam.
  colour = mix(colour, scatter*.9+white*.10, .55*smoothstep(.25,1.,cover));
  colour = mix(colour,white,foam*(.42+.50*cover));
  #ifdef ON_PASSAGE
    colour = seaLanes(colour,rippleAt,lace,chop.xy,white);
  #endif

  // Roll off intense highlights while preserving their colour, then back to the screen's curve.
  colour = min(colour,.55) + .45*(1.-exp(-max(colour-.55,0.)/.45));
  colour = sqrt(max(colour,0.));

  // Stretch the froth along the current. Each octave moves inward at
  // the same rate and orbits with the displaced spiral ridges above.
  if (pull > 0.) {
  float rim = d + .055*chop.z;
  float drift = rim + clock*.018;
  float stream = turbulence(flow*2.4 + vec2(13.*drift,.0));
  float ribbon = turbulence(flow*4.2 + vec2(61.*drift,1.) + stream);
  float frill = turbulence(flow*8.7 + vec2(179.*drift,.0) + ribbon);
  float streak = .42*stream + .36*ribbon + .22*frill;
  float turn = eye.z*.5+.5;
  float wash = smoothstep(.51,.79,streak+.18*turn+.11*churn-.092);
  float ember = exp(-abs(rim-.56)*7.4) * (.38+.67*turn+.43*stream);
  vec3 vortex = colour*(.23+.56*streak+.16*turn);
  vortex += vec3(.59,.018,.042)*ember;
  vortex += vec3(.56,.46,.48)*wash*(.49+.56*frill);
  vortex *= smoothstep(.333,.589,rim+.06*(streak-.5));
  colour = mix(colour,vortex,pull);
  }

  float haze = smoothstep(2450.,11800.,distanceOut);
  vec3 mist = seaMist(r,sun,stormLight,released);
  gl_FragColor = vec4(mix(vec3(.045,.065,.09),mix(colour,mist,haze),daylight),1.);
}
`;

export function createReachWater(sky, quality, { released=false, redSea=false, wash=null }={}) {
  const tier = quality.waterQuality ?? 2;
  const { grain, clock, flash, daylight, sun, stormLight, power } = sky.material.uniforms;
  const waves = waveTile(tier === 2 ? 4 : 1), foamLace = foamTile(tier || 1);
  const mirror = new THREE.PerspectiveCamera();
  const mirrorMatrix = new THREE.Matrix4();
  const target = tier ? new THREE.WebGLRenderTarget(1, 1, {
    generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter,
  }) : null;
  const material = new THREE.ShaderMaterial({
    defines: { WATER_QUALITY: tier, ...(wash ? {ON_PASSAGE:1} : {}) },
    uniforms: {
      grain, clock, daylight, flash, sun, stormLight, power,
      ...(wash ? {track:{value:wash.points},waveOrigin:{value:new THREE.Vector2()},...localUniforms(),...surfIsles()} : {}),
      strikes: { value: STRIKES.map(({ x, y, z }) => new THREE.Vector3(x, y, z).normalize()) },
      waves: { value: waves }, foamLace: { value: foamLace },
      reflection: { value: target?.texture },
      mirrorMatrix: { value: mirrorMatrix },
      level: { value: SEA },
      crestLight: { value: new THREE.Vector3(.36,.031,.049) },
      released: { value: Number(released) }, redSea: { value: Number(redSea) },
      maelstrom: { value: new THREE.Vector2(...MAELSTROM) },
      breakers: { value: BREAKERS },
    },
    vertexShader,
    fragmentShader,
  });
  const mesh = new THREE.Mesh(surfaceGrid(tier, !!wash), material);
  mesh.frustumCulled = false;
  const forward = new THREE.Vector3();
  const step = SPAN / GRID[tier][0];
  const clip = [new THREE.Plane(new THREE.Vector3(0, 1, 0), -SEA)];

  function prepare(renderer, scene, camera) {
    camera.getWorldDirection(forward);
    // Rotate by whole columns only, so stationary waves never shift as
    // the player looks around the horizon.
    mesh.rotation.y = Math.round(Math.atan2(-forward.x, -forward.z) / step) * step;
    if (!target) return;

    // The reflected camera sees the actual moving storm, coast and chains.
    // Give the map a border for the paths bent by the rough surface.
    const scale = tier === 2 ? 768 : 384;
    target.setSize(Math.round(scale * Math.min(1, camera.aspect)), Math.round(scale / Math.max(1, camera.aspect)));
    mirror.fov = camera.fov;
    mirror.aspect = camera.aspect;
    mirror.near = camera.near;
    mirror.far = camera.far;
    mirror.position.copy(camera.position);
    mirror.position.y = 2 * SEA - camera.position.y;
    forward.y *= -1;
    mirror.lookAt(forward.add(mirror.position));
    mirror.zoom = .76;
    mirror.updateProjectionMatrix();
    mirror.updateMatrixWorld();
    mirrorMatrix.multiplyMatrices(mirror.projectionMatrix, mirror.matrixWorldInverse);

    const previous = renderer.getRenderTarget();
    const planes = renderer.clippingPlanes;
    mesh.visible = false;
    try {
      renderer.setRenderTarget(target);
      renderer.clippingPlanes = clip;
      renderer.render(scene, mirror);
    } finally {
      renderer.clippingPlanes = planes;
      renderer.setRenderTarget(previous);
      mesh.visible = true;
    }
  }
  material.addEventListener('dispose', () => {
    waves.dispose();
    foamLace.dispose();
    target?.dispose();
  });
  return { mesh, prepare };
}
