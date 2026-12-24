import * as THREE from '../../vendor/three.module.min.js';
import { sites, at, plots, lanternAt } from './plan.js';

// A single small, periodic texture supplies broad washes, chipped edges,
// fibre and fine grain in model space. No texture moves with the camera.
// Its bytes are worked out once for the page, however many views are drawn with it.
let grain;
function grainBytes() {
  let seed = 77405;
  const rand = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296);
  const n = 256, grid = Float32Array.from({ length: n * n }, rand);
  const mix = (a, b, x) => a + (b - a) * x, smooth = t => t * t * (3 - 2 * t);
  function noise(x, y, f) {
    x *= f;
    y *= f;
    const a = Math.floor(x), b = Math.floor(y), i = a & (f - 1), j = b & (f - 1), ii = (i + 1) & (f - 1), jj = (j + 1) & (f - 1);
    const t = smooth(x - a);
    return mix(mix(grid[i + j * n], grid[ii + j * n], t), mix(grid[i + jj * n], grid[ii + jj * n], t), smooth(y - b));
  }
  const pixels = new Uint8Array(n * n * 4);
  const tone = x => Math.max(0, Math.min(255, Math.round(x * 255)));
  for (let i = 0; i < n * n; i++) {
    const x = (i % n) / n, z = Math.floor(i / n) / n;
    const a = noise(x, z, 4), b = noise(x, z, 8), c = noise(x, z, 16), d = noise(x, z, 32), e = noise(x, z, 64);
    const f = noise(x, z, 128), g = grid[i];
    const rock = .36 * a + .23 * b + .16 * c + .12 * d + .08 * e + .05 * f;
    const grain = (c - .5) * .25 + (d - .5) * .28 + (e - .5) * .32 + (f - .5) * .36 + (g - .5) * .48;
    const line = z * 67 + 2 * a + 1.3 * b + .33 * c + .04 * d;
    pixels[4 * i] = tone(rock);
    pixels[4 * i + 1] = tone(.5 + grain);
    pixels[4 * i + 2] = tone(.54 + .17 * Math.sin(line * Math.PI * 2) + .15 * Math.sin(6.283 * (2 * line + 3 * c)) + .34 * grain);
    pixels[4 * i + 3] = tone((e + f + g) * .333);
  }
  return pixels;
}
function grainMap() {
  const map = new THREE.DataTexture(grain ??= grainBytes(), 256, 256, THREE.RGBAFormat);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}
