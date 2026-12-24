// The Leviathan's one visit: when it comes, what it may do, and what a scar is worth.
import assert from 'node:assert/strict';
import test from 'node:test';
import { launchFixture, issueOrder } from '../tools/sim/shoreFixtures.mjs';
import { createTurnSystem } from '../src/core/game.js';
import { restoreGame, serializeGame } from '../src/systems/persistence.js';
import { fleetFits } from '../src/systems/fleetSave.js';
import { fleetOrders } from '../src/systems/fleet.js';
import { incoming, maxHull, orders } from '../src/systems/naval.js';
import { guardian, readiness } from '../src/systems/seaReadiness.js';
import { SURFACING, holdOf, scarAt, surfaces } from '../src/systems/surfacing.js';
import { washOf } from '../src/world/seaLife.js';
import { opening, resume as card, sealOf } from '../src/bells/encounter.js';
import { example } from '../src/bells/example.js';
import { plot } from '../src/bells/battle.js';
import { lookoutPage, contactsBook } from '../src/ui/lookout.js';
import { watch } from '../tools/sim/fleetPilot.mjs';

const {world,shipyard:past,resume}=launchFixture('everwake');
const shipyard=sea=>{ const g=past(sea); delete g.ship.surfaced; return g; };
const turns=createTurnSystem();
const order=issueOrder;
const reload=g=>resume(serializeGame(g));
function afloat(chains=3,cards=true) {
  const g=shipyard(chains);
  if(cards) order(g,'bells.join');
  order(g,'cast');
  return g;
}
const idle={slots:[null,null,null,null],keep:null};
function play(g,make=()=>idle) {
  const s=g.ship,{state,rig}=card(s),{seed,round}=s.battle;
  const p=plot(state,make(state,rig),rig);
  const {slots,keep}=p.order;
  const r=turns.perform(g,{type:'fleet',id:'bells.play',detail:{seed,round,slots:slots.map(c=>c?.ship??c?.card??null),keep}});
  assert.ok(r.ok,r.error??r.reason);
  return p;
}

test('it comes up once, on the first cast-off from a safe berth after the third chain',()=>{
  for(const chains of [0,1,2]) assert.equal(afloat(chains).ship.battle,null);
  const g=afloat(),s=g.ship;
  assert.equal(s.quarry,'shadow');
  assert.equal(s.battle.kind,'leviathan');
  assert.equal(s.battle.rank,SURFACING.rank);
  assert.match(s.note,/four turns and cannot sink you/);
  while(s.battle) play(g);
  assert.equal(s.surfaced,'dived');
  assert.equal(s.shore,null);
  order(g,'land');
  order(g,'cast');
  assert.equal(s.battle,null);
  assert.ok(fleetFits(s,world,g.player.position));
});

test('it waits while a convoy is out, after the last fight, and off a berth that is not held',()=>{
  const {ship:s}=shipyard(3);
  assert.ok(surfaces(s,true));
  assert.ok(!surfaces(s,false));
  assert.ok(!surfaces({...s,convoy:{}},true));
  assert.ok(!surfaces({...s,finished:true},true));
  assert.ok(!surfaces({...s,surfaced:'scarred'},true));
  // An older voyage further on meets it too.
  assert.ok(surfaces({...s,chains:6},true));
});

test('four idle turns leave the ship afloat on one hull, with nothing lost or spent',()=>{
  const g=afloat(3),s=g.ship;
  s.hull=3;
  s.battle.bells.hull=3;
  delete s.battle.bells.seal;
  const before=structuredClone(s);
  for(let i=1;i<=SURFACING.turns;i++) {
    assert.equal(s.battle.round,i);
    const p=play(g);
    assert.ok(p.next.hp>=1);
    assert.equal(p.next.outcome,i===SURFACING.turns?'dived':null);
  }
  assert.equal(s.hull,1);
  for(const key of ['losses','kills','bank','chains','taken','trip']) assert.deepEqual(s[key],before[key],key);
  assert.equal(s.lastWatch,before.lastWatch);
  assert.equal(s.quarry,null);
  assert.deepEqual(reload(g).ship,s);
});

test('a fight saved half way goes on where it was',()=>{
  const g=afloat();
  play(g,example);
  play(g,example);
  const back=reload(g);
  assert.deepEqual(back.ship,g.ship);
  assert.equal(card(back.ship).state.hold,SURFACING.turns);
  for(const game of [g,back]) while(game.ship.battle) play(game,example);
  assert.deepEqual(back.ship,g.ship);
  // Neither a longer fight nor one met twice is a voyage anyone could have.
  const bad=afloat();
  bad.ship.surfaced='dived';
  assert.ok(!fleetFits(bad.ship,world,bad.player.position));
});

