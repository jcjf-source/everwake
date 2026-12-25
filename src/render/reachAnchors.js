import * as THREE from '../vendor/three.module.min.js';
import { ANCHOR_RUNES, chainsHeld } from '../data/anchors.js';
import { ANCHORS, MAELSTROM, SEA } from './reachSky.js';
import { fallingCable } from './anchorFall.js';

const V = THREE.Vector3;
const TAU = Math.PI*2;

// Flat faces with narrow bevels. The two long edges catch the copper
// eclipse on the left and the cold storm light on the right. `foot`: how far below the sea its edges are carried on.
export function obelisk(anchor, index, random, foot = -32) {
  const { height, radius, collar, lean, x, z } = anchor;
  const group = new THREE.Group();
  group.position.set(x, SEA, z);
  group.rotation.order = 'ZXY';
  group.rotation.z = -Math.atan(lean);
  group.rotation.y = Math.atan2(-x,-z) + [.38,-.32,-.32][index];
  const vertices = [], colours = [], parts = [];
  const section = [[-.67,1],[.67,1],[1,.67],[1,-.67],[.67,-1],[-.67,-1],[-1,-.67],[-1,.67]];
  const ring = (y, r) => section.map(([u,v]) => [u*r,y,v*r]);
  // For the map's own paint (glAbyss.js), each corner also says whether it is iron, which side of its face it is on, and how light the face is.
  const tri = (a,b,c,hex,light=1,sides=[.5,.5,.5],forged=1) => {
    vertices.push(...a,...b,...c);
    for(const side of sides) parts.push(forged,side,light);
    const colour = new THREE.Color(hex).convertSRGBToLinear().multiplyScalar(light);
    for (let i=0;i<3;i++) colours.push(colour.r,colour.g,colour.b);
  };
  const stone = [0x231d29,0x403b51,0x171622,0x242131,0x161728,0x291923,0x46232c,0x7d332d];
  const iron = [0x392933,0x534451,0x241d29,0x221b28,0x201621,0x39202c,0x552b30,0x915042];
  function join(a,b,palette,shade=1) {
    for(let i=0;i<8;i++) {
      const j=(i+1)%8;
      const forged=Number(palette===iron);
      tri(a[i],a[j],b[i],palette[i],shade*(.67+.52*random()),[0,1,0],forged);
      tri(b[i],b[j],a[j],palette[i],shade*(.67+.52*random()),[0,1,1],forged);
    }
  }
  const width = y => radius*(1.-.32*y/height);
  const waist = ring(collar,width(collar));
  const crown = ring(height-radius*.5,width(height));
  const breakLine = ring(collar*.5,width(collar*.5));
  for (const [i,corner] of breakLine.entries()) {
    corner[1] += radius*(i%2 ? .69 : -.65);
    corner[0] += radius*.105*(i%3-1);
  }
  const base = ring(-32,width(0)).map((corner,i) => {
    const from = breakLine[i], on = (foot-from[1])/(-32-from[1]);
    return on===1 ? corner : corner.map((v,k) => from[k]+(v-from[k])*on);
  });
  join(base,breakLine,stone);
  join(breakLine,waist,stone);
  join(waist,crown,stone);
  join(crown,ring(height+radius*.08,.01),stone,1.6);
  const rim = width(collar)+radius*.14;
  for (const [start,end,r0,r1,k] of [[-.26,-.21,.95,1,1.3],[-.21,.21,1,1,.9],[.21,.26,1,.95,1.65]]) {
    join(ring(collar+radius*start,rim*r0),ring(collar+radius*end,rim*r1),iron,k);
  }
  // Rivets on the front and both flanks of the forged band.
  for(const side of [0,2,6]) {
    const angle = side*TAU/8;
    const centre = new V(Math.sin(angle),0,Math.cos(angle));
    const across = new V(Math.cos(angle),0,-Math.sin(angle));
    for (const offset of [-.43,.43]) {
      const at = centre.clone().multiplyScalar(rim).addScaledVector(across,rim*offset);
      at.y = collar;
      const bolt = lift => Array.from({length:8},(_,i)=>{
        const t = TAU*i/8;
        const p = at.clone().addScaledVector(centre,lift).addScaledVector(across,Math.sin(t)*radius*.085);
        p.y += Math.cos(t)*radius*.085;
        return p.toArray();
      });
      const cap = bolt(radius*.07);
      join(bolt(0),cap,iron);
      for(let i=1;i<7;i++) tri(cap[0],cap[i],cap[i+1],0x211923);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colours,3));
  geo.setAttribute('part',new THREE.Float32BufferAttribute(parts,3));
  group.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,fog:false})));

  // Each seal is scored into the sloping front face.
  const mark = new THREE.Group();
  mark.position.y = (collar+height)*.5 - radius*.14;
  mark.position.z = width(mark.position.y)+5;
  mark.rotation.x = -Math.atan(.34*radius/height);
  group.add(mark);
  const strokes = new THREE.BoxGeometry(1,1,1);
  const cut = new THREE.MeshBasicMaterial({color:0x050204,fog:false});
  const ember = new THREE.MeshBasicMaterial({color:0xff2306,fog:false});
  for(const [x0,y0,x1,y1] of ANCHOR_RUNES[index]) {
    for (const mat of [cut,ember]) {
      const stroke = new THREE.Mesh(strokes,mat);
      stroke.scale.set(radius*(mat === cut ? .103 : .049), radius*(Math.hypot(x1-x0,y1-y0)+.024), 1);
      stroke.position.set((x0+x1)*radius*.5,(y0+y1)*radius*.5,mat===cut?1:2);
      stroke.rotation.z = Math.atan2(x0-x1,y1-y0);
      mark.add(stroke);
    }
  }
  group.updateMatrixWorld();
  const hook = group.localToWorld(new V([.62,-.2,-.65][index]*rim,collar,rim));
  return { group, hook, mark, ember, rim };
}

