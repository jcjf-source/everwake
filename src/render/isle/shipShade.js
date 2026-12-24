/** The two shadows the Cairn's shader reads from `bake`: how much open sky a
 * point sees (r) and whether the sun reaches it (g). The island has them from
 * its build (tools/cairn/bake.mjs). A ship is put together as she is needed,
 * so hers are worked out here in the same way, from fewer and smaller depth
 * pictures, and once for all the points that fall in the same pixel. */
const SIZE=128, SKY=10, SUN=2;
const sun=[-.65,1,.58];
const unit=([x,y,z])=>{const l=Math.hypot(x,y,z);return [x/l,y/l,z/l];};

/** One point for each occupied cell of a grid, which cell every vertex is in,
 * and the triangles that still have three corners. Rivets, cords and glazing
 * bars are less than a cell across and drop out: most of a detailed ship. */
function simplify(position,index,low,cell) {
  const n=position.length/3,of=new Uint32Array(n),points=new Float32Array(position.length);
  let bits=10;
  while(1<<bits<2*n) bits++;
  const slots=new Int32Array(1<<bits),keys=new Int32Array(1<<bits),mask=(1<<bits)-1;
  let count=0;
  for(let i=0;i<n;i++) {
    const x=position[3*i],y=position[3*i+1],z=position[3*i+2];
    // (Ten bits an axis: no ship is SIZE cells long.)
    const key=((x-low[0])/cell|0)<<20|((y-low[1])/cell|0)<<10|((z-low[2])/cell|0);
    let h=Math.imul(key,0x9e3779b1)>>>32-bits;
    while(slots[h] && keys[h]!==key) h=h+1&mask;
    if(!slots[h]) {
      keys[h]=key;
      points[3*count]=x;points[3*count+1]=y;points[3*count+2]=z;
      slots[h]=++count;
    }
    of[i]=slots[h]-1;
  }
  const corners=new Uint32Array(index.length);
  let m=0;
  for(let i=0;i<index.length;i+=3) {
    const a=of[index[i]],b=of[index[i+1]],c=of[index[i+2]];
    if(a===b || b===c || a===c) continue;
    corners[m++]=a;corners[m++]=b;corners[m++]=c;
  }
  return {of,count,points,corners:corners.subarray(0,m)};
}

export function shade(position,index,bake) {
  const low=[Infinity,Infinity,Infinity],high=[-Infinity,-Infinity,-Infinity];
  for(let i=0;i<position.length;i+=3) for(let k=0;k<3;k++) {
    const v=position[i+k];
    if(v<low[k]) low[k]=v;
    if(v>high[k]) high[k]=v;
  }
  const [mx,my,mz]=low.map((v,k)=>(v+high[k])/2);
  // Room on every side for a point's neighbours.
  const reach=Math.hypot(...low.map((v,k)=>high[k]-v))||1,density=(SIZE-4)/reach;
  // How far in front a thing must be to count.
  const slack=.008*reach;
  const {of,count:n,points,corners}=simplify(position,index,low,1/density);
  const X=new Float32Array(n),Y=new Float32Array(n),Z=new Float32Array(n),depth=new Float32Array(SIZE*SIZE);
  function cast(dir,seen) {
    const [dx,dy,dz]=dir,l=Math.hypot(dx,dz)||1,rx=dz/l,rz=-dx/l;
    const tx=dy*rz,ty=dz*rx-dx*rz,tz=-dy*rx;
    for(let i=0;i<n;i++) {
      const x=points[3*i]-mx,y=points[3*i+1]-my,z=points[3*i+2]-mz;
      X[i]=(x*rx+z*rz)*density+SIZE/2;
      Y[i]=(x*tx+y*ty+z*tz)*density+SIZE/2;
      Z[i]=x*dx+y*dy+z*dz;
    }
    depth.fill(-1e9);
    for(let i=0;i<corners.length;i+=3) {
      const a=corners[i],b=corners[i+1],c=corners[i+2];
      const ax=X[a],ay=Y[a],az=Z[a],bx=X[b]-ax,by=Y[b]-ay,cx=X[c]-ax,cy=Y[c]-ay;
      const den=bx*cy-by*cx;
      if(den<1e-6 && den>-1e-6) continue;
      const x1=Math.ceil(ax+Math.min(0,bx,cx)),x2=Math.floor(ax+Math.max(0,bx,cx));
      const y1=Math.ceil(ay+Math.min(0,by,cy)),y2=Math.floor(ay+Math.max(0,by,cy));
      if(x1>x2 || y1>y2) continue;
      const bz=Z[b]-az,cz=Z[c]-az,du=cy/den,dv=-by/den;
      for(let y=y1;y<=y2;y++) {
        let u=((x1-ax)*cy-(y-ay)*cx)/den,v=((y-ay)*bx-(x1-ax)*by)/den;
        for(let k=y*SIZE+x1,end=y*SIZE+x2;k<=end;k++,u+=du,v+=dv) {
          if(u<0 || v<0 || u+v>1) continue;
          const h=az+u*bz+v*cz;
          if(h>depth[k]) depth[k]=h;
        }
      }
    }
    // The least of the four pixels about a point, or a deck seen edge-on would shade itself.
    for(let i=0;i<n;i++) {
      const k=(Y[i]|0)*SIZE+(X[i]|0),front=Z[i]+slack;
      if(depth[k]<front || depth[k+1]<front || depth[k+SIZE]<front || depth[k+SIZE+1]<front) seen[i]++;
    }
  }
  const sky=new Uint8Array(n),light=new Uint8Array(n);
  for(let i=0;i<SKY;i++) {
    const a=i*2.39996323,t=(i+.5)/SKY,h=Math.sqrt(1-t*t);
    cast([Math.cos(a)*h,t,Math.sin(a)*h],sky);
  }
  for(let i=0;i<SUN;i++) {
    const a=i*Math.PI;
    cast(unit([sun[0]+.07*Math.cos(a),sun[1],sun[2]+.07*Math.sin(a)]),light);
  }
  for(let i=0;i<of.length;i++) {
    bake[4*i]=Math.round(255*sky[of[i]]/SKY);
    bake[4*i+1]=Math.round(255*light[of[i]]/SUN);
  }
}
