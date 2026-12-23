import { aboard, pick, BELLS } from './cards.js';
import { suggest } from './battle.js';

// Show a short guard → boost → attack sequence using the actual draw.
// A custom deck can skip a step. Leave the player alone on any warning.
function cardLesson(p) {
  const queued=p.order.slots.filter(Boolean);
  if(p.reason || p.breach || p.next.outcome || !queued.length && p.focus) return null;
  if(p.dealt) return p.taken || p.events.at(-1).bonus?null:{line:'Tap a queued card to undo it. Resolve turn plays your cards in order.'};
  const cards=p.state.deck.hand.map(pick).concat(['left','right','iron'].map(aboard));
  const pool=cards.filter(c=>!queued.some(q=>q.card?q.card===c.card:q.ship===c.ship));
  function best(filter,score) {
    let winner=null,value=0;
    for(const item of pool) {
      if(!filter(p.kit[item.id])) continue;
      const plan=suggest(p,item);
      if(!plan || plan.trial.reason || plan.trial.breach) continue;
      const event=plan.trial.events[plan.index];
      const n=score(event,plan.trial);
      if(n>value) {value=n;winner={item,event};}
    }
    return winner;
  }
  if(!queued.length) {
    const block=best(c=>c.guard || c.shield,(e,t)=>t.guard>=t.blast && !t.calls.includes('mist')?10-e.cmd.cost:0);
    if(block) return {...block.item,line:'They attack for '+p.blast+'. Tap '+block.event.cmd.name+' to block it.'};
  }
  if(p.taken) return null;
  if(!p.events.at(-1).bonus && queued.length<3) {
    // A tap can wrap to an earlier bell. Only teach a boost if the
    // next tap can fire after it with the remaining crew and stations.
    const boost=best(c=>c.bonus,(e,t)=>{
      const usable=pool.some(item=>{
        if(!t.kit[item.id].power) return false;
        const shot=suggest(t,item);
        return shot && shot.index>e.index && !shot.trial.reason && !shot.trial.breach &&
          shot.trial.events[shot.index].dealt>0;
      });
      return usable?e.cmd.bonus:0;
    });
    if(boost) return {...boost.item,line:'Tap '+boost.event.cmd.name+' for +'+boost.event.cmd.bonus+' on your next hit.'};
  }
  const hit=best(c=>c.power,e=>e.dealt);
  if(hit) return {...hit.item,line:'Tap '+hit.event.cmd.name+' for '+hit.event.dealt+' damage. The crew aims for you.'};
  return null;
}

// Use the very same slot choice, crew and damage forecast a tap will use.
// Never queue an order, assume a particular draw or hide a warning.
export function firstPass(s,p) {
  if(s.quarry!=='gulls' || s.season || s.bells.clears.some(Boolean) || p.state.round!==1 ||
    p.order.keep || p.state.deck.traded) return null;
  if(p.state.cardOrders) return cardLesson(p);
  if(p.reason || p.breach || p.taken || p.next.outcome) return null;
  const cards=p.order.slots.filter(Boolean);
  if(!cards.length && !p.focus && p.danger) {
    const next=suggest(p,aboard('left'))?.trial;
    if(!next || next.reason || next.danger || next.taken || next.breach) return null;
    const save=p.calls.includes('mist') && !next.calls.includes('mist');
    return {ship:'left',line:save?'Tap Tack left to dodge and save your Mist flask.':'Tap Tack left at I to finish outside the stripes.'};
  }
  if(p.order.slots[0]?.ship!=='left' || p.danger || p.shots.some(e=>!e.shot.hits)) return null;
  if(cards.length===1) {
    const shots=p.state.deck.hand.map(pick).filter(item=>p.kit[item.id].power);
    for(const item of [...shots,aboard('iron')]) {
      const next=suggest(p,item);
      if(!next) continue;
      const {index,trial}=next;
      const shot=trial.events[index];
      if(trial.reason || trial.taken || trial.breach || !shot.dealt) continue;
      return {...item,line:'Tap '+shot.cmd.name+' · '+shot.cmd.cost+' crew · '+shot.dealt+' damage at '+BELLS[index]+'.'};
    }
  }
  if(cards.length===2 && p.dealt) return {line:'Empty bells sail straight. Preview the pass for free.'};
  return null;
}
