import { storm } from './crossing.js';

// A new tracker for every forecast. The crew, art, playback and combat
// log can read the same result without running their own combo rules.
export const TRIGGERS={
  turned:'After a turn',struck:'After a hit',fixed:'After a repair',bowHit:'After a bow hit',
  fired:'After powder',hot:'60+ Wake',quiet:'30 Wake or less',guarded:'6+ guard',
  first:'Bell I',last:'Bell IV',storm:'Squall',
};

export const grantsGuard=e=>!!(e.cmd?.guard || e.cmd?.shield || e.shot?.hits && e.cmd.hit?.guard);

export function comboTracker(state) {
  const flags={storm:storm(state)};
  const carry={};
  let assist=state.carry?.assist??0,silence=Number(!!state.fit?.mods.choir);

  function before(card,index,wake,guard) {
    if(!card) return;
    flags.hot=wake>=60;
    flags.quiet=wake<=30;
    flags.guarded=guard>=6;
    flags.first=index===0;
    flags.last=index===3;
    const triggered=card.when && flags[card.when];
    const cost=card.cost+(triggered?card.then.cost??0:0);
    const aided=assist>0 && cost>0;
    const silent=silence>0 && card.noise>0;
    if(!aided && !silent && !triggered) return card;
    const cmd={...card,aided,silent,triggered:!!triggered};
    if(triggered) for(const [field,value] of Object.entries(card.then)) cmd[field]=(cmd[field]??0)+value;
    if(aided) cmd.cost--;
    if(silent) cmd.noise=0;
    return cmd;
  }
  function after(e) {
    const c=e.cmd;
    if(c && !e.error && !e.cancelled) {
      const reward=e.shot?.hits?c.hit:null;
      if(state.cardOrders?grantsGuard(e):e.bend) flags.turned=true;
      if(e.fixed.length) flags.fixed=true;
      if(c.station==='guns') flags.fired=true;
      if(e.shot?.hits) {
        flags.struck=true;
        if(c.station==='bow') {
          flags.bowHit=true;
          if(state.fit?.mods.hush) {
            silence++;
            (e.salvage??=[]).push('hush');
          }
        }
      }
      if(c.aided) assist--;
      if(c.silent) silence--;
      assist+=(c.assist??0)+(reward?.assist??0);
      silence+=c.silence??0;
      for(const bank of [c.next,reward?.next]) if(bank) {
        for(const [field,n] of Object.entries(bank)) carry[field]=(carry[field]??0)+n;
      }
      if(c.triggered) e.combo=state.cardOrders && c.when==='turned'?'After guard':TRIGGERS[c.when];
      if(reward) e.paid=reward;
    }
    e.assist=assist;
    e.silence=silence;
  }
  return {before,after,carry};
}

export function bankText(bank) {
  if(!bank) return '';
  return [bank.guard?bank.guard+' guard':'',bank.bonus?'+'+bank.bonus+' hit':'',
    bank.assist?bank.assist+' crew assist'+(bank.assist===1?'':'s'):''].filter(Boolean).join(' · ');
}
