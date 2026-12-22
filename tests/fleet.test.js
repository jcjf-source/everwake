import assert from 'node:assert/strict';
import test from 'node:test';
import { startAtHarbour } from '../tools/previewReach.js';
import { createTurnSystem } from '../src/core/game.js';
import { serializeGame,restoreGame } from '../src/systems/persistence.js';
import { landPath, mooring, port, availableMarks, seaPath, nextLeg } from '../src/world/seaChart.js';
import { LEGENDS, legendId } from '../src/data/legends.js';
import { battleChoice, sceneChoice } from '../tools/sim/policy.mjs';
import { plan } from '../tools/sim/naval.mjs';
import { siteOrders, fleetOrders } from '../src/systems/fleet.js';
import { drills, landingRules } from '../src/data/company.js';
import { deckSize } from '../src/systems/deck.js';
import { bellStatus } from '../src/systems/diving.js';
import { STORIES } from '../src/data/islandStories.js';
import { bannerRank } from '../src/data/banners.js';
import { hullOf, capacity, rangeOf } from '../src/data/shipyard.js';

const initial=startAtHarbour('everwake');
const snapshot=serializeGame(initial);
const turns=createTurnSystem();
function resume(data) {
  const result=restoreGame(data,{makeWorld:()=>initial.world,inactiveZone:initial.inactiveZone});
  assert.ok(result.ok,result.error);
  return result.game;
}
function perform(game,a) {
  const r=turns.perform(game,a);
  assert.ok(r.ok,JSON.stringify(a)+' '+(r.error??r.reason));
}
function order(game,id,to) { perform(game,{type:'fleet',id,to}); }
function arrive() {
  let g=resume(snapshot);
  const start=g.clock.turn;
  order(g,'commission');
  order(g,'cast');
  for (let i=0;i<10 && !g.ship.battle;i++) order(g,'sail',mooring(g.world,'gulls'));
  assert.ok(g.ship.battle);
  assert.ok(g.ship.miles>0);
  assert.equal(g.clock.turn,start);
  g=resume(serializeGame(g));
  for (let i=0;i<24 && g.ship.battle;i++) {
    for(const id of plan(g.ship,'mixed')) {
      order(g,id);
      if (!g.ship.battle) break;
    }
  }
  order(g,'land');
  return resume(serializeGame(g));
}
function walk(g,t) {
  for (const to of landPath(g,t).slice(1)) perform(g,{type:'move',to});
}
function attack() {
  let g=arrive();
  const t=siteOrders(g)[1];
  walk(g,t.at);
  order(g,'site.1');
  assert.ok(g.battle?.hand().length);
  return resume(serializeGame(g));
}
test('sail, beat a blockade, disembark and win a real deck battle with saved spoils',()=>{
  let g=attack();
  const deck=g.player.deck;
  for (let i=0;g.battle && i<150;i++) perform(g,battleChoice(g));
  assert.equal(g.ship.shore,'gulls');
  assert.ok(g.ship.sites.includes('gulls.1'));
  assert.equal(g.ship.raid,null);
  assert.ok(g.scene?.spoils);
  const restored=resume(serializeGame(g));
  assert.deepEqual(restored.player.deck,deck);
  assert.equal(restored.ship.cargo,g.ship.cargo);
});
test('losing a card battle returns the player to the quay with the ship intact',()=>{
  const g=attack();
  for (let i=0;g.battle && i<50;i++) perform(g,{type:'battleBasic',kind:'endTurn'});
  assert.equal(g.ship.shore,'harbour');
  assert.equal(g.ship.cargo,0);
  assert.equal(g.expedition.status,'active');
  assert.equal(g.player.health,g.player.maxHealth);
  assert.equal(resume(serializeGame(g)).ship.losses,1);
});
test('refits cost silver, invalid orders do nothing and passage back preserves the fleet',()=>{
  const g=resume(snapshot);
  order(g,'commission');
  order(g,'raise.point');
  assert.equal(g.ship.bank,0);
  const copy=structuredClone(g.ship);
  assert.equal(turns.perform(g,{type:'fleet',id:'hull.2'}).ok,false);
  assert.deepEqual(g.ship,copy);
  perform(g,{type:'backToPass'});
  assert.equal(g.ship,undefined);
  assert.deepEqual(JSON.parse(g.inactiveZone.json).ship,copy);
});
test('save rejects impossible water positions and forged unlocks or station slots',()=>{
  const g=arrive();
  for (const patch of [{slots:['oak','oak']},{at:g.world.harbour},{hull:999},{chains:8},{sites:['junk']}]) {
    const data=serializeGame(g);
    Object.assign(data.zones.drownedReach.ship,patch);
    assert.equal(restoreGame(data,{makeWorld:()=>initial.world,inactiveZone:initial.inactiveZone}).ok,false);
  }
});

