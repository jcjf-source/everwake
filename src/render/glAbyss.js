/** The reaches beyond sight. The horizon samples wind and spray in world
 * coordinates. It never queries a tile, a patrol or the fog memory. */
import * as T from '../vendor/three.module.min.js';
import { windTexture } from './reachWater.js';
import { waveTile, foamTile } from './seaDetail.js';
import { ANCHORS } from './reachSky.js';
import { obelisk } from './reachAnchors.js';
import { deepGate } from './deepGate.js';
import { PILLARS, chainsHeld } from '../data/anchors.js';
import { BASE_HEX_SIZE } from './camera.js';
import { createRng } from '../core/rng.js';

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

const unseen=air+`
void main(){
  vec2 uv=gl_FragCoord.xy/uPx;
  float t=uWaterTime;
  vec2 p=chart;
  vec4 a=texture2D(wind,p/71.-t*vec2(.003,.005));
  vec4 b=texture2D(wind,p.yx/22.+t*vec2(.006,-.011));
  vec4 c=texture2D(wind,p/12.-t*vec2(.018,.006));
  float bank=texture2D(wind,p*vec2(.0017,.0036)+t*vec2(.0009,-.0003)).b;
  float gust=smoothstep(.23,.82,.65*bank+.35*a.b);
  float wobble=sin(dot(p,vec2(.7,1.04))-t*.89+.9*a.b);
  vec2 slope=(a.rg-.5)*.48+(b.gr-.5)*.29+(c.rg-.5)*.19;
  float yaw=uv.x+.52*slope.x;
  float fire=exp(-7.5*abs(yaw-.235));
  float ice=exp(-6.7*abs(yaw-.8));
  float crest=smoothstep(.42,.84,.39*a.b+.34*b.b+.27*c.b+.12*wobble);
  float flare=(.16+.84*uv.y)*(.82+3.15*crest*crest);
  vec3 col=mix(vec3(.067,.042,.094),vec3(.206,.091,.132),.24+.6*crest+.14*wobble);
  col+=vec3(.178,.054,.024)*fire*flare;
  col+=vec3(.067,.083,.168)*ice*flare*(.8+.41*uTide.w);
  vec3 fog=mix(vec3(.075,.067,.125),vec3(.243,.182,.267),uv.y);
  fog+=vec3(.18,.011,.007)*fire+vec3(.045,.069,.135)*ice;
  fog+=.058*(a.b-.5)+.04*wobble;
  col=mix(col,fog,.27+.53*gust);
  col*=1.-.19*uStorm;
  col=mix(col,col*vec3(.78,1.22,1.21)+vec3(.0,.072,.076)+vec3(.065,.126,.04)*fire,uTide.z);
  gl_FragColor=vec4(col,1.);
}`;

// A whirlpool several nautical miles across. Advect the wind coordinates
// round the lip. The eddies wind faster in the throat than at the rim.
// Lighting uses two scales of the moving wave field, also used on deck.
const eye=air+`
uniform vec3 roots[3];
mat2 turn(float angle) {
  float s=sin(angle), c=cos(angle);
  return mat2(c,-s,s,c);
}
void main() {
  vec2 p=chart;
  float d=length(p);
  if (d>19.84) discard;
  float t=uWaterTime;
  float freed=uTide.y/6.;
  float calm=uTide.z;
  float pull=(1.-calm)*(.83+.24*freed);
  float slope=(1.-smoothstep(.9,16.,d))*pull;
  vec2 dir=p/max(.001,d);
  float spin=t*.21+.51*d*slope+.013*d*d;
  vec2 flow=turn(spin)*p;
  vec4 a=texture2D(wind,flow/25.+t*vec2(.003,-.014));
  vec4 b=texture2D(wind,flow.yx/9.7-t*vec2(.022,.002));
  vec4 c=texture2D(wind,p/3.46+vec2(-.094,-.06)*t);
  float wave=.54*a.b+.31*b.b+.15*c.b;
  float v=d+(wave-.5)*(.62+.64*slope);
  float radius=3.72+.86*freed+.13*sin(t*.92);
  float wall=v-radius;
  float fire=exp(-abs(wall)*.57)*pull;
  vec2 ripple=(a.rg-.5)*.43+(b.gr-.5)*.26+(c.rg-.5)*.17;
  float foam=smoothstep(.49,.8,wave)+smoothstep(.7,.88,c.a)*.47;
  float dark=smoothstep(.0,1.64,wall);
  vec3 sea=mix(vec3(.049,.017,.065),vec3(.323,.092,.147),wave);
  float teeth=sin(4.1*wall+t*1.35+6.*(turn(spin)*dir).x+wave*2.);
  sea+=vec3(.79,.023,.062)*(fire*(.43+.29*teeth+wave*.35));
  // A weak cold light below the surface once the creature is gone.
  sea=mix(sea,vec3(.049,.18,.26)*(.74+wave)+vec3(.14,.53,.62)*exp(-d*.14),calm);
  float chop=pow(clamp(.71+ripple.y,0.,1.),7.);
  float light=clamp(.5+.059*p.x+ripple.x,.05,1.);
  vec3 rays=mix(vec3(1.,.38,.14),vec3(.45,.62,1.)*(1.+.54*uTide.w),light);
  sea+=rays*(.04+chop*(.22+.62*foam+fire));
  sea+=vec3(1.,.44,.41)*fire*foam*(.64+.76*teeth);
  vec3 throat=vec3(.009,.004,.021)+vec3(.21,.006,.041)*exp(-abs(wall)*1.71)*chop;
  sea=mix(throat,sea,mix(dark,1.,calm));
  sea+=vec3(1.,.16,.19)*exp(-abs(wall-.26)*7.)*pull*(.31+.72*foam);
  // The stones throw long slashes of shadow, with breakers at their feet.
  for(int i=0;i<3;i++) {
    vec2 delta=p-roots[i].xy;
    float r=roots[i].z;
    vec2 along=mat2(.87,.49,-.49,.87)*delta;
    float shadow=length(vec2((along.x-4.)*.39,along.y));
    sea*=.41+.59*smoothstep(r*.61,r*1.07,shadow+wave*.66);
    float rim=length(delta)/r;
    float surf=1.-smoothstep(.86,1.84,rim+(wave-.5)*.66+.073*sin(2.2*t+rim*9.));
    float lace=1.-smoothstep(.04,.67,abs(rim-1.28+.27*(a.b-.5)));
    sea+=rays*surf*(foam+.13+.4*b.a);
    sea+=vec3(.54,.55,.65)*lace*lace*smoothstep(.39,.82,wave+c.b*.18);
  }
  float alpha=1.-smoothstep(16.4,19.8,d);
  gl_FragColor=vec4(sea,alpha);
}`;

