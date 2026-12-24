import { winsOn } from '../data/harbourLevels.js';
import { bannerText, systemText } from '../bells/shipText.js';
import { COAST_LINES } from '../data/keeperNotes.js';
import { makeBook } from '../bells/armoury.js';
import { hullOf, HULLS, PARTS, SYSTEMS, MAX_RANK, rankLimit, upgradeCost, etchCost, bellCost, gradeOf, REFIT_WINS, refitCost, capacity, onSale } from '../data/shipyard.js';
import { chainsForHull, tierOf } from '../data/hulls.js';
import { maxHull } from './naval.js';
import { mooring } from '../world/seaChart.js';
import { BANNERS, bannerRank } from '../data/banners.js';
import { stationOrders, trainStation } from './stations.js';
import { watchOf } from '../data/stations.js';
import { REBUILD_PEARLS, wrecksRecovered } from '../data/sunkenGear.js';
import { REGIONS, SEAS } from '../data/archipelago.js';

export function commission(w) {
  const s = {
    ...(w.shipping?.bells?{bells:makeBook()}:{}),
    version:2, at:mooring(w,'harbour'), shore:'harbour', hullId:0, fleet:[0], parts:['oak','barb','mist'],
    slots:['oak','mist'], ranks:Object.fromEntries(Object.keys(SYSTEMS).map(id=>[id,0])),
    mate:'bryn', trained:0, priorPorts:0, recruits:[], launch:0,
    bell:0, dive:null, pearls:0, etched:[],
    banner:null, honours:[], sworn:[],
    refits:HULLS.map(()=>0), hullWins:HULLS.map(()=>0),
    berths:HULLS.map(()=>null), claimed:[], flotsam:null,
    delivered:BANNERS.map(()=>0),carvings:BANNERS.map(()=>0),prow:null,convoy:null,
    bank:12, cargo:0, wake:0, damage:[false,false,false], storm:false,
    miles:0, trip:1, chains:0, taken:[], sites:[], visits:['harbour'], kills:0, victories:0,
    losses:0, raid:null, battle:null, quarry:null, bounty:null, contracts:0, lastWatch:null,
    crossing:0, season:0, finished:false, heading:1, repairs:2, reports:[], course:null, quiet:false,
    note:w.shipping?.bells?COAST_LINES[0]:'Choose a free ship, then sail east to Gull Rock and break the blockade.',
  };
  s.hull = maxHull(s);
  return s;
}

export const berthOrder = (id,label,hint,disabled=false) => ({id,label,hint,disabled:!!disabled});

export { chainsForHull };

export function refitProgress(s) {
  const grade=gradeOf(s);
  const wins=winsOn(s);
  return {grade,wins,price:refitCost(s),goal:hullOf(s).slots>=8?null:REFIT_WINS[grade]};
}

/** Look over a hull without changing command. First commissions take
 * the current fittings in slot order. Returning ships recall their berth. */
export function shipAtBerth(s,hullId) {
  if(hullId===s.hullId) return s;
  const saved=s.berths?.[hullId];
  const slots=saved?.slice()??s.slots.slice(0,hullOf(s,hullId).slots);
  const ship={...s,hullId,slots};
  ship.hull=maxHull(ship);
  return ship;
}

