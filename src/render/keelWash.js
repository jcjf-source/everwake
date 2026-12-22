import { Vector4 } from '../vendor/three.module.min.js';

const COUNT=11;
const INTERVAL=.315;

export function createKeelWash() {
  const points=Array.from({length:COUNT},()=>new Vector4());
  let next=0;
  const moved=[];
  // Samples stay in water coordinates where the vessel left them. Each
  // visit records the visible stern rather than the next logical waypoint.
  function sample(time,x,z,turn,thrust,length,beam) {
    const a=Math.cos(turn),b=-Math.sin(turn);
    points[0].set(x+length*a,z+length*b,1.3,(.22+.78*thrust)*.88);
    points[1].set(x+length*.23*a,z+length*.23*b,beam,.22+.78*thrust);
    const u=x-length*.84*a,v=z-length*.84*b;
    if(time>=next) {
      moved.unshift({x:u,z:v,t:time,thrust});
      moved.length=Math.min(COUNT-3,moved.length);
      next=time+INTERVAL;
    }
    points[2].set(u,v,beam*1.32,.17+.83*thrust);
    for(let i=3;i<COUNT;i++) {
      const p=moved[i-3];
      if(!p) {points[i].copy(points[i-1]);points[i].w=0;continue;}
      const age=time-p.t;
      const fade=Math.max(0,1-age/((COUNT-3)*INTERVAL));
      points[i].set(p.x,p.z,beam*1.32+9*age,p.thrust*fade);
    }
  }
  return {points,sample};
}

export const keelWash=`
#ifdef ON_PASSAGE
uniform vec4 track[${COUNT}];
// Cast a soft shadow in the water and catch the forward lantern in
// broken wavelets. This remains visible alongside a stationary ship.
vec3 underHull(vec2 p,vec3 colour,float froth) {
  vec2 bow=track[0].xy,stern=track[2].xy;
  vec2 axis=bow-stern;
  float halfLength=max(1.,length(axis)*.56);
  vec2 local=p-mix(stern,bow,.46);
  vec2 n=normalize(axis);
  vec2 across=vec2(-n.y,n.x);
  float beam=max(1.,track[1].z);
  float d=length(vec2(dot(local,n)/halfLength,dot(local,across)/(beam*1.28)));
  float shadow=1.-smoothstep(.54,1.66,d+froth*.13);
  float glow=1.-smoothstep(.01,beam*2.3,length(p-bow));
  return colour*(1.-.69*shadow)+vec3(.41,.174,.057)*glow*glow*froth;
}
float trailingFoam(vec2 p,float chop,float froth) {
  if(distance(p,track[1].xy)>254.) return 0.;
  float foam=0.;
  vec4 a=track[0];
  for(int i=1;i<${COUNT};i++) {
    vec4 b=track[i];
    vec2 along=b.xy-a.xy;
    float f=clamp(dot(p-a.xy,along)/max(.001,dot(along,along)),0.,1.);
    vec4 nearTrack=mix(a,b,f);
    float d=distance(p,nearTrack.xy)/nearTrack.z;
    float curl=abs(d-.94-.31*chop-.123*froth);
    float bow=1.-smoothstep(.06,.47,curl);
    float bubbles=1.-smoothstep(.06,.93,d);
    foam=max(foam,nearTrack.w*(.94*bow+.59*bubbles));
    a=b;
  }
  return foam*(.28+.88*froth+.71*chop);
}
#endif
`;
