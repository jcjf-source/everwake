import { FOES, incoming } from './naval.js';
import { SEAS } from '../data/archipelago.js';
import { LEGENDS } from '../data/legends.js';
import { isInt, isPlain } from './saveValues.js';

// The fleet returns with a full hull. Keep only the last watch that
// brought it home, sampled before the rescue wipes the damage and Wake.
export function lastWatch(w,s,id) {
  const b=s.battle;
  const mark=w.chart.marks.find(m=>m.id===s.quarry);
  const type=mark?.type??({guardian:'boss',convoy:'convoy',pursuit:'hunt'})[s.quarry];
  const sea=mark?.sea??(type==='boss'?s.chains:type==='convoy'?s.convoy.sea:
    Math.max(0,Math.min(5,(b.rank??s.chains)-2*s.season)));
  const log={trip:s.trip,rescue:s.losses+1,hullId:s.hullId,enemy:{type,kind:b.kind,sea},round:b.round,phase:b.phase??0,
    wake:s.wake,hull:s.hull,hp:b.hp,maxHp:b.maxHp,cargo:s.cargo,damage:s.damage.slice(),
    cause:b.breach?'breach':id==='flee'?'withdraw':id==='end'?'salvo':'undertow'};
  if(id==='end') {
    const {wave,harm,danger,flood,drag}=incoming(s);
    // Guard is consumed from helm to bow and within a station red fire
    // comes first. Only the excess of the two forces reaches the hull.
    const crest=wave?.station>=0?Math.min(harm[wave.station],wave.hit):0;
    const fire=harm.reduce((sum,n)=>sum+n,0)-crest;
    log.hits={fire,crest,special:danger?.hit??0,drag,flood};
  }
  return log;
}

export function lastWatchFits(s) {
  const log=s.lastWatch;
  if (log==null) return true;
  if (!isPlain(log) || !isPlain(log.enemy) || !isInt(log.rescue,1,s.losses) || !isInt(log.trip,1,s.trip)
    || typeof log.sank!=='boolean' || !s.fleet.includes(log.hullId) || !isInt(log.round,1) || !isInt(log.phase,0,3)
    || !isInt(log.wake,0,150) || !isInt(log.hull,1) || !isInt(log.cargo)
    || !isInt(log.maxHp,1) || !isInt(log.hp,0,log.maxHp)
    || !Array.isArray(log.damage) || log.damage.length!==3 || !log.damage.every(d=>typeof d==='boolean')) return false;
  const {type,sea,kind}=log.enemy;
  if (!isInt(sea,0,Math.min(s.chains,6)) || typeof kind!=='string' || !Object.hasOwn(FOES,kind)) return false;
  if (type==='abyss') {
    if (kind!=='leviathan' || sea!==6) return false;
  } else if (!SEAS[sea] || !['boss','guard','hunt','legend','convoy'].includes(type)
    || type==='boss' && SEAS[sea].guardian!==kind || type==='legend' && LEGENDS[sea].kind!==kind) return false;
  if(log.cause!=='salvo') return ['breach','withdraw','undertow'].includes(log.cause) && log.hits===undefined;
  const hits=log.hits;
  const keys=['fire','crest','special','drag','flood'];
  return isPlain(hits) && keys.every(k=>isInt(hits[k])) && hits.flood<=1
    && keys.reduce((sum,k)=>sum+hits[k],0)>=log.hull;
}
