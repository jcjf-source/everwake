import test from 'node:test';
import assert from 'node:assert/strict';
import { engageFleet, issue, maxHull, orders } from '../src/systems/naval.js';
import { SYSTEMS, PARTS, HULLS } from '../src/data/shipyard.js';
import { ARCHIPELAGO, REGIONS } from '../src/data/archipelago.js';
import { createReachWorld } from '../src/world/reach.js';
import { floodWalkable } from '../src/world/world.js';
import { hexKey } from '../src/world/hex.js';

test('every campaign island has a mooring reachable by water',()=>{
  assert.equal(new Set(REGIONS.flat()).size,42);
  for (const seed of ['tides','coves','everwake','a'.repeat(32)]) {
    const world = createReachWorld(seed,100,ARCHIPELAGO);
    const sea = new Set(floodWalkable(world.islands[0].landing.water,world.isSailable).map(hexKey));
    for (const i of world.islands) assert.ok(sea.has(hexKey(i.landing.water)),i.name);
  }
});

function ready(hullId,slots) {
  const s = { hullId, slots, cargo:3, wake:0, damage:[false,false,false],
    ranks:Object.fromEntries(Object.keys(SYSTEMS).map(k=>[k,0])) };
  s.hull = maxHull(s);
  engageFleet(s,'reef',17,0);
  return s;
}
test('hull, crew and limited use cards change the round and resume cleanly',()=>{
  const s = ready(1,['oak','mist','double']);
  assert.equal(s.hull,HULLS[1].health+6);
  issue(s,'left');
  assert.equal(s.battle.crew,4);
  issue(s,'right');
  assert.equal(s.battle.crew,3);
  issue(s,'mist');
  assert.deepEqual(s.battle.targets,[]);
  issue(s,'end');
  assert.equal(issue(s,'mist'),null);
  s.battle.enemy = 3;
  issue(s,'spear');
  assert.ok(issue(s,'double'));
  assert.equal(s.battle.crew,2);
  assert.ok(issue(s,'spear'));
  assert.deepEqual(orders(s),orders(JSON.parse(JSON.stringify(s))));
});

test('every active fitting has a legal activation and spends its charge',()=>{
  for(const p of Object.values(PARTS).filter(p=>p.uses)) {
    const s = ready(6,[p.id]);
    const b = s.battle;
    Object.assign(b,{hp:9,enemy:3,weak:2,used:['guns','spear']});
    s.wake = 12;
    assert.ok(issue(s,p.id),p.id);
    assert.equal(b.charges[p.id],p.uses-1);
  }
});
