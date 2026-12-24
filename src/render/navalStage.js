/**
 * Close-range sculptures of the things that break the surface. A single
 * transparent stage serves every fight. Both the body and its reflection
 * meet the swell at the same point as the painted fallback.
 */
import * as T from '../vendor/three.module.min.js';
import { SEA_BEASTS, seaBeast } from './seaBeasts.js';
import { RAIDERS, shipPlan } from './shipPlans.js';
import { tallShip } from './tallShips.js';
import { signalModel } from './signalModels.js';
import { shorePortrait } from './shoreSight.js';
import { strikeStage } from './freeCanvas.js';
import { stageAhead } from './linkAhead.js';

const {sin,cos,PI}=Math;
const WIDTH=350, ABOVE=220, HEIGHT=260;
// Position in the sculpture, reach of the light and its colour.
const organs={
  reef:[-120,72,10,34,0xff641e],
  eel:[-56,72,30,49,0x24d8ff],
  kraken:[0,29,53,39,0xff3109],
  hydra:[-27,79,49,24,0x9dff1b],
  siren:[0,43,43,52,0xc963ff],
  leviathan:[0,72,79,69,0xff2c09],
};
const vertexShader=`
attribute vec4 aFlex;
attribute vec3 color;
attribute float aGlow;
attribute vec2 aMat;
uniform float uTime, uWind;
varying vec3 vNormal, vView, vPoint, vColour, vMat;
void main() {
  vec3 p = position;
  vec3 n = normal;
  if(aFlex.w < -80.) {
    float a = uTime*aFlex.z;
    mat2 turn = mat2(cos(a),sin(a),-sin(a),cos(a));
    p.xy = aFlex.xy + turn*(p.xy-aFlex.xy);
    n.xy = turn*n.xy;
  } else {
    p += uWind*sin(uTime*1.58+aFlex.w)*aFlex.xyz;
  }
  vPoint = p;
  vColour = color;
  vNormal = normalMatrix * n;
  vMat = vec3(aMat, aGlow);
  vView = (modelViewMatrix*vec4(p,1.)).xyz;
  gl_Position = projectionMatrix*vec4(vView,1.);
}`;

const fragmentShader=`
varying vec3 vNormal, vView, vPoint, vColour, vMat;
uniform float uTime, uFlash, uHurt;
uniform vec4 uLight;
uniform vec3 uTint;
float hash(vec2 p) {
  vec3 v = fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
  v += dot(v, v.yzx + 31.12);
  return fract((v.x+v.y)*v.z);
}
float noise(vec2 p) {
  vec2 i=floor(p), f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x),
             mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y);
}
void main() {
  vec3 p=vPoint;
  float water = 1.55*sin(p.x*.089+p.z*.066+uTime*2.3)
    + .67*cos(p.x*.17-uTime*3.6+p.z*.1) + .41*sin(p.x*.37+uTime*3.3);
  // Water cuts the actual turning, pitching mesh in camera space.
  // Lowering the beast reveals the tips of its spines last.
  if (vView.y<water) discard;
  vec3 n=normalize(vNormal);
  vec3 plane=normalize(cross(dFdx(vView),dFdy(vView)));
  n=normalize(mix(n.z<0. ? -n : n,plane,.27));
  // Light rakes across broken scales from the eclipse and from the squall.
  vec2 uv=p.xy+vec2(.33,.75)*p.z;
  float grain = noise(uv*.39)-.5;
  float fleck = smoothstep(.54,.9,noise(uv*.69)+grain*.47);
  float edge = pow(max(0.,1.-n.z),2.);
  vec3 sun = normalize(vec3(-.84,.59,-.19));
  vec3 cold = normalize(vec3(.5,.72,.18));
  vec3 copper = vec3(1.,.48,.22);
  vec3 blue = vec3(.56,.84,1.);
  vec3 sky = blue*(.55+.45*uFlash);
  float rough=vMat.x, metal=vMat.y;
  float left = max(0.,dot(n,sun)), right = max(0.,dot(n,cold));
  float key = max(0.,dot(n,normalize(vec3(-.38,.89,.45))));
  vec3 paint = vColour*(.94+.33*grain+.15*fleck);
  if(rough>.82) {
    // The sail is translucent along its ridges. The weave gives way to
    // broader folds as the camera moves back.
    float cloth = sin(p.x*.39+p.z*.14+p.y*.09);
    paint = vColour*(.99+.05*cloth+.11*grain+.03*fleck);
  }
  vec3 c = paint*(vec3(.37,.37,.41)+key*.72+copper*left*.58+sky*right*.68);
  c += (.41*sky*right*right+.72*copper*left*left)*edge;
  vec3 r = reflect(vec3(0.,0.,-1.),n);
  float focus = mix(76.,9.,rough);
  vec3 shine = copper*pow(max(0.,dot(r,sun)),focus) + sky*pow(max(0.,dot(r,cold)),focus);
  c += shine*(.71+.41*fleck)*(1.+metal)*(1.-.91*smoothstep(.56,.89,rough));
  if(rough>.82) c = c*.91 + paint*(.28*abs(dot(n,sun))+.16);
  c += metal*(paint*(.8*key+edge)-vec3(.07));
  c += (1.-smoothstep(0.,30.,vView.y-water))*vec3(.16,.039,.027);
  c = mix(c,vec3(.93,.79,.68),1.-smoothstep(.04,1.9,vView.y-water));
  float pulse = .5+.5*sin(uTime*2.5-p.x*.061+p.y*.024);
  c = mix(c, vColour*(1.04+.3*pulse)+vec3(.12,.08,.06)*n.z, vMat.z);
  float light=max(0.,1.-distance(uLight.xyz,p)/max(1.,uLight.w));
  c += uTint*light*light*(.94+.19*sin(uTime*3.4))*(.9-.66*vMat.z);
  c += uHurt*vec3(1.,.46,.14)*(.21+.70*edge+.31*key);
  gl_FragColor=vec4(c,1.);
}`;

