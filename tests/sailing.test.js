import assert from 'node:assert/strict';
import test from 'node:test';
import { startAtHarbour } from '../tools/previewReach.js';
import { createTurnSystem } from '../src/core/game.js';
import { serializeGame,restoreGame } from '../src/systems/persistence.js';
import { mooring, port, nextLeg, seaPath } from '../src/world/seaChart.js';
import { hexNeighbors, hexDistance, hexEquals } from '../src/world/hex.js';
import { fleetCheck } from '../src/systems/fleet.js';
import { pace, plan, tap, actions, bearing } from '../src/ui/sailing.js';
import { plan as navalOrders } from '../tools/sim/naval.mjs';
import { sightings, placeSightings } from '../src/render/seaSights.js';
import { vessel } from '../src/render/boatMotion.js';
import { seaProjection } from '../src/render/boatView.js';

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

test('only discovered contacts appear and only visible contacts get waterline models',()=>{
  const g=sail();
  const marks=sightings(g);
  assert.ok(marks.some(m=>m.type==='spring'));
  assert.ok(marks.some(m=>m.type==='hunt'));
  assert.ok(marks.every(m=>g.memory.isKnown(m.at)));
  const {x,z}=vessel(g.ship,null,26);
  const view={size:22,originX:500-22*x,originY:320-22*z};
  const frame={width:1000,height:640,view,figures:[],boat:{x,z}};
  const lifts=placeSightings(frame,marks,seaProjection(view));
  assert.ok(lifts.size>0 && lifts.size===frame.figures.length);
  assert.ok(frame.figures.every(m=>m.boat && m.key.startsWith('coast:')));
  const memory={isKnown:()=>true,isVisible:()=>false};
  assert.equal(placeSightings(frame,sightings({...g,memory}),seaProjection(view)).size,0);
  assert.deepEqual(sightings({...g,ship:{...g.ship,shore:'harbour'}}),[]);
  const target=marks.find(m=>m.type==='hunt');
  g.ship.taken.push(target.id);
  assert.ok(!sightings(g).some(m=>m.id===target.id));
});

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
  assert.equal(tap(g,mooring(w,'pines'),null,gulls).kind,'travel');
  assert.equal(tap(g,next,null,null,true).kind,'preview');
  assert.equal(s.miles,0);
  assert.equal(s.course,null);
  assert.ok(actions(g,preview,false).some(o=>o.id==='go'));
  assert.equal(actions(g,preview,false).filter(o=>o.id==='waterline').length,1);
  assert.deepEqual(actions(g,null,true).map(o=>o.id),['stop','waterline']);
});

test('sea compass guides a campaign without the chart and honours an accepted contract',()=>{
  const g=sail(),s=g.ship;
  assert.deepEqual(bearing(g),gulls);
  const hunt=w.chart.marks.find(m=>m.type==='hunt' && !m.sea);
  s.bounty=hunt.id;
  assert.deepEqual(bearing(g),hunt.at);
  s.bounty=null;
  s.sites.push('gulls.3');
  const next=bearing(g);
  assert.notDeepEqual(next,gulls);
  assert.ok(['pines','bell','tide','steps','moss'].some(id=>hexEquals(next,mooring(w,id))));
  s.sites.push('pines.3','steps.3','bell.3');
  assert.deepEqual(bearing(g),mooring(w,'crown'));
  s.chains=1;
  assert.notDeepEqual(bearing(g),mooring(w,'crown'));
  s.chains=6;
  assert.deepEqual(bearing(g),w.chart.marks.find(m=>m.type==='abyss').at);
  s.finished=true;
  assert.deepEqual(bearing(g),mooring(w,'harbour'));
});

test('steering and then stopping before the next mile preserves that destination through reload',()=>{
  const g=sail();
  const to=plan(g,gulls).path[0];
  order(g,'sailStep',{to,destination:gulls});
  const before=structuredClone(g.ship);
  const target=mooring(w,'pines');
  order(g,'course',{to:target});
  assert.deepEqual(g.ship,{...before,course:target});
  const saved=reload(g);
  assert.deepEqual(saved.ship,g.ship);
  order(saved,'course',{to:null});
  assert.equal(reload(saved).ship.course,null);
  for(const bad of [null,undefined,{},to,w.harbour,{q:0,r:0}])
    assert.equal(act(saved,'course',{to:bad}).ok,false);
  for(const bow of [-1,6,1.2,'1',null]) {
    const data=serializeGame(saved);
    data.zones.drownedReach.ship.bow=bow;
    assert.equal(restoreGame(data,{makeWorld:()=>w,inactiveZone:start.inactiveZone}).ok,false);
  }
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
