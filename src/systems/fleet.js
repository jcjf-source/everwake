/** The long campaign. The overworld takes one checked step at a time.
 * A whole leg in simulation uses the same checks for each crossed hex. */
import { checkDuel, makeContact, sailBells } from '../bells/encounter.js';
import { courseOptionsFit, roamers, seaMark } from '../world/seaLife.js';
import { buy, canSetDeck, makeBook, setDeck, stockOrder } from '../bells/armoury.js';
import { recoverGear } from '../bells/salvage.js';
import { hullTraining, SPECIALISE_WINS, VETERAN_WINS } from '../bells/progression.js';
import { canTune } from '../bells/tuning.js';
import { answerSignal, guideOrders, hails, signalOptions, spendWatch, useGuide } from './seaSignals.js';
import { onCoast, coastObjective, hasDock, prizeHeld, sentriesToGo } from './firstChain.js';
import { hashInts } from '../core/rng.js';
import { SEAS, REGIONS, regionOf, flagship, portName, docksNeeded, inWords, inText, withThe, asStart } from '../data/archipelago.js';
import { capacity, fitted, PARTS, HULLS } from '../data/shipyard.js';
import { LEGENDS, legendFoe } from '../data/legends.js';
import { ENEMY_TYPES } from '../data/enemies.js';
import { DIRECTIONS, hexEquals, hexDistance } from '../world/hex.js';
import { waterAt } from '../world/seaRegions.js';
import { availableMarks, cleared, near, mooring, port, seaPath, nextLeg, unlocked, shoreLineup, shoreGuard, seaFoes } from '../world/seaChart.js';
import { refundTraining } from './stations.js';
import { commission, yardOrders, refit, berthOrder as choice } from './shipyard.js';
import { engageFleet, FOES, issue, orders, maxHull } from './naval.js';
import { callSign, engagement, readiness } from './seaReadiness.js';
import { lastWatch } from './lastWatch.js';
import { SURFACING, dive, holdOf, surfaces } from './surfacing.js';
import { settleUp } from './homecoming.js';
import { SCALE } from '../data/blackScale.js';
import { startBattle } from './battleFlow.js';
import { companyOrders, crewCommand, partyOrders } from './company.js';
import { OFFICERS, drills, officerAt, recruited } from '../data/company.js';
import { LAUNCH, launchLimit } from '../data/launch.js';
import { islandLine } from '../data/wanderers.js';
import { diveOrders, diveAction } from './diving.js';
import { STORIES, oathAt } from '../data/islandStories.js';
import { deedTask, doDeed } from './deeds.js';
import { benchShut, build, harbourCarry, harbourOrders, pilotCalls } from './harbour.js';
import { works, winsOn } from '../data/harbourLevels.js';
import { BANNERS, sworn } from '../data/banners.js';
import { prizeOrders, claimPrize, seaPrize } from './seaPrizes.js';
import { pilotOrders, convoyOrders, pilotCommand, escortVictory } from './convoys.js';
import { convoyStart, convoyFoe } from '../data/convoys.js';
import { seaGift } from '../data/islandQuests.js';
import { belowOrders, journeyOrders, journeyAction } from './islandJourneys.js';

export const progressIn = (s,sea) => REGIONS[sea].filter(id=>cleared(s,id)).length;
export const canDock = (s,id) => id==='harbour' || s.taken.includes(id);
export const secure = s => !!s.shore && cleared(s,s.shore);
export const moored = game => game.ship.shore==='harbour' ? hexDistance(game.player.position,game.world.harbour)<=2
  : !!game.ship.shore && hexDistance(game.player.position,port(game.world,game.ship.shore).landing.land)<=1;
export const shipHere = (w,s) => w.islands.find(p=>hexEquals(p.landing.water,s.at));
export function markName(m) {
  if (m.type==='signal') return m.name;
  if (m.type==='legend') return LEGENDS[m.sea].target;
  return ({wreck:'Wreck',dive:'Dive',spring:'Shelter',abyss:'Leviathan'})[m.type] ?? FOES[m.kind]?.name;
}
export const atYard = game => secure(game.ship) && moored(game);
const heal = (player,n) => { player.health=Math.min(player.maxHealth,player.health+n); };
const prize = (s,n) => {
  const add=Math.min(n,capacity(s)-s.cargo);
  s.cargo+=add;
  return add===n ? '+'+add+' cargo' : '+'+add+' cargo · Hold full';
};
const record = s => { s.reports.unshift(s.note); s.reports.length=Math.min(12,s.reports.length); };

