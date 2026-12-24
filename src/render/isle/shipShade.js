/** The two shadows the Cairn's shader reads from `bake`: how much open sky a
 * point sees (r) and whether the sun reaches it (g). The island has them from
 * its build (tools/cairn/bake.mjs). A ship is put together as she is needed,
 * so hers are worked out here in the same way, from fewer and smaller depth
 * pictures. */
const SIZE=192, SKY=13, SUN=2;
const sun=[-.65,1,.58];
const unit=([x,y,z])=>{const l=Math.hypot(x,y,z);return [x/l,y/l,z/l];};

export function shade(position,index,bake) {
  const n=position.length/3;
  let low=[Infinity,Infinity,Infinity],high=[-Infinity,-Infinity,-Infinity];
  for(let i=0;i<position.length;i++) {
    const k=i%3,v=position[i];
    if(v<low[k]) low[k]=v;
    if(v>high[k]) high[k]=v;
  }
  const middle=low.map((v,k)=>(v+high[k])/2);
  // Room on every side for a point's neighbours.
  const reach=Math.hypot(...low.map((v,k)=>high[k]-v))||1,density=(SIZE-4)/reach;
  // How far in front a thing must be to count.
  const slack=.008*reach;
  const X=new Float32Array(n),Y=new Float32Array(n),Z=new Float32Array(n),depth=new Float32Array(SIZE*SIZE);
  function cast(dir,seen) {
    const [dx,dy,dz]=dir,l=Math.hypot(dx,dz)||1,rx=dz/l,rz=-dx/l;
    const tx=dy*rz,ty=dz*rx-dx*rz,tz=-dy*rx;
    for(let i=0;i<n;i++) {
      const x=position[3*i]-middle[0],y=position[3*i+1]-middle[1],z=position[3*i+2]-middle[2];
      X[i]=(x*rx+z*rz)*density+SIZE/2;
      Y[i]=(x*tx+y*ty+z*tz)*density+SIZE/2;
      Z[i]=x*dx+y*dy+z*dz;
    }
    depth.fill(-Infinity);
    for(let i=0;i<index.length;i+=3) {
      const a=index[i],b=index[i+1],c=index[i+2],ax=X[a],ay=Y[a],az=Z[a];
      const x1=Math.ceil(Math.min(ax,X[b],X[c])),x2=Math.floor(Math.max(ax,X[b],X[c]));
      if(x1>x2) continue;
      const y1=Math.ceil(Math.min(ay,Y[b],Y[c])),y2=Math.floor(Math.max(ay,Y[b],Y[c]));
      if(y1>y2) continue;
      const bx=X[b]-ax,by=Y[b]-ay,cx=X[c]-ax,cy=Y[c]-ay,den=bx*cy-by*cx;
      if(Math.abs(den)<1e-6) continue;
      const bz=Z[b]-az,cz=Z[c]-az;
      for(let y=y1;y<=y2;y++) for(let x=x1;x<=x2;x++) {
        const u=((x-ax)*cy-(y-ay)*cx)/den,v=((y-ay)*bx-(x-ax)*by)/den;
        if(u<0||v<0||u+v>1) continue;
        const h=az+u*bz+v*cz,k=y*SIZE+x;
        if(h>depth[k]) depth[k]=h;
      }
    }
    // The least of the four pixels about a point, or a deck seen edge-on would shade itself.
    for(let i=0;i<n;i++) {
      const k=Math.floor(Y[i])*SIZE+Math.floor(X[i]);
      if(Math.min(depth[k],depth[k+1],depth[k+SIZE],depth[k+SIZE+1])-Z[i]<slack) seen[i]++;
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
  for(let i=0;i<n;i++) {
    bake[4*i]=Math.round(255*sky[i]/SKY);
    bake[4*i+1]=Math.round(255*light[i]/SUN);
  }
}
