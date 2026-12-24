/** Play a campaign through the same commands as the browser. No direct
 * ship, deck, health or map edits. Run `npm run sim:fleet -- everwake all`
 * to include every outpost, patrol, wreck and spring. Add --overworld
 * to sail the continuous routes used by the map, one mile at a time.
 * --skirt picks the forecast bypass where one is available.
 * --ocean sails from the first guardian to the Widow’s Knot playtest.
 * --islands sails to The Broken Span. --quests follows all six regional stories,
 * choosing the other outcomes when combined with --next-tide.
 * --tune=1 or --tune=2 upgrades that hull card after securing a dock.
 * --roles=1,2,3 picks a role in each tier. --veteran uses second posts.
 * --strategy=refit|switch|save compares a favourite with a fleet.
 * --lost-gear follows the paired chart and wreck in each sea.
 * Starts with the lean deck the preview gives. --starter keeps the
 * sanctuary's own. --deeds does each island's deed instead of a sentry.
 * --signals visits three lights per sea in the Four Bells campaign.
 * --stations trains and uses the crew. --harpoons also bans powder,
 * including gun upgrades and muffled shots. --fleet=1,3,6 picks one
 * hull ID in each tier. --salvage attempts to lift
 * and fit a deep strongbox reward from each sea. --rush skips seeking
 * legends and pearls after a late defeat. --samples writes importable
 * saves at key stops, including the opening hand of each captain fight.
 * --harbour spends what is left after each chain on Lantern Isle, and
 * prints every repair with the purse before and after it. --harbour=first
 * buys the repairs ahead of the ship's own upgrades. */
import { equipCrew, playCrew } from './crewOrders.mjs';
import { WALKS } from './vaultRoutes.mjs';
import { QUESTS, earned, questAt, progressAt } from '../../src/data/islandQuests.js';
import { islandTask } from '../../src/systems/islandJourneys.js';
import { sentriesToGo } from '../../src/systems/firstChain.js';
import { deedTask } from '../../src/systems/deeds.js';
import { createTurnSystem } from '../../src/core/game.js';
import { serializeGame, restoreGame } from '../../src/systems/persistence.js';
import { REGIONS, docksNeeded } from '../../src/data/archipelago.js';
import { LOST_GEAR } from '../../src/bells/salvage.js';
import { fittedDeck } from '../../src/bells/armoury.js';
import { hullOf, PARTS } from '../../src/data/shipyard.js';
import { TIERS, tierOf, tierHulls } from '../../src/data/hulls.js';
import { watchOf } from '../../src/data/stations.js';
import { landPath, mooring, port, cleared } from '../../src/world/seaChart.js';
import { hexDistance, hexEquals } from '../../src/world/hex.js';
import { siteOrders, fleetOrders, moored, shipHere } from '../../src/systems/fleet.js';
import { changeCourse, plan, plotIntercept } from '../../src/ui/sailing.js';
import { maxHull } from '../../src/systems/naval.js';
import { battleChoice, sceneChoice } from './policy.mjs';
import { readyRepair } from '../../src/systems/harbour.js';
import { drills } from '../../src/data/company.js';
import { LEGENDS, legendId, hasClue } from '../../src/data/legends.js';
import { bellStatus } from '../../src/systems/diving.js';
import { watch, unnecessaryRepair, liftOrder } from './fleetPilot.mjs';
import { seaPrize } from '../../src/systems/seaPrizes.js';
import { destination, convoyStart } from '../../src/data/convoys.js';
import { mkdirSync, writeFileSync } from 'node:fs';
import { exportText } from '../../src/systems/saveSlot.js';

const seed=process.argv[2]??'everwake';
const full=process.argv.includes('all');
const salvage=process.argv.includes('--salvage');
const overworld=process.argv.includes('--overworld');
const signals=process.argv.includes('--signals');
const harpoons=process.argv.includes('--harpoons');
const ocean=process.argv.includes('--ocean');
const islands=process.argv.includes('--islands');
const quests=process.argv.includes('--quests');
const { startAtHarbour, startWithDeck }=await import(ocean?'../previewReach.js?oldCoast':'../previewReach.js');
const shipyard=ocean || process.argv.includes('--shipyard');
const choices=process.argv.find(arg=>arg.startsWith('--fleet='))?.slice(8).split(',').map(Number)
  ?? (shipyard || islands?[0,2,4]:harpoons?[0,2,6]:[1,3,6]);