export function objective(s) {
  if (onCoast(s)) return coastObjective(s);
  if (s.finished) return 'The deep is quiet. Finish the charts or begin a stronger tide at Lantern Isle.';
  if (s.chains===SEAS.length) return 'Find the red eye at the edge of the Black Abyss. Slay the Leviathan.';
  const n=progressIn(s,s.chains), end=REGIONS[s.chains].at(-1), need=docksNeeded(s.chains);
  if (cleared(s,end)) return 'Face '+withThe(SEAS[s.chains].boss)+' at '+withThe(portName(end))+' dock.';
  return n<need ? 'Secure '+inWords(need)+' islands in '+inText(SEAS[s.chains].name)+' · '+n+'/'+need : 'Take the beacon on '+inText(portName(end))+'.';
}

export function contacts(w,s) {
  return [...availableMarks(w,s),...roamers(w,s)].filter(m=>m.type!=='signal' && hexDistance(m.at,s.at)<= (m.type==='guard' ? 0 : 1));
}

// A wreck can only be worked once. Quote what will fit in the hold now.
const wreckHaul=m=>6+2*m.sea;
const bountyFee=m=>9+m.sea*4;
const patrolHaul=m=>5+m.sea*2;
const shelter=s=>({hull:Math.min(maxHull(s)-s.hull,12),wake:Math.min(s.wake,45)});
function wreckHint(s,m) {
  const haul=Math.min(capacity(s)-s.cargo,wreckHaul(m));
  return (haul?'+'+haul+' cargo'+(haul<wreckHaul(m)?' · Hold full':''):'Hold full')+' · +15 Wake';
}
function springHint(s) {
  const {hull,wake}=shelter(s);
  return [hull && '+'+hull+' hull',wake && '−'+wake+' Wake'].filter(Boolean).join(' · ') || 'Nothing to mend · Already quiet';
}

// What a stop on the way is worth, or null where it would change nothing.
export function markGain(s,m) {
  if(m.type==='wreck') {
    const haul=Math.min(capacity(s)-s.cargo,wreckHaul(m));
    return haul?{worth:haul,hint:wreckHint(s,m)}:null;
  }
  if(m.type==='spring') {
    const {hull,wake}=shelter(s);
    return hull+wake/3>=3?{worth:hull+wake/3,hint:springHint(s)}:null;
  }
  if(m.type==='dive') return {worth:8,hint:portName(m.port)};
  return m.type==='signal'?{worth:10,hint:m.name}:null;
}
// The spoils of a marked patrol or a hunter, before the captain commits.
export function patrolSpoils(s,m) {
  const cargo=Math.min(patrolHaul(m),capacity(s)-s.cargo);
  const silver=(m.rescue??0)+(s.bounty===m.id?bountyFee(m):0);
  return [silver && '+'+silver+' silver',cargo?'+'+cargo+' cargo':'Hold full',s.bells && 'a card'].filter(Boolean).join(' · ');
}

export function siteOrders(game) {
  const s=game.ship;
  return (game.world.chart.sites[s.shore] ?? []).map(site=>{
    const done=s.sites.includes(site.id);
    const needs=site.index===3 && sentriesToGo(s)>0;
    const foes=shoreGuard(s,site);
    const enemies=foes.map(id=>ENEMY_TYPES[id].name).join(' + ');
    const nearby=near(site.at,game.player.position);
    return { ...site, foes, done, needs, nearby, enemies,
      hint:done ? (site.index===1 && s.deeds?.includes(s.shore)?'Deed done':'Cleared') : needs ? (sentriesToGo(s)===2?'Beat both sentries first':'Beat a sentry first') : site.index ? enemies : '+1 repair kit · Heals up to 20' };
  });
}

