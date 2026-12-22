import test from 'node:test';
import assert from 'node:assert/strict';
import { SYSTEMS } from '../src/data/shipyard.js';
import { maxHull, minNoise, maxNoise, engageFleet, issue, incoming, helmPreview, lanes } from '../src/systems/naval.js';

function ship(hullId,seed) {
  const s={hullId,wake:0,storm:seed%2===1,slots:['spring','echo','mortar'],damage:[seed%2===1,false,false],
    ranks:Object.fromEntries(Object.keys(SYSTEMS).map(k=>[k,seed%7])),prow:4,carvings:[0,0,0,0,2,0]};
  s.hull=maxHull(s)-6;
  engageFleet(s,'eel',seed,5,true);
  return s;
}

test('steering previews match the actual hull result without spending a crew member or moving a lane',()=>{
  for(let seed=0;seed<10;seed++) for(let i=0;i<7;i++) {
    const s=ship(i,seed);
    const before=structuredClone(s);
    for(const id of ['left','turn','right']) {
      const result=helmPreview(s,id);
      const sailing=structuredClone(s);
      assert.ok(issue(sailing,id));
      const b=sailing.battle;
      assert.equal(result.direct,lanes(b)[2]===b.weak);
      assert.equal(result.riding,incoming(sailing).wave.riding);
      const start=sailing.hull;
      issue(sailing,'end');
      assert.equal(result.sinks,sailing.hull===0);
      assert.equal(Math.max(0,start-result.loss),sailing.hull);
    }
    assert.deepEqual(s,before);
  }
});

test('illegal orders have no helm prediction and a firing preview cannot expose a noise roll',()=>{
  const s=ship(0,13);
  s.battle.pos=1;
  const before=structuredClone(s);
  for(const id of ['left','guns','spear','end','flotsam']) assert.equal(helmPreview(s,id),null);
  assert.deepEqual(s,before);
});

test('powder rolls fall within the displayed limits with baffles and squalls',()=>{
  for(let seed=0;seed<70;seed++) for(const id of ['guns','chain','mortar','echo','guard']) {
    const s=ship(3,seed);
    const lo=minNoise(s,id),hi=maxNoise(s,id);
    assert.ok(issue(s,id));
    assert.ok(lo<=s.wake && s.wake<=hi,id+' '+seed);
    if (id==='guard') assert.equal(lo+hi,0);
  }
});
