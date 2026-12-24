import { FOES, incoming } from './naval.js';
import { seaMark } from '../world/seaLife.js';
import { SEAS } from '../data/archipelago.js';
import { LEGENDS } from '../data/legends.js';
import { GLASS, MOURNING, ECHO, TOLL } from '../data/seaRules.js';
import { answerTo, STRIKES } from '../bells/tactics.js';
import { isInt, isPlain } from './saveValues.js';

// The fleet returns with a full hull. Keep only the last watch that
// brought it home, sampled before the rescue wipes the damage and Wake.
export function lastWatch(w,s,id) {
  const b=s.battle;
  const mark=seaMark(w,s,s.quarry);
  const type=b.bells?.type??mark?.type??({guardian:'boss',convoy:'convoy',pursuit:'hunt'})[s.quarry];
  const sea=b.sea??mark?.sea??(type==='boss'?s.chains:type==='convoy'?s.convoy.sea:
    Math.max(0,Math.min(5,(b.rank??s.chains)-2*s.season)));
  const log={trip:s.trip,rescue:s.losses+1,hullId:s.hullId,enemy:{type,kind:b.kind,sea},round:b.round,phase:b.phase??0,
    wake:s.wake,hull:s.hull,hp:b.hp,maxHp:b.maxHp,cargo:s.cargo,damage:s.damage.slice(),
    cause:b.breach?'breach':id==='flee'?'withdraw':id==='end'?'salvo':'undertow'};
  if(b.bells) log.bells=true;
  if(id==='end') {
    const {wave,harm,chain,danger,flood,drag,toll}=incoming(s);
    // Within a station guard absorbs red fire, then the crest, then
    // the chain. Attribute unabsorbed damage in reverse order.
    const impact=chain?.hit?Math.min(harm[chain.station],chain.hit):0;
    if(impact) harm[chain.station]-=impact;
    const crest=wave?.station>=0?Math.min(harm[wave.station],wave.hit):0;
    const fire=harm.reduce((sum,n)=>sum+n,0)-crest;
    log.hits={fire,crest,special:danger?.hit??0,drag,flood,chain:impact,toll};
  }
  return log;
}

export function lastWatchFits(s) {
  const log=s.lastWatch;
  if (log==null) return true;
  if (!isPlain(log) || !isPlain(log.enemy) || !isInt(log.rescue,1,s.losses) || !isInt(log.trip,1,s.trip)
    || typeof log.sank!=='boolean' || !s.fleet.includes(log.hullId) || !isInt(log.round,1) || !isInt(log.phase,0,3)
    || !isInt(log.wake,0,150+(log.enemy.sea===GLASS?ECHO:0)) || !isInt(log.hull,1) || !isInt(log.cargo)
    || !isInt(log.maxHp,1) || !isInt(log.hp,0,log.maxHp)
    || !Array.isArray(log.damage) || log.damage.length!==3 || !log.damage.every(d=>typeof d==='boolean')) return false;
  const {type,sea,kind}=log.enemy;
  if (!isInt(sea,0,Math.min(s.chains,6)) || typeof kind!=='string' || !Object.hasOwn(FOES,kind)) return false;
  if (type==='abyss') {
    if (kind!=='leviathan' || sea!==6) return false;
  } else if (!SEAS[sea] || !['boss','guard','hunt','legend','convoy'].includes(type)
    || type==='boss' && SEAS[sea].guardian!==kind || type==='legend' && LEGENDS[sea].kind!==kind) return false;
  if(log.bells!==undefined && (log.bells!==true || !s.bells || !['withdraw','salvo'].includes(log.cause))) return false;
  if(log.cause!=='salvo') return ['breach','withdraw','undertow'].includes(log.cause) && log.hits===undefined;
  const hits=log.hits;
  if(log.strike!==undefined && (!log.bells || !answerTo(log.strike) || !Object.hasOwn(STRIKES,kind) || !hits?.fire)) return false;
  const keys=['fire','crest','special','drag','flood'];
  if(log.bells && (!isPlain(hits) || hits.crest || hits.flood || hits.chain || hits.special%9)) return false;
  return isPlain(hits) && keys.every(k=>isInt(hits[k])) && hits.flood<=1 && isInt(hits.chain??0) && isInt(hits.thorns??0) && (!hits.thorns || !!log.bells)
    && ((hits.toll??0)===0 || (sea===MOURNING || log.bells && sea===6) && hits.toll===TOLL)
    && keys.reduce((sum,k)=>sum+hits[k],(hits.chain??0)+(hits.toll??0)+(hits.thorns??0))>=log.hull;
}