export function fleetOrders(game) {
  const {world:w,ship:s,player:p}=game;
  if (!s) return hexDistance(p.position,w.harbour)<=2 ? [choice('commission','Take command','Lantern Skiff')] : [];
  if (s.battle) return s.battle.bells ? [] : orders(s);
  if (s.dive) return diveOrders(w,s);
  if (s.below) return belowOrders(s);
  const list = [];
  if (s.shore) {
    const atDock=moored(game);
    const home=s.shore==='harbour';
    const sea=regionOf(s.shore);
    if (atDock) {
      list.push(choice('cast','Cast off','Explore by sea'));
      if (secure(s)) {
        list.push(choice('rest','Unload & repair',s.cargo+' cargo · Recover all'));
        list.push(...harbourOrders(s),...yardOrders(s),...companyOrders(game),...pilotOrders(s));
        for (const id of s.visits) if (!s.convoy && cleared(s,id) && id!==s.shore) {
          list.push(choice('passage.'+id,portName(id),'Pilot passage · Empty hold',!!s.cargo));
        }
        if (flagship(s.shore) && s.chains===sea) list.push(choice('boss',SEAS[sea].boss,'Challenge the guardian'));
        if (home && s.finished && !s.convoy) list.push(choice('season','Next tide','Reset encounters · Keep your fleet'));
        const hunts=availableMarks(w,s).filter(m=>m.type==='hunt');
        for (const m of hunts) if (s.bounty!==m.id) list.push(choice('bounty.'+m.id,FOES[m.kind].name,portName(m.port)+' · '+bountyFee(m)+' silver'));
      } else list.push(...partyOrders(s),...guideOrders(s));
    }
    for (const t of siteOrders(game)) {
      if (!t.done && !t.needs && t.nearby) list.push(choice('site.'+t.index,t.name,t.hint));
      // No oath on a captain's first island: nothing yet says what one is worth.
      if (t.index===0 && !t.done && t.nearby && (!s.bells || hasDock(s)) && !s.sites.some(id=>id.startsWith(s.shore+'.'))) {
        list.push(choice('swear',STORIES[s.shore].oath,oathAt(s.shore).text));
      }
    }
    const deed=deedTask(game);
    if(deed?.nearby) list.push(choice('deed',deed.title,deed.terms,deed.blocked));
    list.push(...journeyOrders(game));
    // With the cottages mended, officers can change over on any beach.
    if (atDock && !secure(s) && works(s,'refuge')) list.push(...companyOrders(game).filter(o=>/^(mate|ashore)\./.test(o.id)));
    if (sworn(s)) list.push(choice('withdraw','Release oath','Forfeit the banner and bonus'));
  } else {
    const land=shipHere(w,s);
    if (land && canDock(s,land.id)) list.push(choice('land','Go ashore',land.name));
    list.push(choice('rig',s.quiet?'Full sail':'Run quiet',s.quiet?'Direct route · More speed':'Avoid patrols · 60% speed'));
    if (s.flotsam && near(s.at,s.flotsam.at)) {
      const haul=Math.min(capacity(s)-s.cargo,s.flotsam.cargo);
      list.push(choice('recover','Recover cargo',haul?'+'+haul+' cargo · +15 Wake':'Hold full',!haul));
    }
    list.push(...pilotCalls(w,s));
    // Only what is already in the locker. Nothing is sold at sea.
    if(works(s,'forge')>1) list.push(...yardOrders(s).filter(o=>/^(swap|part)\./.test(o.id) && s.parts.includes(o.id.split('.').at(-1))));
    if (s.repairs && (s.hull<maxHull(s) || s.damage.some(Boolean))) list.push(choice('kit','Field repair','+10 hull · '+s.repairs+' left'));
    for (const signal of hails(w,s)) list.push(...signalOptions(s,signal));
    for (const m of contacts(w,s)) {
      const label = m.rescue?'Save '+m.cutter.name:{wreck:'Salvage',spring:'Take shelter',abyss:'Face the Leviathan',hunt:'Hunt',guard:'Break blockade',legend:'Pursue legend',dive:'Lower bell'}[m.type];
      const check=['abyss','legend','hunt','guard'].includes(m.type)?readiness(s,m):null;
      list.push(choice('mark.'+m.id,label,check?.over?check.name+' · Outmatched · '+check.issues[0]:m.type==='wreck' ? wreckHint(s,m) : m.type==='spring' ? springHint(s)
        : m.type==='legend'?LEGENDS[m.sea].target:m.type==='dive'?'Dive · '+portName(m.port):FOES[m.kind].name+(m.rescue?' · +'+m.rescue+' silver':'')));
    }
  }
  if (s.shore!=='harbour') list.push(choice('tow','Call for a tow','Lose cargo · Lantern Isle'));
  list.push(...prizeOrders(s),...convoyOrders(w,s));
  return list;
}

export function fleetCheck(game,a) {
  if (!game.world.chart || game.battle || game.scene || typeof a.id!=='string') return false;
  const ship=game.ship;
  if (ship?.below) return belowOrders(ship).some(o=>o.id===a.id && !o.disabled);
  if (ship?.battle?.bells) return checkDuel(ship,a);
  if (a.id.startsWith('bells.')) {
    if(!ship || ship.battle || ship.dive) return false;
    // The workshop's bench opens the deck at sea, but sells nothing.
    if(!atYard(game) && (a.id!=='bells.outfit' || a.detail?.price || benchShut(ship))) return false;
    if(a.id==='bells.join') return !ship.bells;
    if(!ship.bells) return false;
    if(a.id==='bells.outfit') return canSetDeck(ship,a.detail);
    if(a.id==='bells.buy') {
      const item=stockOrder(ship,a.detail?.id);
      return !!item && !item.locked && ship.bank>=item.price && item.price===a.detail.price;
    }
    return false;
  }
  if (a.id==='sail' || a.id==='sailStep' || a.id==='course') {
    const s=game.ship;
    if (!s || s.shore || s.battle || s.dive) return false;
    if (a.id==='course' && a.to===null) return !!s.course;
    if(!courseOptionsFit(game.world,s,a.to) || !courseOptionsFit(game.world,s,a.destination)) return false;
    if (a.id!=='sailStep') return (seaPath(game.world,s,a.to)?.length ?? 0)>1;
    const water=h=>Number.isInteger(h?.q) && Number.isInteger(h.r) && game.world.isSailable(h);
    return water(a.to) && hexDistance(s.at,a.to)===1 && (a.destination==null || water(a.destination));
  }
  return fleetOrders(game).some(o=>o.id===a.id && !o.disabled);
}