const context=()=>document.createElement('canvas').getContext('webgl2',{alpha:true,antialias:true});
function build(context) {
  if(!context) return null;
  const {canvas}=context;
  const renderer=new T.WebGLRenderer({canvas,context});
  const scene=new T.Scene();
  const camera=new T.OrthographicCamera(-WIDTH/2,WIDTH/2,ABOVE,ABOVE-HEIGHT,1,900);
  camera.position.z=450;
  const target=new T.Vector4(), tint=new T.Color(), centre=new T.Vector3();
  const uniforms={uTime:{value:0},uFlash:{value:0},uHurt:{value:0},uWind:{value:1},uLight:{value:target},uTint:{value:tint}};
  const material=new T.ShaderMaterial({uniforms,vertexShader,fragmentShader,side:T.DoubleSide});
  material.defaultAttributeValues.aFlex=[0,0,0,0];
  const meshes=new Map();
  function draw(width,{kind,portrait,signal,t,phase,flash=0,hit=0,plan,turn=1,angle=.29,listing=0,wind=1,bearing=0,depth=0,crest=0}) {
    const w=Math.max(384,Math.min(1424,Math.ceil(width/32)*32));
    if (w!==canvas.width) renderer.setSize(w,Math.ceil(w*HEIGHT/WIDTH),false);
    const key=signal?signal.id:portrait?'shore:'+portrait:plan?.key??(kind==='leviathan'?kind+phase:kind);
    let mesh=meshes.get(key);
    if(!mesh) {
      const geometry=signal?signalModel(signal.model,signal.sea,true):portrait?shorePortrait(portrait):plan?tallShip(plan):seaBeast(kind,phase);
      mesh=new T.Mesh(geometry,material);
      // A new loadout has a different silhouette. Release old fittings
      // after browsing two yards rather than keeping every combination.
      if(meshes.size>=16) {
        const oldest=meshes.keys().next().value;
        meshes.get(oldest).geometry.dispose();
        meshes.delete(oldest);
      }
    } else meshes.delete(key);
    meshes.set(key,mesh);
    uniforms.uTime.value=t;
    uniforms.uFlash.value=flash;
    uniforms.uHurt.value=hit;
    uniforms.uWind.value=plan?wind:1;
    const source=signal?mesh.geometry.userData.lamp:plan ? mesh.geometry.userData.lights[0] : kind==='leviathan' && phase!==3 ? null : organs[kind];
    if (source) {
      target.fromArray(source);
      tint.setHex(source[4]);
    } else target.set(0,-400,0,0);
    if (signal) {
      const yaw=signal.model==='skiff'?1.08:signal.model==='gate'?-.25:-.6;
      mesh.rotation.set(.14+.025*sin(t*1.52),yaw+.12*sin(t*.59),.04*sin(t*1.31),'XYZ');
      mesh.position.y=1.3*sin(t*1.3);
    } else if (portrait) {
      mesh.rotation.set(.036,-1.05+bearing+.09*sin(t*.59),0,'XYZ');
      mesh.position.y=-1;
    } else if (plan) {
      const tack=turn<.5?1:-1;
      mesh.scale.z=tack;
      mesh.rotation.set(.147+.013*sin(t*1.32),-angle-(PI-2*angle)*turn,.021*sin(t)-listing*.055-.034*hit,'XYZ');
      mesh.position.y=.83*sin(t*1.26)-listing*2;
    } else {
      const broadside=kind==='reef'||kind==='eel';
      mesh.rotation.set(.11+.025*sin(t*1.42),(broadside ? .19 : 0)+bearing+.075*sin(t*.81),-.055*hit,'XYZ');
      mesh.position.y=1.5*sin(t*1.24)+4*hit;
    }
    mesh.position.y-=depth*(mesh.geometry.boundingBox.max.y+18);
    mesh.rotation.x-=crest*(plan?.075:.165);
    scene.add(mesh);
    renderer.render(scene,camera);
    scene.remove(mesh);
    return {canvas,centre,source,mesh};
  }
  const others=()=>[material,...[...meshes.values()].map(m=>m.geometry)];
  return {draw, lost:()=>context.isContextLost(),
    dispose:()=>strikeStage({canvas,renderer,scene,others:others()}),
    strike:()=>strikeStage({renderer,scene,others:others()})};
}