const vertexShader = `
  attribute vec4 pigment;
  attribute vec4 bake;
  uniform float time, grove, seated;
  uniform vec2 wind;
  varying float cut;
  varying vec3 vPaint, vWorld, vShade;
  void main(){
    vec4 p=modelMatrix*vec4(position,1.);
    // The upper body rises from a fixed seat. Hands and boots remain planted.
    if(seated>.5){
      float breath=sin(time*1.76+.23*sin(time*.89));
      float chest=smoothstep(.79,1.08,p.y);
      p.y+=.014*breath*chest;
      p.x+=.009*breath*chest;
    }
    // Trunk and branches bow together. A faster ripple travels over the
    // needles and grass, with almost no movement at the roots.
    float surface=floor(bake.b*255.+.5);
    if(grove>.5 || surface==9.){
      float phase=p.x*.83+p.z*.44-wind.y*1.21;
      float ripple=sin(phase*3.1-time*2.6+p.y*2.);
      float bow=wind.x*(.82+.32*sin(phase));
      if(grove>.5) {
        float bend=smoothstep(.56,4.3,p.y);
        p.x+=bend*(.139*bow+.026*sin(phase));
        p.z+=bend*.043*sin(phase+1.5);
        if(surface==7.)p.y+=.023*ripple*bow;
      } else {
        float tip=smoothstep(.01,.31,p.y);
        p.x+=tip*(.04*bow+.018*ripple);
        p.z+=tip*.012*sin(phase*1.9-time*3.);
      }
    }
    vWorld=p.xyz;
    cut=bake.a;
    vPaint=pow(pigment.rgb,vec3(.45455));
    vShade=vec3(bake.rg,bake.b*255.);
    gl_Position=projectionMatrix*viewMatrix*p;
  }
`;
const fragmentShader = `
  varying float cut;
  varying vec3 vPaint, vWorld, vShade;
  uniform sampler2D grain;
  uniform float time, wake, lightUp, ember, selection, preview;
  uniform vec3 tint, accent, cloak, lantern, lanternAt;
  uniform vec3 skyLight, rimLight, mist;
  uniform vec2 wind;
  uniform vec3 beds[3];
  uniform float planted[3];
  uniform vec3 beacons[8];
  uniform float warmth[8];
  float saturate(float x){return clamp(x,0.,1.);}
  void main(){
    vec3 p=vWorld;
    vec3 n=normalize(cross(dFdx(p),dFdy(p)));
    float kind=floor(vShade.b+.5);
    vec3 base=vPaint*tint;
    if(kind==12.)base*=cloak;
    vec3 a=abs(n);
    vec2 uv=a.y>a.x && a.y>a.z ? p.xz : (a.z>a.x ? p.xy : p.zy);
    if(kind==3.)uv=vec2(p.x,p.y+p.z);
    if(kind==4.)uv=vec2(p.y,p.x+p.z);
    if(kind==5.)uv=vec2(p.z,p.y+p.x);
    vec4 f=texture2D(grain,uv*vec2(.51,.68));
    vec4 broad=texture2D(grain,uv*.18+vec2(.643,.25));
    float patina=f.g-.5;
    if(kind==2.)base*=vec3(.78,.815,.865);
    if(kind<.5){
      base*=.79+.4*f.r+.36*patina+.24*(broad.g-.5);
      float lichen=smoothstep(.5,.69,.43*f.r+.41*broad.r+.16*f.g)*smoothstep(-.35,.84,n.y);
      base=mix(base,base*vec3(.84,.94,.46),lichen*.86);
      base+=vec3(.12,.109,.076)*smoothstep(.74,.9,f.g);
    } else if(kind<2.5 || kind==7. || kind==9.){
      base*=.68+.62*broad.r+.62*patina+.25*(f.r-.5);
      base+=.08*smoothstep(.6,.9,f.g);
    } else if(kind<5.5){
      base*=.97+.64*(f.b-.5)+.42*patina+.36*(broad.r-.5);
      base+=vec3(.1,.08,.067)*smoothstep(.6,.82,f.b);
    } else base*=.995+patina*.38;
    float sky=pow(saturate(vShade.r*1.43+.022),.78);
    float sun=saturate(vShade.g+.025);
    float daylight=.78-wake*.195;
    vec3 key=normalize(vec3(-.65,1.,.58));
    float diffuse=max(0.,dot(n,key));
    float rim=max(0.,dot(n,normalize(vec3(.52,.65,-1.))));
    vec3 amb=mix(vec3(.21,.19,.18),vec3(.55,.635,.725),.5+n.y*.5);
    vec3 illum=amb*(.34+.66*sky)*daylight;
    illum+=vec3(1.,.895,.709)*(.15+.85*diffuse)*(.14+.86*sun)*(.68+.26*sky)*daylight;
    illum+=vec3(.81,.911,1.)*.36*rim*sky;
    illum+=vec3(.076,.068,.05)*sky;
    if(kind==7. || kind==9.)illum=mix(illum,vec3(.57+.52*sun)*sky,.38);
    vec3 bounce=vec3(0.);
    const float falloff=.17;
    for(int i=0;i<8;i++){
      vec3 d=beacons[i]-p;
      float d2=dot(d,d);
      // Outside the light's reach its contribution is already zero.
      if(d2>=1./falloff)continue;
      float light=warmth[i]*max(0.,1.-d2*falloff)/(.28+d2*1.7);
      bounce+=vec3(1.,.512,.123)*light*(.37+.63*max(0.,dot(n,d*inversesqrt(.001+d2))));
    }
    vec3 delta=lanternAt-p;
    float radius2=dot(delta,delta);
    bounce+=lantern*max(0.,1.-radius2*1.52)*.049/(.034+radius2);
    float silhouette=1.-abs(dot(n,normalize(cameraPosition-p)));
    vec3 col=base*(illum*skyLight+bounce)+bounce*.13;
    col+=rimLight*sky*(.052*rim+.15*rim*silhouette*silhouette);
    if(kind==1.){
      for(int j=0;j<3;j++){
        vec2 span=(p.xz-beds[j].xz)*vec2(.8,1.09)/beds[j].y;
        col*=1.-planted[j]*.51*(1.-smoothstep(.52,1.37,length(span)));
      }
    }
    col+=vec3(.98,.67,.25)*selection*(.072+.11*sky);
    if(kind==13.) {
      col=lantern*(1.06+ember*.035);
    } else if(kind==6.) {
      col=mix(col,vPaint*vec3(1.52,1.32,1.14)*ember,lightUp);
    } else if(kind==11. || kind==14.) {
      col=mix(col,accent*vec3(1.25,1.17,1.)*ember,lightUp);
    } else if(kind>=16.) {
      col=mix(col,vec3(.66,.908,1.08)*ember,step(kind-15.,lightUp));
    }
    if(kind==8.||kind==15.) {
      float shine=pow(max(0.,dot(n,normalize(key+normalize(cameraPosition-p)))),10.);
      col+=sun*shine*vec3(.36,.32,.29);
    }
    col=mix(col,col*.34+accent*lightUp*1.09,smoothstep(.09,.88,cut));
    col=mix(col,col*vec3(.82,.92,1.04)+vec3(.028,.026,.068)*sky,wake);
    if(preview>.5){
      float edge=1.-abs(dot(n,normalize(cameraPosition-p)));
      col=mix(col,vec3(.46,.679,.733),.51)+vec3(.36,.29,.19)*edge*edge;
    }
    // Let the basalt disappear into moving cloud. The opaque pass writes
    // premultiplied colour straight to the transparent WebGL canvas.
    float alpha=1.;
    if(p.y<-.25) {
      float fog=texture2D(grain,vec2(.08*(p.x-wind.y),p.z*.14-.21*p.y)).r;
      float depth=smoothstep(.3,2.36,-p.y+1.2*(fog-.5));
      col=mix(col,mist*(.6+.37*fog),depth*.78);
      alpha=1.-.98*depth;
    }
    gl_FragColor=preview>.5?vec4(col,.63):vec4(col*alpha,alpha);
  }
`;