if(choices.length!==TIERS.length || TIERS.some((t,i)=>!tierHulls(t.tier).some(h=>h.id===choices[i]))) {
  throw Error('Choose one ship per tier, for example --fleet=0,2,4');
}
const lostGear=process.argv.includes('--lost-gear');
const veteran=process.argv.includes('--veteran');
const roles=process.argv.find(arg=>arg.startsWith('--roles='))?.slice(8).split(',').map(Number);
if(roles && (roles.length!==3 || roles.some(n=>![1,2,3].includes(n)))) throw Error('Choose three roles, e.g. --roles=1,2,3');
const strategy=process.argv.find(arg=>arg.startsWith('--strategy='))?.slice(11);
if(strategy && !['refit','switch','save'].includes(strategy)) throw Error('Use --strategy=refit, switch or save');
const tuning=Number(process.argv.find(arg=>arg.startsWith('--tune='))?.slice(7)??(roles || shipyard?2:0));
if(![0,1,2].includes(tuning)) throw Error('Choose --tune=1 or --tune=2');
if(roles && !tuning) throw Error('Ship roles require a tuned card.');
const party=process.argv.find(arg=>arg.startsWith('--party='))?.slice(8)??'shields';
const stations=harpoons || process.argv.includes('--stations');
const deeds=process.argv.includes('--deeds');
const game=(process.argv.includes('--starter')?startAtHarbour:startWithDeck)(seed);
const w=game.world;
const turns=createTurnSystem();
const stats={sails:0,watches:0,orders:0,calls:0,cards:0,rounds:0,fights:0,choices:0,steps:0,escapes:0,dives:0,descents:0,lifts:0,sunkenUses:{}};
const skirt=process.argv.includes('--skirt');
const water=stats.water={bypasses:0,hits:0,lost:0,withFlow:0,against:0};
const act=a=>{
  const ship=game.ship;
  const bank=ship?.bank;
  const before=a.id==='bells.outfit' && fittedDeck(ship);
  const r=turns.perform(game,a);
  if (!r.ok) throw Error(JSON.stringify([a,r.reason,r.error,game.ship.note]));
  if((roles || strategy) && ship?.bells && a.type==='fleet' &&
     (a.id==='refit' || a.id.startsWith('hull.') || a.id==='bells.outfit' && before.post!==a.detail.post)) {
    (stats.yard??=[]).push({port:ship.shore,chains:ship.chains,wins:ship.kills,hull:ship.hullId,
      choice:a.id==='bells.outfit'?a.detail.role+' / '+a.detail.post:a.id,paid:bank-ship.bank,left:ship.bank});
  }
};
const command=(id,to)=>act({type:'fleet',id,to});
command('commission');
if(signals || roles || strategy || lostGear || shipyard || islands || quests || process.argv.includes('--bells')) command('bells.join');
const s=game.ship;
const can=id=>fleetOrders(game).some(o=>o.id===id && !o.disabled);
function checkpoint() {
  const data=serializeGame(game);
  const r=restoreGame(data,{makeWorld:()=>w,inactiveZone:game.inactiveZone});
  if (!r.ok) throw Error('Save failed at '+s.shore+' '+r.error);
}
function sample(name) {
  if (!process.argv.includes('--samples') || s.season>0) return;
  const folder=s.bells?'shots/bells':'shots/crew';
  mkdirSync(folder,{recursive:true});
  writeFileSync(folder+'/'+name+'.json',exportText(game));
}
function yard(recovering=false) {
  let reserve=0;
  // Ask the normal order validator for the choices we could afford if
  // the next ship's price were already set aside. Never edit the purse.
  function affordable(id) {
    if(!reserve) return can(id);
    const ship={...s,bank:Math.max(0,s.bank-reserve)};
    return fleetOrders({...game,ship}).some(o=>o.id===id && !o.disabled);
  }
  const tryOrder=id=>{if(affordable(id)) command(id);};
  if (!process.argv.includes('untrained')) {
    if (!process.argv.includes('--no-launch')) {
      while(can('launch')) command('launch');
      tryOrder('party.'+party);
    }
    for (const key of ['slash','brace','lunge','guard','flurry','cinder','feint','overhead','warCry','momentum']) {
      if (!drills(s)) break;
      tryOrder('hone.'+key);
    }
  }
  // Buy one preferred command per tier. Save for the next commission
  // instead of spending the purse on every alternative at this dock.
  const tier=TIERS.findLast(t=>t.chains<=s.chains);
  const starter=process.argv.includes('skiff') || strategy==='refit';
  if(strategy==='refit' && !s.miles) tryOrder('hull.'+choices[0]);
  if (!starter && tierOf(s.hullId).tier<=tier.tier) tryOrder('hull.'+choices[tier.tier-1]);
  if (!starter && tierOf(s.hullId).tier<tier.tier) return;
  // The preview keeps earnings for the captain. The saving policy holds
  // back discretionary naval purchases until it can afford the next tier.
  const tierIndex=tierOf(s.hullId).tier-1;
  reserve=shipyard?s.bank:strategy==='save'?TIERS[tierIndex+1]?.price??0:0;
  const policy={branch:roles?.[tierIndex],veteran,lostGear,reserve};
  if(shipyard) {
    equipCrew(s,act,harpoons,tuning,policy);
    return;
  }
  if (starter || s.bank>280 || s.chains<=1 && !s.refits[s.hullId] && s.bank>50) tryOrder('refit');
  if (s.bank>100 && full && s.chains<6) tryOrder('bell');
  if (salvage && full) {
    while((s.bell??0)<Math.min(4,s.chains) && affordable('bell')) command('bell');
  }
  if (s.pearls>=8 && s.bank>40) {
    const priority=harpoons?['mirror','sun','hook','ink','mist','double']:s.slots;
    for(const id of priority) if(s.slots.includes(id)) tryOrder('etch.'+id);
  }
  const desired=(harpoons?
    ['mist','lens',s.parts.includes('hook')?'hook':'flare','graft','sun','ink','mirror','double','star','barb','patch']:
    s.chains===6 ?
    ['mist','ink','sun','lens',s.parts.includes('hook')?'hook':'flare','graft','siphon','star','coral','barb'] :
    ['mist','hook','lens','ink','graft','patch','star','barb','salt','coral','net'])
    .filter(id=>s.parts.includes(id) || (!PARTS[id].legend && !PARTS[id].sunken && PARTS[id].sea<=s.chains));
  // After a failed escort take a carpenter to keep damaged stations
  // clear of the vines. Prioritise a second way to cancel heavy fire.
  if (recovering) {
    const recovery=['saw','mirror','coral'].filter(id=>s.parts.includes(id) || !PARTS[id].legend && PARTS[id].sea<=s.chains);
    for (const id of recovery) if (desired.includes(id)) desired.splice(desired.indexOf(id),1);
    desired.splice(1,0,...recovery);
  }
  if (salvage) {
    const gear=['knell','bloodcoral','maul','needle','leadline','ballast']
      .filter(id=>s.parts.includes(id) && (!harpoons || !['knell','maul'].includes(id)));
    desired.splice(1,0,...gear.slice(0,3));
  }
  for (const id of desired.slice(0,hullOf(s).slots)) {
    if (!s.parts.includes(id)) tryOrder('part.'+id);
    if (!s.parts.includes(id) || s.slots.includes(id)) continue;
    if (s.slots.length>=hullOf(s).slots) {
      const old=s.slots.find(k=>!desired.slice(0,hullOf(s).slots).includes(k));
      if (old) command('part.'+old);
    }
    tryOrder('part.'+id);
  }
  if (stations && s.chains>=1) {
    const [helm,guns,bow]=watchOf(s);
    if (!helm) tryOrder('train.wheel');
    if (!bow) tryOrder('train.lines');
    if (!guns && !harpoons) tryOrder('train.felt');
    if (s.chains>=4 && s.bank>225) tryOrder('train.lance');
    if (s.chains>=4 && s.bank>200) tryOrder('train.surf');
    if (s.chains>=5 && s.bank>300 && !harpoons) tryOrder('train.grape');
  }
  if(s.bells) equipCrew(s,act,harpoons,tuning,policy);
  for(const key of ['point','struts','hold','guns','felt','silks','keel','pump']) {
    if (harpoons && (key==='guns' || key==='felt')) continue;
    if (s.chains===6 && s.bank<160 && !s.parts.includes('sun')) break;
    const cap=(key==='point' || key==='struts' ? 2 : 0)+s.chains;
    if (s.ranks[key]<cap && (s.bank>=60 || key==='point' || key==='struts')) tryOrder('raise.'+key);
  }
}
function battle() {
  let i=0;
  while (s.battle) {
    if (++i>45) throw Error('Stalled against '+s.quarry);
    if(s.battle.bells) {
      playCrew(s,act,stats,checkpoint,harpoons);
      continue;
    }
    stats.watches++;
    const planned=watch(s,harpoons?'quiet':'mixed');
    if (process.argv.includes('sea-trace') && s.battle.boss) {
      console.log(s.quarry,s.battle.kind,s.battle.rank,i,s.battle.hp,'vs',s.hull,s.wake,
        s.slots.join(','),s.mate,planned.join(' '));
    }
    if (process.argv.includes('boss-trace') && s.quarry==='abyss') {
      console.log('Watch',i,'foe',s.battle.hp,'hull',s.hull,'wake',s.wake,
        'crew',s.battle.crew,s.battle.intent,planned.join(' '));
    }
    for(const id of planned) {
      if (unnecessaryRepair(s,id)) continue;
      if (id.startsWith('station.')) stats.calls++;
      if (salvage && PARTS[id]?.sunken) stats.sunkenUses[id]=(stats.sunkenUses[id]??0)+1;
      if (harpoons && ['guns','chain','mortar','relic','echo','station.grape','maul','knell'].includes(id)) throw Error('Powder used');
      stats.orders++;
      command(id);
      if (!s.battle) break;
    }
  }
  if (!process.argv.includes('no-prizes')) {
    const prize=seaPrize(s);
    if (!prize) return;
    const card=['patch','salt','lens','ink','star','siphon'].find(id=>prize.cards.some(p=>p.id===id))??prize.cards[0]?.id;
    command('claim.'+prize.key+'.'+(card?card+'.store':'silver'));
  }
}
function sail(to) {
  if (s.shore) command('cast');
  // The Leviathan comes up on one of these.
  if (s.battle) battle();
  if (process.argv.includes('quiet') && !s.quiet) command('rig');
  for(let i=0;!hexEquals(s.at,to);i++) {
    if (i>60) throw Error('Cannot reach '+JSON.stringify(to));
    if (s.hull<maxHull(s)-6 && can('kit')) command('kit');
    stats.sails++;
    if (overworld) {
      let preview=plan(game,to);
      if (!preview) throw Error('No water course to '+JSON.stringify(to));
      if (skirt && preview.water.other?.label==='Bypass') {
        preview=changeCourse(game,preview);
        water.bypasses++;
      }
      const hull=s.hull;
      water.hits+=preview.water.hazards.length;
      water.lost+=Math.min(hull,preview.water.harm);
      water.withFlow+=preview.water.withFlow;
      water.against+=preview.water.against;
      for (const at of preview.path) {
        act({type:'fleet',id:'sailStep',to:at,destination:preview.destination});
        if (s.shore || s.battle || shipHere(w,s)) break;
      }
      if (!!s.shore!==!!preview.foundered || !s.shore && s.hull!==hull-preview.water.harm)
        throw Error('The water cost did not match the course preview');
      if (preview.intercept && (!s.battle || !hexEquals(s.at,preview.intercept))) {
        throw Error('The intercept did not match the course preview');
      }
      if (s.battle && !preview.intercept) throw Error('An unannounced interception occurred');
    } else command('sail',to);
    if (s.battle) battle();
    if (s.shore) return false;
  }
  return true;
}
function walk(at) {
  const path=landPath(game,at);
  if (!path) throw Error('No path '+s.shore+' '+JSON.stringify(at));
  for(const to of path.slice(1)) {act({type:'move',to});stats.steps++;}
}