test('a first mate supports both arenas and earned drills change the same expedition deck',()=>{
  const g=resume(snapshot);
  order(g,'commission');
  assert.equal(turns.perform(g,{type:'fleet',id:'mate.venn'}).ok,false);
  order(g,'mate.edda');
  assert.equal(landingRules(g.ship).attackBleed,2);
  assert.equal(drills(g.ship),0);
  assert.equal(turns.perform(g,{type:'fleet',id:'hone.slash'}).ok,false);
  // A crew at an established outpost can spend one drill per four victories.
  g.ship.kills=8;
  order(g,'hone.slash');
  assert.ok(g.player.deck.honed.includes('slash'));
  const before=deckSize(g);
  const cut=fleetOrders(g).find(o=>o.id.startsWith('cut.') && !o.disabled);
  order(g,cut.id);
  assert.equal(deckSize(g),before-1);
  const restored=resume(serializeGame(g));
  assert.equal(drills(restored.ship),0);
  assert.equal(restored.ship.mate,'edda');
  assert.deepEqual(restored.player.deck,g.player.deck);
});

test('restore a saved shore fight with distinct landing rules and resolve its loot',()=>{
  const g=attack();
  assert.equal(g.battle.rules().guardWard,2);
  while (g.battle) perform(g,battleChoice(g));
  while (g.scene) perform(g,sceneChoice(g));
  assert.equal(resume(serializeGame(g)).ship.sites[0],'gulls.1');
});

test('legends count discoveries in any order, stay off the market and appear on navigable water',()=>{
  const g=resume(snapshot);
  order(g,'commission');
  const s=g.ship;
  s.bank=5000;
  for (const [i,l] of LEGENDS.entries()) {
    s.chains=i;
    assert.equal(turns.perform(g,{type:'fleet',id:'part.'+l.reward}).ok,false);
    const target=()=>availableMarks(g.world,s).find(m=>m.id===legendId(i));
    for(const [id] of [...l.steps].reverse()) {
      assert.ok(!target());
      if (id.includes('.')) s.sites.push(id);
      else {
        assert.ok(g.world.chart.marks.some(m=>m.id===id));
        s.taken.push(id);
      }
    }
    assert.ok(seaPath(g.world,s,target().at));
    s.taken.push(legendId(i));
    assert.ok(!target());
  }
});

test('a supply chart opens a dive, cutting loose never pays and a return seals the wreck',()=>{
  let g=arrive();
  const id='dive-gulls';
  const mark=()=>availableMarks(g.world,g.ship).find(m=>m.id===id);
  assert.ok(!mark());
  walk(g,siteOrders(g)[0].at);
  order(g,'site.0');
  const at=mark().at;
  walk(g,port(g.world,'gulls').landing.land);
  order(g,'cast');
  g.ship.at=g.player.position=at;
  order(g,'mark.'+id);
  order(g,'dive.0');
  assert.equal(turns.perform(g,{type:'fleet',id:'dive.2'}).ok,false);
  assert.equal(turns.perform(g,{type:'fleet',id:'sail',to:mooring(g.world,'gulls')}).ok,false);
  g=resume(serializeGame(g));
  order(g,'dive.cut');
  assert.equal(g.ship.pearls,0);
  order(g,'mark.'+id);
  order(g,'dive.pump');
  assert.equal(turns.perform(g,{type:'fleet',id:'dive.pump'}).ok,false);
  for (let i=0;i<5;i++) order(g,'dive.1');
  const {pearls}=bellStatus(g.world,g.ship);
  assert.ok(pearls>=4);
  order(g,'dive.rise');
  assert.equal(g.ship.pearls,pearls);
  assert.ok(!mark());
  assert.equal(resume(serializeGame(g)).ship.dive,null);
});

test('pearl inlay is permanent and increases active card charges exactly once',()=>{
  const g=resume(snapshot);
  order(g,'commission');
  g.ship.pearls=18;
  g.ship.bank=100;
  order(g,'etch.mist');
  assert.equal(g.ship.pearls,10);
  assert.equal(turns.perform(g,{type:'fleet',id:'etch.mist'}).ok,false);
  assert.equal(turns.perform(g,{type:'fleet',id:'etch.oak'}).ok,false);
  order(g,'cast');
  for(let i=0;i<12 && !g.ship.battle;i++) order(g,'sail',mooring(g.world,'gulls'));
  assert.equal(resume(serializeGame(g)).ship.battle.charges.mist,2);
});

