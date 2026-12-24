/** One watch at a time. Only issuing an order advances the fight. */
import { hashInts } from '../core/rng.js';

import { extraNoise, regionalOrders, regionalHit, regionalEnd, shiftCover } from './regionalCombat.js';
import { HULLS, hullOf, PARTS, fitted, crewOf, chargeLimit } from '../data/shipyard.js';
import { seaGift } from '../data/islandQuests.js';
import { prepareIntent, intentOf, strikePower, boundary, submerged, heart } from './navalIntents.js';
import { colours } from '../data/banners.js';
import { prowRank, convoyDamage } from '../data/convoys.js';
import { breakerForecast, breakerAt } from './breakers.js';
import { enemyHull, enemyGunnery, afterArmour, armour, opensArmour } from './seaThreat.js';
import { STATION_NAMES } from '../data/stations.js';
import { chainForecast, chainAt } from './fallingChain.js';
import { stationCalls, callStation, lineUp } from './stations.js';
import { holdOf, scarred } from './surfacing.js';

export const FOES = {
  reef: { name: 'Reefstalker', hp: 18, attack: 'Fangs', weak: 'Eye', pattern: [1, 2, 3], power: 2 },
  corsair: { name: 'Ash Corsair', hp: 22, attack: 'Round shot', weak: 'Magazine', pattern: [2, 1, 4], power: 2 },
  eel: { name: 'Stormcaller', hp: 20, attack: 'Lightning', weak: 'Gills', pattern: [3, 1, 2], power: 2 },
  ghost: { name: 'Ghost Galleon', hp: 26, attack: 'Grave fire', weak: 'Lantern', pattern: [4, 2, 3], power: 3 },
  kraken: { name: 'Crown Kraken', hp: 34, attack: 'Tentacles', weak: 'Heart', pattern: [2, 4, 3], power: 3 },
  raider: { name:'Hook brig', hp:23, attack:'Grapnels', weak:'Rigging', pattern:[2,3,2,4], power:2 },
  queen: { name:'Timber Queen', hp:36, attack:'Splinters', weak:'Wheel', pattern:[3,1,4,2], power:3 },
  siren: { name:'Glass Siren', hp:26, attack:'Refrain', weak:'Throat', pattern:[1,3,4], power:3 },
  ironclad: { name:'Furnace ship', hp:32, attack:'Hot shot', weak:'Boiler', pattern:[4,1,3], power:3 },
  hydra: { name:'Reef Hydra', hp:31, attack:'Venom', weak:'Crest', pattern:[2,3,4], power:3 },
  admiral: { name:'Flagship', hp:36, attack:'Volley', weak:'Ensign', pattern:[4,3,2,1], power:4 },
  leviathan: { name:'The Leviathan', hp:84, attack:'Undertow', weak:'Eye', pattern:[3,4,1,4,2], power:5 },
};
export const LANES = 7;
export const STATIONS = STATION_NAMES;
export const DAMAGE = ['Snared', 'Flooding', 'Broken'];
export const MAX_CREW = 4;
export const maxHull = ship => ship.ranks ? hullOf(ship).health + 3*ship.ranks.keel + (fitted(ship,'oak') ? 6 : 0)
  + (seaGift(ship,'flint')?4:0) : ship.upgrade === 'oak' ? 24 : 18;