function oceanStart() {
  const eye=w.chart.lanes.centres.find(e=>e.sea===0 && e.spin===1).at;
  const off=(q,r)=>({q:eye.q+q,r:eye.r+r});
  if(!sail(off(-5,0))) throw Error('The skiff did not reach the playtest crossing.');
  const p=plan(game,mooring(w,'bell')),hunt=plotIntercept(game,'roam-0');
  if(p?.water.hazards[0]?.kind!=='pool' || !p.water.hazards.some(h=>h.kind==='wash') ||
     p.water.other?.label!=='Bypass' || !hunt?.roaming?.rescue || hunt.water.harm)
    throw Error('The playtest needs a bypass and a reachable rescue.');
  command('course',p.destination);
  checkpoint();
  sample('ocean');
}
function arrive(id) {
  if (s.shore===id) return;
  if (s.shore && !moored(game)) walk(port(w,s.shore).landing.land);
  if (can('passage.'+id)) command('passage.'+id);
  else {
    if (!sail(mooring(w,id))) return;
    command('land');
  }
}
function raid(index) {
  const t=siteOrders(game)[index];
  if (t.done) return;
  if (!t.nearby) walk(t.at);
  command('site.'+index);
  if (process.argv.includes('trace') && game.battle) {
    console.log(t.id,'hp',game.player.health,game.battle.enemies().map(e=>e.type+' '+e.health+' / '+e.attack).join(', '),'hand',game.battle.hand().length,'launch',s.launch,s.party??'shields','drills',drills(s));
  }
  if (game.battle) {
    if (!stats.fights) sample('first-landing');
    if (index===3 && s.shore===REGIONS[s.chains]?.at(-1)) sample('captain-'+(s.chains+1));
    stats.fights++;
  }
  for(let i=0;game.battle;i++) {
    if (i>245) throw Error('Stuck in battle '+t.id);
    const action=battleChoice(game,{spend:'free'});
    if(action.kind==='flee') stats.escapes++;
    if(action.kind==='endTurn') stats.rounds++;
    stats.cards++;
    act(action);
  }
  for(let i=0;game.scene;i++) {
    if (i>6) throw Error('Stuck in scene '+t.id);
    stats.choices++;
    act(sceneChoice(game,{picks:'rarest'}));
  }
  if(process.argv.includes('trace') && !s.sites.includes(t.id)) console.log(t.id,s.note,JSON.stringify(game.player.deck).slice(0,260));
}
function swear() {
  const t=siteOrders(game)[0];
  if (!t.nearby) walk(t.at);
  if (can('swear')) command('swear');
}
function helpIsland(id) {
  const q=questAt(id);
  if(!quests || !q) return;
  const record=progressAt(s,q);
  const here=w.chart.inland[id];
  if(here.ruin) {
    if(!record.choice) {
      walk(here.at);
      command(s.season%2?'quest.land':'quest.sea');
    }
    for(let t=islandTask(game);t.stop;t=islandTask(game)) {
      walk(t.at);
      if(!can('quest.step')) raid(t.site.index);
      if(s.shore!==id) return;
      command('quest.step');
      checkpoint();
    }
  } else if(!record.haul) {
    walk(here.at);
    command('quest.enter');
    for(const i of WALKS[id].both) {
      command('below.'+i);
      if(s.below?.length===3) { checkpoint();sample('below-'+id); }
    }
    if(progressAt(s,q).haul!==7) throw Error('Missed a cache in '+q.dungeon);
    stats.vaults=(stats.vaults??0)+1;
    checkpoint();
  }
}
function secure(id) {
  const before=s.losses;
  for(let attempt=0;!cleared(s,id);attempt++) {
    if(attempt>=5) throw Error('Could not secure '+id+' with '+s.sites.filter(k=>k.startsWith(id+'.'))+' at '+game.player.health+' health');
    // Don't retry an unchanged losing hand forever. A player can earn
    // drills, reinforce the launch, or change party at a safe dock.
    if(attempt && !process.argv.includes('untrained') && !process.argv.includes('--no-launch')) {
      if(!s.shore) command('tow');
      if(s.launch<=s.chains && s.launch<6 && !can('launch')) reinforce(2);
      yard();
      if(attempt>=2) {
        const swap=['shields','lamps','hooks'].filter(k=>k!==party)[(attempt-2)%2];
        if(can('party.'+swap)) command('party.'+swap);
      }
    }
    arrive(id);
    if (s.shore!==id) continue;
    if (process.argv.includes('oaths') && !attempt) swear();
    else if (signals && can('guide.'+id+'.1')) {
      command('guide.'+id+'.1');
      stats.guides=(stats.guides??0)+1;
      checkpoint();
    }
    if (attempt>=2 && can('withdraw')) command('withdraw');
    helpIsland(id);
    for(const i of [1,2,0,3]) {
      if (s.shore!==id) break;
      if (i===0 && !full && game.player.health===game.player.maxHealth) continue;
      if (i===3 && siteOrders(game)[3].needs) break;
      // The direct route leaves a sentry it doesn't have to fight.
      if (!full && (i===1 || i===2) && !sentriesToGo(s)) continue;
      if (deeds && i===1 && deedTask(game)) {
        walk(siteOrders(game)[1].at);
        if (can('deed')) { command('deed');stats.deeds=(stats.deeds??0)+1;continue; }
      }
      raid(i);
    }
    if (s.shore===id && !cleared(s,id)) command('tow');
  }
  if (!moored(game)) walk(port(w,id).landing.land);
  checkpoint();
  if(s.sites.filter(key=>key.endsWith('.3')).length===1) sample('first-dock');
  yard();
  console.log(id,'·',s.kills,'sea',stats.fights,'shore',s.bank,'silver',hullOf(s).name,s.losses-before,'rescues');
}
function escort(sea) {
  for (let attempts=0;s.delivered[sea]<3;attempts++) {
    if (attempts>=8) throw Error('Convoy losses in sea '+sea+' · '+s.note);
    arrive(convoyStart(sea));
    if (!s.shore) continue;
    yard(attempts>s.delivered[sea]);
    if (can('mate.edda')) command('mate.edda');
    command('escort.'+sea);
    while (s.convoy) {
      const dest=destination(s.convoy);
      if (!sail(mooring(w,dest))) break;
      command('defend');
      checkpoint();
      if (!sea && !s.convoy.stage && !s.convoy.rank) sample('escort');
      battle();
      if (s.shore) break;
      command('land');
      if (can('refit')) command('refit');
    }
    while (can('carve.'+sea)) command('carve.'+sea);
    if (can('prow.'+sea)) command('prow.'+sea);
    checkpoint();
  }
  if (can('mate.bryn')) command('mate.bryn');
}
function patrol(sea,id,divesOnly=false) {
  for (const m of w.chart.marks.filter(m=>m.sea===sea && m.port===id && m.type!=='guard')) {
    if(divesOnly && m.type!=='dive') continue;
    if (s.taken.includes(m.id)) continue;
    if (m.type==='hunt' && can('bounty.'+m.id)) command('bounty.'+m.id);
    if (sail(m.at) && !s.taken.includes(m.id)) {
      command('mark.'+m.id);
      if (s.dive) {
        stats.dives++;
        while(s.dive) {
          const bell=bellStatus(w,s);
          const {paths,air,level}=bell;
          const lift=salvage && liftOrder(s,bell);
          if (lift) {
            command(lift);
            if (lift==='dive.lift') {stats.lifts++;checkpoint();}
            else if (lift!=='dive.pump') {
              if (level===1 && stats.dives===1) {checkpoint();sample('diving');}
              stats.descents++;
            }
            continue;
          }
          const safe=paths.filter(p=>air-p.cost>level);
          const value=p=>(p.pearls??0)*2+(p.silver??0)*.22-p.cost;
          safe.sort((a,b)=>value(b)-value(a));
          if (safe.length) {
            command('dive.'+safe[0].lane);
            if (level===1 && stats.dives===1) {checkpoint();sample('diving');}
            stats.descents++;
          } else if (paths.length && can('dive.pump')) command('dive.pump');
          else command('dive.rise');
        }
      }
      battle();
    }
    arrive(id);
    if (s.shore===id) yard();
  }
}