test('every island has a story and oath. Its terms survive a reload and release cleanly',()=>{
  let g=arrive();
  assert.equal(Object.keys(STORIES).length,42);
  for (const [id,group] of Object.entries(g.world.chart.sites)) {
    assert.deepEqual(group.map(t=>t.name),STORIES[id].names);
  }
  walk(g,siteOrders(g)[0].at);
  order(g,'swear');
  g=resume(serializeGame(g));
  const normal=resume(serializeGame(g));
  order(normal,'withdraw');
  assert.ok(!fleetOrders(normal).some(o=>o.id==='swear'));
  for (const game of [normal,g]) {
    walk(game,siteOrders(game)[1].at);
    order(game,'site.1');
  }
  const harder=resume(serializeGame(g));
  assert.equal(harder.battle.rules().enemyDamage,normal.battle.rules().enemyDamage+2);
  assert.equal(bannerRank(g.ship,0),0);
  assert.equal(bannerRank({honours:['gulls','pines','bell']},0),2);
});

test('refitting needs victories on the right hull, survives a switch and never opens phantom slots',()=>{
  const g=resume(snapshot);
  order(g,'commission');
  const s=g.ship;
  s.bank=150;
  const hold=capacity(s), range=rangeOf(s), hull=s.hull;
  assert.equal(turns.perform(g,{type:'fleet',id:'refit'}).ok,false);
  s.kills=s.hullWins[0]=2;
  order(g,'refit');
  assert.equal(capacity(s),hold+4);
  assert.equal(rangeOf(s),range+1);
  assert.equal(s.hull,hull+7);
  assert.equal(hullOf(s).slots,3);
  order(g,'part.barb');
  order(g,'hull.1');
  assert.equal(turns.perform(g,{type:'fleet',id:'refit'}).ok,false);
  order(g,'hull.0');
  assert.deepEqual(resume(serializeGame(g)).ship.slots,['oak','mist','barb']);
  const forged=serializeGame(g);
  forged.zones.drownedReach.ship.refits[0]=4;
  assert.equal(restoreGame(forged,{makeWorld:()=>initial.world,inactiveZone:initial.inactiveZone}).ok,false);
});

test('chart forecast agrees with contact, weather and Wake on both courses',()=>{
  for (const quiet of [false,true]) {
    let g=resume(snapshot);
    order(g,'commission');
    order(g,'cast');
    g.ship.wake=40;
    const range=rangeOf(g.ship);
    if (quiet) order(g,'rig');
    assert.equal(rangeOf(g.ship),quiet?Math.ceil(.6*range):range);
    const to=mooring(g.world,'gulls');
    for (let n=0;n<12 && !g.ship.battle;n++) {
      const leg=nextLeg(g.world,g.ship,seaPath(g.world,g.ship,to));
      const stop=leg.at(-1), start=g.ship.miles;
      order(g,'sail',to);
      assert.equal(g.ship.miles,start+leg.length);
      assert.deepEqual(g.ship.at,stop.at);
      assert.equal(g.ship.storm,stop.storm);
      assert.equal(g.ship.wake,stop.wake);
      assert.equal(g.ship.quarry,stop.contact?.id??null);
      g=resume(serializeGame(g));
    }
    assert.ok(g.ship.battle);
    assert.equal(g.ship.wake<40,quiet);
  }
});

test('each hull keeps its loadout across swaps and reloads, even when deliberately empty',()=>{
  let g=resume(snapshot);
  order(g,'commission');
  g.ship.bank=120;
  order(g,'hull.1');
  order(g,'part.barb');
  order(g,'hull.0');
  assert.deepEqual(g.ship.slots,['oak','mist']);
  order(g,'part.mist');
  order(g,'part.oak');
  order(g,'hull.1');
  g=resume(serializeGame(g));
  assert.deepEqual(g.ship.slots,['oak','mist','barb']);
  const forged=serializeGame(g);
  forged.zones.drownedReach.ship.berths[0]=['oak','mist','barb'];
  assert.equal(restoreGame(forged,{makeWorld:()=>initial.world,inactiveZone:initial.inactiveZone}).ok,false);
  g.ship.cargo=13;
  assert.equal(turns.perform(g,{type:'fleet',id:'hull.0'}).ok,false);
  order(g,'rest');
  order(g,'hull.0');
  assert.deepEqual(g.ship.slots,[]);
});