const V=T.Vector3;

// Geometry shared with the first sight of the Reach. A broken cable
// hangs from its own ring, so an earlier victory is visible on return.
function ironCable(geometry,material,start,end,thick,cut) {
  const drop=start.clone().lerp(end,.46);
  drop.y-=Math.min(start.distanceTo(end)*.18,start.y*.32);
  if (cut) {
    end=start.clone().lerp(end,.102);
    end.y=start.y-3.62;
    drop.lerpVectors(start,end,.5);
    drop.x+=.27;
  }
  const curve=new T.QuadraticBezierCurve3(start,drop,end);
  const count=Math.ceil(curve.getLength()/(thick*.28));
  const cable=new T.InstancedMesh(geometry,material,count);
  const axis=new V(0,1,0);
  for(let k=0;k<count;k++) {
    const p=curve.getPointAt(k/count),q=curve.getPointAt((k+1)/count);
    const pitch=p.distanceTo(q);
    const aim=new T.Quaternion().setFromUnitVectors(axis,q.clone().sub(p).normalize());
    aim.multiply(new T.Quaternion().setFromAxisAngle(axis,.25+(k%2)*Math.PI/2));
    const m=new T.Matrix4().compose(p.lerp(q,.5),aim,new V(.42*pitch,.71*pitch,.45*pitch));
    cable.setMatrixAt(k,m);
    const light=cut?1:T.MathUtils.smoothstep(p.y,.02,2.22);
    cable.setColorAt(k,new T.Color().setScalar(light));
  }
  return cable;
}

function ironwork() {
  const group=new T.Group();
  const random=createRng(42623).next;
  const geometry=new T.TorusGeometry(1,.29,6,12);
  const metal=new T.MeshPhongMaterial({color:0x32202a,specular:0x543a39,shininess:27,flatShading:true});
  const stones=PILLARS.map(({x,z,height},i)=>{
    const model={...ANCHORS[i],x:0,z:-100};
    const {group:stone,hook,mark,ember}=obelisk(model,i,random);
    const scale=height/model.height;
    hook.sub(stone.position).multiplyScalar(scale);
    stone.position.set(x,0,z);
    stone.scale.setScalar(scale);
    group.add(stone);
    hook.add(stone.position);
    // A second inscription is visible when rounding the far side.
    const rear=mark.clone();
    rear.position.z*=-1;
    rear.rotation.y=Math.PI;
    rear.rotation.x=-mark.rotation.x;
    stone.add(rear);
    const radius=scale*model.radius;
    const cables=[];
    for(let j=0;j<2;j++) {
      const start=hook.clone();
      const shift=(j-.5)*radius*.58;
      start.x+=shift;
      const end=new V(x*.109+shift,-.42,z*.126);
      const taut=ironCable(geometry,metal,start,end,radius,false);
      const severed=ironCable(geometry,metal,start,end,radius,true);
      const ring=new T.Mesh(geometry,metal);
      ring.position.copy(start);
      ring.scale.setScalar(radius*.15);
      group.add(taut,severed,ring);
      cables.push({taut,severed});
    }
    return {ember,cables,root:new V(x,z,radius)};
  });
  let previous=-1;
  return {group,roots:stones.map(s=>s.root),release(chains){
    if(previous===chains) return;
    previous=chains;
    stones.forEach(({ember,cables},i)=>{
      const held=chainsHeld(chains,i);
      ember.color.setHex(held===2?0xff420a:held===1?0xff982a:0x537395);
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
    vertexShader:project,fragmentShader:source,uniforms,depthWrite:false,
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
    uTide:U.uTide,uPx:U.uPx,uStorm:U.uStorm};
  const fog=surface(uniforms,unseen,1100,-.41);
  fog.frustumCulled=false;
  scene.add(fog);
  let stones,vortex,gate;
  return (frame)=>{
    const {view,boat}=frame;
    fog.visible=!!boat;
    const distance=boat?Math.hypot(view.cam.x,view.cam.y)/BASE_HEX_SIZE:Infinity;
    const onScreen=boat && distance<Math.hypot(frame.width,frame.height)/view.size+46;
    if (!onScreen) {
      if (stones) stones.group.visible=vortex.visible=false;
      return;
    }
    if (!stones) {
      stones=ironwork();
      vortex=surface({...uniforms,roots:{value:stones.roots}},eye,40,.055);
      vortex.material.transparent=true;
      vortex.renderOrder=-3;
      scene.add(stones.group,vortex);
    }
    stones.group.visible=vortex.visible=true;
    stones.release(boat.chains);
    if (boat.released && !gate) {
      gate=deepGate(U.uWaterTime);
      gate.scale.setScalar(.014);
      stones.group.add(gate);
    }
    if (gate) gate.visible=boat.released;
  };
}
