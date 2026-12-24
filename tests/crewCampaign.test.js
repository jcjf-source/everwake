import assert from 'node:assert/strict';
import test from 'node:test';
import { startAtHarbour } from '../tools/previewReach.js';
import { createTurnSystem } from '../src/core/game.js';
import { serializeGame, restoreGame } from '../src/systems/persistence.js';
import { fleetFits } from '../src/systems/fleetSave.js';
import { mooring, landPath } from '../src/world/seaChart.js';
import { fleetOrders, siteOrders } from '../src/systems/fleet.js';
import { FOES, maxHull } from '../src/systems/naval.js';
import { battleChoice } from '../tools/sim/policy.mjs';
import { pack } from '../src/bells/loadouts.js';
import { deal } from '../src/bells/deck.js';
import { fittedDeck, shipBook, sockets, setupFor, rigOf, stockOrder, RELICS } from '../src/bells/armoury.js';
import { resume, spoils } from '../src/bells/encounter.js';
import { example } from '../src/bells/example.js';
import { commands, initial, aboard, put } from '../src/bells/cards.js';
import { shipFit } from '../src/bells/shipFit.js';
import { known, DEEDS, victory as cardVictory, blankLog } from '../src/bells/rewards.js';
import { lookoutPage, contactsBook } from '../src/ui/lookout.js';
import { guidePages } from '../src/ui/seaGuide.js';
import { locker } from '../src/ui/locker.js';
import { shipSystems } from '../src/ui/shipSystems.js';
import { nextRank } from '../src/ui/shipSystems.js';
import { shipwright, dockHulls } from '../src/ui/shipwright.js';
import { guardian, readiness } from '../src/systems/seaReadiness.js';
import { causeOf, recoveryPlan } from '../src/ui/lastWatch.js';
import { rivalFor, salvoAt } from '../src/bells/rivals.js';
import { sequence, frameAt, sounds } from '../tools/browser/mockups/four-bells/playback.js';
import { landing } from '../tools/browser/mockups/four-bells/courseGuide.js';
import { firstPass } from '../src/bells/firstPass.js';
import { orderHint } from '../tools/browser/mockups/four-bells/outcomes.js';
import { plot, suggest } from '../src/bells/battle.js';

const harbour=startAtHarbour('everwake'),snapshot=serializeGame(harbour);
const turns=createTurnSystem();
function recover(data) {
  const r=restoreGame(data,{makeWorld:()=>harbour.world,inactiveZone:harbour.inactiveZone});
  assert.ok(r.ok,r.error);
  return r.game;
}
const reload=game=>recover(serializeGame(game));
function check(game,a,ok=true) {
  const before=!ok && structuredClone(game.ship);
  const r=turns.perform(game,a);
  assert.equal(r.ok,ok,JSON.stringify([a,r.error,r.reason]));
  if(!ok) assert.deepEqual(game.ship,before);
}
const run=(g,id,detail,ok)=>check(g,{type:'fleet',id,detail},ok);
function duel(g,id,extra,ok) {
  const {round,seed}=g.ship.battle;
  run(g,'bells.'+id,{round,seed,...extra},ok);
}
function enter() {
  const g=recover(snapshot);
  run(g,'commission');
  run(g,'bells.join');
  return g;
}
function cast(g) {
  run(g,'cast');
  const to=mooring(g.world,'gulls');
  for(let i=0;i<20 && !g.ship.battle;i++) check(g,{type:'fleet',id:'sail',to});
  assert.equal(g.ship.quarry,'gulls');
}
function play(g) {
  const {state,rig}=resume(g.ship);
  const o=example(state,rig);
  const p=plot(state,o,rig);
  assert.equal(p.reason,'');
  duel(g,'play',{slots:o.slots.map(item=>item?.card??item?.ship??null),keep:o.keep});
  assert.equal(g.ship.hull,p.next.hp);
  assert.equal(g.ship.wake,p.next.wake);
}
function victory() {
  const g=enter();
  cast(g);
  for(let i=0;i<16 && g.ship.battle.hp;i++) play(g);
  assert.equal(g.ship.battle.hp,0);
  assert.equal(g.ship.kills,0);
  return reload(g);
}
test('A voyage from before the keep barriers keeps the exact ship, traded hand and next turn',()=>{
  const game=enter();
  cast(game);
  duel(game,'trade',{card:resume(game.ship).state.deck.hand[0]});
  const before=serializeGame(game);
  const legacy=structuredClone(before);
  legacy.zones.firstLand.world.versions.terrain=5;
  const back=recover(legacy);
  assert.equal(legacy.zones.firstLand.world.versions.terrain,5);
  assert.deepEqual(serializeGame(back,{savedAt:before.savedAt}),before);
  play(game);
  play(back);
  assert.deepEqual(back.ship,game.ship);
});

