import { isHex, isInt, isPlain } from './saveValues.js';
import { hexEquals } from '../world/hex.js';
import { port, mooring } from '../world/seaChart.js';
import { HULLS, PARTS, SYSTEMS, MAX_RANK, capacity } from '../data/shipyard.js';
import { FOES, maxHull } from './naval.js';
import { intentOK } from './navalIntents.js';
import { OFFICERS, mate, recruited, drills } from '../data/company.js';

const list = (a,ok,max=1000) => Array.isArray(a) && a.length<=max && a.every(ok) && new Set(a).size===a.length;
const text = x => typeof x==='string' && x.length<800;
const lane = n => isInt(n,0,6);

function battleOK(b,s,w) {
  if (!b) return b===null && s.quarry===null;
  if (!isPlain(b) || !Object.hasOwn(FOES,b.kind) || !text(s.quarry) || !intentOK(b)) return false;
  if (!['guardian','pursuit'].includes(s.quarry) && !w.chart.marks.some(m=>m.id===s.quarry && m.kind===b.kind)) return false;
  if ((s.quarry==='guardian')!==!!s.shore || (s.quarry==='guardian' && s.chains>=6)) return false;
  return isInt(b.seed) && isInt(b.hp,0,b.maxHp) && isInt(b.maxHp,1) && isInt(b.round,1)
    && isInt(b.pos,1,5) && isInt(b.enemy,1,5) && lane(b.weak) && Math.abs(b.weak-b.enemy)<=1
    && [1,-1].includes(b.facing) && isInt(b.crew,0,20) && isInt(b.guard) && isInt(b.power,1)
    && isInt(b.shots) && isInt(b.bonus) && isInt(b.fire,0,3) && list(b.targets,lane,7)
    && isInt(b.startCrew??4,1,20) && isInt(b.boarded??0,0,1)
    && Array.isArray(b.used) && b.used.every(text) && isPlain(b.charges)
    && s.slots.every(id=>isInt(b.charges[id],0,PARTS[id].uses))
    && !!b.breach===(s.wake>=100) && (b.hp>0 || b.breach);
}

export function fleetFits(s,w,pos) {
  if (!isPlain(s) || s.version!==1 || !isHex(s.at) || !w.isSailable(s.at)) return false;
  if (s.course!=null && (s.shore || !isHex(s.course) || !w.isSailable(s.course))) return false;
  if (!list(s.fleet,i=>isInt(i,0,HULLS.length-1)) || !s.fleet.includes(s.hullId)) return false;
  if (!list(s.parts,k=>text(k) && Object.hasOwn(PARTS,k)) || !list(s.slots,k=>s.parts.includes(k),HULLS[s.hullId].slots)) return false;
  if (!isPlain(s.ranks) || !Object.keys(SYSTEMS).every(k=>isInt(s.ranks[k],0,MAX_RANK))) return false;
  if (!isInt(s.hull,1,maxHull(s)) || !isInt(s.cargo,0,capacity(s)) || !isInt(s.chains,0,6)
      || !isInt(s.repairs,0,4) || ![1,-1].includes(s.heading) || !text(s.note)) return false;
  if (!['bank','wake','trip','miles','kills','victories','losses','contracts','crossing','season'].every(k=>isInt(s[k]))) return false;
  if (!Array.isArray(s.damage) || s.damage.length!==3 || !s.damage.every(d=>typeof d==='boolean')) return false;
  if (!Array.isArray(s.reports) || s.reports.length>12 || !s.reports.every(text)) return false;
  const sites = new Set(Object.values(w.chart.sites).flat().map(t=>t.id));
  if (!list(s.sites,k=>sites.has(k)) || !list(s.visits,id=>!!port(w,id))
      || !list(s.taken,id=>w.chart.marks.some(m=>m.id===id))) return false;
  const officer=id=>text(id) && Object.hasOwn(OFFICERS,id);
  if (!isInt(s.priorPorts??0,0,s.season*42) || !isInt(s.trained??0) || drills(s)<0
    || !list(s.recruits??[],officer) || !officer(mate(s)) || !recruited(s,mate(s))) return false;
  if (s.bounty!==null && !w.chart.marks.some(m=>m.id===s.bounty && m.type==='hunt' && !s.taken.includes(m.id))) return false;
  if (s.shore===null) {
    if (!hexEquals(s.at,pos)) return false;
  } else if (!port(w,s.shore) || !hexEquals(s.at,mooring(w,s.shore)) || w.islandAt(pos)?.id!==s.shore) return false;
  if (s.raid!==null && (s.battle || !w.chart.sites[s.shore]?.some(t=>t.id===s.raid && t.foes.length>0))) return false;
  return battleOK(s.battle,s,w);
}
