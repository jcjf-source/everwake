/** The shape of the whirlpools on the sailing map, the twelve on the chart and the great one between the pillars.
 * The water, the ship and the marks all take the same hollow: the shaders from `poolShape`, everything placed by
 * script from `hollowAt`. All in hex sizes. Which hexes are dangerous is seaLanes.js's to say, and never read from here. */

/** How many the map's shaders know of at once: those nearest the middle of the view. */
export const POOLS=5;
/** How far out the sea is drawn down. Past it the water lies as it did. */
export const RIM=5.9;
/** How deep the middle is, and how wide the hollow is half way down. */
const DEEP=1.5, WAIST=1.3;
/** From here out the slope is eased off, to nothing at the rim. */
const EASE=2.9;
/** The Black Abyss is the same hollow, so many times over. Its rim takes in the feet of the pillars. */
export const ABYSS=3.55;

const smooth=(a,b,v)=>{const t=Math.min(1,Math.max(0,(v-a)/(b-a)));return t*t*(3-2*t);};
/** How far below the sea the water stands, `r` out from the middle. (A free vortex: it falls as 1/r² does.) */
export const hollow=(r,size=1)=>{
  const u=r/size;
  return u>=RIM?0:size*DEEP/(1+(u/WAIST)**2)*(1-smooth(EASE,RIM,u));
};

const fl=v=>v.toFixed(4);
/** What stands for the way it turns in one that has filled in: it lies flat, and still calms the swell. */
export const STILL=.5;
/** GLSL. `uPools`: x and z of each, which way it turns (1, -1 or STILL; 0: none) and its size (1, or the abyss's). */
export const poolShape=`
uniform vec4 uPools[${POOLS}];
// (For a pool of size 1. Another's is this many times as wide and as deep.)
float poolHollow(float r) {
  float u=r*${fl(1/WAIST)};
  return ${fl(DEEP)}/(1.+u*u)*(1.-smoothstep(${fl(EASE)},${fl(RIM)},r));
}
// How far the sea is drawn down here, and how much of its own swell is left.
vec2 poolPull(vec2 p) {
  vec2 pull=vec2(0.,1.);
  for(int i=0;i<${POOLS};i++) {
    if(uPools[i].z==0.) break;
    float r=distance(p,uPools[i].xy)/uPools[i].w;
    if(r>=${fl(RIM)}) continue;
    pull.x+=poolHollow(r)*uPools[i].w*floor(abs(uPools[i].z));
    pull.y*=smoothstep(${fl(RIM*.5)},${fl(RIM)},r);
  }
  return pull;
}
`;

/** How many times further round than in the water runs, and its speed round times the distance out: the abyss is slower for its size. */
export const REEL=3.3, RUSH=3.4, SLOW=1.3;
/** GLSL, in a fragment shader: which way `v` points, in whole turns, so a pattern that repeats a whole number of times in
 * one meets itself. Where the angle jumps from one end of its range to the other it is read from the other side. */
export const wholeTurn=`
float wholeTurn(vec2 v) {
  float a=atan(v.y,v.x), b=a<0.?a+6.2831853:a;
  return (fwidth(a)<=fwidth(b)?a:b)/6.2831853;
}
`;
/** GLSL, after `wholeTurn`. The water runs round as a free vortex does, faster the nearer the middle, and slowly in. Two
 * things never change for a drop on its way: which lane of the spiral it is in, and when it will be gone. Foam and ripples
 * read by those two are carried exactly as the water is, drawn out where it runs fast, and never wind up however long it
 * turns. `v`: from the middle, as in a pool of size 1. `rush`: RUSH, or SLOW for the abyss. */
export const poolStream=`${wholeTurn}
vec2 poolStream(vec2 v, float spin, float rush) {
  float r=max(length(v),.02);
  return vec2(wholeTurn(vec2(v.x,v.y*spin))+${fl(REEL/(2*Math.PI))}*log(r),${fl(REEL)}*r*r/(2.*rush));
}
`;

/** Where a hex's middle lies. */
export const poolAt=({q,r})=>({x:Math.sqrt(3)*(q+r/2),z:1.5*r});
/** How far below the sea the water stands at a place. `pools`: `[{x,z,size}]` (`size`: 1 if not given). */
export function hollowAt(pools,x,z) {
  let down=0;
  for(const p of pools) down+=hollow(Math.hypot(x-p.x,z-p.z),p.size);
  return down;
}
/** How a hull lies in one: how far down, and how it leans, bow up and to its left side (as glFigures.js turns it).
 * It bridges the slope from end to end, and is never tipped as far as the throat falls. */
export function rideOn(pools,x,z,turn,length=.95,beam=.42) {
  if(pools.every(p=>Math.hypot(x-p.x,z-p.z)>RIM*(p.size??1)+length)) return null;
  const ax=Math.cos(turn),az=-Math.sin(turn);
  const at=(f,s)=>-hollowAt(pools,x+ax*f-az*s,z+az*f+ax*s);
  const bow=at(length,0),stern=at(-length,0),left=at(0,beam),right=at(0,-beam);
  const lean=v=>Math.max(-.42,Math.min(.42,v));
  return {y:at(0,0)*.4+(bow+stern+left+right)*.15,
    pitch:lean(Math.atan2(bow-stern,2*length)),heel:lean(Math.atan2(left-right,2*beam))};
}