// The chains descend below the near rim. The moving water itself hides
// the last links, including when seen obliquely from the lookout.
export function buildAnchors(scene, random, glowMap, broken=null, release=false) {
  const [mx,mz] = MAELSTROM;
  let cut;
  const links = [];
  const shackle = new THREE.TorusGeometry(1, .29, 6, 12);
  const iron = new THREE.MeshPhongMaterial({
    color: 0x100a0e, specular: 0x2a1616, shininess: 14, flatShading: true, fog: false,
  });
  const halo = new THREE.SpriteMaterial({map:glowMap,color:0xff541c,opacity:.48,blending:THREE.AdditiveBlending,depthWrite:false,fog:false});
  function cable(anchor, hook, end, sever=false) {
    const ring = new THREE.Mesh(shackle, iron);
    ring.position.copy(hook);
    ring.scale.setScalar(anchor.radius*.15);
    ring.lookAt(0, hook.y, 0);
    scene.add(ring);
    const distance = hook.distanceTo(end);
    const arc = new THREE.QuadraticBezierCurve3(hook,hook.clone().lerp(end,.52),end);
    arc.v1.y -= Math.min(distance*.19,(hook.y-SEA)*.34);
    const count = Math.round(arc.getLength()/(anchor.radius*.28));
    for(let j=0;j<count;j++) {
      const p = arc.getPointAt(j/count), q = arc.getPointAt((j+1)/count);
      if(sever) cut.points.push(q.clone());
      const y = q.clone().sub(p).normalize();
      const x = new V().crossVectors(y,p.clone().negate().normalize()).normalize();
      const z = new V().crossVectors(x,y);
      const m = new THREE.Matrix4().makeBasis(x,y,z);
      m.multiply(new THREE.Matrix4().makeRotationY(.26+(j%2)*Math.PI/2+random()*.18));
      const pitch = p.distanceTo(q);
      m.scale(new V(.39*pitch,.71*pitch,.45*pitch));
      m.setPosition(p.lerp(q,.5));
      // The lower links fall into the shadow inside the lip.
      links.push({ matrix: m, light: THREE.MathUtils.smoothstep(p.y - SEA, -102, 90) });
    }
  }
  ANCHORS.forEach((anchor,i)=>{
    const { group, hook, mark, ember } = obelisk(anchor,i,random);
    scene.add(group);
    const held = chainsHeld(broken??0,i);
    const light = held===2 ? halo : halo.clone();
    if (held!==2) {
      light.color.setHex(held ? 0xff3918 : 0x697bbc);
      light.opacity = held ? .35 : .18;
      ember.color.setHex(held ? 0xff6923 : 0x6387ac);
    }
    const glow = new THREE.Sprite(light);
    glow.position.z = 13;
    glow.scale.set(anchor.radius*1.12,anchor.radius*1.51,1);
    mark.add(glow);
    const end = new V(mx+[-97,0,115][i],SEA-135,mz+[95,35,85][i]);
    // Preserve the distant silhouette at the stair. At water level each
    // fastening resolves into its two regional cables.
    if (broken===null) cable(anchor,hook,end);
    else for (let j=0;j<2;j++) {
      const offset=(j-.5)*.57*anchor.radius;
      const start=hook.clone();
      start.x+=offset;
      const sever=release && broken===2*i+2-j;
      const last=j<held || sever?end.clone():start.clone().lerp(end,.036);
      if(j<held || sever) last.x+=offset;
      else last.y=start.y-anchor.radius*(1.12+j*.64);
      if(sever) cut={index:i,first:links.length,points:[start],split:Math.round((1.12+j*.64)/.28)};
      cable(anchor,start,last,sever);
    }
  });
  const geometry = new THREE.TorusGeometry(1,.31,6,14);
  const chains = new THREE.InstancedMesh(geometry, iron, links.length);
  links.forEach(({ matrix, light }, i) => {
    chains.setMatrixAt(i, matrix);
    chains.setColorAt(i, new THREE.Color().setScalar(light));
  });
  scene.add(chains);
  if(cut) return fallingCable(scene,chains,cut,links,glowMap,random);
}
