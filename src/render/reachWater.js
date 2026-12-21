import * as THREE from '../vendor/three.module.min.js';
import { createRng } from '../core/rng.js';
import { ANCHORS, LIGHTHOUSE, MAELSTROM, SEA, STRIKES, horizon } from './reachSky.js';

// Keep the mesh fixed in world space. A logarithmic fan uses most of its
// vertices on the nearby swell, with increasingly wide rings towards the
// horizon. The camera only travels a few metres from the centre of the fan.
const GRID = [[176, 128], [288, 208], [448, 304]];
const SPAN = Math.PI;
const OUTER = 14000;

function surfaceGrid(tier) {
  const [across, along] = GRID[tier];
  const geometry = new THREE.PlaneGeometry(1, 1, across, along);
  const p = geometry.attributes.position;
  for (let i = 0; i < p.count; ++i) {
    const angle = SPAN * p.getX(i);
    const distance = 80 * Math.pow(OUTER / 80, p.getY(i) + .5);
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

// Evaluate the incoming wave at the rock now, or at the instant a droplet
// was thrown up. This makes the crest and the spray part of the same impact.
export const breakerPhase = `
float breakerPhase(vec2 local, float index, float time) {
  return time*1.37 + index*2.38 - dot(local,vec2(.61,1.48));
}
`;

const common = `
uniform float clock;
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

mat2 rotate2(float a) {
  float c = cos(a), s = sin(a);
  return mat2(c,s,-s,c);
}
`;

const vertexShader = common + breakerPhase + `
uniform vec4 breakers[${BREAKERS.length}];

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

  vec3 offset = vec3(0.);
  vec2 gradient = vec2(0.);
  float pressure = 0.;
  // Slightly different groups of waves arrive at each part of the coast.
  vec2 warp = vec2(sin(dot(p, vec2(.0071,.0027)) - clock*.17),
                   cos(dot(p, vec2(.005,.009)) + clock*.13));
  vec2 at = p + warp * 27.;
  float group = textureLod(grain, (p-vec2(3.,11.)*clock)/65536., 0.).r;
  float gust = textureLod(grain, (p-vec2(-6.,7.)*clock)/34400., 0.).r;
  wave(at, vec2(.292,.956), 242., 2.9+3.4*group, .35, offset, gradient, pressure);
  wave(at, vec2(-.543,.840), 173., 4.7-3.4*group, 2.9, offset, gradient, pressure);
  wave(at, vec2(.076,.997), 113., 1.2+2.*gust, .88, offset, gradient, pressure);
  wave(at, vec2(.826,.564), 91., 2.1-1.5*gust, 4.1, offset, gradient, pressure);
  // Cross-swell with a different phase and direction breaks up the regular
  // lines of whitecaps that would otherwise run all the way to the horizon.
  vec2 crossSea = p - 19.*warp.yx;
  wave(crossSea, vec2(-.118,.993), 331., 3.35, 1.9, offset, gradient, pressure);
  wave(crossSea, vec2(.638,.77), 152., 1.84, 5.7, offset, gradient, pressure);
  #if WATER_QUALITY > 0
    float detail = 1.-smoothstep(900., 2550., distanceOut);
    wave(crossSea, vec2(-.895,.446), 208., 2.2*gust, 3.6, offset, gradient, pressure);
    wave(crossSea, vec2(-.34,.940), 81., 1.37*detail, .91, offset, gradient, pressure);
    wave(at, vec2(-.37,.929), 62., 1.2*detail, 1.6, offset, gradient, pressure);
    wave(at, vec2(.46,.888), 44., .74*detail, 5.3, offset, gradient, pressure);
  #endif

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
  float shelf = 1.-smoothstep(1.04,2.62,coast.x);
  float rebound = shelf * (.2+.8*cos((coast.x-1.)*9.-coast.y));
  float nearReef = scale<60. ? shelf : 0.;
  float weight = (1.-.86*pull) * (1.-.63*shelf) * (1.-smoothstep(4200.,9400.,distanceOut));
  surface = vec3(p.x, level + vortex + rebound*min(scale*.106,11.), p.y) + offset*weight;
  slope = gradient * (1.-.65*shelf)/max(.4,1.-.79*pressure*weight);
  swell = vec3(offset.y,pressure,nearReef);
  eye = vec3(d,pull,curl);
  flow = current;
  gl_Position = projectionMatrix * viewMatrix * vec4(surface,1.);
}
`;

const fragmentShader = common + horizon + `
uniform float daylight;
uniform float flash;
uniform vec3 sun;
uniform vec3 stormLight;
uniform vec3 strikes[3];
uniform vec3 power;
uniform sampler2D wind;
#if WATER_QUALITY > 0
  uniform sampler2D reflection;
  uniform mat4 mirrorMatrix;
#endif

// Ripples are carried by the wind offshore and by the current in the eye.
vec4 ripples(vec2 p) {
  vec4 a = texture2D(wind, (p - vec2(1.7,6.2)*clock)/352.);
  vec4 b = texture2D(wind, (rotate2(.72)*p - vec2(-1.4,4.3)*clock)/154.);
  b.xy = rotate2(-.72)*(b.xy-.5) + .5;
  vec4 chop = (a-.5) + (b-.5)*.72;
  #if WATER_QUALITY > 1
    vec4 c = texture2D(wind, (rotate2(-.38)*p - vec2(.8,3.2)*clock)/67.);
    c.xy = rotate2(.38)*(c.xy-.5) + .5;
    chop += (c-.5)*.55;
  #endif
  vec4 spiral = texture2D(wind, flow*eye.x*1.39) - .5;
  return mix(chop, spiral, eye.y);
}

vec3 reflectedSky(vec3 ray, float rough, float warm, float cold) {
  vec3 sky = vec3(.235,.18,.24) + vec3(.59,.17,.06)*warm + vec3(.27,.38,.52)*cold;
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
  return sky;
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
  vec4 chop = ripples(p);
  float broad = turbulence(p*.012 + clock*.04);
  float fine = turbulence((p - clock*vec2(1.,4.2))*.14);
  float froth = turbulence((p + 18.*chop.xy)*.055);
  float churn = .3*chop.w + .38*chop.z + .55*fine + .45*froth - .5;
  vec3 facet = normalize(cross(dFdx(surface),dFdy(surface)));
  vec3 normal = normalize(vec3(-slope.x,1.,-slope.y));
  normal = normalize(mix(normal,facet,.065 + .11*pull + .26*swell.z));
  normal.xz -= chop.xy*(.25+.18*broad);
  normal = normalize(normal);

  float warm = exp(-2.7*length(r-sun));
  float cold = exp(-3.2*length(r-stormLight));
  float east = smoothstep(-.46,.29,r.x);
  float face = clamp(dot(normal,-r),.0,1.);
  float fresnel = .04 + .96*pow(1.-face,4.);
  vec3 ray = reflect(r,normal);
  float rough = .72 + 1.02*broad + .74*smoothstep(1200.,4000.,distanceOut);
  vec3 reflected = reflectedSky(ray,rough,warm,cold);

  // Light through the front of the swell, greener in the shallows and
  // nearly black between waves. Keep the creature below the reflections.
  float crest = smoothstep(-3.,11.,swell.x + 7.*chop.z);
  float trough = smoothstep(-12.,5.,swell.x);
  vec3 deep = mix(vec3(.081,.041,.081),vec3(.012,.049,.088),east);
  vec3 scatter = mix(vec3(.29,.15,.14),vec3(.055,.246,.272),east);
  scatter += vec3(.08,.19,.16)*swell.z;
  vec3 water = mix(deep,scatter,.14+.55*crest+.28*swell.z);
  water = mix(water,vec3(.086,.013,.048)+vec3(.36,.031,.049)*crest*crest,redSea*(1.-released));
  water = mix(water,vec3(.021,.097,.154)+vec3(.044,.19,.19)*crest,released);
  water *= .69 + .38*trough;
  vec2 beast = p - vec2(430.*sin(2.03-.018*clock), -846.);
  beast.y += 83.*sin(.015*beast.x-clock*.16) + .14*beast.x + normal.z*25.;
  float body = (1.-smoothstep(.65,1.04,length(beast/vec2(344.,69.))))*(1.-released);
  water = mix(water, vec3(.009,.018,.041),body*.91);

  vec3 colour = mix(water, reflected, (.15+.62*fresnel)*(1.-.34*body));
  float sunDot = max(0.,dot(normal,normalize(sun-r)));

  float gold = .35*pow(sunDot,23.) + .98*pow(sunDot,123.) + 1.47*pow(sunDot,455.);
  // Each bolt paints its own trail of broken light across the swell.
  float silver = 0.;
  for (int i=0; i<3; ++i) {
    float bright = i==1 ? .33+.55*power[i] : .32*power[i]*power[i];
    float facing = max(0.,dot(normal,normalize(strikes[i]-r)));
    silver += (.37*pow(facing,21.)+.82*pow(facing,152.))*bright;
  }
  colour += vec3(1.,.462,.194)*gold*(.83+.21*broad);
  colour += vec3(.62,.78,1.)*silver;
  colour += vec3(.405,.12,.041)*warm*(.15+crest);
  colour += vec3(.123,.167,.246)*cold*flash*crest;
  colour *= 1.-body*.52*(1.-.62*fresnel);
  // Roll off intense highlights while preserving their colour.
  colour = min(colour,.72) + .28*(1.-exp(-max(colour-.72,0.)/.28));

  // Thin torn whitecaps on compressed crests and the wash against stone.
  float cap = smoothstep(.23,.55,swell.y + .36*churn + .13*chop.w);
  float foam = cap*(.19+.8*smoothstep(-.12,.26,churn));
  #if WATER_QUALITY > 0
    // Wind tears each crest into streaks of aerated water behind it.
    vec2 wake = rotate2(-.44)*(p - vec2(2.9,7.2)*clock);
    float wisps = turbulence(wake*vec2(.128,.31) + 1.42*chop.xy);
    float broken = smoothstep(.42,.75,wisps+.48*churn+.18*chop.z);
    foam += .38*broken*smoothstep(.17,.38,swell.y+.29*churn);
  #endif
  float shore = surf(churn + .25*(broad-.5));
  foam = max(foam,shore);
  vec3 white = mix(vec3(.88,.64,.58),vec3(.68,.83,.92),east);
  white += vec3(.23,.12,.08)*warm + vec3(.19,.23,.3)*cold*flash;
  colour = mix(colour,white,clamp(foam*(.69+.46*fine),0.,1.));

  // Stretch the froth along the current. Each octave moves inward at
  // the same rate and orbits with the displaced spiral ridges above.
  float rim = d + .048*chop.z + .017*chop.w;
  float drift = rim + clock*.018;
  float stream = turbulence(flow*2.4 + vec2(13.*drift,.0));
  float ribbon = turbulence(flow*4.2 + vec2(61.*drift,1.) + stream);
  float lace = turbulence(flow*8.7 + vec2(179.*drift,.0) + ribbon);
  float streak = .42*stream + .36*ribbon + .22*lace;
  float turn = eye.z*.5+.5;
  float wash = smoothstep(.51,.79,streak+.18*turn+.11*churn-.092);
  float red = exp(-abs(rim-.56)*7.4) * (.38+.67*turn+.43*stream);
  vec3 vortex = colour*(.23+.56*streak+.16*turn);
  vortex += vec3(.59,.018,.042)*red;
  vortex += vec3(.56,.46,.48)*wash*(.49+.56*lace);
  vortex *= smoothstep(.333,.589,rim+.06*(streak-.5));
  colour = mix(colour,vortex,pull);

  float haze = smoothstep(2450.,11800.,distanceOut);
  vec3 mist = seaMist(r,sun,stormLight);
  gl_FragColor = vec4(mix(vec3(.045,.065,.09),mix(colour,mist,haze),daylight),1.);
}
`;

export function createReachWater(sky, quality, { released=false, redSea=false }={}) {
  const tier = quality.waterQuality ?? 2;
  const { grain, clock, flash, daylight, sun, stormLight, power } = sky.material.uniforms;
  const wind = windTexture();
  const mirror = new THREE.PerspectiveCamera();
  const mirrorMatrix = new THREE.Matrix4();
  const target = tier ? new THREE.WebGLRenderTarget(1, 1, {
    generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter,
  }) : null;
  const material = new THREE.ShaderMaterial({
    defines: { WATER_QUALITY: tier },
    uniforms: {
      grain, clock, daylight, flash, sun, stormLight, power,
      strikes: { value: STRIKES.map(({ x, y, z }) => new THREE.Vector3(x, y, z).normalize()) },
      wind: { value: wind },
      reflection: { value: target?.texture },
      mirrorMatrix: { value: mirrorMatrix },
      level: { value: SEA },
      released: { value: Number(released) }, redSea: { value: Number(redSea) },
      maelstrom: { value: new THREE.Vector2(...MAELSTROM) },
      breakers: { value: BREAKERS },
    },
    vertexShader,
    fragmentShader,
  });
  const mesh = new THREE.Mesh(surfaceGrid(tier), material);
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
    wind.dispose();
    target?.dispose();
  });
  return { mesh, prepare };
}
