import * as THREE from '../vendor/three.module.min.js';

// The sky, water, breakers and landmark meshes share metre coordinates.
export const SEA = -240;
export const LIGHTHOUSE = [-83, -715];
export const MAELSTROM = [145, -1740];
export const ANCHORS = [
  { x: -810, z: -2370, height: 1050, radius: 147, collar: 603, lean: .22 },
  { x: 790, z: -3620, height: 1440, radius: 167, collar: 854, lean: .015 },
  { x: 1010, z: -1500, height: 786, radius: 99, collar: 446, lean: -.245 },
];

// The sky flashes and the corresponding paths of light on the sea share
// these points. The vector of intensities is updated by the storm.
export const STRIKES = [
  { x: 481, y: 850, z: -4320, drift: -442, width: 9 },
  { x: 1930, y: 985, z: -4320, drift: -400, width: 15 },
  { x: 3200, y: 874, z: -4320, drift: 238, width: 10 },
];

export const horizon = `
vec3 seaMist(vec3 ray, vec3 sun, vec3 storm) {
  float warm = exp(-3.1*length(ray-sun));
  float cold = exp(-3.8*length(ray-storm));
  return vec3(.31,.20,.225) + vec3(.62,.155,.04)*warm + vec3(.31,.42,.59)*cold;
}
`;

// The stair and waterline cameras look up into the same storm.
export const eclipseSky = `
float noise(vec2 p) { return textureLod(grain, p / 256., 0.).r; }

// Piecewise linear noise on a triangular grid. Each face slopes toward
// its neighbours so the crests move without popping between frames.
vec2 face(vec2 p) {
  p.x += .47*p.y;
  vec2 cell = floor(p);
  vec2 uv = fract(p);
  vec2 stepTo = uv.x > uv.y ? vec2(1.,0.) : vec2(0.,1.);
  vec3 h = vec3(noise(cell+.5), noise(cell+stepTo+.5), noise(cell+1.5));
  float height = dot(h, vec3(1.-max(uv.x,uv.y), abs(uv.x-uv.y), min(uv.x,uv.y)));
  return vec2(height, uv.x > uv.y ? h.z-h.y : h.y-h.x);
}

float facets(vec2 p) {
  return face(p).x;
}

vec3 sky(vec3 r, vec3 sun, float warm, float cold) {
  vec2 p = vec2(atan(r.x,-r.z),r.y);
  vec2 drift = vec2(.007*clock,0.);
  float roll = facets(p*vec2(5.,12.) + drift);
  p.y += .072*roll + .032*facets(p*vec2(11.,15.) + drift*1.6);
  p.x += .066*facets(p*vec2(6.,16.) - drift);
  vec2 ridge = face(p*vec2(9.,20.) - drift + .43*roll);
  float low = ridge.x;
  float high = facets(p*vec2(18.,28.) + drift*2. + .41*low);
  float bank = .47*roll + .34*low + .19*high;
  float clouds = bank + r.y*.84 + ridge.y*.115;
  float ledge = facets(vec2(p.x*6.,p.y*8.)+.54*roll);
  float shelf = smoothstep(.43,.49,ledge+.16*low);
  vec2 radial = (r.xy / max(.15,-r.z) - sun.xy / -sun.z);
  float dist = length(radial);
  float fire = exp(-dist*5.);
  float light = cold*(.82 + .26*flash);
  vec3 colour = mix(vec3(.225,.14,.18),vec3(.72,.235,.14),warm);
  colour += vec3(.33,.46,.61)*light;
  vec3 charcoal = mix(vec3(.14,.098,.128), vec3(.08,.07,.105),smoothstep(.4,.95,clouds));
  charcoal += vec3(.19,.049,.023)*warm + vec3(.11,.16,.29)*light;
  float edge = .57*smoothstep(.2,.65,clouds)+.43*smoothstep(.418,.457,clouds);
  colour = mix(colour, charcoal, edge);
  colour += ridge.y*.059 + (shelf-.5)*.041 + (bank-.55)*.125 + vec3(.13,.18,.28)*light*(1.-smoothstep(.63,.8,bank));
  colour += vec3(.54,.172,.081)*fire*max(0.,1.-abs(clouds-.42)*16.);
  // A moving prominence around the edge of the eclipsed disc.
  vec2 swirl = normalize(radial + .00001)*6.;
  float rays = facets(swirl + .21*clock + dist*21.);
  float ripple = facets(swirl*4. + vec2(clock*.23,0.));
  float rim = dist-.056;
  float corona = exp(-max(0.,rim)*(160.-98.*rays))*(.7+.46*ripple);
  colour += vec3(.62,.213,.081)*fire*fire + vec3(1.,.59,.21)*corona;
  colour += vec3(.62,.19,.039)*smoothstep(.71,.87,rays+.1*ripple)*exp(-abs(rim)*42.);
  vec3 disc = vec3(.156,.077,.079) + vec3(.136,.04,.015)*smoothstep(.033,.058,dist);
  return mix(disc, colour, smoothstep(-.001,.0007,rim));
}
`;

const fragmentShader = horizon + `
varying vec3 ray;
uniform float clock;
uniform float daylight;
uniform float cleared;
uniform vec3 sun;
uniform vec3 stormLight;
uniform float flash;
uniform sampler2D grain;

${eclipseSky}
void main() {
  if (daylight == 0.) { gl_FragColor = vec4(.045,.065,.09,1.); return; }
  vec3 r = normalize(ray);
  float warm = exp(-3.1*length(r-sun));
  float cold = exp(-3.8*length(r-stormLight));
  vec3 haze = seaMist(r,sun,stormLight);
  vec3 col = r.y > 0. ? mix(sky(r,sun,warm,cold),haze,exp(-r.y*34.)) : haze;
  col += cleared*vec3(1.,.71,.38)*(.72*warm*warm + .93*(1.-smoothstep(.044,.056,length(r-sun))));
  gl_FragColor = vec4(mix(vec3(.045,.065,.09),col,daylight),1.);
}`;

export function stormGrain(random) {
  const bytes = Uint8Array.from({ length: 256 * 256 }, () => random() * 256);
  const grain = new THREE.DataTexture(bytes, 256, 256, THREE.RedFormat);
  grain.wrapS = grain.wrapT = THREE.RepeatWrapping;
  grain.magFilter = THREE.LinearFilter;
  grain.minFilter = THREE.LinearMipmapLinearFilter;
  grain.generateMipmaps = true;
  grain.needsUpdate = true;
  return grain;
}

export function createReachSky(random) {
  const grain = stormGrain(random);
  const material = new THREE.ShaderMaterial({
    uniforms: {
      clock: { value: 0 },
      daylight: { value: 0 },
      cleared: { value: 0 },
      sun: { value: new THREE.Vector3(-.515,.223,-1).normalize() },
      stormLight: { value: new THREE.Vector3(.47,.098,-1).normalize() },
      power: { value: new THREE.Vector3() },
      flash: { value: 0 },
      grain: { value: grain },
    },
    side: THREE.BackSide, depthWrite: false,
    vertexShader: `
      varying vec3 ray;
      void main() {
        ray = position;
        vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * ray, 1.);
        gl_Position = p.xyww;
      }`,
    fragmentShader,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12), material);
  sky.frustumCulled = false;
  sky.renderOrder = 1;
  material.addEventListener('dispose', () => grain.dispose());
  return sky;
}
