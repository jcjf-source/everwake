/** The bell moves one row at a time. A sideways move costs one extra
 * air. The same seeded field is reconstructed from the path on reload.
 * The haul becomes permanent only after a safe ascent. */
import { hashInts } from '../core/rng.js';
import { portName } from '../data/archipelago.js';
import { isInt, isPlain } from './saveValues.js';
import { hexDistance } from '../world/hex.js';
import { LIFT_AIR, LIFT_WAKE, SUNKEN } from '../data/sunkenGear.js';

export const deeper = m => 5+Math.floor((m.sea+1)/2);
export const airSupply = s => 12+2*(s.bell??0);
export const divingMark = (w,s) => w.chart.marks.find(m=>m.id===s.dive?.id);
export const symbols = {
  water: {title:'Open water',sign:'·',colour:'#99c8d7'},
  pearl: {title:'Pearl bed',sign:'◆',colour:'#fff1cf',pearls:2},
  net: {title:'Tangled nets',sign:'#',colour:'#f1b889',cost:2,pearls:3},
  valve: {title:'Air pocket',sign:'O',colour:'#b8fff2',cost:-3},
  tide: {title:'Crosscurrent',sign:'≈',colour:'#98c6fd',cost:1,silver:10},
  chest: {title:'Purser’s chest',sign:'+',colour:'#fed16d',silver:15},
  skull: {title:'Bone vault',sign:'!',colour:'#ff9978',noise:18,pearls:4},
};
const cells=['water','pearl','net','valve','tide','chest','skull'];
export function diveField(w,m) {
  const rows=Array.from({length:deeper(m)},(_,d)=>[0,1,2].map(lane=>{
    const roll=hashInts(w.seedNumber,m.at.q,m.at.r,d*3+lane);
    const key=lane===1 && d%3===0 ? 'water':cells[roll%cells.length];
    return {...symbols[key],key,lane,row:d};
  }));
  // A rare solid wall of nets can rule out every ascent with a lift,
  // even with a pump. Give the first empty centre cell trapped air. The
  // worst straight descent then fits the local bell and one repair kit.
  if (liftReserve(rows)[0][1]>airSupply(SUNKEN[m.sea])+5) {
    rows[0][1]={...symbols.valve,key:'valve',lane:1,row:0};
  }
  return rows;
}
function descent(step,at) {
  return {...step, cost:1+(step.cost??0)+Math.abs(step.lane-at)};
}

/** Minimum air needed, from this lane and depth, to reach the bottom
 * and return with the fitting. Count air pockets on the way down, but
 * never let a later one pay for an earlier move. */
export function liftReserve(rows,seals=[]) {
  const reserve=Array.from({length:rows.length+1},()=>[0,0,0]);
  reserve[rows.length].fill(rows.length+LIFT_AIR);
  for(let i=rows.length-1;i>=0;i--) {
    for(let from=0;from<3;from++) {
      let need=Infinity;
      for(const step of rows[i]) {
        if(Math.abs(step.lane-from)>1 || seals[i]!=null && step.lane!==seals[i]) continue;
        const cost=descent(step,from).cost;
        need=Math.min(need,Math.max(0,cost+reserve[i+1][step.lane]));
      }
      reserve[i][from]=need;
    }
  }
  return reserve;
}

// Two locks hold the fitting to the wreck. The surrounding debris and
// ordinary dive costs stay identical to earlier saves. Choose a seeded
// pair that asks the bell to work near its rating, allowing one pump.
export function wreckSeals(w,mark,rows=diveField(w,mark)) {
  const roll=hashInts(w.seedNumber,mark.at.q,mark.at.r,812);
  const air=airSupply(SUNKEN[mark.sea]);
  const target=air+(roll%8)-3;
  let best=null;
  for(let i=0;i<9;i++) {
    const pair=(roll+i)%9;
    const seals=Array(rows.length).fill(null);
    seals[1]=pair%3;
    seals[rows.length-2]=Math.floor(pair/3);
    const reserve=liftReserve(rows,seals);
    const cost=reserve[0][1];
    const score=Math.abs(cost-target)+(cost>air+5?50:0);
    if(!best || score<best.score) best={score,reserve,seals};
  }
  return best;
}

export function liftStatus(s,stats) {
  const {mark,rows,air,level,lane,reserve,seals}=stats;
  const part=SUNKEN[mark.sea];
  const owned=s.parts.includes(part.id);
  const kit=!s.dive.pumped && s.repairs>0;
  const rated=(s.bell??0)>=part.bell;
  const passed=seals.slice(0,level);
  const keys=passed.filter((key,i)=>key!=null && key===s.dive.path[i]).length;
  const missed=passed.some((key,i)=>key!=null && key!==s.dive.path[i]);
  const short=Math.max(0,reserve[level][lane]-air);
  return {part,owned,rated,kit,short,reserve,keys,missed,
    ready:!owned && rated && keys===2 && !short && level===rows.length};
}

