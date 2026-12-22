import test from 'node:test';
import assert from 'node:assert/strict';
import { engage, engageFleet, lanes, orders, incoming, issue, maxHull } from '../src/systems/naval.js';
import { breakerAt, breakerText } from '../src/systems/breakers.js';
import { boundary } from '../src/systems/navalIntents.js';
import { SYSTEMS } from '../src/data/shipyard.js';
import { deck } from '../src/ui/navalDeck.js';
import { startAtHarbour } from '../tools/previewReach.js';
import { createTurnSystem } from '../src/core/game.js';
import { serializeGame, restoreGame } from '../src/systems/persistence.js';

function fit(rank=4,params={}) {
  const s={hullId:6,wake:0,slots:['ink','mist','patch'],damage:[false,false,false],storm:false,
    ranks:Object.fromEntries(Object.keys(SYSTEMS).map(k=>[k,0])),...params};
  s.hull=maxHull(s);
  engageFleet(s,'corsair',217,rank);
  return s;
}
test('breakers start offshore, with an exception for close Wake and guardians',()=>{
  assert.equal(engage('corsair',217).breaker,undefined);
  assert.equal(breakerAt(fit(0)),null);
  const drift=fit(1);
  assert.equal(breakerAt(drift),null);
  issue(drift,'end');
  assert.equal(breakerAt(drift).power,7);
  const close=fit(0,{wake:70});
  assert.equal(breakerAt(close).power,9);
  const s=fit();
  engageFleet(s,'kraken',217,0,true);
  assert.ok(breakerAt(s));
  const high=fit(4,{wake:90,storm:true});
  assert.equal(breakerAt(high).power,breakerAt(fit()).power+6);
  high.ranks.keel=5;
  assert.equal(breakerAt(high).power,breakerAt(fit()).power+1);
});
test('the lane stays fixed through fog, chain shot, a turn and a shift',()=>{
  for(const command of ['ink','mist','chain']) {
    const s=fit(),b=s.battle;
    b.breaker.lane=lanes(b)[0];
    const crest={...b.breaker};
    assert.ok(issue(s,command));
    assert.equal(b.targets.length,0);
    assert.equal(incoming(s).loss,crest.height);
    assert.match(deck(s),/Wave/);
    assert.ok(issue(s,'turn'));
    assert.equal(incoming(s).loss,0);
    assert.ok(incoming(s).wave.riding);
    assert.match(deck(s),/Ride/);
    assert.ok(issue(s,'right'));
    assert.equal(incoming(s).wave.station,-1);
    assert.match(breakerText(incoming(s).wave),/Clear/);
    assert.deepEqual(b.breaker,crest);
  }
});
test('a broken bow cannot ride until repaired, and a harpoon cannot stop the sea',()=>{
  const s=fit(),b=s.battle;
  b.weak=b.breaker.lane=lanes(b)[2];
  b.enemy=b.pos;
  b.intent='bolt';
  b.mark=b.pos;
  s.damage[2]=true;
  issue(s,'mist');
  assert.equal(incoming(s).loss,b.breaker.height+3);
  assert.match(breakerText(breakerAt(s)),/Mend/);
  assert.ok(issue(s,'fix2'));
  assert.equal(incoming(s).loss,3);
  issue(s,'spear');
  assert.equal(incoming(s).loss,0);
  assert.equal(b.interrupted,true);
  issue(s,'turn');
  assert.equal(incoming(s).loss,b.breaker.height);
});
test('brace is shared across helm, guns and bow in that order, counting fire and water',()=>{
  const s=fit(),b=s.battle;
  b.breaker.lane=b.pos;
  b.targets=lanes(b);
  b.power=3;
  b.guard=2;
  issue(s,'guard');
  const {harm,loss}=incoming(s);
  assert.deepEqual(harm,[0,b.breaker.height+1,3]);
  const before=s.hull;
  issue(s,'end');
  assert.deepEqual(s.damage,[false,true,true]);
  assert.equal(s.hull,before-loss);
});
test('submergence and a breach both clear the crest',()=>{
  const s=fit();
  const b=engageFleet(s,'leviathan',8,6,true);
  b.hp=boundary(b)+1;
  b.breaker.lane=b.pos;
  b.enemy=b.pos;
  assert.ok(issue(s,'spear'));
  assert.equal(breakerAt(s),null);
  assert.equal(incoming(s).loss,0);
  issue(s,'end');
  assert.ok(breakerAt(s));
  const other=fit(5,{wake:99});
  issue(other,'guns');
  assert.equal(other.battle.breach,true);
  assert.equal(breakerAt(other),null);
});
test('a forecast survives export, malformed lanes are rejected, and old battles keep calm seas',()=>{
  const game=startAtHarbour('breakers');
  const turns=createTurnSystem();
  for(const id of ['commission','cast']) assert.ok(turns.perform(game,{type:'fleet',id}).ok);
  const s=game.ship;
  s.quarry='pursuit';
  s.wake=78;
  engageFleet(s,'reef',331,0);
  issue(s,'turn');
  const snapshot=serializeGame(game);
  const restore=data=>restoreGame(data,{makeWorld:()=>game.world,inactiveZone:game.inactiveZone});
  const saved=restore(snapshot);
  assert.ok(saved.ok,saved.error);
  assert.deepEqual(incoming(saved.game.ship),incoming(s));
  assert.deepEqual(orders(saved.game.ship),orders(s));
  for(const bad of [{lane:7,height:9},{lane:0,height:0},{lane:1,height:800},{lane:.1,height:9},'wave']) {
    const data=structuredClone(snapshot);
    data.zones.drownedReach.ship.battle.breaker=bad;
    assert.equal(restore(data).ok,false);
  }
  const old=snapshot.zones.drownedReach.ship.battle;
  delete old.rank;
  delete old.breaker;
  const legacy=restore(snapshot);
  assert.ok(legacy.ok,legacy.error);
  const ship=legacy.game.ship;
  assert.ok(issue(ship,'end'));
  assert.equal(breakerAt(ship),null);
});
