import { aboard, pick, BELLS } from './cards.js';
import { suggest } from './battle.js';
import { MARKS, remaining } from './tactics.js';

// How long the coach stays: the first sea fight, until its lessons are over.
const LESSONS=3;
// How to break a wind-up, in the words of the card to play for it.
const STOPS={
  bow:'Hit it with a bow card',bowPair:'Land two bow hits',bowBoost:'Boost a bow hit',pair:'Land two hits',triple:'Land three hits',
  early:'Hit it with one of your first two cards',earlyPair:'Hit it with both of your first two cards',quickBow:'Hit it with a bow card first',walls:'Play two guard cards',hard:'Hit it for 20 or more',
  boosted:'Boost a hit',volley:'Boost two hits',
};
const STATION_CARD={guns:'gun',bow:'bow'};

// Show a short guard → boost → attack sequence using the actual draw, and
// name what is new on the table: a wind-up to break, a mark to use. A custom
// deck can skip a step. Leave the player alone on any warning.
function cardLesson(p) {
  const queued=p.order.slots.filter(Boolean);
  if(p.reason || p.breach || p.next.outcome || !queued.length && p.focus) return null;
  const cards=p.state.deck.hand.map(pick).concat(['left','right','iron'].map(aboard));
  const pool=cards.filter(c=>!queued.some(q=>q.card?q.card===c.card:q.ship===c.ship));
  function best(filter,score) {
    let winner=null,value=0;
    for(const item of pool) {
      if(!filter(p.kit[item.id])) continue;
      const plan=suggest(p,item);
      if(!plan || plan.trial.reason || plan.trial.breach) continue;
      // Some strikes are stopped by holding back. Never teach the card too many.
      if(p.interrupted && !plan.trial.interrupted) continue;
      const event=plan.trial.events[plan.index];
      const n=score(event,plan.trial);
      if(n>value) {value=n;winner={item,event,trial:plan.trial};}
    }
    return winner;
  }
  const wind=p.windup;
  // The card that breaks the wind-up, or the first of the two or three it asks for.
  // Only the turn it lands counts.
  const stop=()=>{
    if(!wind?.ready || p.interrupted || p.transition || !STOPS[wind.counter]) return null;
    const left=remaining(wind,p);
    const card=best(()=>true,(e,t)=>t.next.outcome==='lost'?0:t.interrupted?100+e.dealt-e.cmd.cost:left!=null?(left-remaining(wind,t))*10-e.cmd.cost:0);
    // Two hits are only worth asking for if this hand can land them.
    if(!card || !card.trial.interrupted && !reaches(p,card.item)) return null;
    return {...card.item,line:wind.name+' lands this turn. '+STOPS[wind.counter]+' now to stop it.'};
  };
  const now=stop();
  if(now) return now;
  const round=p.state.round;
  // A second guard card where one can't stop it all, once the first turn has shown how.
  const guards=queued.filter(q=>p.kit[q.id].guard || p.kit[q.id].shield).length;
  if(!p.dealt && p.blast && (!queued.length || round>1 && p.taken && guards===queued.length && guards<2)) {
    const full=best(c=>c.guard || c.shield,(e,t)=>t.guard>=t.blast && !t.calls.includes('mist')?10-e.cmd.cost:0);
    const block=full ?? (round>1?best(c=>c.guard || c.shield,(e,t)=>p.taken-t.taken>2?p.taken-t.taken:0):null);
    if(block) return {...block.item,line:'They attack for '+p.blast+'. Tap '+block.event.cmd.name+' to block '+
      (block.trial.taken?block.trial.guard+' of it.':'it.')};
  }
  if(p.taken && round===1) return null;
  // The board's own words for it (outcomes.js orderHint). Keep is there from the second turn.
  if(p.dealt && !p.events.at(-1).bonus && wind && !wind.ready && round>1)
    return {line:wind.name+' comes next turn. '+wind.answer+' then to stop it. You can keep one card.'};
  if(p.dealt) return p.events.at(-1).bonus?null:{line:'Tap a queued card to undo it. Resolve turn plays your cards in order.'};
  const mark=MARKS[p.state.mark];
  if(mark) {
    const follow=best(c=>c.power && c.station===mark.station,e=>e.follow?e.dealt:0);
    if(follow) return {...follow.item,line:mark.name+': your next '+STATION_CARD[mark.station]+' card hits for '+mark.bonus+' more. Tap '+follow.event.cmd.name+'.'};
  }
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

/** Can the rest of this hand finish what `item` starts against the wind-up? */
function reaches(p,item) {
  let at=suggest(p,item)?.trial;
  for(let i=0;at && !at.reason && !at.interrupted && i<3;i++) {
    const used=at.order.slots.filter(Boolean),left=remaining(at.windup,at);
    const more=at.state.deck.hand.map(pick).concat(['left','right','iron'].map(aboard))
      .filter(c=>!used.some(q=>q.card?q.card===c.card:q.ship===c.ship))
      .map(c=>suggest(at,c)?.trial).filter(t=>t && !t.reason && !t.breach);
    at=more.find(t=>t.interrupted) ?? more.find(t=>remaining(t.windup,t)<left);
  }
  return !!at && !at.reason && at.interrupted;
}

// Use the very same slot choice, crew and damage forecast a tap will use.
// Never queue an order, assume a particular draw or hide a warning.
export function firstPass(s,p) {
  if(s.season || s.bells.clears.some(Boolean) || p.state.round>LESSONS ||
    p.order.keep || p.state.deck.traded) return null;
  if(p.state.cardOrders) return cardLesson(p);
  // The older aimed fights were only ever taught at Gull Rock.
  if(s.quarry!=='gulls' || p.state.round!==1) return null;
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
