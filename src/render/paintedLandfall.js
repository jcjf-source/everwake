/** A small painter’s projection of the actual ruins, for captains whose
 * browser cannot start WebGL. Rasterise once, never triangulate per frame. */
import { ruinModel, entrance, shoreKey } from './islandModels.js';
import { nellAboard } from '../data/wanderers.js';
import { guestKey, guestModel } from './coldLantern.js';

const paintings=new Map();
function painting(key,create) {
  if(paintings.has(key)) return paintings.get(key);
  const canvas=document.createElement('canvas');
  canvas.width=640;
  canvas.height=540;
  const c=canvas.getContext('2d');
  const geo=create();
  const {position:p,color,aGlow}=geo.attributes;
  const indices=geo.index?.array;
  const scale=Math.min(189,471/geo.boundingBox.max.y);
  const points=[];
  for(let i=0;i<p.count;i++) {
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    const depth=x*.26+z*.966;
    points.push([320+(x*.966-z*.26)*scale,511-(y-depth*.16)*scale,depth+y*.16]);
  }
  const faces=[];
  for(let i=0;i<(indices?.length??p.count);i+=3) {
    const a=indices?.[i]??i,b=indices?.[i+1]??i+1,d=indices?.[i+2]??i+2;
    const [x,y,z]=points[a],[u,v,w]=points[b],[j,k,l]=points[d];
    if((u-x)*(k-y)>(v-y)*(j-x)) continue;
    const normal=geo.attributes.normal;
    const lit=.81+.24*normal.getY(a)-.18*normal.getX(a)+.57*aGlow.getX(a);
    const rim=(1-Math.abs(normal.getZ(a)))**3;
    const rgb=[color.getX(a),color.getY(a),color.getZ(a)].map((n,j)=>Math.round(n*255*lit+rim*(31-9*j)));
    faces.push({x,y,u,v,j,k,z:z+w+l,tint:'rgb('+rgb.join(',')+')'});
  }
  faces.sort((a,b)=>a.z-b.z);
  for(const f of faces) {
    c.beginPath();c.moveTo(f.x,f.y);c.lineTo(f.u,f.v);c.lineTo(f.j,f.k);c.closePath();
    c.strokeStyle=c.fillStyle=f.tint;c.lineWidth=1;c.fill();c.stroke();
  }
  geo.dispose();
  if(paintings.size>=6) paintings.delete(paintings.keys().next().value);
  paintings.set(key,canvas);
  return canvas;
}

export function paintLandfall(c,x,y,width,sea,ruin,ship,rocks=false) {
  c.save();
  c.translate(x,y);
  c.scale(width/640,width/640);
  if(rocks) {
    for(let i=-7;i<=7;i++) {
      const base=i*58;
      c.beginPath();c.moveTo(base-101,4);
      c.lineTo(base-47,-91+35*Math.sin(i*2.6));
      c.lineTo(base+2,-152+11*Math.abs(i));
      c.lineTo(base+37,-86);c.lineTo(base+90,0);
      c.fillStyle=i%2?'#312232':'#1f1827';c.fill();
    }
    c.translate(0,-88);
  }
  const empty=nellAboard(ship);
  const art=painting(shoreKey(sea,ruin,empty),()=>ruin?ruinModel(sea,empty):entrance(sea));
  c.drawImage(art,-320,-515);
  c.restore();
}

export function paintGuest(c,x,y,width,sea) {
  const art=painting(guestKey(sea),()=>{
    const g=guestModel(sea);
    // Projection turns its source. Only touch our own copy of the pose.
    for(const attr of ['position','normal']) g.setAttribute(attr,g.attributes[attr].clone());
    return g.rotateY(-.9).scale(3.4,3.4,3.4);
  });
  c.drawImage(art,x-width*.5,y-width*.8,width,width*540/640);
}