test('The first blockade uses the campaign ship, resumes a trade and checks each plotted turn',()=>{
  let g=enter();
  g.ship.hull-=5;
  g.ship.damage[1]=true;
  g.ship.wake=28;
  cast(g);
  const {state}=resume(g.ship);
  assert.equal(state.hp,maxHull(g.ship)-5);
  assert.equal(state.wake,g.ship.wake);
  assert.deepEqual(state.faults,['guns']);
  assert.equal(state.rival.kind,g.ship.battle.kind);
  assert.equal(state.deck.hand.length,5);
  const id=state.deck.hand.at(-1);
  duel(g,'trade',{card:'unknown'},false);
  duel(g,'trade',{card:id});
  duel(g,'trade',{card:state.deck.hand[0]},false);
  g=reload(g);
  assert.ok(resume(g.ship).state.deck.traded);
  assert.ok(!resume(g.ship).state.deck.hand.includes(id));
  for(const bad of [['guns','guns',null,null],['left','left',null,null],['none',null,null,null],
    ['port',null],['wick','veilTurn','steelBolt','haul','port']]) {
    duel(g,'play',{slots:bad,keep:null},false);
  }
  run(g,'end',null,false);
  run(g,'bells.outfit',fittedDeck(g.ship),false);
  run(g,'bells.buy',{id:'sails',price:8},false);
  duel(g,'claim',{mode:'silver'},false);
  duel(g,'play',{round:0,slots:initial().slots,keep:null},false);
  play(g);
  assert.deepEqual(resume(reload(g).ship).state,resume(g.ship).state);
  for(const change of [
    s=>s.battle.bells.tactics=-1,
    s=>s.battle.bells.turns[0].slots.push('iron'),
    s=>s.battle.bells.turns[0].trade='graft',
    s=>s.battle.hp++,
    s=>s.battle.round++,
    s=>s.battle.seed++,
    s=>s.wake++,
    s=>s.battle.boss=true,
    s=>s.battle.bells.type='convoy',
    s=>s.battle.bells=null,
    s=>s.bells.builds[0]={},
  ]) {
    const s=structuredClone(g.ship);
    change(s);
    assert.equal(fleetFits(s,g.world,g.player.position),false);
  }
});

test('Plunder is awarded once, the ship stays on its mooring and the original land deck fights ashore',()=>{
  let g=victory();
  const deck=structuredClone(g.player.deck);
  const {at,hull,damage,wake}=g.ship;
  const award=spoils(g.ship),id=award.options[0];
  assert.equal(known(shipBook(g.ship),id),false);
  duel(g,'claim',{mode:'bring',id:'ironTeeth'},false);
  duel(g,'flee',{},false);
  const claim={mode:'bring',id,round:g.ship.battle.round,seed:g.ship.battle.seed};
  run(g,'bells.claim',claim);
  run(g,'bells.claim',claim,false);
  assert.equal(g.ship.kills,1);
  assert.equal(g.ship.bells.bonus,id);
  assert.ok(g.ship.cargo>0 && g.ship.taken.includes('gulls'));
  assert.ok(known(shipBook(g.ship),id));
  assert.ok(known(shipBook(g.ship),'wisp'));
  const seaDeck=pack(setupFor(g.ship,0,9482));
  assert.equal(seaDeck.opening[0],id);
  assert.ok(seaDeck.opening.length<5);
  assert.deepEqual(deal(seaDeck).hand.slice(0,seaDeck.opening.length),seaDeck.opening);
  assert.deepEqual([g.ship.at,g.ship.hull,g.ship.damage,g.ship.wake],[at,hull,damage,wake]);
  run(g,'land');
  run(g,'bells.outfit',fittedDeck(g.ship),false);
  const t=siteOrders(g)[1];
  for(const to of landPath(g,t.at).slice(1)) check(g,{type:'move',to});
  run(g,'site.1');
  assert.ok(g.battle?.hand().length);
  g=reload(g);
  for(let i=0;i<120 && g.battle;i++) check(g,battleChoice(g));
  assert.ok(g.ship.sites.includes('gulls.1'));
  assert.deepEqual(g.player.deck,deck);
  assert.equal(reload(g).ship.bells.bonus,id);
});