export const wakeWord = (n,finished=false) => n >= 100 ? 'Breached' : n >= 70 ? finished?'High':'Close' : n >= 34 ? 'Stirred' : 'Calm';
export const lanes = b => [b.pos - b.facing, b.pos, b.pos + b.facing];
const inside = n => n >= 0 && n < LANES;
const clamp = n => Math.max(1, Math.min(LANES - 2, n));
const powderOrders=['chain','guns','mortar','relic','echo','station.grape','maul','knell'];
function noiseOf(s,id,roll) {
  if (id==='guns' && s.battle?.muffled) return 0;
  const [low,spread]=['chain','echo','relic','station.grape','maul'].includes(id) ? [12,10] : [27,19];
  const base=low+(roll===undefined ? spread-1 : roll%spread);
  const hush=s.upgrade==='felt'?7:(s.ranks?.felt??0)*2+(HULLS[s.hullId]?.hush??0);
  const noise=Math.max(3,base+((s.battle?.rough??s.storm)?6:0)-hush-(s.mate==='fenn'?8:0)-2*colours(s,0))+extraNoise(s.battle);
  // The deep no longer answers. Marked patrols still follow the sound.
  return s.finished?Math.min(Math.max(0,99-s.wake),noise):noise;
}
// Conservatively preview the loudest possible shot. Never expose the
// deterministic roll until the captain has committed the order.
export const maxNoise=(s,id)=>powderOrders.includes(id)?noiseOf(s,id):0;
export const minNoise=(s,id)=>powderOrders.includes(id)?noiseOf(s,id,0):0;

export function targetLanes(centre,width) {
  const spread=width===2?[-1,1]:width===4?[-2,-1,1,2]:width===3?[-1,0,1]:[0];
  return spread.map(d=>centre+d).filter(inside);
}

function forecast(b, ship, riding=false) {
  const foe = FOES[b.kind];
  const roll = hashInts(b.seed, b.round);
  const width = foe.pattern[(b.round - 1) % foe.pattern.length];
  b.enemy = clamp(b.pos + (roll % 3) - 1);
  b.weak = b.enemy + (roll >>> 6) % 3 - 1;
  // Lock the salvo before the helm moves. Split shots leave a gap in the middle.
  b.targets=targetLanes(b.pos,width);
  b.power = foe.power + Number(width === 1) + Math.floor((b.round-1)/6);
  if (b.kind === 'kraken' && b.hp <= (b.maxHp??foe.hp)/2) b.power++;
  b.power += b.bonus ?? 0;
  if (b.kind === 'admiral' && b.round%4 === 0) b.power += 4;
  if (b.kind === 'leviathan' && b.hp < b.maxHp/2) b.power += 2;
  if (b.kind === 'eel' && b.round % 3 === 2) b.power += 3;
  b.crew = MAX_CREW;
  b.used = [];
  b.guard = 0;
  if (!ship?.ranks) return;
  if (ship.mate==='venn') b.power=Math.max(1,b.power-1);
  if (fitted(ship,'net')) ship.damage[0] = false;
  b.crew = crewOf(ship)+Number(riding);
  b.guard = HULLS[ship.hullId].guard??0;
  if (b.round === 1) {
    if (seaGift(ship,'brass')) b.guard+=4;
    if (ship.mate==='bryn') b.guard+=3;
    if (ship.mate==='orra') b.crew+=2;
    if (fitted(ship,'star')) b.crew += 2;
    if (fitted(ship,'brace')) b.guard += 6;
    if (fitted(ship,'anchor')) { b.guard += 9; b.crew++; }
  }
  b.shifted = b.turned = b.mended = false;
  if (b.kind === 'siren' && b.round%3 === 0) b.crew--;
  if (b.round<=colours(ship,5)) b.crew++;
  if (ship.hull*2<maxHull(ship)) b.crew+=prowRank(ship,5);
  if (ship.quarry==='convoy') b.escortLane=(roll>>>9)%LANES;
  b.crew-=b.boarded??0;
  b.startCrew=b.crew;
  b.boarded=0;
  prepareIntent(b,roll);
  b.shattered=false;
  if (b.echoStilled) b.echoStilled=false;
  if (b.raftBroken) b.raftBroken=false;
  if (b.muffled) b.muffled=false;
  if (b.rank!=null) {
    b.breaker=breakerForecast(ship,b,roll);
    if (b.boss) b.falling=ship.finished?null:chainForecast(b,roll);
  }
}

export function engage(kind, seed, rough = false) {
  const b = { kind, seed, rough, hp: FOES[kind].hp, pos: 3, facing: 1, round: 1, shots: 0 };
  forecast(b);
  return b;
}