// A captain taking the direct route may need to return to the bounties
// left on the chart. Pay for refits with those contracts after a defeat.
function reinforce(count) {
  if (s.shore && can('refit')) command('refit');
  for(let n=0;n<count;n++) {
    const hunt=w.chart.marks.filter(m=>m.type==='hunt' && !s.taken.includes(m.id) && m.sea<s.chains);
    hunt.sort((a,b)=>b.sea-a.sea || hexDistance(s.at,a.at)-hexDistance(s.at,b.at));
    const mark=hunt[0];
    if (!mark) break;
    if (can('bounty.'+mark.id)) command('bounty.'+mark.id);
    if (sail(mark.at)) {
      if (can('mark.'+mark.id)) {
        command('mark.'+mark.id);
        battle();
      }
      arrive('harbour');
    }
    if (can('refit')) command('refit');
    yard();
  }
}

// A direct route leaves clues behind, sometimes on an unsecured island.
// Follow the same leads in the log as a player when returning for gear.
function legend(i,home) {
  const tale=LEGENDS[i];
  for(const [id] of tale.steps) {
    for(let attempt=0;!hasClue(s,id);attempt++) {
      if (attempt>3) throw Error('Missing clue '+id);
      if (id.includes('.')) {
        const [island,site]=id.split('.');
        if(!cleared(s,island)) secure(island);
        arrive(island);
        if(s.shore!==island) continue;
        raid(Number(site));
        if (!moored(game)) walk(port(w,island).landing.land);
      } else {
        const m=w.chart.marks.find(m=>m.id===id);
        if(m.type==='hunt' && can('bounty.'+id)) command('bounty.'+id);
        if (!sail(m.at)) continue;
        if (can('mark.'+id)) {
          command('mark.'+id);
          battle();
        }
        arrive(home);
      }
    }
  }
  const target=w.chart.marks.find(m=>m.id===legendId(i));
  for(let attempt=0;!s.taken.includes(target.id);attempt++) {
    if (attempt>3) throw Error('Lost the trail of '+tale.title);
    if (!sail(target.at)) continue;
    if (!attempt) sample('legend-'+(i+1));
    command('mark.'+target.id);
    battle();
  }
  arrive(home);
  if (!s.parts.includes(tale.reward)) throw Error('Missing relic');
}

