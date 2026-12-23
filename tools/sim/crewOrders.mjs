/** Play only legal cards through the campaign turn pipeline. Uses the same
 * one-turn planner as the standalone hint, with no look ahead into the draw. */
import { makeContact, opening, resume, spoils } from '../../src/bells/encounter.js';
import { example } from '../../src/bells/example.js';
import { plot } from '../../src/bells/battle.js';
import { HULL_CARDS } from '../../src/bells/equipment.js';
import { canTune } from '../../src/bells/tuning.js';
import { ROLES } from '../../src/bells/roles.js';
import { roleProgress } from '../../src/bells/progression.js';
import { LOST_GEAR } from '../../src/bells/salvage.js';
import { INDEX } from '../../src/bells/catalogue.js';
import { known } from '../../src/bells/rewards.js';
import { makeBook, sockets, fittedDeck, stockOrder, shipBook, grade } from '../../src/bells/armoury.js';

const silent=cmd=>cmd.station!=='guns' && !(cmd.noise>0);
export function equipCrew(s,act,harpoons=false,tuning=0,policy={}) {
  const build=fittedDeck(s);
  const {branch,veteran,lostGear,reserve=0}=policy;
  const role=ROLES[s.hullId][branch-1];
  const training=role && roleProgress(s,role);
  const price=training?.available && s.bank>=training.cost+reserve?training.cost:0;
  const buy=id=>{
    const item=stockOrder(s,id);
    if(item && !item.locked && s.bank>=item.price+reserve+price) act({type:'fleet',id:'bells.buy',detail:{id,price:item.price}});
  };
  const gear=harpoons?['winch','ballista',build.fitting,'tiller','pumps']:['winch',build.weapon,build.fitting,'drill','tiller'];
  for(const id of gear) if(s.bank>=16+s.chains*20) buy(id);
  const priority=harpoons?['winch','eye','root','tiller','pumps']:['flag','eye','winch','drill','root','tiller'];
  if(lostGear) priority.unshift(...LOST_GEAR.map(m=>m.id).reverse());
  const mods=priority.filter(id=>s.bells.mods.includes(id)).slice(0,sockets(s));
  const next={...build,mods};
  if(tuning && canTune(s)) next.tuned=HULL_CARDS[s.hullId].cards[tuning-1].id;
  if(training?.available && (price || training.owned)) {
    next.role=role.id;
    next.post=veteran && training.veteran?role.veteran:role.post;
    if(price) next.price=price;
  }
  if(harpoons) {
    const log=shipBook(s);
    const best=ids=>ids.find(id=>known(log,id));
    if(grade(s,'ballista')>=0) next.weapon='ballista';
    next.cards=['lee',best(['salvage','mend']),best(['shade','needle']),'grapnel',best(['barb','thorn']),'brace'];
    next.legend=best(['blackMoon','glass','reefCrown'])??null;
    if(s.hullId===2 && known(log,'sound')) next.signature='sound';
  }
  if(JSON.stringify(next)!==JSON.stringify(build)) act({type:'fleet',id:'bells.outfit',detail:next});
}

export function playCrew(s,act,stats,checkpoint,harpoons=false) {
  const b=s.battle;
  const cmd=(id,data)=>act({type:'fleet',id:'bells.'+id,detail:{seed:b.seed,round:b.round,...data}});
  const ctx=resume(s);
  if(ctx.state.outcome) {
    const prize=spoils(s,ctx);
    const bow=harpoons && prize.options.find(id=>INDEX[id].school==='iron' && !s.bells.learned.includes(id));
    if(bow) cmd('claim',{mode:'bring',id:bow});
    else if(prize.gear && s.kills%3===0) cmd('claim',{mode:'gear',id:prize.gear.id});
    else if(s.kills%4===1) cmd('claim',{mode:'silver'});
    else cmd('claim',{mode:s.kills%2?'bring':'learn',id:prize.options[0]});
    return;
  }
  const plan=example(ctx.state,ctx.rig,undefined,harpoons?silent:null);
  const pass=plot(ctx.state,plan,ctx.rig);
  if(harpoons && pass.events.some(e=>e.cmd && !silent(e.cmd)))
    throw Error('Powder played during a quiet trial');
  const tally=stats.tactics??={warnings:0,prevented:0,strikes:0,stopped:0,evaded:0,
    blocked:0,hits:0,cutRig:0,kegRaid:0,hooked:0,exposed:0,breaches:0};
  if(pass.windup && !pass.transition && !pass.sunk) {
    if(pass.windup.ready) {
      tally.strikes++;
      tally[pass.stopped?'stopped':!pass.danger?'evaded':pass.hurt?'hits':'blocked']++;
    } else {
      tally.warnings++;
      if(pass.interrupted) tally.prevented++;
    }
  }
  if(pass.boarding) tally[pass.boarding.id]++;
  if(pass.events.some(e=>e.follow)) tally[ctx.state.mark]++;
  tally.breaches+=pass.breaches;
  const slots=plan.slots.map(item=>item?.ship??item?.card??null);
  const tuned=ctx.state.fit.tuned;
  if(ctx.state.fit.role) {
    stats.rolePlays=(stats.rolePlays??0)+pass.events.filter(e=>e.cmd?.role).length;
    stats.postSavings=(stats.postSavings??0)+pass.events.filter(e=>e.cmd?.staffed).length;
  }
  for(const e of pass.events) for(const id of e.salvage??[]) {
    const uses=stats.lostGearUses??={};
    uses[id]=(uses[id]??0)+1;
  }
  if(tuned && slots.includes(tuned)) stats.tuned=(stats.tuned??0)+1;
  stats.orders+=slots.filter(Boolean).length;
  stats.watches++;
  if(process.argv.includes('sea-trace') && b.boss) console.log(s.quarry,b.kind,b.round,b.hp,'vs',s.hull,s.wake,slots);
  cmd('play',{slots,keep:plan.keep});
  if(b.boss && b.round===3 && s.battle) checkpoint();
}

// Fight one isolated contact using the visible hand. The campaign simulator
// above checks payments and unlocks. Here we compare fixed loadouts at full hull.
export function trial(s,mark,seed,profile) {
  s.bells=makeBook();
  s.season=0;
  const build=fittedDeck(s);
  const rank=profile==='Fleet'?1+Number(mark.sea>0):['Whaler','Powder'].includes(profile)?1:0;
  if(rank) {
    s.bells.levels={[build.weapon]:rank,[build.fitting]:rank};
    build.mods=(profile==='Powder'?['drill','tiller']:['winch','drill','tiller','pumps']).slice(0,sockets(s));
    s.bells.mods=build.mods.slice();
    s.bells.builds[s.hullId]=build;
  }
  s.battle=makeContact(s,mark,seed);
  let {state,rig}=opening(s);
  let rounds=0,damage=0;
  while(!state.outcome && rounds<30) {
    const order=example(state,rig);
    const pass=plot(state,order,rig);
    if(!pass || pass.reason) throw Error('No valid pass against '+mark.kind+' · '+pass?.reason);
    damage+=pass.taken;
    state=pass.next;
    rounds++;
  }
  const win=state.outcome==='won';
  return {win,full:win && state.hp===s.hull,damage,rounds,stalled:!state.outcome};
}
