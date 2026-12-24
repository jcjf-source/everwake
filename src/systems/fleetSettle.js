/** Bring a saved ship within today's rules. fleetFits refuses a save that
 * breaks a limit, which is right for a damaged file and wrong for a captain
 * whose hull, hold or fitting was changed by an update. Anything over a
 * limit is cut back to it, a fitting that no longer has a slot goes to the
 * locker, and whatever is gone altogether is paid for. Everything else in
 * fleetFits still has to hold, so a forged save stays refused. */
import { contactFits, makeContact, sealOf } from '../bells/encounter.js';
import { MODS, MOUNTS, sockets, validBuild } from '../bells/armoury.js';
import { INDEX, isPrize, legendary } from '../bells/catalogue.js';
import { roleProgress } from '../bells/progression.js';
import { ROLES_BY_ID } from '../bells/roles.js';
import { bannerRank } from '../data/banners.js';
import { drills } from '../data/company.js';
import { tenderHull } from '../data/convoys.js';
import { winsOn } from '../data/harbourLevels.js';
import { LAUNCH, PARTIES, launchLimit } from '../data/launch.js';
import { HULLS, MAX_RANK, PARTS, REFIT_WINS, SYSTEMS, capacity, etchCost, hullOf, rankLimit } from '../data/shipyard.js';
import { STATION_SKILLS, readyToTrain } from '../data/stations.js';
import { seaMark } from '../world/seaLife.js';
import { fleetFits } from './fleetSave.js';
import { lastWatchFits } from './lastWatch.js';
import { maxHull } from './naval.js';
import { clone, isInt, isPlain } from './saveValues.js';
import { earnedPrizes } from './seaPrizes.js';

// What is paid for something the game no longer knows. Add a fitting here,
// with its price, when it is taken out of data/shipyard.js.
const RETIRED={};
const UNKNOWN=30;
const count=(n,one,many=one+'s')=>n+' '+(n===1?one:many);
const texts=a=>Array.isArray(a) && a.every(x=>typeof x==='string');
const sum=list=>list.reduce((a,b)=>a+b,0);

/** The ship `s` as today's rules would have it, and what was changed, in
 * plain lines for the player. Null if it still isn't a ship that fits. */
export function settleFleet(saved,w,pos) {
  try {
    return settle(saved,w,pos);
  } catch {
    // Damaged rather than old. fleetFits has already refused it.
    return null;
  }
}

