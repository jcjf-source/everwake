/** Repeatable landing drill. These are constructed card battles with
 * fixed gear, full health, one potion, no oath or terrain and no loot.
 * sim:fleet is the companion test of actual progression and attrition. */
import { COMPANIES } from '../../src/data/enemies/shoreTypes.js';
import { canHone } from '../../src/data/battleCards.js';
import { landingRules } from '../../src/data/company.js';
import { createBattle, battlePlayerFrom } from '../../src/systems/battle.js';
import { toBattleAction } from '../../src/systems/battleFlow.js';
import { battleChoice } from './policy.mjs';
import { startAtHarbour } from '../previewReach.js';

const samples=Number(process.argv[2]??6);
if (!Number.isInteger(samples) || samples<1 || samples>200) throw Error('Choose 1–200 seeds');
const player=battlePlayerFrom(startAtHarbour('shore-trial').player);
const cards={...player.cards,rend:1,riposte:1,cinder:1,guardBreak:1,bideTime:1,findGap:1,trip:1,bindWounds:1};
const veteran={...player,cards,honed:['slash','brace','lunge','dodge','cinder','rend'].filter(canHone)};
const crews=[
  ['New',player,0,'shields',0],
  ['Honed',veteran,0,'shields',90],
  ['Shield',veteran,6,'shields',90],
  ['Hooks',veteran,6,'hooks',90],
  ['Lamps',veteran,6,'lamps',90],
];
function duel(crew,foes,seedNumber) {
  const [,deck,launch,party,kills]=crew;
  const rules=landingRules({launch,party,kills,sites:[],mate:'bryn'});
  const b=createBattle({seedNumber,origin:{q:0,r:0},player:deck,rules,
    enemies:foes.map(({id:type},i)=>({id:i,type,home:{q:i+1,r:0}}))});
  let actions=0,low=b.player().health,tonics=0;
  while(!b.outcome()) {
    if (++actions>300) throw Error('Stuck on '+foes[0].id);
    const order=toBattleAction(battleChoice({battle:b},{spend:'free'}));
    if(order.type==='use')tonics++;
    b.act(order);
    low=Math.min(low,b.player().health);
  }
  return {turns:b.turn(),win:b.outcome()==='won',hp:b.player().health,low,tonics};
}
const select=process.argv.find(arg=>arg.startsWith('--only='))?.slice(7);
let fights=0;
for(const crew of crews) {
  if (select && crew[0]!==select) continue;
  console.log(crew[0]+' · wins/'+samples+' · mean turns · mean HP on wins · low HP on wins · potions');
  for(const row of COMPANIES) {
    const [one,two,chief]=row;
    for(const enemies of [[one,two],[chief]]) {
      let turns=0,wins=0,hp=0,low=0,tonics=0;
      for(let seed=0;seed<samples;seed++) {
        const duelResult=duel(crew,enemies,(0x499602d2+seed*53813)>>>0);
        turns+=duelResult.turns;
        tonics+=duelResult.tonics;
        if (duelResult.win) {wins++;hp+=duelResult.hp;low+=duelResult.low;}
        fights++;
      }
      console.log(enemies.map(e=>e.name).join(' & ').padEnd(31),
        (wins+'/'+samples).padStart(6),(turns/samples).toFixed(1).padStart(5),...[hp,low].map(sum=>wins?(sum/wins).toFixed(1).padStart(5):'    –'),tonics);
    }
  }
}
console.log(fights+' shore trials');
