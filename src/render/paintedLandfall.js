/** A small painter’s projection of the actual ruins, for captains whose
 * browser cannot start WebGL. Rasterise once, never triangulate per frame. */
import { ruinModel, entrance, shoreKey } from './islandModels.js';
import { nellAboard } from '../data/wanderers.js';

const paintings=new Map();
function painting(sea,ruin,empty) {
  const key=shoreKey(sea,ruin,empty);
  if(paintings.has(key)) return paintings.get(key);
  const canvas=document.createElement('canvas');
  canvas.width=640;
  canvas.height=540;
  const c=canvas.getContext('2d');
  const geo=ruin?ruinModel(sea,empty):entrance(sea);
  const {position:p,color,aGlow}=geo.attributes;
  const indices=geo.index.array;
  const points=[];
  for(let i=0;i<p.count;i++) {
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    const depth=x*.26+z*.966;
    points.push([320+(x*.966-z*.26)*189,511-(y-depth*.16)*189,depth+y*.16]);
  }
  const faces=[];
  for(let i=0;i<indices.length;i+=3) {
    const a=indices[i],b=indices[i+1],d=indices[i+2];
    const [x,y,z]=points[a],[u,v,w]=points[b],[j,k,l]=points[d];
    if((u-x)*(k-y)>(v-y)*(j-x)) continue;
    const lit=.69+.19*geo.attributes.normal.getY(a)-.15*geo.attributes.normal.getX(a)+.57*aGlow.getX(a);
    const rgb=[color.getX(a),color.getY(a),color.getZ(a)].map(n=>Math.round(n*255*lit));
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
  c.drawImage(painting(sea,ruin,nellAboard(ship)),-320,-515);
  c.restore();
}
