/** Local water is anchored to the same coordinates as the keel and the
 * wake. The much larger vortex beneath the pillars keeps its own scale. */
import { Vector4 } from '../vendor/three.module.min.js';
import { hexDistance } from '../world/hex.js';
import { MILE } from './keelMotion.js';
import { REEL, RUSH, poolStream } from './whirlpool.js';

const radius=3.8*MILE;
const streams=6;
// Three ridges run in to the throat, down the same spiral as the foam, and turn slowly with it.
const reel=3*REEL, pace=.78;
const smooth=t=>t<=0?0:t>=1?1:t*t*(3-2*t);
export function poolLevel(dx,dz,spin,time) {
  const r2=(dx*dx+dz*dz)/(radius*radius);
  if(!spin || r2>=1) return 0;
  const r=Math.sqrt(r2);
  const rim=1-smooth((r-.42)/.58);
  const phase=3*Math.atan2(dz,dx)*spin+reel*Math.log(Math.max(.1,r))-time*pace;
  return rim*(3.6*Math.sin(phase)*smooth(r/.35)-16*(1-smooth(r/.58)));
}

export const localUniforms=()=>({
  pools:{value:[new Vector4(0,0,0,0),new Vector4(0,0,0,0)]},
  runs:{value:Array.from({length:streams},()=>new Vector4(0,0,0,0))},
  washFront:{value:new Vector4(0,0,0,0)},
});

export function sounding(base,uniforms) {
  const pools=uniforms.pools.value,runs=uniforms.runs.value;
  function set(field,ship) {
    const close=m=>hexDistance(ship.at,m.at);
    const nearest=(a,b)=>close(a)-close(b);
    function place(list,order) {
      for(const [i,v] of list.entries()) {
        const item=order[i];
        if(!item) {v.set(0,0,0,0); continue;}
        const {q,r}=item.at;
        v.set((q+r*.5)*MILE,188+r*Math.sqrt(3)*.5*MILE,item.spin??item.u,item.v??0);
      }
    }
    place(pools,field?.pools.filter(p=>close(p)<20).sort(nearest)??[]);
    place(runs,field?.arrows.filter(a=>!a.eye && close(a)<13).sort(nearest)??[]);
  }
  function height(x,z,time,detail) {
    let level=base.height(x,z,time,detail);
    for(const p of pools) {
      if(p.z) level+=poolLevel(x-p.x,z-p.y,p.z,time);
    }
    return level;
  }
  return {set,height};
}

export const localSurface=`
uniform vec4 pools[2];
const float poolSpan=${radius.toFixed(3)};
float localCrest(vec2 v, float spin) {
  float r=length(v);
  float angle=atan(v.y,v.x+.00001);
  float phase=3.*angle*spin+${reel.toFixed(3)}*log(max(.1,r))-clock*${pace.toFixed(3)};
  return (1.-smoothstep(.42,1.,r))*
    (3.6*sin(phase)*smoothstep(0.,.35,r)-16.*(1.-smoothstep(0.,.58,r)));
}
`;

export const localLift=`
for(int i=0;i<2;i++) {
  if(pools[i].z==0.) break;
  vec2 v=(surface.xz+waveOrigin-pools[i].xy)/poolSpan;
  if(dot(v,v)>1.) continue;
  float spin=pools[i].z;
  float height=localCrest(v,spin);
  vec2 dx=vec2(.006,0.);
  surface.y+=height;
  slope+=(vec2(localCrest(v+dx,spin),localCrest(v+dx.yx,spin))-height)/(.006*poolSpan);
}
`;

// The whirlpool is the sea's own water, darker as it goes down, with the sea's own foam drawn in along the ridges
// and heaped at the lip. `white`: how the foam is lit here.
export const localFoam=`
uniform vec4 runs[${streams}];
uniform vec4 washFront;
${poolStream}
vec3 seaLanes(vec3 colour, vec2 p, vec4 lace, vec2 wind, vec3 white) {
  for(int i=0;i<2;i++) {
    if(pools[i].z==0.) break;
    vec2 v=(p-pools[i].xy)*${(Math.sqrt(3)/MILE).toFixed(6)};
    float r=length(v), rim=r*${(MILE/Math.sqrt(3)/radius).toFixed(6)};
    if(rim>1.) continue;
    vec2 run=poolStream(v,pools[i].z,${RUSH.toFixed(2)});
    float lane=run.x, age=run.y+clock;
    vec4 wide=texture2D(foamLace,vec2(lane*2.-.006*age,age*.055));
    vec4 fine=texture2D(foamLace,vec2(lane*6.+.05*wide.b,age*.13+.37));
    vec4 thread=texture2D(foamLace,vec2(lane*17.+.03*fine.b,age*.31));
    float ridge=sin(18.849556*lane-${(reel*Math.log(radius/MILE*Math.sqrt(3))).toFixed(4)}-clock*${pace.toFixed(3)});
    float inside=1.-smoothstep(.45,.97,rim);
    float lip=r-(2.3+.5*(wide.b-.5));
    lip=exp(-lip*lip*2.4);
    float arms=smoothstep(.30,1.15,.40*ridge+.66*wide.b+.34*fine.b);
    float cover=(.10+.62*arms)*inside+.44*lip*(.30+.70*wide.g);
    cover=clamp(cover*smoothstep(.35,1.7,r),0.,.76);
    // Torn into threads: never a sheet of white.
    float foam=seaFoam(vec4(fine.rg*(.38+.98*thread.rg),fine.ba),cover);
    float dark=smoothstep(.45,2.5,r);
    vec3 water=colour*mix(1.,(.42+.75*thread.g+.35*fine.b)*(.72+.28*ridge),inside*.85);
    // Where it goes over thin, the light comes through it.
    water+=vec3(.105,.010,.014)*lip*(.25+.75*fine.b);
    water=mix(water,white*(.62+.5*thread.r),foam*(.42+.50*cover));
    colour=mix(colour,water*dark,max(inside,.0));
  }
  if(washFront.z>0.) {
    vec2 delta=(p-washFront.xy)/${MILE.toFixed(1)};
    float d=length(delta)+.18*wind.x;
    float boiling=sin(d*14.-clock*3.)*.25+lace.b*.8;
    float wave=exp(-abs(d-3.)*3.);
    colour*=1.-washFront.z*.51*(1.-smoothstep(1.,3.,d));
    colour+=mix(vec3(.75,.25,.12),vec3(.24,.62,.56),washFront.w)*wave*washFront.z*(.59+boiling);
    colour+=vec3(.31,.46,.52)*max(boiling,0.)*washFront.z*(1.-smoothstep(1.1,2.,d));
  }
  for(int i=0;i<${streams};i++) {
    vec4 run=runs[i];
    if(dot(run.zw,run.zw)<.5) break;
    vec2 v=(p-run.xy)/${MILE.toFixed(1)};
    if(dot(v,v)>4.) continue;
    vec2 uv=vec2(dot(v,run.zw),dot(v,vec2(-run.w,run.z)));
    float flow=1.-smoothstep(.22,1.,length(uv*vec2(.5,.92)));
    float streak=sin(uv.y*31.+1.3*sin(uv.x*3.+clock*.65)+wind.x);
    float wash=sin(uv.x*5.-clock*3.+uv.y*6.);
    colour+=flow*vec3(.21,.49,.45)*(.14+smoothstep(1.,2.35,streak+wash+lace.g));
  }
  return colour;
}
`;
