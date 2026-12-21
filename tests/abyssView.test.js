import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../src/vendor/three.module.min.js';
import { createRng } from '../src/core/rng.js';
import { buildAnchors } from '../src/render/reachAnchors.js';
import { watchText } from '../src/ui/abyss.js';
import { SEAS } from '../src/data/archipelago.js';

test('the view from the glass and the account of each guardian agree across all six victories',()=>{
  let before=Infinity;
  for(let n=0;n<=6;n++) {
    const ship={chains:n,finished:false};
    const all=[1,2,3].flatMap(i=>watchText(ship,i).links);
    assert.equal(all.length,6);
    for(const [i,link] of all.entries()) {
      assert.ok(link.includes(SEAS[i].boss));
      assert.ok(link.startsWith(i<n?'Severed':'Bound'));
    }
    const scene=new T.Group();
    buildAnchors(scene,createRng(9282).next,null,n);
    const iron=scene.children.find(obj=>obj.isInstancedMesh);
    assert.ok(iron.count<before && iron.count>0);
    assert.ok(iron.instanceMatrix.array.every(Number.isFinite));
    before=iron.count;
    scene.traverse(obj=>{
      obj.geometry?.dispose();
      obj.material?.dispose();
      if (obj.isInstancedMesh) obj.dispose();
    });
  }
  assert.match(watchText({chains:6},0).detail,/hunt the Leviathan/);
  assert.equal(watchText({chains:6,finished:true},0).title,'The quiet deep');
});
