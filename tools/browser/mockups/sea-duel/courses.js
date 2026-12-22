/** The tabletop is local to this mock encounter. A metre east is +x, south
 * is +z, with bearings measured clockwise from east. Sample the same curve
 * for the water markings, gun tests, animation and final position. */
export const DEG=Math.PI/180;
export const TAU=2*Math.PI;
export const RADII=[76,128,180];
export const MODES=['rings','helm','gates'];
export const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
export const lerp=(a,b,f)=>a+(b-a)*f;
export const angle=a=>Math.atan2(Math.sin(a),Math.cos(a));
export const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
export const bearing=(a,b)=>Math.atan2(b.z-a.z,b.x-a.x);
export const origin={x:0,z:0};
export const step=(p,h,d)=>({x:p.x+d*Math.cos(h),z:p.z+d*Math.sin(h)});
export const polar=(r,h)=>({...step(origin,h,r),h:h-Math.PI/2});
const ease=f=>f*f*f*(10-15*f+6*f*f);

export function onRing(radius,at) {
  return polar(radius,at*DEG);
}

// A ship changing stream carries her heading through the start and end.
// She makes an angular gain by taking the shorter inside passage.
function orbit(start,radius,length) {
  const from=distance(origin,start);
  const a=bearing(origin,start);
  const sweep=length/((radius+from)*.5);
  return t=>{
    const r=lerp(from,radius,ease(t));
    const p=polar(r,a-sweep*t);
    const radial=(radius-from)*30*t*t*(1-t)*(1-t);
    p.h+=Math.atan2(radial,r*sweep);
    return p;
  };
}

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

export const GATES=[
  {name:'Foam',effect:'−20 Wake',first:-99,second:30,run:151,colour:'#6ff4e1'},
  {name:'Crest',effect:'+4 damage',first:-20,second:-79,run:192,colour:'#ffd087'},
  {name:'Shelter',effect:'6 guard',first:53,second:-58,run:141,colour:'#b5caff'},
];
export const CROSS=.46;

// Each break in the wave opens onto a different current. Keep the bow
// tangent through the gap. The wake then bends back towards the duel.
function weave(start,id) {
  const {first,second,run}=GATES[id];
  const up=helm(start,first,run*CROSS);
  const down=helm(up(1),second,run*(1-CROSS));
  return t=>t<CROSS?up(t/CROSS):down((t-CROSS)/(1-CROSS));
}

export const HELM_LIMIT=117;
export const SAILS=[110,165,213];
export const HELM_DETENTS=[-104,-52,0,52,104];
export function makeCourse(mode,ship,order) {
  if(mode==='rings') return orbit(ship,RADII[order.course],151);
  if(mode==='gates') return weave(ship,order.course);
  return helm(ship,order.course,SAILS[order.sail]);
}

// Inverse of helm(). A point off the bow gives the mid-bearing of the
// circle chord. Trimming the sails is independent of how hard we turn.
export function turnTowards(ship,point) {
  const n=Math.round(2*angle(bearing(ship,point)-ship.h)/DEG);
  return n===0?0:clamp(n,-HELM_LIMIT,HELM_LIMIT);
}

// The corsair commits before the captain plots a course. Her helm cannot
// react to a changed preview. She crosses our wake to line up a broadside
// when close and turns to pursue if we escape into open water.
export function corsair(state) {
  const {enemy,player,round,mode}=state;
  const i=(round-1)%6;
  if(round===1) return orbit(enemy,128,130);
  if(mode==='rings') {
    const radius=RADII[[1,0,0,1,2,1][i]];
    const separation=angle(bearing(origin,enemy)-bearing(origin,player)+Math.PI);
    const run=clamp([130,155,119,170,138,171][i]+43*separation,106,191);
    return orbit(enemy,radius,run);
  }
  const d=distance(enemy,player);
  const target=step(player,player.h,Math.min(99,d*.45));
  const radial=bearing(enemy,target);
  const side=angle(radial-enemy.h)<0?-1:1;
  const tangent=clamp(90+(198-d)*.38,5,122);
  const want=radial-side*tangent*DEG;
  const rudder=clamp(angle(want-enemy.h)/DEG*1.65,-116,116);
  return helm(enemy,rudder,clamp(146+(d-202)*.43,115,232));
}

export function samples(path,last=1,n=40) {
  return Array.from({length:n+1},(_,i)=>path(last*i/n));
}
