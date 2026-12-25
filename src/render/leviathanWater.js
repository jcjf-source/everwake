/** The Leviathan under the sailing map. It is only ever seen through the water, so the water draws it: the sea's own
 * shader (reachTide.js), the whirlpools' (glWhirlpools.js) and the mist's beyond sight (glAbyss.js) all read `beastUnder`,
 * and the land lies over it. Where it is and how far its wash reaches are seaLife.js's to say. */

const SPAN=Math.sqrt(3);
const fl=v=>v.toFixed(4);

/** GLSL, for the vertex shaders. `uBeast`: where its head is (x and z) and which way it points. `uWash`: how far out its
 * wash is felt (0: there is none) and 1 for a ship running quiet. */
export const beastLift=`
uniform vec4 uBeast;
uniform vec2 uWash;
// The water heaps up over its back as it comes.
float beastLift(vec2 p) {
  if(uWash.x<=0.) return 0.;
  vec2 d=p-uBeast.xy;
  float ahead=dot(d,uBeast.zw), aside=dot(d,vec2(-uBeast.w,uBeast.z));
  float along=ahead>0.?ahead/2.6:ahead/6.5;
  return .34*exp(-along*along-aside*aside/4.4);
}
`;

/** GLSL, after `seaFoam`. x: how dark it makes the water. y: its lights. z: foam. w: the edge of its wash. */
export const beastUnder=`
uniform vec4 uBeast;
uniform vec2 uWash;
vec3 beastTint() { return mix(vec3(1.,.33,.14),vec3(.42,1.,.80),uWash.y); }
vec4 beastUnder(vec2 p, vec2 slope, vec4 lace, float t) {
  vec2 d=p-uBeast.xy;
  float far=length(d);
  if(uWash.x<=0. || far>max(uWash.x+2.,12.)) return vec4(0.);
  // In lengths of a mile, its head to +x, bent by the waves it is seen through.
  vec2 q=(d+slope*.55)*${fl(1/SPAN)};
  q=vec2(dot(q,uBeast.zw),dot(q,vec2(-uBeast.w,uBeast.z)));
  float tail=clamp(-(q.x+.6)/4.8,0.,1.);
  q.y+=.62*tail*tail*sin(q.x*1.05+t*.95);
  float y=abs(q.y);
  // How far inside its outline: a blunt head, a long tail with a fluke, and two wings that beat slowly.
  float half0=q.x>0.?1.06*sqrt(max(0.,1.-q.x*q.x/2.96)):mix(1.06,.10,pow(clamp(-q.x/5.2,0.,1.),.72));
  float body=min(half0-y,min(1.72-q.x,q.x+5.3));
  float reach=(y-.6)/(1.75+.16*sin(t*.8));
  float wing=min(min(-.62*reach-.95*reach*reach+.35-q.x,q.x+1.5+.75*reach),1.-reach)*.8;
  float fluke=min(min(-4.35-.75*y-q.x,q.x+5.0+.95*y),1.15-y)*.8;
  float in0=max(body,max(wing,fluke));
  float dark=smoothstep(-.13,.13,in0)*(.86+.14*smoothstep(0.,.8,in0));
  // It lies in shadow of its own, deeper than the troughs.
  dark=max(dark,.16*exp(-far*far/22.));
  // Four lights down each side of the head.
  float light=0.;
  for(int i=0;i<4;i++) {
    vec2 e=vec2(q.x-1.14+float(i)*.20,y-.44-float(i)*.115);
    light+=exp(-dot(e,e)*190.)*.9+.05*exp(-dot(e,e)*12.);
  }
  light*=.82+.18*sin(t*1.7);
  // The sea breaks along its brow and streams back off it in two torn lines.
  float off=y-(1.18-.34*min(q.x,0.)*step(q.x,0.)*1.5);
  float brow=q.x>0.?length(q)-1.92+.10*sin(t*.9):off-.74;
  float foam=exp(-brow*brow*(q.x>0.?16.:9.))*smoothstep(-4.2,1.2,q.x)*(.45+.75*lace.b);
  // Its wash runs out in rings and breaks where it ends.
  float out0=far/uWash.x;
  float crest=(out0-1.)*uWash.x+.30*(lace.b-.5);
  // (Steep on the side it runs to, and torn on the back of it.)
  float edge=(crest>0.?exp(-crest*crest*70.):exp(crest*3.4))*step(-1.2,crest);
  foam=max(foam*.62,edge*.62);
  float torn=smoothstep(1.02-foam,1.36-foam,lace.r*.8+lace.g*.2)*smoothstep(0.,.1,foam);
  return vec4(dark,light,torn*.85,exp(-crest*crest*16.)*(.42+.58*smoothstep(.35,.75,lace.r)));
}
float beastGlow(vec2 p) {
  float out0=distance(p,uBeast.xy)/max(uWash.x,.01);
  return uWash.x>0.?1.-smoothstep(.35,1.,out0):0.;
}
// The slope of those rings, for the light to run along.
vec2 beastSlope(vec2 p, float t) {
  vec2 d=p-uBeast.xy;
  float far=max(length(d),.01);
  if(uWash.x<=0. || far>uWash.x) return vec2(0.);
  float out0=far/uWash.x;
  return d/far*cos(far*4.4-t*2.1)*.15*smoothstep(.2,.6,out0)*(1.-smoothstep(.8,1.,out0));
}
`;

/** Which way it is to be drawn, from its heading on the chart: a mile there is a step of the grid. */
const turned=(from,to,share)=>from+Math.atan2(Math.sin(to-from),Math.cos(to-from))*share;

/** The layer: it goes from mile to mile without a jump. `frame.beast`: `{x,z,turn,wash,quiet}` or nothing. */
export function createLeviathanWater(scene,U) {
  let shown=null,last=0;
  return ({beast})=>{
    if(!beast) {
      shown=null;
      U.uWash.value.set(0,0);
      return;
    }
    const now=U.uWaterTime.value,dt=Math.max(0,now-last);
    last=now;
    // (With motion off the clock stands still, and it is simply where it is.)
    if(!shown || !dt && !now || Math.hypot(beast.x-shown.x,beast.z-shown.z)>9) shown={...beast};
    else {
      const near=1-Math.exp(-dt/.45),round=1-Math.exp(-dt/.9);
      shown.x+=(beast.x-shown.x)*near;
      shown.z+=(beast.z-shown.z)*near;
      shown.wash+=(beast.wash-shown.wash)*near;
      shown.turn=turned(shown.turn,beast.turn,round);
    }
    U.uBeast.value.set(shown.x,shown.z,Math.cos(shown.turn),Math.sin(shown.turn));
    U.uWash.value.set(shown.wash*SPAN,Number(!!beast.quiet));
  };
}
