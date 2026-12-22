import { angle, bearing, clamp, corsair, CROSS, DEG, distance, GATES, HELM_LIMIT, makeCourse,
  MODES, onRing, SAILS, step } from './courses.js';

export const HULL=36, FOE=43;
export const SHOT_MIN=15, SHOT_MAX=95;
export const ORDERS=['guns','iron','brace'];
export const WEAPONS={
  guns:{name:'Broadside',range:322,half:27*DEG,power:9,noise:27},
  iron:{name:'Harpoon',range:241,half:41*DEG,power:8,noise:-9},
  brace:{name:'Brace',range:0,half:0,power:0,noise:-19},
};
export const START={rings:1,helm:-62,gates:1};
export const STERN=36*DEG;
const RAILS=44;

export function begin(mode) {
  if(!MODES.includes(mode)) throw Error('Unknown duel');
  return {mode,round:1,player:onRing(128,147),enemy:onRing(128,-16),hp:HULL,foe:FOE,wake:42,outcome:null};
}

export function orders(mode) {
  return {course:START[mode],sail:1,weapon:'guns',fire:50};
}

export function valid(state,order) {
  if(!state || state.outcome || !order || !ORDERS.includes(order.weapon)) return false;
  const {course,sail,fire}=order;
  if(!Number.isInteger(fire) || fire<SHOT_MIN || fire>SHOT_MAX ||
     !Number.isInteger(sail) || !SAILS[sail] || !Number.isInteger(course)) return false;
  return state.mode==='helm'?Math.abs(course)<=HELM_LIMIT:course>=0 && course<3;
}

function inside(arc,p) {
  const range=distance(arc.at,p);
  return range>=arc.near && range<=arc.far && Math.abs(angle(bearing(arc.at,p)-arc.h))<=arc.half;
}

// A fixed fan on the water. The middle route is the captain's predicted
// line, independent of what the player actually picks. Narrow flanking
// salvos alternate with wider, range-limited volleys.
export function threat(state,enemy=corsair(state)) {
  const {mode,round,player}=state;
  const at=enemy(1);
  const phase=(round-1)%4;
  const normal=makeCourse(mode,player,orders(mode))(1);
  const aim=phase===2?step(player,player.h,100):normal;
  const h=bearing(at,aim)+(phase===1?-.13:phase===3?.12:0);
  const d=distance(at,aim);
  const near=Math.max(0,d-[33,68,81,50][phase]);
  const far=Math.min(384,d+[30,70,75,52][phase]);
  const half=[16,12,18,14][phase]*DEG;
  const power=[9,11,8,12][phase];
  return {at,h,near:Math.min(near,far-4),far,half,power};
}

function gunArc(at,target,id) {
  const weapon=WEAPONS[id];
  const starboard=angle(bearing(at,target)-at.h)>0;
  const h=id==='guns'?at.h+(starboard?1:-1)*Math.PI/2:at.h;
  const label=id==='guns'?(starboard?'Starboard':'Port'):id==='iron'?'Bow':'Brace';
  return {at,h,near:0,far:weapon.range,half:weapon.half,label};
}

// We resolve at the instant the order specifies. A raking hit needs the
// enemy's stern to face our guns then, not its position at round end.
function sight(sail,enemy,id,percent) {
  const at=sail(percent/100),target=enemy(percent/100);
  const arc=gunArc(at,target,id);
  const range=distance(at,target);
  const hits=id!=='brace' && inside(arc,target);
  const rake=hits && Math.abs(angle(bearing(at,target)-target.h))<=STERN;
  const damage=hits?WEAPONS[id].power+Number(rake)*5+Number(range<142)*2:0;
  const miss=hits || id==='brace'?'':range>arc.far?'Out of range':'Off bearing';
  return {arc,at,target,percent,range,hits,rake,damage,miss};
}

// Only the instant of a shared crossing matters. Passing through a wake
// after the corsair has left it is legal.
function contact(a,b) {
  for(let i=0;i<=100;i++) {
    const t=i/100;
    if(distance(a(t),b(t))<RAILS) return t;
  }
  return null;
}

// An exit that would force both bows together at the start of the next
// turn is unsafe. Test the next committed corsair route, never a future
// player choice. Holding a route may leave a tight but sailable escape.
export function hasRoom(state) {
  const d=distance(state.player,state.enemy);
  if(d>RAILS+SAILS[2]+232) return true;
  const enemy=corsair(state);
  const choices=state.mode==='helm'?[0,-117,117,-60,60]:[1,0,2];
  const trims=state.mode==='helm'?[1,0,2]:[1];
  for(const sail of trims) {
    for(const course of choices) {
      const path=makeCourse(state.mode,state.player,{course,sail});
      if(contact(path,enemy)===null) return true;
    }
  }
  return false;
}

export function plot(state,order) {
  if(!valid(state,order)) return null;
  const sail=makeCourse(state.mode,state.player,order);
  const enemy=corsair(state);
  const incoming=threat(state,enemy);
  const end=sail(1);
  const collision=contact(sail,enemy);
  const danger=inside(incoming,end);
  const gate=state.mode==='gates'?order.course:null;
  const bonus=gate===1 && order.fire>=CROSS*100?4:0;
  const guard=(gate===2?6:0)+(order.weapon==='brace'?9:0);
  const shot=sight(sail,enemy,order.weapon,order.fire);
  const power=shot.hits?shot.damage+bonus:0;
  const dealt=Math.min(power,state.foe);
  const sunk=dealt===state.foe;
  const blast=!sunk && danger?incoming.power:0;
  const hurt=Math.max(0,blast-guard);
  const loud=WEAPONS[order.weapon].noise;
  const rise=Math.max(0,state.wake+loud-(gate===0?20:0));
  const breach=rise>=100;
  const taken=hurt+(breach?9:0);
  const heal=order.weapon==='brace'?Math.min(3,HULL-state.hp):0;
  const hp=Math.max(0,state.hp+heal-taken);
  const foe=state.foe-dealt;
  const wake=breach?28:rise;
  const outcome=hp===0?'lost':sunk?'won':null;
  const next={mode:state.mode,round:state.round+1,player:end,enemy:enemy(1),hp,foe,wake,outcome};
  const trapped=collision===null && !outcome && !hasRoom(next);
  return {state,order:{...order},sail,enemy,end,shot,incoming,trapped,gate:gate===null?null:GATES[gate],
    collision,danger,guard,blast,hurt,heal,breach,taken,dealt,sunk,next};
}

export function windows(plan,id) {
  const spans=[];
  if(id==='brace') return spans;
  for(let t=SHOT_MIN;t<=SHOT_MAX;t++) {
    const shot=sight(plan.sail,plan.enemy,id,t);
    if(!shot.hits) continue;
    if(plan.gate===GATES[1] && t>=CROSS*100) shot.damage+=4;
    const last=spans.at(-1);
    if(last && last.to===t-1 && last.damage===shot.damage) last.to=t;
    else spans.push({from:t,to:t,damage:shot.damage});
  }
  return spans;
}

export function closestWindow(plan,id,preferred) {
  const spans=windows(plan,id);
  let best=preferred,delta=Infinity;
  for(const {from,to} of spans) {
    const candidate=clamp(preferred,from,to);
    if(Math.abs(preferred-candidate)<delta) {
      delta=Math.abs(preferred-candidate);
      best=candidate;
    }
  }
  return best;
}

// A fouled course needs a different heading, no order or Wake is spent.
export function resolve(state,order) {
  const plan=plot(state,order);
  if(!plan || plan.collision!==null || plan.trapped) return null;
  return plan.next;
}
