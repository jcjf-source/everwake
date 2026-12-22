import { isPlain, isInt } from './saveValues.js';

// Local playtest measurements. No timers, dates or inputs to the simulation.
// An interval belongs to the situation the player was considering before
// their next successful order, even if that order ends the battle.
const activities=['sailing','naval','ashore','land','diving'];
export const activeTime=t=>activities.reduce((sum,id)=>sum+t[id],0);
const secured=s=>s.sites.some(id=>id.endsWith('.3'));
const activity=s=>s.battle?'naval':s.raid?'land':s.dive?'diving':s.shore?'ashore':'sailing';

export function createVoyageClock() {
  let last;
  function begin(s,now) {
    last=s && {ship:s, now:Math.floor(now), mode:activity(s), tide:s.season,
      first:secured(s), chains:s.chains, finished:s.finished};
  }
  function turn(s,now) {
    if (s) {
      // Distance and kills carry over to the next tide. Trips and chains reset.
      const t=s.playtime??={sailing:0,naval:0,ashore:0,land:0,diving:0,
        partial:s.trip>1 || s.chains>0, splits:Array(8).fill(null)};
      if (last?.ship===s && last.tide===s.season) {
        const elapsed=Math.floor(now)-last.now;
        if (elapsed>0 && elapsed<=120000) t[last.mode]+=elapsed;
        if (!last.first && secured(s)) t.splits[0]=activeTime(t);
        if (last.chains<s.chains) t.splits[s.chains]=activeTime(t);
        if (!last.finished && s.finished) t.splits[7]=activeTime(t);
      }
    }
    begin(s,now);
  }
  return {begin,turn};
}

export function playtimeFits(s) {
  const t=s.playtime;
  if (t===undefined) return true;
  if (!isPlain(t) || typeof t.partial!=='boolean' || !activities.every(k=>isInt(t[k]))
    || !Array.isArray(t.splits) || t.splits.length!==8 || !isInt(activeTime(t))) return false;
  let previous=0;
  for (const [index,value] of t.splits.entries()) {
    if (value===null) continue;
    const reached=index===0?secured(s):index===7?s.finished:index<=s.chains;
    if (!reached || !isInt(value,previous,activeTime(t))) return false;
    previous=value;
  }
  return true;
}