function regroup(attempt) {
  if (full || process.argv.includes('--rush')) return;
  if (attempt===2 && !s.delivered[0] && !process.argv.includes('skip-escorts')) {
    // Kingfisher turns a direct harpoon into guard against a chain.
    for(const id of REGIONS[0]) if(!cleared(s,id)) secure(id);
    escort(0);
  }
  const rewards=[0,4,2].filter(i=>i<=s.chains && !s.parts.includes(LEGENDS[i].reward));
  for(const index of rewards.slice(0,attempt===1?2:1)) legend(index,'harbour');
  // Return for charts skipped at full health. Pearl inlays let the
  // recovered fittings answer two phases of the Leviathan.
  const charts=w.chart.marks.filter(m=>m.type==='dive' && !s.taken.includes(m.id) && cleared(s,m.port));
  for(const m of charts.slice(0,3)) {
    arrive(m.port);
    if(s.shore!==m.port) continue;
    raid(0);
    if (!moored(game)) walk(port(w,m.port).landing.land);
    patrol(m.sea,m.port,true);
  }
  yard();
  console.log('Regrouped with',s.slots.join(','),'· Pearl inlays',s.etched?.length??0);
}

// Sail to each light on its own course. Alternate the choices across
// seas, leaving an oath run free to challenge every island defender.
function answerLight(sea,model) {
  const light=w.chart.marks.find(m=>m.type==='signal' && m.sea===sea && m.model===model);
  const key='answer.'+light.id+'.';
  const loud=(sea+s.season)%2===0;
  for(let attempt=0;!s.signals?.[light.id];attempt++) {
    if(attempt>4) throw Error('Cannot reach '+light.id);
    if(!sail(light.at)) continue;
    const choice=model==='skiff'?(loud && !process.argv.includes('oaths')?'guide':'watch'):
      model==='stores'?(loud?'haul':'hush'):(loud && !attempt?'fight':'slip');
    const fallback=fleetOrders(game).find(o=>o.id.startsWith(key) && !o.disabled);
    checkpoint();
    if(!sea) sample('light-'+model);
    command(can(key+choice)?key+choice:fallback.id);
    if(s.battle) {
      checkpoint();
      if(!sea) sample('light-duel');
      battle();
    }
  }
  stats.signals=(stats.signals??0)+1;
  checkpoint();
}