test('earned sea prizes can be fitted away from port once without losing the replaced card',()=>{
  let g=arrive();
  const offers=()=>fleetOrders(g).filter(o=>o.id.startsWith('claim.')).map(o=>o.id);
  const first=offers();
  assert.ok(first.includes('claim.0.double.oak'));
  assert.equal(turns.perform(g,{type:'fleet',id:'claim.0.sun.oak'}).ok,false);
  order(g,'cast');
  g=resume(serializeGame(g));
  assert.deepEqual(offers(),first);
  order(g,'claim.0.double.oak');
  assert.deepEqual(g.ship.slots,['double','mist']);
  assert.ok(g.ship.parts.includes('oak'));
  assert.ok(g.ship.hull<=20);
  assert.equal(turns.perform(g,{type:'fleet',id:'claim.0.silver'}).ok,false);
  g=resume(serializeGame(g));
  assert.deepEqual(offers(),[]);
  const hunts=g.world.chart.marks.filter(m=>m.sea===0&&m.type==='hunt').slice(0,7);
  g.ship.taken.push(...hunts.slice(0,6).map(m=>m.id));
  assert.deepEqual(offers(),[]);
  g.ship.taken.push(hunts[6].id);
  const money=g.ship.bank;
  order(g,'claim.1.silver');
  assert.equal(g.ship.bank,money+8);
  assert.deepEqual(resume(serializeGame(g)).ship.claimed,[0,1]);
});

test('sinking leaves a marked half load to retrieve, with no duplication on partial recovery',()=>{
  let g=arrive();
  order(g,'cast');
  const hull=g.ship.hullId;
  const target=g.world.chart.marks.find(m=>m.type==='hunt' && m.sea===0 && !g.ship.taken.includes(m.id));
  g.ship.at=g.player.position=target.at;
  g.ship.cargo=9;
  order(g,'mark.'+target.id);
  for(let turn=0;turn<20 && g.ship.battle;turn++) order(g,'end');
  g=resume(serializeGame(g));
  assert.equal(g.ship.shore,'harbour');
  assert.equal(g.ship.hullId,hull);
  assert.equal(g.ship.cargo,0);
  assert.equal(g.ship.flotsam.cargo,5);
  assert.equal(g.ship.lastWatch.cause,'salvo');
  assert.equal(g.ship.lastWatch.enemy.kind,target.kind);
  assert.equal(g.ship.lastWatch.cargo,9);
  const damaged=serializeGame(g);
  damaged.zones.drownedReach.ship.lastWatch.hits.fire=-1;
  assert.equal(restoreGame(damaged,{makeWorld:()=>initial.world,inactiveZone:initial.inactiveZone}).ok,false);
  assert.deepEqual(g.ship.flotsam.at,target.at);
  order(g,'cast');
  assert.equal(turns.perform(g,{type:'fleet',id:'recover'}).ok,false);
  g.ship.at=g.player.position=target.at;
  g.ship.cargo=capacity(g.ship)-2;
  order(g,'recover');
  assert.equal(g.ship.wake,15);
  assert.equal(g.ship.cargo,capacity(g.ship));
  assert.equal(g.ship.flotsam.cargo,3);
  assert.equal(turns.perform(g,{type:'fleet',id:'recover'}).ok,false);
  g=resume(serializeGame(g));
  g.ship.cargo=0;
  order(g,'recover');
  assert.equal(g.ship.cargo,3);
  assert.equal(g.ship.flotsam,null);
  assert.equal(turns.perform(g,{type:'fleet',id:'recover'}).ok,false);
});

test('a fitting swaps in place only when owned, available, and in a secure shipyard',()=>{
  const g=resume(snapshot);
  order(g,'commission');
  const tryOrder=id=>turns.perform(g,{type:'fleet',id}).ok;
  assert.equal(tryOrder('swap.mist.oak'),false);
  assert.equal(tryOrder('swap.oak.sun'),false);
  assert.equal(tryOrder('swap.barb.mist'),false);
  order(g,'swap.oak.barb');
  assert.equal(g.ship.hull,20);
  assert.deepEqual(resume(serializeGame(g)).ship.slots,['barb','mist']);
  assert.equal(g.ship.bank,12);
  order(g,'cast');
  assert.equal(tryOrder('swap.barb.oak'),false);
  order(g,'land');
  order(g,'swap.barb.oak');
  assert.equal(g.ship.hull,26);
});