test('Learn only, salvage and silver have separate consequences',()=>{
  const saved=serializeGame(victory());
  for(const mode of ['gear','silver','learn']) {
    const g=recover(saved),s=g.ship;
    const award=spoils(s),card=award.options[0],id=award.gear.id,bank=s.bank;
    duel(g,'claim',{mode:'gear',id:'free'},false);
    duel(g,'claim',{mode,id:mode==='gear'?id:card});
    assert.equal(known(shipBook(s),card),mode==='learn');
    assert.equal(s.bells.levels[id],mode==='gear'?award.gear.step:undefined);
    assert.equal(s.bank,bank+(mode==='silver'?award.coins:0));
    assert.equal(s.bells.bonus,null);
    assert.deepEqual(reload(g).ship.bells,s.bells);
  }
});

test('Deck purchases are atomic, limited by available silver and never erase another berth',()=>{
  const g=enter(),s=g.ship;
  const build=fittedDeck(s);
  run(g,'bells.outfit',{...build,weapon:'cannon'},false);
  run(g,'bells.buy',{id:'cannon',price:0},false);
  run(g,'bells.buy',{id:'cannon',price:12});
  assert.equal(s.bank,0);
  run(g,'bells.buy',{id:'cannon',price:12},false);
  run(g,'bells.buy',{id:'cannon',price:18},false);
  run(g,'bells.buy',{id:RELICS[0].id},false);
  const mine={...build,weapon:'cannon',lead:'orders'};
  run(g,'bells.outfit',mine);
  run(g,'hull.1');
  assert.equal(fittedDeck(s).weapon,'swivels');
  run(g,'hull.0');
  assert.deepEqual(fittedDeck(s),mine);
  s.bank=200;
  run(g,'bells.buy',{id:'drill',price:22});
  run(g,'bells.buy',{id:'winch',price:16});
  assert.equal(sockets(s),1);
  for(const mods of [['eye'],['drill','winch'],['drill','drill'],['bad']]) run(g,'bells.outfit',{...mine,mods},false);
  run(g,'bells.outfit',{...mine,mods:['drill']});
  const kit=()=>commands(rigOf(fittedDeck(s)),{...setupFor(s,0,17),fit:shipFit(s)});
  assert.equal(kit().guns.cost,1);
  assert.equal(kit().roundShot.power,15);
  run(g,'bells.buy',stockOrder(s,'cannon'));
  assert.equal(kit().roundShot.power,17);
  assert.match(kit().roundShot.text,/17/);
  run(g,'bells.buy',stockOrder(s,'cannon'),false);
  assert.deepEqual(reload(g).ship.bells,s.bells);
  s.chains=1;
  run(g,'bells.buy',stockOrder(s,'cannon'));
  assert.equal(kit().roundShot.power,19);
  assert.equal(kit().roundShot.cost,1);
  assert.equal(stockOrder(s,'cannon'),null);
});

