import { HULLS, SYSTEMS } from '../data/shipyard.js';
import { STATION_NAMES, STATION_SKILLS, trained, watchOf, stationPower, readyToTrain } from '../data/stations.js';
import { breakerAt } from './breakers.js';
import { intentOf, submerged, strikePower } from './navalIntents.js';
import { isPlain } from './saveValues.js';

export function stationOrders(s) {
  return Object.values(STATION_SKILLS).map(({id,name,station,system,rank,price})=>{
    const owned=trained(s,id);
    const active=watchOf(s)[station]===id;
    const ready=readyToTrain(s,id);
    const hint=active?'Assigned':owned?'Assign':!ready?'Needs '+SYSTEMS[system][0]+' '+rank:
      'Train · '+price+' silver'+(price>s.bank?' · '+(price-s.bank)+' short':'');
    return {id:'train.'+id,label:name,hint,owned,disabled:active || (!owned && (!ready || price>s.bank))};
  });
}

export function trainStation(s,id) {
  const skill=STATION_SKILLS[id];
  const team=s.stations??={known:[],berths:HULLS.map(()=>null)};
  if (!trained(s,id)) {
    s.bank-=skill.price;
    team.known.push(id);
  }
  const duties=team.berths[s.hullId]??=[null,null,null];
  duties[skill.station]=id;
  s.note=skill.name+' assigned to the '+STATION_NAMES[skill.station].toLowerCase()+'. Tap the intact station during a battle.';
}

/** A card campaign has every technique with its system rank, so what was
 * paid to train the crew goes back to the captain. Returns the silver. */
export function refundTraining(s) {
  const paid=(s.stations?.known??[]).reduce((sum,id)=>sum+(STATION_SKILLS[id]?.price??0),0);
  delete s.stations;
  s.bank+=paid;
  return paid;
}

export function stationsFit(s) {
  const team=s.stations;
  const b=s.battle;
  if(team!==undefined) {
    if(s.bells) return false;
    if(!isPlain(team) || !Array.isArray(team.known) || !Array.isArray(team.berths)
      || team.berths.length!==HULLS.length || new Set(team.known).size!==team.known.length) return false;
    if(!team.known.every(id=>typeof id==='string' && Object.hasOwn(STATION_SKILLS,id) && readyToTrain(s,id))) return false;
    if(!team.berths.every((row,i)=>row===null || s.fleet.includes(i) && Array.isArray(row) && row.length===3
      && row.every((id,j)=>id===null || trained(s,id) && STATION_SKILLS[id].station===j))) return false;
  }
  if (!b || b.bells) return true;
  if (!Array.isArray(b.used) || !b.used.every(id=>typeof id==='string')) return false;
  const used=b.called===undefined?[]:b.called;
  const calls=b.used.filter(key=>key.startsWith('station.'));
  const aboard=watchOf(s);
  return Array.isArray(used) && used.length<=Math.min(b.round,3) && new Set(used).size===used.length
    && used.every(id=>typeof id==='string' && aboard.includes(id))
    && calls.length<=1 && (calls.length===0?used.length<b.round:used.at(-1)===calls[0].slice(8))
    && (b.muffled===undefined || b.muffled===false || b.muffled===true && used.includes('felt') && b.used.includes('station.felt'));
}

// Both helm techniques use a visible, fixed lane. Prefer the shortest
// legal shift, then a full enemy overlap, then the current heading.
export function lineUp(b,lane) {
  return [b.facing,-b.facing].map(facing=>{
    const pos=lane-facing;
    return {pos,facing,cost:Math.abs(b.pos-pos)*4+Math.abs(b.enemy-pos)};
  }).filter(p=>p.pos>=1 && p.pos<=5).sort((a,b)=>a.cost-b.cost)[0];
}

export function stationCalls(s) {
  const b=s.battle;
  if (!s.stations || !b || b.breach) return [];
  const waiting=b.used.some(key=>key.startsWith('station.'));
  const tip=b.pos+b.facing;
  const asleep=submerged(b);
  return watchOf(s).filter(Boolean).map(key=>{
    const {station,name,short,cost,text}=STATION_SKILLS[key];
    const wave=key==='surf'?breakerAt(s):null;
    const used=b.called?.includes(key);
    const reason=used?'Spent':s.damage[station]?'Mend '+STATION_NAMES[station]:waiting?'Next round':
      b.crew<cost?'Need crew':asleep?'Submerged':
      station===0 && s.damage[2]?'Mend bow':
      key==='wheel' && tip===b.weak?'Aligned':
      key==='surf' && (!wave || wave.riding)?(wave?'Riding':'No wave'):
      key==='lines' && !intentOf(b)?'No manoeuvre':
      key==='lance' && tip!==b.weak?'Align bow':
      key==='felt' && (b.used.includes('guns') || b.crew<2)?'Need broadside':
      key==='grape' && Math.abs(b.pos-b.enemy)>2?'Align hull':'';
    const move=!reason && station===0?lineUp(b,key==='wheel'?b.weak:wave.lane):null;
    const damage=stationPower(s,key);
    const hit=key==='grape'?strikePower(b,damage):damage;
    return {id:'station.'+key,label:name,station,key,short,cost,hint:text,reason,move,hit,disabled:!!reason};
  });
}

export function callStation(b,order) {
  b.called=[...(b.called??[]),order.key];
  if (order.move) {
    const {pos,facing}=order.move;
    b.pos=pos;
    b.facing=facing;
  }
  if (order.key==='lines') b.interrupted=true;
  if (order.key==='felt') b.muffled=true;
}
