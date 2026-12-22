import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from '../src/vendor/three.module.min.js';
import { createRng } from '../src/core/rng.js';
import { ANCHORS, createReachSky, stormGrain } from '../src/render/reachSky.js';
import { createReachWater } from '../src/render/reachWater.js';
import { sampleSwell } from '../src/render/windSwell.js';
import { createChase, underKeel } from '../src/render/keelMotion.js';
import { createKeelWash } from '../src/render/keelWash.js';
import { passageHull } from '../src/render/passageHull.js';
import { passageText } from '../src/ui/passage.js';
import { startAtHarbour } from '../tools/previewReach.js';
import { createTurnSystem } from '../src/core/game.js';
import { serializeGame } from '../src/systems/persistence.js';
import { bearing, plan } from '../src/ui/sailing.js';

test('the keel follows displaced wave crests on both wind fields',()=>{
  const grain=stormGrain(createRng(1037).next);
  for(const low of [true,false]) {
    const swell=sampleSwell(grain.image.data,low);
    for(let i=0;i<5000;i++) {
      const a=i*Math.PI/35;
      const boat={x:155*Math.cos(a),z:123*Math.sin(a),turn:(i%6)*Math.PI/3};
      const at=underKeel(boat,i/75,18,7,swell);
      const d=swell.displace(at.X,at.Z,i/75);
      assert.ok(Math.abs(swell.height(d.x,d.z,i/75)-d.y)<.16);
      assert.ok(Math.abs(at.roll)<=.28 && Math.abs(at.pitch)<=.31);
    }
  }
  grain.dispose();
});

test('a crest at the bow pitches up, crossing the same face broadside produces a heel',()=>{
  const slope={height:(x,z)=>.14*(x-38)};
  const boat={x:Math.sqrt(3),z:0,turn:0};
  const fore=underKeel(boat,0,21,8,slope);
  assert.ok(fore.pitch>.13 && fore.crest>0 && Math.abs(fore.level)<1e-9 && Math.abs(fore.roll)<1e-9);
  const beam=underKeel({...boat,turn:Math.PI/2},0,21,8,slope);
  assert.ok(beam.roll<-.1 && Math.abs(beam.pitch)<1e-9);
});

test('water holds a wake through a sharp turn and loses it after stopping',()=>{
  const wash=createKeelWash();
  const sky=createReachSky(createRng(1037).next);
  const sea=createReachWater(sky,{waterQuality:0},{wash});
  const {track,waveOrigin}=sea.mesh.material.uniforms;
  assert.equal(track.value,wash.points);
  assert.ok(waveOrigin.value.isVector2);
  wash.sample(0,0,0,0,1,18,7);
  wash.sample(.4,22,0,Math.PI/2,1,18,7);
  assert.equal(wash.points[4].x,-18*.84);
  assert.equal(wash.points[4].y,0);
  assert.equal(wash.points[0].y,-18);
  for(let i=1;i<13;i++) wash.sample(i*.5,22,0,Math.PI/2,0,18,7);
  assert.ok(wash.points.slice(3).every(p=>p.w===0));
  for (const object of [sky,sea.mesh]) {object.geometry.dispose();object.material.dispose();}
});

test('the first horizon includes all three pillars and the solar rim on a phone or a desktop',()=>{
  const scene={x:-291,z:359,level:0};
  for(const aspect of [1280/800,844/390,320/640,390/844,880/975]) {
    const pose=createChase()(scene,0,0,aspect,0,1,true);
    const camera=new T.PerspectiveCamera(pose.fov,aspect,.8,16384);
    camera.position.set(pose.x,pose.y,pose.z);
    camera.lookAt(pose.x+Math.sin(pose.angle),pose.y+pose.pitch,pose.z-Math.cos(pose.angle));
    camera.updateMatrixWorld();
    for(const p of ANCHORS) {
      const rise=p.height/Math.hypot(1,p.lean);
      const pt=new T.Vector3(p.x+p.lean*rise,rise,p.z).project(camera);
      assert.ok(Math.abs(pt.x)<.99 && Math.abs(pt.y)<.99,aspect+' tower '+pt.x);
    }
    const sun=camera.position.clone().add(new T.Vector3(-.592,.223,-1)).project(camera);
    assert.ok(sun.x>-.992,aspect+' rim '+sun.x);
  }
});

test('the chase takes the short turn past north and holds still with reduced motion',()=>{
  const scene={x:0,z:0,level:0};
  const chase=createChase();
  const before=chase(scene,3.12,2,1,0,1,true);
  const after=chase(scene,-3.12,2,1,.03,1,true);
  assert.ok(Math.abs(after.angle-before.angle)<.03);
  const still=chase(scene,1,2,1,0,1,false);
  assert.equal(still.angle,-1);
});

test('all seven ships and their visible fittings can mount a crossing without changing the ship',()=>{
  for(let hullId=0;hullId<=6;hullId++) {
    const ship={hullId,banner:0,refits:[6],ranks:{guns:4,keel:4,point:1,silks:3},prow:3,carvings:[0,0,0,7]};
    const before=structuredClone(ship);
    const hull=passageHull(ship,null,{value:1},{value:new T.Vector3(0,1,0)});
    hull.light(new T.PerspectiveCamera(),{thrust:1,storm:true});
    assert.ok(hull.length>hull.beam && hull.beam>0);
    const bounds=new T.Box3().setFromObject(hull.vessel);
    assert.ok(bounds.max.y>25 && bounds.min.y<0 && bounds.min.x<0 && bounds.max.x>0);
    assert.deepEqual(ship,before);
    hull.vessel.traverse(obj=>{obj.geometry?.dispose();obj.material?.dispose();});
  }
});

test('the live report counts down to the real interception and does not spend a mile',()=>{
  const g=startAtHarbour('everwake');
  const turns=createTurnSystem();
  for(const id of ['commission','cast']) assert.ok(turns.perform(g,{type:'fleet',id}).ok);
  const before=serializeGame(g);
  const route=plan(g,bearing(g));
  for(let i=0;i<route.stopIn;i++) {
    const report=passageText(g,route,route.path.length-i);
    assert.ok(report.report.includes(route.warning+' in '+(route.stopIn-i)+' nm'));
    assert.equal(report.danger,true);
    assert.equal(report.title,route.name);
  }
  assert.deepEqual(serializeGame(g,{savedAt:before.savedAt}),before);
});
