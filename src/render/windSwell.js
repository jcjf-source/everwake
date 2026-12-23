/** Long waves are seen in two places. The vertex shader lifts the water
 * and the close sailing view samples the same field along the keel. */
const waves=[
  // unit direction, length, phase, amplitude and its change with the wind
  [.292,.956,242,.35,2.9,3.4,'group'],
  [-.543,.840,173,2.9,4.7,-3.4,'group'],
  [.076,.997,113,.88,1.2,2,'gust'],
  [.826,.564,91,4.1,2.1,-1.5,'gust'],
  [-.118,.993,331,1.9,3.35,0],
  [.638,.77,152,5.7,1.84,0],
  [-.895,.446,208,3.6,0,2.2,'gust'],
  [-.34,.940,81,.91,0,1.37,'detail'],
  [-.37,.929,62,1.6,0,1.2,'detail'],
  [.46,.888,44,5.3,0,.74,'detail'],
  // Short seas around the ship, too fine for the mesh further out.
  [-.21,.978,29,2.2,0,.52,'near'],
  [.62,.785,20,.4,0,.31,'near'],
];
const scalar=n=>Number.isInteger(n)?n+'.':String(n);
// (The ship is always within reach of the short seas, so the hull takes them whole.)
const warpCross=i=>i>=4 && i<8;

export const windWaves=waves.map(([dx,dz,len,phase,base,change,field],i)=>{
  const amp=scalar(base)+(change?(change>0?'+':'')+scalar(change)+'*'+field:'');
  const point=warpCross(i)?'crossSea':'at';
  return (i===6?'#if WATER_QUALITY > 0\nfloat detail=1.-smoothstep(900.,2550.,distanceOut);\nfloat near=1.-smoothstep(170.,460.,distance(p,cameraPosition.xz));\n':'')
    +`wave(${point},vec2(${dx},${dz}),${scalar(len)},${amp},${phase},offset,gradient,pressure);`;
}).join('\n')+'\n#endif';

// A 256 square, linearly filtered and repeated, as in createReachSky.
// Account for the half-texel at either edge when sampling across the seam.
function windAt(bytes,u,v) {
  const x=u*256-.5,z=v*256-.5;
  const i=Math.floor(x),j=Math.floor(z);
  const a=(i&255),b=((i+1)&255),c=(j&255)<<8,d=((j+1)&255)<<8;
  const f=x-i,g=z-j;
  return ((bytes[c+a]*(1-f)+bytes[c+b]*f)*(1-g)+(bytes[d+a]*(1-f)+bytes[d+b]*f)*g)/255;
}

const speeds=waves.map(([,,length])=>Math.sqrt(9.81*Math.PI*2/length));
export function sampleSwell(bytes,low=false) {
  function displace(x,z,t,detail,at) {
    const a=Math.sin(x*.0071+z*.0027-t*.17),b=Math.cos(x*.005+z*.009+t*.13);
    const group=windAt(bytes,(x-3*t)/65536,(z-11*t)/65536);
    const gust=windAt(bytes,(x+6*t)/34400,(z-7*t)/34400);
    let u=0,h=0,v=0;
    for(let i=0;i<(low?6:waves.length);i++) {
      const [dx,dz,len,phase,base,change,field]=waves[i];
      const p=warpCross(i)?x-19*b:x+27*a;
      const q=warpCross(i)?z-19*a:z+27*b;
      const amp=base+change*(field==='group'?group:field==='gust'?gust:detail);
      const angle=(p*dx+q*dz)*Math.PI*2/len-t*speeds[i]+phase;
      const drift=.79*amp*Math.cos(angle);
      u+=dx*drift;
      h+=amp*Math.sin(angle);
      v+=dz*drift;
    }
    at.x=x+u;
    at.z=z+v;
    at.y=h;
    return at;
  }
  const at={};
  // Invert the horizontal Gerstner displacement. The sailing view stays
  // on open water, outside the vortex and the coast's rebound.
  function height(x,z,t,detail=1) {
    let a=x,b=z;
    for(let i=0;i<7;i++) {
      displace(a,b,t,detail,at);
      a+=x-at.x;
      b+=z-at.z;
    }
    return at.y;
  }
  return {height,displace:(x,z,t,detail=1)=>displace(x,z,t,detail,{})};
}
