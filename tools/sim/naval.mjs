/** Deterministic playtest policies. Plan one round using displayed hit & damage
 * previews. Never inspect a powder roll when comparing available shots. */
import { engage, incoming, issue, orders, maxHull } from '../../src/systems/naval.js';

const plans = [];
for (const shift of [[],['left'],['right'],['left','left'],['right','right']]) {
  for (const turn of [[],['turn']]) {
    for (const fix of [[],['repair'],['fix0'],['fix1'],['fix2']]) {
      for (const attack of [['spear'],['guns'],['chain'],['guns','spear'],['chain','spear'],[]]) {
        const ids = [...fix,...turn,...shift,...attack];
        if (ids.length+attack.length <= 4) plans.push(ids);
      }
    }
  }
}

export function plan(ship, policy) {
  let high = -Infinity, best;
  for (const ids of plans) {
    const noisy = ids.includes('guns') || ids.includes('chain');
    if (noisy && (policy === 'quiet' || (policy === 'mixed' && ship.wake >= 34))) continue;
    const s = { ...ship, damage: ship.damage.slice(), battle: { ...ship.battle, used: [] } };
    let dealt = 0;
    const actions = [];
    for (const id of ids) {
      const o = orders(s).find(o=>o.id === id);
      if (o.disabled) break;
      actions.push(id);
      if (o.hit) {
        dealt += o.hit;
        s.battle.crew -= o.cost;
        if (id === 'chain') s.battle.targets = [];
      } else issue(s,id);
    }
    if (actions.length !== ids.length) continue;
    if (s.battle.crew) {
      issue(s,'guard');
      actions.push('guard');
    }
    const { loss, harm } = incoming(s);
    const penalty = (loss + ship.hull - s.hull)*1.2 + harm.filter(Boolean).length;
    const score = (dealt >= ship.battle.hp ? 100 : dealt-penalty) - (noisy ? 1 : 0);
    if (score > high) { best = actions; high = score; }
  }
  return [...best,'end'];
}

export function trial(kind, seed, policy, upgrade = 'oak') {
  const s = { upgrade, wake: 10, damage:[false,false,false], battle:engage(kind,seed,kind==='kraken'), cargo:2 };
  s.hull = maxHull(s);
  for (let round=1;round<=25;round++) {
    for (const id of plan(s,policy)) {
      const r = issue(s,id);
      if (!r) throw Error('invalid plan '+id);
      if (r.outcome || s.battle?.breach) return { outcome:r.outcome ?? 'breach', round, hull:s.hull };
    }
  }
  return { outcome:'stall', round:25, hull:s.hull };
}

if (process.argv[1]?.endsWith('naval.mjs')) {
  const n = Number(process.argv[2] ?? 30);
  const rows = [];
  for (const kind of ['reef','corsair','eel','ghost','kraken']) for (const policy of ['quiet','mixed','loud']) {
    const all = Array.from({length:n},(_,i)=>trial(kind,i,policy));
    const count = name => all.filter(r=>r.outcome===name).length;
    const mean = key => (all.reduce((a,r)=>a+r[key],0)/n).toFixed(1);
    rows.push({kind,policy,win:count('won'),breach:count('breach'),sunk:count('sunk'),stall:count('stall'),
      rounds:mean('round'),hull:mean('hull')});
  }
  console.table(rows);
}