test('A rescue keeps earned gear, loses the hold and leaves a recoverable wreck on sinking',()=>{
  for(const retreat of [false,true]) {
    const g=enter(),s=g.ship;
    s.hull=1;
    s.slots=['barb'];
    s.cargo=9;
    cast(g);
    const at=s.at;
    if(retreat) duel(g,'flee',{});
    else for(let i=0;i<18 && s.battle;i++) duel(g,'play',initial());
    assert.equal(s.shore,'harbour');
    assert.equal(s.losses,1);
    assert.equal(s.kills,0);
    assert.equal(s.cargo,0);
    assert.equal(s.hull,maxHull(s));
    assert.equal(s.lastWatch.sank,!retreat);
    assert.ok(s.lastWatch.bells);
    assert.doesNotMatch(JSON.stringify([causeOf(s.lastWatch),recoveryPlan(s,s.lastWatch)]),/lane|breaker/i);
    assert.deepEqual(reload(g).ship.lastWatch,s.lastWatch);
    if(!retreat) assert.deepEqual(s.flotsam,{at,cargo:5});
    assert.deepEqual(reload(g).ship.bells,s.bells);
  }
});

test('Improved pairs advertise the same power, guard, assists and healing as their forecast',()=>{
  const s=enter().ship;
  const setup=setupFor(s,0,17);
  for(const level of [1,2]) {
    for(const id of ['sails','locker','winches','ballista','swivels','cannon']) s.bells.levels[id]=level;
    const kit=commands(rigOf(fittedDeck(s)),{...setup,fit:shipFit(s)});
    for(const [id,value] of Object.entries({
      backwind:6+3*level,redTack:3+2*level,haul:3+2*level,freshWatch:5+3*level,
      bail:3+2*level,valves:1+2*level,steelBolt:9+2*level,grape:6+2*level,roundShot:15+2*level,
    })) {
      assert.ok(kit[id].text.includes(String(value)),id+' text · '+kit[id].text);
      assert.ok(kit[id].effect.includes(String(value)),id+' effect · '+kit[id].effect);
      assert.equal(kit[id].grade,level);
    }
    assert.equal(kit.haul.guard,3+2*level);
    assert.equal(kit.freshWatch.next.guard,5+3*level);
    assert.equal(kit.valves.heal,1+2*level);
  }
});

test('Four Bells dock, lookout, system quotes and legacy help reflect the active combat rules',()=>{
  const g=enter(),s=g.ship;
  const menu=fleetOrders(g);
  assert.match(dockHulls(s,menu),/Veiled tack \+ Deadeye/);
  assert.match(shipwright(s,menu,1),/Crossfire \+ Skip the reef/);
  assert.equal(nextRank(s,'guns').next,11);
  assert.equal(nextRank(s,'point').next,6);
  assert.equal(nextRank(s,'felt').next,25);
  const gear=locker(s,menu,{group:'all'});
  assert.match(gear,/Automatic · 1 per fight/);
  assert.doesNotMatch(gear,/red fire|marked lane|crew · /);
  assert.ok(!menu.some(o=>o.id.startsWith('train.')));
  assert.match(shipSystems(s,menu),/Rank 2 · Muffled salvo/);
  const guide=guidePages(s,true);
  assert.match(guide.fight.body,/bell/);
  assert.doesNotMatch(guide.fight.body+guide.danger.body+guide.yard.body,/lane|breaker/i);
  const mark=g.world.chart.marks.find(m=>m.id==='gulls');
  const lookout=lookoutPage(s,contactsBook(s,mark),true,'deck');
  assert.match(lookout,/First four turns/);
  assert.doesNotMatch(lookout,/red lane/);
  const report=readiness(s,mark);
  cast(g);
  const {state,rig}=resume(s);
  const {incoming}=plot(state,initial(),rig);
  assert.equal(report.power,incoming.power);
  assert.equal(report.health,state.foe);
  assert.equal(report.rival.name,state.rival.name);
  const strike=salvoAt({...state,round:3,primed:true});
  assert.ok(lookout.includes('class="charged"><small>Turn 3</small>Bow<b>'+strike.power+'</b>'));
  assert.match(lookout,/Bone bite · Turn 3/);
  assert.match(lookout,/Land a bow hit on turn 3 to stop all return fire that turn\. Nothing stops it earlier/);
  const old=recover(snapshot);
  run(old,'commission');
  assert.match(guidePages(old.ship,true).fight.body,/lanes/);
});

