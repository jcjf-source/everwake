import * as THREE from '../../vendor/three.module.min.js';
import { waveTile, foamTile, seaWaves } from '../seaDetail.js';
import { rocks, jetty } from './plan.js';

/** By quality tier: how finely the water is cut, the size of its mirror, and the seconds between two looks in it while
 * the camera moves and while it rests. */
const FINE = {
  high: { cuts: 243, mirror: [432, 288], moving: 0, still: .145 },
  balanced: { cuts: 160, mirror: [384, 256], moving: .05, still: .25 },
  low: { cuts: 96, mirror: [288, 192], moving: .14, still: .5 },
};

// Surface detail comes from the same wave and foam fields as open water.
// The moorings are sheltered. Crests die down in the lee of the island.
const vertex=`
  uniform float time;
  uniform sampler2D waves;
  uniform mat4 reflected;
  varying vec3 world;
  varying vec4 mirror,clip;
  void main(){
    vec3 p=position;
    p.y=.066*sin(dot(p.xz,vec2(-.55,1.68))-time*1.34)
        +.031*sin(dot(p.xz,vec2(1.8,1.17))-time*1.75)
        +.12*(texture2D(waves,(p.xz-vec2(0.,time*.452))/8.).z-.5);
    world=p;
    mirror=reflected*vec4(p.x,0.,p.z,1.);
    clip=projectionMatrix*viewMatrix*vec4(p,1.);
    gl_Position=clip;
  }`;
const fragment=`
  uniform float time,yaw,eclipse,horizon;
  uniform vec4 stacks[3],boat;
  uniform vec2 hullSize,cabin;
  uniform sampler2D waves,foam,reflection;
  uniform vec3 dock;
  varying vec3 world;
  varying vec4 mirror,clip;
  ${seaWaves}
  float edgeOf(vec2 p,vec2 r){
    return (length(p/r)-1.)*min(r.x,r.y);
  }
  float glimmer(vec2 q,float radius,float boost) {
    return boost/(1.+dot(q,q)/(radius*radius));
  }
  void main() {
    vec2 p=world.xz;
    vec2 screen=clip.xy/clip.w*.5+.5;
    float edge=10.;
    for(int i=0;i<3;i++) {
      vec4 rock=stacks[i];
      edge=min(edge,edgeOf(p-rock.xy,rock.zw));
    }
    vec2 wake=p-boat.xy;
    wake=mat2(cos(boat.z),sin(boat.z),-sin(boat.z),cos(boat.z))*wake;
    float hull=edgeOf(wake,hullSize);
    // Water torn open astern while she still has way on.
    vec2 astern=vec2(-wake.x-hullSize.x*.5,abs(wake.y)-hullSize.y*(.62+.21*(-wake.x)));
    float trail=boat.w*smoothstep(0.,.8,astern.x)*(1.-smoothstep(2.,5.6,astern.x))*(1.-smoothstep(-.06,.27,astern.y));
    vec4 swell=seaWaves(waves,p,.13,10.,.494,.105,time);
    swell+=seaWaves(waves,p,-.93,4.39,.31,.071,time);
    vec2 slope=swell.xy+vec2(-.04,.113)*cos(dot(p,vec2(-.55,1.68))-time*1.34)
                        +vec2(.051,.035)*cos(dot(p,vec2(1.8,1.17))-time*1.75);
    vec3 N=normalize(vec3(-slope.x,1.,-slope.y));
    vec3 V=normalize(cameraPosition-world);
    vec2 light=vec2(sin(yaw),cos(yaw));
    float side=dot(vec2(light.y,-light.x),slope);
    float ridge=dot(slope,light);
    float away=1.-screen.y;
    float red=1.-smoothstep(eclipse-.09,eclipse+.36,screen.x);
    float river=exp(-abs(screen.x-eclipse+side*.22)*14.);
    float sun=pow(max(.0,.79-.7*ridge),4.)*river;
    vec3 base=mix(vec3(.021,.096,.129),vec3(.266,.053,.066),red);
    vec3 high=mix(vec3(.32,.463,.563),vec3(.805,.341,.233),red);
    float rim=seaFresnel(clamp(dot(N,V),0.,1.),.033);
    float shine=smoothstep(-.042,.39,-ridge);
    float deep=smoothstep(.09,1.44,edge);
    vec3 c=mix(base,high,clamp(.111+.084*swell.z+rim*.952+.21*shine,.0,.96));
    c+=vec3(.89,.42,.14)*sun*(.161+shine*.79);
    c+=vec3(.047,.084,.122)*exp(-abs(edge-.288))*.84;
    // A small reflection of the miniature, rippled independently of the sky.
    vec2 uv=mirror.xy/mirror.w*.5+.5+vec2(side*.123,ridge*.28);
    vec4 image=texture2D(reflection,clamp(uv,.001,.999));
    vec3 mirrored=image.rgb*vec3(.751,.767,.826)+vec3(.017,.023,.04);
    c=mix(c,mirrored,image.a*(.306+.402*rim+.186*(1.-deep)));
    c*=.72+.28*deep;
    vec2 boatlight=wake-cabin;
    c+=vec3(1.,.431,.094)*(.20+shine)*(
      glimmer(boatlight+vec2(side*.84,-.59),.53,.978)
      +glimmer(p-dock.xz+vec2(side*.448,-.273),.531,.829));
    vec4 lace=texture2D(foam,p*.291+vec2(.025,-.079)*time+.071*slope);
    float broken=.241*sin(edge*8.-time*2.+slope.x*4.);
    float fringe=(1.-smoothstep(.07,.99,edge+.136*swell.z))*(.821+broken);
    float white=max((1.-smoothstep(.018,.32,hull))*.655,fringe);
    white=max(white,smoothstep(.157,.295,world.y+.052*swell.z)*.67);
    vec3 crest=mix(vec3(.649,.791,.795),vec3(.98,.723,.594),red);
    c=mix(c,crest,seaFoam(lace,white)*.865);
    c=mix(c,crest,trail*(.25+.6*lace.r));
    float distanceFade=smoothstep(horizon-.027,horizon+.296,away);
    float shore=1.-smoothstep(1.1,4.14,min(edge,hull));
    // Feather into the far, painted water. Leave no hard tile boundary
    // when looking across the quay from very low down.
    float extent=1.-smoothstep(20.,26.,max(abs(p.x),abs(p.y)));
    gl_FragColor=vec4(c,max(distanceFade*.974,shore)*extent);
  }`;

