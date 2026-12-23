import { validBuild } from './armoury.js';
import { makeContact } from './encounter.js';

// Always fight a boardable ship in the captain's current waters. The
// approach, enemy and draw seed are held constant across draft changes.
const opponents=['corsair','raider','ghost','ironclad','queen','admiral'];

export function trialShip(ship,build,seed=179) {
  if(!ship.bells || !ship.shore || ship.battle || ship.dive || !validBuild(ship,build,ship.hullId,true)) return null;
  const copy=structuredClone(ship);
  copy.bells.builds[copy.hullId]=structuredClone(build);
  const sea=Math.min(copy.chains,opponents.length-1);
  copy.quarry='practice';
  copy.battle=makeContact(copy,{type:'hunt',sea,kind:opponents[sea]},seed);
  return copy;
}

// Only completed turns go in the comparison. An open hand, a forecast,
// a replay and a cancelled duel must never count as a second pass.
export function trialResult(history) {
  if(!history.length) return null;
  const last=history.at(-1).next;
  return {
    foe:last.rival.name,rounds:history.length,outcome:last.outcome,
    dealt:history.reduce((n,p)=>n+p.dealt,0),
    taken:history.reduce((n,p)=>n+p.taken,0),
    used:history.reduce((n,p)=>n+p.used,0),
    saved:history.reduce((n,p)=>n+p.events.filter(e=>e.cmd?.staffed).length,0),
    breaches:history.reduce((n,p)=>n+p.breaches,0),
    interrupts:history.filter(p=>p.interrupted).length,
    wake:last.wake,hull:last.hp,
  };
}