function relocate(game,id) {
  const {world:w,ship:s}=game;
  s.shore=id;
  s.course=null;
  s.quiet=false;
  s.at=mooring(w,id);
  game.player.position={...port(w,id).landing.land};
  if (!s.visits.includes(id)) s.visits.push(id);
  s.storm=false;
}

function refuel(game) {
  const s=game.ship;
  const earnings=s.cargo;
  s.bank+=earnings;
  s.cargo=0;
  s.hull=maxHull(s);
  s.damage.fill(false);
  s.wake=0;
  s.repairs=2+Number(seaGift(s,'tide'))+Number(works(s,'yard')>0);
  heal(game.player,game.player.maxHealth);
  s.note='Rested at '+inText(portName(s.shore))+'.'+(earnings?' Banked '+earnings+' silver.':'')+' Hull, crew and kits restored.';
}

function rescue(game,reason,keep=false) {
  const s=game.ship;
  if (!keep) s.cargo=0;
  s.quarry=s.raid=s.battle=null;
  if (s.convoy) {
    s.convoy=null;
    reason+=' Convoy turned back.';
  }
  s.losses++;
  relocate(game,'harbour');
  refuel(game);
  s.note=reason+' '+(keep ? 'The cargo made it home.' : 'Cargo lost.')+' Your fleet is safe.';
}

/** Towed home from a lost landing. Its line says what will be different next time, or what the captain can do about it:
 * it is told over the map, and kept in the note. */
function beatenAshore(game,t) {
  const s=game.ship,id=s.shore,oath=sworn(s);
  const pair=t.index===3 && !oath && shoreGuard(s,t).length>1;
  if(pair) (s.routed??=[]).push(id);
  rescue(game,'Your crew pulled you from the shore.');
  const spare=drills(s);
  const next=LAUNCH[s.launch??0];
  // The launch does most for a weak deck, so its drills are kept for it while the silver is found.
  const fit=next && (s.launch??0)<launchLimit(s) && spare>=next.drills;
  const short=fit?next.silver-s.bank:0;
  const line=pair?'Only one last guard is left there: '+ENEMY_TYPES[t.foes.at(-1)].name+'.'
    :oath?'Release the oath there for an easier landing.'
    :fit?short>0?'Earn '+short+' more silver for your launch: '+next.name+'.':'Fit your launch first: '+next.name+', '+next.silver+' silver.'
    :spare>0?'Hone your cards with '+(spare===1?'a crew drill':spare+' crew drills')+' before you go back.'
    :'Win a card from another sentry before you go back.';
  s.note+=' '+portName(id)+': '+line[0].toLowerCase()+line.slice(1);
  return {type:'landingLost',name:portName(id),line:'Your crew pulled you off. '+line};
}

function engageAt(game,m) {
  const {world:w,ship:s}=game;
  if(s.course?.track===m.id) s.course=null;
  const {rank,boss}=engagement(s,m);
  const roll=hashInts(w.seedNumber,m.at.q,m.at.r,s.trip+s.kills);
  s.quarry=m.id;
  if(s.bells) {
    s.battle=makeContact(s,m,roll);
    s.note=callSign(m)+' closes in. Four bells to answer.';
    return;
  }
  engageFleet(s,m.kind,roll,rank,boss,m.sea);
  s.note=(m.type==='boss' ? asStart(withThe(SEAS[m.sea].boss)) : legendFoe(s)??FOES[m.kind].name)+' closes in. Red lanes strike at round end.';
}