test('a fight whose numbers an update has changed starts again, and is still the same visit',()=>{
  const g=afloat(),s=g.ship;
  play(g,example);
  s.battle.maxHp-=20;
  s.battle.hp-=20;
  s.battle.bells.seal=sealOf(s);
  const r=restoreGame(serializeGame(g),{mend:true});
  assert.ok(r.ok,r.error);
  assert.ok(r.mended.length);
  const {ship}=r.game;
  assert.equal(ship.quarry,'shadow');
  assert.deepEqual([ship.battle.round,ship.battle.hp],[1,ship.battle.maxHp]);
  assert.equal(holdOf(ship),SURFACING.turns);
});

test('breaking its first phase scars it, and leaving after that keeps the scar',()=>{
  for(const [left,mark] of [[1,'scarred'],[0,'dived']]) {
    const g=afloat(4),s=g.ship;
    // Stands in for three good turns. The board names this same number.
    if(left) Object.assign(s.battle,{phase:1,hp:scarAt(s.battle.maxHp)});
    const {seed,round}=s.battle;
    assert.ok(turns.perform(g,{type:'fleet',id:'bells.flee',detail:{seed,round}}).ok);
    assert.equal(s.surfaced,mark);
    assert.equal(s.battle,null);
    assert.equal(s.shore,null);
    assert.equal(/10% less hull/.test(s.note),!!left);
  }
});

test('a scar is worth a tenth of the last fight, in both sets of rules and in the lookout',()=>{
  for(const cards of [true,false]) {
    const g=shipyard(6),s=g.ship,mark=guardian(6);
    if(cards) order(g,'bells.join');
    s.surfaced='dived';
    const full=readiness(s,mark).health;
    const other=readiness(s,guardian(3)).health;
    assert.doesNotMatch(lookoutPage(s,contactsBook(s,mark),true,'deck'),/Scarred/);
    s.surfaced='scarred';
    assert.equal(readiness(s,mark).health,Math.round(full*.9));
    assert.equal(readiness(s,guardian(3)).health,other);
    assert.match(lookoutPage(s,contactsBook(s,mark),true,'deck'),/Scarred/);
    order(g,'cast');
    const {at}=world.chart.marks.find(m=>m.id==='abyss');
    s.at=at;
    g.player.position={...at};
    order(g,'mark.abyss');
    assert.equal(s.battle.maxHp,Math.round(full*.9));
    if(cards) assert.equal(opening(s).state.foe,s.battle.maxHp);
    assert.equal(holdOf(s),0);
    assert.deepEqual(reload(g).ship,s);
  }
});

test('the older station rules keep the same promises',()=>{
  const g=afloat(3,false),s=g.ship,rounds=holdOf(s);
  assert.equal(s.battle.bells,undefined);
  s.hull=2;
  assert.equal(orders(s).find(o=>o.id==='flee').label,'Break away');
  let n=0;
  while(s.battle) {
    assert.ok(incoming(s).loss<s.hull,'the forecast says so too');
    order(g,'end');
    assert.ok(s.hull>=1);
    assert.ok(++n<=rounds);
    if(s.battle) assert.deepEqual(reload(g).ship,s);
  }
  assert.equal(n,rounds);
  assert.equal(s.losses,0);
  assert.equal(s.surfaced,'dived');
  // Fought well, the same fight can leave its mark.
  const strong=shipyard(3);
  order(strong,'cast');
  const b=strong.ship.battle;
  b.hp=scarAt(b.maxHp);
  order(strong,'flee');
  assert.equal(strong.ship.surfaced,'scarred');
});

test('a planned fight never sinks the ship, whatever she carries',()=>{
  for(const trip of [2,9,31]) {
    const g=shipyard(3),s=g.ship;
    order(g,'bells.join');
    s.trip=trip;
    order(g,'cast');
    const bare=s.losses;
    while(s.battle) play(g,example);
    assert.ok(s.hull>=1 && s.hull<=maxHull(s));
    assert.equal(s.losses,bare);
    const h=shipyard(3);
    h.ship.trip=trip;
    order(h,'cast');
    while(h.ship.battle) for(const id of watch(h.ship)) if(turns.perform(h,{type:'fleet',id}).ok && !h.ship.battle) break;
    assert.ok(h.ship.hull>=1);
  }
});

test('its wake widens after the third chain and the fifth',()=>{
  assert.deepEqual([0,1,2,3,4,5,6].map(chains=>washOf({chains})),[3,3,3,4,4,5,5]);
});

test('a new tide brings it back, stronger',()=>{
  const g=shipyard(6),s=g.ship;
  Object.assign(s,{finished:true,surfaced:'scarred',victories:1});
  s.taken.push('abyss');
  assert.ok(fleetOrders(g).some(o=>(o.id??o[0])==='season'));
  order(g,'season');
  assert.equal(g.ship.surfaced,undefined);
  g.ship.chains=3;
  order(g,'cast');
  assert.equal(g.ship.battle.rank,SURFACING.rank+2);
});
