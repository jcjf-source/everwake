import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from '../src/vendor/three.module.min.js';
import { buildAnchors } from '../src/render/reachAnchors.js';
import { ANCHORS } from '../src/render/reachSky.js';
import { separateLinks, SNAP } from '../src/render/anchorFall.js';
import { createRng } from '../src/core/rng.js';
import { severed } from '../src/ui/daybreak.js';
import { SEAS } from '../src/data/archipelago.js';

test('the collar holds as the two strands separate, at any frame rate',()=>{
  const points=Array.from({length:24},(_,i)=>new T.Vector3(i*32,400-i*10,-1200-i));
  const split=5;
  const fast=separateLinks(points,split),slow=separateLinks(points,split);
  assert.deepEqual(fast.head.at(-1),fast.tail[0]);
  for(let i=0;i<=4*60;i++) fast.advance(i/60);
  for(const time of [.38,2.6,4]) slow.advance(time);
  assert.deepEqual(fast.head,slow.head);
  assert.deepEqual(fast.tail,slow.tail);
  assert.deepEqual(fast.head[0],points[0]);
  assert.ok(fast.head.at(-1).y>225);
  assert.ok(fast.tail[0].y<-300);
  for(const rope of [fast.head,fast.tail]) for(let i=1;i<rope.length;i++) {
    assert.ok(Math.abs(rope[i].distanceTo(rope[i-1])-points[1].distanceTo(points[0]))<.14);
  }
});

test('the right cable drops at all six guardian victories and the other five stay put',()=>{
  for(let n=1;n<=6;n++) {
    const pc=severed(n);
    assert.equal(pc.pillar,Math.ceil(n/2));
    assert.ok(pc.name.includes(SEAS[n-1].boss));
    assert.ok(pc.next.includes(SEAS[n]?.name??'Leviathan'));
    const scene=new T.Group();
    const release=buildAnchors(scene,createRng(9282).next,null,n,true);
    const iron=scene.children.find(obj=>obj.isInstancedMesh);
    const before=new T.Matrix4(),after=new T.Matrix4();
    release.follow(0,1.6);
    const matrix=iron.instanceMatrix.array.slice();
    for(const time of [SNAP,SNAP+.3,2,4,6,90]) {
      const pose=release.follow(time,.5);
      assert.ok(Object.values(pose).every(Number.isFinite));
      assert.ok(iron.instanceMatrix.array.every(Number.isFinite));
      assert.ok(iron.instanceColor.array.every(Number.isFinite));
    }
    const moved=[];
    for(let i=0;i<iron.count;i++) {
      before.fromArray(matrix,i*16);
      iron.getMatrixAt(i,after);
      if(!before.equals(after)) moved.push(i);
    }
    assert.ok(moved.length>6 && moved.length<iron.count);
    assert.equal(moved.at(-1)-moved[0],moved.length-1);
    assert.ok(release.flash(SNAP)>release.flash(1.8));
    // Trace the sight line to the chosen pillar through the pullback.
    // A clear camera position alone can still leave stone across the lens.
    const pillar=ANCHORS[pc.pillar-1];
    for(const aspect of [.4,.5,.75,1,1.6,2.24]) for(let tick=0;tick<=60;tick++) {
      const pose=release.follow(tick/10,aspect);
      for(const other of ANCHORS) {
        const line=new T.Line3(new T.Vector3(pose.x,pose.y,pose.z),
          new T.Vector3(pillar.x+pillar.lean*pillar.collar,pillar.collar,pillar.z));
        const centre=new T.Vector3(other.x+other.lean*pose.y,pose.y,other.z);
        assert.ok(line.start.distanceTo(centre)>other.radius*1.5,'lens '+n+' on '+aspect+' at '+tick);
        if(other===pillar) continue;
        const closest=line.closestPointToPoint(centre,true,new T.Vector3());
        assert.ok(closest.distanceTo(centre)>other.radius*1.5,'blocked '+n+' on '+aspect+' at '+tick);
      }
    }
    scene.traverse(obj=>{
      obj.geometry?.dispose();
      obj.material?.dispose();
      if(obj.isInstancedMesh) obj.dispose();
    });
  }
});
