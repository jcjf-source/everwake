// Metres east and south. Bearings are clockwise from east.
export const DEG=Math.PI/180;
export const TAU=2*Math.PI;
export const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
export const lerp=(a,b,f)=>a+(b-a)*f;
export const angle=a=>Math.atan2(Math.sin(a),Math.cos(a));
export const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
export const bearing=(a,b)=>Math.atan2(b.z-a.z,b.x-a.x);
export const step=(p,h,d)=>({x:p.x+d*Math.cos(h),z:p.z+d*Math.sin(h)});
// A rudder held over on a fixed length of sail describes a circular arc.
// Use the chord at the middle bearing to avoid dividing by a small radius.
export function helm(start,turn,run) {
  const arc=turn*DEG;
  return t=>{
    const half=t*arc/2;
    const chord=run*t*(Math.abs(half)<1e-7?1:Math.sin(half)/half);
    return {...step(start,start.h+half,chord),h:start.h+2*half};
  };
}
