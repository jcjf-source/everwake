/** The reaches beyond sight. The horizon samples wind and spray in world
 * coordinates. It never queries a tile, a patrol or the fog memory. */
import * as T from '../vendor/three.module.min.js';
import { windTexture } from './reachWater.js';
import { waveTile, foamTile, seaWaves } from './seaDetail.js';
import { ANCHORS } from './reachSky.js';
import { obelisk } from './reachAnchors.js';
import { deepGate } from './deepGate.js';
import { PILLARS, chainsHeld } from '../data/anchors.js';
import { BASE_HEX_SIZE } from './camera.js';
import { createRng } from '../core/rng.js';
import { NOISE } from './glKit.js';
import { sprayGeometry, sprayMaterial } from './rockyShore.js';
import { beastUnder } from './leviathanWater.js';
import { ABYSS, SLOW, hollow, poolShape, poolStream, wholeTurn } from './whirlpool.js';

const project=`
varying vec2 chart;
void main(){
  vec4 p=modelMatrix*vec4(position,1.);
  chart=p.xz;
  gl_Position=projectionMatrix*viewMatrix*p;
}`;

const air=`
uniform sampler2D wind;
uniform float uWaterTime;
uniform vec4 uTide;
uniform vec2 uPx;
uniform float uStorm;
varying vec2 chart;
`;

const unseen=air+poolStream+beastUnder+`
void main(){
  vec2 uv=gl_FragCoord.xy/uPx;
  float t=uWaterTime;
  vec2 p=chart;
  float d=length(p);
  // Down in the throat there is none. (It lies over the chains there, which hang lower than this sheet.)
  if(d<10.5 && uTide.z<.5) discard;
  // Near the abyss the mist is drawn in and round with the water.
  float drawn=(1.-uTide.z)*(1.-smoothstep(19.,44.,d));
  vec4 a=texture2D(wind,p/71.-t*vec2(.003,.005));
  vec4 b=texture2D(wind,p.yx/22.+t*vec2(.006,-.011));
  vec4 c=texture2D(wind,p/12.-t*vec2(.018,.006));
  if(drawn>0.) {
    vec2 run=poolStream(p*${(1/ABYSS).toFixed(5)},1.,${SLOW.toFixed(2)});
    float lane=run.x, age=run.y+t;
    a=mix(a,texture2D(wind,vec2(lane*4.,age*.021)),drawn);
    b=mix(b,texture2D(wind,vec2(lane*11.,age*.047+.4)),drawn);
    c=mix(c,texture2D(wind,vec2(lane*23.,age*.09)),drawn);
  }
  float bank=texture2D(wind,p*vec2(.0017,.0036)+t*vec2(.0009,-.0003)).b;
  float gust=smoothstep(.23,.82,.65*bank+.35*a.b);
  float wobble=sin(dot(p,vec2(.7,1.04))-t*.89+.9*a.b)*(1.-drawn);
  vec2 slope=(a.rg-.5)*.48+(b.gr-.5)*.29+(c.rg-.5)*.19;
  float yaw=uv.x+.52*slope.x;
  float fire=exp(-7.5*abs(yaw-.235));
  float ice=exp(-6.7*abs(yaw-.8));
  float crest=smoothstep(.42,.84,.39*a.b+.34*b.b+.27*c.b+.12*wobble);
  float flare=(.16+.84*uv.y)*(.82+3.15*crest*crest);
  vec3 col=mix(vec3(.067,.042,.094),vec3(.206,.091,.132),.24+.6*crest+.14*wobble);
  col=mix(col,vec3(.105,.018,.047)+vec3(.21,.045,.080)*crest,.8*drawn);
  col+=vec3(.178,.054,.024)*fire*flare;
  col+=vec3(.067,.083,.168)*ice*flare*(.8+.41*uTide.w);
  vec3 fog=mix(vec3(.075,.067,.125),vec3(.243,.182,.267),uv.y);
  fog+=vec3(.18,.011,.007)*fire+vec3(.045,.069,.135)*ice;
  fog+=.058*(a.b-.5)+.04*wobble;
  col=mix(col,fog,(.27+.53*gust)*(1.-.86*drawn));
  // The Leviathan passes under what is not charted too, and is felt there as far.
  vec4 beast=beastUnder(p,slope*.5,vec4(b.b,c.b,a.b,1.),t);
  col*=1.-.72*beast.x;
  col+=vec3(.05,.42,.37)*beast.y+beastTint()*beast.w*.34+vec3(.16,.12,.17)*beast.z;
  col*=1.-.19*uStorm;
  col=mix(col,col*vec3(.78,1.22,1.21)+vec3(.0,.072,.076)+vec3(.065,.126,.04)*fire,uTide.z);
  gl_FragColor=vec4(col,1.);
}`;