function resolveSea(game,a) {
  const {id}=a;
  const {world:w,ship:s}=game;
  const key=s.quarry;
  const b=s.battle;
  const cargo=s.cargo;
  const watch=lastWatch(w,s,id==='bells.flee'?'flee':id);
  const report=b.bells?sailBells(s,a):issue(s,id);
  if (!b.bells) s.note=report.text;
  if (!report.outcome) return;
  if (key===SURFACING.id) {
    // Neither a win nor a loss. A lantern's extra hand, the hold and the
    // log of the last defeat are all as they were.
    s.battle=s.quarry=null;
    s.note=dive(s,b,report.outcome!=='dived');
    return;
  }
  if(b.bells) spendWatch(s);
  if(report.hits) Object.assign(watch,{bells:true,cause:'salvo',hits:report.hits,hull:report.hull,
    ...(report.strike?{strike:report.strike}:{})});
  s.battle=null;
  s.quarry=null;
  if (report.outcome!=='won') {
    s.lastWatch={...watch,hp:b.hp,sank:report.outcome==='sunk'};
    const wreck=report.outcome==='sunk' && cargo>0;
    if (wreck) s.flotsam={at:{...s.at},cargo:Math.ceil(cargo/2)};
    rescue(game,report.outcome==='sunk' ? 'Your ship foundered.' : 'The pilots carried you home.',id==='dive' && s.hull>0);
    if (wreck) s.note+=' Recover '+s.flotsam.cargo+' cargo at the marked wreck.';
    return;
  }
  s.kills++;
  // (A first tide's chains and Leviathan are paid in insight too, once to a character.)
  const home=()=>{const paid=settleUp(game);return paid?' +'+paid.insight+' insight, banked.'+(paid.leviathan?' '+SCALE.name+' is yours to keep.':''):'';};
  if(seaGift(s,'floe')) s.wake=Math.max(0,s.wake-6);
  if(seaGift(s,'mint')) s.hull=Math.min(maxHull(s),s.hull+2);
  const trained=winsOn(s);
  (s.hullWins??=HULLS.map(()=>0))[s.hullId]++;
  if (key==='convoy') {
    escortVictory(s);
  } else if (key==='guardian') {
    const sea=SEAS[s.chains];
    const pay=35+s.chains*20;
    s.chains++;
    s.bank+=pay;
    s.note=asStart(withThe(sea.boss))+' fell. Chain '+s.chains+' broken. +'+pay+' silver.'+home()+' '+objective(s).replace(/[^.]$/,'$&.');
    refuelAfterBoss(game);
  } else if (key==='abyss') {
    s.finished=true;
    s.wake=0;
    s.storm=false;
    s.crossing=0;
    s.victories++;
    s.bank+=250;
    s.taken.push(key);
    s.note='The Leviathan sinks. The chains are gone. +250 silver.'+home()+' Return to Lantern Isle to choose another tide.';
  } else if (key.startsWith('legend-')) {
    const story=LEGENDS[seaMark(w,s,key).sea];
    // The fitting is already aboard when the legend returns next tide.
    const repeat=s.parts.includes(story.reward);
    if (repeat) s.bank+=100;
    else s.parts.push(story.reward);
    s.taken.push(key);
    s.note=story.end+' '+(repeat?'+100 silver.':PARTS[story.reward].name+' in the locker.');
  } else {
    const m=seaMark(w,s,key);
    const reward=prize(s,patrolHaul({sea:m?.sea ?? b.sea ?? s.chains}));
    const prizes=seaPrize(s)?.count??0;
    s.note=FOES[b.kind].name+' defeated. '+reward+'.';
    if(m?.type==='signal') s.note+=' '+answerSignal(s,m,'fight');
    else if(m) s.taken.push(key);
    if(m?.rescue) {
      s.bank+=m.rescue;
      s.note+=' Saved '+m.cutter.name+' · +'+m.rescue+' silver. The crew raise their dark lanterns in thanks.';
    }
    if (m?.type==='guard') s.note+=' '+portName(m.port)+' is open.';
    if (s.bounty===key) {
      const fee=bountyFee(m);
      s.note+=' Bounty paid · +'+fee+' silver.';
      s.bank+=fee;
      s.contracts++;
      s.bounty=null;
    }
    if (!s.finished && s.wake>=70) s.note+=' Hunters are closing.';
    if ((seaPrize(s)?.count??0)>prizes) s.note+=prizeHeld(s)?' A fitting waits for you at your first dock.':' Choose a fitting under Prizes.';
  }
  if(report.loot) s.note+=' '+report.loot;
  if(s.bells) {
    const {wins,chains,veteran}=hullTraining(s);
    // A crew the slipway has already trained hears nothing new.
    const learned=winsOn(s)>trained;
    if(learned && wins===SPECIALISE_WINS) s.note+=canTune(s)?' New ship roles at the dock.':' Secure a dock to choose a ship role.';
    if(veteran && (learned && wins===VETERAN_WINS || key==='guardian' && !s.season && s.chains===chains))
      s.note+=' Veteran crew. Switch posts for free at the dock.';
    else if(learned && wins===VETERAN_WINS && !veteran)
      s.note+=' Break chain '+chains+' to unlock veteran posts.';
  }
}

function refuelAfterBoss(game) {
  const text=game.ship.note;
  refuel(game);
  game.ship.note=text;
}

const bearingTo=to=>({q:to.q,r:to.r,...(to.skirt?{skirt:true}:{}),...(to.track?{track:to.track}:{})});