export function engageFleet(ship, kind, seed, rank, boss = false, sea) {
  const b = engage(kind,seed,ship.storm);
  b.maxHp = b.hp = scarred(ship,ship.quarry,enemyHull(b.hp,rank,boss));
  b.bonus = enemyGunnery(rank,boss);
  b.rank=rank;
  if (sea!=null) b.sea=sea;
  b.boss = boss;
  b.charges = Object.fromEntries(ship.slots.map(id=>[id,chargeLimit(ship,id)]));
  b.fire = 0;
  forecast(b,ship);
  ship.battle = b;
  return b;
}

export const cardsUsed = b => b.used.filter(k=>PARTS[k]?.uses).length;
const ballast=s=>3+4*s.damage.filter(Boolean).length;
function equipment(ship) {
  const b = ship.battle;
  const tip=b.pos+b.facing;
  const aligned=tip===b.weak;
  const clear=!b.targets.length && 'No red fire to stop';
  const locked = {
    flare: aligned?'Already aimed':Math.abs(tip-b.enemy)>1 && 'Align the bow',
    double: !b.used.includes('spear') && 'Fire the harpoon first',
    ram: ship.hull<=2?'Need at least 3 hull':b.enemy!==b.pos && 'Align all three lanes',
    reload: !b.used.includes('guns') && !b.used.includes('chain') && 'Fire a gun first',
    mist:clear, mirror:clear, still:!ship.wake && 'No Wake to remove',
    relic:b.hp>b.maxHp/2 && 'Bring the enemy to half health',
    leadline:submerged(b)?'Submerged':!ship.damage[0] && aligned && 'Already aimed',
    bloodcoral:ship.wake<12 && 'Need 12 Wake',
  };
  return (ship.slots ?? []).filter(id=>PARTS[id].uses).map(id=>{
    const { name, cost, text } = PARTS[id];
    const hit = {ram:9,mortar:strikePower(b,18),relic:30,sun:24,mirror:Math.min(26,b.targets.length*b.power),
      needle:armour(b)?16:9,maul:12,knell:12+Math.min(18,b.guard)}[id];
    const hint={
      mortar:hit+' hit · Thunderous',mirror:hit+' hit · Stop fire',
      leadline:submerged(b)?'Submerged':locked.leadline?'Aligned':'Free helm · Aim bow',
      ballast:ballast(ship)+' guard · Keep faults',needle:hit+' hit · Quiet',
      bloodcoral:locked.bloodcoral?'Need 12 Wake':'−12 Wake · +9 hull · Refund crew',
      knell:hit+' hit · Spend '+b.guard+' guard · Loud',maul:'12 hit · Loud',
    }[id]??text;
    const spent=cardsUsed(b)>=2;
    const reason=!b.charges[id]?'No charges left':spent?'Two cards played':b.crew<cost?'Need '+cost+' crew':locked[id]||'';
    return { id,label:name,cost,hit,hint:spent?'Two cards played':hint,charges:b.charges[id],reason,disabled:!!reason };
  });
}

// The yard quotes these same values before enemy defences or a
// follow-up volley. Damage from the exposed heart is encounter-specific.
export const braceValue=s=>3+(s.ranks?.struts??0);
export const repairValue=s=>2+(s.ranks?.pump??0)+(s.mate==='tamsin'?4:0)+colours(s,1);
export const harpoonDamage=(s,direct)=>(direct?6:3)+Number(s.upgrade==='barb'||fitted(s,'barb'))
  +(s.ranks?.point??0)+(HULLS[s.hullId]?.bolt??0)+(direct?HULLS[s.hullId]?.precision??0:0)+(direct&&fitted(s,'lens')?4:0)+(direct&&s.mate==='edda'?3:0);
export const salvoDamage=(s,overlap,weak)=>(3+(s.ranks?.guns??0)+(s.mate==='asha'?2:0)+(HULLS[s.hullId]?.salvo??0))*overlap+Number(weak);

