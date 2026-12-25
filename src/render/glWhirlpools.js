/** The whirlpools on the sailing map: the twelve on the chart, and the Black Abyss between the pillars. The sea's own
 * mesh is drawn down under each (reachTide.js), and this lays the turning water over it: a fine round sheet with the
 * same hollow, made of the sea's own waves, foam and light, and faded into the sea at its rim.
 * How the foam and the ripples are carried round is whirlpool.js `poolStream`. */
import * as T from '../vendor/three.module.min.js';
import { FOG } from '../world/mapMemory.js';
import { lin } from './glKit.js';
import { COAST_WATER } from './coastStyle.js';
import { reachSheen, reachSwell } from './reachTide.js';
import { SLOPE_RANGE, seaWaves } from './seaDetail.js';
import { beastUnder } from './leviathanWater.js';
import { PILLARS } from '../data/anchors.js';
import { footOf } from './glAbyss.js';
import { ABYSS, POOLS, REEL, RIM, RUSH, SLOW, STILL, poolShape, poolStream } from './whirlpool.js';

const tone=c=>new T.Vector3(...c.map(v=>lin(v*.85)));
const far=RIM.toFixed(2);

const vertexShader=`
attribute vec4 pool;
attribute vec2 mood;
uniform float uWaterTime, uStorm;
uniform vec4 uKeel;
varying vec2 vAt;
varying vec3 vWp;
varying vec4 vPool;
${poolShape}
${reachSwell}
void main() {
  // (vAt is as in a pool of size 1. vPool: which way it turns, its size, its veil and how far it has been stilled.)
  vAt=position.xz;
  vPool=vec4(pool.zw,mood);
  vec2 at=pool.xy+vAt*pool.w;
  float r=length(vAt);
  float swell=reachSwell(at,uWaterTime,uStorm,uKeel.xy)*smoothstep(${(RIM*.5).toFixed(2)},${far},r);
  vWp=vec3(at.x,swell+.03-poolHollow(r)*pool.w*(1.-mood.y),at.y);
  gl_Position=projectionMatrix*viewMatrix*vec4(vWp,1.);
}`;