test('The three Admiral deeds require both the named foe and the stated approach',()=>{
  const deeds=DEEDS.filter(d=>d.rival==='admiral');
  assert.equal(deeds.length,3);
  for(const [i,approach] of ['full','quiet','storm'].entries()) {
    const state={sea:5,hullId:0,voyage:true,outcome:'won',approach};
    const awards=extra=>cardVictory(blankLog(),{...state,...extra},[{toll:1}]).gifts
      .filter(id=>deeds.some(d=>d.id===id));
    assert.deepEqual(awards({}),[deeds[i].id]);
    assert.deepEqual(awards({campaign:true,rival:{kind:'eel'}}),[]);
    assert.deepEqual(awards({campaign:true,rival:{kind:'admiral'}}),[deeds[i].id]);
  }
});

test('Gull Rock teaches the actual first turn with either starter, without spending a card or charge',()=>{
  for(const hullId of [0,1]) {
    const g=enter();
    if(hullId) run(g,'hull.1');
    cast(g);
    const {state,rig}=resume(g.ship);
    const p=plot(state,initial(),rig);
    const before=structuredClone(g.ship);
    const defence=firstPass(g.ship,p);
    assert.equal(defence.id,hullId?'reefRun':'haul');
    assert.match(defence.line,/attack for 9/);
    const block=suggest(p,defence).trial;
    assert.ok(block.guard>=block.blast && !block.taken && !block.calls.includes('mist'));
    const setup=firstPass(g.ship,block);
    assert.equal(setup.id,hullId?'charge':'veilTurn');
    const boosted=suggest(block,setup).trial;
    const shot=firstPass(g.ship,boosted);
    assert.ok(state.deck.hand.includes(shot.card));
    const next=suggest(boosted,shot);
    const hit=next.trial.events[next.index];
    assert.equal(hit.cmd.station,hullId?'guns':'bow');
    assert.equal(hit.dealt,hullId?21:18);
    assert.ok(shot.line.includes(hit.dealt+' damage'));
    assert.match(firstPass(g.ship,next.trial).line,/Resolve turn/);
    assert.equal(firstPass(g.ship,{...p,focus:1}),null);
    assert.equal(firstPass(g.ship,{...p,reason:'No crew'}),null);
    assert.equal(firstPass(g.ship,{...block,taken:2}),null);
    // A boost at IV can't benefit a shot placed at II after the wrap.
    assert.ok(block.kit[firstPass(g.ship,{...block,focus:3}).id].power);
    const late=suggest(block,aboard('right'),3).trial;
    assert.match(orderHint(late),/Unused boost.*after Rally/);
    assert.match(orderHint(boosted),/Next weapon hit/);
    const damaged=plot({...state,faults:['guns','bow']},block.order,rig);
    assert.equal(firstPass(g.ship,damaged),null);
    // Any first sea fight is coached, wherever it is. The next one is not.
    assert.match(firstPass({...g.ship,quarry:'tide'},p).line,/attack for 9/);
    assert.equal(firstPass({...g.ship,bells:{...g.ship.bells,clears:[1,0,0,0,0,0]}},p),null);
    assert.equal(firstPass({...g.ship,season:1},p),null);
    assert.equal(firstPass(g.ship,{...p,state:{...state,round:4}}),null);
    assert.deepEqual(g.ship,before);
  }
});

test('Hints respect a reserved bell and a held card without consuming any fitting',()=>{
  const g=enter();
  cast(g);
  const {state,rig}=resume(g.ship);
  const planned=put(initial(),0,aboard('left'));
  planned.keep=state.deck.hand[0];
  const before=structuredClone({planned,state});
  const suggestion=example(state,rig,planned);
  assert.deepEqual(suggestion.slots[0],planned.slots[0]);
  assert.equal(suggestion.keep,planned.keep);
  assert.ok(suggestion.slots.slice(1).some(Boolean));
  const pass=plot(state,suggestion,rig);
  assert.equal(pass.reason,'');
  assert.ok(!pass.calls.includes('mist'));
  const straight=plot(state,initial(),rig);
  assert.ok(straight.calls.includes('mist'));
  assert.equal(straight.taken,0);
  assert.deepEqual({planned,state},before);
});