export function bellStatus(w,s) {
  const mark=divingMark(w,s), {path,pumped}=s.dive;
  const rows=diveField(w,mark);
  const {reserve,seals}=wreckSeals(w,mark,rows);
  let air=airSupply(s)+(pumped?5:0), lane=1, pearls=0, silver=0, noise=0;
  path.forEach((l,i)=>{
    const step=descent(rows[i][l],lane);
    air-=step.cost;
    lane=l;
    pearls+=step.pearls??0;
    silver+=step.silver??0;
    noise+=step.noise??0;
  });
  const level=path.length;
  if (level===rows.length) { pearls+=4; silver+=12+3*mark.sea; }
  const paths=(rows[level]??[]).filter(t=>Math.abs(lane-t.lane)<=1).map(t=>{
    const step=descent(t,lane);
    const seal=seals[level]===t.lane;
    const lift=seals[level]!=null && !seal?Infinity:step.cost+reserve[level+1][t.lane];
    return {...step,seal,lift,margin:air-step.cost-(level+1)};
  });
  return {mark,rows,air,lane,level,pearls,silver,noise,paths,seals,reserve};
}

export function diveOrders(w,s) {
  const stats=bellStatus(w,s);
  const {paths,air,level,pearls,silver,noise,rows}=stats;
  const list=paths.map(t=>{
    const hint=[t.cost<0?'+'+(-t.cost)+' air':t.cost+' air',t.pearls&&'+'+t.pearls+' pearls',t.silver&&'+'+t.silver+' silver',t.noise&&'+'+t.noise+' Wake'].filter(Boolean);
    return {id:'dive.'+t.lane,label:['Left','Middle','Right'][t.lane]+' · '+t.title,hint:hint.join(' · '),disabled:t.cost>air};
  });
  if (!s.dive.pumped && s.repairs) list.push({id:'dive.pump',label:'Pump air',hint:'+5 air · Spend one repair kit'});
  const wake=extra=>Math.min(99,s.wake+noise+extra);
  if (level===rows.length) {
    const {part,owned,rated,ready,missed}=liftStatus(s,stats);
    if(!owned) list.push({id:'dive.lift',label:'Lift '+part.name+' & rise',disabled:!ready,
      hint:missed?'Missed a seal':rated?(level+LIFT_AIR)+' air · Keep haul · Wake '+wake(LIFT_WAKE):'Needs bell '+part.bell});
  }
  list.push({id:'dive.rise',label:'Surface',hint:level+' air · Take '+pearls+' pearls and '+silver+' silver · Wake '+wake(0),disabled:level>air || !level});
  list.push({id:'dive.cut',label:'Cut free',hint:'Leave haul · Retry later'});
  return list;
}
export function diveAction(w,s,id) {
  if (id==='dive.cut') {
    s.note='The line parts. The diving party swims clear, leaving the haul below.';
    s.dive=null;
  } else if (id==='dive.pump') {
    s.dive.pumped=true;
    s.repairs--;
    s.note='Fresh air bubbles into the bell.';
  } else if (id==='dive.rise' || id==='dive.lift') {
    const stats=bellStatus(w,s);
    const {mark,pearls,silver,noise}=stats;
    const part=id==='dive.lift'?SUNKEN[mark.sea]:null;
    if(part) s.parts.push(part.id);
    s.pearls=(s.pearls??0)+pearls;
    s.bank+=silver;
    s.wake=Math.min(99,s.wake+noise+(part?LIFT_WAKE:0));
    s.taken.push(mark.id);
    s.dive=null;
    s.note=portName(mark.port)+' dive recovered '+pearls+' pearls and '+silver+' silver.'+
      (part?' '+part.name+' in the locker. Wake '+s.wake+'.':noise?' The noise carried.':'');
  } else {
    s.dive.path.push(+id.slice(-1));
    const {level,air,rows}=bellStatus(w,s);
    s.note=level>air?'Too little air to rise. Pump, find air or cut free.':level===rows.length?'The strongbox holds four extra pearls. Choose your ascent.':'Descent to '+level*10+' fathoms. Keep '+level+' air for the ascent.';
  }
}
export function diveFits(w,s) {
  if (s.dive==null) return true;
  const m=divingMark(w,s),d=s.dive;
  if (s.shore || s.raid || s.battle || m?.type!=='dive' || s.taken.includes(m.id) || hexDistance(s.at,m.at)>1
      || !s.sites.includes(m.port+'.0') || !isPlain(d) || typeof d.pumped!=='boolean'
      || !Array.isArray(d.path) || d.path.length>deeper(m)) return false;
  let lane=1,air=airSupply(s)+Number(d.pumped)*5;
  const rows=diveField(w,m);
  return d.path.every((l,i)=>{
    if (!isInt(l,0,2) || Math.abs(l-lane)>1) return false;
    air-=descent(rows[i][l],lane).cost;
    lane=l;
    return air>=0;
  });
}
