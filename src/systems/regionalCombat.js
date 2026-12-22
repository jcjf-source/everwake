import { COAST, DRIFTWOOD, GLASS, CINDER, VERDIGRIS, MOURNING,
  ECHO, HEAT, TOLL, shelterSide, reefCover, raftUp, timberLoss, regrowth, tollDue } from '../data/seaRules.js';

// Each trigger is public. Old battles have no sea and retain their forecast.
export const extraNoise=b=>b?.sea===GLASS && !b.echoStilled?ECHO:0;
export const hasRaft=(s,b=s.battle)=>b?.sea===DRIFTWOOD && !b.raftBroken && raftUp(b.round,s.quiet);
export const shiftCover=(s,id,b=s.battle)=>b.sea===COAST && !b.shifted && id===shelterSide(b.round)?reefCover(s.quiet):0;
export const bellRings=s=>s.battle.sea===MOURNING && tollDue(s.battle.round,s.wake);

export function regionalOrders(s,menu) {
  const b=s.battle;
  if (hasRaft(s)) {
    for (const o of menu) if(o.hit && !o.disabled) {
      o.absorbed=timberLoss(o.hit);
      o.hit-=o.absorbed;
      o.hint=o.hit+' hit · Break raft';
    }
  }
  if (b.sea===CINDER) {
    const guns=menu.find(o=>o.id==='guns');
    if (!guns.disabled) {
      guns.hit+=HEAT;
      guns.hint=guns.hit+' hit · '+(b.rough?'Rain cooled':'Floods guns');
      guns.overheat=!b.rough;
    }
  }
}

export function regionalHit(s,o,report) {
  const b=s.battle;
  if (o.absorbed!==undefined) {
    b.raftBroken=true;
    report.text+=' · Raft broke';
  }
  if (o.id==='spear' && b.sea===GLASS && !b.echoStilled) {
    b.echoStilled=true;
    report.text+=' · Echo silenced';
  }
  if (o.overheat) {
    s.damage[1]=true;
    report.text+=' · Guns flooded';
  }
}

// Check the ship before the enemy strikes. Fresh faults from this
// volley are the captain's problem on the next watch.
export function regionalEnd(s) {
  const b=s.battle;
  const growth=b.sea===VERDIGRIS?regrowth(s.damage.filter(Boolean).length,b.maxHp-b.hp):0;
  const toll=bellRings(s) && b.crew===0?TOLL:0;
  return {growth,toll};
}