// The pillars are painted as they are behind the quay at Lantern Isle (seaSkyline.js `pillar`): a dark face, rust on
// the side towards the eclipse and slate on the side towards the storm, a band of brown iron and black chains. The
// colours go by how a face is turned to us, so they hold from every side. They are the painting's own, straight to the screen.
const paint=`
uniform vec4 uTide;
varying vec3 vWp;
vec3 facing() {
  vec3 n=normalize(cross(dFdx(vWp),dFdy(vWp)));
  return dot(n,cameraPosition-vWp)<0.?-n:n;
}
float across(vec3 n) { return dot(n,vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0])); }
`;
const stonePaint=`
attribute vec3 part;
varying vec3 vWp;
varying vec3 vPart;
varying vec2 vRound;
void main() {
  vPart=part;
  vRound=position.xz;
  vec4 p=modelMatrix*vec4(position,1.);
  vWp=p.xyz;
  gl_Position=projectionMatrix*viewMatrix*p;
}`;
const stoneFace=paint+`
uniform sampler2D uTideFoam;
uniform float uWaterTime;
varying vec3 vPart;
varying vec2 vRound;
${poolShape}
${wholeTurn}
${seaWaves}
void main() {
  vec3 n=facing();
  float x=across(n), left=smoothstep(.14,.58,-x), right=smoothstep(.14,.58,x), cap=smoothstep(.22,.5,n.y);
  float light=smoothstep(.70,1.16,vPart.z), iron=vPart.x;
  vec3 stone=mix(vec3(.088,.080,.125),vec3(.125,.108,.140),light);
  stone=mix(stone,mix(vec3(.300,.150,.158),vec3(.398,.206,.205),light),left);
  stone=mix(stone,mix(vec3(.182,.166,.252),vec3(.270,.256,.372),light),right);
  stone=mix(stone,mix(vec3(.105,.098,.128),mix(vec3(.330,.200,.185),vec3(.190,.180,.250),step(0.,x)),max(left,right)),cap);
  vec3 band=mix(vec3(.268,.176,.208),vec3(.318,.212,.244),light);
  band=mix(band,vec3(.475,.290,.236),left);
  band=mix(band,vec3(.318,.294,.344),right);
  band=mix(band,vec3(.560,.430,.415),cap);
  band=mix(band,vec3(.082,.060,.106),smoothstep(-.12,-.4,n.y));
  vec3 c=mix(stone,band,iron);
  // A thread of light down each edge.
  float edge=min(vPart.y,1.-vPart.y), px=fwidth(vPart.y);
  float thread=1.-smoothstep(.4*px,1.5*px,edge);
  c+=thread*(1.-iron)*(vec3(1.,.50,.27)*.20*left+vec3(.67,.706,1.)*(.30+.22*uTide.w)*right);
  c+=vec3(.10,.12,.22)*uTide.w*right*.45;
  // Wet and dark at the foot, with the light of the broken water on it, and white where the sea runs up the stone.
  float up=vWp.y-.03+poolHollow(length(vWp.xz)*${(1/ABYSS).toFixed(5)})*${ABYSS.toFixed(2)}*(1.-uTide.z);
  c=mix(c,c*.6+vec3(.130,.150,.225)*(.62+.3*uTide.w),exp(-max(0.,up)*.75)*.85);
  float turn=wholeTurn(vRound);
  float climb=(.16+.95*pow(texture2D(uTideFoam,vec2(turn*3.,uWaterTime*.033)).b,2.))*(1.-.7*uTide.z);
  vec4 torn=texture2D(uTideFoam,vec2(turn*8.,up*.23+uWaterTime*.047));
  c=mix(c,vec3(.690,.645,.705)*(.72+.4*torn.g),.92*seaFoam(torn,clamp(1.02-up/climb,0.,1.)));
  c=mix(c,c*vec3(.86,1.05,1.12)+vec3(.0,.03,.04),uTide.z);
  gl_FragColor=vec4(c,1.);
}`;
const chainPaint=`
varying vec3 vWp;
varying float vLit;
void main() {
  vLit=instanceColor.r;
  vec4 p=modelMatrix*instanceMatrix*vec4(position,1.);
  vWp=p.xyz;
  gl_Position=projectionMatrix*viewMatrix*p;
}`;
const chainFace=paint+`
varying float vLit;
void main() {
  vec3 n=facing();
  float x=across(n);
  vec3 c=vec3(.070,.052,.086)+vec3(.050,.034,.050)*smoothstep(-.2,.5,n.y);
  c=mix(c,vec3(.520,.420,.430),smoothstep(.78,.95,dot(vec2(-x,n.y),vec2(.5,.866)))*.9);
  // The last of it hangs in the light of the throat, and then in the dark.
  float deep=1.-vLit;
  c+=vec3(.42,.040,.060)*smoothstep(.12,.6,deep)*smoothstep(.25,-.6,n.y)*(1.-uTide.z);
  c*=1.-smoothstep(.52,.93,deep);
  gl_FragColor=vec4(c,1.);
}`;
const painted=(U,vertexShader,fragmentShader)=>new T.ShaderMaterial({vertexShader,fragmentShader,side:T.DoubleSide,
  extensions:{derivatives:true},uniforms:{uTide:U.uTide,uTideFoam:U.uTideFoam,uWaterTime:U.uWaterTime,uPools:U.uPools}});

