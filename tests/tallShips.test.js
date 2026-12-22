import assert from 'node:assert/strict';
import test from 'node:test';
import { RAIDERS, shipPlan } from '../src/render/shipPlans.js';
import { tallShip } from '../src/render/tallShips.js';
import { SEA_BEASTS } from '../src/render/seaBeasts.js';
import { buildModel } from '../src/render/figureModels.js';
import '../src/render/seaSights.js';
import { HULLS, MAX_RANK, SYSTEMS } from '../src/data/shipyard.js';
import { FOES } from '../src/systems/naval.js';

const hulls=HULLS.map((_,i)=>i).slice(1);

test('a silhouette for every foe and a light, true-scale boat for every upgrade',()=>{
  assert.deepEqual([...SEA_BEASTS,...RAIDERS].sort(),Object.keys(FOES).sort());
  const keys=new Set();
  for (const id of [...hulls,...RAIDERS]) {
    const geo=buildModel('coast:'+(typeof id==='number'?'boat'+id:id));
    geo.computeBoundingBox();
    const {min,max}=geo.boundingBox;
    assert.ok(min.y>-.2 && min.y<0 && max.y<2.4,id+' waterline');
    assert.ok(Math.max(-min.z,max.z)<.87,id+' beam');
    assert.ok(min.x>-1.6 && max.x<1.9,id+' length');
    assert.ok(geo.index.count/3<4750,id+' miniature');
    assert.ok(geo.attributes.aGlow.array.some(v=>v>140));
    keys.add(geo.index.count);
    geo.dispose();
  }
  assert.equal(keys.size,hulls.length+RAIDERS.length);
});

test('the shipyard distinguishes visible changes from transient combat state',()=>{
  const hull={hullId:3};
  const key=delta=>shipPlan(null,{...hull,...delta}).key;
  assert.equal(key(),key({hull:19,wake:77,storm:true,damage:[1,0,1]}));
  const styles=['guns','point','keel','silks','hold'].map(k=>({ranks:{[k]:MAX_RANK}}));
  const variants=[{},...styles,{refits:[0,0,0,1]},{prow:0},{banner:0},{slots:['mortar']},{slots:['ram']}];
  assert.equal(new Set(variants.map(key)).size,variants.length);
  assert.deepEqual(shipPlan('ghost',hull),shipPlan('ghost'));
});

test('sails, pennants and machinery are sound with all deck fittings installed',()=>{
  for(const id of [...hulls,...RAIDERS]) {
    const plan=typeof id==='string'?shipPlan(id):shipPlan(null,{
      hullId:id,refits:HULLS.map(()=>5),banner:0,prow:id-1,carvings:hulls.map(()=>3),
      ranks:Object.fromEntries(Object.keys(SYSTEMS).map(k=>[k,MAX_RANK])),
      slots:['mortar','ram'],
    });
    const geo=tallShip(plan);
    const {min,max}=geo.boundingBox;
    assert.ok(Math.max(-min.x,max.x)<166 && max.y<209,id+' stage');
    assert.ok(geo.index.count/3<22500,id+' one pass');
    assert.ok(geo.index.array.every(i=>i<geo.attributes.position.count));
    for(const attribute of Object.values(geo.attributes)) {
      assert.equal(attribute.count,geo.attributes.position.count);
      assert.ok(attribute.array.every(Number.isFinite),id);
    }
    assert.ok(geo.userData.lights.length);
    assert.ok(geo.attributes.aFlex.array.some(n=>n!==0));
    geo.dispose();
  }
});