function settle(saved,w,pos) {
  if(!isPlain(saved) || !isPlain(saved.ranks) || !texts(saved.parts) || !texts(saved.slots)) return null;
  if(![saved.hull,saved.cargo,saved.bank,saved.repairs,saved.wake,saved.chains].every(n=>isInt(n)) || !saved.hull) return null;
  const s=clone(saved),notes=[];
  // The fight has to be judged as it was written, before any limit moves.
  const fighting=!!s.battle?.bells;
  const seal=fighting?s.battle.bells.seal:null;
  const sealed=fighting && seal===sealOf(s);
  const pay=(silver,why)=>{
    if(!silver) return;
    s.bank+=silver;
    notes.push('+'+silver+' silver for '+why+'.');
  };

  // A new hull goes at the end of the list, so an older row is only short.
  for(const [key,empty] of [['hullWins',0],['refits',0],['berths',null]]) {
    if(Array.isArray(s[key])) while(s[key].length<HULLS.length) s[key].push(empty);
  }
  for(const list of [s.bells?.builds,s.stations?.berths]) {
    if(Array.isArray(list)) while(list.length<HULLS.length) list.push(null);
  }

  // Ranks and refits set the other limits, so they come first.
  let back=0;
  for(const id of Object.keys(SYSTEMS)) {
    s.ranks[id]??=0;
    const top=s.season?MAX_RANK:rankLimit(s);
    for(;s.ranks[id]>top;s.ranks[id]--) back+=SYSTEMS[id][2]*s.ranks[id];
  }
  pay(back,'ship systems above today’s limit');
  back=0;
  s.refits?.forEach((grade,i)=>{
    let most=Math.min(grade,8-HULLS[i].slots);
    while(most>0 && (winsOn(s,i)<REFIT_WINS[most-1] || !s.season && most>s.chains+1)) most--;
    for(let n=grade;n>most;n--) back+=25*n**2+20*(HULLS[i].tier-1);
    s.refits[i]=most;
  });
  pay(back,'refits above today’s limit');

  // Fittings. Prizes from legends and wrecks were earned, never sold.
  const gone=s.parts.filter(id=>!Object.hasOwn(PARTS,id) ||
    !s.season && !PARTS[id].legend && !PARTS[id].sunken && PARTS[id].sea>s.chains);
  s.parts=s.parts.filter(id=>!gone.includes(id));
  pay(sum(gone.map(id=>PARTS[id]?.price??RETIRED[id]??UNKNOWN)),
    gone.map(id=>PARTS[id]?.name??'a retired fitting').join(', '));
  const spent=(s.etched??[]).filter(id=>!s.parts.includes(id) || !PARTS[id].uses);
  if(spent.length) {
    s.etched=s.etched.filter(id=>!spent.includes(id));
    s.pearls=(s.pearls??0)+8*spent.length;
    pay(sum(spent.map(id=>PARTS[id]?etchCost(id):12)),count(spent.length,'pearl inlay')+' (with the pearls)');
  }
  let moved=0;
  const fit=(slots,i)=>{
    const known=slots.filter(id=>s.parts.includes(id)),kept=known.slice(0,hullOf(s,i).slots);
    moved+=known.length-kept.length;
    return kept;
  };
  s.slots=fit(s.slots,s.hullId);
  s.berths?.forEach((slots,i)=>{if(slots) s.berths[i]=fit(slots,i);});
  if(moved) notes.push(count(moved,'fitting')+' moved to the locker.');

  // Card campaigns no longer sell techniques: each comes with its system rank.
  if(s.bells && s.stations) {
    if(!Array.isArray(s.stations.known)) return null;
    const known=[...new Set(s.stations.known)];
    delete s.stations;
    pay(sum(known.map(id=>Object.hasOwn(STATION_SKILLS,id)?STATION_SKILLS[id].price:UNKNOWN)),
      'station training. Techniques now come free with ship systems');
  } else if(s.stations) {
    const lost=s.stations.known.filter(id=>!Object.hasOwn(STATION_SKILLS,id) || !readyToTrain(s,id));
    if(lost.length) {
      s.stations.known=s.stations.known.filter(id=>!lost.includes(id));
      s.stations.berths=s.stations.berths.map(row=>row?.map(id=>lost.includes(id)?null:id)??null);
      pay(sum(lost.map(id=>STATION_SKILLS[id]?.price??UNKNOWN)),'station training');
    }
  }
  if(s.launch>launchLimit(s)) {
    back=sum(LAUNCH.slice(launchLimit(s),s.launch).map(step=>step.silver));
    s.launch=launchLimit(s);
    pay(back,'the launch');
  }
  if(s.party!==undefined && (!s.launch || !Object.hasOwn(PARTIES,s.party))) delete s.party;
  // Small things that must never cost a voyage: a banner whose rank moved,
  // a prize already taken that would now come later, the last defeat's log.
  if(s.banner!=null && !bannerRank(s,s.banner)) s.banner=null;
  if(Array.isArray(s.claimed)) s.claimed=s.claimed.filter(key=>earnedPrizes(s).includes(key));
  if(s.lastWatch && !watchReads(s)) delete s.lastWatch;
  // Dearer training is forgiven rather than owed.
  if(drills(s)<0) s.trained=Math.max(0,(s.trained??0)+drills(s));
  if(s.bells) settleDeck(s,notes,pay);

  const hold=capacity(s);
  if(s.cargo>hold) {
    const over=s.cargo-hold;
    s.cargo=hold;
    pay(over,'cargo that no longer fits the hold');
  }
  if(s.hull>maxHull(s)) {
    s.hull=maxHull(s);
    notes.push('Hull lowered to '+s.hull+', the most it now holds.');
  }
  if(s.repairs>4) {
    s.repairs=4;
    notes.push('Repair kits lowered to 4, the most a ship now carries.');
  }
  if(s.flotsam) s.flotsam.cargo=Math.min(s.flotsam.cargo,Math.ceil(Math.max(...s.fleet.map(i=>capacity(s,i)))/2));
  if(s.convoy) s.convoy.hp=Math.min(s.convoy.hp,tenderHull(s.convoy));
  if(!s.battle) s.wake=Math.min(s.wake,99);
  // A fight from before the seal gets the benefit of the doubt: the
  // opening is all it can go back to.
  if((sealed || fighting && seal===undefined) && !fightFits(s,w) && restart(s,w)) {
    s.note='The rules changed. This fight starts over.';
    notes.push(s.note);
    // An enemy who isn't there any more can't be fought again.
    if(sealed && !fleetFits(s,w,pos)) {
      s.battle=s.quarry=null;
      s.note='The rules changed. The enemy has broken off.';
      notes[notes.length-1]=s.note;
    }
  }
  return fleetFits(s,w,pos)?{ship:s,notes}:null;
}