// Each order supplies its own live preview to both UI and simulator.
export function orders(ship) {
  const b = ship.battle;
  if (!b) return [];
  if (b.breach) return [
    { id: 'cut', label: 'Cut cargo', hint: 'Lose all cargo and escape', cost: 0, disabled: !ship.cargo },
    { id: 'dive', label: 'Run the gauntlet', hint: ship.hull > 6 ? 'Lose 6 hull and escape' : 'Lethal · lose skiff and cargo', cost: 0 },
  ];
  const [helm, flood, bow] = ship.damage;
  const guns = flood && !fitted(ship,'chainmail');
  const chain = strikePower(b,fitted(ship,'salt') ? 7 : 2);
  const brace = braceValue(ship);
  const pump = repairValue(ship);
  const tip = lanes(b)[2];
  const aligned = Math.abs(tip - b.enemy) <= 1;
  const direct = tip === b.weak;
  const tipHit=harpoonDamage(ship,direct);
  const spear=direct?tipHit+(heart(b)?12:0):afterArmour(b,tipHit);
  const overlap=Math.max(0,3-Math.abs(b.pos-b.enemy));
  const followUp=overlap && b.used.includes('spear') ? 3*prowRank(ship,3) : 0;
  const salvo = strikePower(b,salvoDamage(ship,overlap,Math.abs(b.weak-b.pos)<=1)+followUp);
  const once = id => b.used.includes(id);
  const move = HULLS[ship.hullId]?.shift && !b.shifted ? 0 : helm ? 2 : 1;
  const turn = HULLS[ship.hullId]?.turn && !b.turned ? 0 : 1;
  const list = [
    ['left', '← Port', move, 'Shift left', b.pos === 1],
    ['turn', 'Come about', turn, 'Swap bow & helm'],
    ['right', 'Starboard →', move, 'Shift right', b.pos === LANES - 2],
    ['spear', 'Harpoon', 2, bow ? 'Mend bow' : !aligned ? 'Align bow' : spear + ' hit · Quiet', bow || !aligned, spear],
    ['guns', 'Broadside', 2, guns ? 'Pump first' : !salvo ? 'Align hull' : salvo+(b.muffled?' hit · Quiet':' hit · Thunderous'), guns || !salvo, salvo],
    ['chain', 'Chain shot', 2, guns ? 'Pump first' : chain+' + stop fire · Loud', guns || !b.targets.length, chain],
    ['guard', 'Brace', 1, 'Block '+brace+' this round'],
    ['repair', 'Damage control', 2, (ship.damage.some(Boolean) ? 'Clear all · +' : '+')+pump+' hull',
      !ship.damage.some(Boolean) && ship.hull === maxHull(ship)],
    holdOf(ship)?['flee','Break away',0,'Lose nothing']:['flee', 'Break off', 4, 'Sea tow · lose cargo'],
    ['end', 'End round', 0, 'Take fire'],
    ...STATIONS.map((name,i) => ['fix'+i, 'Mend '+name, fitted(ship,'saw') && !b.mended ? 0 : 1, DAMAGE[i], !ship.damage[i]]),
  ];
  const menu=list.map(([id, label, cost, hint, blocked, hit]) => {
    const spent = once(id);
    return { id, label, cost, hit, hint: spent ? 'Used' : hint,
      disabled: !!blocked || spent || cost > b.crew };
  }).concat(equipment(ship),stationCalls(ship));
  if (b.escortLane!=null && ship.convoy.hp) {
    const signalled=once('signal');
    menu.push({id:'signal',label:'Signal tender',cost:1,escort:true,disabled:signalled || b.crew<1,
      hint:signalled?'Covered':'Keep safe this round'});
  }
  regionalOrders(ship,menu);
  if (boundary(b)) for(const o of menu) {
    if (submerged(b) && (o.hit || ['spark','flare','hook'].includes(o.id))) {
      o.disabled=true;
      o.reason=o.hint='Submerged';
    } else if (!o.disabled && o.hit>b.hp-boundary(b)) {
      o.hit=b.hp-boundary(b);
      o.hint=o.hit+' · End stage'+(maxNoise(ship,o.id)?' · Loud':'');
    }
  }
  if (ship.ranks) for (const o of menu) {
    if (!o.disabled && opensArmour(b,o.id)) o.shatters=true;
    if (!ship.finished && !o.disabled && maxNoise(ship,o.id)+ship.wake>=100) o.risk=true;
  }
  return menu;
}

