/** Islands of the Reach fought as a captain meets them: one sentry and the last guard on an ordinary island, both
 * sentries and the captain at a fortress, wounds carried from fight to fight, one potion each fight.
 * The numbers in data/enemies/shoreTypes.js SHORE_STRENGTH were set with this (2026-12-24): the thin deck should win
 * about nine outposts in ten with its lowest health near half, the average one all of them at 75 to 85%.
 *
 * usage: node tools/sim/landfalls.mjs [starts per sea] [--only=thin|average|starter] [--seas=0,1,2]
 *        [--soldier=1.2,3] [--captain=1.25,2]   try health × and attack + on top of the type's own numbers */
import { REGIONS, flagship } from '../../src/data/archipelago.js';
import { landingRules } from '../../src/data/company.js';
import { ENEMY_TYPES } from '../../src/data/enemies.js';
import { COMPANIES } from '../../src/data/enemies/shoreTypes.js';
import { MAX_RULE, NO_RULES, battlePlayerFrom, createBattle } from '../../src/systems/battle.js';
import { toBattleAction } from '../../src/systems/battleFlow.js';
import { battleChoice } from './policy.mjs';
import { startAtHarbour, startWithDeck } from '../previewReach.js';

const flag=name=>process.argv.find(a=>a.startsWith('--'+name+'='))?.split('=')[1];
const starts=Number(process.argv.slice(2).find(a=>!a.startsWith('--'))??6);
const seas=(flag('seas')??'0,1,2,3,4,5').split(',').map(Number);
const tried={soldier:flag('soldier')?.split(',').map(Number),captain:flag('captain')?.split(',').map(Number)};
const lean=p=>({...p,pack:{healingPotion:1},pouch:[]});

// A deck simulated campaigns brought to their second keeper (greedy play, 15 expeditions).
const average={health:52,maxHealth:52,attack:8,defense:6,focus:3,weapon:'maul',
  cards:{bash:3,siphon:2,slip:1,rupture:3,kindledCinder:3,kindledRend:1,scatter:1,pinDown:2,echo:1,unmaking:1,wildfire:1,
    steadyBreath:1,bleedOut:1,thousandCuts:1,kindledBulwark:1},
  honed:['kindledRend','slip','rupture','siphon','pinDown','kindledCinder','echo','scatter','unmaking','wildfire']};
const crews={
  starter:[battlePlayerFrom(startAtHarbour('shore-trial').player),s=>({launch:Math.min(1,s),kills:s*4})],
  thin:[battlePlayerFrom(startWithDeck('shore-trial').player),s=>({launch:s,kills:s*7})],
  average:[average,s=>({launch:s,kills:s*9})],
};
const {world}=startAtHarbour('everwake');
const kindOf=type=>{
  const row=COMPANIES.find(r=>r.some(d=>d.id===type));
  return !row?'beast':row[2].id===type?'captain':'soldier';
};
function enemy(type,id) {
  const [times,more]=tried[kindOf(type)]??[],own=world.companies[type]??ENEMY_TYPES[type];
  const health=times?Math.round(ENEMY_TYPES[type].health*times):own.health;
  return {id,type,home:{q:id+1,r:0},health,maxHealth:health,attack:times?ENEMY_TYPES[type].attack+more:own.attack};
}
function duel(player,rules,foes,health,seed) {
  const b=createBattle({seedNumber:seed>>>0,origin:{q:seed%97,r:5},player:{...structuredClone(player),health},rules,enemies:foes.map(enemy)});
  let low=health;
  for(let n=0;!b.outcome();n++) {
    if(n>500) return {won:false,low:0,turns:b.turn()};
    b.act(toBattleAction(battleChoice({battle:b},{spend:'free'})));
    low=Math.min(low,b.player().health);
  }
  const won=b.outcome()==='won';
  return {won,health:b.player().health,low:won?low:0,turns:b.turn()};
}
const mean=a=>a.reduce((x,y)=>x+y,0)/(a.length||1);
const pc=x=>Math.round(100*x)+'%';

for(const [name,[deck,ship]] of Object.entries(crews)) {
  if(flag('only') && flag('only')!==name) continue;
  const player=lean(deck),full=player.maxHealth;
  console.log(name+' · '+full+' health, attack '+player.attack+', armour '+player.defense+', '
    +Object.values(player.cards).reduce((a,b)=>a+b,0)+' cards');
  const all={won:[],low:[]};
  for(const sea of seas) {
    const s={...ship(sea),party:'shields',mate:'bryn',priorPorts:0,sites:Array.from({length:4*sea},(_,i)=>'x'+i+'.3')};
    const own=landingRules(s);
    const rules=Object.fromEntries(Object.entries(NO_RULES).map(([k,d])=>
      [k,typeof d==='number'?Math.min(MAX_RULE,own[k]??d):own[k]??d]));
    const seen={outpost:[],low:[],fortress:[],captain:[],turns:[]};
    for(let i=0;i<starts;i++) for(const id of [REGIONS[sea][i%6],REGIONS[sea][6]]) {
      const sites=world.chart.sites[id].slice(1),fort=flagship(id);
      // Either sentry will do: the beast on one run, the soldier on the next. The first dock has a single last guard.
      const first=!sea && !i;
      const fights=fort?sites.map(t=>t.foes):[sites[i%2].foes,first?sites[2].foes.slice(-1):sites[2].foes];
      let health=full,least=1,won=true;
      for(const [n,foes] of fights.entries()) {
        const r=duel(player,rules,foes,health,(i+1)*7919+sea*101+n*13);
        least=Math.min(least,r.low/full);
        if(n===fights.length-1) seen.turns.push(r.turns);
        won=r.won;
        if(!won) break;
        health=Math.min(full,r.health+6+(s.launch>=4?5:0));
      }
      seen[fort?'fortress':'outpost'].push(Number(won));
      seen[fort?'captain':'low'].push(least);
    }
    all.won.push(...seen.outpost);
    all.low.push(...seen.low);
    console.log('  sea '+(sea+1)+' · outposts '+pc(mean(seen.outpost))+', lowest health '+pc(mean(seen.low))
      +' · fortress '+pc(mean(seen.fortress))+', lowest '+pc(mean(seen.captain))+' · last fight '+mean(seen.turns).toFixed(1)+' turns');
  }
  console.log('  all · outposts '+pc(mean(all.won))+', lowest health '+pc(mean(all.low)));
}