function lighting() {
  const vector = p => new THREE.Vector3(...p);
  const lamp = (id, x, y, z) => vector(at(sites[id], x, y, z));
  const uniforms = {
    wind: { value: new THREE.Vector2() },
    skyLight: { value: vector([1, 1, 1]) }, rimLight: { value: vector([1, 1, 1]) }, mist: { value: vector([.32, .45, .51]) },
    grain: { value: grainMap() }, wake: { value: 0 }, time: { value: 0 }, ember: { value: 1 },
    fireSize: { value: 1 }, forge: { value: 1 }, workshop: { value: 1 },
    bank: { value: 0 }, burst: { value: 0 }, burstSize: { value: 1 }, frost: { value: 0 }, project: { value: vector([0, 0, 0]) },
    cloak: { value: vector([.29, .344, .322]) },
    lantern: { value: vector([1, .76, .48]) }, lanternAt: { value: vector(lanternAt) },
    beds: { value: Object.values(plots).map(p => vector([p.at[0], p.w * .5, p.at[2]])) },
    planted: { value: [0, 0, 0] },
    beacons: {
      value: [
        vector([.4, .68, -.23]), lamp('armoury', .44, .92, .91), lamp('armoury', -.96, 1.22, 1),
        lamp('workbench', -.47, 1.09, 1.83), lamp('workbench', .47, 1.09, 1.83), lamp('workbench', -1.38, .91, -.64),
        lamp('tent', .562, .82, 1.2), lamp('tent', 0, .35, .72),
      ]
    },
    warmth: { value: [1.45, 1, .4, .5, .5, .4, .42, .5] },
  };
  function material() {
    return new THREE.ShaderMaterial({
      side: THREE.DoubleSide, vertexShader, fragmentShader, extensions: { derivatives: true },
      uniforms: {
        ...uniforms, tint: { value: vector([1, 1, 1]) }, accent: { value: vector([1, .61, .19]) },
        selection: { value: 0 }, lightUp: { value: 1 }, preview: { value: 0 }, grove: { value: 0 }, seated: { value: 0 },
      },
    });
  }
  return { uniforms, material };
}

export { lighting };
