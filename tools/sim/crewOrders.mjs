/** Play only legal cards through the campaign turn pipeline. Uses the same
 * one-turn planner as the standalone hint, with no look ahead into the draw. */
import { makeContact, opening, resume, spoils } from '../../src/bells/encounter.js';
import { example } from '../../src/bells/example.js';
import { plot } from '../../src/bells/battle.js';
import { makeBook, sockets, fittedDeck, stockOrder } from '../../src/bells/armoury.js';

export function equipCrew(s,act) {
  const build=fittedDeck(s);
  const buy=id=>{
    const item=stockOrder(s,id);
    if(item && !item.locked && s.bank>=item.price) act({type:'fleet',id:'bells.buy',detail:{id,price:item.price}});
  };
  for(const id of ['winch',build.weapon,build.fitting,'drill','tiller']) if(s.bank>=16+s.chains*20) buy(id);
  const mods=['flag','eye','winch','drill','root','tiller'].filter(id=>s.bells.mods.includes(id)).slice(0,sockets(s));
  if(mods.join()!==build.mods.join()) act({type:'fleet',id:'bells.outfit',detail:{...build,mods}});
}

export function playCrew(s,act,stats,checkpoint) {
  const b=s.battle;
  const cmd=(id,data)=>act({type:'fleet',id:'bells.'+id,detail:{seed:b.seed,round:b.round,...data}});
  const ctx=resume(s);
  if(ctx.state.outcome) {
    const prize=spoils(s,ctx);
    if(prize.gear && s.kills%3===0) cmd('claim',{mode:'gear',id:prize.gear.id});
    else if(s.kills%4===1) cmd('claim',{mode:'silver'});
    else cmd('claim',{mode:s.kills%2?'bring':'learn',id:prize.options[0]});
    return;
  }
  const plan=example(ctx.state,ctx.rig);
  const slots=plan.slots.map(item=>item?.ship??item?.card??null);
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