/** Gear, sockets, prizes and the six orders on every hull. */
function settleDeck(s,notes,pay) {
  const b=s.bells;
  const best=s.chains || s.season?2:1;
  for(const [id,n] of Object.entries(b.levels)) {
    if(!MOUNTS.some(m=>m.id===id)) {
      delete b.levels[id];
      pay(UNKNOWN,'retired gear');
    } else b.levels[id]=Math.min(n,best);
  }
  const lost=b.mods.filter(id=>!MODS.some(m=>m.id===id));
  b.mods=b.mods.filter(id=>!lost.includes(id));
  pay(UNKNOWN*lost.length,'a retired socket upgrade');
  b.learned=b.learned.filter(id=>INDEX[id] && (legendary(id) || isPrize(id)));
  if(b.bonus!==null && !b.learned.includes(b.bonus)) b.bonus=null;
  for(const id of b.roles??[]) {
    const role=ROLES_BY_ID.get(id);
    if(role && roleProgress(s,role).available) continue;
    b.roles=b.roles.filter(x=>x!==id);
    pay(role?roleProgress(s,role).price:UNKNOWN,role?.name??'a retired ship role');
  }
  b.builds.forEach((build,i)=>{
    if(!build || validBuild(s,build,i)) return;
    const next={...build,mods:build.mods.filter(id=>b.mods.includes(id)).slice(0,sockets(s,i))};
    if(next.role && !b.roles?.includes(next.role)) {delete next.role;delete next.post;}
    // Anything else (an order card that is gone, a post that moved) goes
    // back to the ship's standard orders. Every card and mount is kept.
    b.builds[i]=validBuild(s,next,i)?next:null;
    notes.push(b.builds[i]?hullOf(s,i).name+' has '+count(b.builds[i].mods.length,'socket upgrade')+' fitted.'
      :hullOf(s,i).name+' is back to its standard orders. Choose them again at a dock.');
  });
}

const watchReads=s=>{try {return lastWatchFits(s);} catch {return false;}};
const fightFits=(s,w)=>{try {return contactFits(s,w);} catch {return false;}};

/** Back to the moment the fight began, against today's enemy. Only a fight
 * the game itself wrote down gets here (sealOf), and the opening gives
 * nothing: the hull, Wake and faults are those the captain sailed in with. */
function restart(s,w) {
  const b=s.battle,{type,hull,wake,damage,tender}=b.bells;
  const mark=seaMark(w,s,s.quarry)??{type,kind:b.kind,sea:b.sea};
  if(!isInt(hull,1) || !isInt(wake,0,99) || !Array.isArray(damage) || type==='convoy' && !s.convoy) return false;
  s.hull=Math.min(hull,maxHull(s));
  s.wake=wake;
  s.damage=damage.slice();
  if(type==='convoy') s.convoy.hp=Math.min(tender,tenderHull(s.convoy));
  s.battle=makeContact(s,{...mark,type:mark.type==='signal'?'guard':mark.type},b.seed);
  return true;
}