function recoverLostGear(sea) {
  const item=LOST_GEAR[sea];
  const island=item.chart.split('.')[0];
  const wreck=w.chart.marks.find(m=>m.id===item.wreck);
  for(let attempt=0;!s.bells.mods.includes(item.id);attempt++) {
    if(attempt>=4) throw Error('Could not recover '+item.name);
    if(!s.sites.includes(item.chart)) {
      arrive(island);
      if(s.shore!==island) continue;
      raid(0);
      if(!moored(game)) walk(port(w,island).landing.land);
    }
    if(!s.taken.includes(item.wreck) && sail(wreck.at) && can('mark.'+item.wreck)) command('mark.'+item.wreck);
  }
  checkpoint();
}

const mending=process.argv.find(arg=>arg.startsWith('--harbour'));
// Take the free passage home, mend what the purse allows, cheapest first, and
// come back to the same dock. The ship and crew have already had their pick.
function mend(keep=60) {
  if(!mending || !s.shore || s.convoy) return;
  const affordable=()=>{const n=readyRepair(s);return n && s.bank-n.price.silver>=keep?n:null;};
  if(!affordable()) return;
  const from=s.shore;
  if(!moored(game)) walk(port(w,from).landing.land);
  if(from!=='harbour') {
    if(s.cargo) command('rest');
    command('passage.harbour');
  }
  for(let n=affordable();n;n=affordable()) {
    const before={bank:s.bank,pearls:s.pearls??0,drills:drills(s)};
    command(n.order);
    (stats.harbour??=[]).push({step:n.verb,tide:s.season+1,chains:s.chains,wins:s.kills,cost:n.cost,...before,left:s.bank});
    console.log('Harbour ·',n.verb,n.cost,'·',before.bank,'→',s.bank);
  }
  checkpoint();
  if(from!=='harbour') command('passage.'+from);
}