let stage,coming=null;
function visitorStage() {
  if(stage===undefined) {
    try {stage=build(context());}
    catch(error) {
      console.warn('Drowned Reach: painting the encounter',error);
      stage=null;
    }
  }
  return stage?.lost()?null:stage;
}
/** As skiffReady and skiffAhead (skiffStage.js), for these. They all have one shader, so any `ship` will do. */
export const visitorsReady=()=>stage!==undefined;
export function visitorsAhead(ship) {
  if(stage!==undefined) return Promise.resolve();
  if(coming) return coming;
  const gl=context();
  if(!gl) return Promise.resolve();
  const wanted=()=>coming===mine && stage===undefined;
  const mine=stageAhead(gl,()=>build(gl),made=>made.draw(384,{t:0,plan:shipPlan(null,ship)}),
    ()=>new Promise(r=>setTimeout(()=>r(wanted()),12))).then(made=>{
    if(wanted() && made) stage=made;
    else made?.dispose();
    if(coming===mine) coming=null;
  });
  return coming=mine;
}
/** Closing the ship's screen gives the context back. The next visitor gets a new one. */
export function releaseVisitors() {
  coming=null;
  if(!stage) return;
  stage.dispose();
  stage=undefined;
}

function froth(c,t,kind,energy) {
  const bases=kind==='reef'?[-77,-25,31,90]:kind==='eel'?[-39,-5,59,106,135]:[-103,-58,-21,21,58,103];
  c.save();
  c.lineCap='round';
  for(let j=0;j<bases.length;j++) {
    const x=bases[j]+7*sin(t*2+j*2.8);
    for(let i=0;i<15;i++) {
      const u=(t*(.8+(i%4)*.11)+j*.46+i*.618)%1;
      const s=i%2?1:-1, width=8+i*1.45;
      const h=(i%3?3:9)*(1+energy);
      const dx=x+s*(7+width*u);
      const dy=1+.28*i-4*h*u*(1-u);
      c.strokeStyle=i%3?'#d5efee9f':'#fff0d4b0';
      c.lineWidth=i%3?1.9:1.2;
      c.beginPath();
      c.moveTo(dx,dy);
      c.lineTo(dx+s*(i%3?6:1.1),dy+(u-.5)*3);
      c.stroke();
    }
  }
  c.restore();
}

function smokeTrail(c,t,x,y,r,fire) {
  c.save();
  for(let i=20;i>=0;i--) {
    const u=((t*.41+i*.34)%1+1)%1;
    const span=r*(.5+1.15*u);
    const px=x-u*u*r*5+sin(i*2.73+2*t)*span*.54;
    const py=y-u*r*6;
    const colour=u<.18&&fire?'#ef6226':'#271e2b';
    const cloud=c.createRadialGradient(px,py,0,px,py,span);
    cloud.addColorStop(0,colour+'bc');
    cloud.addColorStop(1,colour+'00');
    c.fillStyle=cloud;
    c.globalAlpha=.78*(1-u);
    c.fillRect(px-span,py-span,span*2,span*2);
  }
  c.restore();
}

