/** Optional approaches to a defended coast. The final guard, oath and
 * dock still use the normal island battle and reward rules. */
import { QUESTS, questAt, progressAt, earned, cacheSilver } from '../data/islandQuests.js';
import { VAULTS } from '../data/islandVaults.js';
import { inText, portName } from '../data/archipelago.js';
import { sworn } from '../data/banners.js';
import { near, port } from '../world/seaChart.js';
import { sentriesToGo } from './firstChain.js';
import { isPlain, isInt } from './saveValues.js';
import { walkVault, vaultMoves, vaultGoal } from './vaultWalk.js';

export function nextIsland(s,q) {
  const {choice,step,haul}=progressAt(s,q);
  if(!choice || step<q[choice].route.length) return q.ruin;
  return haul?null:q.deep;
}

// The promise cards and the orders at each stop must agree. A sentry
// already dealt with (by battle or a guide) no longer costs anything.
export function routeRequirement({world:w,ship:s,player},q,stop) {
  const site=Number.isInteger(stop?.at)?w.chart.sites[q.ruin][stop.at]:null;
  const guarded=site && stop.test && !s.sites.includes(site.id);
  const test=guarded?(sworn(s)?'guard':stop.test):null;
  let cost='',blocked=false;
  if(test==='guard') {cost='Defeat the sentry first';blocked=true;}
  if(test==='kit') {cost='Spend 1 repair kit or defeat the sentry';blocked=!s.repairs;}
  if(test==='health') {cost='Spend 6 health or defeat the sentry';blocked=player.health<=6;}
  return {site,test,cost,blocked};
}

export function islandTask(game) {
  const {world:w,player,ship:s}=game;
  const q=questAt(s.shore);
  if(!q) return null;
  const place=w.chart.inland[s.shore],ruin=place.ruin;
  const record=progressAt(s,q);
  const {choice,step}=record;
  const job=q[choice];
  const stop=ruin && job?.route[step];
  const requirement=routeRequirement(game,q,stop),{site}=requirement;
  const ship=stop?.at==='boat';
  const at=ship?port(w,s.shore).landing.land:site?.at??place.at;
  const name=ship?'Your ship':site?.name??place.name;
  return {q,place,record,job,ruin,stop,at,name,...requirement,nearby:near(at,player.position)};
}

export function journeyOrders(game) {
  const t=islandTask(game);
  if(!t?.nearby) return [];
  if(!t.ruin) return [{id:'quest.enter',label:'Enter '+inText(t.name),hint:'Explore on foot · Leave at any time'}];
  if(!t.job) return ['land','sea'].map(key=>({id:'quest.'+key,label:t.q[key].title,hint:t.q[key].perk}));
  return t.stop?[{id:'quest.step',label:t.stop.action,hint:t.cost || t.name,disabled:t.blocked}]:[];
}

export function belowOrders(s) {
  const v=walkVault(s.shore,s.below);
  const list=vaultMoves(v).map(({room,why,cost,next})=>({
    id:'below.'+room.id,label:room.name,disabled:!!why,
    hint:why || cost+' oil · '+vaultGoal(next),
  }));
  if(s.below.length) list.push({id:'below.restart',label:'Start over',hint:'Refill the lamp · Drop this haul'});
  list.push({id:'below.leave',label:'Back to shore',hint:'Leave this haul behind'});
  return list;
}

// A bypass grants no combat rewards or healing. An oath always requires
// both fights, even when its owner finds a way underneath the sentries.
// Once the last guard will fight, any sentry left is there for its loot.
function slipPast(s,indices) {
  if(sworn(s)) return ' Oath active. Both sentries must be fought.';
  const passed=indices.filter(i=>!s.sites.includes(s.shore+'.'+i)).slice(0,sentriesToGo(s));
  for(const i of passed) s.sites.push(s.shore+'.'+i);
  return passed.length?' Bypassed a sentry. The last guard will fight.':'';
}

function emerge(s,q,record,loot) {
  const first=!record.haul;
  s.note=first?'Recovered the '+q.relic+'.':'Returned from '+inText(q.dungeon)+'.';
  if(loot & 1 && !(record.haul & 1)) {
    s.bank+=cacheSilver(q);
    s.note+=' +'+cacheSilver(q)+' silver.';
  }
  if(loot & 2 && !(record.haul & 2)) {
    s.pearls=(s.pearls??0)+2;
    s.note+=' +2 pearls.';
  }
  record.haul|=4|loot;
  s.note+=slipPast(s,[1]);
  delete s.below;
}

export function journeyAction(game,id) {
  const {ship:s,player}=game;
  const q=questAt(s.shore);
  if(id==='quest.enter' || id==='below.restart') {
    s.below=[];
    s.note=q.dungeon+' · Bring the '+q.relic+' into daylight.';
    return;
  }
  if(id==='below.leave') {
    delete s.below;
    s.note='Back outside '+inText(q.dungeon)+'. You can try again.';
    return;
  }
  const prior=earned(s,q);
  let loot;
  if(s.below) {
    s.below.push(Number(id.slice(6)));
    const v=walkVault(s.shore,s.below);
    const room=VAULTS[s.shore].rooms[v.at];
    if(room.mark!=='V') {
      s.note=room.name+' · '+vaultGoal(v);
      return;
    }
    loot=v.loot;
  }
  const record=(s.isles??={})[q.ruin]??={...progressAt(s,q)};
  if(s.below) emerge(s,q,record,loot);
  else if(id==='quest.step') {
    const {job,stop,test}=islandTask(game);
    if(test==='kit') s.repairs--;
    if(test==='health') player.health-=6;
    s.note=stop.line;
    if(++record.step===job.route.length) s.note+=slipPast(s,[job.pass]);
  } else {
    record.choice=id.slice(6);
    s.note=q[record.choice].title+' · '+q[record.choice].route[0].action+'.';
  }
  const gift=earned(s,q);
  if(gift && !prior) s.note+=' '+q[gift].end+' '+q[gift].favour+' · '+q[gift].perk+'.';
  else if(!gift && (record.haul && s.shore===q.deep || record.step===q[record.choice]?.route.length)) {
    s.note+=' Continue at '+inText(portName(nextIsland(s,q)))+'.';
  }
}

export function journeysFit(s,w,pos) {
  if(s.isles!==undefined) {
    if(!isPlain(s.isles)) return false;
    for(const [ruin,r] of Object.entries(s.isles)) {
      const q=QUESTS.find(q=>q.ruin===ruin);
      if(!q || !isPlain(r) || Object.keys(r).length!==3 || ![null,'land','sea'].includes(r.choice)
        || !isInt(r.step,0,q[r.choice]?.route.length??0) || !(r.haul===0 || isInt(r.haul,4,7))) return false;
      if(!r.choice && !r.haul || r.haul && !s.visits.includes(q.deep)) return false;
      if(r.choice) {
        if(!s.visits.includes(ruin)) return false;
        for(const stop of q[r.choice].route.slice(0,r.step)) {
          if(stop.test==='guard' && !s.sites.includes(ruin+'.'+stop.at)) return false;
        }
      }
    }
  }
  if(s.below===undefined) return true;
  const place=w.chart.inland[s.shore];
  if(!place || place.ruin || !near(pos,place.at) || s.raid || s.dive || s.battle || s.course) return false;
  const v=walkVault(s.shore,s.below);
  return !!v && VAULTS[s.shore].rooms[v.at].mark!=='V';
}
