/** How the Leviathan's first look at the fleet goes, and what a scar is worth in the last fight.
 * node tools/sim/surfacing.mjs [fights] [--seed=name] [--stations] [--last]
 * Every order goes through the turn pipeline, from the cast-off on. Same one-turn planners as the campaign. */
import { launchFixture } from './shoreFixtures.mjs';
import { equipCrew, playCrew } from './crewOrders.mjs';
import { watch } from './fleetPilot.mjs';
import { createTurnSystem } from '../../src/core/game.js';
import { maxHull } from '../../src/systems/naval.js';
import { serializeGame } from '../../src/systems/persistence.js';
import { SURFACING } from '../../src/systems/surfacing.js';

const args=process.argv.slice(2);
const count=Number(args.find(a=>!a.startsWith('--'))??12);
const seed=args.find(a=>a.startsWith('--seed='))?.slice(7)??'everwake';
const stations=args.includes('--stations'),last=args.includes('--last');
const {shipyard,resume}=launchFixture(seed);
const turns=createTurnSystem();
const act=(g,a)=>{
  const r=turns.perform(g,a);
  if(!r.ok) throw Error(JSON.stringify(a)+' '+(r.reason??r.error));
};
// A captain who only did what the voyage asks, one who kept the ship up, and one who missed nothing.
const captains={
  Direct:{hull:[1,3],rank:[2,3],slots:['mist','patch']},
  Steady:{hull:[3,5],rank:[3,5],slots:['mist','lens','patch','brace']},
  Fleet:{hull:[2,6],rank:[5,6],slots:['mist','lens','brace','patch','barb']},
};
function fit(name) {
  const {hull,rank,slots}=captains[name],i=Number(last);
  const g=shipyard(last?6:SURFACING.chains),s=g.ship;
  s.bank=6000;
  delete s.surfaced;
  if(!stations) act(g,{type:'fleet',id:'bells.join'});
  act(g,{type:'fleet',id:'hull.'+hull[i]});
  for(const key of ['point','struts','guns','keel','felt','pump']) s.ranks[key]=Math.max(0,rank[i]-Number(!['point','struts'].includes(key)));
  for(const id of slots) {
    if(!s.parts.includes(id)) act(g,{type:'fleet',id:'part.'+id});
    if(!s.slots.includes(id) && turns.perform(g,{type:'fleet',id:'part.'+id}).ok!==true) break;
  }
  if(!stations) equipCrew(s,a=>act(g,a),false,1);
  act(g,{type:'fleet',id:'rest'});
  return g;
}
const mean=list=>list.reduce((a,b)=>a+b,0)/Math.max(1,list.length);
for(const name of Object.keys(captains)) {
  const dock=serializeGame(fit(name));
  for(const surfaced of last?['dived','scarred']:[undefined]) {
    const out={won:0,sunk:0,left:[],scars:0,rounds:[]};
    let most=0,foe=0;
    for(let i=0;i<count;i++) {
      const g=resume(structuredClone(dock)),s=g.ship;
      s.trip=i*3;
      s.kills+=i*7;
      if(last) s.surfaced=surfaced;
      act(g,{type:'fleet',id:'cast'});
      if(last) {
        s.at=g.world.chart.marks.find(m=>m.id==='abyss').at;
        g.player.position={...s.at};
        act(g,{type:'fleet',id:'mark.abyss'});
      }
      most=maxHull(s);
      foe=s.battle.maxHp;
      const {losses}=s,stats={orders:0,watches:0};
      let hull=s.hull,round=0;
      while(s.battle) {
        round=s.battle.round;
        if(s.battle.bells) playCrew(s,a=>act(g,a),stats,()=>{});
        else for(const id of watch(s)) {
          if(turns.perform(g,{type:'fleet',id}).ok && !s.battle) break;
        }
        if(s.battle) hull=s.hull;
        if(round>60) throw Error('Stalled');
      }
      if(s.losses>losses) out.sunk++;
      else out.left.push(last?hull:s.hull);
      out.won+=Number(s.finished);
      out.scars+=Number(!last && s.surfaced==='scarred');
      out.rounds.push(round);
      resume(serializeGame(g));
    }
    console.log(`${last?'Last fight':'Surfacing'} · ${stations?'stations':'cards'} · ${name.padEnd(6)} ${last?surfaced.padEnd(7)+' ':''}hull ${most} against ${foe} · sunk ${out.sunk}/${count} · `+
      (last?`won ${out.won}/${count} · `:`scarred ${out.scars}/${count} · `)+
      `hull left ${mean(out.left).toFixed(1)} (least ${out.left.length?Math.min(...out.left):'–'}) · ${mean(out.rounds).toFixed(1)} turns`);
  }
}
