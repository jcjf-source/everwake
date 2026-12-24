/** Read-only intelligence. Readiness is advice, never a gate on a fight. */
import { ENEMY_TYPES } from '../data/enemies.js';
import { regionOf } from '../data/archipelago.js';
import { landingRank, renown } from '../data/company.js';
import { partyOf } from '../data/launch.js';
import { enemyAttackOf, enemyMaxHealth } from './bands.js';
import { shoreLineup } from '../world/seaChart.js';
import { nextGuard, onCoast } from './firstChain.js';

export function islandGuard(game,sites,chosen) {
  const s=game.ship, sea=regionOf(s.shore);
  const targets=sites.filter(t=>!t.done).flatMap(site=>
    shoreLineup(game,site).map((unit,i)=>({unit,site,key:site.index+'.'+i})));
  if (!targets.length) return null;
  const target=targets.find(t=>t.key===chosen) ??
    targets.find(t=>t.site.nearby && !t.site.needs) ??
    (onCoast(s)?targets.find(t=>t.site.index===nextGuard(s)):null) ??
    targets.find(t=>ENEMY_TYPES[t.unit.type].shore && !t.site.needs) ?? targets[0];
  const {unit,site,key}=target;
  const index=targets.indexOf(target);
  const d=ENEMY_TYPES[unit.type];
  const captain=!!d.staged && !!d.shore;
  return {
    key,site,sea,d,captain,portrait:unit.type,
    guard:index+1,count:targets.length,
    next:targets[(index+1)%targets.length].key,
    prev:targets[(index+targets.length-1)%targets.length].key,
    health:enemyMaxHealth(game.world,unit),attack:enemyAttackOf(game,unit),
  };
}

export function prepareParty(s,guard) {
  const tier=s.launch??0, rank=landingRank(s);
  const aim=guard.sea+Number(guard.captain);
  const level=Math.min(6,aim+Number(guard.sea>0));
  const party=tier?partyOf(s).name:'Deckhands';
  const improve=tier<aim;
  const train=renown(s)<level;
  const advice=[];
  if(improve) advice.push('Fit launch '+aim+' at a secure dock.');
  if(train) advice.push('Hunt at sea or claim outposts for company rank '+level+'.');
  if(!advice.length && !tier) advice.push('The first launch refit unlocks three parties.');
  return {tier,rank,party,aim,level,low:improve || train,advice:advice.join(' ')};
}