export function yardOrders(s) {
  const menu = [];
  const order = (id,label,hint,disabled) => menu.push(berthOrder(id,label,hint,disabled));
  const {grade,wins,price,goal}=refitProgress(s);
  if (goal!==null) {
    const ready=wins>=goal && s.chains>=grade;
    const hint=ready?price+' silver':s.chains<grade?'Break '+grade+' chains':wins+'/'+goal+' wins on this hull';
    order('refit','Refit '+hullOf(s).name,hint,!ready||price>s.bank);
  }
  HULLS.forEach((h,i)=>{
    const owned = s.fleet.includes(i);
    const locked = s.chains<chainsForHull(i);
    const tooSmall=s.cargo>capacity(s,i);
    const status = s.hullId===i ? 'In command' : tooSmall ? 'Unload cargo first' : owned ? 'Switch hull' : locked ? 'Break '+chainsForHull(i)+' chains' : h.price ? h.price+' silver' : 'Free starter';
    order('hull.'+i,h.name,status, s.hullId===i || tooSmall || (!owned && (locked || h.price>s.bank)));
  });
  for (const [id,[name]] of Object.entries(SYSTEMS)) {
    const cost = upgradeCost(s,id);
    const rank = s.ranks[id];
    const locked = rank>=rankLimit(s);
    order('raise.'+id,name+' · '+rank+'/'+MAX_RANK,systemText(s,id)+' · '+(rank===MAX_RANK ? 'Max' : locked ? 'Chain locked' : cost+' silver'),
      rank>=MAX_RANK || locked || cost>s.bank);
  }
  for (const p of Object.values(PARTS)) {
    const owned = s.parts.includes(p.id);
    if (!owned && !onSale(s,p.id)) continue;
    const inUse = s.slots.includes(p.id);
    const full = s.slots.length>=hullOf(s).slots;
    const locked = s.chains<p.sea;
    const hint = owned ? (inUse ? 'Remove' : full ? 'Slots full' : 'Fit')
      : p.sunken ? 'Dive · '+SEAS[p.sea].name
      : p.legend ? 'Legend · '+p.legend : locked ? 'Needs '+p.sea+' chains' : 'Buy · '+p.price+' silver';
    order('part.'+p.id,p.name,hint,owned ? full && !inUse : !!(p.legend || p.sunken || locked || s.bank<p.price));
    // An older save, or a captain who opted for quiet returns, can run
    // out of wrecks. The yard can assemble a replica from all seven hauls.
    if (p.sunken && !owned && wrecksRecovered(s,p.sea)===REGIONS[p.sea].length) {
      const ready=(s.bell??0)>=p.bell;
      order('rebuild.'+p.id,'Rebuild '+p.name,ready?REBUILD_PEARLS+' pearls':'Needs bell '+p.bell,
        !ready || (s.pearls??0)<REBUILD_PEARLS);
    }
    if (owned && !inUse) for (const slot of s.slots) {
      order('swap.'+slot+'.'+p.id,p.name,'Replace '+PARTS[slot].name);
    }
    if (p.uses && owned && !s.etched?.includes(p.id)) {
      order('etch.'+p.id,p.name,'+1 use · 8 pearls and '+etchCost(p.id)+' silver',(s.pearls??0)<8 || s.bank<etchCost(p.id));
    }
  }
  order('bell','Diving bell · '+(s.bell??0)+'/4',s.bell===4?'Max':'+2 air · '+bellCost(s)+' silver',s.bell===4 || s.bank<bellCost(s));
  BANNERS.forEach((b,i)=>{
    const rank=bannerRank(s,i);
    order('banner.'+i,b.name,s.banner===i?'Flying':rank?'Hoist':'Complete a local oath',!rank||s.banner===i);
  });
  return s.bells?menu:menu.concat(stationOrders(s));
}

// Called only for a checked order at a secure dock.
export function refit(s,id) {
  const [op,key,replacement] = id.split('.');
  if (op==='train') return trainStation(s,key);
  if (op==='refit') {
    s.bank-=refitCost(s);
    (s.refits??=HULLS.map(()=>0))[s.hullId]++;
    s.note=hullOf(s).name+' refitted. +1 fitting slot, +7 hull, +4 hold, +1 knot.';
  }
  if (op==='banner') {
    s.banner=+key;
    s.note=BANNERS[s.banner].name+' is flying. '+bannerText(s,s.banner,bannerRank(s,s.banner));
  }
  if (op==='bell') {
    s.bank-=bellCost(s);
    s.bell=(s.bell??0)+1;
    s.note='Air reservoir increased by two.';
  }
  if (op==='rebuild') {
    s.pearls-=REBUILD_PEARLS;
    s.parts.push(key);
    s.note=PARTS[key].name+' rebuilt from the wrecks. Fit it in the locker.';
  }
  if (op==='etch') {
    s.bank-=etchCost(key);
    s.pearls-=8;
    (s.etched??=[]).push(key);
    s.note=PARTS[key].name+' inlaid with pearl. One extra use every fight.';
  }
  if (op==='hull') {
    const n = Number(key);
    if (!s.fleet.includes(n)) {
      s.bank-=HULLS[n].price;
      s.fleet.push(n);
      if (s.stations) s.stations.berths[n]=watchOf(s).slice();
    }
    const {slots}=shipAtBerth(s,n);
    const berths=s.berths??=HULLS.map(()=>null);
    berths[s.hullId]=s.slots;
    s.hullId=n;
    s.slots=slots;
    berths[n]=null;
    s.note=tierOf(n).label+' · Now commanding '+hullOf(s).name+'. Check your fittings before casting off.';
  }
  if (op==='raise') {
    s.bank-=upgradeCost(s,key);
    s.ranks[key]++;
    s.note=SYSTEMS[key][0]+' improved. '+systemText(s,key)+'.';
  }
  if (op==='swap') {
    s.slots[s.slots.indexOf(key)]=replacement;
    s.note=PARTS[replacement].name+' fitted. '+PARTS[key].name+' returned to the locker.';
  }
  if (op==='part') {
    const part=PARTS[key];
    if (!s.parts.includes(key)) {
      s.bank-=part.price;
      s.parts.push(key);
      s.note=part.name+' added to the locker. Fit it in a free slot.';
    } else if (s.slots.includes(key)) {
      s.slots.splice(s.slots.indexOf(key),1);
      s.note=part.name+' returned to the locker.';
    } else {
      s.slots.push(key);
      s.note=part.name+' fitted.';
    }
  }
  s.hull=maxHull(s);
}