const fragmentShader=`
uniform sampler2D uTideWaves, uTideFoam;
uniform float uWaterTime, uStorm, uWaterQ;
uniform vec4 uTide, uKeel;
uniform vec2 uPx, uHull;
uniform vec3 uSunDir, uWarm, uBg;
uniform vec3 sunLit, skyLit, groundLit, coldLit, coldDir;
uniform vec3 nearTone, farTone, deepTone;
// The feet of the pillars: where each stands, how wide, and the lane and age of the water that meets it.
uniform vec3 feet[3];
uniform vec2 meets[3];
varying vec2 vAt;
varying vec3 vWp;
varying vec4 vPool;
${poolShape}
${poolStream}
${seaWaves}
${beastUnder}
const float TAU=6.2831853;
const float REEL=${REEL.toFixed(2)};
struct Light { vec3 directDiffuse; vec3 indirectDiffuse; vec3 directSpecular; vec3 indirectSpecular; };

void main() {
  bool abyss=vPool.y>1.5;
  float still=vPool.w;
  float r=max(length(vAt),.02);
  vec2 out0=vAt/r, along=vec2(-out0.y,out0.x)*vPool.x;
  vec2 run=poolStream(vAt,vPool.x,abyss?${SLOW.toFixed(2)}:${RUSH.toFixed(2)});
  float lane=run.x, since=run.y, age=since+uWaterTime;
  vec2 across=(along+REEL*out0)/sqrt(1.+REEL*REEL);
  vec2 stream=(REEL*along-out0)/sqrt(1.+REEL*REEL);

  // (Lanes are counted whole, or the pattern would not meet itself. The abyss is wide enough for three times as many.)
  float many=abyss?3.:1.;
  vec4 wide=texture2D(uTideFoam,vec2(lane*(abyss?3.:2.)-.006*age,age*(abyss?.034:.055)));
  vec2 at=vec2(lane*6.*many+.05*wide.b,age*.13+.37);
  vec4 fine=texture2D(uTideFoam,at);
  vec4 rip=texture2D(uTideWaves,vec2(lane*5.*many,age*.17));
  vec2 s=(rip.xy*2.-1.)*${SLOPE_RANGE.toFixed(1)};

  float down=poolHollow(r)*(1.-still);
  float steep=(poolHollow(r-.04)-poolHollow(r+.04))/.08*(1.-still);
  float inside=smoothstep(${far},2.6,r);

  // Foam: drawn in along the arms, which turn slowly with the water, heaped where the slope breaks over and torn to
  // threads down the throat.
  float arm=.5+.5*sin(TAU*(abyss?5.:3.)*lane-uWaterTime*(abyss?.34:.62));
  float arms=smoothstep(.40,.92,wide.b*.50+fine.b*.30+arm*.28);
  float lip=r-(2.2+.5*(wide.b-.5));
  lip=exp(-lip*lip*2.6)*(1.-still);
  float cover=(.18+.56*arms)*smoothstep(${far},3.,r)*(1.-.62*still)+.42*lip*(.30+.70*wide.g);
  cover*=smoothstep(.25,1.6,r);
  float surf=0., shadow=1.;
  if(abyss) {
    cover*=.86;
    for(int i=0;i<3;i++) {
      vec2 d=vWp.xz-feet[i].xy;
      float wideAt=feet[i].z;
      // (Out from the stone, 1 at its faces: its corners are cut, as in reachAnchors.js.)
      vec2 q=abs(d)/wideAt;
      float off=max(max(q.x,q.y),(q.x+q.y)*.5988);
      // The current breaks on the stone, most on the side it comes from, and trails off down the lane it was in.
      float churn=(fine.r-.5)*.55+.07*sin(2.2*uWaterTime+off*9.);
      float lee=dot(d/max(length(d),.01),stream);
      surf=max(surf,(1.-smoothstep(1.,1.52-.20*lee,off+churn*.7))*(.84-.16*lee));
      float gone=meets[i].y-since;
      if(gone>0.) {
        float side=abs(fract(lane-meets[i].x+.5)-.5)*TAU*r*vPool.y/sqrt(1.+REEL*REEL);
        float spread=wideAt*(.62+.16*sqrt(gone));
        float trail=exp(-pow(side/spread,2.)*1.6)*.55+.60*exp(-pow((side-spread)/(.32*wideAt),2.));
        surf=max(surf,trail*exp(-gone*.11)*smoothstep(0.,1.2,gone)*(.25+.75*wide.g));
      }
      // Its long shadow, and the dark of the stone mirrored in the water before it.
      vec2 lay=vec2(dot(d,normalize(-uSunDir.xz)),dot(d,normalize(vec2(uSunDir.z,-uSunDir.x))));
      shadow*=1.-.46*smoothstep(1.25,.6,abs(lay.y)/wideAt+.22*(rip.z-.5))*smoothstep(-.4,.6,lay.x/wideAt)*exp(-max(0.,lay.x)*.10);
      vec2 toEye=normalize(cameraPosition.xz-feet[i].xy);
      vec2 lie=vec2(dot(d,toEye),dot(d,vec2(-toEye.y,toEye.x)));
      shadow*=1.-.62*smoothstep(1.15,.62,abs(lie.y+s.x*.35)/wideAt)*smoothstep(-.2,.7,lie.x/wideAt)*exp(-max(0.,lie.x)*.17);
    }
    cover=max(cover,surf);
  }
  cover=clamp(cover,0.,.84);
  // Torn into finer threads, so a thick arm is still broken water and not a band of paint.
  vec4 thread=uWaterQ>.5?texture2D(uTideFoam,vec2(lane*17.*many+.03*fine.b,age*.31)):vec4(.6);
  vec4 torn=vec4(fine.rg*(.44+.92*thread.rg),fine.ba);
  float wFoam=seaFoam(torn,cover);

  // The ripples are drawn out along the stream, so they lean across it. The foam stands up a little from the water.
  float lean=s.x*mix(.30,.17,smoothstep(.6,2.6,r));
  if(uWaterQ>.5) lean+=(texture2D(uTideFoam,at+vec2(.012,0.)).r-fine.r)*.9*cover;
  vec2 grad=out0*steep+(across*lean+stream*s.y*.03)*inside;
  vec3 wN=normalize(vec3(-grad.x,1.,-grad.y));

  // The water itself: the sea's own, thin and bright where it goes over the lip, darker the further down it is.
  vec3 c=mix(abyss?deepTone:farTone,nearTone,.24+.32*lip+.42*rip.z*rip.z)*(.44+.66*rip.z);
  c=mix(c,vec3(.006,.037,.075)*1.3+c*.36,uTide.z*.84);
  float dark=exp(-1.55*down);
  float thick=wFoam*(.50+.30*fine.g+.28*thread.r);

  // The ship darkens the water under her and wears a collar of foam, as she does out on the sea.
  if(uHull.x>0. && distance(vWp.xz,uKeel.xy)<3.) {
    vec2 delta=(vWp.xz-uKeel.xy)/uHull.x;
    float keel=length(vec2(dot(delta,uKeel.zw)*.92,dot(delta,vec2(-uKeel.w,uKeel.z))*1.92))+.10*(fine.r-.5);
    c*=.49+.51*smoothstep(.42,1.32,keel);
    thick=max(thick,(1.-smoothstep(.02,.16,abs(keel-.72)))*(.22+.5*fine.r));
  }
  vec4 beast=beastUnder(vWp.xz,s*.15,fine,uWaterTime);
  c+=vec3(.030,.105,.108)*beastGlow(vWp.xz)*(1.-beast.x);
  c*=1.-.94*beast.x;
  thick=max(thick,beast.z);
  c=mix(c,vec3(.72,.78,.75)*(.45+.55*dark),thick);

  // (The names the sea's own light goes by: its ripples, its waves and its swell.)
  vec4 tideWaves=vec4(s*.15,rip.z*2.-1.,.02), wv=vec4(0.,0.,1.7*rip.z-.55,0.), sw=vec4(0.);
  float sDry=0., sGloss=0.;
  Light reflectedLight;
  reflectedLight.directSpecular=reflectedLight.indirectSpecular=vec3(0.);
  vec3 totalEmissiveRadiance=vec3(0.);
  float shade=mix(.24,1.,dark);
  reflectedLight.directDiffuse=c*(sunLit*max(0.,dot(wN,uSunDir))+coldLit*max(0.,dot(wN,coldDir)))*shade;
  reflectedLight.indirectDiffuse=c*mix(groundLit,skyLit,.5+.5*wN.y)*shade;
  ${reachSheen}
  vec3 lit=reflectedLight.directDiffuse+reflectedLight.indirectDiffuse+totalEmissiveRadiance*shade;
  // Water this smooth and this steep shines: the low sun runs along one wall and the storm's light along the other.
  vec3 look=normalize(cameraPosition-vWp);
  vec3 toSun=normalize(look+uSunDir), toCold=normalize(look+coldDir);
  float wet=(1.-thick)*inside*mix(.10,1.,dark)*(.12+1.5*rip.z*rip.z);
  lit+=(sunLit*min(1.2,seaGlint(wN,toSun,.05)*.05)*.30+coldLit*min(1.2,seaGlint(wN,toCold,.05)*.05)*.42)*wet;
  lit+=beastTint()*beast.w*.16;
  lit*=shadow*smoothstep(.02,.62,r);

  if(abyss) {
    // What the chains hold down there glows red on the walls and on the foam that falls past it. Once it is dead a
    // cold light lies under still water.
    float ember=(.84+.05*uTide.y)*(1.+.14*sin(uWaterTime*.92));
    float throat=r-1.18-.10*(fine.r-.5);
    float glow=exp(-throat*throat*mix(9.,4.2,step(0.,throat)))+.16*exp(-max(0.,throat)*1.25)*step(0.,throat);
    lit=mix(lit*smoothstep(.55,1.35,r),lit,still);
    lit+=ember*(1.-still)*glow*(vec3(.50,.022,.045)*(.18+.75*rip.z*rip.z)+vec3(.95,.27,.26)*thick*.95);
    lit+=still*(vec3(.049,.18,.26)*(.20+.34*rip.z)*exp(-r*.30)+vec3(.14,.53,.62)*exp(-r*.62)*(.35+.3*rip.z));
  }

  float edge=smoothstep(${far},3.5,r+.9*(wide.b-.5));
  gl_FragColor=vec4(lit*uWarm,max(edge,wFoam*smoothstep(${far},4.4,r)));
  gl_FragColor.rgb=mix(gl_FragColor.rgb,uBg,vPool.z);
  #include <tonemapping_fragment>
  #include <encodings_fragment>
}`;

