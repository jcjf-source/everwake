import { harbourFits } from './harbour.js';
import { winsOn } from '../data/harbourLevels.js';
import { signalsFit } from './seaSignals.js';
import { journeysFit } from './islandJourneys.js';
import { HAIL_RANGE } from '../data/seaSignals.js';
import { bookFits } from '../bells/armoury.js';
import { contactFits } from '../bells/encounter.js';
import { courseOptionsFit, seaMark } from '../world/seaLife.js';
import { isHex, isInt, isPlain } from './saveValues.js';
import { GLASS, DRIFTWOOD, ECHO } from '../data/seaRules.js';
import { waterAt } from '../world/seaRegions.js';
import { hexDistance, hexEquals } from '../world/hex.js';
import { port, mooring, routedFits } from '../world/seaChart.js';
import { HULLS, PARTS, SYSTEMS, MAX_RANK, capacity, chargeLimit, hullOf, REFIT_WINS } from '../data/shipyard.js';
import { chainsForHull } from '../data/hulls.js';
import { diveFits } from './diving.js';
import { SUNKEN, wrecksRecovered } from '../data/sunkenGear.js';
import { FOES, maxHull } from './naval.js';
import { hasChain } from './fallingChain.js';
import { intentOK } from './navalIntents.js';
import { OFFICERS, mate, recruited, drills } from '../data/company.js';
import { LEGENDS, legendId, revealed } from '../data/legends.js';
import { REGIONS, SEAS, docksNeeded } from '../data/archipelago.js';
import { sentriesToGo } from './firstChain.js';
import { deedsFit } from './deeds.js';
import { bannerRank } from '../data/banners.js';
import { earnedPrizes } from './seaPrizes.js';
import { convoyFits } from './convoys.js';
import { playtimeFits } from './voyageTime.js';
import { stationsFit } from './stations.js';
import { lastWatchFits } from './lastWatch.js';
import { SURFACING, holdOf, surfacedFits } from './surfacing.js';
import { PARTIES, launchLimit } from '../data/launch.js';

const list = (a,ok,max=1000) => Array.isArray(a) && a.length<=max && a.every(ok) && new Set(a).size===a.length;
const text = x => typeof x==='string' && x.length<800;
const lane = n => isInt(n,0,6);

function battleOK(b,s,w) {
  if (!b) return b===null && s.quarry===null;
  const shadow=s.quarry===SURFACING.id;
  if (!isPlain(b) || !text(b.kind) || !Object.hasOwn(FOES,b.kind) || !text(s.quarry) || (!b.bells && !intentOK(b))) return false;
  if (b.rank!==undefined && (!isInt(b.rank,0,7+2*s.season) || !isInt(b.phase,0,3))) return false;
  if (b.sea!==undefined) {
    const convoy=s.quarry==='convoy';
    const sea=convoy?s.convoy?.sea:s.quarry==='guardian'?s.chains:
      s.quarry==='pursuit' || shadow?waterAt(w,s):seaMark(w,s,s.quarry)?.sea;
    if (!isInt(b.sea,0,6) || sea!==b.sea || b.rank!==(shadow?SURFACING.rank:sea)+2*s.season+(convoy?s.convoy.rank:0)) return false;
  }
  if (b.echoStilled!==undefined && (b.sea!==GLASS || typeof b.echoStilled!=='boolean')) return false;
  if (b.raftBroken!==undefined && (b.sea!==DRIFTWOOD || typeof b.raftBroken!=='boolean')) return false;
  if (b.shattered!==undefined && typeof b.shattered!=='boolean') return false;
  if (b.falling!=null && (b.rank==null || !hasChain(b) || !isPlain(b.falling)
      || !lane(b.falling.lane) || typeof b.falling.rang!=='boolean' || b.falling.rang && !b.shots)) return false;
  if (b.breaker!=null && (b.rank==null || !isPlain(b.breaker) || !lane(b.breaker.lane)
    || !isInt(b.breaker.drag??0,0,b.boss?Math.max(20,b.rank+2)+Math.max(0,b.round-10):0)
    || !isInt(b.breaker.height,5+2*b.rank,14+2*b.rank+b.phase))) return false;
  if (shadow && (!isPlain(b) || b.kind!=='leviathan' || !b.boss || b.sea===undefined || s.finished || s.surfaced || s.convoy
    || s.chains<SURFACING.chains || !isInt(b.round,1,holdOf(s)))) return false;
  if (!shadow && !['guardian','pursuit','convoy'].includes(s.quarry)) {
    const m=seaMark(w,s,s.quarry);
    if (!m || s.taken.includes(m.id) || m.kind!==b.kind || m.sea>s.chains || ['spring','wreck'].includes(m.type)) return false;
    if (m.roaming && (hexDistance(s.at,m.at)>2 || b.sea!==m.sea || b.boss)) return false;
    if (m.type==='signal' && (!b.bells || m.model!=='gate' || s.signals?.[m.id] || hexDistance(s.at,m.at)>HAIL_RANGE)) return false;
    if (m.type==='legend' && !revealed(s,m.sea)) return false;
  }
  if ((s.quarry==='guardian')!==!!s.shore) return false;
  if (s.quarry==='guardian' && (s.chains>=6 || s.shore!==REGIONS[s.chains].at(-1)
      || b.kind!==SEAS[s.chains].guardian || !s.sites.includes(s.shore+'.3'))) return false;
  if(s.bells || b.bells) return !!s.bells && !!b.bells && contactFits(s,w);
  return isInt(b.seed) && isInt(b.hp,0,b.maxHp) && isInt(b.maxHp,1) && isInt(b.round,1)
    && isInt(b.pos,1,5) && isInt(b.enemy,1,5) && lane(b.weak) && Math.abs(b.weak-b.enemy)<=1
    && [1,-1].includes(b.facing) && isInt(b.crew,0,20) && isInt(b.guard) && isInt(b.power,1)
    && isInt(b.shots) && isInt(b.bonus) && isInt(b.fire,0,3) && list(b.targets,lane,7)
    && isInt(b.startCrew??4,1,20) && isInt(b.boarded??0,0,1)
    && typeof (b.saved??false)==='boolean'
    && Array.isArray(b.used) && b.used.every(text) && isPlain(b.charges)
    && s.slots.every(id=>isInt(b.charges[id],0,chargeLimit(s,id)))
    && !!b.breach===(s.wake>=100) && (b.hp>0 || b.breach);
}

