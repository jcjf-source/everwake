import assert from 'node:assert/strict';
import test from 'node:test';
import { startAtHarbour } from '../tools/previewReach.js';
import { createTurnSystem } from '../src/core/game.js';
import { serializeGame,restoreGame } from '../src/systems/persistence.js';
import { landPath, mooring, availableMarks, seaPath } from '../src/world/seaChart.js';
import { LEGENDS, legendId } from '../src/data/legends.js';
import { battleChoice, sceneChoice } from '../tools/sim/policy.mjs';
import { plan } from '../tools/sim/naval.mjs';
import { siteOrders, fleetOrders } from '../src/systems/fleet.js';
import { drills, landingRules } from '../src/data/company.js';
import { deckSize } from '../src/systems/deck.js';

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
  order(g,'commission');
  order(g,'cast');
  for (let i=0;i<10 && !g.ship.battle;i++) order(g,'sail',mooring(g.world,'gulls'));
  assert.ok(g.ship.battle);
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
  assert.equal(turns.perform(g,{type:'fleet',id:'hull.1'}).ok,false);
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
