import { aboard, pick, BELLS } from './cards.js';
import { suggest } from './battle.js';

// The opening angle at Gull Rock makes a small, optional lesson possible.
// Use the very same slot choice, crew and damage forecast a tap will use.
// Never queue an order, assume a particular draw or hide a warning.
export function firstPass(s,p) {
  if(s.quarry!=='gulls' || s.season || s.bells.clears.some(Boolean) || p.state.round!==1 ||
    p.reason || p.breach || p.taken || p.next.outcome || p.order.keep || p.state.deck.traded) return null;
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