// The seal's glow on the stone round it.
const emberGlow=(U,index)=>new T.ShaderMaterial({transparent:true,depthWrite:false,
  uniforms:{uWaterTime:U.uWaterTime,held:{value:1}},
  vertexShader:'varying vec2 at; void main(){ at=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader:`uniform float uWaterTime,held; varying vec2 at;
    void main(){
      float r=min(1.,length(at));
      float a=mix(mix(.88,.39,min(1.,r/.24)),0.,smoothstep(.0,1.,(r-.24)/.76));
      gl_FragColor=vec4(.89,.227,.082,a*held*(.42+.08*sin(uWaterTime*1.3+${index}.)));
    }`});

const V=T.Vector3;

// Geometry shared with the first sight of the Reach. A broken cable
// hangs from its own bolt, so an earlier victory is visible on return.
function ironCable(geometry,material,start,end,thick,sag,cut) {
  const drop=start.clone().lerp(end,.5);
  drop.y-=(start.y-end.y)*sag;
  if (cut) {
    end=start.clone().lerp(end,.07);
    end.y=start.y-3.9;
    drop.lerpVectors(start,end,.5);
    drop.x+=.27;
  }
  const curve=new T.QuadraticBezierCurve3(start,drop,end);
  const count=Math.min(cut?9:Infinity,Math.ceil(curve.getLength()/(thick*.27)));
  const cable=new T.InstancedMesh(geometry,material,count);
  const axis=new V(0,1,0);
  for(let k=0;k<count;k++) {
    const p=curve.getPointAt(k/count),q=curve.getPointAt((k+1)/count);
    const pitch=p.distanceTo(q);
    const aim=new T.Quaternion().setFromUnitVectors(axis,q.clone().sub(p).normalize());
    aim.multiply(new T.Quaternion().setFromAxisAngle(axis,.25+(k%2)*Math.PI/2));
    const m=new T.Matrix4().compose(p.lerp(q,.5),aim,new V(.47*pitch,.78*pitch,.47*pitch));
    cable.setMatrixAt(k,m);
    // How far it is out of the throat.
    const light=cut?1:T.MathUtils.smoothstep(p.y,-3.1,1.6);
    cable.setColorAt(k,new T.Color().setScalar(light));
  }
  cable.frustumCulled=false;
  return cable;
}

/** The water that is thrown up at the foot of each pillar, most of it on the side the current comes from. */
function breakers(U) {
  const each=7,turned=new T.Object3D();
  const spray=new T.InstancedMesh(sprayGeometry(createRng(2607).next),sprayMaterial(U,NOISE),each*PILLARS.length);
  PILLARS.forEach(({x,z},i)=>{
    const wide=footOf(i),from=Math.atan2(z,x)-Math.PI/2+.3;
    for(let j=0;j<each;j++) {
      const a=from+(j/(each-1)-.5)*4.4;
      const at={x:x+Math.cos(a)*wide,z:z+Math.sin(a)*wide};
      turned.position.set(at.x,-hollow(Math.hypot(at.x,at.z),ABYSS),at.z);
      turned.rotation.y=-a;
      turned.scale.setScalar(1.5+.5*Math.cos(a-from));
      turned.updateMatrix();
      spray.setMatrixAt(i*each+j,turned.matrix);
    }
  });
  spray.frustumCulled=false;
  spray.renderOrder=2;
  return spray;
}

/** How wide each pillar is at the water. */
export const footOf=i=>PILLARS[i].height/ANCHORS[i].height*ANCHORS[i].radius;
const seal=hex=>new T.Color(hex).convertSRGBToLinear();
const SEALS=[seal('#8297bd'),seal('#ff6528'),seal('#ffb262')];

function ironwork(U) {
  const group=new T.Group();
  const random=createRng(42623).next;
  const geometry=new T.TorusGeometry(1,.33,7,14);
  const stoneMat=painted(U,stonePaint,stoneFace),chainMat=painted(U,chainPaint,chainFace);
  const disc=new T.CircleGeometry(1,24);
  const stones=PILLARS.map(({x,z,height},i)=>{
    const model={...ANCHORS[i],x:0,z:-100};
    const scale=height/model.height, radius=footOf(i);
    // (The water stands lower on the side towards the middle.)
    const {group:stone,mark,ember,rim}=obelisk(model,i,random,-2/scale);
    stone.position.set(x,0,z);
    stone.scale.setScalar(scale);
    // They look out over the quay, as they are painted, each turned a little to the middle.
    stone.rotation.y=[.10,0,-.10][i];
    for(const o of stone.children) if(o.isMesh) {
      o.material.dispose();
      o.material=stoneMat;
    }
    const cut=mark.children[0].material;
    cut.color.copy(seal('#130b15'));
    cut.toneMapped=ember.toneMapped=false;
    const glow=new T.Mesh(disc,emberGlow(U,i));
    glow.scale.setScalar(model.radius*.94);
    glow.position.z=-1.5;
    mark.add(glow);
    group.add(stone);
    // A second inscription is visible when rounding the far side.
    const rear=mark.clone();
    rear.position.z*=-1;
    rear.rotation.y=Math.PI;
    rear.rotation.x=-mark.rotation.x;
    stone.add(rear);
    stone.updateMatrixWorld();
    // They hang from the bolts on the side towards the throat, clear of the stone. Of two seen one behind the other,
    // the nearer hangs slacker, so both are seen, and is the first to part.
    const out=[new V(1,0,0),new V(0,0,1),new V(-1,0,0)][i],along=new V(Math.abs(out.z),0,Math.abs(out.x));
    const away=Math.hypot(x,z),over=new V(-z/away,0,x/away),hand=Math.sign(over.dot(along));
    const cables=[];
    for(let j=0;j<2;j++) {
      const side=j-.5;
      const start=stone.localToWorld(out.clone().multiplyScalar(rim+model.radius*.10)
        .addScaledVector(along,side*.86*rim).setY(model.collar));
      const end=new V(x*.05,-3.4,z*.05).addScaledVector(over,hand*side*1.3);
      const sag=.21+side*.2*Math.abs(out.x);
      const taut=ironCable(geometry,chainMat,start,end,radius,sag,false);
      const severed=ironCable(geometry,chainMat,start,end,radius,sag,true);
      group.add(taut,severed);
      cables.push({taut,severed});
    }
    return {ember,glow:glow.material.uniforms.held,cables};
  });
  const spray=breakers(U);
  group.add(spray);
  let previous=-1;
  return {group,spray,release(chains){
    if(previous===chains) return;
    previous=chains;
    stones.forEach(({ember,glow,cables},i)=>{
      const held=chainsHeld(chains,i);
      ember.color.copy(SEALS[held]);
      glow.value=held?1:0;
      cables.forEach(({taut,severed},j)=>{
        taut.visible=j<held;
        severed.visible=!taut.visible;
      });
    });
  }};
}

// A single plane, just under the last known water. Draw after opaque
// ground, so on a close view the depth test rejects the entire sheet.
function surface(uniforms,source,width,y) {
  const mesh=new T.Mesh(new T.PlaneGeometry(width,width),new T.ShaderMaterial({
    vertexShader:project,fragmentShader:source,uniforms,depthWrite:false,extensions:{derivatives:true},
  }));
  mesh.rotation.x=-Math.PI/2;
  mesh.position.y=y;
  mesh.renderOrder=20;
  return mesh;
}

export function createGlAbyss(scene,U) {
  U.uTideWaves.value||=waveTile();
  U.uTideFoam.value||=foamTile(); // (the harbour's beaches may have it already)
  const uniforms={wind:{value:windTexture()},uWaterTime:U.uWaterTime,
    uTide:U.uTide,uPx:U.uPx,uStorm:U.uStorm,uBeast:U.uBeast,uWash:U.uWash};
  const fog=surface(uniforms,unseen,1100,-.41);
  fog.frustumCulled=false;
  scene.add(fog);
  let stones,gate;
  return (frame)=>{
    const {view,boat}=frame;
    fog.visible=!!boat;
    const distance=boat?Math.hypot(view.cam.x,view.cam.y)/BASE_HEX_SIZE:Infinity;
    const onScreen=boat && distance<Math.hypot(frame.width,frame.height)/view.size+46;
    if (!onScreen) {
      if (stones) stones.group.visible=false;
      return;
    }
    if (!stones) {
      stones=ironwork(U);
      scene.add(stones.group);
    }
    stones.group.visible=true;
    stones.release(boat.chains);
    // (Held still, the water throws none up.)
    stones.spray.visible=!boat.released && U.uWaterQ?.value>0;
    if (boat.released && !gate) {
      gate=deepGate(U.uWaterTime);
      gate.scale.setScalar(.014);
      stones.group.add(gate);
    }
    if (gate) gate.visible=boat.released;
  };
}
