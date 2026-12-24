/** The repaired lamps burn above the landward end of each convoy quay.
 * Beam direction is cosmetic. Shelter covers the whole approach. */
import * as T from '../vendor/three.module.min.js';
import { sculpture, brass, ember } from './seaSculpture.js';
import { BASE_HEX_SIZE } from './camera.js';

const {PI,sin,cos}=Math;
const glass=2.19;
export function lightTower() {
  const g=sculpture(false), p=g.part({scale:.01});
  const stone=0x413647,pearl=0xc9ab8d,band=0x753039,black=0x201e2a;
  const brasswork=brass(0xf5b15c),gold=ember(0xffdd87);
  const ring=(y,r,h,paint,top=r)=>p.beam([0,y,0],[0,y+h,0],r,paint,top,12);
  ring(-12,58,35,stone,49);
  ring(23,53,5,brasswork);
  ring(28,45,55,pearl,38);
  ring(83,38,31,band,34);
  ring(114,34,60,pearl,28);
  ring(174,28,13,black,43);
  ring(187,45,7,brasswork);
  ring(194,34,8,stone);
  ring(202,19,36,gold);
  ring(237,35,8,brasswork);
  ring(245,36,34,band,6);
  ring(279,7,18,brasswork,2);
  for(let i=0;i<8;i++) {
    const a=i*PI/4,dx=sin(a),dz=cos(a);
    p.beam([26*dx,200,26*dz],[26*dx,240,26*dz],3,black);
    p.beam([47*dx,8,47*dz],[39*dx,59,39*dz],6,stone,4);
    if(i%2) p.beam([31*dx,138,31*dz],[29*dx,163,29*dz],5,black);
  }
  return g.finish();
}
const sweep=(b,t)=>b.at.q*.42+t*.53;

export function signalOnCoast(land,b,size,radius,glow) {
  const tower=new T.Mesh(lightTower(),new T.MeshLambertMaterial({vertexColors:true}));
  tower.scale.setScalar(size);
  tower.position.set(radius*.64,0,radius*.41);
  land.add(tower);
  const head=lampHead(size,glow);
  head.position.copy(tower.position);
  head.position.y=glass*size;
  land.add(head);
  return t=>{head.rotation.y=sweep(b,t);};
}

/** The glow of a lamp and the beam it turns, for a tower seen from the waterline. */
export function lampHead(size,glow) {
  const head=new T.Group();
  const ray=new T.Mesh(new T.CylinderGeometry(.7,26,302,14,1,true),new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,
    vertexShader:`
      varying float bright;
      void main(){
        vec3 eye=(modelViewMatrix*vec4(position,1.)).xyz;
        float edge=abs(dot(normalize(normalMatrix*normal),normalize(eye)));
        bright=uv.y*uv.y*smoothstep(.04,.62,edge);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying float bright;
      void main(){gl_FragColor=vec4(1.,.74,.32,.115*bright);}`,
  }));
  ray.rotation.z=PI*.5-.146;
  ray.position.set(149,-22,0);
  head.add(ray);
  const mat=new T.SpriteMaterial({map:glow,color:0xffd382,depthWrite:false,blending:T.AdditiveBlending,opacity:.64});
  for(const a of [0,PI*.5,PI,PI*1.5]) {
    const lamp=new T.Sprite(mat);
    lamp.position.set(cos(a)*size*.33,0,sin(a)*size*.33);
    lamp.scale.setScalar(size*2.2);
    head.add(lamp);
  }
  return head;
}

function shine(c,p,r) {
  const sun=c.createRadialGradient(p.x,p.y,0,p.x,p.y,r);
  sun.addColorStop(0,'#fffbe5');
  sun.addColorStop(.09,'#ffedbbf0');
  sun.addColorStop(.31,'#ffae4682');
  sun.addColorStop(1,'#ffa65100');
  c.fillStyle=sun;
  c.fillRect(p.x-r,p.y-r,2*r,2*r);
}

// A warm cone visible through mist, beneath routes and contact markers.
export function lightAtSea(c,b,project,view,t,gl) {
  const {q,r}=b.land;
  const size=view.size;
  const x=Math.sqrt(3)*(q+r/2),z=r*1.5;
  const y=(view.heightAt?.(b.land)??0)/BASE_HEX_SIZE;
  const p=project(x,z,y+glass);
  if(p.x< -11*size || p.y< -11*size || p.x>view.width+11*size || p.y>view.height+11*size) return;
  c.save();
  if(!gl && size>=9) {
    const base=project(x,z,y);
    c.fillStyle='#b89a7b';
    c.beginPath();
    c.moveTo(base.x-.44*size,base.y);
    c.lineTo(p.x-.19*size,p.y);
    c.lineTo(p.x+.19*size,p.y);
    c.lineTo(base.x+.44*size,base.y);
    c.fill();
    c.fillStyle='#542330';
    c.fillRect(p.x-.34*size,p.y+size*.61,.68*size,.38*size);
  }
  const angle=sweep(b,t);
  const to=a=>project(x+10*cos(a),z-10*sin(a),0);
  const end=to(angle);
  const edge=c.createLinearGradient(p.x,p.y,end.x,end.y);
  edge.addColorStop(0,'#fff0bc85');
  edge.addColorStop(.48,'#ffe49b28');
  edge.addColorStop(1,'#ffcc8800');
  c.fillStyle=edge;
  c.beginPath();
  c.moveTo(p.x,p.y);
  for(const a of [angle-.123,angle+.123]) {
    const q=to(a);
    c.lineTo(q.x,q.y);
  }
  c.fill();
  shine(c,p,Math.max(9,.89*size));
  c.restore();
}

export function chartLight(c,p,size,miles) {
  // The wash suggests the reach of the beacon in miles. Route calculations use
  // exact distance from the mooring, including at the overlap of two lights.
  const r=size*miles*1.62;
  c.save();
  const light=c.createRadialGradient(p.x,p.y,0,p.x,p.y,1.13*r);
  light.addColorStop(0,'#ffc7754a');
  light.addColorStop(.76,'#ffd08029');
  light.addColorStop(.85,'#ffcd8349');
  light.addColorStop(1,'#ffbb7000');
  c.fillStyle=light;
  c.fillRect(p.x-1.14*r,p.y-1.14*r,2.28*r,2.28*r);
  shine(c,p,Math.max(14,1.6*size));
  c.restore();
}