/** A round sheet, its rings closer together towards the middle, wound to face up. */
function sheet(rings=36,spokes=88) {
  const at=[0,0,0],index=[];
  for(let i=1;i<=rings;i++) {
    const r=RIM*(i/rings)**1.5;
    for(let j=0;j<spokes;j++) {
      const a=2*Math.PI*j/spokes;
      at.push(Math.cos(a)*r,0,Math.sin(a)*r);
    }
  }
  const ring=(i,j)=>i?1+(i-1)*spokes+j%spokes:0;
  for(let i=1;i<=rings;i++) for(let j=0;j<spokes;j++) {
    const a=ring(i-1,j),b=ring(i-1,j+1),c=ring(i,j),d=ring(i,j+1);
    if(i>1) index.push(a,b,c);
    index.push(b,d,c);
  }
  const geo=new T.InstancedBufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(at,3));
  geo.setIndex(index);
  return geo;
}

/** The lane and the age of the water that meets a stone in the abyss (as the shader counts them). */
function meeting({x,z}) {
  const r=Math.hypot(x,z)/ABYSS;
  return new T.Vector2((Math.atan2(z,x)+REEL*Math.log(r))/(2*Math.PI),REEL*r*r/(2*SLOW));
}

/** `frame.pools`: `[{x,z,spin,at}]`. The abyss needs no telling. */
export function createGlWhirlpools(scene,U) {
  let mesh,places,moods;
  function make() {
    const geo=sheet();
    const own=n=>new T.InstancedBufferAttribute(new Float32Array(POOLS*n),n).setUsage(T.DynamicDrawUsage);
    geo.setAttribute('pool',places=own(4));
    geo.setAttribute('mood',moods=own(2));
    const [sun,cold]=scene.children.filter(o=>o.isDirectionalLight), hemi=scene.children.find(o=>o.isHemisphereLight);
    const lights=Object.fromEntries(['sunLit','skyLit','groundLit','coldLit','coldDir'].map(k=>[k,{value:new T.Vector3()}]));
    const shared=Object.fromEntries(['uPools','uBeast','uWash','uTideWaves','uTideFoam','uWaterTime','uStorm','uWaterQ','uKeel','uHull','uTide','uPx','uSunDir','uWarm','uBg'].map(k=>[k,U[k]]));
    const {open,deep}=COAST_WATER;
    mesh=new T.Mesh(geo,new T.ShaderMaterial({vertexShader,fragmentShader,transparent:true,
      extensions:{derivatives:true},
      uniforms:{...shared,...lights,nearTone:{value:tone(open.near)},farTone:{value:tone(open.far)},deepTone:{value:tone(deep.far)},
        feet:{value:PILLARS.map(({x,z},i)=>new T.Vector3(x,z,footOf(i)))},meets:{value:PILLARS.map(meeting)}}}));
    mesh.frustumCulled=false;
    mesh.renderOrder=-4;
    // The day, a storm and the Wake move the scene's lights between frames.
    mesh.onBeforeRender=()=>{
      const put=(to,colour,power)=>to.value.set(colour.r,colour.g,colour.b).multiplyScalar(power);
      put(lights.sunLit,sun.color,sun.intensity);
      put(lights.coldLit,cold.color,cold.intensity);
      put(lights.skyLit,hemi.color,hemi.intensity);
      put(lights.groundLit,hemi.groundColor,hemi.intensity);
      lights.coldDir.value.copy(cold.position).normalize();
    };
    scene.add(mesh);
  }
  return frame=>{
    const {view,boat}=frame,near=[];
    if(boat) {
      // As far as the screen can reach from its middle, turned any way, with its far edge deeper than its near one.
      const reach=.62*Math.hypot(frame.width,2*frame.height)/view.size, k=view.zoom/view.size;
      for(const p of [{x:0,z:0,spin:1,size:ABYSS,still:!!boat.released},...frame.pools??[]]) {
        const d=Math.hypot(p.x-view.cam.x*k,p.z-view.cam.y*k)-RIM*(p.size??1);
        if(d<reach) near.push({...p,size:p.size??1,d});
      }
      near.sort((a,b)=>a.d-b.d);
      near.length=Math.min(near.length,POOLS);
    }
    U.uPools.value.forEach((v,i)=>{
      const p=near[i];
      if(p) v.set(p.x,p.z,p.still?STILL:p.spin,p.size);
      else v.set(0,0,0,1);
    });
    if(mesh) mesh.visible=!!near.length;
    if(!near.length) return;
    if(!mesh) make();
    near.forEach((p,i)=>{
      places.setXYZW(i,p.x,p.z,p.spin,p.size);
      moods.setXY(i,p.at && frame.fog?.stateAt(p.at)===FOG.REMEMBERED?.22:0,Number(!!p.still));
    });
    places.needsUpdate=moods.needsUpdate=true;
    mesh.geometry.instanceCount=near.length;
  };
}