function hunted(w,s,sea,roll) {
  const foes=seaFoes(w,sea,s.chains>sea);
  return foes[roll%foes.length];
}

// Returns the hull each mile cost, for the map to show where it happened.
function sail(game,to,step=null) {
  const {world:w,ship:s}=game,hurt=[];
  s.course=bearingTo(to);
  const leg=nextLeg(w,s,step?[s.at,step]:seaPath(w,s,to));
  for (const {at,storm,wake,contact,chase,stop:p,beacon,hull,danger,flow} of leg) {
    const dx=at.q-s.at.q+(at.r-s.at.r)/2;
    s.heading=dx<0 ? -1 : 1;
    s.bow=DIRECTIONS.findIndex(d=>s.at.q+d.q===at.q && s.at.r+d.r===at.r);
    s.at={q:at.q,r:at.r};
    game.player.position={...s.at};
    game.memory.reveal(at,4);
    s.miles++;
    s.crossing++;
    s.storm=storm;
    s.wake=wake;
    s.hull=hull;
    if (danger) {
      if (!hull) {
        if(s.cargo) s.flotsam={at:{...s.at},cargo:Math.ceil(s.cargo/2)};
        const wreck=s.cargo>0;
        rescue(game,danger.name+' sank your ship.');
        if(wreck) s.note+=' Recover '+s.flotsam.cargo+' cargo at the marked wreck.';
        record(s);
        break;
      }
      hurt.push({type:'seaHurt',kind:danger.kind,damage:danger.harm,at:{...s.at}});
      s.note=danger.name+' · −'+danger.harm+' hull · '+hull+' left at mile '+s.miles+'.';
      record(s);
    }
    if (contact) { engageAt(game,contact); break; }
    if (chase) {
      const roll=hashInts(w.seedNumber,Math.floor(s.miles/14),s.trip);
      s.crossing=0;
      const sea=waterAt(w,s,at);
      engageAt(game,{id:'pursuit',type:'hunt',at,sea,kind:hunted(w,s,sea,roll)});
      break;
    }
    if (p && !unlocked(s,p.id)) {
      s.note='The passage to '+inText(p.name)+' is sealed. '+objective(s);
      break;
    }
    if (p && flagship(p.id) && !canDock(s,p.id) && progressIn(s,regionOf(p.id))<docksNeeded(regionOf(p.id))) {
      s.note='Secure '+inWords(docksNeeded(regionOf(p.id)))+' islands in this sea before its fortress will answer.';
      break;
    }
    if (p) { s.note='Moored at '+inText(p.name)+'. Go ashore to explore.'; break; }
    if(!danger) s.note=SEAS[waterAt(w,s,at)].name+' · '+(beacon?beacon+' light':w.terrainAt(at).name)+' · '+
      (flow>0?'Following current':flow<0?'Against current':s.storm?'Squall':'Fair wind')+' · '+s.miles+' nm sailed.';
  }
  if (hexEquals(s.at,to)) s.course=null;
  return hurt;
}

function finishSite(game,t) {
  const s=game.ship;
  const sea=regionOf(s.shore);
  s.sites.push(t.id);
  if (t.index===0) {
    heal(game.player,20);
    s.repairs=Math.min(4,s.repairs+1);
    s.note=t.name+' · Found a repair kit, recovered up to 20 health and charted a dive.';
    recoverGear(s,t.id);
  } else if (t.index===3) {
    if(s.routed) {
      s.routed=s.routed.filter(id=>id!==s.shore);
      if(!s.routed.length) delete s.routed;
    }
    const promised=sworn(s);
    const pay=12+sea*5+(promised?25+sea*5:0);
    s.bank+=pay;
    refuel(game);
    const key=officerAt(s.shore);
    s.note=portName(s.shore)+' secured. +'+pay+' silver and cargo banked. Your crew can repair here. +1 drill.'
      +(key && !s.recruits?.includes(key)?' '+OFFICERS[key].name+' comes aboard with an unlit lantern. See Log.':'');
    if(s.bells && !s.season && s.sites.filter(id=>id.endsWith('.3')).length===1)
      s.note+=' Improve a ship card for free at the dock.';
    if (promised) {
      s.sworn=s.sworn.filter(id=>id!==s.shore);
      s.honours??=[];
      if (!s.honours.includes(s.shore)) s.honours.push(s.shore);
      s.banner??=sea;
      s.note+=' Oath kept · '+BANNERS[sea].name+'.';
    }
  } else {
    s.note=t.name+' taken. '+prize(s,4+sea)+'.';
    heal(game.player,6+(fitted(s,'doctor') ? 8 : 0)+(s.launch>=4?5:0));
  }
}