function spray(c,t,mesh,plan,pace,hit) {
  const post=new T.Vector3();
  c.save();
  c.lineCap='round';
  for(let i=0;i<68;i++) {
    const u=(t*.58+i*.618)%1;
    const bow=i%3===0, side=i%2?1:-1;
    const f=bow?.92-u*.21:.9-1.8*u;
    const x=f*plan.length;
    const z=side*(plan.beam*(1.04-.8*Math.pow(Math.abs(f),3.7))+2*sin(i*3.72+t*3)+2);
    post.set(x,0,z).applyMatrix4(mesh.matrixWorld);
    if(post.z<0) continue;
    const y=-post.y+sin(i*1.7+t*2)*3-(bow?4*u*(1-u)*(3+pace*15+hit*9):0);
    c.strokeStyle=i%4?'#f9e6cc82':'#bae5e685';
    c.lineWidth=bow?1.2:1.8;
    c.beginPath();
    c.moveTo(post.x,y);
    c.lineTo(post.x+(bow?1:6*mesh.matrixWorld.elements[0]),y+sin(i*2.51));
    c.stroke();
  }
  c.restore();
}

/** The ridge and the bows are on the same plane as the opposing lanes. */
export function drawVisitor(c,x,y,span,tall,options) {
  const {kind,t=0,roll=0,flip=-1,hit=0,ship,pace=0,listing=0}=options;
  const isCraft=kind?RAIDERS.includes(kind):!!ship?.hullId;
  if(!options.signal&&!options.portrait&&!isCraft&&!SEA_BEASTS.includes(kind)) return false;
  const plan=isCraft?shipPlan(kind,ship):null;
  const stage=visitorStage();
  if(!stage) return false;
  const pixelRatio=Math.hypot(c.getTransform().a,c.getTransform().b);
  const {canvas:image,centre,source,mesh}=stage.draw((options.resolution??span)*pixelRatio*1.36,{...options,t,plan});
  c.save();
  c.translate(x,y);
  c.rotate(roll*(plan ? .83 : .36));
  if (options.signal) {
    const scale=Math.min(span/235,tall/205);
    c.scale(scale,scale);
  } else if (options.portrait) {
    const scale=Math.min(span/316,tall/195);
    c.scale(scale,scale);
  } else if (plan) {
    const vertical=Math.min(span/300,tall/mesh.geometry.boundingBox.max.y);
    c.scale(Math.min(span/300,vertical*1.35),vertical);
    if(kind==='ironclad') {
      for(const [x,y,r] of [[-72,128,12],[-37,153,14],[-5,125,11]]) {
        centre.set(x,y,0).applyMatrix4(mesh.matrixWorld);
        if(centre.y<0) continue;
        smokeTrail(c,t+x,centre.x,-centre.y,r,true);
      }
    }
  } else c.scale(-flip*span/300,Math.min(span/300,tall/112));
  c.save();
  c.scale(1,.12);
  const shade=c.createRadialGradient(0,0,8,0,0,161);
  shade.addColorStop(0,'#040b1be8');
  shade.addColorStop(1,'#040b1b00');
  c.fillStyle=shade;
  c.fillRect(-165,-165,330,330);
  c.restore();
  const alpha=c.globalAlpha;
  for(let i=0;i<11;i++) {
    const from=image.height*(ABOVE-(i+1)*8)/HEIGHT;
    const dx=(1.3+i*.44)*sin(t*2.7+i*1.81);
    c.globalAlpha=alpha*.28*(1-i/11);
    c.drawImage(image,0,from,image.width,image.height*8/HEIGHT,-WIDTH/2+dx,i*4,WIDTH,4.2);
  }
  c.globalAlpha=alpha;
  c.drawImage(image,-WIDTH/2,-ABOVE,WIDTH,HEIGHT);
  const lights=plan?mesh.geometry.userData.lights:source?[source]:[];
  for(const lamp of lights) {
    centre.fromArray(lamp).applyMatrix4(mesh.matrixWorld);
    if(centre.y<0) continue;
    const r=lamp[3]*(.76+.13*sin(t*3.4));
    const colour='#'+lamp[4].toString(16).padStart(6,'0');
    const glow=c.createRadialGradient(centre.x,-centre.y,1,centre.x,-centre.y,r);
    glow.addColorStop(0,colour+(kind==='leviathan'?'28':'8a'));
    glow.addColorStop(.23,colour+'53');
    glow.addColorStop(1,colour+'00');
    c.save();
    c.globalCompositeOperation='lighter';
    c.fillStyle=glow;
    c.fillRect(centre.x-r,-centre.y-r,r*2,r*2);
    c.restore();
  }
  if (plan) {
    if(listing>0) {
      centre.set(-27,plan.deck,22).applyMatrix4(mesh.matrixWorld);
      smokeTrail(c,t,centre.x,-centre.y,12,true);
    }
    spray(c,t,mesh,plan,pace,hit);
  } else if(!options.portrait && !options.signal) froth(c,t,kind,hit);
  c.restore();
  return true;
}
