import { hexEquals, hexSubtract, hexToPixel, pixelToHex } from '../world/hex.js';
import { MILE } from './keelMotion.js';
import { SEA } from './reachSky.js';

const radius=1/Math.sqrt(3);
export const ROSE_RANGE=12;
export const relativeMiles=(from,to)=>hexToPixel(hexSubtract(to,from),radius);

export function offsetMiles(from,x,y) {
  const p=hexToPixel(from,radius);
  return pixelToHex(p.x+x,p.y+y,radius);
}

// The chase camera lives in a compressed world. Resolve taps relative to
// the moving keel, then uncompress the water at the same scale as the coast.
// The top half of the picture still gives a bearing, even above the horizon.
export function waterAim({origin,direction},at) {
  const {x,y,z}=direction;
  const horizontal=Math.hypot(x,z);
  if(horizontal<1e-6) return null;
  const range=(origin.y-SEA)/Math.max(.0001,-y);
  const reach=MILE*ROSE_RANGE*1.5;
  const dx=origin.x-at.x+x*range,dz=origin.z-at.z+z*range;
  const fraction=Math.min(1,reach/Math.max(.01,Math.hypot(dx,dz)));
  return pixelToHex(at.u+dx*fraction/MILE,at.v+dz*fraction/MILE,radius);
}

// Painted cameras have no depth buffer. Match the angle of the 3D lens
// and stretch the foreground out to the same long bearing at the horizon.
export function lensAngle(turn,shot,focus) {
  return shot===0?0:shot===3 && focus?focus.yaw:shot===1?Math.PI*.5-turn+.265:-turn;
}
export function paintedAim(from,turn,shot,x,y,focus) {
  const heading=lensAngle(turn,shot,focus);
  const range=Math.min(1.5,Math.max(-.35,(y+.42)*2.55));
  const forward=range*ROSE_RANGE,side=x*(4+Math.max(0,forward)*.63);
  const s=Math.sin(heading),c=Math.cos(heading);
  return offsetMiles(from,forward*s+side*c,-forward*c+side*s);
}

// Dial coordinates are fractions of the usable radius. Favour a visible
// pin over empty water within a fingertip of its centre.
export function roseAim(from,pins,u,v) {
  const distance=Math.hypot(u,v);
  if(distance<.134) return null;
  const scale=ROSE_RANGE/Math.max(1,distance);
  const x=u*scale,y=v*scale;
  let best=1.13,hit;
  for(const pin of pins) {
    if(hexEquals(pin.at,from)) continue;
    const d=Math.hypot(x-pin.x,y-pin.y);
    if(d>=best) continue;
    best=d;
    hit=pin.at;
  }
  return hit??offsetMiles(from,x,y);
}