test('Breaking a phase cancels the counterattack in the rules, finish marker, sound and playback',()=>{
  const g=enter();
  cast(g);
  const {state,rig}=resume(g.ship);
  const boss={...state,rival:{...state.rival,stages:2},foe:Math.floor(state.maxFoe/2)+1};
  const p=plot(boss,put(put(initial(),0,aboard('left')),1,aboard('iron')),rig);
  assert.equal(p.reason,'');
  assert.ok(p.transition);
  assert.equal(p.blast,0);
  assert.equal(landing(p).label,'Phase ends');
  const seq=sequence(p);
  const end=frameAt(p,seq,seq.strike+.1);
  assert.ok(end.beat.salvo<0);
  assert.deepEqual(sounds(p,{elapsed:seq.salvo-.01},end.beat),[]);
  const fatal=plot({...state,hp:1,round:14},put(initial(),0,aboard('left')),rig);
  assert.ok(fatal.drag && !fatal.hurt);
  assert.equal(fatal.next.hp,0);
  const run=sequence(fatal);
  assert.ok(frameAt(fatal,run,run.strike+.35).beat.founder>0);
});

test('Legacy rivals keep their independent courses, while current scouts report the actual card intent',()=>{
  const g=enter();
  cast(g);
  g.ship.battle.bells.tactics=2;
  const {state,rig}=resume(g.ship);
  const strip=new Set(),tracks=new Set();
  for(const kind of Object.keys(FOES)) {
    const rival=rivalFor({kind,type:'guard'},0,false,kind,FOES[kind].hp,2);
    const moves=[];
    for(let round=1;round<=4;round++) {
      const turn={...state,round,rival,firepower:rival.power};
      const forecast=salvoAt(turn);
      const straight=plot(turn,initial(),rig);
      const veer=plot(turn,put(initial(),0,aboard('right')),rig);
      assert.equal(straight.incoming.power,forecast.power);
      assert.equal(straight.incoming.station,forecast.station);
      assert.equal(straight.incoming.move.name,forecast.move.name);
      assert.deepEqual(veer.incoming,straight.incoming);
      assert.deepEqual(veer.enemy(.75),straight.enemy(.75));
      if(round===2) tracks.add(JSON.stringify(straight.enemy(.75)));
      moves.push(forecast.move.name);
    }
    strip.add(moves.join());
    assert.ok(new Set(moves).size>=3);
  }
  assert.equal(strip.size,Object.keys(FOES).length);
  assert.ok(tracks.size>=4);
  for(let i=0;i<=6;i++) {
    const boss=guardian(i);
    const scout=readiness(g.ship,boss);
    const turn={...state,rival:scout.rival,firepower:scout.rival.power};
    const danger=salvoAt(turn);
    assert.equal(danger.power,scout.power);
    assert.match(lookoutPage(g.ship,contactsBook(g.ship,boss),true,'deck'),new RegExp(danger.move.name));
  }
});

test('In-progress saves from before rival tactics still replay their exact original courses',()=>{
  const g=enter();
  cast(g);
  assert.equal(g.ship.battle.bells.tactics,3);
  delete g.ship.battle.bells.tactics;
  g.ship.battle.hp=g.ship.battle.maxHp=54;
  for(let i=0;i<2;i++) play(g);
  const old=resume(g.ship);
  assert.ok(old.history.every(p=>!p.incoming.move));
  const loaded=resume(reload(g).ship);
  assert.deepEqual(loaded.state,old.state);
  assert.deepEqual(loaded.history.map(p=>p.enemy(.82)),old.history.map(p=>p.enemy(.82)));
});
