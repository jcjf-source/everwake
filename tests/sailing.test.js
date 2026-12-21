import assert from 'node:assert/strict';
import test from 'node:test';
import { startAtHarbour } from '../tools/previewReach.js';
import { createTurnSystem } from '../src/core/game.js';
import { serializeGame,restoreGame } from '../src/systems/persistence.js';
import { mooring, port, nextLeg, seaPath } from '../src/world/seaChart.js';
import { hexNeighbors, hexDistance, hexEquals } from '../src/world/hex.js';
import { fleetCheck } from '../src/systems/fleet.js';
import { pace, plan, tap, actions } from '../src/ui/sailing.js';
import { plan as navalOrders } from '../tools/sim/naval.mjs';

const start=startAtHarbour('everwake');
const turns=createTurnSystem();
const act=(g,id,props={})=>turns.perform(g,{type:'fleet',id,...props});
function order(g,id,props) {
  assert.ok(act(g,id,props).ok,id);
}
function reload(game) {
  const result=restoreGame(serializeGame(game),{makeWorld:()=>start.world,inactiveZone:start.inactiveZone});
  assert.ok(result.ok,result.error);
  return result.game;
}
function sail() {
  const g=reload(start);
  order(g,'commission');
  order(g,'cast');
  return g;
}
const w=start.world;
const gulls=mooring(w,'gulls');

test('tap a nearby water hex, preview a longer passage, confirm by tapping the island or its berth',()=>{
  const g=sail(), s=g.ship;
  const next=hexNeighbors(s.at).find(h=>w.isSailable(h) && !w.tileAt(h).island);
  const island=port(w,'gulls');
  const first=tap(g,next);
  assert.equal(first.kind,'travel');
  assert.deepEqual(first.preview.path,[next]);
  const {kind,preview}=tap(g,island.centre);
  assert.equal(kind,'preview');
  assert.deepEqual(preview.destination,gulls);
  assert.ok(preview.path.every(w.isSailable));
  assert.equal(tap(g,island.landing.land,preview).kind,'travel');
  assert.equal(tap(g,gulls,preview).kind,'travel');
  assert.equal(tap(g,s.at,null,gulls).kind,'stop');
  assert.equal(tap(g,island.centre,null,gulls).kind,'stop');
  assert.equal(tap(g,null,null,gulls).kind,'stop');
  assert.equal(tap(g,null,preview).kind,'clear');
  assert.equal(tap(g,next,null,gulls).kind,'travel');
  assert.equal(s.miles,0);
  assert.equal(s.course,null);
  assert.ok(actions(g,preview,false).some(o=>o.id==='go'));
  assert.deepEqual(actions(g,null,true).map(o=>o.id),['stop']);
});

test('a one-hex sailing order rejects jumps, reefs, land and illegal modes without changing state',()=>{
  const g=sail(),s=g.ship;
  const to=hexNeighbors(s.at).find(w.isSailable);
  const before=serializeGame(g);
  for (const h of [null,undefined,{},s.at,gulls,w.harbour,{q:0,r:0},{q:s.at.q+.5,r:s.at.r}])
    assert.equal(act(g,'sailStep',{to:h}).ok,false);
  assert.equal(act(g,'sailStep',{to,destination:w.harbour}).ok,false);
  assert.deepEqual(serializeGame(g,{savedAt:before.savedAt}),before);
  const reef=w.cells.find(h=>w.tileAt(h).sea==='reef' && hexNeighbors(h).some(w.isSailable));
  assert.equal(tap(g,reef).kind,'blocked');
  const near=hexNeighbors(reef).find(w.isSailable);
  const test=(patch,target=to)=>fleetCheck({...g,ship:{...s,...patch}},{id:'sailStep',to:target});
  assert.equal(test({at:near},reef),false);
  for(const patch of [{shore:'harbour'},{battle:{}},{dive:{}}]) assert.equal(test(patch),false);
  assert.equal(test({}),true);
});

for(const quiet of [false,true]) test('stepping across a '+(quiet?'quiet':'full-sail')+' passage matches a whole leg including the first contact',()=>{
  const fast=sail();
  if (quiet) order(fast,'rig');
  let slow=reload(fast);
  const turn=slow.clock.turn;
  assert.ok(slow.memory.sight>=10);
  for(let i=0;i<12 && !fast.ship.battle;i++) {
    const leg=nextLeg(w,fast.ship,seaPath(w,fast.ship,gulls));
    order(fast,'sail',{to:gulls});
    for (const {at} of leg) {
      assert.equal(hexDistance(slow.ship.at,at),1);
      order(slow,'sailStep',{to:at,destination:gulls});
      assert.ok(hexEquals(slow.player.position,at));
      assert.ok(slow.memory.isVisible(at));
      assert.ok(slow.memory.isWalked(at));
      assert.equal(slow.clock.turn,turn);
    }
    slow=reload(slow);
    assert.deepEqual(slow.ship,fast.ship);
  }
  assert.ok(slow.ship.battle);
  assert.equal(tap(slow,gulls).kind,'orders');
});

test('an interrupted route is resumable, with a reduced horizon in squalls and walking sight after landing',()=>{
  let g=sail();
  const preview=plan(g,gulls);
  const deck=structuredClone(g.player.deck);
  for(const to of preview.path.slice(0,3)) order(g,'sailStep',{to,destination:gulls});
  g=reload(g);
  assert.deepEqual(g.ship.course,gulls);
  assert.equal(g.ship.miles,3);
  for(const to of plan(g,g.ship.course).path) {
    order(g,'sailStep',{to,destination:gulls});
    assert.equal(g.memory.sight,g.ship.storm?8:12);
    if (g.ship.battle) break;
  }
  for(let i=0;i<25 && g.ship.battle;i++) {
    for(const id of navalOrders(g.ship,'mixed')) {
      order(g,id);
      if (!g.ship.battle) break;
    }
  }
  assert.equal(g.ship.course,null);
  assert.ok(actions(g).some(a=>a.id==='land'));
  assert.equal(tap(g,port(w,'gulls').centre).kind,'land');
  order(g,'land');
  assert.ok(g.memory.sight<8);
  assert.deepEqual(g.player.deck,deck);
  assert.deepEqual(g.player.position,port(w,'gulls').landing.land);
});

test('quiet travel takes longer, while a better rig and refits quicken the passage',()=>{
  const s=sail().ship;
  assert.ok(pace(s,5)<pace(s,0));
  assert.ok(pace({...s,quiet:true},6)>pace(s,6));
  assert.ok(pace({...s,ranks:{...s.ranks,silks:4}},6)<pace(s,6));
  assert.ok(pace({...s,refits:[1]},6)<pace(s,6));
});