export function incoming(ship) {
  const b = ship.battle;
  const struck = lanes(b).map(lane => b.targets.includes(lane));
  const wave=breakerAt(ship);
  const chain=chainAt(b);
  let guard = b.guard;
  const harm = struck.map((hit,station) => {
    const force = (hit?b.power:0)+(wave?.station===station?wave.hit:0)+(chain?.station===station?chain.hit:0);
    const absorbed = Math.min(guard,force);
    guard -= absorbed;
    return force-absorbed;
  });
  const flood = Number(ship.damage[1]);
  const intent=intentOf(b);
  const danger=intent?.station>=0 ? intent : null;
  const drag=Math.max(0,(wave?.drag??0)-guard);
  const {growth,toll}=regionalEnd(ship);
  const loss=harm.reduce((a,b)=>a+b,flood+drag+toll)+(danger?.hit??0);
  const held=!!holdOf(ship) && loss>=ship.hull;
  const save=!held && loss>=ship.hull && fitted(ship,'ribs') && !b.saved;
  const exposed=b.escortLane!=null && !lanes(b).includes(b.escortLane) && !b.used.includes('signal');
  const escortLoss=exposed?Math.min(ship.convoy.hp,convoyDamage(ship.convoy)):0;
  return { struck, harm, flood, danger, wave, chain, drag, growth, toll, save, loss:save || held?ship.hull-1:loss, escortLoss };
}

function copyForOrder(s) {
  const b=s.battle;
  return {...s,damage:[...s.damage],battle:{...b,used:[...b.used],charges:{...b.charges}}};
}

// Preview the two public bounds using the actual order logic. Neither
// preview looks up the roll, even if the difference could cost a ship.
export function fittingPreview(s,id) {
  const order=orders(s).find(o=>o.id===id && o.charges!==undefined);
  if(!order || order.disabled) return null;
  const low=minNoise(s,id),high=maxNoise(s,id);
  const project=noise=>{
    const copy=copyForOrder(s);
    const b=copy.battle;
    const {outcome}=resolveOrder(copy,order,noise);
    const breach=!!b.breach;
    const pending=outcome||breach?null:incoming(copy);
    return {outcome,breach,hull:copy.hull,wake:copy.wake,guard:b.guard,crew:b.crew,
      bow:lanes(b)[2],weak:b.weak,hp:b.hp,damage:copy.damage,pending,under:submerged(b)};
  };
  const quiet=project(low);
  return {low,high,quiet,loud:low===high?quiet:project(high)};
}

// Forecast a steering order without playing it. Use the real order for
// hull perks, guard and the first free turn. Never sample a powder roll.
export function helmPreview(s,id) {
  if (!s.battle || !['left','right','turn','station.wheel','station.surf','leadline'].includes(id)) return null;
  const b=s.battle;
  const copy=copyForOrder(s);
  if (!issue(copy,id)) return null;
  const {loss,wave,escortLoss}=incoming(copy);
  const direct=lanes(copy.battle)[2]===b.weak && !s.damage[2] && !submerged(b);
  return {loss,direct,riding:!!wave?.riding,escortLoss,sinks:loss>=copy.hull};
}

// Mutates only a live ship, never on rejected input. Return the result for the voyage.
export function issue(ship, id) {
  const order = orders(ship).find(o => o.id === id);
  if (!order || order.disabled) return null;
  return resolveOrder(ship,order);
}