export function fleetFits(s,w,pos) {
  if (!isPlain(s) || ![1,2].includes(s.version) || !isHex(s.at) || !w.isSailable(s.at)
      || typeof s.storm!=='boolean' || typeof s.finished!=='boolean' || typeof (s.quiet??false)!=='boolean') return false;
  if (s.course!=null && (s.shore || !isHex(s.course) || !w.isSailable(s.course))) return false;
  if (s.bow!==undefined && !isInt(s.bow,0,5)) return false;
  if (!list(s.fleet,i=>isInt(i,0,HULLS.length-1)) || !s.fleet.includes(s.hullId)) return false;
  if (s.hullWins!==undefined && (!Array.isArray(s.hullWins) || s.hullWins.length!==HULLS.length
      || s.hullWins.some((n,i)=>!isInt(n) || n>0 && !s.fleet.includes(i))
      || s.hullWins.reduce((a,b)=>a+b,0)>s.kills)) return false;
  if (s.refits!==undefined && (!Array.isArray(s.refits) || s.refits.length!==HULLS.length
      || s.refits.some((n,i)=>!isInt(n,0,8-HULLS[i].slots) || (n>0 && (winsOn(s,i)<REFIT_WINS[n-1]
        || !s.season && n>s.chains+1))))) return false;
  if (!list(s.parts,k=>text(k) && Object.hasOwn(PARTS,k)) || !list(s.slots,k=>s.parts.includes(k),hullOf(s).slots)) return false;
  if (s.berths!==undefined && (!Array.isArray(s.berths) || s.berths.length!==HULLS.length
      || s.berths.some((slots,i)=>slots!==null && (s.hullId===i || !s.fleet.includes(i)
        || !list(slots,k=>s.parts.includes(k),hullOf(s,i).slots))))) return false;
  if (!isInt(s.pearls??0) || !isInt(s.bell??0,0,4)
      || !list(s.etched??[],k=>s.parts.includes(k) && PARTS[k].uses>0)) return false;
  if (!isPlain(s.ranks) || !Object.keys(SYSTEMS).every(k=>isInt(s.ranks[k],0,MAX_RANK))) return false;
  if (!isInt(s.hull,1,maxHull(s)) || !isInt(s.cargo,0,capacity(s)) || !isInt(s.chains,0,6)
      || !isInt(s.repairs,0,4) || ![1,-1].includes(s.heading) || !text(s.note)) return false;
  if (s.flotsam!=null && (!isPlain(s.flotsam) || !isHex(s.flotsam.at) || !w.isSailable(s.flotsam.at)
      || !isInt(s.flotsam.cargo,1,Math.ceil(Math.max(...s.fleet.map(i=>capacity(s,i)))/2)))) return false;
  if (!['bank','wake','trip','miles','kills','victories','losses','contracts','crossing','season'].every(k=>isInt(s[k]))) return false;
  if (!Array.isArray(s.damage) || s.damage.length!==3 || !s.damage.every(d=>typeof d==='boolean')) return false;
  if (!Array.isArray(s.reports) || s.reports.length>12 || !s.reports.every(text)) return false;
  const sites = new Set(Object.values(w.chart.sites).flat().map(t=>t.id));
  if (!list(s.sites,k=>sites.has(k)) || !list(s.visits,id=>!!port(w,id))
      || !list(s.taken,id=>{
        const mark=seaMark(w,s,id);
        return !!mark && mark.type!=='signal';
      })) return false;
  if (!courseOptionsFit(w,s,s.course)) return false;
  if (SUNKEN.some(p=>s.parts.includes(p.id) && ((s.bell??0)<p.bell || (!s.season && !wrecksRecovered(s,p.sea))))) return false;
  if (s.finished!==s.taken.includes('abyss') || s.wake>(s.battle?.breach?150+(s.battle.sea===GLASS?ECHO:0):99)) return false;
  const earned=earnedPrizes(s);
  if (!list(s.claimed??[],k=>earned.includes(k),12)) return false;
  if (!s.visits.includes('harbour') || s.visits.some(id=>id!=='harbour' && !s.taken.includes(id))) return false;
  if (s.shore && !s.visits.includes(s.shore)) return false;
  if (s.sites.some(site=>!s.visits.includes(site.split('.')[0]))) return false;
  if (!list(s.sworn??[],id=>s.sites.includes(id+'.0') && !s.sites.includes(id+'.3'))
      || !list(s.honours??[],id=>text(id) && Object.hasOwn(w.chart.sites,id) && (s.season>0 || s.sites.includes(id+'.3')))
      || (s.banner!=null && (!isInt(s.banner,0,5) || !bannerRank(s,s.banner)))) return false;
  if (w.chart.marks.some(m=>s.taken.includes(m.id) && m.sea>s.chains)) return false;
  for (const [i,row] of REGIONS.entries()) {
    const final=row.at(-1);
    if (i<s.chains && !s.sites.includes(final+'.3')) return false;
    if (s.taken.includes(final) && row.slice(0,-1).filter(id=>s.sites.includes(id+'.3')).length<docksNeeded(i)) return false;
    if (s.taken.includes(legendId(i)) && (!revealed(s,i) || !s.parts.includes(LEGENDS[i].reward))) return false;
    if (!s.season && s.parts.includes(LEGENDS[i].reward) && !s.taken.includes(legendId(i))) return false;
    for (const id of row) {
      if (s.sites.includes(id+'.3') && sentriesToGo(s,id)) return false;
    }
  }
  // A pre-tier captain could already own a Whaler or Galleon one
  // chain early. Keep the ship and berth, never open its peers early.
  const early=i=>s.version===1 && (i===2 || i===4) && s.chains===chainsForHull(i)-1;
  if (!s.season && (s.fleet.some(i=>s.chains<chainsForHull(i) && !early(i))
      || s.parts.some(id=>PARTS[id].sea>s.chains)
      || Object.keys(SYSTEMS).some(k=>s.ranks[k]>s.chains+2))) return false;
  if (!surfacedFits(s)) return false;
  const officer=id=>text(id) && Object.hasOwn(OFFICERS,id);
  if (s.launch!==undefined && !isInt(s.launch,0,launchLimit(s))) return false;
  if (s.party!==undefined && (!s.launch || !text(s.party) || !Object.hasOwn(PARTIES,s.party))) return false;
  if (!isInt(s.priorPorts??0,0,s.season*42) || !isInt(s.trained??0) || drills(s)<0
    || !list(s.recruits??[],officer) || !officer(mate(s)) || !recruited(s,mate(s))) return false;
  if (s.bounty!==null && !w.chart.marks.some(m=>m.id===s.bounty && m.type==='hunt' && !s.taken.includes(m.id))) return false;
  if (s.shore===null) {
    if (!hexEquals(s.at,pos)) return false;
  } else if (!port(w,s.shore) || !hexEquals(s.at,mooring(w,s.shore)) || w.islandAt(pos)?.id!==s.shore) return false;
  if (s.raid!==null && (s.battle || s.sites.includes(s.raid) || !w.chart.sites[s.shore]?.some(t=>t.id===s.raid && t.foes.length>0))) return false;
  return harbourFits(s) && deedsFit(s,w) && routedFits(s,w) && journeysFit(s,w,pos) && stationsFit(s) && lastWatchFits(s) && diveFits(w,s) && convoyFits(s,w) &&
    playtimeFits(s) && bookFits(s) && signalsFit(s) && battleOK(s.battle,s,w);
}