/** The sea round the island, with its mirror. It fades into the painted sea behind the canvas. */
export function makeTide(time, quality) {
  const fine = FINE[quality.tier] ?? FINE.high;
  const mirror = new THREE.WebGLRenderTarget(...fine.mirror), below = new THREE.PerspectiveCamera();
  const uniforms = {
    time, waves: { value: waveTile() }, foam: { value: foamTile() },
    reflected: { value: new THREE.Matrix4() }, reflection: { value: mirror.texture },
    eclipse: { value: .12 }, horizon: { value: .39 }, yaw: { value: 0 },
    stacks: { value: rocks.map(([x, z, , w, d]) => new THREE.Vector4(x, z, w + .233, d + .211)) },
    boat: { value: new THREE.Vector4() }, hullSize: { value: new THREE.Vector2(1.563, .52) }, cabin: { value: new THREE.Vector2(-.69, .04) },
    dock: { value: new THREE.Vector3(jetty[0] - .34, jetty[1], jetty[2]) },
  };
  const water = new THREE.Mesh(new THREE.PlaneGeometry(54, 54, fine.cuts, fine.cuts).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({ uniforms, vertexShader: vertex, fragmentShader: fragment, transparent: true, depthWrite: true, side: THREE.FrontSide }));
  water.renderOrder = -2;
  const up = new THREE.Vector3(0, 1, 0), clip = new THREE.Vector4(), plane = new THREE.Plane(), corner = new THREE.Vector4();
  let last = -100;
  return {
    water,
    /** Fit the foam and the light on the water to the ship now lying there. */
    float({ object, lantern }) {
      const size = new THREE.Box3();
      object.updateMatrixWorld();
      object.traverse((o) => { if (o.isMesh && o.visible) { o.geometry.boundingBox ?? o.geometry.computeBoundingBox(); size.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld).applyMatrix4(object.matrixWorld.clone().invert())); } });
      // (The bowsprit and the yards reach well past the planks at the waterline.)
      const long = object.userData.waterline ?? [(size.max.x - size.min.x) * .37, (size.max.z - size.min.z) * .39];
      uniforms.hullSize.value.set(...long);
      uniforms.cabin.value.set(lantern?.[0] ?? -.69, lantern?.[2] ?? .04);
    },
    /** Move the foam with her. `way` is how fast she still goes, 0 to 1. */
    follow(object, way) { uniforms.boat.value.set(object.position.x, object.position.z, object.rotation.y, way); },
    /** Where the painted sun and the painted edge of the sea lie on the canvas. */
    sky(sun, line) { uniforms.eclipse.value = sun; uniforms.horizon.value = line; },
    /** Look in the mirror again if the view has changed, or it has been long enough for the ship to bob. */
    reflect(renderer, scene, camera, centre, yaw, moved, tier) {
      uniforms.yaw.value = yaw;
      const pace = FINE[tier.tier] ?? FINE.high, since = time.value - last;
      if (since >= 0 && since < (moved ? pace.moving : pace.still)) return;
      last = time.value;
      below.copy(camera);
      below.position.y *= -1;
      below.up.set(0, -1, 0);
      below.lookAt(centre[0], -centre[1], centre[2]);
      below.updateMatrixWorld();
      uniforms.reflected.value.multiplyMatrices(below.projectionMatrix, below.matrixWorldInverse);
      // Only what is over the water can be seen in it: bring the near side of the view up to the surface.
      plane.set(up, .03).applyMatrix4(below.matrixWorldInverse);
      clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
      const p = below.projectionMatrix.elements;
      corner.set((Math.sign(clip.x) + p[8]) / p[0], (Math.sign(clip.y) + p[9]) / p[5], -1, (1 + p[10]) / p[14]);
      clip.multiplyScalar(2 / clip.dot(corner));
      p[2] = clip.x; p[6] = clip.y; p[10] = clip.z + 1; p[14] = clip.w;
      water.visible = false;
      renderer.setRenderTarget(mirror);
      renderer.render(scene, below);
      renderer.setRenderTarget(null);
      water.visible = true;
    },
    /** Let the mirror's memory go. The next look makes it again. */
    rest() { mirror.dispose(); last = -100; },
    dispose() { mirror.dispose(); },
  };
}
