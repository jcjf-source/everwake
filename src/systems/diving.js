/** The bell moves one row at a time. A sideways move costs one extra
 * air. The same seeded field is reconstructed from the path on reload.
 * The haul becomes permanent only after a safe ascent. */
import { hashInts } from '../core/rng.js';
import { portName } from '../data/archipelago.js';
import { isInt, isPlain } from './saveValues.js';
import { hexDistance } from '../world/hex.js';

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
  return Array.from({length:deeper(m)},(_,d)=>[0,1,2].map(lane=>{
    const roll=hashInts(w.seedNumber,m.at.q,m.at.r,d*3+lane);
    const key=lane===1 && d%3===0 ? 'water':cells[roll%cells.length];
    return {...symbols[key],key,lane,row:d};
  }));
}
function descent(step,at) {
  return {...step, cost:1+(step.cost??0)+Math.abs(step.lane-at)};
}
export function bellStatus(w,s) {
  const mark=divingMark(w,s), {path,pumped}=s.dive;
  const rows=diveField(w,mark);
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
  const paths=(rows[level]??[]).filter(t=>Math.abs(lane-t.lane)<=1).map(t=>descent(t,lane));
  return {mark,rows,air,lane,level,pearls,silver,noise,paths};
}

export function diveOrders(w,s) {
  const {paths,air,level,pearls,silver}=bellStatus(w,s);
  const list=paths.map(t=>{
    const hint=[t.cost<0?'+'+(-t.cost)+' air':t.cost+' air',t.pearls&&'+'+t.pearls+' pearls',t.silver&&'+'+t.silver+' silver',t.noise&&'+'+t.noise+' Wake'].filter(Boolean);
    return {id:'dive.'+t.lane,label:['Left','Middle','Right'][t.lane]+' · '+t.title,hint:hint.join(' · '),disabled:t.cost>air};
  });
  if (!s.dive.pumped && s.repairs) list.push({id:'dive.pump',label:'Pump air',hint:'+5 air · Spend one repair kit'});
  list.push({id:'dive.rise',label:'Surface',hint:level+' air · Take '+pearls+' pearls and '+silver+' silver',disabled:level>air || !level});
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
  } else if (id==='dive.rise') {
    const {mark,pearls,silver,noise}=bellStatus(w,s);
    s.pearls=(s.pearls??0)+pearls;
    s.bank+=silver;
    s.wake=Math.min(99,s.wake+noise);
    s.taken.push(mark.id);
    s.dive=null;
    s.note=portName(mark.port)+' dive recovered '+pearls+' pearls and '+silver+' silver.'+(noise?' The noise carried.':'');
  } else {
    s.dive.path.push(+id.slice(-1));
    const {level,air,rows}=bellStatus(w,s);
    s.note=level>air?'Too little air to rise. Pump, find air or cut free.':level===rows.length?'The strongbox holds four extra pearls. Surface with your haul.':'Descent to '+level*10+' fathoms. Keep '+level+' air for the ascent.';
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
