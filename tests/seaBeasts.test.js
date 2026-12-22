import assert from 'node:assert/strict';
import test from 'node:test';
import { SEA_BEASTS, seaBeast } from '../src/render/seaBeasts.js';
import { FOES } from '../src/systems/naval.js';
import { buildModel } from '../src/render/figureModels.js';
import { sightings } from '../src/render/seaSights.js';

const names=['reef','eel','kraken','siren','hydra','leviathan'];
test('the six beasts have individual sculptures and map silhouettes',()=>{
  assert.deepEqual(SEA_BEASTS.slice().sort(),names.slice().sort());
  const keys=new Set();
  for(const name of names) {
    assert.ok(FOES[name]);
    const small=buildModel('coast:'+name);
    small.computeBoundingBox();
    const {min,max}=small.boundingBox;
    assert.ok(min.x>-.93 && max.x<.93 && min.z>-.85 && max.z<.85,name+' sighting');
    assert.ok(min.y<0 && max.y>.75 && max.y<1.15,name+' crest');
    assert.ok(small.index.count/3<4100,name+' lightweight map model');
    assert.equal(small.attributes.aFlex,undefined);
    keys.add(small.index.count);
    small.dispose();
  }
  assert.equal(keys.size,names.length);
});

test('all articulated poses stay on stage and can be drawn in a single pass',()=>{
  const phases=[];
  for (const kind of names) for(const phase of kind==='leviathan'?[0,1,2,3]:[0]) {
    const geo=seaBeast(kind,phase);
    const p=geo.attributes.position, flex=geo.attributes.aFlex;
    assert.ok(geo.index.count/3<22000,kind+' face count');
    assert.equal(geo.groups.length,0);
    assert.ok(geo.index.array.every(i=>i<p.count));
    for(const name of ['color','aFlex','normal','aGlow','aMat']) {
      const attribute=geo.attributes[name];
      assert.equal(attribute.count,p.count);
      assert.ok(attribute.array.every(Number.isFinite));
    }
    assert.ok(flex.array.some(n=>n!==0));
    assert.ok(geo.attributes.aGlow.array.some(n=>n>0));
    for(let i=0;i<p.count;i++) {
      assert.ok(Math.abs(p.getX(i))+Math.abs(flex.getX(i))<170,kind+' breadth');
      assert.ok(p.getY(i)+Math.abs(flex.getY(i))<137,kind+' height');
    }
    if (kind==='leviathan') phases.push(geo.index.count);
    geo.dispose();
  }
  assert.equal(new Set(phases).size,4,'the Leviathan changes at each depth');
});

test('sightings are not conjured on land by the model registry',()=>{
  assert.deepEqual(sightings({ship:{shore:'harbour'}}),[]);
});