function campaign() {
  yard();
  if(islands) {
    secure('gulls');
    if(!sail(mooring(w,'tide')) || !can('land')) throw Error('Could not reach Lowtide.');
    checkpoint();
    sample('span');
    process.send?.(serializeGame(game));
    return;
  }
  for(const [i,row] of REGIONS.entries()) {
    const left=row.slice(0,-1);
    if(signals) answerLight(i,'skiff');
    for(let n=0;n<(full?6:docksNeeded(i));n++) {
      const distance=id=>hexDistance(s.at,mooring(w,id));
      const priority=id=>quests && !full?(id==='gulls'?2:Number(!!questAt(id))):0;
      left.sort((a,b)=>priority(b)-priority(a) || distance(a)-distance(b));
      const id=left.shift();
      secure(id);
      if(full) patrol(i,id);
      if(signals && n<2) answerLight(i,n?'gate':'stores');
    }
    const last=row.at(-1);
    if(quests) {
      const q=QUESTS[i],gift=earned(s,q);
      if(!gift) throw Error('Unfinished quest '+q.title);
      (stats.favours??=[]).push(q[gift].favour);
    }
    if(lostGear || shipyard) recoverLostGear(i);
    secure(last);
    if (i===1 || i===4) sample('dock-'+(i+1));
    if(full) patrol(i,last);
    if(full) legend(i,last);
    for(let attempt=0;s.chains===i;attempt++) {
      if (attempt>3) throw Error('Could not defeat guardian '+i);
      if (attempt) {
        if (i>=4) regroup(attempt);
        reinforce(4);
      }
      arrive(last);
      if (can('mate.edda')) command('mate.edda');
      command('boss');
      checkpoint();
      if (!attempt) sample('guardian-'+(i+1));
      battle();
    }
    if(mending==='--harbour=first') mend();
    yard();
    if(shipyard) {
      if(!moored(game) || !s.bells.mods.includes('grapple') || s.hullWins[0]<5 || s.bank<72 ||
        !fittedDeck(s).tuned || s.hullId!==0 || s.chains!==1) throw Error('The shipyard route needs attention.');
      checkpoint();
      sample('shipyard');
      if(ocean) oceanStart();
      process.send?.(serializeGame(game));
      return;
    }
    if (full && !process.argv.includes('skip-escorts')) escort(i);
    if (can('mate.bryn')) command('mate.bryn');
    mend();
    console.log('Chain',s.chains,'broken',JSON.stringify(stats));
    if(process.argv.includes('--first-chain')) return;
  }
  const boss=w.chart.marks.find(m=>m.type==='abyss');
  sample('final-dock');
  for(let i=0;!s.finished;i++) {
    if (i>4) throw Error('The Leviathan survived');
    if (i) {
      regroup(i);
      // Learn from a loss. Run real contracts to buy a refit before
      // challenging the same beast again with a stronger loadout.
      reinforce(6);
      console.log('Return to the abyss after contracts',s.contracts,hullOf(s).name,s.slots.length,'slots');
    }
    if (harpoons && can('mate.edda')) command('mate.edda');
    if (!sail(boss.at)) continue;
    command('mark.abyss');
    if (i===0) sample('leviathan');
    battle();
  }
  checkpoint();
  sample('epilogue');
  console.log('Leviathan slain.');
  if(mending) {
    if(!s.shore) command('tow');
    mend(0);
  }
}
try {
  campaign();
  if (process.argv.includes('--next-tide')) {
    if (s.shore!=='harbour') command('tow');
    command('season');
    if(s.signals) throw Error('Lights must reset next tide');
    if(s.isles) throw Error('Island stories must reset next tide');
    checkpoint();
    console.log('Resuming with the same ship in tide',s.season+1);
    campaign();
  }
} finally {
  console.log(JSON.stringify({seed,full,overworld,victories:s.victories,...stats,miles:s.miles,wins:s.kills,sites:s.sites.length,losses:s.losses,
    contracts:s.contracts,chains:s.chains,bank:s.bank,pearls:s.pearls??0,harbourSteps:s.harbour,oaths:s.honours.length,fleet:s.fleet,hull:s.hullId,refits:s.refits,
    launch:s.launch,party:s.party??'shields',drills:drills(s),escorts:s.delivered,carvings:s.carvings,ranks:s.ranks,slots:s.slots,stations:watchOf(s),marks:s.taken.length}));
}
