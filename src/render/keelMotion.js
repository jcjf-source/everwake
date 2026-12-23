/** Near the hull one mile spans enough water for the coast to move quickly.
 * The distant storm and colossal pillars share a smaller parallax. */
const reach=6;
export const MILE=38;
const k=1/Math.sqrt(3);
const limit=(x,a,b)=>Math.max(a,Math.min(b,x));
const ease=t=>t*t*(3-2*t);
const delta=(a,b)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));
const {sin,cos}=Math;

export function underKeel(boat,time,length,beam,swell) {
  const u=boat.x*k,v=boat.z*k;
  const x=u*reach,z=188+v*reach;
  const X=u*MILE,Z=188+v*MILE;
  const d=1-ease(limit((Math.hypot(x,z)-900)/1650,0,1));
  const dx=cos(boat.turn),dz=-sin(boat.turn);
  const probe=(f,a)=>swell.height(X+dx*f-dz*a,Z+dz*f+dx*a,time,d);
  // The keel sits between wave faces. Let the tips meet the oncoming
  // crest briefly before it lifts the centre of the ship.
  const fore=probe(length*.79,0),aft=probe(-length*.79,0);
  const port=probe(0,-beam),starboard=probe(0,beam);
  const level=probe(0,0)*.42+(fore+aft)*.155+(port+starboard)*.135;
  const pitch=limit(Math.atan2(fore-aft,length*1.58),-.31,.31);
  const roll=limit(Math.atan2(port-starboard,beam*2)*.73,-.28,.28);
  return {u,v,x,z,X,Z,level,pitch,roll,crest:fore-level};
}

/** Lock the horizon against the heavy swell. Track the yaw slowly enough
 * that two short tacks do not throw the camera back and forth. */
export function createChase() {
  let last=null,angle,rise,distance,pitch,base;
  return function chase(at,turn,shot,aspect,time,size,motion,focus) {
    const {x,z,level}=at;
    const first=last===null || !motion;
    const step=first?0:limit(time-last,0,.33);
    last=time;
    const lens=first?1:1-Math.exp(-step*3.8);
    const horizon=shot===0,astern=shot===1;
    // Keep the solar rim on the left and the third pillar on the right.
    // Move closer to the ship on narrow screens as the glass widens.
    const narrow=ease(limit((1.24-aspect)/.79,0,1));
    const watching=shot===3 && focus;
    const high=watching && focus.high;
    const landfall=watching && focus.landfall;
    const far=(horizon?153-50*narrow:landfall?155+40*narrow:watching?132:astern?112:88)*size;
    const tall=(horizon?33+4*narrow:watching?(high?118:64):astern?39:15)*size;
    const left=Math.min(-.56,Math.atan2(-1300-x,2370+z+far));
    const right=Math.atan2(1180-x,1500+z+far);
    const yaw=horizon?(left+right)*.5:watching?focus.yaw:astern?Math.PI*.5-turn+.265:-turn;
    const aim=horizon?.037:landfall?-.09:watching?(high?-.5:-.24):astern?-.147:.123;
    if(first) {
      angle=yaw;
      distance=far;
      rise=tall;
      base=level;
      pitch=aim;
    } else {
      angle+=limit(delta(angle,yaw)*(1-Math.exp(-step*2.3)),-step*1.59,step*1.59);
      rise+=(tall-rise)*lens;
      distance+=(far-distance)*lens;
      pitch+=(aim-pitch)*lens;
      base+=(level-base)*(1-Math.exp(-step*4.5));
    }
    const span=horizon?Math.tan(.5*(right-left)+.036):.46;
    const fov=Math.min(horizon?117:102,360/Math.PI*Math.atan(Math.max(horizon?.524:.49,span/aspect)));
    return {x:x-sin(angle)*distance,y:rise+base*.64+sin(time*.54)*.93,
      z:z+cos(angle)*distance,angle,pitch,fov};
  };
}
