import test from 'node:test';
import assert from 'node:assert/strict';
import { engageFleet, FOES, incoming, issue, maxHull } from '../src/systems/naval.js';
import { SYSTEMS } from '../src/data/shipyard.js';
import { firePlan } from '../src/render/firing.js';

function ready(kind='raider') {
  const s={hullId:6,ranks:Object.fromEntries(Object.keys(SYSTEMS).map(k=>[k,5])),
    slots:['mist','hook','patch','sun','ram'],wake:0,damage:[false,false,false]};
  s.hull=maxHull(s);
  const b=engageFleet(s,kind,374,4,true);
  b.pos=3;
  b.enemy=4;
  b.weak=4;
  b.facing=1;
  return s;
}

test('broadside splashes, real damage and positions survive a second order',()=>{
  const s=ready();
  const before=structuredClone(s);
  const fire=firePlan(s,'guns',1200);
  assert.deepEqual(s,before);
  assert.equal(fire.style,'powder');
  const from=fire.projectiles;
  assert.deepEqual(from.map(f=>f.result),['water','hit','hit']);
  assert.deepEqual(from.map(f=>f.to),[2,3,4]);
  issue(s,'guns');
  assert.equal(fire.hit,before.battle.hp-s.battle.hp);
  assert.equal(firePlan(s,'guns',1202),null);
  issue(s,'right');
  issue(s,'turn');
  assert.equal(fire.enemy,4);
  assert.deepEqual(from.map(f=>f.to),[2,3,4]);
  const muffled=ready();
  muffled.battle.muffled=true;
  assert.equal(firePlan(muffled,'guns',1).style,'hush');
});

test('direct harpoons record a crack, the next shot sees the gap',()=>{
  const s=ready('eel');
  const harpoon=firePlan(s,'spear',23);
  assert.equal(harpoon.shatters,true);
  assert.equal(harpoon.direct,true);
  assert.equal(harpoon.projectiles[0].to,4);
  issue(s,'spear');
  assert.equal(firePlan(s,'guns',24).shatters,false);
});

test('the end-round flight plan records blocked shots, misses and true hull loss for every enemy',()=>{
  for(const kind of Object.keys(FOES)) {
    const s=ready(kind);
    const b=s.battle;
    b.targets=[0,2,4];
    b.guard=b.power;
    b.breaker=null;
    const start=structuredClone(s);
    const fx=firePlan(s,'end',1700);
    assert.deepEqual(s,start);
    assert.equal(fx.style,kind);
    assert.deepEqual(fx.projectiles.map(f=>f.result),['water','guard','hit']);
    assert.equal(fx.loss,incoming(s).loss);
    issue(s,'end');
    assert.equal(fx.loss,start.hull-s.hull);
    assert.deepEqual(fx.projectiles.map(f=>f.to),[0,2,4]);
  }
});
