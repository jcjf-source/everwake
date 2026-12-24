import { prowText } from '../bells/shipText.js';
import { CONVOYS, FIGUREHEADS, routeOf, destination, convoyFoe, nextConvoy, convoyPay, tenderHull, carvingCost } from '../data/convoys.js';
import { inText, portName, SEAS, withThe } from '../data/archipelago.js';
import { berthOrder } from './shipyard.js';
import { hexDistance } from '../world/hex.js';
import { mooring } from '../world/seaChart.js';
import { FOES } from './naval.js';
import { isInt, isPlain } from './saveValues.js';

const empty=()=>SEAS.map(()=>0);

export function pilotOrders(s) {
  const menu=[];
  for (const [i,sea] of SEAS.entries()) {
    const run=nextConvoy(s,i);
    const rank=s.carvings?.[i]??0;
    const [name]=FIGUREHEADS[i];
    const ready=s.chains>i && !s.convoy && !s.cargo;
    if (run) menu.push(berthOrder('escort.'+i,run[0],s.chains<=i?'Defeat '+withThe(sea.boss):
      s.convoy?'Finish current escort':s.cargo?'Unload first':'Join convoy · '+run[2].length+' crossings',!ready));
    menu.push(berthOrder('prow.'+i,name,!rank?'Escort a convoy':s.prow===i?'Mounted':'Mount',!rank||s.prow===i));
    if (rank && rank<3) {
      const cost=carvingCost(s,i);
      const earned=rank<s.delivered[i];
      menu.push(berthOrder('carve.'+i,'Carve rank '+(rank+1),earned?cost+' silver':'Complete the next escort',!earned||s.bank<cost));
    }
  }
  return menu;
}

export function convoyOrders(w,s) {
  const c=s.convoy;
  if (!c) return [];
  const menu=[berthOrder('abandon','Release convoy','Lose escort progress')];
  if (!s.shore && hexDistance(s.at,mooring(w,destination(c)))<=1) {
    menu.push(berthOrder('defend','Defend convoy',FOES[convoyFoe(c)].name+' · '+portName(destination(c))));
  }
  return menu;
}

export function pilotCommand(s,id) {
  const [op,key]=id.split('.');
  const i=Number(key);
  if (op==='escort') {
    const rank=s.delivered?.[i]??0;
    s.convoy={sea:i,rank,stage:0,hp:tenderHull({rank})};
    s.note=CONVOYS[i][rank][0]+'. Cast off for '+inText(portName(destination(s.convoy)))+'. Cover the tender through every crossing.';
  } else if (op==='abandon') {
    s.convoy=null;
    s.note='The tender has returned to port. The pilots will offer the route again.';
  } else if (op==='carve') {
    s.bank-=carvingCost(s,i);
    s.carvings[i]++;
    s.note=FIGUREHEADS[i][0]+' improved. '+prowText(s,i,s.carvings[i]);
  } else {
    s.prow=i;
    s.note=FIGUREHEADS[i][0]+' mounted. '+prowText(s,i,s.carvings[i]);
  }
}

export function escortVictory(s) {
  const c=s.convoy;
  if (!c.hp) {
    s.note='The enemy fell, but the tender had to turn back. Start over with the pilots.';
    s.convoy=null;
    return;
  }
  if (++c.stage<routeOf(c).length) {
    s.note='Passage clear. The tender has '+c.hp+' hull. Next port · '+portName(destination(c))+'.';
    return;
  }
  const i=c.sea, reward=convoyPay(c);
  s.bank+=reward;
  s.storm=false;
  (s.delivered??=empty())[i]++;
  const [name]=FIGUREHEADS[i];
  if (!c.rank) {
    (s.carvings??=empty())[i]=1;
    s.prow??=i;
  }
  s.note=CONVOYS[i][c.rank][0]+' delivered. +'+reward+' silver. '+name+(c.rank?' can be improved':' unlocked')+
    ' under Crew → Colours. The beacon at '+inText(portName(routeOf(c).at(-1)))+' burns again.';
  s.convoy=null;
}

export function convoyFits(s,w) {
  const deliveries=s.delivered??empty(), carvings=s.carvings??empty();
  if (![deliveries,carvings].every(row=>Array.isArray(row)&&row.length===SEAS.length&&row.every(x=>isInt(x,0,3)))) return false;
  if (deliveries.some((n,i)=>n<carvings[i] || n>0 && (!carvings[i] || !s.season && i>=s.chains))) return false;
  if (s.prow!=null && (!isInt(s.prow,0,5) || !carvings[s.prow])) return false;
  const c=s.convoy;
  if (c!=null && (!isPlain(c) || !isInt(c.sea,0,s.chains-1) || !isInt(c.rank,0,2)
      || c.rank!==deliveries[c.sea] || !isInt(c.stage,0,routeOf(c).length-1)
      || !isInt(c.hp,s.quarry==='convoy'?0:1,tenderHull(c)))) return false;
  if (s.quarry!=='convoy') return s.battle?.escortLane==null;
  return !!c && !s.shore && !!s.battle && (s.battle.bells || isInt(s.battle.escortLane,0,6))
    && s.battle.kind===convoyFoe(c) && hexDistance(s.at,mooring(w,destination(c)))<=1;
}
