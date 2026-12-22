import * as T from '../vendor/three.module.min.js';
import { ANCHORS, SEA } from './reachSky.js';

const V=T.Vector3;
const ease=t=>t*t*(3-2*t);
const clamp=x=>Math.min(1,Math.max(0,x));
const rate=60;
export const SNAP=.74;

// Keep the cable taut until the shackle bursts, then integrate two strands.
// Accelerate the fall for the cutaway. The lower length is pulled into the
// eye. The short length keeps its first pin in the iron collar.
export function separateLinks(points,split) {
  const last=points.length-1;
  const faces=points.slice(1).map((p,i)=>points[i].distanceTo(p));
  const head=points.slice(0,split+1).map(v=>v.clone());
  const tail=points.slice(split).map(v=>v.clone());
  const upper=head.map(v=>v.clone());
  const lower=tail.map(v=>v.clone());
  const push=points.at(-1).clone().sub(points[0]).setY(0).normalize();
  lower[0].addScaledVector(push,-138/rate);
  upper.at(-1).addScaledVector(push,98/rate);
  const change=new V();
  function step(rope,old,start) {
    for(let i=start?0:1;i<rope.length;i++) {
      const p=rope[i];
      change.subVectors(p,old[i]).multiplyScalar(start?.993:.968);
      old[i].copy(p);
      p.add(change);
      p.y-=158/(rate*rate);
      if(start && i===rope.length-1) p.addScaledVector(push,57/(rate*rate));
    }
    for(let pass=0;pass<12;pass++) for(let i=1;i<rope.length;i++) {
      const p=rope[i-1],q=rope[i];
      change.subVectors(q,p);
      const fixed=!start && i===1;
      const k=1-faces[start+i-1]/Math.max(.0001,change.length());
      change.multiplyScalar(fixed?k:k*.5);
      if(!fixed) p.add(change);
      q.sub(change);
    }
  }
  let frame=0;
  function advance(seconds) {
    const to=Math.floor(rate*Math.min(6,Math.max(0,seconds)));
    while(frame<to) {
      step(head,upper,0);
      step(tail,lower,split);
      frame++;
    }
  }
  return {advance,head,tail,links:last};
}

// Small incandescent flakes fly off the fracture. Cold spray follows the
// first plunging link at the waterline. One draw call for both bursts.
function embers(scene,glow,at,seed,random) {
  const count=152;
  const data=new Float32Array(3*count),tints=new Float32Array(3*count);
  const speeds=Array.from({length:count},(_,i)=>{
    const angle=random()*Math.PI*2;
    const plume=i>=92;
    const r=(plume?150:295)*(.13+random()*.87);
    const tint=new T.Color(plume?0xe9f7ff:random()<.35?0xffda73:0xff3805);
    tint.toArray(tints,i*3);
    return [r*Math.cos(angle),plume?124+random()*172:random()*400-133,r*Math.sin(angle)];
  });
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.BufferAttribute(data,3));
  geo.setAttribute('color',new T.BufferAttribute(tints,3));
  const mat=new T.PointsMaterial({map:glow,size:24,vertexColors:true,transparent:true,
    depthWrite:false,blending:T.AdditiveBlending});
  const sparks=new T.Points(geo,mat);
  sparks.frustumCulled=false;
  scene.add(sparks);
  const hot=new T.Sprite(new T.SpriteMaterial({map:glow,color:0xff6f19,blending:T.AdditiveBlending,
    transparent:true,depthWrite:false}));
  scene.add(hot);
  hot.position.copy(at);
  const splash=Math.sqrt(2*Math.max(0,seed.y-SEA)/158);
  return elapsed=>{
    const warm=clamp(1+elapsed*3.4);
    const flare=warm*Math.exp(-Math.max(0,elapsed)*3.9);
    hot.visible=flare>.003;
    hot.scale.setScalar(310*flare);
    hot.material.opacity=.88*warm;
    sparks.visible=elapsed>=0 && elapsed<splash+1.9;
    if(!sparks.visible) return;
    speeds.forEach(([dx,dy,dz],i)=>{
      const plume=i>=92,origin=plume?seed:at;
      const t=plume?elapsed-splash:elapsed;
      const j=i*3;
      data[j]=origin.x+dx*t;
      data[j+1]=t<0?SEA-500:(plume?SEA:origin.y)+dy*t-166*t*t;
      data[j+2]=origin.z+dz*t;
    });
    geo.attributes.position.needsUpdate=true;
  };
}

export function fallingCable(scene,mesh,cut,links,glow,random) {
  const {index,first,points,split}=cut;
  const anchor=ANCHORS[index],snap=points[split];
  const sparks=embers(scene,glow,snap,points[Math.floor((points.length+split)/2)],random);
  const {advance,head,tail}=separateLinks(points,split);
  const frames=points.slice(1).map((p,i)=>{
    const rotation=new T.Quaternion(),scale=new V();
    links[first+i].matrix.decompose(new V(),rotation,scale);
    return {rotation,scale,axis:p.clone().sub(points[i]).normalize()};
  });
  const rot=new T.Quaternion(),mid=new V(),up=new V(),mat=new T.Matrix4(),tint=new T.Color();
  function place(rope,start) {
    for(let j=1;j<rope.length;j++) {
      const i=start+j-1,p=rope[j-1],q=rope[j];
      const {rotation,scale,axis}=frames[i];
      up.subVectors(q,p).normalize();
      rot.setFromUnitVectors(axis,up).multiply(rotation);
      mid.lerpVectors(p,q,.5);
      mesh.setMatrixAt(first+i,mat.compose(mid,rot,scale));
      mesh.setColorAt(first+i,tint.setScalar(T.MathUtils.smoothstep(mid.y-SEA,-102,90)));
    }
  }
  // Approach the broad side of the fastening. Follow the separated
  // links down to the white water before taking in the whole pillar.
  function follow(time,aspect) {
    const t=time-SNAP;
    advance(t);
    sparks(t);
    place(head,0);
    place(tail,split);
    mesh.instanceMatrix.needsUpdate=true;
    mesh.instanceColor.needsUpdate=true;
    const wide=ease(clamp((t-.09)/4.35));
    // The Storm pillar is behind the other two. Keep the shackle
    // broadside for the break, then pass between Salt and Bone.
    const side=[-.45,-.77+.62*wide,.065][index];
    const front=Math.sqrt(1-side*side);
    const drop=ease(clamp(t/2.45))*(1-wide);
    const jump=t>0?Math.sin(t*25)*Math.exp(-5*t):0;
    const spread=Math.max(1,Math.min(1.29,.84/aspect));
    const distance=anchor.height*(.37+.94*wide)*spread;
    const cx=snap.x+(anchor.x+anchor.lean*anchor.collar-snap.x)*wide*.62;
    const cz=snap.z+(anchor.z-snap.z)*wide*.62;
    const y=(snap.y-SEA)*(.85-.63*wide-.43*drop)+9*jump;
    const height=(snap.y-SEA)*(.98-.47*drop)*(1-wide)+anchor.height*.41*wide;
    return {x:cx+side*distance,y,z:cz+front*distance,angle:-Math.asin(side),
      pitch:(height-y)/distance,fov:56+wide*9};
  }
  return {follow,flash:t=>Math.exp(-Math.abs(t-SNAP)*9)*.79};
}
