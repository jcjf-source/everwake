/** Play only legal cards through the campaign turn pipeline. Uses the same
 * one-turn planner as the standalone hint, with no look ahead into the draw. */
import { resume, spoils } from '../../src/bells/encounter.js';
import { example } from '../../src/bells/example.js';
import { sockets, fittedDeck, stockOrder } from '../../src/bells/armoury.js';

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
