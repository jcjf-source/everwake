import assert from 'node:assert/strict';
import test from 'node:test';
import { startAtHarbour } from '../tools/previewReach.js';
import { createTurnSystem } from '../src/core/game.js';
import { serializeGame,restoreGame } from '../src/systems/persistence.js';
import { landPath, mooring } from '../src/world/seaChart.js';
import { battleChoice } from '../tools/sim/policy.mjs';
import { plan } from '../tools/sim/naval.mjs';
import { siteOrders } from '../src/systems/fleet.js';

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