/** Silver a sentry pays when the deck wants no more cards (systems/sites.js). Nothing for a last guard. */
export const sentryPay=s=>s.raid.endsWith('.3')?0:5+regionOf(s.shore)*2;

export function settleShore(game,outcome) {
  const s=game.ship;
  const t=game.world.chart.sites[s.shore].find(t=>t.id===s.raid);
  s.raid=null;
  game.enemies.removeTransient();
  const events=[];
  if (outcome==='won') {
    finishSite(game,t);
    // The note holds what it paid. The island's own line is told apart from
    // it, over the map, and stays on the Island page and in the Log.
    if (t.index===3) events.push({type:'islandSecured',name:portName(s.shore),line:islandLine(s)});
  }
  else if (outcome==='defeated') events.push(beatenAshore(game,t));
  else s.note='You broke contact. The sentries still hold '+t.name+'.';
  record(s);
  return events;
}

function challenge(game,t) {
  const s=game.ship;
  if (!t.foes.length) { finishSite(game,t); return []; }
  s.raid=t.id;
  s.mate??='bryn';
  s.launch??=0;
  const foes=shoreLineup(game,t).map(e=>game.enemies.add(e.type,e.home,undefined,{transient:true}));
  return startBattle(game,foes);
}

export function fleetApply(game,a) {
  const {world:w,player:p}=game;
  const {id}=a;
  if (id==='commission') game.ship=commission(w);
  const s=game.ship;
  let events=[];
  if (s.battle) resolveSea(game,a);
  else if (id==='bells.join') {
    s.bells=makeBook();
    const back=refundTraining(s);
    s.note='Four Bells enabled. Build your deck before casting off.'+
      (back?' +'+back+' silver: station training is free now.':'');
    recoverGear(s);
  }
  else if (id==='bells.outfit') {
    setDeck(s,a.detail);
    if(!s.shore) {
      s.harbour.bench=s.trip;
      if(works(s,'forge')<2) s.note+=' The bench is packed away until you reach a dock.';
    }
  }
  else if (id.startsWith('build.')) build(s,id.slice(6));
  else if (id.startsWith('pilot.')) {
    const haul=s.cargo;
    relocate(game,id.slice(6));
    refuel(game);
    s.harbour.pilot=s.trip;
    s.note='The pilots brought you in to '+inText(portName(s.shore))+'.'+(haul?' Banked '+haul+' silver.':'')+' Hull, crew and kits restored.';
  }
  else if (id==='bells.buy') buy(s,stockOrder(s,a.detail.id));
  else if (s.dive) diveAction(w,s,id);
  else if (s.below || id.startsWith('quest.')) journeyAction(game,id);
  else if (id.startsWith('claim.')) claimPrize(s,id);
  else if (id.startsWith('answer.')) {
    const [,key,choice]=id.split('.');
    const mark=seaMark(w,s,key);
    if(choice==='fight') engageAt(game,{...mark,type:'guard'});
    else s.note=mark.name+' · '+answerSignal(s,mark,choice);
  }
  else if (id.startsWith('guide.')) useGuide(s,id);
  else if (id==='defend') engageAt(game,{id:'convoy',type:'convoy',at:s.at,sea:s.convoy.sea,kind:convoyFoe(s.convoy)});
  else if (id.startsWith('escort.')) {
    relocate(game,convoyStart(+id.split('.')[1]));
    refuel(game);
    pilotCommand(s,id);
  } else if (id==='abandon' || /^(prow|carve)\./.test(id)) pilotCommand(s,id);
  else if (id==='sail') events=sail(game,a.to);
  else if (id==='sailStep') events=sail(game,a.destination??a.to,a.to);
  else if (id==='course') s.course=a.to && bearingTo(a.to);
  else if (id==='rig') {
    s.quiet=!s.quiet;
    s.note=s.quiet?'Running quiet. Slower passages lower Wake, skirt patrols and favour fair weather.':'Full sail. Direct course, full speed.';
  }
  else if (id==='cast') {
    const safe=secure(s);
    p.position={...s.at};
    s.shore=null;
    s.bow=0;
    s.heading=1;
    s.trip++;
    s.crossing=0;
    s.note=onCoast(s) && !s.miles?'Tap the compass to plot for Gull Rock, or choose open water.':'Tap nearby water once. Tap farther water or land twice.';
    if (surfaces(s,safe)) {
      engageAt(game,{id:SURFACING.id,type:SURFACING.id,at:s.at,sea:waterAt(w,s),kind:'leviathan'});
      s.note='The Leviathan comes up off the berth. It stays for '+inWords(holdOf(s))+' turns and cannot sink you.';
    }
  } else if (id==='land') {
    const place=shipHere(w,s);
    relocate(game,place.id);
    if (cleared(s,place.id)) refuel(game);
    else s.note=islandLine(s);
  } else if (id==='rest') refuel(game);
  else if (id==='tow') rescue(game,'The pilots answered.');
  else if (id==='recover') {
    const haul=Math.min(capacity(s)-s.cargo,s.flotsam.cargo);
    s.flotsam.cargo-=haul;
    if (!s.flotsam.cargo) s.flotsam=null;
    s.wake=Math.min(99,s.wake+15);
    s.note='Crates fished out of the sea. '+prize(s,haul)+'. The splash carries far.';
  }
  else if (id==='kit') {
    s.repairs--;
    s.damage.fill(false);
    s.hull=Math.min(maxHull(s),s.hull+10);
    s.note='A field repair clears all faults and patches up to 10 hull.';
  } else if (id==='deed') {
    doDeed(game);
  } else if (id==='boss') {
    engageAt(game,{id:'guardian',type:'boss',at:s.at,sea:s.chains,kind:SEAS[s.chains].guardian});
  } else if (id==='season') {
    recoverGear(s);
    const carry={
      recruits:Object.keys(OFFICERS).filter(k=>recruited(s,k)),
      priorPorts:(s.priorPorts??0)+s.sites.filter(k=>k.endsWith('.3')).length,
      ...harbourCarry(s),
      mate:s.mate??'bryn', trained:s.trained??0, launch:s.launch??0,
      ...(s.party?{party:s.party}:{}),
      bell:s.bell??0, etched:s.etched??[], pearls:s.pearls??0,
      banner:s.banner??null, honours:s.honours??[],
      refits:s.refits??HULLS.map(()=>0), hullWins:s.hullWins??HULLS.map(()=>0),
      berths:s.berths??HULLS.map(()=>null),
      ...(s.stations?{stations:s.stations}:{}),
      ...(s.bells?{bells:s.bells}:{}),
      delivered:s.delivered,carvings:s.carvings,prow:s.prow,convoy:null,
    };
    for (const k of ['fleet','hullId','slots','parts','ranks','bank','miles','kills','contracts','victories','losses']) carry[k]=s[k];
    const stations=!s.bells;
    Object.assign(s,commission(w),carry,{season:s.season+1});
    // A new ship starts with cards. A captain on the older station rules
    // keeps them until choosing the switch at a dock.
    if(stations) delete s.bells;
    delete s.playtime;
    delete s.signals;
    delete s.isles;
    delete s.deeds;
    delete s.routed;
    delete s.surfaced;
    s.hull=maxHull(s);
    s.note='Tide '+(s.season+1)+'. The fleet returns to a stronger sea.';
  } else if (id.startsWith('passage.')) {
    relocate(game,id.split('.')[1]);
    refuel(game);
  } else if (id.startsWith('bounty.')) {
    s.bounty=id.slice(7);
    s.note='Contract taken. Hunt the marked quarry for silver.';
  } else if (id==='swear') {
    (s.sworn??=[]).push(s.shore);
    s.sites.push(s.shore+'.0');
    s.note='Oath sworn. '+oathAt(s.shore).text+'. A new dive is marked.';
    recoverGear(s,s.shore+'.0');
  } else if (id==='withdraw') {
    s.sworn=s.sworn.filter(k=>k!==s.shore);
    s.note='Oath released. The island’s defences return to normal.';
  } else if (id.startsWith('site.')) {
    events=challenge(game,w.chart.sites[s.shore][Number(id.slice(5))]);
  } else if (id.startsWith('mark.')) {
    const m=seaMark(w,s,id.slice(5));
    if (m.type==='dive') {
      s.dive={id:m.id,path:[],pumped:false};
      s.note='Lowered the bell. Reserve one air per row to return to the surface.';
    } else if (m.type==='wreck' || m.type==='spring') {
      s.taken.push(m.id);
      if (m.type==='wreck') {
        s.wake=Math.min(99,s.wake+15);
        s.note='Shattered timbers. '+prize(s,wreckHaul(m))+'. The sea stirs.';
        recoverGear(s,m.id);
      } else {
        const {hull,wake}=shelter(s);
        s.hull+=hull;
        s.wake-=wake;
        s.note='Fresh water and a quiet anchorage. Recover up to 12 hull.';
      }
    } else engageAt(game,m);
  } else if (id==='launch' || /^(mate|ashore|hone|cut|party)\./.test(id)) crewCommand(game,id);
  else if (id!=='commission') {
    const hull=s.hull;
    refit(s,id);
    // Only a dock mends the ship. Losing Oak ribs at sea can lower her hull.
    if(!s.shore) s.hull=Math.min(hull,maxHull(s));
  }
  if (!s.battle && !s.raid && !s.dive && !s.below && !['sail','sailStep','course'].includes(id)) record(s);
  return {events};
}