function resolveOrder(ship,order,noisePreview) {
  const {id}=order;
  const b = ship.battle;
  const hold=holdOf(ship);
  b.crew -= order.cost;
  const report = { id, text: order.label };
  if (['cut', 'dive', 'flee'].includes(id)) {
    if (id === 'dive') ship.hull -= 6;
    else if (!hold) ship.cargo = 0;
    if (b.breach) ship.wake = 45;
    report.outcome = 'escaped';
  } else if (id === 'end') {
    const { harm, loss, flood, danger, wave, chain, drag, growth, toll, save, escortLoss } = incoming(ship);
    ship.hull -= loss;
    const faults = [];
    if (toll) faults.push('Bell −'+toll);
    if (growth) {b.hp+=growth;faults.push('Vines heal foe +'+growth);}
    if (escortLoss) {
      ship.convoy.hp-=escortLoss;
      faults.push(ship.convoy.hp?'Tender −'+escortLoss:'Tender lost');
    }
    if (save) {b.saved=true;faults.push('Heartwood held');}
    if (wave?.riding) {
      ship.wake=Math.max(0,ship.wake-8);
      faults.push('Rode the breaker · +1 crew');
    }
    if(chain?.hit && harm[chain.station]) faults.push('Chain −'+Math.min(chain.hit,harm[chain.station]));
    if (drag) faults.push('Drag −'+drag);
    harm.forEach((hit, i) => {
      if (hit) {
        ship.damage[i] = true;
        faults.push(STATIONS[i] + ' ' + DAMAGE[i].toLowerCase());
      }
    });
    if (danger) {
      if (danger.fault) ship.damage[danger.station]=true;
      if (danger.noise) ship.wake=Math.min(99,ship.wake+danger.noise);
      if (danger.heal) b.hp=Math.min(b.maxHp,b.hp+danger.heal);
      if (danger.crew) b.boarded=danger.crew;
      if (danger.shift) b.pos=clamp(b.pos+danger.shift);
      faults.push(danger.name);
    }
    report.text = [loss ? 'Lost ' + loss + ' hull' + (flood ? ' (1 leak)' : '') : 'No damage last round', ...faults].join(' · ');
    if (b.fire) {
      b.fire--;
      const burn=Math.min(4,Math.max(0,b.hp-Math.max(hold?1:0,boundary(b))));
      b.hp-=burn;
      if (burn) report.text += ' · Burn '+burn;
      if (!b.hp) report.outcome = 'won';
    }
    if (ship.hull > 0 && fitted(ship,'coral')) ship.hull = Math.min(maxHull(ship),ship.hull+2);
    if (hold && b.round>=hold) report.outcome='dived';
    else {
      b.round++;
      forecast(b,ship,wave?.riding);
    }
  } else {
    if (!['left', 'right', 'turn'].includes(id)) b.used.push(id);
    if (id === 'left') b.pos--;
    if (id === 'right') b.pos++;
    if (id === 'turn') b.facing *= -1;
    if (id === 'guard') b.guard += braceValue(ship);
    if (id==='guard' && colours(ship,4)) ship.hull=Math.min(maxHull(ship),ship.hull+colours(ship,4));
    if (id==='guard') ship.wake=Math.max(0,ship.wake-5*prowRank(ship,2));
    if (id==='spear' && lanes(b)[2]===b.weak) b.guard+=(colours(ship,2)+prowRank(ship,0))*2;
    if (id==='guns' && !b.lit && colours(ship,3)) {
      b.lit=true;
      b.fire=Math.max(b.fire,colours(ship,3));
    }
    if (id === 'left' || id === 'right') {
      const cover=shiftCover(ship,id);
      if (cover) {b.guard+=cover;report.text+=' · Reef cover +'+cover;}
      if (fitted(ship,'spring') && !b.shifted) b.guard++;
      if (!b.shifted && prowRank(ship,4)) ship.hull=Math.min(maxHull(ship),ship.hull+prowRank(ship,4));
      b.shifted = true;
    }
    if (id === 'turn') b.turned = true;
    if (id.startsWith('fix')) { b.mended = true; b.guard+=2*prowRank(ship,1); }
    if (id === 'spear') {
      const drain=(HULLS[ship.hullId]?.drain??0)+(fitted(ship,'siphon')?7:0);
      if (drain) ship.wake=Math.max(0,ship.wake-drain);
    }
    if (id === 'spear' && ship.mate==='holt') ship.hull=Math.min(maxHull(ship),ship.hull+2);
    if (id === 'spear' && b.intent && lanes(b)[2]===b.weak) b.interrupted=true;
    if (id==='spear' && b.kind==='leviathan' && b.phase===1 && lanes(b)[2]===b.weak) b.pierced=true;
    if (id==='spear' && fitted(ship,'graft') && lanes(b)[2]===b.weak) {
      ship.hull=Math.min(maxHull(ship),ship.hull+4);
      ship.wake=Math.max(0,ship.wake-8);
    }
    if (order.station!=null) callStation(b,order);
    if (order.charges) {
      b.charges[id]--;
      if (id === 'flare') b.weak = lanes(b)[2];
      if (id === 'patch' || id === 'sun') ship.damage.fill(false);
      if (id === 'patch') ship.hull = Math.min(maxHull(ship),ship.hull+5);
      if (id === 'mist' || id === 'ink') b.targets = [];
      if (id === 'ink') { b.weak += b.pos-b.enemy; b.enemy = b.pos; }
      if (id === 'double') { b.used = b.used.filter(k=>k!=='spear'); b.crew++; }
      if (id === 'ram') ship.hull -= 2;
      if (id === 'ward') b.guard += 8;
      if (id === 'still') ship.wake = Math.max(0,ship.wake-34);
      if (id === 'spark') b.fire = 3;
      if (id === 'reload') { b.used = b.used.filter(k=>k!=='guns' && k!=='chain'); b.crew += 2; }
      if (id === 'echo') b.crew += 3;
      if (id==='leadline') {
        const {pos,facing}=lineUp(b,b.weak);
        b.pos=pos;
        b.facing=facing;
        ship.damage[0]=false;
      }
      if (id==='ballast') b.guard+=ballast(ship);
      if (id==='bloodcoral') {
        ship.wake-=12;
        ship.hull=Math.min(maxHull(ship),ship.hull+9);
        b.crew++;
      }
      if (id==='knell') b.guard=0;
      if (id === 'hook') { b.enemy=b.pos; b.weak=lanes(b)[2]; }
      if (id === 'mirror') b.targets=[];
      if (id === 'quench') {ship.wake=Math.max(0,ship.wake-25);b.guard+=6;ship.damage[1]=false;}
      if (id === 'pennant') {
        b.targets=[];
        b.interrupted=true;
        b.crew=crewOf(ship);
        b.used=b.used.filter(k=>!['guns','spear','chain'].includes(k));
      }
    }
    if (id.startsWith('fix')) ship.damage[Number(id.at(-1))] = false;
    if (id === 'repair') {
      ship.damage.fill(false);
      ship.hull = Math.min(maxHull(ship), ship.hull + repairValue(ship));
    }
    if (powderOrders.includes(id)) {
      const noise=noisePreview??noiseOf(ship,id,hashInts(b.seed,b.round,++b.shots));
      if(noise && b.falling && !b.falling.rang) b.falling={...b.falling,rang:true};
      ship.wake += noise;
      if (id==='guns' && b.muffled) b.muffled=false;
      if (id === 'chain') b.targets = [];
    }
    if (order.hit || id === 'echo') {
      if (order.hit) {
        b.hp = Math.max(hold?1:0, b.hp - order.hit);
        report.text += ' · ' + order.hit + ' damage';
        regionalHit(ship,order,report);
        if (order.shatters) {
          b.shattered=true;
          report.text+=' · Armour broken';
        }
        if (submerged(b)) {
          b.targets=[];
          b.interrupted=true;
        }
      }
      // The deep can steal even a killing blow.
      if (ship.wake >= 100 && b.kind === 'leviathan') {
        ship.hull -= 10;
        ship.wake = 58;
        report.text += ' · Undertow takes 10 hull';
      } else if (ship.wake >= 100) {
        b.breach = true;
        report.text = 'The Leviathan swallows your quarry. Its jaws turn towards you.';
      }
      if (!b.breach && !b.hp) report.outcome = 'won';
    }
  }
  if (hold && ship.hull<1) ship.hull=1;
  if (ship.hull <= 0) {
    ship.hull = ship.cargo = 0;
    report.outcome = 'sunk';
  }
  if (report.outcome) ship.battle = null;
  return report;
}
