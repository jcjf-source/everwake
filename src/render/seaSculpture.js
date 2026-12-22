/**
 * The sculptures seen across the gun deck and, in miniature, out on the water.
 * Coordinates are in hundredths of a mast. X runs along the keel, Y is up and
 * Z towards us. One indexed mesh per visitor, including teeth, fins and lamps.
 */
import * as T from '../vendor/three.module.min.js';

const V=T.Vector3;
const TAU=Math.PI*2;

export const ember=(rgb,strength=1)=>({rgb,glow:strength});
export const brass=rgb=>({rgb,metal:.73,rough:.35});

function interpolate(knots,i,t) {
  const a=knots[Math.max(0,i-1)], b=knots[i], c=knots[i+1], d=knots[Math.min(i+2,knots.length-1)];
  return b.map((v,j)=>v+.5*t*(c[j]-a[j]+t*(2*a[j]-5*v+4*c[j]-d[j]+t*(3*(v-c[j])+d[j]-a[j]))));
}

/** Paint can vary around the ribs, for a pale belly or a stripe under the rail.
 * The fourth flex coordinate is the local phase of a travelling wave. */
export function sculpture(fine=true) {
  const positions=[],colours=[],glows=[],surface=[],motion=[],indices=[];
  const depth=new V(0,0,1),up=new V(0,1,0);

  function part({at=[0,0,0],scale=1,mirror=1,yaw=0,roll=0,flex,spin}={}) {
    const rotation=new T.Euler(0,yaw,roll,'YXZ');
    const shift=new V(...at);
    const turn=v=>v.set(v.x*mirror,v.y,v.z).applyEuler(rotation);
    const triangle=(a,b,c)=>indices.push(a,mirror<0?c:b,mirror<0?b:c);
    function vertex(p,paint) {
      const {rgb=paint,glow=0,rough=.44,metal=.04}=paint;
      const i=positions.length/3;
      if (fine) {
        // A paddle wheel turns about its axle in the XY plane. Reserve
        // a phase below all wave offsets for the axle and angular speed.
        if (spin) motion.push(...spin,-100);
        else if (flex) {
          const [x,y,z,t]=flex(p.x,p.y,p.z);
          const delta=turn(new V(x,y,z)).multiplyScalar(scale);
          motion.push(delta.x,delta.y,delta.z,t);
        } else motion.push(0,0,0,0);
      }
      turn(p).multiplyScalar(scale).add(shift);
      positions.push(p.x,p.y,p.z);
      colours.push(rgb>>16&255,rgb>>8&255,rgb&255);
      glows.push(Math.round(glow*255));
      surface.push(Math.round(rough*255),Math.round(metal*255));
      return i;
    }

    /** Ribs follow a spline through [x,y,z,radius,optional beam]. Keep their
     * orientation as the spine turns steeply, even in the curl of an arm. */
    function tube(knots,paint,sides=10,steps=2) {
      if (!fine) { sides=Math.max(4,Math.ceil(sides*.53)); steps=1; }
      const path=knots.map(([x,y,z,r,w=r])=>[x,y,z,r,w]);
      const ribs=[];
      for(let i=0;i<path.length-1;i++) for(let k=0;k<steps;k++) {
        ribs.push(k?interpolate(path,i,k/steps):path[i]);
      }
      ribs.push(path.at(-1));
      let across=depth.clone();
      const start=positions.length/3;
      for (let row=0;row<ribs.length;row++) {
        const [x,y,z,r,w]=ribs[row];
        const axis=new V(...ribs[Math.min(row+1,ribs.length-1)])
          .sub(new V(...ribs[Math.max(0,row-1)])).normalize();
        const high=new V().crossVectors(across,axis);
        if (high.lengthSq()<.00001) high.crossVectors(up,axis);
        high.normalize();
        across=new V().crossVectors(axis,high).normalize();
        for(let i=0;i<sides;i++) {
          const a=TAU*i/sides;
          const p=new V(x,y,z).addScaledVector(high,Math.cos(a)*Math.max(.04,r))
            .addScaledVector(across,Math.sin(a)*Math.max(.04,w));
          const colour=typeof paint==='function'?paint(row/(ribs.length-1),Math.cos(a),p):paint;
          const j=vertex(p,colour);
          const k=i+1===sides?j+1-sides:j+1;
          if(row) {
            triangle(j-sides,k-sides,j);
            triangle(j,k-sides,k);
          }
        }
      }
      const last=start+(ribs.length-1)*sides;
      for(let i=1;i<sides-1;i++) {
        triangle(start,start+i+1,start+i);
        triangle(last,last+i,last+i+1);
      }
    }
    function oval([x,y,z],[a,b,d],paint,angle=0,n=10) {
      const knots=[], count=fine?Math.max(4,Math.ceil(n*.61)):4;
      for(let i=0;i<=count;i++) {
        const t=Math.PI*(i/count-.5);
        knots.push([x+a*Math.sin(t)*Math.cos(angle),y+a*Math.sin(t)*Math.sin(angle),z,
          b*Math.cos(t),d*Math.cos(t)]);
      }
      tube(knots,paint,n,1);
    }
    function spike(base,tip,radius,paint,beam=radius) {
      tube([[...base,radius,beam],[...tip,0]],paint,6,1);
    }
    function panel(points,paint) {
      const start=positions.length/3;
      points.forEach((p,i)=>vertex(new V(...p),typeof paint==='function'?paint(i):paint));
      for(let i=1;i<points.length-1;i++) triangle(start,start+i,start+i+1);
    }
    // The map culls back faces. Paper-thin pennants and sails must
    // still be visible from the far shore.
    function sheet(points,paint) {
      panel(points,paint);
      if (!fine) panel(points.slice().reverse(),paint);
    }
    function beam(a,b,r,paint,end=r,n=6) {
      tube([[...a,r],[...b,end]],paint,n,1);
    }
    function box([x,y,z],[a,b,d],paint) {
      const x0=x-a*.5,x1=x+a*.5,y0=y-b*.5,y1=y+b*.5,z0=z-d*.5,z1=z+d*.5;
      const end=value=>[[x0,y0,value],[x1,y0,value],[x1,y1,value],[x0,y1,value]];
      const front=end(z1),back=end(z0);
      panel(front,paint);
      for(let i=0;i<4;i++) {
        const j=(i+1)%4;
        panel([front[i],back[i],back[j],front[j]],paint);
      }
      panel(back.reverse(),paint);
    }
    return {tube,oval,spike,panel,beam,box,sheet};
  }

  function finish() {
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    geo.setAttribute('color',new T.Uint8BufferAttribute(colours,3,true));
    geo.setAttribute('aGlow',new T.Uint8BufferAttribute(glows,1,true));
    geo.setAttribute('aMat',new T.Uint8BufferAttribute(surface,2,true));
    if(fine) geo.setAttribute('aFlex',new T.Float32BufferAttribute(motion,4));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    geo.computeBoundingBox();
    return geo;
  }
  return {fine,part,finish};
}
